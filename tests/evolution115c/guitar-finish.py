"""Material-only finishing of source-derived, healed geometry; no mesh substitution."""
import json,struct,sys,hashlib
from pathlib import Path
import numpy as np
p=Path(sys.argv[1]);out=Path(sys.argv[2]);b=p.read_bytes();size=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+size]);binary=bytearray(b[28+size:]);
def array(i):
 a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];return np.frombuffer(binary,dtype='<f4',count=a['count']*3,offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3).copy()
cream=len(g['materials']);g['materials'].append({'name':'EVOLUTION cream polymer','pbrMetallicRoughness':{'baseColorFactor':[.78,.68,.47,1],'metallicFactor':0,'roughnessFactor':.4}})
for m in g['meshes']:
 if m['name']=='pick.guard':
  for pr in m['primitives']:pr['material']=cream
 if m['name']=='neck_klar':
  for pr in m['primitives']:
   vertices=array(pr['attributes']['POSITION']);normals=array(pr['attributes']['NORMAL']);colors=np.tile(np.array([.16,.025,.012],dtype='<f4'),(len(vertices),1));head=(vertices[:,0]>.46)&(normals[:,2]>.25);colors[head]=[.012,.011,.009]
   binary.extend(b'\0'*((-len(binary))%4));start=len(binary);binary.extend(colors.tobytes());g['bufferViews'].append({'buffer':0,'byteOffset':start,'byteLength':colors.nbytes});g['accessors'].append({'bufferView':len(g['bufferViews'])-1,'componentType':5126,'count':len(colors),'type':'VEC3'});pr['attributes']['COLOR_0']=len(g['accessors'])-1
   pr['material']=len(g['materials']);g['materials'].append({'name':'EVOLUTION neck wood / black headstock face','pbrMetallicRoughness':{'baseColorFactor':[1,1,1,1],'metallicFactor':0,'roughnessFactor':.39}})
g['buffers'][0]['byteLength']=len(binary);j=json.dumps(g,separators=(',',':')).encode();j+=b' '*((-len(j))%4);binary+=b'\0'*((-len(binary))%4);out.write_bytes(struct.pack('<III',0x46546c67,2,28+len(j)+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary)
print('Finished source neck/headstock and pickguard materials; all source nodes and geometry retained')
