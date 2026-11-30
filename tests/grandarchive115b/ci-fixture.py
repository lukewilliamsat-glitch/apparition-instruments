# Disposable renderer fixture only. Never included in the sealed production archive.
import sys,json,shutil,hashlib
from pathlib import Path
site,models=map(Path,sys.argv[1:]);models.mkdir(parents=True,exist_ok=True)
data=(site/'assets/phantasm-home109/sv-001.glb').read_bytes()
for id in ['010','011','012','013','017']:
 (models/('sv-'+id+'.glb')).write_bytes(data)
 (models/('sv-'+id+'.json')).write_text(json.dumps({'glbSHA256':hashlib.sha256(data).hexdigest(),'glbBytes':len(data),'fixtureOnly':True}))
