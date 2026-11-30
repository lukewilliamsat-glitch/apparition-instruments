"""Private CAD conversion. Source hierarchy and duplicate instances retained; masters are read only."""
import sys,json,struct,hashlib,re,subprocess
from pathlib import Path
import numpy as np
import cadquery as cq
from OCP.BRep import BRep_Tool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepLib import BRepLib_ToolTriangulatedShape
from OCP.TopLoc import TopLoc_Location
from OCP.TopAbs import TopAbs_REVERSED
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"grandarchive115b"))
from cad_tree import load
root,out=map(Path,sys.argv[1:3]);out.mkdir(parents=True,exist_ok=True)
selected=sys.argv[3:]
for folder in sorted(root.glob('SV-0*')):
 sid=folder.name.split('_')[0]
 if selected and sid not in selected:continue
 p=next((folder/'master').iterdir());roots=load(p);print(sid,'imported',flush=True)
 # Resolve generic NAUO names to actual source product definitions without inventing labels.
 text=p.read_text(errors='replace');entities=dict(re.findall(r'#(\d+)\s*=\s*(.*?);',text,re.S));names={}
 def product(ref,seen=None):
  seen=set() if seen is None else seen
  if ref in seen:return ''
  seen.add(ref);e=entities.get(ref,'').strip()
  if re.match(r'PRODUCT\s*\(',e):return re.findall("'((?:[^']|'')*)'",e)[0]
  if e.startswith('PRODUCT_DEFINITION'):
   for x in re.findall(r'#(\d+)',e):
    n=product(x,seen)
    if n:return n
  return ''
 for e in entities.values():
  if e.strip().startswith('NEXT_ASSEMBLY_USAGE_OCCURRENCE'):
   strings=re.findall("'((?:[^']|'')*)'",e);refs=re.findall(r'#(\d+)',e)
   if strings and len(refs)>1:names[strings[0]]=product(refs[1])
 binary=bytearray();views=[];accessors=[];meshes=[];nodes=[];materials=[];cache={};mcache={};parts=[];allbounds=[];triangles=0
 def accessor(values,kind,component):
  width={'VEC3':3,'VEC4':4,'SCALAR':1}[kind];a=np.asarray(values,dtype='<f4' if component==5126 else '<u4').reshape((-1,width)) if width>1 else np.asarray(values,dtype='<u4').reshape(-1)
  binary.extend(b'\0'*((-len(binary))%4));start=len(binary);binary.extend(a.tobytes());views.append({'buffer':0,'byteOffset':start,'byteLength':a.nbytes});v={'bufferView':len(views)-1,'componentType':component,'count':len(a),'type':kind}
  if kind=='VEC3':v.update(min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist())
  accessors.append(v);return len(accessors)-1
 def material(name,color=None):
  n=name.lower();kind='metal';rgb=[.58,.61,.63];metal=.9;rough=.32
  if any(x in n for x in ['bobbin','plastic','cover','pick_guard','pickguard','button','tip','partition','insulat','nut_nylon']):kind='plastic';rgb=[.065,.06,.052];metal=0;rough=.42
  if any(x in n for x in ['coil','wire_coil']):kind='copper';rgb=[.36,.11,.035];metal=.82;rough=.44
  if any(x in n for x in ['fingerboard','träskiva']):kind='fingerboard';rgb=[.095,.045,.021];metal=0;rough=.63
  elif 'neck_klar' in n:kind='mahogany';rgb=[.23,.07,.027];metal=0;rough=.38
  if sid=='SV-017' and 'body_shell' in n:kind='sunburst';rgb=[1,1,1];metal=0;rough=.32
  if any(x in n for x in ['magnet','iron_bar']):kind='magnet';rgb=[.11,.105,.10];metal=.5;rough=.62
  if sid in ['SV-012','SV-019','SV-018A','SV-018B'] and color:
   r,g,b=color
   if max(color)<.08:kind='insulator';rgb=[.035,.03,.026];metal=0;rough=.65
   elif r>.4 and b<.04:kind='phenolic';rgb=[.29,.12,.025];metal=0;rough=.66
   elif r>.7 and g>.4 and b<.4:kind='brass';rgb=[.61,.43,.17];metal=.9;rough=.38
  if kind not in mcache:
   mcache[kind]=len(materials);materials.append({'name':'ARCHIVE '+kind,'pbrMetallicRoughness':{'baseColorFactor':[*rgb,1],'metallicFactor':metal,'roughnessFactor':rough},**({'extensions':{'KHR_materials_clearcoat':{'clearcoatFactor':.36,'clearcoatRoughnessFactor':.26}}} if kind in ['sunburst','mahogany'] else {})})
  return mcache[kind],kind
 def mesh(shape,name,color=None):
  nonlocal_dummy=None
  global triangles
  key=(shape,material(name,color)[0])
  if key in cache:return cache[key]
  BRepMesh_IncrementalMesh(shape.wrapped,.035 if sid=='SV-017' else .018,False,.1 if sid=='SV-017' else .075,True).Perform()
  v=[];n=[];indices=[]
  for face in shape.Faces():
   loc=TopLoc_Location();t=BRep_Tool.Triangulation_s(face.wrapped,loc)
   if t is None:continue
   BRepLib_ToolTriangulatedShape.ComputeNormals_s(face.wrapped,t);tr=loc.Transformation();reverse=face.wrapped.Orientation()==TopAbs_REVERSED;base=len(v)
   for i in range(1,t.NbNodes()+1):
    pt=t.Node(i).Transformed(tr);nr=t.Normal(i).Transformed(tr);v.append([pt.X()*.001,pt.Y()*.001,pt.Z()*.001]);n.append([nr.X()*(-1 if reverse else 1),nr.Y()*(-1 if reverse else 1),nr.Z()*(-1 if reverse else 1)])
   for i in range(1,t.NbTriangles()+1):
    a,b,c=t.Triangle(i).Get();indices.extend([base+a-1,base+(c if reverse else b)-1,base+(b if reverse else c)-1])
  if not indices:return None
  mat,kind=material(name,color);attrs={'POSITION':accessor(v,'VEC3',5126),'NORMAL':accessor(n,'VEC3',5126)}
  if kind=='sunburst':
   a=np.asarray(v);lo=a.min(axis=0);hi=a.max(axis=0);u=(a[:,0]-(lo[0]+hi[0])/2)/(hi[0]-lo[0])*2;w=(a[:,1]-(lo[1]+hi[1])/2)/(hi[1]-lo[1])*2;r=np.clip((u*u+w*w)**.5,0,1);edge=np.clip((r-.37)/.63,0,1)**1.35
   bright=np.array([.82,.34,.055]);dark=np.array([.035,.008,.003]);colors=bright[None,:]*(1-edge[:,None])+dark[None,:]*edge[:,None];grain=(np.sin(a[:,0]*9000+a[:,1]*50)*.015)[:,None];colors=np.clip(colors+grain,0,1);attrs['COLOR_0']=accessor(colors,'VEC3',5126)
  index=len(meshes);meshes.append({'name':name,'primitives':[{'attributes':attrs,'indices':accessor(indices,'SCALAR',5125),'material':mat}]});cache[key]=index;triangles+=len(indices)//3;return index
 def walk(obj,parentloc=cq.Location(),path=''):
  name=names.get(obj['name'],obj['part']) or obj['name'];path=path+'/'+obj['id'];loc=parentloc*obj['location'];idx=len(nodes);tr=obj['location'].wrapped.Transformation();matrix=[((1 if c==4 else 0) if r==4 else tr.Value(r,c)*(.001 if c==4 else 1)) for c in range(1,5) for r in range(1,5)]
  # gp_Trsf is affine; its implicit fourth row is not exposed through Value().
  node={'name':sid+':'+path+' · '+name,'matrix':matrix,'extras':{'sourceLabel':obj['id'],'part':name,'group':bool(obj['children'])}};nodes.append(node)
  if sid in ['SV-012','SV-018A','SV-018B'] and 'shape' in obj and len(obj['shape'].Solids())>1:
   split=[]
   for i,solid in enumerate(obj['shape'].Solids()):
    color=(obj.get('solidColors') or [None]*len(obj['shape'].Solids()))[i];m=mesh(solid,name+' / source solid '+str(i+1),color)
    if m is None:continue
    child=len(nodes);nodes.append({'name':sid+':'+path+'/solid-'+str(i+1)+' · '+name+' / source solid '+str(i+1),'mesh':m,'extras':{'sourceLabel':obj['id'],'sourceSolid':i+1}});split.append(child)
    b=solid.located(loc).BoundingBox();bounds=[b.xmin,b.ymin,b.zmin,b.xmax,b.ymax,b.zmax];allbounds.append(bounds);parts.append({'node':child,'id':path+'/solid-'+str(i+1),'name':name+' / source solid '+str(i+1),'boundsMM':bounds,'solids':1,'sourceColor':color})
   node['children']=split
  elif 'shape' in obj and len(obj['shape'].Faces()):
   m=mesh(obj['shape'],name,(obj.get('solidColors') or [None])[0])
   if m is not None:
    node['mesh']=m;b=obj['shape'].located(loc).BoundingBox();bounds=[b.xmin,b.ymin,b.zmin,b.xmax,b.ymax,b.zmax];allbounds.append(bounds);parts.append({'node':idx,'id':path,'name':name,'boundsMM':bounds,'solids':len(obj['shape'].Solids())})
  childids=[walk(c,loc,path) for c in obj['children']]
  if childids:node['children']=node.get('children',[])+childids
  return idx
 rootids=[walk(r) for r in roots]
 bounds=np.array(allbounds);minimum=bounds[:,:3].min(axis=0);maximum=bounds[:,3:].max(axis=0)
 metadata={'id':sid,'sourceFile':p.name,'sourceSHA256':hashlib.sha256(p.read_bytes()).hexdigest(),'sourceBytes':p.stat().st_size,'parts':parts,'dimensionsMM':(maximum-minimum).round(4).tolist(),'minMM':minimum.tolist(),'maxMM':maximum.tolist(),'triangles':triangles,'uniqueMeshes':len(meshes),'leafParts':len(parts),'units':'metres','permission':'unverified_private_only','electrical':'unverified geometric anchors only','limitations':['No exact manufacturer compatibility or electrical conductor mapping verified.','Source geometry and meaningful hierarchy retained; names and duplicate instances are source-derived.']}
 gltf={'asset':{'version':'2.0','generator':'GRAND ARCHIVE 115B CadQuery/OCP'},'scene':0,'scenes':[{'nodes':rootids}],'nodes':nodes,'meshes':meshes,'materials':materials,'buffers':[{'byteLength':len(binary)}],'bufferViews':views,'accessors':accessors,'extensionsUsed':['KHR_materials_clearcoat'],'extras':{'specimen':sid,'dimensionsMM':metadata['dimensionsMM'],'sourceSHA256':metadata['sourceSHA256'],'privateOnly':True}}
 js=json.dumps(gltf,separators=(',',':')).encode();js+=b' '*((-len(js))%4);binary+=b'\0'*((-len(binary))%4);glb=struct.pack('<III',0x46546c67,2,28+len(js)+len(binary))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary
 (out/(sid.lower()+'-raw.glb')).write_bytes(glb);(out/(sid.lower()+'.json')).write_text(json.dumps(metadata,indent=2));print(sid,'meshed',triangles,len(glb),metadata['dimensionsMM'],flush=True)
 subprocess.run([str(Path('../runtime114c/node_modules/.bin/gltfpack').resolve()),'-i',str(out/(sid.lower()+'-raw.glb')),'-o',str(out/(sid.lower()+'.glb')),'-c','-vp','16','-vn','12','-kn','-km','-ke']+(['-si','0.14','-se','0.0003','-slb'] if sid=='SV-017' else []),check=True)
 data=(out/(sid.lower()+'.glb')).read_bytes();packed=json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]]);actual=sum(packed['accessors'][p['indices']]['count']//3 for m in packed['meshes'] for p in m['primitives']);metadata['sourceTessellationTriangles']=metadata['triangles'];metadata['triangles']=actual;metadata.update(glbBytes=len(data),glbSHA256=hashlib.sha256(data).hexdigest());(out/(sid.lower()+'.json')).write_text(json.dumps(metadata,indent=2));print(sid,'packed',len(data),flush=True)
