"""Verify the signed Android release against source assets and an optional prior APK."""
import argparse
import hashlib
import json
import os
import re
import subprocess
from pathlib import Path
from zipfile import ZipFile

if not __debug__:
    raise SystemExit('APK verification needs assertions enabled. Run Python without -O.')

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('apk', type=Path)
parser.add_argument('report', type=Path, nargs='?')
parser.add_argument('--baseline-apk', type=Path)
parser.add_argument('--legacy-apk', type=Path, help='Check coexistence with the separately signed v7.7.8 build 2.')
args = parser.parse_args()
apk = args.apk.resolve()
root = Path(__file__).resolve().parent.parent
sdk = Path(os.environ.get('ANDROID_HOME', os.environ.get('ANDROID_SDK_ROOT', '')))
tools = sdk / 'build-tools/36.0.0'
suffix = '.exe' if os.name == 'nt' else ''
java = Path(os.environ['JAVA_HOME']) / ('bin/java' + suffix) if os.environ.get('JAVA_HOME') else 'java'

def command(arguments):
    return subprocess.check_output([str(value) for value in arguments], text=True, encoding='utf-8')

def badging_for(path):
    return command([tools / ('aapt2' + suffix), 'dump', 'badging', path])

def signing_certificate(path):
    signing = command([java, '-jar', tools / 'lib/apksigner.jar', 'verify', '--verbose', '--print-certs', path])
    assert 'Verified using v2 scheme (APK Signature Scheme v2): true' in signing
    assert re.search(r'^Number of signers: 1$', signing, re.M), 'Expected one release signing identity.'
    return re.search(r'Signer #1 certificate SHA-256 digest: (\S+)', signing).group(1)

badging = badging_for(apk)
assert "name='com.sparcgx.salarymate'" in badging, 'Keep the independent Android package identity.'
assert re.search(r"^(?:minSdkVersion|sdkVersion):'24'$", badging, re.M)
assert "targetSdkVersion:'36'" in badging
assert "launchable-activity: name='com.salarymate.personal.MainActivity'" in badging
assert 'application-debuggable' not in badging
certificate = signing_certificate(apk)
command([tools / ('zipalign' + suffix), '-c', '-P', '16', '4', apk])
with ZipFile(apk) as archive:
    assert archive.testzip() is None
    names = archive.namelist()
    assert len(names) == len(set(names)), 'Duplicate APK entries.'
    manifest = json.loads(archive.read('assets/public/android-asset-manifest.json'))
    assert manifest == json.loads((root / 'native-android/www/android-asset-manifest.json').read_bytes()), 'Asset manifest differs from this build.'
    revision = re.fullmatch(r'5\.0\.0-dev\.2-R(\d+)', manifest['version'])
    if revision:
        version_code = 5000000 + int(revision.group(1))
    else:
        package = json.loads((root / 'native-android/package.json').read_text(encoding='utf-8'))
        gradle = (root / 'native-android/android/app/build.gradle').read_text(encoding='utf-8')
        assert manifest['version'] == package['version'], 'Native and bundled web versions differ.'
        assert re.search(r'versionName "([^"]+)"', gradle).group(1) == manifest['version']
        version_code = int(re.search(r'versionCode (\d+)', gradle).group(1))
    assert f"versionCode='{version_code}'" in badging
    assert f"versionName='{manifest['version']}'" in badging
    assert manifest['files'] and len({entry['path'] for entry in manifest['files']}) == len(manifest['files'])
    for entry in manifest['files']:
        data = archive.read('assets/public/' + entry['path'])
        assert len(data) == entry['bytes'], entry['path']
        assert hashlib.sha256(data).hexdigest() == entry['sha256'], entry['path']
        source = root / 'native-android/www' / entry['path']
        assert data == source.read_bytes(), entry['path']
    config = json.loads(archive.read('assets/capacitor.config.json'))
    assert config['appId'] == 'com.sparcgx.salarymate'
    assert config['server'] == {'hostname': 'salarymate.sparcgx2420.chatgpt.site', 'androidScheme': 'https'}
    assert not any(name.lower().endswith(('.p12', '.pfx', '.key', '.jks', '.pem', '.dpapi', '.keystore', 'signing.json')) for name in names)
    assert 'classes.dex' in names
    assert certificate == '258b708bf3925bd85757e675e5dfdb5991533ec6019ff12b172650c11b77cb3a', 'Unexpected release signing certificate'
    index = archive.read('assets/public/index.html').decode()
    if manifest['version'].startswith(('7.', '8.')):
        assert "application-label:'薪伴 SalaryMate'" in badging
        assert set(re.findall(r"'([^']+)'", re.search(r'^native-code: (.+)$', badging, re.M).group(1))) == {
            'arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'}
        assert set(re.findall(r"^uses-permission: name='([^']+)'", badging, re.M)) == {
            'android.permission.INTERNET', 'android.permission.USE_BIOMETRIC',
            'android.permission.USE_FINGERPRINT', 'com.sparcgx.salarymate.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'}
        assert manifest['source'] == f"releases/web/v{manifest['version']}/SalaryMate.html"
        assert archive.read('assets/public/offline-source.bin') == (root / manifest['source']).read_bytes()
        assert hashlib.sha256(archive.read('assets/public/offline-source.bin')).hexdigest() == 'b3dcfeffd9ac714d653c654005c95627ebdee0ba21a886677dee5f02b8f866d1'
        assert archive.read('assets/public/android-mobile.js') == (root / 'scripts/lib/android-mobile.js').read_bytes()
        assert archive.read('assets/public/android-legacy-backup.js') == (root / 'scripts/lib/android-legacy-backup.js').read_bytes()
        assert index.index('android-runtime.js') < index.index('android-legacy-backup.js') < index.index('android-mobile.js') < index.index('id="smx-shell"')
        assert "var SHELL_VERSION = '" + manifest['version'] + "';" in index
        assert len([e for e in manifest['files'] if e['path'].endswith('.webp')]) == 21
        assert not re.search(r'id="smx-ui-v[567]"', index)
        assert 'ORDER.includes(current)' in index
        assert 'Android v8.7.4' in index and 'SalaryMateMobile.applyScope' in index
        assert '薪伴 SalaryMate' in index and '從舊版匯入備份' in index and '直接覆蓋安裝' not in index
        assert b'window.SalaryMateLegal' in archive.read('assets/public/android-legal.js')
        for ui in ('v7', 'v6', 'v5'):
            script = archive.read(f'assets/public/android-{ui}.js').decode()
            match = re.fullmatch(r'document\.write\((.+)\);\n', script, re.S)
            document = json.loads(match.group(1))
            assert 'salarymate_v5_full_state' in document and 'SCHEMA_VERSION = 15' in document
            if ui == 'v5':
                assert "new URL('./android-legal.js',document.baseURI)" in document
                assert 'accept="application/json,application/octet-stream,.json,.salarymate"' in document
            else:
                assert 'SalaryMateMobile.saveFile' in document and 'SalaryMateMobile.reviewImport' in document
        assert 'app.js' not in [e['path'] for e in manifest['files']]
        assert config['appName'] == "薪伴 SalaryMate"
        assert "script-src-attr 'none'" in index
    else:
        assert index.index('android-runtime.js') < index.index('android-legacy-backup.js') < index.index('legal-data.js') < index.index('startup.js?v=')
        assert 'data-startup-style' in index
        assert 'accept="application/json,application/octet-stream,.json,.salarymate"' in index
        assert b'salarymate_v5_full_state' in archive.read('assets/public/app.js')
    assert "frame-src 'none'" in index
    assert 'root.SalaryMatePortable' in archive.read('assets/public/android-runtime.js').decode()
    assert archive.read('assets/public/android-runtime.js') == (root / 'scripts/lib/android-runtime.js').read_bytes()

