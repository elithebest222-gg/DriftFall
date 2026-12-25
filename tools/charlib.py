"""Garment + accessory modelling library used by build_characters.py (runs under `pip install bpy`)."""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

# material ids -> stored in vertex colour alpha (id/16), must match src/materials.js
MAT = dict(plain=0, cloth=1, leather=2, knit=3, metal=4, rubber=5, planks=6, brick=7, concrete=8, shingle=9,
           corrugated=10, tiles=11, glow=12, glass=13, wood=14, hex=15)

# Low-poly look: no rounded edges, few sides on round things. DETAILED=1 brings the old rounded models back.
LOW = os.environ.get('DETAILED') != '1'
def bev(b): return (b if b >= .03 else 0) if LOW else b
def sides(n, most=8): return min(n, most) if LOW else n

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c)

def col(h, mat='cloth'):
    return (*lin(h), MAT[mat]/16)

def isocut(bm, key, it=12):
    """insert vertices exactly where key(p) changes along edges and connect them -> clean region borders"""
    kv = {v: key(v.co) for v in bm.verts}; new = []
    for e in [e for e in bm.edges if kv[e.verts[0]] != kv[e.verts[1]]]:
        a, b = e.verts; ka = kv[a]; lo, hi = 0.0, 1.0
        for _ in range(it):
            m = (lo+hi)/2
            if key(a.co.lerp(b.co, m)) == ka: lo = m
            else: hi = m
        t = (lo+hi)/2
        if t < .04 or t > .96: 
            v = a if t < .04 else b; new.append(v); continue
        ne, nv = bmesh.utils.edge_split(e, a, t); new.append(nv)
    new = list(set(new))
    if new: bmesh.ops.connect_verts(bm, verts=new)

