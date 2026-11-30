"""Owner STEP -> analytic-normal glTF. Original masters are read only, never rewritten.
CadQuery 2.7 / OCP. Output in metres: +Y shaft, +Z terminal bank, origin rear case plane.
"""
import sys,json,struct,hashlib,math,re
from pathlib import Path
from collections import defaultdict
import numpy as np
import cadquery as cq
from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepLib import BRepLib_ToolTriangulatedShape
from OCP.TopLoc import TopLoc_Location
from OCP.TopAbs import TopAbs_REVERSED
src,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
MATS={
 'recessed':([.79,.81,.83],1,.285),'casing':([.79,.81,.83],1,.285),
 'plate':([.68,.70,.69],1,.345),'bushing':([.70,.665,.56],1,.33),
 'shaft':([.81,.79,.70],1,.29),'terminals':([.72,.75,.76],1,.39),
 'phenolic':([.30,.16,.065],0,.66),'insulator':([.085,.075,.06],0,.75),
 'switch_housing':([.25,.27,.28],.85,.42)}
configs=[('SV-007','Alpha_Standard','Alpha standard',np.eye(3),np.array([-4.5921,7.4125,-26.9865])),
 ('SV-008','Alpha_Push_Pull','Alpha push/pull',np.array([[-1,0,0],[0,0,-1],[0,-1,0]]),np.array([8.89,-.508,5.08])),
 ('SV-009','Bourns_24mm','Bourns 24 mm',np.array([[.5,0,math.sqrt(3)/2],[0,1,0],[-math.sqrt(3)/2,0,.5]]),np.array([0,22.3,0]))]
