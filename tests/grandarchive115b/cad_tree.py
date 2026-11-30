"""XCAF assembly reader: stable label paths permit duplicate manufacturer part names."""
import cadquery as cq
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString,TCollection_AsciiString
from OCP.TDF import TDF_Label,TDF_LabelSequence,TDF_Tool
from OCP.TDataStd import TDataStd_Name
from OCP.XCAFDoc import XCAFDoc_DocumentTool,XCAFDoc_ColorSurf,XCAFDoc_ColorGen
from OCP.Quantity import Quantity_Color

def load(path):
 doc=TDocStd_Document(TCollection_ExtendedString('archive'))
 reader=STEPCAFControl_Reader();reader.SetNameMode(True);reader.SetColorMode(True)
 assert reader.ReadFile(str(path))==1;assert reader.Transfer(doc)
 colortool=XCAFDoc_DocumentTool.ColorTool_s(doc.Main())
 def colors(shape):
  result=[]
  for solid in shape.Solids():
   color=Quantity_Color();found=colortool.GetColor(solid.wrapped,XCAFDoc_ColorSurf,color) or colortool.GetColor(solid.wrapped,XCAFDoc_ColorGen,color)
   result.append([color.Red(),color.Green(),color.Blue()] if found else None)
  return result
 tool=XCAFDoc_DocumentTool.ShapeTool_s(doc.Main());roots=TDF_LabelSequence();tool.GetFreeShapes(roots)
 def visit(label):
  entry=TCollection_AsciiString();TDF_Tool.Entry_s(label,entry)
  attr=TDataStd_Name();name=attr.Get().ToExtString() if label.FindAttribute(TDataStd_Name.GetID_s(),attr) else entry.ToCString()
  target=TDF_Label();ref=tool.GetReferredShape_s(label,target)
  definition=target if ref else label
  da=TDataStd_Name();part=da.Get().ToExtString() if definition.FindAttribute(TDataStd_Name.GetID_s(),da) else name
  children=TDF_LabelSequence();tool.GetComponents_s(definition,children)
  obj={'id':entry.ToCString(),'name':name,'part':part,'location':cq.Location(tool.GetLocation_s(label)),'children':[visit(children.Value(i)) for i in range(1,children.Length()+1)]}
  if not obj['children']:
   obj['shape']=cq.Shape.cast(tool.GetShape_s(definition));obj['solidColors']=colors(obj['shape'])
  return obj
 return [visit(roots.Value(i)) for i in range(1,roots.Length()+1)]
if __name__=='__main__':
 import sys,json
 from pathlib import Path
 for folder in Path(sys.argv[1]).glob('SV-0*'):
  if not any(s in folder.name for s in ['010','011','012','013','017']):continue
  p=next((folder/'master').iterdir());roots=load(p);rows=[]
  def walk(n,loc=cq.Location()):
   loc=loc*n['location']
   if 'shape'in n:
    b=n['shape'].located(loc).BoundingBox();rows.append({'id':n['id'],'name':n['name'],'part':n['part'],'bounds':[b.xmin,b.ymin,b.zmin,b.xmax,b.ymax,b.zmax],'solids':len(n['shape'].Solids())})
   for c in n['children']:walk(c,loc)
  for n in roots:walk(n)
  Path('../grandarchive-inspection/'+folder.name+'.json').write_text(json.dumps(rows,indent=2));print(folder.name,len(rows),sum(r['solids'] for r in rows),flush=True)
