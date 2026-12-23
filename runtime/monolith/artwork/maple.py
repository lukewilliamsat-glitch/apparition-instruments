"""Procedural flame maple and an amber moulded guitar control. Z up; camera on -Y."""
import bpy
import math
from pathlib import Path
from math import sin, cos, tau

def _material(name, color, rough, metal=0, coat=0, trans=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    s = mat.node_tree.nodes.get('Principled BSDF')
    for key, value in [('Base Color',(*color,1)),('Roughness',rough),('Metallic',metal),
                       ('Coat Weight',coat),('Coat Roughness',.103),('IOR',1.49),
                       ('Transmission Weight',trans)]:
        s.inputs[key].default_value = value
    return mat, s

def maple_material():
    """Continuous grain in world coordinates, even across separate carved meshes."""
    mat, bsdf = _material('Flamed maple | amber lacquer',(.39,.102,.016),.36,coat=.74)
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    def new(kind): return nodes.new('ShaderNode'+kind)
    def wire(n, i, value):
        if isinstance(value, bpy.types.NodeSocket): link(value,n.inputs[i])
        else: n.inputs[i].default_value = value
    def calc(op,a,b=0):
        n = new('Math')
        n.operation=op
        wire(n,0,a);wire(n,1,b)
        return n.outputs[0]
    def vec(op,a,b):
        n = new('VectorMath')
        n.operation = op
        wire(n,0,a);wire(n,1,b)
        return n.outputs[0]
    def noise(p,scale,detail,rough=.56,dist=.0):
        n = new('TexNoise')
        n.noise_dimensions='3D'
        for i,v in [('Vector',p),('Scale',scale),('Detail',detail),('Roughness',rough),('Distortion',dist)]:
            wire(n,i,v)
        return n.outputs['Fac']
    p = new('NewGeometry').outputs['Position']
    # Wavy tiger figure, drifting under a second set of fine wood fibres.
    slow = noise(vec('MULTIPLY',p,(.42,.7,.6)),1.12,3,.48)
    middle = noise(vec('MULTIPLY',p,(1.6,1.2,.5)),1.55,2.2,.44)
    delta = calc('ADD',calc('MULTIPLY',slow,.81),calc('MULTIPLY',middle,.125))
    shift = new('CombineXYZ'); wire(shift,0,delta)
    warped = vec('ADD',p,shift.outputs[0])
    xyz = new('SeparateXYZ'); wire(xyz,0,warped)
    stripes = calc('SINE',calc('MULTIPLY',xyz.outputs['X'],10.65))
    ribbons = noise(vec('MULTIPLY',warped,(2.85,.39,1.1)),1.,3.45,.52,.16)
    fibres = noise(vec('MULTIPLY',warped,(61,5,9)),1.,3.6,.54,.22)
    pores = noise(vec('MULTIPLY',p,(185,39,81)),1.,2.7,.55)
    grain = calc('ADD',calc('MULTIPLY',ribbons,.54),calc('MULTIPLY',fibres,.28))
    grain = calc('ADD',grain,calc('MULTIPLY',pores,.18))
    gain = calc('ADD',grain,calc('MULTIPLY',stripes,.143))
    ramp = new('ValToRGB')
    wire(ramp,0,gain)
    ramp.color_ramp.interpolation='EASE'
    swatches=[(.16,(.048,.006,.001)),(.31,(.098,.018,.002)),(.47,(.248,.054,.006)),
              (.63,(.51,.146,.021)),(.83,(.76,.315,.062))]
    for i,(t,c) in enumerate(swatches):
        stop=ramp.color_ramp.elements[i] if i<2 else ramp.color_ramp.elements.new(t)
        stop.position=t;stop.color=(*c,1)
    link(ramp.outputs[0],bsdf.inputs['Base Color'])
    micro=calc('ADD',calc('MULTIPLY',fibres,.66),calc('MULTIPLY',pores,.34))
    bump = new('Bump')
    wire(bump,'Height',micro);wire(bump,'Strength',.23);wire(bump,'Distance',.038)
    link(bump.outputs[0],bsdf.inputs['Normal'])
    # The clearcoat is much smoother than the wood beneath it.
    gloss = calc('ADD',.087,calc('MULTIPLY',pores,.118))
    link(gloss,bsdf.inputs['Coat Roughness'])
    return mat

def knob(name,x,y,z,radius):
    """Amber bell with conical numbered skirt, 104 scallops and a recessed bore."""
    parent = bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(parent)
    parent.location=(x,y,z); parent.scale=(radius,)*3
    def mesh(label, v, faces, material, smooth=True):
        geo=bpy.data.meshes.new(name+' | '+label)
        geo.from_pydata(v,[],faces);geo.update()
        obj=bpy.data.objects.new(geo.name,geo)
        bpy.context.collection.objects.link(obj); obj.parent=parent
        geo.materials.append(material)
        if smooth: geo.polygons.foreach_set('use_smooth',[True]*len(geo.polygons))
        return obj
    def lathe(label,profile,mat,steps=192,annulus=False):
        verts=[];faces=[]
        for j,ring in enumerate(profile):
            r,h=ring[:2]
            detail=ring[2] if len(ring)>2 else 0.
            for i in range(steps):
                phi=tau*i/steps
                rr=r+detail*(.5+.5*cos(phi*104))**2
                verts.append((rr*sin(phi),-rr*cos(phi),h))
                if j:
                    a=(j-1)*steps+i; b=(j-1)*steps+(i+1)%steps
                    faces.append((a,b,b+steps,a+steps))
        # Normals point outwards on the upward, outer part of the profile.
        if annulus:
            end=len(verts)-steps
            for i in range(steps):
                other=(i+1)%steps
                faces.append((end+i,end+other,other,i))
        else:
            faces.append(tuple(range(steps-1,-1,-1)))
            faces.append(tuple(range(len(verts)-steps,len(verts))))
        obj=mesh(label,verts,faces,mat)
        if not annulus:
            obj.data.polygons[-1].use_smooth=obj.data.polygons[-2].use_smooth=False
        return obj
    resin,bsdf=_material(name+' cast amber',(.88,.33,.045),.113,coat=.5,trans=.79)
    # A weak volumetric tint gives the polished rim extra depth.
    absorb=resin.node_tree.nodes.new('ShaderNodeVolumeAbsorption')
    absorb.inputs['Color'].default_value=(.965,.442,.049,1)
    absorb.inputs['Density'].default_value=.29
    resin.node_tree.links.new(absorb.outputs[0],resin.node_tree.nodes['Material Output'].inputs['Volume'])
    inner,_=_material(name+' honey foil',(.57,.158,.018),.35,.52,.12)
    foil,_=_material(name+' warm reflector',(.85,.378,.058),.26,.68,.16)
    ivory,ink=_material(name+' ivory paint',(.98,.846,.576),.32,.026,.12)
    ink.inputs['Emission Color'].default_value=(.98,.794,.477,1)
    ink.inputs['Emission Strength'].default_value=.21
    # Inside bore to recessed skirt, polished outer foot, fluted shoulder and crown.
    lathe('cast shell',[(.219,.68),(.242,.67),(.248,.651),(.248,.164),(.264,.151),
          (.614,.151),(.64,.148),(.648,.14),(.662,.014),(.685,.004),
          (.965,.004),(.982,.006),(.994,.014),(1,.027),(1,.038),(.996,.046),
          (.784,.34),(.751,.391),(.727,.438),(.714,.47),(.71,.481),
          (.703,.494),(.704,.501,.004),(.702,.512,.014),(.612,.803,.014),
          (.609,.814,.005),(.608,.818),(.605,.824),(.584,.92),(.577,.944),
          (.569,.953),(.557,.957),(.555,.959),(.551,.966),(.543,.972),
          (.536,.975),(.516,.977),(.465,.977)],resin,832)
    lathe('foil reflector',[(.274,.696),(.267,.69),(.265,.68),(.265,.203),(.27,.191),
          (.588,.191),(.611,.192),(.823,.074),(.878,.065),(.894,.081),
          (.87,.119),(.623,.421),(.56,.643),(.514,.849),(.489,.88),(.452,.889)],inner)
    lathe('crown disc',[(.465,.891),(.48,.895),(.477,.901),(.454,.904)],foil)
    lathe('rim inlay',[(.928,.014),(.938,.012),(.976,.014),(.977,.02),(.969,.024),
                       (.928,.022),(.923,.017)],foil,annulus=True)
    # The numeral and tick vertices follow the cone, avoiding planar floating labels.
    def project(phi, u, h, offset):
        rr=1.0003-(h-.04)*.721+offset
        a=phi+u/rr
        return (rr*sin(a),-rr*cos(a),h)
    marks=[]; idx=[]
    for i in range(21):
        a=math.radians((i-10)*14)
        width=.006 if i%2 else .009
        h0=.062; h1=.105 if i%2 else .128
        k=len(marks)
        for h in (h0,h1):
            for u in (-width,width): marks.append(project(a,u,h,.003))
        idx.append((k,k+1,k+3,k+2))
    mesh('scale graduations',marks,idx,ivory,False)
    fontpath='/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
    font=bpy.data.fonts.load(fontpath,check_existing=True) if Path(fontpath).exists() else None
    verts=[]; faces=[]
    for value in range(11):
        curve=bpy.data.curves.new(name+' number','FONT')
        curve.body=str(value);curve.align_x='CENTER';curve.align_y='CENTER'
        curve.resolution_u=8
        if font:curve.font=font
        item=bpy.data.objects.new(name+' number',curve)
        bpy.context.collection.objects.link(item)
        tmp=item.to_mesh()
        vi=[tuple(v.co) for v in tmp.vertices]
        xs=[v[0] for v in vi]; ys=[v[1] for v in vi]
        midx=(max(xs)+min(xs))/2; midy=(max(ys)+min(ys))/2
        sc=.157/(max(ys)-min(ys)); start=len(verts)
        phi=math.radians((value-5)*28)
        for xx,yy,zz in vi:
            verts.append(project(phi,(xx-midx)*sc*1.04,.229+(yy-midy)*sc,.0038))
        for f in tmp.polygons:faces.append(tuple(start+i for i in f.vertices))
        item.to_mesh_clear();bpy.data.objects.remove(item,do_unlink=True);bpy.data.curves.remove(curve)
    labels=mesh('scale 0 to 10',verts,faces,ivory)
    # Keep letter highlights continuous across the tessellated cone.
    scale=1/math.hypot(1,.721)
    labels.data.normals_split_custom_set_from_vertices([
        (vx*scale/math.hypot(vx,vy),vy*scale/math.hypot(vx,vy),.721*scale)
        for vx,vy,_ in verts])
    return parent