class Body:
    def __init__(s, path, head=1.0):
        bpy.ops.import_scene.gltf(filepath=path)
        s.arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
        for o in list(bpy.data.objects):
            if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
        bpy.context.view_layer.update()
        s.J = {b.name: (s.arm.matrix_world @ b.head_local).copy() for b in s.arm.data.bones}
        s.bones = [b.name for b in s.arm.data.bones]; s.bi = {n: i for i, n in enumerate(s.bones)}
        s.head_scale = head
        s.objs = {}
        for o in [o for o in bpy.data.objects if o.type == 'MESH']:
            key = 'eyes' if 'Eyes' in o.name else 'brows' if 'brow' in o.name else 'body'
            s.objs[key] = o
        o = s.objs['body']
        n = len(o.data.vertices)
        s.W = np.zeros((n, len(s.bones)), np.float32)
        names = [g.name for g in o.vertex_groups]
        for v in o.data.vertices:
            for g in v.groups:
                if names[g.group] in s.bi: s.W[v.index, s.bi[names[g.group]]] = g.weight
        mw = o.matrix_world
        s.P = np.array([mw @ v.co for v in o.data.vertices], np.float64)
        s.P = s.scale_head(s.P, s.W[:, s.bi['Head']])
        s.F = [tuple(p.vertices) for p in o.data.polygons]
        uvl = o.data.uv_layers[0].data
        s.UV = [[tuple(uvl[l].uv) for l in p.loop_indices] for p in o.data.polygons]
        s.L = s.landmarks()
        # merged topology (UV seams welded) for smoothing
        key = {}; s.weld = np.zeros(n, int); rep = []
        for i, p in enumerate(np.round(s.P, 5)):
            k = tuple(p)
            if k not in key: key[k] = len(rep); rep.append(i)
            s.weld[i] = key[k]
        s.rep = np.array(rep)
        s.wP = s.P[s.rep]; s.wW = s.W[s.rep]
        s.wF = [t for t in (tuple(dict.fromkeys(s.weld[list(f)])) for f in s.F) if len(t) >= 3]
        e = set()
        for f in s.wF:
            for a, b in zip(f, f[1:]+f[:1]): e.add((min(a, b), max(a, b)))
        s.E = np.array(sorted(e)); s.deg = np.bincount(s.E.ravel(), minlength=len(s.wP)).astype(float)
        s.wN = s.normals(s.wP)
        s.kd = KDTree(len(s.wP))
        for i, p in enumerate(s.wP): s.kd.insert(p, i)
        s.kd.balance()
        s.layers = []      # garment bmesh list, inner -> outer
        s.rigid = []
        s.hair = []

    def scale_head(s, P, w):
        c = np.array(s.J['Head']); k = 1+(s.head_scale-1)*np.clip(w, 0, 1)[:, None]
        return c+(P-c)*k

    def landmarks(s):
        J = s.J
        return dict(ankle=J['foot_l'].z, knee=J['calf_l'].z, hip=J['thigh_l'].z, waist=J['spine_01'].z, belly=J['spine_02'].z,
                    chest=J['spine_03'].z, neck=J['neck_01'].z, head=J['Head'].z, shx=J['upperarm_l'].x, shz=J['upperarm_l'].z,
                    elbow=J['lowerarm_l'].x, wrist=J['hand_l'].x, legx=J['thigh_l'].x)

    def normals(s, P):
        N = np.zeros_like(P)
        for f in s.wF:
            for i in range(1, len(f)-1):
                n = np.cross(P[f[i]]-P[f[0]], P[f[i+1]]-P[f[0]])
                N[f[0]] += n; N[f[i]] += n; N[f[i+1]] += n
        return N/np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]

    def smooth(s, P, it, lam=.6):
        P = P.copy(); a, b = s.E[:, 0], s.E[:, 1]
        for _ in range(it):
            S = np.zeros_like(P); np.add.at(S, a, P[b]); np.add.at(S, b, P[a])
            P += lam*(S/s.deg[:, None]-P)
        return P

    # ---- garments -------------------------------------------------------
    def shell(s, region, cuts, off, color, smooth=14, wrinkle=0.0, hem=.012, name='', clearx=False, post=None, layer=True):
        """region(c)->bool on displaced face centres; cuts=[(co,normal)]; off(p)->metres; color(c)->rgba"""
        L = s.L
        Ps = s.smooth(s.wP, smooth)
        o = np.array([off(p) for p in s.wP])
        N = s.normals(Ps)
        d = np.einsum('ij,ij->i', Ps-s.wP, N)
        Q = Ps+N*np.maximum(o-np.minimum(d, 0)*1.0, o)[:, None]
        # guarantee clearance from the skin along the skin normal
        dd = np.einsum('ij,ij->i', Q-s.wP, s.wN); need = np.maximum(o*.75-dd, 0)
        Q += s.wN*need[:, None]
        if wrinkle:
            for i, p in enumerate(s.wP):
                v = Vector(p); ax = abs(p[0])
                j = max(math.exp(-((ax-L['elbow'])/.09)**2) if p[2] > L['chest']-.02 else 0,
                        math.exp(-((p[2]-L['knee'])/.1)**2) if ax < .3 else 0,
                        math.exp(-((p[2]-L['waist']-.02)/.09)**2) if ax < .3 else 0,
                        .8*math.exp(-((p[2]-L['ankle']-.17)/.09)**2) if ax < .3 else 0,
                        .7*math.exp(-((ax-L['wrist']+.08)/.07)**2) if p[2] > L['chest'] else 0)
                if ax > .24 and p[2] > L['chest']-.02: q = Vector((v.x*26, v.y*7, v.z*7))
                else: q = Vector((v.x*7, v.y*7, v.z*24))
                q += noise.noise_vector(v*6)*1.6
                Q[i] += s.wN[i]*wrinkle*(.25+j)*noise.noise(q)*1.5
        if clearx:
            m = (np.abs(s.wP[:, 0]) < .3) & (s.wP[:, 2] < L['hip']-.06) & (np.abs(s.wP[:, 0]) > 1e-4)
            sg = np.sign(s.wP[:, 0]); Q[m, 0] = sg[m]*np.maximum(np.abs(Q[m, 0]), .004)
        bm = bmesh.new(); dl = bm.verts.layers.deform.verify()
        vs = [bm.verts.new(q) for q in Q]
        for i, v in enumerate(vs):
            for b in np.nonzero(s.wW[i] > .003)[0]: v[dl][int(b)] = float(s.wW[i, b])
        for f in s.wF:
            c = Q[list(f)].mean(0)
            if region(Vector(c), .06): 
                try: bm.faces.new([vs[i] for i in f])
                except ValueError: pass
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        for co, no in cuts:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=co, plane_no=no, dist=.0008)
        isocut(bm, lambda p: bool(region(p, 0)))
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not region(f.calc_center_median(), 0)], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        isocut(bm, color)
        cl = bm.loops.layers.float_color.new('Col')
        bm.normal_update()
        for f in bm.faces:
            k = color(f.calc_center_median())
            for l in f.loops: l[cl] = k
        if post: post(bm, cl, dl)
        if hem: s.hem(bm, hem, cl)
        if layer: s.layers.append(bm)
        return bm

    def hem(s, bm, t, cl):
        bm.normal_update()
        be = [e for e in bm.edges if e.is_boundary]
        if not be: return
        nrm = {v: v.normal.copy() for e in be for v in e.verts}
        cols = {}
        for e in be:
            for v in e.verts: cols[v] = e.link_loops[0][cl]
        r = bmesh.ops.extrude_edge_only(bm, edges=be)
        nv = [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]
        kd = {tuple(round(x, 6) for x in v.co): n for v, n in nrm.items()}
        for v in nv:
            n = kd.get(tuple(round(x, 6) for x in v.co))
            if n: v.co -= n*t
        for f in [g for g in r['geom'] if isinstance(g, bmesh.types.BMFace)]:
            src = None
            for v in f.verts:
                if v in cols: src = cols[v]
            for l in f.loops: l[cl] = (src[0]*.75, src[1]*.75, src[2]*.75, src[3]) if src else (0, 0, 0, 0)
        bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces]) if False else None

    def weights_near(s, bm, k=4, only=None):
        dl = bm.verts.layers.deform.verify()
        for v in bm.verts:
            acc = {}
            for co, i, d in s.kd.find_n(v.co, k):
                w = 1/(d+.004)
                for b in np.nonzero(s.wW[i] > .003)[0]: acc[int(b)] = acc.get(int(b), 0)+w*float(s.wW[i, b])
            if only: acc = {b: w for b, w in acc.items() if s.bones[b] in only} or {s.bi[only[0]]: 1}
            top = sorted(acc.items(), key=lambda x: -x[1])[:4]; t = sum(w for _, w in top)
            v[dl].clear()
            for b, w in top: v[dl][b] = w/t

    def boots(s, top, color, sole, off=.024, toe=None, cuff=None, solez=.036):
        """fused-toe boots with flat separate sole. top = shaft height z"""
        L = s.L
        bm = s.shell(lambda c, m: abs(c.x) < .3 and c.z < top+.05, [], lambda p: off+.012*max(0, min(1, (p[2]-.1)/.1))+(.008 if p[1] < -.02 and p[2] < .09 else 0), lambda c: (1, 1, 1, 0), smooth=5, hem=0, layer=False)
        me = bpy.data.meshes.new('b')
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, 0, top+.022), plane_no=(0, 0, 1), clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
        bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(o)
        m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = .011
        m = o.modifiers.new('s', 'SMOOTH'); m.iterations = 7; m.factor = .5
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .16
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me2 = bpy.data.meshes.new_from_object(ev)
        bpy.data.objects.remove(o)
        bm = bmesh.new(); bm.from_mesh(me2)
        for z in [solez, solez+.012, top-.03, top]+([toe[1]] if toe else []):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), dist=.0008)
        if toe:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, toe[0], 0), plane_no=(0, 1, .35), dist=.0008)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z > top], context='FACES')
        bm.normal_update()
        nr = {v: v.normal.copy() for v in bm.verts}
        for v in bm.verts:
            if v.co.z < solez+.006:
                n = nr[v]; h = Vector((n.x, n.y, 0)); v.co += h*.013
                if v.co.z < solez-.002: v.co.z = min(v.co.z, .004) if v.co.z < .016 else v.co.z; v.co.z = max(v.co.z, -.012)
            elif v.co.z > top-.032: v.co += Vector((nr[v].x, nr[v].y, 0))*.009
        cl = bm.loops.layers.float_color.new('Col')
        for f in bm.faces:
            c = f.calc_center_median()
            k = sole if c.z < solez+.012 else color
            if toe and c.z >= solez+.012 and (c.y-toe[0])+.35*c.z < 0 and c.z < toe[1]: k = toe[2]
            if cuff and c.z > top-.03: k = cuff
            for l in f.loops: l[cl] = k
        s.hem(bm, .012, cl); s.weights_near(bm); s.layers.append(bm)
        return bm

    # ---- rigid / free-form pieces ---------------------------------------
    def add(s, bm, bone=None, layer=False):
        """bone: name -> rigid; None -> nearest skin weights"""
        dl = bm.verts.layers.deform.verify()
        if bone:
            for v in bm.verts: v[dl].clear(); v[dl][s.bi[bone]] = 1
        else: s.weights_near(bm)
        (s.layers if layer else s.rigid).append(bm)
        return bm

