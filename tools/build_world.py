"""Original building modules, player-build cells and island props. usage: build_world.py <out.glb>
Origin = centre of the footprint at floor level, front/outside faces -Y (-> +Z in three.js). T=4 m tile, H=3.2 m storey."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_gear import *
T, H = 4.0, 3.2
Item.all.clear()
def tint(h, mat='plain'): c = col(h, mat); return (*c[:3], c[3]+.5/16)       # tintable per instance
TRIM, PLAST, WOODF = PL('#f1ece0'), col('#e9dfcb', 'concrete'), col('#a9713f', 'planks')
CONC = col('#b9b6ae', 'concrete')
def slab(x0, x1, z0, z1, y0, y1, c, bev=0): return rbox((x1-x0, y1-y0, z1-z0), c, bev, 1, ((x0+x1)/2, (y0+y1)/2, (z0+z1)/2))
def holes(rects):
    """partition of the 4x3.2 wall around rectangular openings"""
    xs = sorted({-2., 2.}|{r[0] for r in rects}|{r[1] for r in rects}); zs = sorted({0., H}|{r[2] for r in rects}|{r[3] for r in rects}); out = []
    for a, b in zip(xs, xs[1:]):
        run = None
        for c, d in zip(zs, zs[1:]):
            hit = any(r[0] <= (a+b)/2 <= r[1] and r[2] <= (c+d)/2 <= r[3] for r in rects)
            if not hit: run = (run[0], d) if run else (c, d)
            if hit or d == H:
                if run: out.append((a, b, *run))
                run = None
    return out
OPEN = dict(wall=[], win=[(-.85, .85, .95, 2.35)], win2=[(-1.55, -.35, .95, 2.35), (.35, 1.55, .95, 2.35)], door=[(-.75, .75, 0, 2.35)], shop=[(-1.75, 1.75, .5, 2.6)], garage=[(-1.7, 1.7, 0, 2.7)])
def frame(i, r, c, d=.05, sill=True, door=False):
    x0, x1, z0, z1 = r; w = .09
    for y in (-.13, .13):
        i.add(slab(x0-w, x0+.02, z0, z1+w, y-d/2, y+d/2, c, .008)).add(slab(x1-.02, x1+w, z0, z1+w, y-d/2, y+d/2, c, .008)).add(slab(x0-w*1.4, x1+w*1.4, z1-.02, z1+w*1.2, y-d*.7, y+d*.7, c, .01))
    for a in ((x0, x0+.03, z0, z1), (x1-.03, x1, z0, z1), (x0, x1, z1-.03, z1)): i.add(slab(*a, -.12, .12, c))
    if not door:
        i.add(slab(x0-.12, x1+.12, z0-.07, z0+.02, -.2, .17, c, .012))
        m = (x0+x1)/2; i.add(slab(m-.025, m+.025, z0, z1, -.03, .03, c, .006)).add(slab(x0, x1, z0+(z1-z0)*.55-.02, z0+(z1-z0)*.55+.02, -.03, .03, c, .006))
def wall(style, kind):
    i = Item(f'wall_{style}_{kind}'); R = OPEN[kind]
    out = dict(house=tint('#e8e8e8', 'planks'), brick=tint('#f0ebe6', 'brick'), conc=tint('#e8e8e8', 'concrete'), metal=tint('#d8dde2', 'corrugated'), barn=tint('#eae6e2', 'planks'))[style]
    inn = dict(house=PLAST, brick=col('#d9cdb8', 'concrete'), conc=col('#dfe3e6', 'concrete'), metal=col('#8d949c', 'corrugated'), barn=col('#9a6a3c', 'planks'))[style]
    for (a, b, c, d) in holes(R):
        i.add(slab(a, b, c, d, -.1, 0, out)); i.add(slab(a, b, c, d, 0, .1, inn))
    tr = dict(house=TRIM, brick=col('#d8d0c0', 'concrete'), conc=PL('#5b6470'), metal=M('#5b6470'), barn=PL('#f1ece0'))[style]
    for (a, b, c, d) in holes([(r[0], r[1], 0, 3) for r in R if r[2] == 0]): 
        if c == 0: i.add(slab(a, b, 0, .16, -.15, -.1, tr if style != 'brick' else CONC, .01)).add(slab(a, b, 0, .12, .1, .125, TRIM if style in ('house', 'brick', 'conc') else tr, .006))
    i.add(slab(-2, 2, H-.14, H, -.16, -.1, tr, .012))
    for r in R:
        if kind == 'garage':
            frame(i, r, tr, door=True); i.add(slab(r[0], r[1], r[3]-.35, r[3], -.05, .05, M('#c8ccd2')))
        elif kind == 'shop':
            frame(i, r, tr); 
        else: frame(i, r, tr, door=kind == 'door')
    if kind == 'shop':
        for k in range(8): i.add(xf(rbox((.44, 1.1, .03), CL('#fff4e0') if k % 2 else (*col('#e8e8e8', 'cloth')[:3], (1.5)/16), .004, 1), (-1.54+.44*k, -.62, 2.72), (.38, 0, 0)))
    if style == 'house' and kind.startswith('win'):
        for r in R:
            w = (r[1]-r[0])*.26
            for s in (-1, 1):
                x = r[0]-.12-w/2 if s < 0 else r[1]+.12+w/2
                if abs(x)+w/2 < 1.98:
                    i.add(slab(x-w/2, x+w/2, r[2], r[3], -.145, -.1, PL('#3f5b6b'), .008))
                    for k in range(7): i.add(slab(x-w/2+.03, x+w/2-.03, r[2]+.08+k*.18, r[2]+.19+k*.18, -.16, -.14, PL('#4d6d80')))
    if style == 'barn' and kind == 'wall':
        for s in (1, -1): i.add(rbox((.14, .04, 4.6), PL('#f1ece0'), .008, 1, (0, -.12, 1.6), (0, s*.87, 0)))
    if style in ('metal', 'conc') and kind == 'wall': i.add(slab(-.06, .06, 0, H, -.14, -.1, tr, .01))
def modules():
    for st in ('house', 'brick', 'conc', 'metal', 'barn'):
        for k in dict(house=('wall', 'win', 'win2', 'door'), brick=('wall', 'win2', 'door', 'shop'), conc=('wall', 'win2', 'door', 'shop'), metal=('wall', 'win', 'door', 'garage'), barn=('wall', 'win', 'garage'))[st]: wall(st, k)
    for n, c in (('house', TRIM), ('brick', col('#d8d0c0', 'concrete')), ('conc', PL('#5b6470')), ('metal', M('#5b6470')), ('barn', PL('#f1ece0'))): Item('post_'+n).add(rbox((.36, .36, H), c, .03, 2, (0, 0, H/2)))
    for n, c in (('wood', WOODF), ('tile', col('#dfe3e6', 'tiles')), ('conc', CONC)):
        Item('floor_'+n).add(slab(-2, 2, -.1, 0, -2, 2, c)).add(slab(-2, 2, -.2, -.1, -2, 2, PLAST))
    i = Item('stairs'); n = 12
    for k in range(n): i.add(rbox((1.8, 4.0/n+.03, .07), WOODF, .01, 1, (0, 2-4.0*(k+.5)/n, H*(k+1)/n-.035))).add(rbox((1.76, .03, H/n), TRIM, 0, 1, (0, 2-4.0*k/n-.015, H*(k+.5)/n)))
    for s in (1, -1):
        i.add(extrude2d([(2, 0), (2, .12), (-2, H), (-2, H-.38), (1.55, 0)], .06, TRIM, .008, 1)) if False else i.add(xf(extrude2d([(2, 0), (2, .16), (-2, H+.02), (-2, H-.36), (1.55, 0)], .06, TRIM, .008, 1), (s*.93, 0, 0)))
        for k in range(5): i.add(rbox((.05, .05, .9), TRIM, .008, 1, (s*.93, 1.8-.9*k, .16+.72*k+.45)))
        i.add(tube([(s*.93, 1.95, .98), (s*.93, -1.95, H+.93)], .045, WD('#7a4a26'), 8))
    i = Item('roof_flat'); i.add(slab(-2, 2, 0, .12, -2, 2, col('#6f7378', 'concrete'))).add(slab(-2, 2, -.2, 0, -2, 2, PLAST))
    Item('parapet').add(slab(-2, 2, 0, .75, -.12, .12, tint('#e8e8e8', 'concrete'))).add(slab(-2.02, 2.02, .75, .85, -.2, .2, col('#d8d0c0', 'concrete'), .02))
    i = Item('roof_slope'); rise = 2.4; L = math.hypot(4.4, rise*1.1); a = math.atan2(rise, 4)
    g = join([slab(-2, 2, .0, .14, -L/2, L/2, tint('#f0ece8', 'shingle')), slab(-2, 2, -.06, 0, -L/2, L/2, col('#c9b48c', 'planks')), slab(-2, 2, -.1, .17, -L/2-.02, -L/2+.1, TRIM, .01)]); xf(g, (0, -.2, rise/2-.12), (a, 0, 0)); i.add(g)
    for r in range(5): i.add(xf(slab(-2, 2, .13, .175, -.06, .06, tint('#cfcac6', 'shingle')), (0, -2.2+4.4*(r+.5)/5, -.12*0+rise*(r+.5)/5+.02), (a, 0, 0)))
    for st, c in (('house', tint('#e8e8e8', 'planks')), ('barn', tint('#eae6e2', 'planks'))):
        Item('gable_'+st).add(xf(extrude2d([(-2, 0), (2, 0), (2, 2.4)], .2, c, 0), (0, 0, 0), (0, 0, HP))).add(xf(rbox((4.95, .3, .16), TRIM, .012, 1), (0, 0, 1.24), (0, a, 0)))
    i = Item('roof_ridge'); i.add(rbox((4.04, .5, .16), tint('#cfcac6', 'shingle'), .05, 2, (0, 0, .06)))
    Item('found').add(slab(-2.08, 2.08, -3, -.01, -2.08, 2.08, CONC))
    Item('awning_post').add(cyl(.09, H, M('#c8ccd2'), 16, bevel=.01, loc=(0, 0, H/2))).add(rbox((.4, .4, .12), CONC, .02, 1, (0, 0, .06)))
def slats(W, D, n, seed, full):
    """hand-nailed loose planks: uneven widths, gaps, lengths and tilt, held by two thick battens (panel space: X width, Z length, Y thickness)"""
    import random
    R = random.Random(seed); g = []; ws = [.75+.5*R.random() for _ in range(n)]; k = W/sum(ws); x = -W/2; tones = ['#d99b52', '#c8853f', '#e3aa63', '#bd7a38', '#d08f49']
    def uvp(b): box_uv(b, .5); uv = b.loops.layers.uv['UVMap']; o = (R.random(), R.random()); [setattr(l[uv], 'uv', (l[uv].uv.x+o[0], l[uv].uv.y+o[1])) for f in b.faces for l in f.loops]; return b
    for q, w in enumerate(ws):
        w *= k; gap = .02+.035*R.random(); e = .05 if full else .02; l = D+R.uniform(-e, e)*1.2
        b = uvp(rbox((w-gap, .075+.03*R.random(), l), col(tones[(q*2+R.randrange(2)) % 5], 'wood'), .013, 1)); a = R.uniform(-1, 1)*(.012 if full else .02)
        g.append(xf(b, (x+w/2, R.uniform(-.012, .012), D/2+R.uniform(-.02, .02)), (R.uniform(-.006, .006), a, R.uniform(-.05, .05)))); x += w
    for z in ((.42, D-.42) if full else (.2, D-.2)):
        b = rbox((W+(.06 if full else -.01), .19, .2), w3c, .018, 1); b.transform(Matrix.Rotation(HP, 4, 'Y') @ Matrix.Diagonal((1, 1, 1, 1))); uvp(b); b.transform(Matrix.Rotation(-HP, 4, 'Y'))
        g.append(xf(b, (0, 0, z+R.uniform(-.03, .03)), (0, R.uniform(-.012, .012), 0)))
    return g
w3c = col('#8f5a2a', 'wood')
def cells():
    """player building: 3x3 wall cells, 2x2 floor cells, half ramps, quarter roofs in 3 materials"""
    cw, ch = T/3, H/3; w1, w2, w3 = col('#c98d4e', 'wood'), col('#a86f38', 'wood'), col('#7d4e26', 'wood')
    def panel(i, W, D, m, xform):
        g = []
        if m == 'wood': g += slats(W, D, round(W/.33), sum(map(ord, i.name)), i.name.startswith('full'))
        elif m == 'stone':
            g.append(rbox((W, .11, D), col('#7f7a72', 'concrete'), 0, 1, (0, 0, D/2))); r = max(3, round(D/.36)); 
            for a in range(r):
                h = D/r; n = max(2, round(W/.62)); off = .5*(a % 2); xs = sorted({0, 1}|{(k+off)/n for k in range(n+1) if 0 < (k+off)/n < 1})
                for u, v in zip(xs, xs[1:]):
                    sh = ['#b9ab98', '#a89a88', '#c7baa6'][(a*3+int(u*7)) % 3]; g.append(rbox(((v-u)*W-.03, .19, h-.03), col(sh, 'concrete'), .022, 2, (-W/2+(u+v)/2*W, 0, h*(a+.5))))
        else:
            g.append(rbox((W-.01, .1, D-.01), M('#8ea2b8'), .012, 1, (0, 0, D/2)))
            for x in (-W/2+.07, W/2-.07): g.append(rbox((.13, .17, D-.01), M('#5d6f84'), .02, 2, (x, 0, D/2)))
            for z in (.07, D-.07): g.append(rbox((W-.01, .165, .13), M('#5d6f84'), .02, 2, (0, 0, z)))
            for k in range(max(1, round(W/.6))): n = max(1, round(W/.6)); g.append(rbox((.08, .15, D-.3), M('#a9bccf'), .02, 2, (-W/2+W*(k+.5)/n, 0, D/2)))
            for x in (-W/2+.07, W/2-.07):
                for z in (.07, D/2, D-.07): g.append(cyl(.022, .19, M('#d3dee8'), 8, bevel=.004, loc=(x, 0, z), rot=(HP, 0, 0)))
        if m != 'wood': [box_uv(b, .5) for b in g]
        j = join(g); j.transform(xform); i.add(j); i.keepuv = True
    a = math.atan2(H, T); L = math.hypot(H, T)
    panel(Item('full_wood_wall'), 4, H, 'wood', Matrix.Identity(4))
    panel(Item('full_wood_floor'), 4, 4, 'wood', Matrix.Translation((0, 2, 0)) @ Matrix.Rotation(HP, 4, 'X'))
    panel(Item('full_wood_ramp'), 4, L, 'wood', Matrix.Translation((0, 2, 0)) @ Matrix.Rotation(HP-a, 4, 'X') @ Matrix.Translation((0, 0, L/2)) @ Matrix.Rotation(HP, 4, 'Y') @ Matrix.Diagonal((L/4, 1, 4/L, 1)) @ Matrix.Translation((0, 0, -L/2)))
    for m in ('wood', 'stone', 'metal'):
        panel(Item(f'cell_{m}_wall'), cw, ch, m, Matrix.Identity(4))
        panel(Item(f'cell_{m}_floor'), 2, 2, m, Matrix.Translation((0, 1, 0)) @ Matrix.Rotation(HP, 4, 'X'))
        a = math.atan2(H, T); L = math.hypot(H, T)
        panel(Item(f'cell_{m}_ramp'), 2, L, m, Matrix.Translation((0, 2, 0)) @ Matrix.Rotation(HP-a, 4, 'X'))      # low edge +Y -> climbs toward -Y
        # roof quarter: triangle pair rising to the centre (0,0,1.6) over the +x,-y quadrant
        i = Item(f'cell_{m}_roof'); c1, c2 = dict(wood=(w1, w3), stone=(col('#b9ab98', 'concrete'), col('#8f867a', 'concrete')), metal=(M('#8ea2b8'), M('#5d6f84')))[m]
        for tri in (((0, 0, 1.6), (0, -2, 0), (2, -2, 0)), ((0, 0, 1.6), (2, -2, 0), (2, 0, 0))):
            bm = bmesh.new(); n = 4; A, B, C = [Vector(p) for p in tri]
            for k in range(n):
                t0, t1 = k/n+.012, (k+1)/n-.012; q = [A.lerp(B, max(t0, .001)), A.lerp(B, t1), A.lerp(C, t1), A.lerp(C, max(t0, .001))]; f = bm.faces.new([bm.verts.new(p) for p in q])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.normal_update()
            if bm.faces[:][0].normal.z < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
            bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.12); paint(bm, c1); i.add(bm)
        for p, q in (((0, 0, 1.62), (2, -2, .02)), ((0, -2, .04), (2, -2, .04)), ((2, -2, .04), (2, 0, .04)), ((0, 0, 1.6), (0, -2, .02)), ((0, 0, 1.6), (2, 0, .02))): i.add(tube([p, q], .06, c2, 6))
def lamp():
    i = Item('lamp'); dk = PL('#2b3a4a'); i.add(lathe([(.2, 0), (.2, .12), (.12, .2), (.1, .5), (.075, .55), (.065, 5.0), (.05, 5.05)], dk, 16)).add(tube([(0, 0, 4.9), (0, -.1, 5.3), (0, -.5, 5.5), (0, -1.1, 5.5)], .05, dk, 8)).add(rbox((.34, .75, .13), dk, .05, 3, (0, -1.35, 5.48))).add(rbox((.26, .6, .03), GL('#ffe9b0'), .008, 1, (0, -1.35, 5.405)))
def props():
    lamp(); dk = PL('#2b3a4a'); wh = PL('#eef1f4')
    i = Item('sign_stop'); i.add(cyl(.04, 2.6, M('#aab2c0'), 10, bevel=0, loc=(0, 0, 1.3))).add(cyl(.42, .03, PL('#d7263d'), 8, bevel=.004, loc=(0, -.05, 2.45), rot=(HP, 0, HP/4*0+0))).add(cyl(.45, .02, wh, 8, bevel=.002, loc=(0, -.036, 2.45), rot=(HP, 0, 0))).add(rbox((.5, .012, .12), wh, .004, 1, (0, -.07, 2.45)))
    i = Item('sign_arrow'); i.add(cyl(.05, 2.7, WD('#7a4a26'), 10, bevel=.01, loc=(0, 0, 1.35)))
    for z, s, c in ((2.35, 1, '#f1ece0'), (1.9, -1, '#ffd23f')): i.add(xf(extrude2d([(-.6, -.15), (.45, -.15), (.68, 0), (.45, .15), (-.6, .15)], .05, col(c, 'wood'), .012, 2), (0, -.05, z), (0, 0, s*HP)))
    i = Item('traffic'); i.add(lathe([(.18, 0), (.18, .1), (.08, .2), (.07, 5.2)], dk, 14)).add(tube([(0, 0, 5.1), (0, -2.6, 5.35)], .055, dk, 8)).add(rbox((.34, .3, .95), PL('#ffd23f'), .06, 3, (0, -2.6, 4.95)))
    for k, c in enumerate(('#ff3b30', '#ffb01f', '#36ff6a')): i.add(cyl(.11, .06, GL(c) if k == 2 else PL(c), 16, bevel=.012, loc=(.17, -2.6, 5.24-.29*k), rot=(0, HP, 0)))
    i = Item('hydrant'); r = PL('#e23b3b'); i.add(lathe([(.2, 0), (.2, .06), (.14, .09), (.13, .5), (.17, .53), (.17, .58), (.13, .66), (.06, .74), (0, .76)], r, 18)).add(cyl(.065, .46, r, 14, bevel=.01, loc=(0, 0, .4), rot=(0, HP, 0))).add(cyl(.08, .06, M('#c8ccd2'), 6, bevel=.008, loc=(.24, 0, .4), rot=(0, HP, 0))).add(cyl(.08, .06, M('#c8ccd2'), 6, bevel=.008, loc=(-.24, 0, .4), rot=(0, HP, 0)))
    i = Item('bin'); i.add(lathe([(.24, 0), (.3, .8), (.32, .82), (.32, .88), (.28, .88)], PL('#3f7a5a'), 20)).add(lathe([(.33, .88), (.3, 1.0), (.12, 1.08), (0, 1.09)], PL('#2f5f45'), 20))
    i = Item('fence_wood')
    for x in (-1.9, 0, 1.9 if False else 0): i.add(rbox((.12, .12, 1.15), col('#efe6d2', 'wood'), .02, 2, (x, 0, .57)))
    for z in (.4, .85): i.add(rbox((4, .05, .12), col('#efe6d2', 'wood'), .012, 1, (0, 0, z)))
    for k in range(12): i.add(xf(extrude2d([(-.07, .08), (.07, .08), (.07, .98), (0, 1.08), (-.07, .98)], .035, col('#f7f1e2', 'wood'), .006, 1), (-1.83+.333*k, -.045, 0), (0, 0, HP)))
    i = Item('fence_farm')
    for x in (-1.95, 0): i.add(cyl(.09, 1.4, WD('#7a4a26'), 10, bevel=.02, loc=(x, 0, .6)))
    for z in (.45, .95): i.add(tube([(-2, 0, z), (0, .01, z+.03), (2, 0, z)], .055, WD('#96602f'), 8))
    i = Item('fence_chain')
    for x in (-2, 2): i.add(cyl(.05, 2.5, M('#aab2c0'), 10, bevel=.01, loc=(x, 0, 1.25)))
    for z in (.1, 2.4): i.add(tube([(-2, 0, z), (2, 0, z)], .03, M('#aab2c0'), 6))
    for k in range(15):
        for s in (1, -1):
            x0 = -2+k*.3-(0 if s > 0 else .3); a = max(-2, x0) ; pts = []
            p, q = (x0, .1), (x0+2.3, 2.4)
            if s < 0: p, q = (x0+0, 2.4), (x0+2.3, .1)
            def cl(p, q):
                (ax, az), (bx, bz) = p, q
                if bx > 2: t = (2-ax)/(bx-ax); bx, bz = 2, az+(bz-az)*t
                if ax < -2: t = (-2-ax)/(bx-ax); ax, az = -2, az+(bz-az)*t
                return (ax, az), (bx, bz)
            p, q = cl(p, q); 
            if q[0] > p[0]: i.add(tube([(p[0], .01*s, p[1]), (q[0], .01*s, q[1])], .009, M('#c8d0da'), 3, caps=False))
    i = Item('barrier'); i.add(xf(extrude2d([(-.32, 0), (.32, 0), (.28, .22), (.12, .5), (.1, .95), (-.1, .95), (-.12, .5), (-.28, .22)], 2.0, CONC, .025, 2), (0, 0, 0)))
    for x in (-.6, 0, .6): i.add(xf(rbox((.2, .01, .3), PL('#ffb01f'), .002, 1), (x, -.115, .72), (0, .5, 0)))
    i = Item('cone'); i.add(rbox((.42, .42, .04), PL('#ff6a1f'), .012, 1, (0, 0, .02))).add(lathe([(.15, .03), (.115, .22)], PL('#ff6a1f'), 18)).add(lathe([(.115, .22), (.085, .38)], wh, 18)).add(lathe([(.085, .38), (.03, .66), (0, .67)], PL('#ff6a1f'), 18))
    def crate(n, s, c, d): 
        i = Item(n); i.add(rbox((s-.06, s-.06, s-.06), c, 0, 1, (0, 0, s/2)))
        for a in (-1, 1):
            for b in (-1, 1): i.add(rbox((.12, .12, s), d, .015, 1, (a*(s/2-.06), b*(s/2-.06), s/2))).add(rbox((s, .12, .12), d, .015, 1, (0, a*(s/2-.06), s/2+b*(s/2-.06)))).add(rbox((.12, s, .12), d, .015, 1, (a*(s/2-.06), 0, s/2+b*(s/2-.06))))
        for y in (-1, 1): i.add(rbox((.1, .07, s*1.18), d, .01, 1, (0, y*(s/2-.03), s/2), (0, .78, 0))).add(rbox((.07, .1, s*1.18), d, .01, 1, (y*(s/2-.03), 0, s/2), (.78, 0, 0)))
    crate('crate', 1.2, col('#b9793f', 'planks'), WD('#8a5528'))
    i = Item('barrel'); i.add(lathe([(0, 0), (.3, 0), (.32, .03), (.32, .3), (.335, .32), (.335, .35), (.32, .37), (.32, .63), (.335, .65), (.335, .68), (.32, .7), (.32, .97), (.3, 1.0), (.28, .98), (0, .98)], lambda c: PL('#ffd23f') if .38 < c.z < .62 else tint('#d8dde2', 'metal'), 22)).add(cyl(.04, .03, STEEL, 10, bevel=.004, loc=(.15, 0, .995)))
    i = Item('container'); W, L, HH = 2.44, 6.0, 2.6; c = tint('#d8dde2', 'corrugated')
    i.add(rbox((W-.1, L-.1, HH-.15), c, 0, 1, (0, 0, HH/2+.03)))
    for a in (-1, 1):
        for b in (-1, 1): i.add(rbox((.16, .16, HH), M('#4a5160'), .02, 1, (a*(W/2-.08), b*(L/2-.08), HH/2))); i.add(rbox((.14, L, .16), M('#4a5160'), .02, 1, (a*(W/2-.07), 0, .08 if b < 0 else HH-.08))); i.add(rbox((W, .14, .16), M('#4a5160'), .02, 1, (0, a*(L/2-.07), .08 if b < 0 else HH-.08)))
    for x in (-.75, -.3, .3, .75): i.add(cyl(.025, 2.3, M('#c8ccd2'), 8, bevel=0, loc=(x, -L/2+.01, HH/2)))
    i.add(rbox((.02, .02, 2.3), DARK, 0, 1, (0, -L/2+.03, HH/2)))
    i = Item('gaspump'); i.add(rbox((.95, .65, .18), CONC, .03, 2, (0, 0, .09))).add(rbox((.75, .48, 1.75), PL('#e23b3b'), .06, 3, (0, 0, 1.05))).add(rbox((.62, .5, .5), PL('#15171c'), .03, 2, (0, 0, 1.5))).add(rbox((.52, .51, .2), GL('#7fe9ff'), .01, 1, (0, 0, 1.58))).add(rbox((.8, .52, .22), wh, .05, 2, (0, 0, 2.02)))
    for s in (1, -1): i.add(tube([(s*.4, 0, 1.4), (s*.55, -.05, 1.0), (s*.52, -.05, .5), (s*.42, -.1, .9)], .025, RB('#1b1d23'), 8)).add(rbox((.07, .22, .1), DARK, .02, 2, (s*.42, -.05, 1.42)))
    i = Item('gascanopy'); i.add(rbox((10, 7, .7), wh, .08, 2, (0, 0, 4.9))).add(rbox((10.1, 7.1, .24), PL('#e23b3b'), .05, 2, (0, 0, 4.78))).add(rbox((10.12, 7.12, .07), GL('#ffd23f'), .02, 1, (0, 0, 5.05)))
    for x in (-3.4, 3.4): i.add(rbox((.5, .5, 4.6), PL('#c8ccd2'), .05, 2, (x, 0, 2.3))).add(rbox((.56, .56, .5), PL('#e23b3b'), .05, 2, (x, 0, .3)))
    for x in (-2.5, 0, 2.5):
        for y in (-1.8, 1.8): i.add(rbox((1.0, .35, .03), GL('#fff6d8'), .008, 1, (x, y, 4.54)))
    i = Item('silo'); i.add(cyl(2.2, 9, tint('#d8dde2', 'corrugated'), 32, bevel=0, loc=(0, 0, 4.5))).add(lathe([(2.35, 9), (2.3, 9.2), (1.6, 10.2), (.5, 10.8), (.4, 11), (0, 11)], M('#8f98a8'), 32))
    for z in (.4, 3, 6, 8.8): i.add(tube([(2.22*math.cos(a), 2.22*math.sin(a), z) for a in [2*math.pi*k/32 for k in range(32)]], .05, M('#5b6470'), 6, closed=True))
    for s in (1, -1): i.add(tube([(s*.25, -2.3, 0), (s*.25, -2.3, 9.4)], .03, M('#5b6470'), 6))
    for k in range(22): i.add(tube([(-.25, -2.3, .4*k+.3), (.25, -2.3, .4*k+.3)], .02, M('#5b6470'), 5))
    i = Item('hay'); y = col('#e0b84a', 'knit'); i.add(cyl(.75, 1.2, y, 28, bevel=.08, loc=(0, 0, .75), rot=(0, HP, 0)))
    for x in (-.35, .35): i.add(tube([(x, .755*math.cos(a), .75+.755*math.sin(a)) for a in [2*math.pi*k/28 for k in range(28)]], .02, PL('#c2371f'), 5, closed=True))
    for r in (.2, .4, .6): 
        for s in (1, -1): i.add(tube([(s*.6, r*math.cos(a), .75+r*math.sin(a)) for a in [2*math.pi*k/20 for k in range(20)]], .018, col('#b98f2e', 'knit'), 5, closed=True))
    i = Item('windmill'); i.add(lathe([(2.0, 0), (1.7, 3), (1.35, 7.5), (1.4, 7.6), (1.4, 7.8)], col('#f1ece0', 'planks'), 10)).add(lathe([(1.65, 7.7), (1.2, 8.6), (.4, 9.3), (0, 9.5)], tint('#f0ece8', 'shingle'), 10)).add(rbox((1.1, .2, 2.1), WD('#7a4a26'), .03, 2, (0, -1.85, 1.05), (.1, 0, 0))).add(cyl(.18, 1.0, DARK, 12, bevel=.02, loc=(0, -1.6, 7.6), rot=(HP, 0, 0)))
    for k in range(4):
        a = k*HP+.4; g = [rbox((.14, .1, 4.4), WD('#7a4a26'), .02, 1, (0, 0, 2.2)), rbox((.85, .03, 3.3), CL('#f7efe0'), .006, 1, (.45, 0, 2.6))]+[rbox((.9, .05, .06), WD('#7a4a26'), .008, 1, (.42, -.02, 1.1+.62*q)) for q in range(6)]; j = join(g); xf(j, (0, 0, 0), (0, a, 0)); i.add(xf(j, (0, -2.05, 7.6)))
    i = Item('watertower')
    for a in range(4): t = a*HP+HP/2; i.add(tube([(math.cos(t)*2.2, math.sin(t)*2.2, 0), (math.cos(t)*1.5, math.sin(t)*1.5, 7)], .13, M('#5b6470'), 8)); 
    for z in (2.2, 4.6): 
        r = 2.2-.1*z; q = [(math.cos(k*HP+HP/2)*r, math.sin(k*HP+HP/2)*r, z) for k in range(4)]; i.add(tube(q, .07, M('#5b6470'), 6, closed=True))
        for k in range(4): b = q[(k+1) % 4]; i.add(tube([q[k], (b[0]*.95, b[1]*.95, z+2.3)], .045, M('#6d7686'), 5))
    i.add(cyl(2.2, 3, tint('#d8dde2', 'metal'), 30, bevel=.1, loc=(0, 0, 8.6))).add(lathe([(2.35, 10.05), (1.4, 11), (0, 11.5)], PL('#d7263d'), 30)).add(cyl(2.24, .5, PL('#d7263d'), 30, bevel=.01, loc=(0, 0, 8.4))).add(cyl(2.7, .12, M('#6d7686'), 30, bevel=.02, loc=(0, 0, 7.05)))
    i = Item('radiotower')
    for a in range(3): t = a*2.094; i.add(tube([(math.cos(t)*1.8, math.sin(t)*1.8, 0), (math.cos(t)*.3, math.sin(t)*.3, 22)], .09, PL('#e23b3b'), 6))
    for k in range(11):
        z = k*2; r = 1.8-1.5*z/22; r2 = 1.8-1.5*(z+2)/22; c = wh if k % 2 else PL('#e23b3b')
        for a in range(3): t, u = a*2.094, (a+1)*2.094; i.add(tube([(math.cos(t)*r, math.sin(t)*r, z), (math.cos(u)*r2, math.sin(u)*r2, z+2)], .045, c, 5)).add(tube([(math.cos(t)*r2, math.sin(t)*r2, z+2), (math.cos(u)*r2, math.sin(u)*r2, z+2)], .04, c, 5))
    i.add(tube([(0, 0, 21), (0, 0, 26)], .06, M('#c8ccd2'), 6)).add(xf(lathe([(0, .2), (.18, 0), (0, -.2)], GL('#ff3b30'), 12), (0, 0, 26.1))).add(xf(lathe([(0, 0), (.5, .1), (.9, .35), (.88, .37), (.45, .14), (0, .05)], wh, 20), (0, -.7, 15), (HP, 0, 0)))
    # vehicles
    def car(n, kind):
        i = Item(n); L = 4.4; W = 1.95; c = tint('#e8e8e8', 'plain'); gl = GS('#3b5468')
        body = [(-2.2, .45), (-2.25, .75), (-2.05, .98), (-1.0, 1.08), (2.05, 1.08), (2.2, .95), (2.22, .45)] if kind != 'van' else [(-2.2, .45), (-2.25, .85), (-2.05, 1.12), (-1.55, 1.2), (2.2, 1.2), (2.25, .45)]
        i.add(extrude2d(body, W, c, .1, 3))
        cab = dict(sedan=[(-.95, 1.05), (-.35, 1.62), (1.05, 1.62), (1.75, 1.05)], pickup=[(-.95, 1.05), (-.4, 1.72), (.55, 1.72), (.65, 1.05)], van=[(-1.7, 1.15), (-1.15, 2.1), (2.12, 2.1), (2.2, 1.15)])[kind]
        i.add(extrude2d(cab, W-.22, c, .09, 3))
        ci = Vector((0, sum(p[0] for p in cab)/4, sum(p[1] for p in cab)/4)); g2 = [(ci.y+(p[0]-ci.y)*(.86 if kind != 'van' else .5)-(1.02 if kind == 'van' else 0), ci.z+(p[1]-ci.z)*.72+.03) for p in cab]; i.add(extrude2d(g2, W-.19, gl, .02, 1))
        front, back = cab[0], cab[3]; ft = cab[1]; 
        a = math.atan2(ft[1]-front[1], ft[0]-front[0]); i.add(rbox((W-.42, math.hypot(ft[0]-front[0], ft[1]-front[1])*.78, .04), gl, .01, 1, (0, (front[0]+ft[0])/2-.02, (front[1]+ft[1])/2+.02), (a, 0, 0)))
        rt = cab[2]; a = math.atan2(rt[1]-back[1], rt[0]-back[0]); i.add(rbox((W-.42, math.hypot(rt[0]-back[0], rt[1]-back[1])*.75, .04), gl, .01, 1, (0, (back[0]+rt[0])/2+.02, (back[1]+rt[1])/2+.02), (a, 0, 0)))
        if kind == 'pickup': i.add(rbox((W-.3, 1.35, .5), PL('#15171c'), .02, 1, (0, 1.42, .95)))
        for y in (-1.38, 1.38):
            for s in (1, -1): i.add(cyl(.44, .1, PL('#15171c'), 22, bevel=.0, loc=(s*(W/2-.045), y, .47), rot=(0, HP, 0))).add(cyl(.37, .28, RB('#1b1d23'), 24, bevel=.05, loc=(s*(W/2-.1), y, .37), rot=(0, HP, 0))).add(cyl(.22, .3, M('#c8ccd2'), 10, bevel=.02, loc=(s*(W/2-.095), y, .37), rot=(0, HP, 0)))
        for y in (-2.24, 2.24): i.add(rbox((W-.05, .16, .2), M('#8f98a8'), .05, 2, (0, y, .5)))
        for s in (1, -1): i.add(rbox((.42, .08, .16), GL('#fff2c8'), .03, 2, (s*.68, -2.2, .8))).add(rbox((.36, .06, .14), GL('#ff3b30'), .03, 2, (s*.72, 2.22, .82))).add(rbox((.1, .2, .14), c, .03, 2, (s*(W/2+.03), -.75, 1.12)))
        i.add(rbox((.8, .05, .14), DARK, .02, 1, (0, -2.25, .72)))
    car('car_sedan', 'sedan'); car('car_pickup', 'pickup'); car('car_van', 'van')
    i = Item('bridge'); i.add(rbox((8, 4, .35), col('#5a5f66', 'concrete'), .02, 1, (0, 0, -.175)))
    for s in (1, -1):
        i.add(rbox((.35, 4, .3), CONC, .02, 1, (s*3.85, 0, .15))).add(tube([(s*3.85, -2, 1.1), (s*3.85, 2, 1.1)], .06, PL('#d7502f'), 8)).add(rbox((.4, 4, .8), PL('#d7502f'), .04, 1, (s*3.7, 0, -.7)))
        for y in (-1, 1): i.add(rbox((.12, .12, 1.0), PL('#d7502f'), .02, 1, (s*3.85, y, .6)))
    i = Item('pylon'); i.add(rbox((1.0, 1.4, 14), CONC, .08, 2, (0, 0, -7)))
    i = Item('dock'); 
    for k in range(10): i.add(rbox((3.0, .37, .1), WOODF if k % 2 else col('#96602f', 'planks'), .012, 1, (0, -1.8+.4*k, -.05)))
    for s in (1, -1): i.add(cyl(.16, 5, WD('#5e3a1c'), 12, bevel=.03, loc=(s*1.4, 0, -1.7))).add(rbox((.16, 4, .2), WD('#7a4a26'), .02, 1, (s*1.2, 0, -.2)))
    i = Item('boat'); bm = bmesh.new(); rows = []
    for k in range(13):
        t = k/12; w = .95*(1-max(0, (.45-t)/.45)**2.2)**.5+.03; y = -2.6+5*t; rows.append([bm.verts.new((s*w*f, y, z+max(0, .4-t)*.7*(z > .3))) for s, f, z in ((-1, 1, .75), (-1, .8, .25), (0, 0, 0), (1, .8, .25), (1, 1, .75))])
    for a, b in zip(rows, rows[1:]):
        for k in range(4): bm.faces.new((a[k], a[k+1], b[k+1], b[k]))
    bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.07); kf = lambda c: PL('#d7263d') if c.z < .3 else wh; paint(bm, kf); i.add(bm)
    for y in (-.8, .6): i.add(rbox((1.7, .35, .07), WD('#a9713f'), .01, 1, (0, y, .5)))
    i.add(rbox((.4, .35, .6), DARK, .06, 2, (0, 2.55, .75)))
    i = Item('umbrella'); i.add(cyl(.03, 2.5, wh, 8, bevel=0, loc=(0, 0, 1.25))).add(lathe([(1.4, 1.95), (1.0, 2.25), (.5, 2.45), (0, 2.55), (0, 2.5), (.5, 2.4), (1.0, 2.2), (1.4, 1.9)], lambda c: tint('#e8e8e8', 'cloth') if int((math.atan2(c.y, c.x)+math.pi)/(math.pi/4)) % 2 else CL('#fff4e0'), 24))
    i = Item('sunbed'); i.add(xf(rbox((.75, 1.3, .1), tint('#e8e8e8', 'cloth'), .03, 2), (0, -.3, .38))).add(xf(rbox((.75, .8, .1), tint('#e8e8e8', 'cloth'), .03, 2), (0, .62, .62), (.7, 0, 0)))
    for s in (1, -1):
        for y in (-.8, .3): i.add(rbox((.06, .06, .36), WD('#a9713f'), .01, 1, (s*.33, y, .18)))
        i.add(rbox((.06, 1.4, .06), WD('#a9713f'), .01, 1, (s*.36, -.3, .34)))
    i = Item('tent'); bm = extrude2d([(-1.5, 0), (0, 1.9), (1.5, 0)], 3, tint('#e8e8e8', 'cloth'), .03, 1); i.add(xf(bm, (0, 0, 0), (0, 0, HP))).add(xf(extrude2d([(-.55, 0), (0, 1.5), (.55, 0)], .04, PL('#1b1d23'), 0), (0, -1.51, .02), (0, 0, HP)))
    i = Item('campfire')
    for k in range(9): a = k*.698; i.add(rbox((.26, .2, .18), col('#8f867a', 'concrete'), .06, 2, (math.cos(a)*.55, math.sin(a)*.55, .08), (0, 0, a)))
    for k in range(5): a = k*1.257; i.add(tube([(math.cos(a)*.4, math.sin(a)*.4, .06), (math.cos(a)*-.05, math.sin(a)*-.05, .4)], .06, WD('#5e3a1c'), 7))
    i.add(lathe([(.16, .08), (.2, .2), (.1, .5), (0, .75)], GL('#ff8a1f'), 8))
    # palm
    i = Item('palm'); n = 12; pts = [(.9*(k/n)**2, 0, 6.6*k/n) for k in range(n+1)]; i.add(tube(pts, [.26-.13*k/n+(.03 if k % 2 else 0) for k in range(n+1)], WD('#a9835a'), 10)); top = Vector(pts[-1])
    for k in range(11):
        a = k*2.399; el = .55-.09*(k % 4); bm = bmesh.new(); rows = []; Lf = 3.0+.3*(k % 3)
        for j in range(9):
            t = j/8; r = Lf*t; z = math.sin(el)*r-1.9*t*t*1.1; w = .42*math.sin(math.pi*min(1, t*.93+.07))**.6; x = r*math.cos(el*.5)
            rows.append([bm.verts.new((x, -w, z-.16*w/.42)), bm.verts.new((x, -w*.5, z-.02)), bm.verts.new((x, 0, z+.04)), bm.verts.new((x, w*.5, z-.02)), bm.verts.new((x, w, z-.16*w/.42))])
        for p, q in zip(rows, rows[1:]):
            for m in range(4): bm.faces.new((p[m], q[m], q[m+1], p[m+1]))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.012); paint(bm, PL('#5fae3a') if k % 2 else PL('#4a9632')); xf(bm, top+Vector((0, 0, .02)), (0, 0, a)); i.add(bm)
    for k in range(4): a = k*1.57; i.add(xf(lathe([(0, .16), (.12, .1), (.15, 0), (.1, -.12), (0, -.15)], WD('#6a4426'), 12), top+Vector((math.cos(a)*.2, math.sin(a)*.2, -.15))))
    # industrial
    i = Item('tank'); i.add(cyl(1.6, 5, wh, 30, bevel=.35, loc=(0, 0, 2.3), rot=(HP, 0, 0))).add(cyl(1.62, .5, PL('#ff7a2f'), 30, bevel=.0, loc=(0, 0, 2.3), rot=(HP, 0, 0)))
    for y in (-1.6, 1.6): i.add(rbox((2.4, .4, 1.4), CONC, .04, 1, (0, y, .7)))
    i = Item('pallet')
    for k in range(6): i.add(rbox((.16, 1.2, .03), WD('#b9854e'), .004, 1, (-.5+.2*k, 0, .14)))
    for y in (-.5, 0, .5): i.add(rbox((1.2, .1, .1), WD('#96602f'), .008, 1, (0, y, .06)))
    i = Item('shelf'); 
    for x in (-1.4, 1.4):
        for y in (-.4, .4): i.add(rbox((.08, .08, 2.6), PL('#ff7a2f'), .008, 1, (x, y, 1.3)))
    for z in (.3, 1.1, 1.9): i.add(rbox((2.9, .9, .06), M('#8f98a8'), .008, 1, (0, 0, z)))
    for x, z, s, c in ((-.9, .33, .6, '#b9793f'), (.1, .33, .7, '#c98d4e'), (.95, .33, .5, '#a86f38'), (-.6, 1.13, .55, '#a86f38'), (.6, 1.13, .65, '#b9793f'), (-1, 1.93, .45, '#c98d4e'), (.2, 1.93, .5, '#a86f38')): i.add(rbox((s, .7, s), col(c, 'plain'), .02, 1, (x, 0, z+s/2))).add(rbox((s*1.01, .1, s*1.01), PL('#e6d3a8'), .0, 1, (x, 0, z+s/2)))
    i = Item('smokestack'); i.add(lathe([(1.5, 0), (1.3, .6), (1.0, 14), (1.15, 14.1), (1.15, 14.7), (.9, 14.7), (.9, 14)], lambda c: PL('#e23b3b') if 11 < c.z < 12.6 or c.z > 14 else CONC, 24))
    i = Item('counter'); i.add(rbox((3, .8, 1.0), PL('#3f7a8a'), .03, 2, (0, 0, .5))).add(rbox((3.1, .95, .08), wh, .02, 2, (0, 0, 1.04))).add(rbox((.45, .35, .3), DARK, .03, 2, (.8, 0, 1.23)))
    i = Item('gondola'); i.add(rbox((2.4, .7, .2), wh, .02, 1, (0, 0, .1))).add(rbox((2.4, .08, 1.6), wh, .01, 1, (0, 0, .9)))
    for z in (.55, 1.0, 1.45):
        i.add(rbox((2.4, .7, .05), PL('#c8ccd2'), .008, 1, (0, 0, z)))
        for k in range(7):
            for y in (-.2, .2): i.add(rbox((.24, .2, .28), PL(['#e23b3b', '#ffd23f', '#36c46a', '#4aa3ff', '#ff7ac6', '#ff7a2f'][(k+int(z*10)+int(y*5)) % 6]), .015, 1, (-1.02+.34*k, y, z+.17)))
    i = Item('ladder_hatch'); i.add(rbox((2.4, 2.4, .12), CONC, .02, 1, (0, 0, .0)))
    i = Item('bunker_lamp'); i.add(rbox((1.2, .25, .1), DARK, .02, 1, (0, 0, -.05))).add(rbox((1.1, .15, .04), GL('#bfefff'), .01, 1, (0, 0, -.11)))
    i = Item('rock_arch_dummy') if False else None
def arena():
    """neon arena + practice range pieces"""
    dk = M('#30343f'); wh = tint('#ffffff', 'glow'); r = .42
    i = Item('truss')                                                                        # 4 m long along X, lit chords (tint = neon colour)
    for y in (-r, r):
        for z in (-r, r): i.add(cyl(.10, 4.0, wh, 8, bevel=0, loc=(0, y, z), rot=(0, HP, 0)))
    for k in range(4):
        x0, x1 = -2+k, -1+k; s = 1 if k % 2 else -1
        for y in (-r, r): i.add(tube([(x0, y, -r*s), (x1, y, r*s)], .045, wh, 6))
        for z in (-r, r): i.add(tube([(x0, -r*s, z), (x1, r*s, z)], .035, dk, 6))
        for p, q in (((x0, -r, -r), (x0, r, -r)), ((x0, r, -r), (x0, r, r)), ((x0, r, r), (x0, -r, r)), ((x0, -r, r), (x0, -r, -r))): i.add(tube([p, q], .035, dk, 6))
    i = Item('arena_pad'); i.add(rbox((4, 4, .2), HX('#4d5078'), .02, 1, (0, 0, -.1)))
    for a in range(2): i.add(rbox((4, .035, .012), tint('#ffffff', 'glow'), 0, 1, (0, -2+.0175, .004), (0, 0, 0)) if a == 0 else rbox((.035, 4, .012), tint('#ffffff', 'glow'), 0, 1, (-2+.0175, 0, .004)))
    i = Item('arena_tile'); i.add(rbox((4, 4, .2), PL('#cfd6ee'), .01, 1, (0, 0, -.1)))                  # coloured glossy panel in a pale frame
    for x in (-1, 1):
        for y in (-1, 1): i.add(rbox((1.93, 1.93, .05), tint('#f2f4ff', 'hex'), .02, 2, (x*.985, y*.985, .0)))
    i = Item('gate'); 
    for x in (-3.2, 3.2):
        i.add(rbox((1.2, 1.2, 5.4), M('#3a3f4c'), .12, 2, (x, 0, 2.7))).add(rbox((1.35, 1.35, .5), DARK, .08, 2, (x, 0, .25))).add(rbox((1.35, 1.35, .4), DARK, .08, 2, (x, 0, 5.4)))
        for z in (1.4, 2.7, 4.0): i.add(rbox((.16, 1.24, .7), wh, .02, 1, (x*.83, 0, z)))
    i.add(rbox((7.4, .9, .7), M('#3a3f4c'), .1, 2, (0, 0, 5.2))).add(rbox((5.0, .95, .18), wh, .02, 1, (0, 0, 5.2)))
    i = Item('target'); i.add(cyl(.5, .06, PL('#e23b3b'), 28, bevel=.01, loc=(0, 0, 1.5), rot=(HP, 0, 0))).add(cyl(.36, .07, PL('#f4f4f4'), 28, bevel=.008, loc=(0, 0, 1.5), rot=(HP, 0, 0))).add(cyl(.22, .08, PL('#e23b3b'), 24, bevel=.006, loc=(0, 0, 1.5), rot=(HP, 0, 0))).add(cyl(.09, .09, PL('#ffd23f'), 18, bevel=.004, loc=(0, 0, 1.5), rot=(HP, 0, 0)))
    i.add(cyl(.04, 1.05, M('#5b6470'), 10, bevel=0, loc=(0, .02, .55))).add(rbox((.7, .5, .08), M('#3a3f4c'), .02, 1, (0, 0, .04)))
    i = Item('hazard'); i.add(rbox((4, .3, .9), PL('#ffcf1f'), .06, 2, (0, 0, .45)))
    for k in range(5): i.add(xf(extrude2d([(-1.75+k*.8, .06), (-1.4+k*.8, .06), (-1.05+k*.8, .84), (-1.4+k*.8, .84)], .312, PL('#1d1f26'), 0), (0, 0, 0), (0, 0, HP)))
    i = Item('scoreboard'); i.add(rbox((6, .4, 2.4), DARK, .1, 2, (0, 0, 1.2))).add(rbox((5.6, .06, 2.0), HX('#101626'), .02, 1, (0, -.2, 1.2))).add(rbox((5.7, .04, .07), wh, 0, 1, (0, -.22, 2.24))).add(rbox((5.7, .04, .07), wh, 0, 1, (0, -.22, .16)))
FNS = [modules, cells, props, arena]
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for f in FNS: f()
    mat = bpy.data.materials.new('World'); sel = []; tot = {}
    for it in [x for x in Item.all if x]:
        bm = join(it.parts['Body'])
        big = it.name in ('silo', 'windmill', 'watertower', 'radiotower', 'smokestack', 'gascanopy')
        ao([bm], 1.5 if big else .35, 12, .75)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        if not getattr(it, 'keepuv', 0): box_uv(bm, .5)
        if '_barn_' in it.name or it.name == 'windmill':
            uv = bm.loops.layers.uv['UVMap']
            for f in bm.faces:
                if abs(f.normal.z) < .5:
                    for l in f.loops: u = l[uv].uv.copy(); l[uv].uv = (u.y, u.x)
        o = to_object(bm, it.name, sharp=.5); o.data.materials.append(mat); sel.append(o); tot[it.name] = tris(o)
    print(tot, sum(tot.values())); export(sys.argv[1], sel)
