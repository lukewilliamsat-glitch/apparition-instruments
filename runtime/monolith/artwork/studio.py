import bpy, os, sys, math, json, numpy as np
from mathutils import Vector,Quaternion
from math import pi,cos,sin
sys.path.insert(0,os.getcwd())
D=bpy.data;O=bpy.ops;sc=bpy.context.scene
O.object.select_all(action='SELECT');O.object.delete(use_global=False)
def env(k,d):return float(os.environ.get(k,d))
def place(o):sc.collection.objects.link(o);return o
def base(name,col,metal=.1,r=.4,coat=0,grain=0):
 m=D.materials.new(name);m.use_nodes=True;t=m.node_tree;p=t.nodes.get('Principled BSDF')
 p.inputs['Base Color'].default_value=(*col,1)
 p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=r;p.inputs['Coat Weight'].default_value=coat;p.inputs['Coat Roughness'].default_value=.18
 if grain:
  n=t.nodes.new('ShaderNodeTexNoise');n.inputs['Scale'].default_value=125;n.inputs['Detail'].default_value=3
  b=t.nodes.new('ShaderNodeBump');b.inputs['Strength'].default_value=grain;b.inputs['Distance'].default_value=.009
  t.links.new(n.outputs['Fac'],b.inputs['Height']);t.links.new(b.outputs[0],p.inputs['Normal'])
 return m
materials={}
def mat(n,role):
 if n in materials:return materials[n]
 if 'dipped' in n:
  m=base(n,(.82,.07,.002),0,.235,.42,.18);t=m.node_tree;tex=t.nodes.new('ShaderNodeTexImage');tex.image=D.images.load(os.path.abspath('colour.webp'))
  t.links.new(tex.outputs['Color'],t.nodes.get('Principled BSDF').inputs['Base Color'])
 elif 'satin tin' in n:m=base(n,(.58,.58,.55),.94,.34,.04,.17)
 elif 'bushing' in n:m=base(n,(.61,.38,.15),.97,.28,.06,.11)
 elif 'phenolic' in n:m=base(n,(.16,.056,.012),0,.39,.18,.22)
 elif 'recessed' in n:m=base(n,(.056,.06,.07),.68,.43)
 elif 'cloth' in n:m=base(n,(.037,.031,.023),0,.66,.02,.86)
 elif role=='sleeve':m=base(n,(.57,.325,.047),.04,.5,.08,.67)
 elif n=='solder':m=base(n,(.55,.56,.58),.9,.19,.08,.06)
 else:m=base(n,(.66,.64,.6),.94,.25,.18,.09)
 materials[n]=m;return m