def paint(bm, k):
    cl = bm.loops.layers.float_color.get('Col') or bm.loops.layers.float_color.new('Col')
    for f in bm.faces:
        kk = k(f.calc_center_median()) if callable(k) else k
        for l in f.loops: l[cl] = kk
    return bm

def xf(bm, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    from mathutils import Euler
    bm.transform(Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1)))
    return bm

def rbox(size, color, bevel=.006, seg=2, loc=(0, 0, 0), rot=(0, 0, 0), taper=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x*size[0], v.co.y*size[1], v.co.z*size[2]))
        if taper and v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
    bevel = bev(bevel)
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size)*.45), segments=1 if LOW else seg, profile=.6, affect='EDGES')
    paint(bm, color); return xf(bm, loc, rot)

def cyl(r, h, color, seg=20, r2=None, bevel=.004, loc=(0, 0, 0), rot=(0, 0, 0)):
    """axis = local Z, centred"""
    seg = sides(seg, 6 if r < .02 else 8 if r < .6 else 10); bevel = bev(bevel)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bevel:
        ed = [e for e in bm.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)]
        bmesh.ops.bevel(bm, geom=ed, offset=bevel, segments=1 if LOW else 2, profile=.6, affect='EDGES')
    paint(bm, color); return xf(bm, loc, rot)

