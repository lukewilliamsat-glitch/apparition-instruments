import cadquery as cq,json
from pathlib import Path
root=Path('../grandarchive-cad');out=Path('../grandarchive-inspection');out.mkdir(exist_ok=True)
for folder in ['SV-010_Single_Coil','SV-011_Humbucker','SV-012_Toggle','SV-013_Output_Jack','SV-017_Les_Paul_Provisional']:
 p=next((root/folder/'master').iterdir());a=cq.Assembly.load(str(p),importType='STEP');rows=[]
 for path,obj in a.traverse():
  if not obj.obj:continue
  b=obj.obj.BoundingBox();rows.append({'path':path,'name':obj.name,'type':type(obj.obj).__name__,'solids':len(obj.obj.Solids()),'bounds':[b.xmin,b.ymin,b.zmin,b.xmax,b.ymax,b.zmax],'location':obj.loc.toTuple(),'color':obj.color.toTuple() if obj.color else None})
 (out/(folder+'.json')).write_text(json.dumps(rows,indent=2));print(folder,len(rows),'leaf components',sum(r['solids'] for r in rows),'solids',flush=True);print([(r['name'],r['solids']) for r in rows[:12]],flush=True)
