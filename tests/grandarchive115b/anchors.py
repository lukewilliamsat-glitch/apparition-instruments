"""Measure source circular connection openings; no electrical identities are inferred."""
from pathlib import Path
import cadquery as cq,json,sys
from OCP.gp import gp_Pnt
from cad_tree import load
root,models=map(Path,sys.argv[1:]);
for sid,folder in [('SV-010','SV-010_Single_Coil'),('SV-012','SV-012_Toggle'),('SV-013','SV-013_Output_Jack')]:
 p=next((root/folder/'master').iterdir());rs=load(p);anchors={}
 def circles(shape,loc):
  result=[]
  for e in shape.Edges():
   if e.geomType()!='CIRCLE':continue
   radius=e.radius()
   if not .3<=radius<=3:continue
   xyz=e.arcCenter().toTuple();v=gp_Pnt(*xyz).Transformed(loc.wrapped.Transformation());result.append((radius,[round(v.X(),5),round(v.Y(),5),round(v.Z(),5)]))
  return result
 def walk(n,world=cq.Location()):
  world=world*n['location'];shape=n.get('shape');name=n['part']
  if shape is not None and len(shape.Faces()):
   if sid=='SV-010' and 'SOLDER_RIVET' in name:
    cs=circles(shape,world)
    if cs:anchors['solder-rivet-'+str(len(anchors)+1)]=min(cs,key=lambda c:c[0])[1]
   elif sid=='SV-013' and ('signal' in name.lower() or 'shield' in name.lower()):
    cs=circles(shape,world)
    if cs:anchors[name+'-geometric-opening']=max(cs,key=lambda c:c[1][2] if 'signal' in name.lower() else c[1][1])[1]
   elif sid=='SV-012':
    for i,solid in enumerate(shape.Solids()):
     color=(n.get('solidColors') or [None]*len(shape.Solids()))[i]
     if color and color[0]>.8 and color[1]>.4 and color[2]<.4:
      cs=circles(solid,world)
      if cs:anchors['contact-plate-'+str(i+1)+'-opening']=min(cs,key=lambda c:c[1][2])[1]
  for c in n['children']:walk(c,world)
 for n in rs:walk(n)
 if sid=='SV-012':anchors['mounting-axis']=[10.015,-3.953,32.5];anchors['lever-reference']=[10.015,-3.953,39.9]
 meta=json.loads((models/(sid.lower()+'.json')).read_text());meta['anchorsMM']=anchors;meta['anchorProvenance']='Measured source circular openings/explicit mounting reference; no tip/ring/sleeve, conductor or switch-state identity verified.';(models/(sid.lower()+'.json')).write_text(json.dumps(meta,indent=2));print(sid,len(anchors),'measured geometric anchors',flush=True)
