import subprocess,sys
from pathlib import Path
site=Path(sys.argv[1])
subprocess.run([sys.executable,str(Path(__file__).resolve().parents[1]/'architect113/fixture.py'),str(site)],check=True)
p=site/'les-paul-kits/diagram.mjs'
p.write_text(p.read_text().replace("state.bleed==='none'?'none':'duncan'","({'bleed-cap':'cap','bleed-prs':'prs','bleed-duncan':'duncan','bleed-premium':'duncan'})[state.bleed]||'none'"))
p=site/'fixture.html'
p.write_text(p.read_text().replace('<option>duncan</option>',''.join(f'<option>{id}</option>' for id in ('bleed-cap','bleed-prs','bleed-duncan','bleed-premium'))))
