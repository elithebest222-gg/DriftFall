"""Pack Quaternius Stylized Nature (CC0) trees/bushes/rocks with 3 LODs + one foliage atlas. usage: build_nature.py <src> <models_dir> <textures_dir>
<name>_t{0,1,2} trunk (detail material, vertex colours) and <name>_l{0,1,2} leaves (atlas UV, vertex colour tint, alpha = wind sway)."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *
from PIL import Image, ImageFilter
import numpy as np
src, out, tex = sys.argv[1:4]
AT = {'Leaves_NormalTree_C': (0, 0), 'Leaf_Pine_C': (1, 0), 'Leaves': (0, 1), 'Flowers': (1, 1)}; A = Image.new('RGBA', (1024, 1024))
for n, (x, y) in AT.items():
    im = Image.open(f'{src}/{n}.png').convert('RGBA'); a = np.asarray(im).astype(float)
    if y == 0:                                                           # tint masks: painterly light/dark over white
        h = np.linspace(1.0, .72, a.shape[0])[:, None]; r = np.random.default_rng(3); q = Image.fromarray((r.random((40, 40))*255).astype(np.uint8)).resize(im.size, Image.BICUBIC); v = h*(.86+.14*np.asarray(q)/255); a[..., :3] = (v*255)[..., None]
    else:                                                                # bleed colour into transparent texels to avoid dark halos
        rgb = Image.fromarray(a[..., :3].astype(np.uint8)); m = Image.fromarray((a[..., 3] > 128).astype(np.uint8)*255); pre = np.asarray(rgb).astype(float)*(np.asarray(m)[..., None]/255); k = 24
        num = np.dstack([np.asarray(Image.fromarray(pre[..., c].astype(np.uint8)).filter(ImageFilter.GaussianBlur(k))).astype(float) for c in range(3)]); den = np.asarray(m.filter(ImageFilter.GaussianBlur(k))).astype(float)[..., None]/255+.004
        a[..., :3] = np.where(np.asarray(m)[..., None] > 0, a[..., :3], np.clip(num/den, 0, 255))
    A.paste(Image.fromarray(a.astype(np.uint8), 'RGBA').resize((512, 512), Image.LANCZOS), (x*512, y*512))
A.save(tex+'/foliage.png', optimize=True)
bpy.ops.wm.read_factory_settings(use_empty=True); mD = bpy.data.materials.new('Detail'); mL = bpy.data.materials.new('Foliage'); sel = []; tot = {}; rnd = random.Random(5)
def dec(o, ratio):
    if ratio >= 1: return
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); o.select_set(False)
def split(f):
    bpy.ops.object.select_all(action='DESELECT'); bpy.ops.import_scene.gltf(filepath=f'{src}/{f}.glb'); o = [x for x in bpy.context.selected_objects if x.type == 'MESH'][0]; o.parent = None; o.matrix_world = Matrix.Identity(4) if False else o.matrix_world
    bpy.context.view_layer.objects.active = o; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); parts = {}
    for k, s in enumerate(o.material_slots):
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[x for x in bm.faces if x.material_index != k], context='FACES'); im = next((n.image.name for n in s.material.node_tree.nodes if n.type == 'TEX_IMAGE' and 'Normal.png' not in n.image.name and n.image), '')
        for x in bm.faces: x.material_index = 0
        parts[im.split('.')[0]] = bm
    bpy.data.objects.remove(o); return parts
def trunk(bm, name, n, c0, c1, zmax, mat='wood', moss=None):
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.004)          # weld UV seams, otherwise decimation tears the bark open
    uvl = bm.loops.layers.uv.active
    if uvl: uvl.name if True else 0
    for l in list(bm.loops.layers.float_color.values())+list(bm.loops.layers.color.values()): (bm.loops.layers.float_color.remove(l) if l in bm.loops.layers.float_color.values() else bm.loops.layers.color.remove(l))
    cl = bm.loops.layers.float_color.new('Col'); bm.normal_update(); a0, a1 = col(c0, mat), col(c1, mat); zs = [v.co.z for v in bm.verts]; lo, hi = min(zs), max(zs)
    for f in bm.faces:
        for l in f.loops:
            t = max(0, min(1, (l.vert.co.z-lo)/(hi-lo))); q = [a0[i]*(1-t)+a1[i]*t for i in range(3)]
            if moss and l.vert.normal.z > .55: k = min(1, (l.vert.normal.z-.55)*4); m = col(moss); q = [q[i]*(1-k)+m[i]*k for i in range(3)]
            l[cl] = (*q, a0[3])
    ao([bm], .8, 10, .7)
    for l in list(bm.loops.layers.uv.values()): bm.loops.layers.uv.remove(l)
    box_uv(bm, .5); base = sum(len(f.verts)-2 for f in bm.faces)
    for i, t in enumerate(n):
        if i == 2 and mat == 'wood':                                         # far LOD: one tapered stem
            z1 = lo+(hi-lo)*.72; sl = lambda a, b: [v.co for v in bm.verts if a <= v.co.z <= b]; q0 = sl(.8, 1.4); c0_ = sum(q0, Vector())/len(q0); r0 = sorted((v-c0_).length for v in q0)[len(q0)//5]; q1 = sl(z1-.5, z1+.5) or q0; c1_ = sum(q1, Vector())/len(q1)
            b2 = paint(tube([(c0_.x, c0_.y, -.2), tuple(c0_), tuple(c1_)], [r0*1.3, r0, r0*.45], a0, 6), lambda c: tuple(a0[k]*(1-min(1, c.z/hi))+a1[k]*min(1, c.z/hi) for k in range(3))+(a0[3],)); bmesh.ops.triangulate(b2, faces=b2.faces[:]); box_uv(b2, .5)
            o = to_object(b2, f'{name}_t{i}', sharp=2); o.data.materials.append(mD); sel.append(o); tot[o.name] = tris(o); continue
        o = to_object(bm.copy(), f'{name}_t{i}', sharp=1.2 if mat == 'wood' else .6); dec(o, min(1, t/base)); o.data.materials.clear(); o.data.materials.append(mD); sel.append(o); tot[o.name] = tris(o)
def leaves(parts, name, n, dark, lite, sway=1.0, height=None, flat=False):
    """parts: [(atlas key, bmesh, tinted?)]"""
    ob = bmesh.new(); ouv = ob.loops.layers.uv.new('UVMap'); ocl = ob.loops.layers.float_color.new('Col'); comps = []; V = [v.co for _, b, _ in parts for v in b.verts]; lo = min(v.z for v in V); hi = max(v.z for v in V); cx = Vector((0, 0, lo+(hi-lo)*.42)); rad = max((v-cx).length for v in V); d, li = lin3(dark), lin3(lite)
    for key, b, tinted in parts:
        uvl = b.loops.layers.uv.active; seen = set(); tx, ty = AT[key]
        for f in b.faces:
            if f in seen: continue
            st = [f]; comp = []; seen.add(f)
            while st:
                x = st.pop(); comp.append(x)
                for e in x.edges:
                    for y in e.link_faces:
                        if y not in seen: seen.add(y); st.append(y)
            c = sum((x.calc_center_median() for x in comp), Vector())/len(comp); comps.append((key, tinted, uvl, tx, ty, comp, c, rnd.random()))
    for lod, (frac, scale) in enumerate(n):
        ob = bmesh.new(); ouv = ob.loops.layers.uv.new('UVMap'); ocl = ob.loops.layers.float_color.new('Col'); nrm = []
        for key, tinted, uvl, tx, ty, comp, c, r in comps:
            if r > frac: continue
            vm = {}; shade = .5+.5*min(1, (c-cx).length/rad)
            for f in comp:
                vs = []
                for v in f.verts:
                    if v not in vm: vm[v] = ob.verts.new(c+(v.co-c)*scale)
                    vs.append(vm[v])
                try: g = ob.faces.new(vs)
                except ValueError: continue
                for l, s in zip(g.loops, f.loops):
                    u = s[uvl].uv; l[ouv].uv = ((tx+(u.x % 1 if not 0 <= u.x <= 1 else u.x))/2, 1-(ty+1-(u.y % 1 if not 0 <= u.y <= 1 else u.y))/2)
                    p = l.vert.co; t = max(0, min(1, (p.z-lo)/(hi-lo)*.75+r*.35-.05)); k = shade*(.78+.22*max(0, min(1, (p.z-lo)/(hi-lo)))); w = max(0, min(1, (max(0, p.z/(height or hi))**1.5)*sway))
                    l[ocl] = (*[(d[i]*(1-t)+li[i]*t)*k for i in range(3)], w) if tinted else (k, k, k, w)
        me = bpy.data.meshes.new(f'{name}_l{lod}'); 
        for f in ob.faces: f.smooth = True
        ob.to_mesh(me); o = bpy.data.objects.new(me.name, me); bpy.context.collection.objects.link(o); me.color_attributes.active_color_name = 'Col'; me.color_attributes.render_color_index = me.color_attributes.find('Col')
        me.normals_split_custom_set_from_vertices([((v.co-cx).normalized()*.8+Vector((0, 0, .45))).normalized() if not flat else Vector((v.co.x*.3, v.co.y*.3, 1)).normalized() for v in me.vertices]); me.materials.append(mL); sel.append(o); tot[o.name] = tris(o)
def lin3(h): return lin(h)[:3]
L3 = [(1, 1), (.34, 1.75), (.09, 3.3)]
for f, nm, dk, lt in (('CommonTree_1', 'oak', '#3f8a1f', '#9bd63a'), ('CommonTree_3', 'elm', '#2f7f2a', '#7ccc3c'), ('CommonTree_5', 'maple', '#c4541a', '#ffb52e')):
    p = split(f); trunk(p['Bark_NormalTree'], nm, (1100, 260, 50), '#7a4b2c', '#9a6a40', 0); leaves([('Leaves_NormalTree_C', p['Leaves_NormalTree_C'], 1)], nm, L3, dk, lt)
for f, nm in (('Pine_1', 'pine'), ('Pine_2', 'fir')):
    p = split(f); trunk(p['Bark_NormalTree'], nm, (900, 220, 40), '#5f3d28', '#7d5436', 0); leaves([('Leaf_Pine_C', p['Leaf_Pine_C'], 1)], nm, [(1, 1), (.42, 1.55), (.13, 2.6)], '#1f6a45', '#5bbf62')
p = split('DeadTree_1'); trunk(p['Bark_DeadTree'], 'dead', (1300, 320, 60), '#6b5a4c', '#a3907c', 0)
p = split('Bush_Common_Flowers'); q = split('Bush_Common_Flowers'); leaves([('Leaves_NormalTree_C', p['Leaves_NormalTree_C'], 1)], 'bush', L3, '#3c8a24', '#a4dc45', .5); leaves([('Leaves_NormalTree_C', q['Leaves_NormalTree_C'], 1), ('Flowers', q['Flowers'], 0)], 'flowerbush', L3, '#2f7d30', '#7fcf4a', .5)
p = split('Flower_4_Group'); leaves([('Leaves', p['Leaves'], 0), ('Flowers', p['Flowers'], 0)], 'flowers', [(.6, 1.15), (.2, 1.8), (.06, 2.6)], '#ffffff', '#ffffff', .5, 2, True)
p = split('Fern_1'); leaves([('Leaves', p['Leaves'], 0)], 'fern', [(1, 1), (.6, 1.2), (.3, 1.5)], '#ffffff', '#ffffff', .4, None, True)
p = split('Plant_1_Big'); leaves([('Leaves', p['Leaves'], 0)], 'plant', [(1, 1), (.5, 1.3), (.25, 1.8)], '#ffffff', '#ffffff', .4, None, True)
for f, nm in (('Rock_Medium_1', 'rock1'), ('Rock_Medium_2', 'rock2'), ('Rock_Medium_3', 'rock3')):
    p = split(f); trunk(list(p.values())[0], nm, (600, 160, 50), '#8d8579', '#b8ad9c', 0, 'concrete', '#7cb342')
print(tot); export(out+'/nature.glb', sel)