def lathe(profile, color, seg=28, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), arc=2*math.pi):
    """profile = [(r,z),...] revolved about Z; color rgba or f(center)"""
    bm = bmesh.new(); rings = []; seg = sides(seg, 10)
    full = abs(arc-2*math.pi) < 1e-6; n = seg if full else seg+1
    for r, z in profile:
        if r < 1e-6: rings.append([bm.verts.new((0, 0, z))]*n)
        else: rings.append([bm.verts.new((r*math.cos(arc*i/seg), r*math.sin(arc*i/seg), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i+1) % n
            q = list(dict.fromkeys([a[i], a[j], b[j], b[i]]))
            if len(q) > 2: bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    paint(bm, color); return xf(bm, loc, rot, scale)

def tube(path, r, color, seg=10, caps=True, flat=1.0, up=None, closed=False):
    """sweep an (optionally flattened) ellipse along points; r scalar or list"""
    seg = sides(seg, 5)
    bm = bmesh.new(); P = [Vector(p) for p in path]; n = len(P); rings = []
    u = Vector(up) if up else None
    for i, p in enumerate(P):
        t = ((P[(i+1) % n]-P[i-1]) if closed else (P[min(i+1, n-1)]-P[max(i-1, 0)])).normalized()
        if u is None: u = t.orthogonal().normalized()
        u = (u-t*u.dot(t)).normalized(); w = t.cross(u); rr = r[i] if isinstance(r, (list, tuple)) else r
        rings.append([bm.verts.new(p+u*math.cos(2*math.pi*k/seg)*rr*flat+w*math.sin(2*math.pi*k/seg)*rr) for k in range(seg)])
    prs = list(zip(rings, rings[1:]))+([(rings[-1], rings[0])] if closed else [])
    for a, b in prs:
        for k in range(seg): bm.faces.new((a[k], a[(k+1) % seg], b[(k+1) % seg], b[k]))
    if caps and not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return paint(bm, color)

def extrude2d(pts, depth, color, bevel=.004, seg=2, axis='x'):
    """extrude polygon pts (a,b) by depth, centred. axis x: polygon lies in YZ (a=y,b=z)"""
    bevel = bev(bevel); seg = 1 if LOW else seg
    bm = bmesh.new()
    vs = [bm.verts.new((-depth/2, a, b)) for a, b in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in r['geom']:
        if isinstance(v, bmesh.types.BMVert): v.co.x += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bevel:
        ed = [e for e in bm.edges if e.calc_face_angle(0) > .35]
        bmesh.ops.bevel(bm, geom=ed, offset=bevel, segments=seg, profile=.6, affect='EDGES', clamp_overlap=True)
    paint(bm, color)
    if axis == 'y': bm.transform(Matrix.Rotation(math.pi/2, 4, 'Z'))
    return bm

def join(bms):
    out = bmesh.new(); out.loops.layers.float_color.new('Col')
    for b in bms:
        me = bpy.data.meshes.new('t'); b.to_mesh(me); out.from_mesh(me); bpy.data.meshes.remove(me)
    return out

def box_uv(bm, scale=1.0):
    uv = bm.loops.layers.uv.get('UVMap') or bm.loops.layers.uv.new('UVMap'); bm.normal_update()
    for f in bm.faces:
        n = f.normal; a = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = ((c.y, c.z) if a == 0 else (c.x, c.z) if a == 1 else (c.x, c.y)); l[uv].uv *= scale

def ao(bms, dist=.25, rays=20, strength=.75, extra=None):
    """bake short-range ambient occlusion into vertex colours of all given bmeshes"""
    V = []; T = []
    for b in list(bms)+(extra or []):
        o = len(V); b.verts.index_update(); V += [v.co.copy() for v in b.verts]
        T += [tuple(o+v.index for v in f.verts) for f in b.faces]
    bvh = BVHTree.FromPolygons(V, T); ds = []
    for i in range(rays):
        z = (i+.5)/rays; ph = i*2.399963; r = math.sqrt(1-z*z); ds.append(Vector((r*math.cos(ph), r*math.sin(ph), z)))
    for b in bms:
        b.normal_update(); cl = b.loops.layers.float_color['Col']; occ = {}
        for v in b.verts:
            n = v.normal
            if n.length < .5: occ[v] = 1; continue
            q = n.to_track_quat('Z', 'Y'); h = 0
            for d in ds:
                hit = bvh.ray_cast(v.co+n*.004, q @ d, dist)
                if hit[0]: h += 1-hit[3]/dist
            occ[v] = 1-strength*h/rays
        for f in b.faces:
            for l in f.loops:
                c = l[cl]; k = occ[l.vert]; l[cl] = (c[0]*k, c[1]*k, c[2]*k, c[3])

def to_object(bm, name, arm=None, bones=None, sharp=.7):
    me = bpy.data.meshes.new(name); 
    for f in bm.faces: f.smooth = True
    for e in bm.edges: e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0) > sharp)
    bm.to_mesh(me); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if 'Col' in me.color_attributes: me.color_attributes.active_color_name = 'Col'; me.color_attributes.render_color_index = me.color_attributes.find('Col')
    if arm:
        for b in bones: o.vertex_groups.new(name=b)
        o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted(); m = o.modifiers.new('Armature', 'ARMATURE'); m.object = arm
    return o

def export(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=False, export_yup=True, export_apply=False,
        export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True, export_all_vertex_colors=False, export_morph=False, export_skins=True, export_materials='EXPORT', export_image_format='NONE', export_tangents=False)

def tris(o): return sum(len(p.vertices)-2 for p in o.data.polygons)