legacy = None
if args.legacy_apk:
    previous = args.legacy_apk.resolve()
    legacy_hash = hashlib.sha256(previous.read_bytes()).hexdigest()
    assert legacy_hash == '3320f22f65bbb4714a50c33e2d06684f6db21c23aca1f7dc010f32d6fa72bd4d'
    previous_badging = badging_for(previous)
    assert "name='com.salarymate.personal.dev'" in previous_badging and "versionCode='7070802'" in previous_badging
    legacy_cert = signing_certificate(previous)
    assert legacy_cert == 'f8fd14dcf2a0fceb654bbdaacaf9c73bbd5a6d61088ea7b48bf9139c11107877'
    assert legacy_cert != certificate
    with ZipFile(previous) as zipped:
        previous_config = json.loads(zipped.read('assets/capacitor.config.json'))
        assert previous_config['appId'] != config['appId']
    legacy = {'file': previous.name, 'versionCode': 7070802, 'applicationId': previous_config['appId'],
              'certificateSHA256': legacy_cert, 'sha256': legacy_hash, 'sameSigningIdentity': False,
              'canUpdateInPlace': False, 'migration': 'export-import', 'separatePackage': True}
baseline = None
if args.baseline_apk:
    previous = args.baseline_apk.resolve()
    previous_badging = badging_for(previous)
    assert "name='com.sparcgx.salarymate'" in previous_badging, 'Previous APK has a different package identity.'
    assert signing_certificate(previous) == certificate, 'The update signing identity changed.'
    previous_code = int(re.search(r"versionCode='(\d+)'", previous_badging).group(1))
    assert version_code > previous_code, 'An upgrade needs a higher versionCode.'
    with ZipFile(previous) as archive:
        previous_config = json.loads(archive.read('assets/capacitor.config.json'))
        assert previous_config['server'] == config['server'], 'WebView storage origin changed.'
    baseline = {'file': previous.name, 'versionCode': previous_code,
                'sha256': hashlib.sha256(previous.read_bytes()).hexdigest(),
                'sameSigningIdentity': True, 'sameStorageOrigin': True}

result = {'version': manifest['version'], 'applicationId': 'com.sparcgx.salarymate', 'versionCode': version_code,
          'minSdk': 24, 'targetSdk': 36, 'assetHashesVerified': len(manifest['files']), 'signatureV2': 'PASS',
          'zipAlignment16KB': 'PASS', 'certificateSHA256': certificate, 'bytes': apk.stat().st_size,
          'sha256': hashlib.sha256(apk.read_bytes()).hexdigest(), 'baselineUpgradeCompatibility': baseline,
          'legacyCoexistence': legacy, 'deviceInstallAndVisual': 'PENDING', 'browserOrEmulatorUsed': False}
if args.report:
    args.report.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(result, ensure_ascii=False))