records=[]
for sid,folder,title,R,offset in configs:
 if sid!='SV-009':continue
 p=next(p for p in (src/folder).iterdir() if p.suffix.lower() in ['.step','.stp'])
 data=p.read_bytes();shape=cq.importers.importStep(str(p)).val();solids=shape.Solids()
 BRepMesh_IncrementalMesh(shape.wrapped,.018,False,.075,True).Perform()
 groups=defaultdict(lambda:[[],[],[]]);bodyinfo=[]
 for bi,body in enumerate(solids):
  bb=body.BoundingBox();bodyinfo.append({'body':bi,'volumeMM3':round(body.Volume(),5),'faces':len(body.Faces()),'boundsMM':[bb.xmin,bb.ymin,bb.zmin,bb.xmax,bb.ymax,bb.zmax]})
  for face in body.Faces():
   x,y,z=face.Center().toTuple();cx,cy,cz=R@np.array([x,y,z])+offset
   if sid=='SV-007':
    mat='phenolic' if bi==0 else 'terminals' if bi in range(2,8) else 'insulator' if bi==9 else 'shaft' if bi==10 else ('recessed' if y<-7.1 else 'casing') if bi==11 else ('bushing' if y>.84 else 'plate') if bi==1 else 'plate'
   elif sid=='SV-008':
    mat='phenolic' if bi in [1,9] else 'terminals' if bi in list(range(2,8))+list(range(13,19)) else 'bushing' if bi==11 else 'shaft' if bi==12 else 'insulator' if bi==8 else 'switch_housing' if bi==0 else 'plate'
   else:
    radial=math.hypot(x,z)
    mat='shaft' if bi==0 or y>.1 else 'bushing' if y>-11.5 and radial<6 else 'terminals' if cz>12.2 and y<-14.95 else 'phenolic' if cz>9 and -14.91<=y<=-13.19 and face.geomType() not in ['TORUS','CYLINDER'] else 'recessed' if y<-21.7 and radial<12.2 else 'casing' if y<-15 and cz<12.2 else 'plate'
   key=(bi,mat);verts,norms,indices=groups[key];base=len(verts)
   loc=TopLoc_Location();tri=BRep_Tool.Triangulation_s(face.wrapped,loc)
   if tri is None:continue
   BRepLib_ToolTriangulatedShape.ComputeNormals_s(face.wrapped,tri)
   transform=loc.Transformation();reverse=face.wrapped.Orientation()==TopAbs_REVERSED
   for i in range(1,tri.NbNodes()+1):
    v=tri.Node(i).Transformed(transform);n=tri.Normal(i).Transformed(transform)
    verts.append(((R@np.array([v.X(),v.Y(),v.Z()])+offset)*.001).tolist())
    nn=R@np.array([n.X(),n.Y(),n.Z()]);norms.append((nn*(-1 if reverse else 1)).tolist())
   for i in range(1,tri.NbTriangles()+1):
    a,b,c=tri.Triangle(i).Get();indices.extend([base+a-1,base+(c if reverse else b)-1,base+(b if reverse else c)-1])
 binary=bytearray();views=[];accessors=[];meshes=[];nodes=[];materialnames=list(MATS)
 def accessor(a,kind,component):
  a=np.array(a,dtype={'5126':'<f4','5125':'<u4'}[str(component)]);a=a.reshape((-1,3)) if kind=='VEC3' else a.reshape(-1)
  while len(binary)%4:binary.append(0)
  start=len(binary);binary.extend(a.tobytes());vi=len(views);views.append({'buffer':0,'byteOffset':start,'byteLength':a.nbytes})
  ac={'bufferView':vi,'componentType':component,'count':len(a),'type':kind}
  if kind=='VEC3':ac.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
  accessors.append(ac);return len(accessors)-1
 count=0
 for (bi,mat),(v,n,ind) in groups.items():
  if not ind:continue
  mi=len(meshes);name=f'{sid}_'+('shaft' if mat=='shaft' else 'body_'+str(bi))+'_'+mat
  meshes.append({'name':name,'primitives':[{'attributes':{'POSITION':accessor(v,'VEC3',5126),'NORMAL':accessor(n,'VEC3',5126)},'indices':accessor(ind,'SCALAR',5125),'material':materialnames.index(mat)}]})
  nodes.append({'name':name,'mesh':mi,'extras':{'source_body_index':bi,'surface':mat,'specimen':sid}});count+=len(ind)//3
 materials=[{'name':'TRINITY '+name,'pbrMetallicRoughness':{'baseColorFactor':[*rgb,1],'metallicFactor':metal,'roughnessFactor':rough}} for name,(rgb,metal,rough) in MATS.items()]
 allv=np.array([v for value in groups.values() for v in value[0]])*1000
 rec={'id':sid,'title':title,'sourceFile':p.name,'sourceSHA256':hashlib.sha256(data).hexdigest(),'sourceBytes':len(data),'sourceBodies':len(solids),'sourceFaceCount':sum(len(s.Faces()) for s in solids),'sourceColors':sorted(set(re.findall(r'COLOUR_RGB[^;]+',data.decode(errors='replace')))),'triangles':count,'minMM':allv.min(axis=0).round(4).tolist(),'maxMM':allv.max(axis=0).round(4).tolist(),'dimensionsMM':np.ptp(allv,axis=0).round(4).tolist(),'sourceTransform':{'rotation':R.tolist(),'translationMM':offset.tolist()},'bodies':bodyinfo}
 gltf={'asset':{'version':'2.0','generator':'TRINITY115A CadQuery2.7/OCP analytic face normals'},'scene':0,'scenes':[{'nodes':list(range(len(nodes)))}],'nodes':nodes,'meshes':meshes,'materials':materials,'buffers':[{'byteLength':len(binary)}],'bufferViews':views,'accessors':accessors,'extras':{'specimen':sid,'units':'metres','partNumberVerified':False}}
 js=json.dumps(gltf,separators=(',',':')).encode();js+=b' '*((-len(js))%4);binary+=b'\0'*((-len(binary))%4)
 glb=struct.pack('<III',0x46546c67,2,12+8+len(js)+8+len(binary))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary
 (out/(sid.lower()+'.glb')).write_bytes(glb);records.append(rec);print(sid,count,len(glb),rec['dimensionsMM'],flush=True)
(out/'cad-inspection.json').write_text(json.dumps(records,indent=2)+'\n')
