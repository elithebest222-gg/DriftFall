"""Bake CC0 furniture (KayKit, Tiny Treats, Kenney) into single vertex-coloured meshes. usage: build_furniture.py <files_dir> <out.glb>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *
import numpy as np
K, R, T, N = 'kaykit-furniture/', 'kaykit-restaurant/', 'tiny-treats/', 'kenney-furniture/'
L = dict(sofa=(K+'sofa-cushions', .95), armchair=(K+'armchair-cushions', .95), bed2=(K+'bed-double-a', 1.05), bed1=(K+'bed-single-b', 1.0), coffeetable=(K+'coffee-table-decorated', .55), table=(K+'table', .8), chair=(K+'chair-a', 1.0), cabinet=(K+'cabinet-medium-decorated', 1.15), bookshelf=(T+'bookcase', 1.9), floorlamp=(K+'floor-lamp', 1.65), rug=(K+'rug-a', .03), desk=(K+'desk-decorated', 1.15), deskchair=(K+'desk-chair-a', 1.05), tv=(N+'tv-flat', .85), picture=(K+'picture-large-a', .8),
  counter=(R+'counter-a-decorated', 1.25), sink=(R+'counter-sink', 1.15), fridge=(R+'fridge', 2.0), oven=(R+'range-cooker', 1.15), dinertable=(R+'round-table-cloth-red', .85), barstool=(R+'bar-stool', .8), menuboard=(R+'menu-board', 1.1), icecream=(R+'ice-cream-machine', 1.5),
  bathtub=(T+'bathtub', .75), toilet=(T+'toilet', .85), washer=(N+'washing-machine', 1.0), nightstand=(T+'nightstand', .6), wardrobe=(N+'wardrobe', 2.0), picnic=(T+'picnic-table', .8), mailbox=(T+'mailbox', 1.2), bench=(T+'garden-bench', .9), hedge=(T+'hedge', 1.1), monstera=(T+'monstera', 1.1), swing=(T+'swing', 2.3), slide=(T+'slide', 2.1), fireplace=(T+'fireplace', 1.3), standclock=(T+'standing-clock', 1.8), teddy=(T+'teddy-bear', .45), computer=(T+'computer', .5))
bpy.ops.wm.read_factory_settings(use_empty=True); mat = bpy.data.materials.new('Detail'); sel = []; tot = {}
for nm, (f, h) in L.items():
    p = f'{sys.argv[1]}/{f}.glb'
    if not os.path.exists(p): print('MISSING', p); continue
    bpy.ops.object.select_all(action='DESELECT'); bpy.ops.import_scene.gltf(filepath=p); obs = list(bpy.context.selected_objects); bm = bmesh.new(); cl = bm.loops.layers.float_color.new('Col')
    for o in [o for o in obs if o.type == 'MESH']:
        me = o.data; W = o.matrix_world; uv = me.uv_layers.active; px = {}; cols = []
        for s in o.material_slots or [None]:
            im = None; bc = (.8, .8, .8)
            if s and s.material and s.material.use_nodes:
                for nd in s.material.node_tree.nodes:
                    if nd.type == 'TEX_IMAGE' and nd.image and im is None: im = nd.image
                    if nd.type == 'BSDF_PRINCIPLED': bc = tuple(nd.inputs['Base Color'].default_value)[:3]
            if im and im.name not in px: a = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(a); px[im.name] = a.reshape(im.size[1], im.size[0], -1)
            cols.append((px.get(im.name) if im else None, bc))
        vs = [bm.verts.new(W @ v.co) for v in me.vertices]
        for q in me.polygons:
            try: g = bm.faces.new([vs[i] for i in q.vertices])
            except ValueError: continue
            a, bc = cols[min(q.material_index, len(cols)-1)]
            for l, li in zip(g.loops, q.loop_indices):
                if a is not None and uv:
                    u = uv.data[li].uv; x = a[int((u.y % 1)*a.shape[0]) % a.shape[0], int((u.x % 1)*a.shape[1]) % a.shape[1], :3]; c = tuple(float(k/12.92 if k <= .04045 else ((k+.055)/1.055)**2.4) for k in x)
                else: c = bc
                l[cl] = (*c, .25/16)
    for o in obs: bpy.data.objects.remove(o)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0005); V = [v.co for v in bm.verts]; lo = [min(v[i] for v in V) for i in range(3)]; hi = [max(v[i] for v in V) for i in range(3)]; k = h/(hi[2]-lo[2]) if nm != 'rug' else 2.6/(hi[0]-lo[0])
    bm.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo[0]+hi[0])/2, -(lo[1]+hi[1])/2, -lo[2]))); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); ao([bm], .3, 10, .6); box_uv(bm, .5)
    n = len(bm.faces); o = to_object(bm, nm, sharp=.6)
    if n > 1500: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 1500/n; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d')
    o.data.materials.clear(); o.data.materials.append(mat); sel.append(o); tot[nm] = (tris(o), [round((hi[i]-lo[i])*k, 2) for i in range(3)])
print(tot); export(sys.argv[2], sel)
