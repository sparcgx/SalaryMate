"""Build the public TPEx seed from 180 dated CC-compatible OGDL files.
Usage: python scripts/v874/tpex-pack.py DIR_WITH_YYYY-MM-DD_CSV
Fetch with --download from the immutable manifest's candidate trading dates.
Output contains no user data, quotes from other providers or imputed prices.
"""
import argparse,csv,hashlib,json,re,time,urllib.request
from datetime import date
from pathlib import Path
from decimal import Decimal
ROOT=Path(__file__).resolve().parents[2]
MANIFEST=Path(__file__).with_name('tpex-days.json')
URL='https://www.tpex.org.tw/web/stock/aftertrading/otc_quotes_no1430/stk_wn1430_result.php?l=zh-tw&o=data&se=EW&d='
def require(x,msg):
    if not x: raise ValueError(msg)
def packed(value,change):
    if value=='----': return '-'
    require(re.fullmatch(r'(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]{1,4})?',value),value)
    num=Decimal(value.replace(',',''))
    require(0<num<10000000,value)
    # P=ex-rights, D=ex-dividend. Both are unadjusted.
    flag={'除權':'P','除息':'D','除權息':'P'}.get(change,'')
    require(flag or re.fullmatch(r'[+-]?[\d,.]+',change),change)
    return flag+format(num.normalize(),'f')
def parse(raw,day):
    rows=[v for v in csv.reader(raw.decode('utf-8-sig').splitlines()) if v]
    require(rows[0][:5]==['資料日期','代號','名稱','收盤','漲跌'],day)
    require(650<len(rows)<3000,day)
    parsed={}
    for r in rows[1:]:
        require(len(r)==16 and r[0]==day.replace('/','') and re.fullmatch('[0-9A-Z]{2,12}',r[1]) and r[1] not in parsed,day)
        parsed[r[1]]=packed(r[3],r[4])
    require(sum(x!='-' for x in parsed.values())>=550,day)
    return parsed
def main():
    cli=argparse.ArgumentParser()
    cli.add_argument('folder',type=Path)
    cli.add_argument('--download',action='store_true')
    cli.add_argument('--out',type=Path,default=ROOT/'server/tpex-archive-874.mjs')
    a=cli.parse_args()
    entries=json.loads(MANIFEST.read_text(encoding='utf8'))
    days=list(entries)
    require(len(days)==180 and days==sorted(set(days)),'dates')
    columns={}
    for index,k in enumerate(days):
        d=date.fromisoformat(k)
        roc=f'{d.year-1911:03d}/{d.month:02d}/{d.day:02d}'
        path=a.folder/(k+'.csv')
        if a.download and not path.is_file():
            path.parent.mkdir(exist_ok=True,parents=True)
            with urllib.request.urlopen(URL+roc,timeout=20) as res: raw=res.read(1048576)
            time.sleep(1.25)
            parse(raw,roc)
            path.write_bytes(raw)
        raw=path.read_bytes()
        require(hashlib.sha256(raw).hexdigest()==entries[k],k+' file changed; verify any corrections before refreshing the manifest')
        for symbol,price in parse(raw,roc).items():
            if symbol not in columns: columns[symbol]=['']*len(days)
            columns[symbol][index]=price
        if k==days[-1]:
            rows=list(csv.reader(raw.decode('utf-8-sig').splitlines()))[1:]
            # Name, net change and volume are used only for the final session.
            final={v[1]:[v[2],v[4],v[8]] for v in rows if v}
    head='''// Generated via scripts/v874/tpex-pack.py. Unadjusted, no interpolation.
// 金融監督管理委員會證券期貨局／證券櫃檯買賣中心 2026 年「上櫃股票收盤行情」
// https://data.gov.tw/dataset/11371 （交易日期見 days，取代號、收盤及除權息標記）
// 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，
// 使用者於遵守本條款各項規定之前提下，得利用之。https://data.gov.tw/license
export const TPEX_ARCHIVE_874='''
    obj={'days':days,'closes':{s:','.join(v) for s,v in sorted(columns.items())},'final':final}
    payload=(head+json.dumps(obj,indent=1,ensure_ascii=False)+';\n').encode('utf8')
    a.out.write_bytes(payload)
    print(len(days),len(columns),len(payload),hashlib.sha256(payload).hexdigest())
if __name__=='__main__': main()
