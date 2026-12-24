"""Build the hosted Supabase Auth templates from the reviewed copy. No network."""
import argparse
from html import escape
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent
MESSAGES = json.loads((ROOT / 'messages.json').read_text())
HOST = 'https://apparitioninstruments.co.uk'
FONT = 'Arial,Helvetica,sans-serif'
TYPE = 'Georgia,\'Times New Roman\',serif'
TABLE = 'role="presentation" border="0" cellpadding="0" cellspacing="0"'
FIELDS = ('subject','preview','section','headline','body','safety')

def body(row):
    assert all(row.get(k) for k in FIELDS)
    r = {k: escape(v, quote=False) for k,v in row.items() if isinstance(v,str)}
    action = ''
    if 'action' in r:
        action = f'''<table {TABLE} class="cta" style="margin:0;border-collapse:separate"><tr>
<td align="center" bgcolor="#e6bd77" style="background-color:#e6bd77;border-radius:3px;mso-padding-alt:16px 25px">
<a href="{{{{ .ConfirmationURL }}}}" style="display:block;padding:16px 25px;font:700 16px/20px {FONT};text-align:center;color:#191711;text-decoration:none;border-radius:3px;mso-padding-alt:0">{r["action"]}</a>
</td></tr></table>'''
    elif row.get('code'):
        action = f'''<table {TABLE} width="100%"><tr>
<td align="center" bgcolor="#1c1c19" style="padding:14px 2px;color:#f4ce8b;border:1px solid #88704b;font:700 27px/36px Consolas,monospace;letter-spacing:4px">{{{{ .Token }}}}</td>
</tr></table>'''
    hint = f'<p style="margin:20px 0 0;color:#ded7c8;font:14px/22px {FONT}">{r["hint"]}</p>' if 'hint' in r else ''
    return f'''<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>{r["subject"]}</title>
<style>
body,table,td,a{{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}}
table,td{{mso-table-lspace:0;mso-table-rspace:0}}
@media only screen and (max-width:500px){{
.frame{{padding:10px 6px!important}}.mast{{padding:8px 20px!important}}
.inside{{padding:26px 22px 28px!important}}.foot{{padding:20px 22px!important}}
h1{{font-size:31px!important;line-height:35px!important}}.cta{{width:100%!important}}
.player{{width:63px!important}}.gap{{width:12px!important}}
}}
</style>
</head>
<body style="margin:0;padding:0;background-color:#151514;color:#f4efe6;font-family:{FONT}">
<div style="display:none;overflow:hidden;max-height:0;font-size:1px;line-height:1px;mso-hide:all">{r["preview"]}</div>
<table {TABLE} width="100%" bgcolor="#151514" style="width:100%;background-color:#151514">
<tr><td class="frame" align="center" style="padding:28px 12px">
<!--[if mso]><table {TABLE} width="600"><tr><td><![endif]-->
<table {TABLE} width="100%" bgcolor="#262621" style="width:100%;max-width:600px;border:1px solid #504433;background-color:#262621">
<tr><td class="mast" bgcolor="#20201c" style="padding:10px 36px;background-color:#20201c;border-bottom:2px solid #bd9354">
<table {TABLE} width="100%"><tr>
<td align="left" valign="middle" style="color:#e6bd77;font:700 19px/23px {TYPE}">
<img src="{HOST}/assets/apparition-logo-email.png" width="255" alt="Apparition Instruments" style="display:block;border:0;width:100%;max-width:255px;height:auto;color:#e6bd77;font:700 19px/23px {TYPE}">
</td>
<td class="gap" width="20">&nbsp;</td>
<td class="player" width="86" align="right" valign="middle">
<img src="{HOST}/assets/the-violinist-email.png" width="86" alt="" style="display:block;border:0;width:100%;max-width:86px;height:auto">
</td></tr></table>
</td></tr>
<tr><td class="inside" style="padding:34px 36px 32px;text-align:left;overflow-wrap:anywhere;word-break:break-word;color:#f4efe6">
<p style="margin:0 0 12px;color:#dcb777;font:700 11px/16px {FONT};letter-spacing:2px">{r["section"].upper()}</p>
<h1 style="margin:0 0 16px;color:#fff3db;font:normal 37px/43px {TYPE};letter-spacing:-0.7px">{r["headline"]}</h1>
<p style="margin:0 0 {24 if action else 0}px;color:#f4efe6;font:16px/25px {FONT}">{r["body"]}</p>
{action}
{hint}
<table {TABLE} width="100%"><tr><td height="23" style="height:23px;line-height:23px;font-size:1px">&nbsp;</td></tr>
<tr><td style="border-top:1px solid #514b3d;padding-top:18px;color:#cec7b8;font:14px/22px {FONT}">{r["safety"]}</td></tr></table>
</td></tr>
<tr><td class="foot" bgcolor="#1d1d1b" style="padding:21px 36px 24px;text-align:left;background-color:#1d1d1b;border-top:1px solid #403b32">
<p style="margin:0 0 12px;font:700 14px/21px {FONT}"><a href="{HOST}/contact/" style="color:#e5bf7e;text-decoration:underline">Contact the workshop</a></p>
<p style="margin:0;color:#bfb9ac;font:12px/19px {FONT}">Apparition Instruments Limited<br>Registered in England &amp; Wales · Company No. 17454761<br>46 Sherwood Road, Rainworth, Mansfield, NG21 0LJ</p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>'''

def build(check=False):
    results = {'subjects.json':json.dumps({k:v['subject'] for k,v in MESSAGES.items()},ensure_ascii=False,indent=2)+'\n'}
    results.update({'templates/'+k+'.html':body(row) for k,row in MESSAGES.items()})
    for name, content in results.items():
        path = ROOT / name
        if check:
            assert path.read_text() == content, 'Rebuild '+name
        else:
            path.parent.mkdir(exist_ok=True)
            path.write_text(content)
    assert {p.stem for p in (ROOT/'templates').glob('*.html')} == set(MESSAGES)
    print('Verified' if check else 'Built',len(MESSAGES),'account email templates')

if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--check',action='store_true')
    build(cli.parse_args().check)
