"""Correct the stamp normal map's mirrored exterior UV handedness."""
import io
import json
import struct
from PIL import Image, ImageOps

def correct_stamp(glb):
    length,kind=struct.unpack_from('<II',glb,12)
    assert kind==0x4e4f534a
    document=json.loads(glb[20:20+length])
    binary=bytearray(glb[28+length:])
    image=next(item for item in document['images'] if item['name']=='case-stamp-normal')
    view=document['bufferViews'][image['bufferView']]
    start=view.get('byteOffset',0)
    original=Image.open(io.BytesIO(binary[start:start+view['byteLength']])).convert('RGB')
    r,g,b=ImageOps.mirror(original).split()
    corrected=Image.merge('RGB',(ImageOps.invert(r),g,b))
    output=io.BytesIO()
    corrected.save(output,format='PNG',optimize=True)
    payload=output.getvalue()
    view['byteOffset']=len(binary)
    view['byteLength']=len(payload)
    binary.extend(payload)
    binary.extend(bytes(-len(binary)%4))
    document['buffers'][0]['byteLength']=len(binary)
    payload=json.dumps(document,separators=(',',':')).encode()
    payload+=b' '*(-len(payload)%4)
    return (struct.pack('<IIIII',0x46546c67,2,28+len(payload)+len(binary),len(payload),0x4e4f534a)
            +payload+struct.pack('<II',len(binary),0x004e4942)+binary)
