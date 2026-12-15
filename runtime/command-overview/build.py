from pathlib import Path
import shutil,sys
dest=Path(sys.argv[1])/'admin'
for name in ['panels.css','panels.mjs','overview.mjs']:
 shutil.copy(Path(__file__).with_name(name),dest/name)
p=dest/'overview/index.html'
s=p.read_text().replace('overview.mjs?build=nocturne90-dashboard','overview.mjs?build=commandB').replace('</head>','<link rel="stylesheet" href="/admin/panels.css?v=1"></head>').replace('<h1>Overview</h1>','<h1>Workspace Overview</h1>')
p.write_text(s)