with open('assembly.bin','rb') as f:
 for i,item in enumerate(json.load(open('assembly.json'))):
  pts=np.fromfile(f,'<f4',item['n']*3);idx=np.fromfile(f,'<u4',item['k']).astype(np.int32)
  name=item['name'];g=D.meshes.new(name)
  g.vertices.add(item['n']);g.vertices.foreach_set('co',pts)
  g.loops.add(len(idx));g.loops.foreach_set('vertex_index',idx)
  g.polygons.add(len(idx)//3);g.polygons.foreach_set('loop_start',np.arange(0,len(idx),3,dtype=np.int32))
  g.polygons.foreach_set('use_smooth',np.ones(len(idx)//3,dtype=bool));g.update()
  o=place(D.objects.new(name+' '+str(i),g));g.materials.append(mat(name,item['type']))
  if 'dipped' in name:
   uv=np.fromfile('uv.bin','<f4').reshape(-1,2);g.uv_layers.new().data.foreach_set('uv',uv[idx].ravel())
def cylinder(name,r,h,loc,m,vert=96,bevel=.012):
 O.mesh.primitive_cylinder_add(vertices=vert,radius=r,depth=h,location=loc)
 o=bpy.context.object;o.name=name;o.data.materials.append(m)
 for p in o.data.polygons:p.use_smooth=len(p.vertices)==4 and vert>8
 if bevel:
  b=o.modifiers.new('Polished rim','BEVEL');b.width=bevel;b.segments=4;b.harden_normals=True
 return o
def block(name,loc,size,m,bevel=.04):
 O.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.dimensions=size;o.name=name;O.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
 if bevel:
  b=o.modifiers.new('Ease edge','BEVEL');b.width=bevel;b.segments=6;b.harden_normals=True
 return o
def aim(o,pos):o.rotation_euler=(Vector(pos)-o.location).to_track_quat('-Z','Y').to_euler()
def light(name,xyz,at,width,height,power,color):
 l=D.lights.new(name,'AREA');l.energy=power;l.color=color;l.shape='RECTANGLE';l.size=width;l.size_y=height;o=place(D.objects.new(name,l));o.location=xyz;aim(o,at);return o
try:
 import maple
 wood=maple.maple_material()
except ImportError:
 maple=None;wood=base('maple',(.32,.085,.012),0,.29,.58)
edge=base('edge',(.18,.056,.009),0,.4,.1,.3)
dark=base('cavity',(.021,.006,.002),0,.73)
cream=base('binding',(.57,.35,.14),0,.39,.26)
steel=base('Chrome',(.64,.61,.57),1,.2)
gold=base('Brass',(.7,.36,.085),.93,.22)
# Continuous lip of carved maple along the front of the control cavity.
pts=[];fs=[];n=121
for i in range(n):
 x=-14+28*i/(n-1);y=-1.37+.008*(x+.2)**2
 pts+=[(x,y,1.18),(x,y,1.88),(x,12,1.88),(x,12,1.18)]
 if i:
  for j in range(4):fs.append((4*i-4+j,4*i+j,4*i+(j+1)%4,4*i-4+(j+1)%4))
g=D.meshes.new('Flame maple');g.from_pydata(pts,[],fs);g.update();o=place(D.objects.new(g.name,g));o.data.materials.append(wood);o.data.materials.append(edge)
for i,p in enumerate(g.polygons):p.material_index=0 if i%4==1 else 1
b=o.modifiers.new('Carved edge','BEVEL');b.width=.055;b.segments=6;b.harden_normals=True
block('Chamber',(0,7.2,-.23),(26,.8,3.2),dark)
block('Mahogany back',(0,4,-2.28),(26,11.2,.54),dark,.12)
for i,(x,y) in enumerate([(-3.4404,0),(3.4404,0),(-3.693,4.745),(3.188,4.745)]):
 cylinder('Lockwasher',.704,.065,(x,y,1.913),steel);cylinder('Hex nut',.651,.185,(x,y,2.038),gold,6,.026)
 if maple:maple.knob('Amber '+str(i),x,y,2.034,1.305)
 else:cylinder('test',1.305,1.21,(x,y,2.63),gold)
for j in [0,1]:
 x=-4.6+j*3
 block('Bridge',(x,9,2.34),(.61,5,.47),steel,.15)
 for i in range(6):cylinder('Saddle',.145,.12,(x,7.1+i*.76,2.63),steel,32)
for i in range(6):
 o=cylinder('String',.012+.006*i,18,(4,7.1+i*.76,2.74),steel,10,0);o.rotation_euler.y=pi/2
light('Leading edge',(-4,-5.2,7),(-.2,0,1.9),6,1,410,(1,.82,.61))
light('Polish',(4.6,3.8,7),(1.5,0,2.4),8,.53,510,(1,.74,.42))
light('Amber left',(-5,4.1,3.8),(-3,0,2.4),1.5,2.2,140,(1,.49,.11))
light('Amber right',(3.8,3,3.85),(3.4,0,2.3),1.3,1.6,125,(1,.56,.18))
light('Edge right',(8,1,4),(3,0,2),1.2,4.2,240,(1,.8,.6))
light('Spot strip',(-6,-1,.35),(-2,0,.3),1.2,2.4,42,(.67,.79,1))
light('Inside fill',(5,-3,.65),(0,.3,-.5),1.1,2.4,96,(1,.84,.62))
light('Inside rim',(0,2,-.5),(0,0,-.4),5,.74,21,(1,.52,.23))
light('Camera card',(0,-7,2),(0,0,0),1.5,6,175,(1,.9,.8))
light('Left silver',(-4.2,-2.8,0),(-2,0,.25),.6,1.8,19,(1,.9,.77))
light('Ground rail',(.2,-2.7,-1.5),(0,0,-.8),6,.24,35,(.8,.85,1))
sc.world.use_nodes=True;sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.045,.037,.032,1)
w=sc.world.node_tree;path=w.nodes.new('ShaderNodeLightPath');mix=w.nodes.new('ShaderNodeMixRGB');mix.inputs[1].default_value=(.079,.06,.045,1);mix.inputs[2].default_value=(.0002,.00015,.00012,1);w.links.new(path.outputs['Is Camera Ray'],mix.inputs[0]);w.links.new(mix.outputs[0],w.nodes.get('Background').inputs[0])
cam=D.cameras.new('Macro');o=place(D.objects.new('Camera',cam));sc.camera=o
o.location=(env('X',6),env('Y',-22),env('Z',5.4));target=(env('TX',0),env('TY',0),env('TZ',.87));aim(o,target);o.rotation_euler.rotate_axis('Z',math.radians(env('ROLL',-7)))
cam.lens=env('LENS',71);cam.dof.use_dof=True;cam.dof.focus_distance=(o.location-Vector(target)).length+env('FOCUS',0);cam.dof.aperture_fstop=env('F',.24)
sc.render.engine='CYCLES';sc.cycles.samples=int(env('S',5));sc.cycles.sample_clamp_indirect=2;sc.cycles.max_bounces=8;sc.cycles.use_denoising=False;sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.035
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=env('EXP',-.35)
sc.render.resolution_x=int(env('W',760));sc.render.resolution_y=int(env('H',636));sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.filepath=os.path.abspath(os.environ.get('OUT','take1')+'.png');O.render.render(write_still=True)
