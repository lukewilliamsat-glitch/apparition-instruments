from pathlib import Path
import sys,shutil
dest=Path(sys.argv[1])/'admin/marketplace'
for name in ['workspace.mjs','market.css']:
 shutil.copy(Path(__file__).with_name(name),dest/name)
p=dest/'index.html'
p.write_text(p.read_text().replace('workspace.mjs?build=nexus-autonomy','workspace.mjs?build=marketB').replace('</head>','<link rel="stylesheet" href="/admin/panels.css?v=1"><link rel="stylesheet" href="./market.css?v=1"></head>'))
