#!/usr/bin/env python3
"""Build the offline web edition from the same source used by the hosted release."""
import argparse
import base64
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def build(art):
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    document = (ROOT / "src/index.template.html").read_text(encoding="utf-8")
    for code in ("v7", "v6", "v5"):
        view = (ROOT / "src" / (code + ".html")).read_text(encoding="utf-8")
        if code == "v5":
            for item in manifest["assets"]:
                data = (art / item["file"]).read_bytes()
                token = "@@SMX_ART:" + item["file"] + "@@"
                if hashlib.sha256(data).hexdigest() != item["sha256"] or view.count(token) != 1:
                    raise ValueError("Artwork mismatch: " + item["file"])
                uri = "data:" + item["mime"] + ";base64," + base64.b64encode(data).decode("ascii")
                view = view.replace(token, uri)
            policy = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)"', view)[1]
            scripts = re.findall(r"<script\b[^>]*>([\s\S]*?)</script>", view, re.IGNORECASE)
            allowed = set(re.search(r"(?:^|;)\s*script-src ([^;]+)", policy)[1].split())
            for script in scripts:
                digest = base64.b64encode(hashlib.sha256(script.encode("utf-8")).digest()).decode("ascii")
                if "'sha256-" + digest + "'" not in allowed:
                    raise ValueError("Offline v5 inline script fails its content security policy")
        document = document.replace("@@SMX_UI_" + code + "@@", json.dumps(view).replace("<", "\\u003c"), 1)
    shell = "\n".join((ROOT / "src" / (name + ".js")).read_text(encoding="utf-8")
                      for name in ("pay-tables", "portfolio", "shell"))
    output = document.replace("@@SMX_SHELL@@", shell, 1).encode("utf-8")
    digest = hashlib.sha256(output).hexdigest()
    if digest != manifest["release_sha256"] or len(output) != manifest["release_bytes"]:
        raise ValueError("Unexpected release digest: " + digest)
    return output, digest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--art-dir", type=Path, default=ROOT.parents[2] / "dist/dev/v5.0.0-dev.2/art")
    args = parser.parse_args()
    data, digest = build(args.art_dir)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_bytes(data)
    print("SHA256", digest, "bytes", len(data))
