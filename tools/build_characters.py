"""Builds the playable characters. usage: python3 tools/build_characters.py <base_dir> <out_dir> [ids...]
Base bodies/hair: Quaternius Universal Base Characters (CC0). All clothing and accessories are modelled here."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

BASE, OUT = sys.argv[1]+'/', sys.argv[2]+'/'
ONLY = sys.argv[3:]
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

def torso_top(b, sleeve, neck=.035, hemz=None, off=.018, flare=.03, colf=None, smooth=16, wrinkle=.008, vneck=0, hem=.014, cuffz=None, post=None, sl_off=None):
    """jacket / shirt / vest. sleeve = |x| where the sleeve ends"""
    L = b.L; hz = hemz if hemz is not None else L['hip']+.0; nz = L['neck']+neck; ny = b.J['neck_01'].y; nn = Vector((0, -.42, 1)).normalized()
    def region(c, m):
        if abs(c.x) > sleeve+m or c.z < hz-m or (c.z-nz-off*.7)-.42*(c.y-ny)-1.6*max(0, abs(c.x)-.085) > m: return False
        if vneck and c.y < .0 and c.z > L['neck']-.02-vneck+abs(c.x)*2.0+m and abs(c.x) < .12: return False
        return True
    cuts = [((sleeve, 0, 0), X), ((-sleeve, 0, 0), X), ((0, 0, hz), Z)]
    if vneck:
        z0 = L['neck']-.02-vneck
        cuts += [((0, 0, z0), Vector((2, 0, -1)).normalized()), ((0, 0, z0), Vector((-2, 0, -1)).normalized())]
    def of(p):
        ax = abs(p[0]); o = off
        if p[2] < L['waist']+.06: o += flare*min(1, (L['waist']+.06-p[2])/.16)
        if ax > L['shx']+.05 and p[2] > L['chest']-.05: o = (sl_off or off)+.006*max(0, (ax-L['elbow'])/(L['wrist']-L['elbow']))
        return o
    return b.shell(region, cuts, of, colf, smooth=smooth, wrinkle=wrinkle, hem=hem, post=post)

def pants(b, bottom, colf, off=.016, baggy=.012, top=None, smooth=12, wrinkle=.008, hem=.01, post=None):
    L = b.L; tz = top if top is not None else L['waist']+.02
    def of(p):
        k = max(0, min(1, (L['hip']-.05-p[2])/.35)); k *= max(0, min(1, (p[2]-bottom+.0)/.13)); return off*(.55+.45*min(1, max(0, (p[2]-bottom)/.1)))+baggy*k
    return b.shell(lambda c, m: abs(c.x) < .32 and bottom-m < c.z < tz+m, [((0, 0, tz), Z), ((0, 0, bottom), Z)], of, colf, smooth=smooth, wrinkle=wrinkle, hem=hem, clearx=True, post=post)

def gloves(b, start, colf, fingerless=False, off=.007):
    L = b.L; f2 = b.J['middle_02_l'].x+.006
    cuts = [((start, 0, 0), X), ((-start, 0, 0), X), ((L['wrist']-.03, 0, 0), X), ((-L['wrist']+.03, 0, 0), X)]
    if fingerless: cuts += [((f2, 0, 0), X), ((-f2, 0, 0), X)]
    th = b.J['thumb_02_l'].x+.012
    if fingerless: cuts += [((th, 0, 0), X), ((-th, 0, 0), X)]
    ty = b.J['thumb_02_l'].y-.012
    def reg(c, m):
        ax = abs(c.x)
        if c.z < L['chest']-.05 or ax < start-m: return False
        if fingerless:
            if ax > f2+m: return False
            if c.y < ty+.004 and ax > th+m: return False
        return True
    return b.shell(reg, cuts, lambda p: off+(.008 if abs(p[0]) < L['wrist']-.02 else 0), colf, smooth=2, hem=.006)

def band(b, z0, z1, off, color, xr=.3, smooth=16, hem=.012, layer=True):
    """belt-like loop around the torso (or both legs if below the hip)"""
    return b.shell(lambda c, m: abs(c.x) < xr and z0-m < c.z < z1+m, [((0, 0, z0), Z), ((0, 0, z1), Z)], lambda p: off, color if callable(color) else (lambda c: color), smooth=smooth, hem=hem, layer=layer, clearx=z1 < b.L['hip'])

def surf(b, x, z, y=-1, off=.03):
    """point on the outermost garment at (x,z) seen from front(y=-1)/back(+1); returns (co, normal)"""
    best = None
    for bm in b.layers:
        bvh = BVHTree.FromBMesh(bm); h = bvh.ray_cast(Vector((x, y*1.0, z)), Vector((0, -y, 0)))
        if h[0] and (best is None or (h[0].y-best[0].y)*y > 0): best = h
    if not best: return Vector((x, y*.12, z)), Vector((0, y, 0))
    return best[0], best[1]

def side(b, sx, y, z):
    best = None
    for bm in b.layers:
        h = BVHTree.FromBMesh(bm).ray_cast(Vector((sx*.6, y, z)), Vector((-sx, 0, 0)))
        if h[0] and (best is None or abs(h[0].x) > abs(best.x)): best = h[0]
    return best or Vector((sx*.17, y, z))

def pouch(b, p, n, size, c1, c2, bone, flap=True):
    ang = math.atan2(n.x, -n.y)
    w, d, h = size; q = p+Vector((n.x, n.y, 0)).normalized()*d*.42
    bs = [rbox((w, d, h), c1, .008, 2)]
    if flap: bs += [xf(rbox((w*1.06, d*1.1, h*.36), c2, .007, 2), (0, -.002, h*.34)), xf(rbox((w*.2, .008, h*.14), col('#c9ccd2', 'metal'), .003, 1), (0, -d*.56, h*.18))]
    g = join(bs); xf(g, q, (0, 0, ang)); b.add(g, bone)

def collar(b, h, off, color, open_=.0, flare=.012, th=.011):
    """stand collar lofted around the neck, following the jacket neckline, optional front gap"""
    L = b.L; cy = b.J['neck_01'].y-.012; z0 = L['neck']-.012; n = 40; bm = bmesh.new(); rows = []
    gap = open_/.075
    for j in range(5):
        t = j/4; row = []
        for i in range(n+1):
            a = -math.pi/2+gap*(1+.5*t)+(2*math.pi-2*gap*(1+.5*t))*i/n; sa = math.sin(a)
            r = .078+off*.55+flare*(t-.3*t*t)+.012*(1-t)**2
            row.append(bm.verts.new((math.cos(a)*r, cy+sa*r*(1.02 if sa < 0 else 1.1), z0+h*t+.024*sa*(1-.35*t)+(0 if sa > 0 else -.01*(1-t)))))
        rows.append(row)
    for a, c in zip(rows, rows[1:]):
        for i in range(n): bm.faces.new((a[i], a[i+1], c[i+1], c[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=th)
    paint(bm, color); dl = bm.verts.layers.deform.verify()
    for v in bm.verts:
        t = max(0, min(1, (v.co.z-z0)/h)); v[dl][b.bi['spine_03']] = 1-.55*t+.001; v[dl][b.bi['neck_01']] = .55*t+.001
    b.rigid.append(bm); return bm

def straps(b, x0, x1, color, off=.03, zlow=None, back=True):
    L = b.L; zl = zlow or L['belly']-.02
    return b.shell(lambda c, m: x0-m < abs(c.x) < x1+m and zl-m < c.z < L['neck']+.045 and (back or c.y < .06), [((s*x, 0, 0), X) for s in (1, -1) for x in (x0, x1)]+[((0, 0, zl), Z)],
        lambda p: off, lambda c: color, smooth=16, hem=.01)

def zipper(b, z0, z1, c):
    pts = []
    for i in range(14):
        z = z0+(z1-z0)*i/13; p, n = surf(b, 0, z); pts.append(p+n*.002)
    b.add(tube(pts, .005, c, 6, flat=.6))
    p, n = surf(b, 0, z1-.01); b.add(rbox((.012, .006, .03), c, .002, 1, p+Vector((0, -.008, -.02))), 'spine_03')

def plate_on(b, x0, x1, z0, z1, off, color, front=True, smooth=16, hem=.014, extra=None):
    L = b.L; sg = -1 if front else 1
    cy = .03
    return b.shell(lambda c, m: x0-m < c.x < x1+m and z0-m < c.z < z1+m and (c.y-cy)*sg > -m, [((x0, 0, 0), X), ((x1, 0, 0), X), ((0, 0, z0), Z), ((0, 0, z1), Z), ((0, cy, 0), Y)], lambda p: off, color if callable(color) else (lambda c: color), smooth=smooth, hem=hem)

def kneepads(b, c1, c2, off=.04):
    k = b.L['knee']; lx = b.L['legx']
    for s in (1, -1):
        x = s*lx
        b.shell(lambda c, m: abs(c.x-x) < .058+m and k-.05-m < c.z < k+.085+m and c.y < .03+m, [((x+.058, 0, 0), X), ((x-.058, 0, 0), X), ((0, 0, k-.05), Z), ((0, 0, k+.085), Z), ((0, .03, 0), Y)],
            lambda p: off, lambda c: c2 if abs(c.z-k-.015) < .022 else c1, smooth=10, hem=.016)

def shoulder(b, color, trim, r=.085, tier=2):
    L = b.L
    for s in (1, -1):
        for t in range(tier):
            pr = [(r*(1.12+t*.14)*math.sin(a), r*.95*math.cos(a)) for a in [i*math.pi/2/7 for i in range(1, 8)]]
            pr = [(0, r*.95)]+pr+[(pr[-1][0]-.012, pr[-1][1]-.002)]
            g = lathe(pr, lambda c: trim if c.z < r*.2 else color, 22, scale=(1.0, 1.12, 1))
            xf(g, (s*(L['shx']+.02+t*.045), .062, L['shz']+.022-t*.02), (0, s*(.42+t*.3), 0)); b.add(g, 'upperarm_l' if s > 0 else 'upperarm_r')

def hood_up(b, c1, inner, ears=None, front=-.055):
    """fitted hood: ellipsoid shell opened with a slanted plane, blended to the shoulders"""
    H = b.J['Head']; k = b.head_scale; c = Vector((0, H.y+.02, H.z+.115*k))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=26, radius=1)
    for v in bm.verts:
        p = v.co.copy(); q = Vector((p.x*.128*k, p.y*.148*k+.012, p.z*.158*k))
        if p.z > 0 and p.y > 0: q.y += .02*p.z*p.y*2
        if p.z < -.2: t = (-.2-p.z)/.8; q.x *= 1+.42*t; q.y = q.y*(1+.1*t)+.02*t; q.z -= .02*t
        v.co = q+c
    no = Vector((0, 1, -.12)).normalized()
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=c+Vector((0, front*k, 0)), plane_no=no)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=c+Vector((0, (front+.02)*k, 0)), plane_no=no)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, 0, c.z-.15*k), plane_no=Z)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median()-c-Vector((0, front*k, 0))).dot(no) < 0 and f.calc_center_median().z > c.z-.15*k or f.calc_center_median().z < c.z-.15*k], context='FACES')
    paint(bm, lambda p: inner if (p-c-Vector((0, (front+.02)*k, 0))).dot(no) < 0 else c1)
    r = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.012); cl = bm.loops.layers.float_color['Col']; bm.normal_update()
    for f in bm.faces:
        q = f.calc_center_median()
        if f.normal.dot(Vector((q.x, q.y-c.y-.012, q.z-c.z))) < 0:
            for l in f.loops: l[cl] = inner
    b.add(bm, None, layer=True)
    dl = bm.verts.layers.deform.verify()
    for v in bm.verts:
        t = max(0, min(1, (v.co.z-(c.z-.16*k))/.09)); t = t*t*(3-2*t); v[dl].clear(); v[dl][b.bi['Head']] = max(t, .001); v[dl][b.bi['neck_01']] = max(1-t, .001)
    if ears:
        for s in (1, -1):
            g = lathe([(0, .075), (.012, .055), (.026, .025), (.036, 0), (.03, -.004)], ears[0], 14, scale=(1, .55, 1))
            i = lathe([(0, .058), (.014, .035), (.022, .004)], ears[1], 12, scale=(1, .4, 1), loc=(0, -.011, .004))
            j = join([g, i]); xf(j, (s*.072*k, c.y+.0, c.z+.122*k), (.05, s*.42, 0)); b.add(j, 'Head')
    return bm

def cowl(b, color, fur=None):
    """hood resting on the back / fur collar"""
    L = b.L; c = Vector((0, b.J['neck_01'].y+.02, L['neck']+.07)); pts = []; rs = []
    for i in range(28):
        a = 2*math.pi*i/28; back = (1+math.sin(a))/2
        pts.append(c+Vector((math.cos(a)*(.118+.02*back), math.sin(a)*(.108+.03*back)-.005, -.045*(1-back)+.02*back))); rs.append(.036+.016*back)
    g = tube(pts, rs, color, 12, closed=True, up=(0, 0, 1))
    if fur:
        for v in g.verts: v.co += (v.co-c).normalized()*noise.noise(v.co*60)*.016
    b.add(g, None, layer=False)
    return g

def headphones(b, c1, c2, glow):
    k = b.head_scale; H = b.J['Head']; z = H.z+.1*k; y = H.y+.012
    arc = [Vector((math.cos(a)*.098*k, y, z+math.sin(a)*.128*k)) for a in [math.pi*i/18 for i in range(19)]]
    b.add(tube(arc, .011, c1, 8, flat=.55, up=(1, 0, 0)), 'Head')
    for s in (1, -1):
        g = join([cyl(.041, .032, c1, 24, bevel=.009), cyl(.043, .012, c2, 24, bevel=.004, loc=(0, 0, -.012)), cyl(.026, .006, glow, 20, bevel=.002, loc=(0, 0, .017)), cyl(.034, .018, col('#22242b', 'leather'), 20, bevel=.007, loc=(0, 0, -.024))])
        xf(g, (0, 0, 0), (0, s*math.pi/2, 0)); xf(g, (s*.103*k, y, z)); b.add(g, 'Head')

def goggles(b, frame, lens, strap, up=0.0, sc=1.0):
    k = b.head_scale*sc; H = b.J['Head']; ez = H.z+(b.objs['eyez']-H.z)+up; 
    pts = []
    for i in range(40):
        a = 2*math.pi*i/40; pts.append(Vector((math.sin(a)*.084*k, H.y+.018-math.cos(a)*.112*k, ez+.006*math.cos(a))))
    b.add(tube(pts, .013, strap, 8, closed=True, flat=.35, up=(1, 0, 0)), 'Head')
    bm = bmesh.new(); n = 30; f = H.y+.018-.115*k
    def ring(sc, y, h=1):
        r = []
        for i in range(n):
            a = 2*math.pi*i/n; ca, sa = math.cos(a), math.sin(a)
            e = .55; x = math.copysign(abs(ca)**e, ca)*.075*k*sc; zz = math.copysign(abs(sa)**.7, sa)*.031*k*(sc if sc > .9 else sc*.98)
            if abs(x) < .018 and zz < 0: zz *= .55+.45*abs(x)/.018
            r.append(bm.verts.new((x, y+(abs(x)/(.075*k))**2*.042, ez+zz)))
        return r
    R = [ring(1.02, f+.03), ring(1.08, f+.008), ring(1.0, f-.006), ring(.86, f-.006), ring(.84, f+.001)]
    for a, c in zip(R, R[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], c[(i+1) % n], c[i]))
    lensf = []
    ce = bm.verts.new((0, f-.008, ez))
    for i in range(n): lensf.append(bm.faces.new((R[-1][i], R[-1][(i+1) % n], ce)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    ls = set(lensf); cl = bm.loops.layers.float_color.new('Col')
    for fc in bm.faces:
        for l in fc.loops: l[cl] = lens if fc in ls else frame
    b.add(bm, 'Head')

def facemask(b, color, trim=None, top=.012):
    """bandana / tactical half mask from the face surface"""
    H = b.J['Head']; k = b.head_scale; zt = H.z+.078*k+top; zb = H.z-.045
    return b.shell(lambda c, m: abs(c.x) < .12 and zb-m < c.z < zt+m-max(0, c.y-H.y)*.15 and c.y < H.y+.075+m, [((0, 0, zt), Z), ((0, 0, zb), Z), ((0, H.y+.075, 0), Y)], lambda p: .007+.006*max(0, -p[1]*10), (lambda c: trim if trim and c.z > zt-.014 else color), smooth=9, hem=.004)

def cap(b, c1, c2, back=False):
    k = b.head_scale; H = b.J['Head']; c = Vector((0, H.y+.022, H.z+.135*k))
    pr = [(0, .098), (.03, .096), (.06, .085), (.082, .06), (.094, .025), (.096, 0), (.09, -.002)]
    g = lathe([(r*k, z*k) for r, z in pr], lambda p: c2 if p.z < .012 else c1, 32, scale=(1, 1.2, 1)); parts = [g, lathe([(0, .012), (.012, .01), (.014, 0)], c2, 12, loc=(0, 0, .096*k))]
    bm = bmesh.new(); rows = []
    for j in range(5):
        t = j/4; row = []
        for i in range(17):
            a = math.pi*(.12+.76*i/16); r0 = .095*k; 
            x = math.cos(a)*r0; y = -math.sin(a)*r0*1.18; e = math.sin(a)**1.5*.075*k*t
            row.append(bm.verts.new((x*(1+.06*t), y-e, .008+.006*(1-abs(x)/r0)-t*.012*(1-(x/r0)**2)-.004*t)))
        rows.append(row)
    for a, d in zip(rows, rows[1:]):
        for i in range(16): bm.faces.new((a[i], a[i+1], d[i+1], d[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.006); paint(bm, c2); parts.append(bm)
    j = join(parts); xf(j, c, (-.12 if not back else .1, 0, math.pi if back else 0)); b.add(j, 'Head')

def ribhelm(b, main, trim, visor, crest=None):
    k = b.head_scale; H = b.J['Head']; c = Vector((0, H.y+.005, H.z+.095*k))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=34, radius=1)
    for v in bm.verts:
        p = v.co.copy(); x, y, z = p.x*.118*k, p.y*.142*k, p.z*.15*k
        if p.z < 0:
            t = -p.z; x *= 1-.16*t*(1 if p.y < 0 else .3); y -= .022*t*max(0, -p.y)      # jaw
        if p.y < 0 and abs(p.z) < .5: y *= 1-.05*(1-abs(p.z)/.5)
        v.co = Vector((x, y, z))
    def reg(p):
        zz = p.z/k
        if p.y < .01 and -.004 < zz-abs(p.x)*.12 < .044 and abs(p.x) < .112*k: return 'v'
        if p.y < -.05 and zz < -.012 and abs(p.x) < .034*k: return 't'
        if abs(p.x) < .013*k and zz > .05: return 't'
        return 'm'
    for co in ((0, 0, -.004*k), (0, 0, .044*k)):
        for s in (1, -1): bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=co, plane_no=Vector((-.12*s, 0, 1)).normalized())
    for x in (.034, -.034, .013, -.013): bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(x*k, 0, 0), plane_no=X)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, .01, 0), plane_no=Y)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -.128*k], context='FACES')
    vf = [f for f in bm.faces if reg(f.calc_center_median()) == 'v']; tf = [f for f in bm.faces if reg(f.calc_center_median()) == 't']
    paint(bm, lambda p: {'v': visor, 't': trim, 'm': main}[reg(p)])
    bm.normal_update()
    r = bmesh.ops.inset_region(bm, faces=vf, thickness=.005, depth=-.009, use_even_offset=True)
    cl = bm.loops.layers.float_color['Col']
    for f in r['faces']:
        for l in f.loops: l[cl] = trim
    r = bmesh.ops.inset_region(bm, faces=tf, thickness=.003, depth=.006, use_even_offset=True)
    xf(bm, c); b.add(bm, 'Head', layer=True)
    for s in (1, -1):
        g = join([cyl(.04, .022, trim, 24, bevel=.006), cyl(.026, .012, main, 20, bevel=.004, loc=(0, 0, .012)), cyl(.012, .006, visor, 14, bevel=.001, loc=(0, 0, .019))]); xf(g, (0, 0, 0), (0, s*math.pi/2, 0)); xf(g, c+Vector((s*.114*k, .01, .02*k))); b.add(g, 'Head')
    for i in range(3): b.add(rbox((.05-.008*i, .008, .005), col('#15171c', 'rubber'), .002, 1, c+Vector((0, -.148*k+.004*i, (-.05-.014*i)*k))), 'Head')
    if crest:
        pts = [c+Vector((0, math.cos(a)*-.146*k, math.sin(a)*.154*k)) for a in [math.pi*(.28+.5*i/12) for i in range(13)]]
        b.add(tube(pts, [.006+.02*math.sin(math.pi*(i+.6)/13.2) for i in range(13)], crest, 8, flat=1.0, up=(0, 0, 1)), 'Head')

def coat_skirt(b, z1, z0, colf, off=.05, flare=.09, gap=.05, seg=40):
    """long coat tails: lofted ring under the belt, thigh-weighted, open at the front"""
    L = b.L; cy = .045; bm = bmesh.new(); rows = []; nz = 9
    for j in range(nz):
        t = j/(nz-1); z = z1+(z0-z1)*t; row = []
        for i in range(seg+1):
            a = -math.pi/2+gap*(1+2.6*t)*1.0+(2*math.pi-2*gap*(1+2.6*t))*i/seg
            fold = .008*t*math.sin(a*9)
            row.append(bm.verts.new((math.cos(a)*(.178+off*.4+flare*t+fold), cy-.012*min(1,t*3)*(1 if math.sin(a)<0 else 0)+math.sin(a)*(.14+off*.4+(flare+.03)*min(1,t*1.8)*.9+fold), z)))
        rows.append(row)
    for a, c in zip(rows, rows[1:]):
        for i in range(seg): bm.faces.new((a[i], c[i], c[i+1], a[i+1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bm.faces[seg//2].normal.y < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.012)
    paint(bm, colf); dl = bm.verts.layers.deform.verify()
    for v in bm.verts:
        t = max(0, min(1, (z1-v.co.z)/(z1-z0))); s = max(-1, min(1, v.co.x/.11)); k = min(1, t*1.35)*.92
        w = {'pelvis': 1-k, 'thigh_l': k*(1+s)/2, 'thigh_r': k*(1-s)/2}
        for n, x in w.items():
            if x > .002: v[dl][b.bi[n]] = x
    b.rigid.append(bm); return bm

M = lambda h: col(h, 'metal'); C = lambda h: col(h, 'cloth'); LE = lambda h: col(h, 'leather'); KN = lambda h: col(h, 'knit'); RB = lambda h: col(h, 'rubber'); GL = lambda h: col(h, 'glow'); PL = lambda h: col(h, 'plain'); HX = lambda h: col(h, 'hex')

# ------------------------------------------------------------------ outfits
def ranger(b):
    L = b.L; teal, dk, org, tan = C('#1f8f96'), C('#17323f'), C('#ff8a1f'), C('#c9a46b')
    pants(b, L['ankle']+.14, lambda c: C('#4b4538'), baggy=.022)
    for s in (1, -1):
        for z in (L['knee']+.17,):
            p = side(b, s, .045, z); pouch(b, p-Vector((s*.012, 0, 0)), Vector((s, 0, 0)), (.1, .04, .125), C('#574f3f'), C('#443e32'), 'thigh_l' if s > 0 else 'thigh_r')
    def jc(c):
        ax = abs(c.x)
        if ax > L['wrist']-.085: return dk
        if L['elbow']-.105 < ax < L['elbow']-.065: return org
        if ax > L['shx']+.02: return teal
        if c.z > L['chest']+.09: return dk
        if L['chest']+.065 < c.z: return org
        if c.z < L['hip']+.045: return dk
        return teal
    b.cutextra = [((s*x, 0, 0), X) for s in (1, -1) for x in (L['wrist']-.085, L['elbow']-.105, L['elbow']-.065, L['shx']+.02)]+[((0, 0, z), Z) for z in (L['chest']+.09, L['chest']+.065, L['hip']+.045)]
    torso_top(b, L['wrist']-.05, neck=.03, colf=jc, off=.02)
    b.cutextra = []
    collar(b, .07, .02, dk, open_=.03)
    zipper(b, L['hip']+.03, L['neck']-.075, M('#c8ccd2'))
    band(b, L['waist']-.045, L['waist']-.002, .054, LE('#5b3a22'))
    p, n = surf(b, 0, L['waist']-.024); b.add(join([rbox((.06, .014, .05), M('#d8b25a'), .006, 2, p+Vector((0, -.004, 0))), rbox((.034, .018, .026), LE('#3a2415'), .004, 1, p+Vector((0, -.004, 0)))]), 'pelvis')
    for x in (.11, -.11): p, n = surf(b, x, L['waist']-.03); pouch(b, p, n, (.075, .045, .085), LE('#6b4527'), LE('#54351d'), 'pelvis')
    for s in (1, -1):
        p, n = surf(b, s*.085, L['chest']-.0); pouch(b, p-Vector((0, -.012, 0)), n, (.085, .024, .07), dk, C('#224757'), 'spine_03')
    straps(b, .098, .138, LE('#4a2f1c'), off=.036, zlow=L['belly']+.0)
    b.boots(L['ankle']+.2, LE('#6a4426'), RB('#23211f'), toe=(-.045, .075, LE('#50311a')), cuff=LE('#8a5c36'))
    gloves(b, L['wrist']-.075, lambda c: LE('#4a2f1c') if abs(c.x) > L['wrist']-.03 else org, fingerless=True)
    b.hairs = [('SimpleParted', '#5b3418')]; b.brow = '#4a2a14'

def nova(b):
    L = b.L; vi, dk, cy, wh = C('#6a35d9'), HX('#1b1830'), GL('#28e7ff'), C('#ece9f7')
    pants(b, L['ankle']+.12, lambda c: cy if abs(abs(c.x)-(L['legx']+.085)) < .008 and c.y > 0 and c.z > L['knee'] else (vi if c.z < L['knee']-.06 else dk), off=.007, baggy=.004, smooth=6, wrinkle=.003)
    def jc(c):
        ax = abs(c.x)
        if ax > L['wrist']-.075: return dk
        if L['elbow']+.02 < ax < L['elbow']+.035 or L['shx']+.075 < ax < L['shx']+.09: return cy
        if L['shx']+.09 <= ax < L['elbow']+.02: return wh
        if ax > L['shx']: return vi
        if c.z > L['chest']+.075: return wh
        if L['chest']+.063 < c.z: return cy
        if c.z < L['belly']-.035: return dk
        return vi
    b.cutextra = [((s*x, 0, 0), X) for s in (1, -1) for x in (L['wrist']-.075, L['elbow']+.02, L['elbow']+.035, L['shx']+.075, L['shx']+.09, L['shx'])]+[((0, 0, z), Z) for z in (L['chest']+.075, L['chest']+.063, L['belly']-.035)]
    torso_top(b, L['wrist']-.03, neck=.025, hemz=L['belly']-.07, off=.017, flare=.0, colf=jc, wrinkle=.006)
    band(b, L['waist']-.03, L['belly']-.045, .006, C('#26233f'), smooth=4)
    b.cutextra = []
    collar(b, .07, .018, wh, open_=.03)
    zipper(b, L['belly']-.05, L['neck']-.075, cy)
    band(b, L['hip']+.015, L['hip']+.05, .022, LE('#2a2540'), smooth=8)
    p, n = surf(b, 0, L['hip']+.032); b.add(cyl(.024, .014, cy, 20, bevel=.004, loc=p, rot=(math.pi/2, 0, 0)), 'pelvis')
    p, n = surf(b, .13, L['hip']+.01); pouch(b, p, n, (.08, .04, .1), LE('#2a2540'), LE('#6a35d9'), 'pelvis')
    kneepads(b, HX('#ece9f7'), cy, .022)
    b.boots(L['ankle']+.19, C('#ece9f7'), RB('#6a35d9'), toe=(-.03, .06, HX('#1b1830')), cuff=cy)
    gloves(b, L['wrist']-.06, lambda c: HX('#1b1830') if abs(c.x) > L['wrist']-.03 else cy, fingerless=True)
    headphones(b, PL('#1b1830'), PL('#6a35d9'), cy)
    b.hairs = [('Buns', '#ff5fb8')]; b.brow = '#7a2a5a'

def frost(b):
    L = b.L; wh, bl, dk = C('#e9eef4'), C('#2f6fd0'), C('#23344f')
    pants(b, L['ankle']+.14, lambda c: dk if c.z > L['knee']+.1 or c.z < L['knee']-.06 else C('#31466a'), off=.02, baggy=.02)
    def quilt(z): return abs(((z-L['hip'])/.062) % 1-.5)
    def jc(c):
        ax = abs(c.x)
        if ax > L['wrist']-.075: return dk
        if ax > L['shx']+.03: return bl if ax > L['elbow']-.02 else wh
        if c.z > L['chest']+.03: return bl
        return wh
    b.cutextra = [((s*x, 0, 0), X) for s in (1, -1) for x in (L['wrist']-.075, L['elbow']-.02, L['shx']+.03)]+[((0, 0, L['chest']+.03), Z)]
    def puff(bm, cl, dl):
        bm.normal_update()
        for v in bm.verts:
            ax = abs(v.co.x)
            t = math.sin(math.pi*((ax-L['shx'])/.075 % 1)) if ax > L['shx']+.03 else math.sin(math.pi*((v.co.z-L['hip'])/.085 % 1))
            if ax < L['wrist']-.08: v.co += v.normal*(.022*abs(t)**.6-.008)
    torso_top(b, L['wrist']-.045, neck=.02, hemz=L['hip']+.0, off=.03, flare=.022, colf=jc, wrinkle=0, smooth=26, post=puff)
    b.cutextra = []
    zipper(b, L['hip']-.03, L['neck']-.08, M('#ffc83d'))
    cowl(b, KN('#cdb89a'), fur=True)
    band(b, L['waist']-.04, L['waist']-.0, .062, LE('#23344f'), smooth=26)
    p, n = surf(b, 0, L['waist']-.02); b.add(rbox((.055, .016, .046), M('#ffc83d'), .006, 2, p), 'spine_01')
    p, n = surf(b, .12, L['waist']-.03); pouch(b, p, n, (.08, .045, .09), LE('#2f6fd0'), LE('#23344f'), 'spine_01')
    b.boots(L['ankle']+.21, LE('#3b4d6b'), RB('#e9eef4'), off=.024, toe=(-.04, .08, LE('#2a3850')), cuff=KN('#cdb89a'))
    gloves(b, L['wrist']-.07, lambda c: LE('#ffc83d') if abs(c.x) > L['wrist']-.03 else dk, off=.012)
    goggles(b, PL('#23344f'), col('#ff9d2e', 'glass'), C('#2f6fd0'), up=.075)
    facemask(b, KN('#2f6fd0'), KN('#e9eef4'), top=-.012)
    b.hairs = [('Buzzed', '#d9dde6')]; b.brow = '#aab0bd'; b.skin = 'light'

def blaze(b):
    L = b.L; red, blk, yel = C('#d7263d'), C('#25222a'), C('#ffd23f')
    def pc(c):
        if L['knee']-.115 < c.z < L['knee']-.085: return yel
        if abs(c.x) > L['legx']+.06 and c.z > L['knee']+.1: return red
        return blk
    b.cutextra = [((0, 0, L['knee']-.115), Z), ((0, 0, L['knee']-.085), Z), ((L['legx']+.06, 0, 0), X), ((-L['legx']-.06, 0, 0), X)]
    pants(b, L['ankle']+.13, pc, off=.014, baggy=.022, top=L['waist']+.01)
    b.cutextra = []
    band(b, L['belly']-.01, L['chest']+.03, .008, C('#3a3540'), smooth=6)          # sports top under the vest
    def jc(c):
        if abs(c.x) > L['shx']-.022: return yel
        if c.z < L['belly']+.03: return yel
        if c.z < L['belly']+.055: return blk
        return red
    b.cutextra = [((L['shx']-.022, 0, 0), X), ((-L['shx']+.022, 0, 0), X), ((0, 0, L['belly']+.03), Z), ((0, 0, L['belly']+.055), Z)]
    torso_top(b, L['shx']+.0, neck=.02, hemz=L['belly']+.008, off=.024, flare=0, colf=jc, vneck=.11, wrinkle=.006)
    b.cutextra = []
    collar(b, .05, .03, blk, open_=.07, flare=.03)
    band(b, L['waist']-.05, L['waist']-.008, .034, LE('#4a2f1c'))
    p, n = surf(b, 0, L['waist']-.03); b.add(rbox((.06, .014, .05), M('#ffd23f'), .006, 2, p), 'pelvis')
    for x in (.12, -.13): p, n = surf(b, x, L['waist']-.05); pouch(b, p, n, (.07, .045, .09), LE('#4a2f1c'), LE('#d7263d'), 'pelvis')
    kneepads(b, PL('#3a3540'), PL('#ffd23f'), .042)
    b.boots(L['ankle']+.18, LE('#33303a'), RB('#d7263d'), toe=(-.035, .07, M('#8b8f99')), cuff=LE('#d7263d'))
    gloves(b, L['elbow']+.09, lambda c: blk if abs(c.x) > L['wrist']-.03 else (red if abs(c.x) > L['wrist']-.075 else blk), fingerless=True)
    goggles(b, PL('#25222a'), col('#28e7ff', 'glass'), LE('#25222a'), up=.05, sc=1.13)
    b.hairs = [('Long', '#e2401b')]; b.brow = '#7d2410'; b.skin = 'light'

def ironclad(b):
    L = b.L; st, dk, gold, gl = M('#8d99ab'), HX('#20242e'), M('#e2a93b'), GL('#ff5a1f')
    pants(b, L['ankle']+.05, lambda c: dk, off=.01, baggy=.004, smooth=6, wrinkle=.003)
    torso_top(b, L['wrist']-.02, neck=.04, off=.008, flare=0, colf=lambda c: dk, smooth=5, wrinkle=.003)
    def cp(c):
        if abs(c.x) < .022 and c.z > L['chest']-.03: return gl
        if c.z > L['chest']+.132 or c.z < L['chest']-.057: return gold
        return st
    b.cutextra = [((.022, 0, 0), X), ((-.022, 0, 0), X), ((0, 0, L['chest']-.06), Z), ((0, 0, L['chest']+.132), Z), ((0, 0, L['chest']-.057), Z)]
    plate_on(b, -.165, .165, L['chest']-.075, L['chest']+.15, .045, cp, True, 20)
    plate_on(b, -.165, .165, L['chest']-.075, L['chest']+.15, .04, cp, False, 20)
    b.cutextra = []
    for i in range(3): plate_on(b, -.12+.012*i, .12-.012*i, L['belly']-.02-.045*i, L['belly']+.021-.045*i, .032-.003*i, st if i % 2 else M('#6f7b8d'), True, 18)
    band(b, L['waist']-.055, L['waist']-.012, .034, LE('#3a2a1a'))
    p, n = surf(b, 0, L['waist']-.033); b.add(join([cyl(.036, .02, gold, 24, bevel=.006, loc=p, rot=(math.pi/2, 0, 0)), cyl(.02, .026, gl, 20, bevel=.004, loc=p, rot=(math.pi/2, 0, 0))]), 'pelvis')
    for s in (1, -1):  # tassets, thigh + shin + forearm plates
        bn = 'thigh_l' if s > 0 else 'thigh_r'; x = s*(L['legx']+.02)
        b.shell(lambda c, m: abs(c.x-x) < .085+m and L['knee']+.12-m < c.z < L['hip']-.03+m and c.y < .05+m, [((x+.085, 0, 0), X), ((x-.085, 0, 0), X), ((0, 0, L['knee']+.12), Z), ((0, 0, L['hip']-.03), Z), ((0, .05, 0), Y), ((0, 0, L['knee']+.14), Z)], lambda p: .03, lambda c: gold if c.z < L['knee']+.14 else st, smooth=12, hem=.014)
        x2 = s*L['legx']
        b.shell(lambda c, m: abs(c.x-x2) < .075+m and L['ankle']+.05-m < c.z < L['knee']-.06+m and c.y < .055+m, [((x2+.075, 0, 0), X), ((x2-.075, 0, 0), X), ((0, 0, L['ankle']+.05), Z), ((0, 0, L['knee']-.06), Z), ((0, .055, 0), Y), ((x2+.01, 0, 0), X), ((x2-.01, 0, 0), X)], lambda p: .03, lambda c: gl if abs(c.x-x2) < .01 else st, smooth=10, hem=.014)
        e = L['elbow']
        b.shell(lambda c, m: e+.07-m < s*c.x < L['wrist']-.045+m and c.z > L['shz']-.02-m, [((s*(e+.07), 0, 0), X), ((s*(L['wrist']-.045), 0, 0), X), ((0, 0, L['shz']-.02), Z), ((s*(L['wrist']-.065), 0, 0), X)], lambda p: .026, lambda c: gold if s*c.x > L['wrist']-.065 else st, smooth=8, hem=.012)
    kneepads(b, st, gold, .036)
    shoulder(b, st, gold, .09, 2)
    b.boots(L['ankle']+.13, st, RB('#20242e'), toe=(-.045, .07, gold), cuff=gold)
    gloves(b, L['wrist']-.05, lambda c: dk if abs(c.x) > L['wrist']-.03 else gold, off=.008)
    ribhelm(b, st, gold, gl, crest=M('#c2371f'))
    b.hairs = []; b.nohead = True

def pixel(b):
    L = b.L; pk, wh, dk, mint = C('#ff7ac6'), C('#fff4fb'), C('#2b2440'), GL('#7dffc8')
    pants(b, L['ankle']+.1, lambda c: wh if abs(c.x) > L['legx']+.07 and c.z < L['hip'] else dk, off=.014, baggy=.016)
    def jc(c):
        ax = abs(c.x)
        if ax > L['wrist']-.06 or c.z < L['hip']+.045: return KN('#ff4fae')
        if L['elbow']-.03 < ax < L['elbow']+.05: return wh
        if L['chest']-.03 < c.z < L['chest']+.03 and ax < L['shx']-.01: return wh
        return pk
    b.cutextra = [((s*x, 0, 0), X) for s in (1, -1) for x in (L['wrist']-.06, L['elbow']-.03, L['elbow']+.05)]+[((0, 0, z), Z) for z in (L['hip']+.045, L['chest']-.03, L['chest']+.03)]
    torso_top(b, L['wrist']-.02, neck=.03, hemz=L['hip']+.005, off=.028, flare=.012, colf=jc, wrinkle=.011, smooth=20, sl_off=.03)
    b.cutextra = []
    hood_up(b, pk, KN('#ff4fae'), ears=(pk, C('#fff4fb')))
    p, n = surf(b, 0, L['belly']-.07); g = rbox((.2, .03, .1), C('#ff62b8'), .012, 3, taper=(.78, .9)); xf(g, p+Vector((0, .006, 0))); b.add(g, None)
    for s in (1, -1):
        a = Vector((s*.028, 0, L['neck']-.0)); pts = [surf(b, s*(.028+.004*i), L['neck']-.02-.018*i)[0]+Vector((0, -.006, 0)) for i in range(7)]
        b.add(tube(pts, .0045, C('#fff4fb'), 6)); b.add(cyl(.006, .02, M('#c8ccd2'), 10, bevel=.002, loc=pts[-1]-Vector((0, 0, .01))), 'spine_03')
    p, n = surf(b, .0, L['chest']+.002); 
    for (dx, dz) in ((-.03, .012), (.03, .012), (-.015, -.014), (0, -.018), (.015, -.014)): b.add(rbox((.016, .008, .016), mint, .002, 1, p+Vector((dx, -.001, dz))), 'spine_03')
    b.boots(L['ankle']+.1, C('#fff4fb'), RB('#7dffc8'), toe=(-.03, .06, C('#ff7ac6')), cuff=KN('#2b2440'), solez=.036)
    gloves(b, L['wrist']-.045, lambda c: dk, fingerless=True)
    b.hairs = [('BuzzedFemale', '#4be0c0')]; b.brow = '#2a8f7c'; b.skin = 'light'; b.fringe = '#4be0c0'

def brine(b):
    L = b.L; navy, gold, wh, red = C('#1d2f57'), M('#e8b64c'), C('#efe6d2'), C('#a8242e')
    pants(b, L['ankle']+.26, lambda c: C('#d9cbb0'), off=.012, baggy=.02)
    torso_top(b, L['shx']+.1, neck=.0, off=.012, flare=0, colf=lambda c: wh, smooth=8, hemz=L['waist']-.02)
    def jc(c):
        ax = abs(c.x)
        if ax > L['wrist']-.12: return red
        if L['wrist']-.135 < ax: return gold
        if c.y < .02 and ax < .062 and c.z < L['neck']: return red
        return navy
    b.cutextra = [((s*x, 0, 0), X) for s in (1, -1) for x in (L['wrist']-.12, L['wrist']-.135, .062)]
    torso_top(b, L['wrist']-.03, neck=.025, hemz=L['waist']-.06, off=.03, flare=.012, colf=jc, vneck=.2, wrinkle=.007, sl_off=.024)
    b.cutextra = []
    collar(b, .085, .045, lambda c: gold if c.z > L['neck']+.06+.3*(c.y-.03) else navy, open_=.065, flare=.035)
    coat_skirt(b, L['waist']-.045, L['knee']+.05, lambda c: gold if c.z < L['knee']+.075 else navy)
    band(b, L['waist']-.065, L['waist']-.005, .052, LE('#4a2a16'))
    p, n = surf(b, 0, L['waist']-.035); b.add(join([rbox((.085, .018, .07), gold, .008, 2, p), rbox((.05, .024, .036), LE('#2d190d'), .004, 1, p)]), 'pelvis')
    straps_c = b.shell(lambda c, m: -.03-m < (c.x+(c.z-L['chest'])*.75) < .03+m and L['waist']-.02-m < c.z < L['neck']+.03+m and abs(c.x) < .19, [((-.03, 0, L['chest']), Vector((1, 0, .75)).normalized()), ((.03, 0, L['chest']), Vector((1, 0, .75)).normalized())], lambda p: .042, lambda c: LE('#5a3620'), smooth=18, hem=.01)
    for s in (1, -1):
        for i in range(4):
            p, n = surf(b, s*(.075+.004*i), L['belly']-.05+.06*i); b.add(xf(lathe([(0, .008), (.008, .006), (.011, 0)], gold, 12), p, (math.pi/2, 0, 0)), None)
        g = lathe([(0, .05), (.03, .046), (.06, .03), (.078, .008), (.07, .0)], gold, 20, scale=(1, 1.1, 1)); xf(g, (s*(L['shx']-.005), .06, L['shz']+.035), (0, s*.3, 0)); b.add(g, 'clavicle_l' if s > 0 else 'clavicle_r')
        for i in range(9):
            a = math.pi*(i/8-.5); b.add(cyl(.007, .045, gold, 6, bevel=0, loc=(s*(L['shx']+.055), .06+math.sin(a)*.075, L['shz']+.01-.02*math.cos(a)*0)), 'upperarm_l' if s > 0 else 'upperarm_r')
    b.boots(L['ankle']+.31, LE('#3a2416'), RB('#1e1410'), off=.024, cuff=LE('#8a5c36'))
    gloves(b, L['wrist']-.05, lambda c: LE('#4a2a16'), fingerless=False)
    # tricorn
    k = b.head_scale; H = b.J['Head']; c = Vector((0, H.y+.02, H.z+.165*k))
    crown = lathe([(0, .085), (.05, .083), (.082, .065), (.096, .03), (.1, 0)], C('#1d2f57'), 32, scale=(1, 1.15, 1))
    bm = bmesh.new(); rows = []
    for j in range(7):
        t = j/6; row = []
        for i in range(60):
            a = 2*math.pi*i/60; tri = math.cos(3*(a+math.pi/2)); r = .1+t*(.075+.05*max(0, tri)**1.5-.03*max(0, -tri))
            lift = t*t*(.095*max(0, -tri)**.7+.02)
            row.append(bm.verts.new((math.cos(a)*r, math.sin(a)*r*1.12, lift)))
        rows.append(row)
    for a, d in zip(rows, rows[1:]):
        for i in range(60): bm.faces.new((a[i], a[(i+1) % 60], d[(i+1) % 60], d[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); cl = bm.loops.layers.float_color.new('Col')
    for f in bm.faces:
        r = max(range(7), key=lambda j: 0) ; rr = f.verts[0]
        for l in f.loops: l[cl] = C('#1d2f57')
    last = set(rows[-1]); 
    for f in bm.faces:
        if sum(v in last for v in f.verts) == 2:
            for l in f.loops: l[cl] = gold
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.007)
    bandg = lathe([(.103, 0), (.104, .02), (.099, .022)], red, 32, scale=(1, 1.15, 1))
    hat = join([crown, bm, bandg]); xf(hat, c, (-.08, 0, 0), (k*.98, k*.98, k*.98)); b.add(hat, 'Head')
    b.hairs = [('Beard', '#c9682f'), ('Buzzed', '#8a4520')]; b.brow = '#7a3d1a'; b.skin = 'light'

def j_edge(c, ez, k): return c.z > ez+.022*k+.008*abs(c.x)/(.096*k) or c.z < ez-.018*k+.008*abs(c.x)/(.096*k)

def onyx(b):
    L = b.L; blk, gr, gl = HX('#1a1d24'), C('#343a46'), GL('#ffb01f')
    pants(b, L['ankle']+.08, lambda c: blk if c.z > L['knee']+.02 else gr, off=.008, baggy=.006, smooth=6, wrinkle=.004)
    def jc(c):
        ax = abs(c.x)
        if ax > L['shx']+.03: return gr if ax < L['elbow']-.03 else blk
        if c.z > L['chest']+.1: return gr
        return blk
    b.cutextra = [((s*x, 0, 0), X) for s in (1, -1) for x in (L['elbow']-.03, L['shx']+.03)]+[((0, 0, L['chest']+.1), Z)]
    torso_top(b, L['wrist']-.02, neck=.045, off=.01, flare=0, colf=jc, smooth=6, wrinkle=.004)
    b.cutextra = []
    vest = lambda c: gl if abs(c.x) < .006 and c.y < 0 else (PL('#23272f') if L['chest']-.03 < c.z < L['chest']+.05 else gr)
    b.cutextra = [((.006, 0, 0), X), ((-.006, 0, 0), X), ((0, 0, L['chest']-.03), Z), ((0, 0, L['chest']+.05), Z)]
    torso_top(b, L['shx']-.035, neck=-.03, hemz=L['belly']-.05, off=.032, flare=0, colf=vest, smooth=18, wrinkle=0, vneck=.05)
    b.cutextra = []
    for i, x in enumerate((-.1, -.045, .045, .1)):
        p, n = surf(b, x, L['belly']+.01); pouch(b, p, n, (.045, .032, .085), PL('#23272f'), C('#454d5c'), 'spine_02')
    band(b, L['hip']+.05, L['hip']+.09, .026, LE('#23272f'))
    for x in (.13, -.13): p, n = surf(b, x, L['hip']+.045); pouch(b, p, n, (.07, .045, .09), PL('#23272f'), C('#454d5c'), 'pelvis')
    # thigh holster
    p = side(b, 1, .04, L['hip']-.16); b.add(join([rbox((.03, .075, .16), PL('#23272f'), .01, 2, p), rbox((.026, .03, .06), RB('#101216'), .006, 2, p+Vector((.004, .02, .09)), (-.2, 0, 0))]), 'thigh_l')
    z = L['hip']-.13
    b.shell(lambda c, m: 0 < c.x < .3 and z-.012-m < c.z < z+.012+m, [((0, 0, z-.012), Z), ((0, 0, z+.012), Z)], lambda p: .02, lambda c: LE('#23272f'), smooth=8, hem=.006, clearx=True)
    kneepads(b, PL('#23272f'), gl, .03)
    shoulder(b, PL('#23272f'), gl, .07, 1)
    b.boots(L['ankle']+.17, LE('#23272f'), RB('#0f1115'), toe=(-.035, .065, PL('#343a46')), cuff=C('#454d5c'))
    gloves(b, L['wrist']-.06, lambda c: LE('#1a1d24') if abs(c.x) > L['wrist']-.03 else gl)
    facemask(b, PL('#23272f'), gl, top=.004)
    # visor
    k = b.head_scale; H = b.J['Head']; ez = b.objs['eyez']; bm = bmesh.new(); rows = []
    for j in range(5):
        zz = ez-.022*k+.05*k*j/4; row = []
        for i in range(25):
            a = math.pi*(-.02+1.04*i/24); row.append(bm.verts.new((math.cos(a)*.096*k, H.y+.03-math.sin(a)*(.14+.005*math.sin(j/4*math.pi))*k, zz+.008*abs(math.cos(a)))))
        rows.append(row)
    for a, d in zip(rows, rows[1:]):
        for i in range(24): bm.faces.new((a[i], a[i+1], d[i+1], d[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.004)
    paint(bm, lambda c: PL('#15171c') if j_edge(c, ez, k) else col('#ffb01f', 'glow')); b.add(bm, 'Head')
    b.hairs = [('BuzzedFemale', '#16181d')]; b.brow = '#16181d'

OUTFITS = dict(ranger=(ranger, 'Male'), nova=(nova, 'Female'), frost=(frost, 'Male'), blaze=(blaze, 'Female'), ironclad=(ironclad, 'Male'), pixel=(pixel, 'Female'), brine=(brine, 'Male'), onyx=(onyx, 'Female'))

def simple_mat(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); return m

def build(id):
    fn, sex = OUTFITS[id]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    b = Body(BASE+f'Superhero_{sex}_FullBody.gltf', head=1.12)
    b.cutextra = []; b.nohead = False; b.skin = 'dark'; b.fringe = None; b.hairs = []; b.brow = '#333333'
    eo = b.objs['eyes']; b.objs['eyez'] = b.J['Head'].z+((sum((eo.matrix_world @ v.co).z for v in eo.data.vertices)/len(eo.data.vertices))-b.J['Head'].z)*b.head_scale
    sh = b.shell
    def shell2(region, cuts, *a, **k): return sh(region, cuts+b.cutextra, *a, **k)
    b.shell = shell2
    fn(b)
    # ---- cull skin + inner layers hidden under outer layers
    def cull(P, N, F, bvhs, depth=.075):
        cov = np.zeros(len(P), bool)
        for i, (p, n) in enumerate(zip(P, N)):
            p, n = Vector(p), Vector(n)
            if n.length < .5: continue
            for t in bvhs:
                h = t.ray_cast(p-n*.002, n, depth)
                if h[0]: cov[i] = True; break
        c2 = cov.copy()
        for f in F:                         # erode one ring so borders always overlap
            if not all(cov[list(f)]): c2[list(f)] = False
        return c2
    trees = [BVHTree.FromBMesh(x) for x in b.layers]
    cov = cull(b.wP, b.wN, b.wF, trees)
    keep = [k for k, f in enumerate(b.F) if not all(cov[b.weld[list(f)]])]
    if b.nohead: keep = [k for k in keep if b.P[list(b.F[k])].mean(0)[2] < b.J['Head'].z-.03]
    for li, bm in enumerate(b.layers[:-1]):
        bm.verts.index_update(); bm.normal_update()
        P = [v.co.copy() for v in bm.verts]; N = [v.normal.copy() for v in bm.verts]; F = [tuple(v.index for v in f.verts) for f in bm.faces]
        c = cull(P, N, F, trees[li+1:], .06); bm.faces.ensure_lookup_table()
        kill = [bm.faces[i] for i, f in enumerate(F) if all(c[list(f)])]
        bmesh.ops.delete(bm, geom=kill, context='FACES')
    bms = b.layers+b.rigid
    ao(bms, dist=.16, rays=16, strength=.9)
    for x in bms:
        bmesh.ops.triangulate(x, faces=x.faces[:]); box_uv(x, 2.2)
    out = join_def(bms, b)
    objs = []
    o = to_object(out, 'Outfit', b.arm, b.bones); o.data.materials.append(simple_mat('Outfit')); objs.append(o)
    # skin
    bm = bmesh.new(); dl = bm.verts.layers.deform.verify(); uv = bm.loops.layers.uv.new('UVMap'); vm = {}
    for k in keep:
        vs = []
        for i in b.F[k]:
            w = int(b.weld[i])
            if w not in vm:
                v = bm.verts.new(b.wP[w]); vm[w] = v
                for g in np.nonzero(b.wW[w] > .003)[0]: v[dl][int(g)] = float(b.wW[w, g])
            vs.append(vm[w])
        try: f = bm.faces.new(vs)
        except ValueError: continue
        for l, u in zip(f.loops, b.UV[k]): l[uv].uv = u
    cl = bm.loops.layers.float_color.new('Col')
    for f in bm.faces:
        for l in f.loops: l[cl] = (1, 1, 1, 1)
    if bm.faces: ao([bm], .12, 16, .7, extra=bms)
    o = to_object(bm, 'Skin', b.arm, b.bones, sharp=9); o.data.materials.append(simple_mat('Skin')); objs.append(o)
    # hair + brows + eyes
    def grab(src, k, colr):
        g = bmesh.new(); g.from_mesh(src.data); g.transform(src.matrix_world)
        c = b.J['Head']
        for v in g.verts: v.co = c+(v.co-c)*b.head_scale
        for n in [x for x in g.loops.layers.uv.keys()][1:]: g.loops.layers.uv.remove(g.loops.layers.uv[n])
        for ly in list(g.verts.layers.deform.values()): g.verts.layers.deform.remove(ly)
        dl = g.verts.layers.deform.verify()
        for v in g.verts: v[dl][b.bi['Head']] = 1
        for n in list(g.loops.layers.float_color.keys())+list(g.loops.layers.color.keys()):
            pass
        cc = g.loops.layers.float_color.new('Col'); lo = min(v.co.z for v in g.verts); hi = max(v.co.z for v in g.verts)
        for f in g.faces:
            for l in f.loops:
                t = .72+.4*(l.vert.co.z-lo)/max(hi-lo, .01); l[cc] = (colr[0]*t, colr[1]*t, colr[2]*t, 0)
        return g
    hs = []
    if not b.nohead:
        hs.append(grab(b.objs['brows'], 1, lin(b.brow)))
        for h, c in b.hairs:
            before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=BASE+f'Hair_{h}.gltf')
            for ob in [x for x in set(bpy.data.objects)-before if x.type == 'MESH' and x.name.startswith('Hair')]:
                bpy.context.view_layer.update(); g = grab(ob, 1, lin(c))
                if h == 'Buzzed' or h == 'BuzzedFemale': 
                    if any(x[0] == 'Beard' for x in b.hairs) or b.fringe: pass
                hs.append(g)
        j = bmesh.new(); 
        for g in hs:
            me = bpy.data.meshes.new('t'); g.to_mesh(me); j.from_mesh(me)
        ao([j], .06, 12, .8)
        o = to_object(j, 'Hair', b.arm, b.bones, sharp=1.2); o.data.materials.append(simple_mat('Hair')); objs.append(o)
        g = grab(b.objs['eyes'], 1, (1, 1, 1)); o = to_object(g, 'Eyes', b.arm, b.bones, sharp=9); o.data.materials.append(simple_mat('Eyes')); objs.append(o)
    # ---- far LOD: one vertex-coloured mesh
    skin = lin('#b77a52' if b.skin == 'dark' else '#e0a27e'); lod = bmesh.new()
    for o in objs:
        if o.name.startswith('Eyes'): continue
        me = o.data.copy(); t = bmesh.new(); t.from_mesh(me); cl = t.loops.layers.float_color['Col']
        if o.name.startswith('Skin'):
            for f in t.faces:
                for l in f.loops: c = l[cl]; l[cl] = (skin[0]*c[0], skin[1]*c[1], skin[2]*c[2], 0)
        me2 = bpy.data.meshes.new('t'); t.to_mesh(me2); lod.from_mesh(me2)
    bmesh.ops.remove_doubles(lod, verts=lod.verts[:], dist=.0005)
    lo = to_object(lod, 'LOD', b.arm, b.bones, sharp=1.0); lo.modifiers.remove(lo.modifiers['Armature'])
    m = lo.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 4200/max(1, tris(lo)))
    ev = lo.evaluated_get(bpy.context.evaluated_depsgraph_get()); nm = bpy.data.meshes.new_from_object(ev); lo.modifiers.clear(); lo.data = nm
    m = lo.modifiers.new('Armature', 'ARMATURE'); m.object = b.arm; lo.data.materials.clear(); lo.data.materials.append(simple_mat('LOD')); 
    if 'Col' in lo.data.color_attributes: lo.data.color_attributes.active_color_name = 'Col'
    objs.append(lo)
    for o in list(bpy.data.objects):
        if o not in objs and o != b.arm: bpy.data.objects.remove(o)
    b.arm['skin'] = b.skin; b.arm['sex'] = sex
    print(id, {o.name: tris(o) for o in objs}, flush=True)
    export(OUT+f'char_{id}.glb', objs+[b.arm])

def join_def(bms, b):
    out = bmesh.new(); out.verts.layers.deform.verify(); out.loops.layers.float_color.new('Col'); out.loops.layers.uv.new('UVMap')
    for x in bms:
        me = bpy.data.meshes.new('t'); x.to_mesh(me); out.from_mesh(me)
    return out

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for id in (ONLY or OUTFITS): build(id)
