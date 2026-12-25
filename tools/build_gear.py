"""Original weapons, pickaxes, gliders, back bling, pickups and the Skyliner bus. usage: build_gear.py <out.glb> [--only a,b]
Model space: barrel toward -Y, up +Z, origin at the right-hand grip. Exports +Z forward / +Y up."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *
M = lambda h: col(h, 'metal'); PL = lambda h: col(h, 'plain'); RB = lambda h: col(h, 'rubber'); LE = lambda h: col(h, 'leather'); WD = lambda h: col(h, 'wood'); GL = lambda h: col(h, 'glow'); HX = lambda h: col(h, 'hex'); CL = lambda h: col(h, 'cloth'); GS = lambda h: col(h, 'glass')
GUN, DARK, STEEL, GRIP = M('#4a5160'), PL('#23262e'), M('#8f98a8'), RB('#1b1d23')
HP = math.pi/2
class Item:
    all = []
    def __init__(s, name): s.name = name; s.parts = {}; s.pts = {}; Item.all.append(s)
    def add(s, bm, part='Body'): s.parts.setdefault(part, []).append(bm); return s
    def acc(s, bm): return s.add(bm, 'Accent')
    def pt(s, n, p): s.pts[n] = p; return s
ACC = PL('#ffffff')
def prof(pts, w, c, bev=.004, seg=2): return extrude2d(pts, w, c, bev, seg)          # pts (y,z)
def barrel(r, y0, y1, z, c, seg=16, bev=.002): return cyl(r, abs(y1-y0), c, seg, bevel=bev, loc=(0, (y0+y1)/2, z), rot=(HP, 0, 0))
def rail(y0, y1, z, w=.026, c=DARK):
    n = max(2, int(abs(y1-y0)/.022)); g = [rbox((w, abs(y1-y0), .008), c, .002, 1, (0, (y0+y1)/2, z))]
    for i in range(n): g.append(rbox((w*1.12, .011, .008), c, .002, 1, (0, y0+(y1-y0)*(i+.5)/n, z+.007)))
    return join(g)
def screws(pts, x, r=.004):
    g = []
    for y, z in pts:
        for s in (1, -1): g.append(cyl(r, .003, STEEL, 8, bevel=0, loc=(s*x, y, z), rot=(0, HP, 0)))
    return join(g)
def grip(c=GRIP, w=.036, h=.125, rake=.32):
    p = [(-.026, .012), (.03, .012), (.03+h*rake, -h), (-.012+h*rake, -h-.012)]
    g = [prof(p, w, c, .008, 3)]
    for i in range(4): t = .2+.17*i; g.append(rbox((w*1.06, .044, .006), DARK, .002, 1, (0, .004+t*h*rake, -t*h), (-.15, 0, 0)))
    return join(g)
def guard(y0=-.03, y1=-.085, z=-.005, d=.05):
    pts = [(0, y0+.004, z), (0, y0, z-d*.7), (0, y0-.014, z-d), (0, y1+.014, z-d), (0, y1, z-d*.7), (0, y1, z+.005)]
    return join([tube(pts, .0055, DARK, 8), tube([(0, -.05, z), (0, -.055, z-.018), (0, -.048, z-.034)], .005, STEEL, 6)])
def optic(y, z, lens='#ff5a3c'):
    g = [rbox((.03, .06, .012), DARK, .003, 1, (0, y, z+.008)), rbox((.044, .05, .044), DARK, .009, 2, (0, y, z+.036))]
    g.append(rbox((.03, .054, .03), GS('#7fd8ff'), .005, 1, (0, y, z+.037))); g.append(cyl(.0035, .056, GL(lens), 8, bevel=0, loc=(0, y, z+.037), rot=(HP, 0, 0)))
    g.append(cyl(.008, .012, STEEL, 10, bevel=.002, loc=(.026, y, z+.036), rot=(0, HP, 0))); return join(g)
def scope(y0, y1, z, r=.021):
    L = y1-y0; g = [barrel(r*.72, y0+L*.2, y1-L*.2, z, DARK, 20), lathe([(r*.7, 0), (r*1.3, .02), (r*1.35, L*.22), (r*1.2, L*.22+.004), (r*1.15, .0+L*.2), (0, L*.2)], lambda c: GS('#58c7ff') if c.x**2+c.y**2 < (r*1.1)**2 and c.z > L*.15 else DARK, 24, loc=(0, y0+L*.22, z), rot=(HP, 0, 0)),
         lathe([(r*.7, 0), (r*1.15, .015), (r*1.2, L*.18), (r*1.05, L*.185), (r*1.0, L*.165), (0, L*.165)], lambda c: GS('#58c7ff') if c.x**2+c.y**2 < r*r and c.z > L*.12 else DARK, 24, loc=(0, y1-L*.2, z), rot=(-HP, 0, 0)),
         cyl(.011, .022, STEEL, 14, bevel=.003, loc=(0, (y0+y1)/2, z+r*.9)), cyl(.011, .02, STEEL, 14, bevel=.003, loc=(r*.95, (y0+y1)/2, z), rot=(0, HP, 0))]
    for t in (.32, .66): g.append(rbox((.03, .016, .05), STEEL, .003, 1, (0, y0+L*t, z-.018)))
    return join(g)
def mag(y, z, w, d, h, curve=.0, c=DARK, n=5, tilt=0):
    a = []; b = []
    for i in range(n+1): t = i/n; o = -curve*t*t+tilt*t; a.append((y-d/2+o, z-h*t)); b.append((y+d/2+o*.92, z-h*t))
    g = [prof(a+b[::-1], w, c, .004, 2)]
    for i in range(1, 3): t = .25+.27*i; o = -curve*t*t+tilt*t; g.append(rbox((w*1.12, d*.8, .006), STEEL, .002, 1, (0, y+o, z-h*t)))
    o = -curve+tilt; g.append(rbox((w*1.2, d*1.12, .012), STEEL, .004, 2, (0, y+o, z-h))); return join(g)
def muzzle(r, y, z, l=.05, c=DARK):
    g = [barrel(r, y, y-l, z, c, 14, .003)]
    for i in range(3): g.append(rbox((r*2.3, .006, r*.8), STEEL, .001, 1, (0, y-l*(.28+.24*i), z)))
    g.append(barrel(r*.55, y-l+.004, y-l-.001, z, PL('#050506'), 12, 0)); return join(g)

# ------------------------------------------------------------------ weapons
def ar():
    i = Item('w_ar')
    i.add(prof([(.09, .022), (.10, .075), (-.02, .088), (-.20, .088), (-.21, .03), (-.13, .012)], .05, GUN, .007)).add(grip()).add(guard())
    i.add(prof([(-.20, .024), (-.20, .09), (-.43, .084), (-.45, .06), (-.44, .032)], .054, PL('#d7dbe2'), .009, 3))
    for k in range(5): i.add(rbox((.058, .018, .012), DARK, .003, 1, (0, -.235-.038*k, .058)))
    i.add(barrel(.011, -.43, -.56, .06, STEEL)).add(muzzle(.017, -.55, .06)).add(barrel(.0065, -.43, -.5, .038, DARK))
    i.add(prof([(.09, .035), (.09, .07), (.27, .07), (.29, .062), (.29, -.052), (.262, -.056), (.21, .012)], .04, PL('#d7dbe2'), .009, 3)).add(prof([(.283, .066), (.303, .062), (.303, -.054), (.283, -.058)], .044, RB('#1b1d23'), .006))
    i.add(rail(.07, -.40, .09)).add(optic(-.05, .097)).add(screws([(.06, .05), (-.1, .04), (-.17, .06)], .026))
    i.acc(prof([(.06, .06), (.055, .07), (-.17, .076), (-.18, .066)], .0535, ACC, .002, 1)).acc(rbox((.045, .05, .012), ACC, .003, 1, (0, .2, .068)))
    i.add(rbox((.006, .05, .018), STEEL, .002, 1, (.026, -.06, .072)), 'Bolt').add(mag(-.105, .02, .032, .062, .165, .05), 'Mag')
    i.add(prof([(-.29, .03), (-.255, .03), (-.262, -.055), (-.288, -.058)], .03, GRIP, .007, 2))
    i.pt('muzzle', (0, -.605, .06)).pt('gripL', (0, -.275, .0)).pt('sight', (0, .02, .135)).pt('eject', (.03, -.06, .07)).pt('mag', (0, -.105, -.06))
def burst():
    i = Item('w_burst')
    i.add(prof([(.05, .015), (.06, .085), (-.05, .1), (-.26, .094), (-.27, .02), (-.1, .008)], .054, PL('#3d4a3a'), .009, 3)).add(grip()).add(guard())
    i.add(prof([(.05, .02), (.05, .088), (.25, .096), (.30, .075), (.30, -.075), (.27, -.08), (.16, -.02)], .05, PL('#3d4a3a'), .012, 3)).add(prof([(.295, .08), (.313, .076), (.313, -.076), (.295, -.08)], .052, GRIP, .006))
    i.add(prof([(-.26, .03), (-.26, .088), (-.42, .08), (-.43, .04)], .046, DARK, .007, 2)).add(barrel(.013, -.42, -.6, .06, GUN)).add(muzzle(.02, -.58, .06, .07))
    for k in range(3): i.add(cyl(.009, .06, STEEL, 10, bevel=.002, loc=(0, -.3-.045*k, .062), rot=(0, HP, 0)))
    i.add(rail(.02, -.38, .098)).add(scope(-.17, .04, .142, .019)).acc(prof([(.02, .045), (.02, .058), (-.25, .062), (-.25, .049)], .057, ACC, .002, 1)).acc(rbox((.053, .08, .016), ACC, .003, 1, (0, .2, .06)))
    i.add(rbox((.006, .04, .018), STEEL, .002, 1, (.028, -.08, .078)), 'Bolt').add(mag(.135, .0, .034, .06, .13, .02), 'Mag')
    i.pt('muzzle', (0, -.655, .06)).pt('gripL', (0, -.31, .025)).pt('sight', (0, .06, .142)).pt('eject', (.03, -.08, .08)).pt('mag', (0, .13, -.07))
def smg():
    i = Item('w_smg')
    i.add(prof([(.07, .015), (.075, .078), (-.17, .084), (-.19, .06), (-.18, .015)], .05, PL('#2c3340'), .009, 3)).add(grip(h=.11)).add(guard())
    i.add(barrel(.021, -.18, -.31, .052, GUN, 18, .004))
    for k in range(4):
        for a in range(6): i.add(cyl(.005, .004, PL('#07080a'), 8, bevel=0, loc=(math.cos(a*math.pi/3)*.0205, -.2-.027*k, .052+math.sin(a*math.pi/3)*.0205), rot=(0, HP-a*math.pi/3, 0)))
    i.add(barrel(.009, -.3, -.335, .052, STEEL)).add(tube([(0, .06, .06), (0, .17, .062), (0, .2, .05), (0, .2, -.05)], .008, STEEL, 8)).add(rbox((.034, .016, .11), GRIP, .006, 2, (0, .206, .0)))
    i.add(rail(.05, -.16, .083)).add(rbox((.006, .008, .024), DARK, .002, 1, (0, -.15, .1))).add(rbox((.024, .008, .02), DARK, .002, 1, (0, .04, .098)))
    i.acc(prof([(.05, .035), (.05, .05), (-.17, .05), (-.17, .035)], .0535, ACC, .002, 1)).add(screws([(.045, .065), (-.14, .067)], .025))
    i.add(rbox((.006, .035, .016), STEEL, .002, 1, (.026, -.05, .066)), 'Bolt').add(mag(-.115, .02, .028, .042, .2, -.02, M('#3a4050')), 'Mag')
    i.add(prof([(-.205, .03), (-.17, .03), (-.165, -.045), (-.2, -.05)], .03, GRIP, .007, 2))
    i.pt('muzzle', (0, -.34, .052)).pt('gripL', (0, -.187, -.0)).pt('sight', (0, .06, .112)).pt('eject', (.03, -.05, .07)).pt('mag', (0, -.115, -.07))
def pump():
    i = Item('w_pump')
    i.add(prof([(.09, .02), (.08, .078), (-.02, .092), (-.17, .09), (-.18, .02), (-.1, .008)], .052, GUN, .008, 3)).add(guard())
    w = WD('#8a4b22'); i.add(prof([(.0, .02), (.075, .062), (.2, .045), (.345, .035), (.36, -.075), (.33, -.09), (.19, -.03), (.09, -.052), (.045, -.05)], .042, w, .012, 3)).add(prof([(.345, .04), (.367, .036), (.38, -.076), (.36, -.085)], .046, GRIP, .006))
    i.add(barrel(.0165, -.17, -.6, .068, GUN, 18)).add(barrel(.014, -.17, -.545, .032, STEEL, 16)).add(cyl(.0165, .02, DARK, 16, bevel=.003, loc=(0, -.55, .032), rot=(HP, 0, 0))).add(rbox((.02, .02, .06), DARK, .004, 1, (0, -.53, .05)))
    i.add(barrel(.0125, -.598, -.602, .068, PL('#050506'), 14, 0)).add(cyl(.004, .014, STEEL, 8, bevel=0, loc=(0, -.585, .09))).acc(prof([(.05, .045), (.05, .06), (-.16, .06), (-.16, .045)], .0555, ACC, .002, 1))
    g = [prof([(-.27, .008), (-.27, .055), (-.42, .055), (-.42, .008)], .05, w, .012, 3)]
    for k in range(5): g.append(rbox((.054, .009, .03), WD('#5e3015'), .002, 1, (0, -.29-.027*k, .03)))
    i.add(join(g), 'Pump')
    for k in range(4): i.add(cyl(.009, .042, PL('#c22f2f'), 12, bevel=.002, loc=(-.034, -.03-.026*k, .05))).add(cyl(.0095, .01, M('#d8b25a'), 12, bevel=.002, loc=(-.034, -.03-.026*k, .032)))
    i.pt('muzzle', (0, -.605, .068)).pt('gripL', (0, -.345, .02)).pt('sight', (0, .06, .105)).pt('eject', (.03, -.07, .06)).pt('mag', (0, -.12, .01))
def auto():
    i = Item('w_auto')
    i.add(prof([(.08, .015), (.08, .09), (-.06, .104), (-.23, .098), (-.24, .015)], .06, PL('#4a4e58'), .01, 3)).add(grip()).add(guard())
    i.add(prof([(.08, .03), (.08, .08), (.26, .08), (.28, -.05), (.25, -.055), (.17, .01)], .042, DARK, .009, 3)).add(prof([(.255, .086), (.285, .08), (.305, -.052), (.278, -.06)], .046, GRIP, .006))
    i.add(barrel(.021, -.23, -.46, .062, GUN, 18)).add(muzzle(.026, -.43, .062, .06)).add(prof([(-.23, .02), (-.23, .085), (-.37, .08), (-.38, .03)], .058, DARK, .01, 3))
    i.add(rail(.05, -.33, .102, .03)).add(optic(-.03, .109, '#36ff8a')).acc(prof([(.06, .05), (.06, .068), (-.22, .072), (-.22, .054)], .0635, ACC, .002, 1)).add(screws([(.06, .035), (-.2, .035), (-.08, .086)], .03))
    d = [cyl(.075, .05, DARK, 30, bevel=.009, rot=(0, HP, 0)), cyl(.05, .058, STEEL, 24, bevel=.004, rot=(0, HP, 0)), cyl(.018, .066, GUN, 14, bevel=.003, rot=(0, HP, 0))]
    for k in range(8): d.append(rbox((.054, .01, .02), STEEL, .002, 1, (0, math.cos(k*math.pi/4)*.066, math.sin(k*math.pi/4)*.066), (k*math.pi/4, 0, 0)))
    g = join(d); xf(g, (0, -.135, -.058)); i.add(g, 'Mag').add(rbox((.006, .045, .02), STEEL, .002, 1, (.031, -.06, .08)), 'Bolt')
    i.add(prof([(-.315, .03), (-.275, .03), (-.27, -.05), (-.31, -.055)], .032, GRIP, .007, 2))
    i.pt('muzzle', (0, -.495, .062)).pt('gripL', (0, -.293, -.0)).pt('sight', (0, .03, .147)).pt('eject', (.035, -.06, .08)).pt('mag', (0, -.135, -.06))
def sniper():
    i = Item('w_sniper'); c = PL('#38506b')
    i.add(prof([(.05, -.0), (.075, .05), (.02, .062), (-.3, .062), (-.46, .056), (-.47, .03), (-.3, .012), (-.1, .008), (-.03, .008)], .05, c, .011, 3)).add(prof([(.02, .01), (.06, .055), (.2, .055), (.23, .082), (.35, .082), (.375, .05), (.375, -.075), (.34, -.08), (.2, -.03), (.13, -.055), (.095, -.115), (.05, -.12), (.045, -.05)], .044, c, .012, 3))
    i.add(prof([(.37, .055), (.392, .05), (.392, -.076), (.37, -.08)], .048, GRIP, .006)).add(barrel(.022, .05, -.2, .074, GUN, 20, .003)).add(barrel(.013, -.2, -.84, .074, GUN, 18)).add(guard(-.03, -.09, .0))
    for k in range(5): i.add(barrel(.0165, -.42-.05*k, -.44-.05*k, .074, STEEL, 16, .003))
    g = [barrel(.021, -.83, -.9, .074, DARK, 16, .004)]
    for k in range(2): g.append(rbox((.052, .012, .016), GUN, .002, 1, (0, -.85-.028*k, .074)))
    i.add(join(g)).add(barrel(.009, -.9, -.901, .074, PL('#050506'), 12, 0)).add(scope(-.24, .06, .135, .026)).add(screws([(-.0, .035), (-.2, .035), (-.4, .04)], .025))
    i.acc(prof([(.21, .062), (.23, .087), (.34, .087), (.34, .07), (.24, .05)], .05, ACC, .005, 2)).acc(prof([(-.12, .03), (-.12, .045), (-.42, .046), (-.42, .034)], .053, ACC, .002, 1))
    i.add(join([barrel(.012, .07, -.02, .074, STEEL, 14), tube([(.01, .045, .074), (.045, .05, .062), (.062, .052, .048)], .0055, STEEL, 8), xf(lathe([(0, .012), (.009, .008), (.012, 0), (.009, -.008), (0, -.012)], DARK, 12), (.068, .053, .042))]), 'Bolt').add(mag(-.11, .012, .032, .085, .065, .0), 'Mag')
    for s in (1, -1): i.add(join([tube([(s*.012, -.43, .03), (s*.05, -.30, -.0), (s*.055, -.24, -.005)], .006, STEEL, 8), rbox((.014, .03, .014), GRIP, .004, 1, (s*.055, -.235, -.006))]))
    i.pt('muzzle', (0, -.905, .074)).pt('gripL', (0, -.33, .008)).pt('sight', (0, .09, .135)).pt('eject', (.03, 0, .08)).pt('mag', (0, -.11, -.02))
def pistol():
    i = Item('w_pistol')
    i.add(prof([(.045, .012), (.05, .042), (-.15, .042), (-.155, .02), (-.05, .008)], .036, PL('#2b2e37'), .005, 2)).add(grip(w=.036, h=.115, rake=.25)).add(guard(-.028, -.078, .006, .042))
    s = [prof([(.052, .04), (.052, .078), (.045, .084), (-.155, .084), (-.165, .072), (-.165, .04)], .038, M('#a9b2c2'), .005, 2), barrel(.011, -.16, -.172, .062, DARK, 14, .002), rbox((.006, .01, .012), DARK, .002, 1, (0, -.145, .089)), rbox((.022, .01, .012), DARK, .002, 1, (0, .035, .089))]
    for k in range(5): s.append(rbox((.0395, .004, .026), DARK, .001, 1, (0, .042-.009*k, .062)))
    s.append(rbox((.0392, .04, .012), PL('#15171c'), .002, 1, (.0006, -.045, .074))); i.add(join(s), 'Bolt').acc(prof([(-.02, .02), (-.02, .034), (-.145, .034), (-.145, .024)], .0385, ACC, .002, 1))
    i.add(mag(.013, .0, .024, .034, .115, -.0, STEEL, tilt=.028), 'Mag')
    i.pt('muzzle', (0, -.175, .062)).pt('gripL', (0, .012, -.045)).pt('sight', (0, .06, .095)).pt('eject', (.022, -.045, .075)).pt('mag', (0, .02, -.06))
def launcher():
    i = Item('w_launcher'); c = PL('#5b6b43')
    i.add(barrel(.058, .33, -.42, .085, c, 26, .006)).add(lathe([(.056, 0), (.085, .06), (.088, .075), (.075, .075), (.056, .02)], DARK, 26, loc=(0, .31, .085), rot=(-HP, 0, 0))).add(lathe([(.057, 0), (.072, .02), (.072, .06), (.062, .065), (.05, .05), (0, .05)], lambda p: PL('#08090b') if p.x**2+p.y**2 < .0024 else DARK, 26, loc=(0, -.40, .085), rot=(HP, 0, 0)))
    for y in (-.25, .0, .2): i.add(barrel(.064, y, y-.03, .085, STEEL, 26, .004))
    i.add(grip()).add(guard()).add(rbox((.05, .13, .03), DARK, .006, 2, (0, -.02, .02))).add(rbox((.05, .08, .03), DARK, .006, 2, (0, -.24, .02))).add(prof([(-.27, .02), (-.22, .02), (-.215, -.075), (-.26, -.08)], .034, GRIP, .008, 2))
    i.add(prof([(.14, .03), (.27, .03), (.29, -.03), (.24, -.045), (.16, -.01)], .06, GRIP, .012, 3)).acc(barrel(.0605, -.30, -.36, .085, ACC, 26, .002)).acc(barrel(.0605, .12, .06, .085, ACC, 26, .002))
    i.add(join([rbox((.012, .12, .03), DARK, .003, 1, (-.06, -.1, .15)), rbox((.03, .08, .04), DARK, .008, 2, (-.06, -.1, .175)), cyl(.012, .084, GS('#58c7ff'), 14, bevel=.002, loc=(-.06, -.1, .175), rot=(HP, 0, 0))]))
    i.add(lathe([(0, .16), (.018, .13), (.034, .07), (.04, .02), (.04, 0)], lambda p: M('#c2371f'), 20, loc=(0, -.42, .085), rot=(HP, 0, 0)), 'Mag')
    i.pt('muzzle', (0, -.48, .085)).pt('gripL', (0, -.243, -.02)).pt('sight', (-.06, .0, .175)).pt('eject', (0, .35, .085)).pt('mag', (0, -.45, .085))
# ------------------------------------------------------------------ pickaxes (handle along +Z, hand at origin, blade toward -Y)
def handle(c, z0, z1, r=.016, wrap=None):
    n = 9; g = [tube([(0, .012*math.sin(k/n*3), z0+(z1-z0)*k/n) for k in range(n+1)], [r*(1.15 if k in (0, n) else 1) for k in range(n+1)], c, 12)]
    if wrap:
        for k in range(9): g.append(cyl(r*1.22, .012, wrap, 14, bevel=.004, loc=(0, 0, -.09+.021*k)))
    g.append(lathe([(0, -.02), (r*1.5, -.012), (r*1.6, .01), (r*1.1, .025)], STEEL, 14, loc=(0, 0, z0))); return join(g)
def blade(path, w0, th, c, edge=None):
    """tapered curved spike in the YZ plane"""
    n = len(path); up = []; dn = []
    for k, (y, z) in enumerate(path):
        a = path[min(k+1, n-1)]; b = path[max(k-1, 0)]; t = Vector((a[0]-b[0], a[1]-b[1])).normalized(); w = w0*(1-(k/(n-1))**1.6*.96)
        up.append((y-t.y*w, z+t.x*w)); dn.append((y+t.y*w, z-t.x*w))
    return extrude2d(up+dn[::-1], th, c, th*.3, 2)
def pick_default():
    i = Item('p_default'); i.add(handle(WD('#7a4a26'), -.17, .62, wrap=LE('#ff8a1f')))
    i.add(blade([(-.02-.05*k, .60+.012*k-.011*k*k*.55) for k in range(8)], .036, .034, M('#8f98a8'))).add(blade([(.02+.04*k, .60+.01*k-.008*k*k*.5) for k in range(6)], .04, .034, M('#6d7686')))
    i.add(rbox((.06, .1, .09), M('#39404d'), .01, 3, (0, 0, .6))).add(rbox((.066, .05, .03), PL('#ff8a1f'), .005, 2, (0, 0, .6))).add(screws([(-.03, .575), (.03, .575), (-.03, .625), (.03, .625)], .031, .006))
def pick_ice():
    i = Item('p_ice'); ice = GS('#9fe8ff'); i.add(handle(M('#3c5a86'), -.17, .6, wrap=CL('#e9eef4')))
    for s, n, l in ((-1, 7, .055), (1, 5, .045)): i.add(blade([(s*(.02+l*k), .60+.02*k-.009*k*k) for k in range(n)], .045, .04, ice)).add(blade([(s*(.02+l*k*.8), .6+.02*k-.009*k*k) for k in range(n)], .024, .052, GL('#5fd4ff')))
    for k in range(6): i.add(xf(lathe([(0, .09), (.016, .02), (.012, -.02)], ice, 5), (.0, -.05+.02*k, .63), (.5-.2*k, .3*math.sin(k), 0)))
    i.add(rbox((.062, .09, .08), M('#3c5a86'), .012, 3, (0, 0, .59)))
def pick_hammer():
    i = Item('p_hammer'); i.add(handle(M('#3a2f45'), -.18, .6, .018, LE('#c2371f'))).add(rbox((.12, .2, .13), M('#5b6373'), .018, 3, (0, 0, .62)))
    for s in (1, -1): i.add(rbox((.15, .06, .16), M('#e2a93b'), .016, 3, (0, s*.13, .62))).add(rbox((.12, .02, .13), M('#2b2f38'), .01, 2, (0, s*.168, .62)))
    i.add(rbox((.126, .05, .05), GL('#ff5a1f'), .008, 2, (0, 0, .62))).add(lathe([(0, .1), (.02, .03), (.034, 0)], M('#e2a93b'), 10, loc=(0, 0, .685)))
def pick_neon():
    i = Item('p_neon'); i.add(handle(PL('#1b1830'), -.19, .66, .015, RB('#2b2440')))
    pts = [(-.02-.055*k, .66+.03*k-.0125*k*k) for k in range(9)]; i.add(blade(pts, .04, .022, HX('#2b2440'))).add(blade([(y, z-.022) for y, z in pts], .018, .03, GL('#ff3fd0'))).add(blade([(.02+.03*k, .66-.006*k*k) for k in range(5)], .032, .024, HX('#2b2440')))
    for z in (.2, .3, .4): i.add(cyl(.018, .02, GL('#28e7ff'), 14, bevel=.003, loc=(0, 0, z)))
    i.add(cyl(.035, .05, PL('#1b1830'), 18, bevel=.006, loc=(0, 0, .65), rot=(0, HP, 0))).add(cyl(.02, .056, GL('#28e7ff'), 16, bevel=.003, loc=(0, 0, .65), rot=(0, HP, 0)))
# ------------------------------------------------------------------ back bling (origin on the spine, extends +Y = behind)
def bb_pack():
    i = Item('b_pack'); i.add(rbox((.3, .15, .36), CL('#c9763a'), .045, 4, (0, .09, -.02), taper=(.86, .85))).add(rbox((.31, .17, .12), CL('#a95d2a'), .035, 4, (0, .09, .14), taper=(.88, .85))).add(rbox((.2, .07, .16), CL('#a95d2a'), .025, 3, (0, .18, -.08))).add(cyl(.055, .34, CL('#2f7f8f'), 22, bevel=.014, loc=(0, .09, .235), rot=(0, HP, 0)))
    for x in (.1, -.1): i.add(rbox((.028, .175, .32), LE('#4a2f1c'), .006, 2, (x, .092, 0))).add(rbox((.034, .012, .026), M('#d8b25a'), .004, 1, (x, .186, .06))).add(tube([(x, .09+.062*math.cos(a), .235+.062*math.sin(a)) for a in [2*math.pi*k/18 for k in range(18)]], .008, LE('#4a2f1c'), 6, closed=True))
    i.add(cyl(.04, .15, M('#8f98a8'), 18, bevel=.012, loc=(.185, .1, -.06))).add(cyl(.024, .03, DARK, 14, bevel=.004, loc=(.185, .1, .03)))
def bb_jet():
    i = Item('b_jet')
    for s in (1, -1): i.add(lathe([(0, .24), (.04, .225), (.072, .17), (.08, .08), (.08, -.1), (.066, -.16), (.05, -.17)], lambda c: PL('#e9eef4') if c.z > .1 else PL('#d7263d') if c.z > .06 else M('#8f98a8'), 24, loc=(s*.095, .1, .02))).add(lathe([(.045, 0), (.068, -.07), (.06, -.07), (.03, -.02), (0, -.02)], lambda c: GL('#ff9d2e') if c.x**2+c.y**2 < .0018 else DARK, 20, loc=(s*.095, .1, -.14))).add(prof([(.08, .1), (.2, .02), (.22, -.1), (.08, -.06)], .012, PL('#d7263d'), .004)) if False else i.add(lathe([(0, .24), (.04, .225), (.072, .17), (.08, .08), (.08, -.1), (.066, -.16), (.05, -.17)], lambda c: PL('#e9eef4') if c.z > .1 else PL('#d7263d') if c.z > .06 else M('#8f98a8'), 24, loc=(s*.095, .1, .02))).add(lathe([(.045, 0), (.068, -.07), (.06, -.07), (.03, -.02), (0, -.02)], lambda c: GL('#ff9d2e') if c.x**2+c.y**2 < .0018 else DARK, 20, loc=(s*.095, .1, -.14))).add(xf(prof([(.0, .1), (.13, .0), (.15, -.12), (.0, -.05)], .014, PL('#d7263d'), .004), (s*.16, .11, -.02), (0, 0, -s*HP)))
    i.add(rbox((.12, .08, .26), DARK, .02, 3, (0, .07, .02))).add(cyl(.035, .03, GL('#28e7ff'), 20, bevel=.005, loc=(0, .12, .06), rot=(HP, 0, 0)))
def bb_wings():
    i = Item('b_wings')
    for s in (1, -1):
        for k in range(6):
            a = 1.15-.33*k; L = .52-.045*k; p = [(0, 0), (L*.3, .038), (L*.75, .034), (L, 0), (L*.8, -.02), (L*.3, -.03)]
            g = extrude2d([(x, z) for x, z in p], .012, lambda c, L=L: GL('#7a5cff') if c.y > L*.72 else HX('#2b2440') if c.y < L*.3 else PL('#6a35d9'), .004, 2); xf(g, (0, 0, 0), (a, 0, 0)); xf(g, (0, 0, 0), (0, 0, -s*(HP-.45))); xf(g, (s*.06, .05+.012*k, .05-.035*k)); i.add(g)
        i.add(cyl(.032, .05, M('#e2a93b'), 18, bevel=.008, loc=(s*.06, .06, .02), rot=(HP, 0, 0)))
    i.add(rbox((.12, .05, .2), HX('#1b1830'), .016, 3, (0, .035, 0))).add(cyl(.028, .03, GL('#28e7ff'), 6, bevel=.004, loc=(0, .065, .03), rot=(HP, 0, 0)))
def bb_shield():
    i = Item('b_shield'); n = 8
    i.add(xf(lathe([(0, .06), (.1, .05), (.19, .025), (.235, 0), (.235, -.012), (.0, -.012)], lambda c: M('#e2a93b') if c.x**2+c.y**2 > .044 else M('#8d99ab') if int((math.atan2(c.y, c.x)+math.pi)/(math.pi/4)) % 2 else PL('#a8242e'), 48), (0, .06, -.02), (-HP, 0, 0))).add(xf(lathe([(0, .055), (.03, .05), (.055, .02), (.06, 0)], M('#e2a93b'), 24), (0, .11, -.02), (-HP, 0, 0))).add(cyl(.024, .02, GL('#ff5a1f'), 6, bevel=.004, loc=(0, .165, -.02), rot=(HP, 0, 0)))
    for k in range(n): a = 2*math.pi*k/n; i.add(xf(lathe([(0, .012), (.01, .008), (.014, 0)], M('#5b6373'), 10), (math.cos(a)*.21, .075, -.02+math.sin(a)*.21), (-HP, 0, 0)))
def bb_drone():
    i = Item('b_drone'); i.add(rbox((.2, .1, .22), PL('#ffd23f'), .035, 4, (0, .08, 0))).add(rbox((.15, .03, .1), PL('#15171c'), .014, 3, (0, .125, .035)))
    for s in (1, -1): i.add(cyl(.018, .012, GL('#36ff8a'), 16, bevel=.004, loc=(s*.036, .142, .04), rot=(HP, 0, 0))).add(tube([(s*.1, .08, .06), (s*.17, .08, .12), (s*.19, .08, .16)], .01, DARK, 8)).add(tube([(s*.19+.055*math.cos(a), .08+.055*math.sin(a), .165) for a in [2*math.pi*k/20 for k in range(20)]], .007, DARK, 6, closed=True)).add(rbox((.1, .012, .004), STEEL, .001, 1, (s*.19, .08, .17), (0, 0, .5)))
    i.add(tube([(0, .08, .1), (.01, .08, .17)], .004, DARK, 6)).add(xf(lathe([(0, .012), (.012, 0), (0, -.012)], GL('#ff5a1f'), 12), (.01, .08, .18))).add(rbox((.09, .02, .012), DARK, .004, 1, (0, .13, -.045)))
# ------------------------------------------------------------------ gliders (origin at the hands)
def canopy(i, cols, W=1.9, D=1.0, H=1.0, ribs=9, sag=.42):
    bm = bmesh.new(); rows = []; nx = ribs*6
    for j in range(13):
        v = j/12-.5; r = []
        for k in range(nx+1):
            u = k/nx*2-1; puff = abs(math.sin(u*ribs/2*math.pi))*.05
            r.append(bm.verts.new((u*W*(1-.14*(2*v)**2), v*D*(1-.35*u*u), H+1.05-sag*2*u*u*.9+.12*(1-(2*v)**2)+puff*(1-(2*v)**4)-(.06 if v > 0 else 0)*v)))
        rows.append(r)
    for a, b in zip(rows, rows[1:]):
        for k in range(nx): bm.faces.new((a[k], a[k+1], b[k+1], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.02)
    kf = lambda c: cols[int(min(ribs-1, max(0, (c.x/W+1)/2*ribs))) % len(cols)]
    isocut(bm, kf); paint(bm, kf); i.add(bm)
    for s in (1, -1):
        for u in (.9, .6, .3):
            for v in (-.4, .4): i.add(tube([(s*u*W, v*D*(1-.35*u*u), H+1.05-sag*1.8*u*u), (s*.28, 0, .5)], .005, DARK, 4, caps=False))
        i.add(tube([(s*.28, 0, .5), (s*.26, 0, .06)], .009, STEEL, 6)).add(tube([(s*.26, .0, .06), (s*.32, 0, 0), (s*.2, 0, 0), (s*.26, 0, .06)], .012, GRIP, 8))
def glider_canopy(): canopy(Item('g_canopy'), [CL('#1f8f96'), CL('#fff4e0'), CL('#ff8a1f')])
def glider_wing():
    i = Item('g_wing')
    for s in (1, -1):
        bm = bmesh.new(); P = [[(0, -1.0, 1.5), (0, .55, 1.42)], [(s*.8, -.62, 1.62), (s*.8, .5, 1.5)], [(s*1.6, -.1, 1.72), (s*1.6, .42, 1.62)], [(s*2.3, .45, 1.9), (s*2.3, .62, 1.86)]]; rows = []
        for a, b in P: rows.append([bm.verts.new(Vector(a).lerp(Vector(b), t)+Vector((0, 0, .07*math.sin(t*math.pi)))) for t in [k/6 for k in range(7)]])
        for a, b in zip(rows, rows[1:]):
            for k in range(6): bm.faces.new((a[k], a[k+1], b[k+1], b[k]))
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.035)
        paint(bm, lambda c: GL('#28e7ff') if .33 < (c.y+.0-abs(c.x)*.3) < .4 else HX('#2b2440') if abs(c.x) < .5 else PL('#6a35d9') if abs(c.x) < 1.6 else PL('#ff5fb8')); i.add(bm)
        i.add(tube([(0, -1.02, 1.5), (s*.8, -.64, 1.62), (s*1.6, -.12, 1.72), (s*2.32, .44, 1.9)], .028, M('#c8ccd2'), 8)).add(tube([(s*.25, 0, 0), (s*.2, 0, .9), (0, -.1, 1.48)], .016, STEEL, 8))
    i.add(tube([(-.36, 0, 0), (.36, 0, 0)], .018, GRIP, 10)).add(xf(lathe([(0, .5), (.09, .3), (.13, 0), (.1, -.4), (0, -.55)], PL('#1b1830'), 20), (0, -.1, 1.46), (HP, 0, 0)))
    for s in (1, -1): i.add(lathe([(.06, 0), (.085, .22), (.06, .3), (.03, .28), (0, .28)], lambda c: GL('#ff3fd0') if c.x**2+c.y**2 < .002 else DARK, 16, loc=(s*.35, .2, 1.45), rot=(-HP, 0, 0)))
def glider_manta():
    i = Item('g_manta'); bm = bmesh.new(); rows = []
    for j in range(25):
        u = j/12-1; r = []; ch = (1-abs(u)**1.7)*1.05+.04
        for k in range(11): v = k/10; r.append(bm.verts.new((u*2.0, -.72+abs(u)**1.5*.8+v*ch*1.35, 1.35+.30*abs(u)**1.6+(.16*(1-abs(u))**.8+.02)*math.sin(v*math.pi)**.8)))
        rows.append(r)
    for a, b in zip(rows, rows[1:]):
        for k in range(10): bm.faces.new((a[k], b[k], b[k+1], a[k+1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.05)
    paint(bm, lambda c: GL('#7dffc8') if abs((c.x*c.x*2+c.y*c.y*3) % .55-.1) < .03 and c.z > 1.42 else PL('#1d6f8f') if c.z > 1.4 else PL('#e6f5f2')); i.add(bm)
    i.add(tube([(0, .65+.17*k, 1.36+.05*math.sin(k)) for k in range(9)], [.045*(1-k/9)+.006 for k in range(9)], PL('#1d6f8f'), 8))
    for s in (1, -1): i.add(tube([(s*.16, -.66, 1.4), (s*.2, -.9, 1.36), (s*.13, -1.05, 1.3)], [.05, .035, .012], PL('#1d6f8f'), 8)).add(xf(lathe([(0, .03), (.025, .015), (.03, 0)], GL('#ffd23f'), 14), (s*.28, -.52, 1.5))).add(tube([(s*.25, 0, 0), (s*.25, 0, 1.36)], .014, STEEL, 8))
    i.add(tube([(-.34, 0, 0), (.34, 0, 0)], .018, GRIP, 10))
# ------------------------------------------------------------------ pickups + containers (base at z=0)
def items():
    i = Item('i_medkit'); i.add(rbox((.38, .16, .27), PL('#f2f4f7'), .035, 4, (0, 0, .15))).add(rbox((.39, .17, .03), M('#aab2c0'), .006, 2, (0, 0, .17))).add(tube([(-.07, 0, .28), (-.06, 0, .33), (.06, 0, .33), (.07, 0, .28)], .012, DARK, 8))
    for s in (1, -1): i.add(rbox((.05, .012, .15), PL('#e23b3b'), .003, 1, (0, s*.082, .145))).add(rbox((.15, .012, .05), PL('#e23b3b'), .003, 1, (0, s*.082, .145)))
    for x in (.12, -.12): i.add(rbox((.03, .02, .05), M('#6d7686'), .004, 1, (x, -.085, .18)))
    i = Item('i_bandage')
    for k, (x, y, z) in enumerate(((-.075, 0, .05), (.075, 0, .05), (0, 0, .135))): i.add(cyl(.055, .12, CL('#f3ead8'), 22, bevel=.01, loc=(x, y, z), rot=(HP, 0, 0))).add(cyl(.022, .124, CL('#cbbfa5'), 14, bevel=.002, loc=(x, y, z), rot=(HP, 0, 0))).add(cyl(.0565, .03, PL('#e23b3b'), 22, bevel=.001, loc=(x, y, z), rot=(HP, 0, 0)))
    def bottle(n, s, c, g, k): 
        i = Item(n); i.add(lathe([(0, 0), (.075, .0), (.095, .02), (.1, .06), (.092, .13), (.06, .18), (.035, .2), (.033, .245), (.04, .25), (.04, .262), (.028, .262)], GS(c), 26, scale=(s, s, s))).add(lathe([(0, .012), (.07, .012), (.088, .03), (.09, .06), (.083, .12), (0, .13)], GL(g), 22, scale=(s, s, s))).add(cyl(.032*s, .05*s, WD('#a9713f'), 14, bevel=.006, loc=(0, 0, .275*s))).add(tube([(.094*s*math.cos(a), .094*s*math.sin(a), .13*s) for a in [2*math.pi*q/24 for q in range(24)]], .007*s, M(k), 6, closed=True))
        for a in range(3): i.add(xf(rbox((.05*s, .01, .06*s), PL('#ffffff'), .003, 1), (.098*s*math.sin(a*2.09), -.098*s*math.cos(a*2.09), .075*s), (0, 0, a*2.09)))
    bottle('i_mini', .72, '#7fd0ff', '#2f8fff', '#c8ccd2'); bottle('i_shield', 1.15, '#7fd0ff', '#2f6fff', '#e2a93b')
    i = Item('i_grenade'); i.add(lathe([(0, 0), (.035, .004), (.055, .03), (.06, .07), (.052, .11), (.03, .13), (.02, .135)], PL('#4c6b3c'), 20)).add(cyl(.022, .03, STEEL, 14, bevel=.003, loc=(0, 0, .145))).add(rbox((.016, .03, .09), STEEL, .003, 1, (0, .035, .115), (.25, 0, 0))).add(tube([(.03+.018*math.cos(a), 0, .15+.018*math.sin(a)) for a in [2*math.pi*k/14 for k in range(14)]], .003, M('#e2a93b'), 5, closed=True)).add(cyl(.0615, .016, GL('#ff5a1f'), 20, bevel=.002, loc=(0, 0, .068)))
    for n, c, k in (('light', '#e2a93b', 9), ('medium', '#4aa3ff', 8), ('heavy', '#36c46a', 5), ('shells', '#e23b3b', 6), ('rockets', '#ff7a2f', 2)):
        i = Item('a_'+n); i.add(rbox((.26, .17, .13), PL('#3b4350'), .014, 2, (0, 0, .07))).add(rbox((.27, .18, .03), PL(c), .006, 2, (0, 0, .055)))
        for q in range(k):
            x = -.1+.2*(q+.5)/k if k < 6 else -.1+.05*(q % 5); y = 0 if k < 6 else -.035+.05*(q//5); r, h = ((.013, .07) if n == 'light' else (.015, .1) if n == 'medium' else (.018, .14) if n == 'heavy' else (.02, .08) if n == 'shells' else (.036, .2))
            i.add(cyl(r, h, M('#d8a84a') if n != 'shells' else PL('#c22f2f'), 12, bevel=.002, loc=(x, y, .1+h/2))).add(lathe([(0, r*2.2), (r*.6, r*1.2), (r*.95, 0)], M('#b5652f') if n != 'rockets' else PL(c), 12, loc=(x, y, .1+h)))
    for n, c, m in (('wood', '#b9793f', 'wood'), ('stone', '#9aa0a8', 'concrete'), ('metal', '#8fa3bd', 'metal')):
        i = Item('m_'+n)
        for z in range(2):
            for x in range(3): i.add(rbox((.08, .34, .06), col(c, m), .008, 2, (-.09+.09*x, 0, .035+.065*z), (0, 0, .05*(x-z))))
    # chest: body + separate lid (hinge at the back)
    i = Item('c_chest'); gold, wood, dk = M('#e8b13a'), col('#7b4a9e', 'wood'), col('#5a3278', 'wood')
    i.add(rbox((1.0, .6, .42), wood, .03, 3, (0, 0, .24)))
    for x in (-.4, 0, .4): i.add(rbox((.09, .635, .45), gold, .015, 2, (x, 0, .24)))
    for z in (.05, .43): i.add(rbox((1.04, .64, .06), gold, .014, 2, (0, 0, z)))
    i.add(rbox((.86, .46, .02), GL('#ffe27a'), .004, 1, (0, 0, .452))).add(rbox((.17, .05, .2), M('#c98f22'), .015, 2, (0, -.325, .33))).add(cyl(.03, .02, GL('#7fe9ff'), 16, bevel=.004, loc=(0, -.355, .34), rot=(HP, 0, 0)))
    for x in (.53, -.53): i.add(tube([(x, -.1, .3), (x*1.06, -.08, .22), (x*1.06, .08, .22), (x, .1, .3)], .018, gold, 8))
    lid = [lathe([(.3, -.5), (.3, .5)], wood, 14, arc=math.pi, rot=(0, HP, 0))]
    bm = bmesh.new(); pr = [(math.cos(math.pi*k/12)*.31, math.sin(math.pi*k/12)*.24) for k in range(13)]
    lid = [extrude2d(pr, 1.0, wood, .01, 2)]+[xf(extrude2d([(a*1.06, b*1.08) for a, b in pr], .09, gold, .008, 2), (x, 0, 0)) for x in (-.455, -.0, .455)]
    lid.append(rbox((1.04, .66, .04), gold, .012, 2, (0, 0, .015))); lid.append(rbox((.12, .05, .12), M('#c98f22'), .012, 2, (0, -.33, .03))); g = join(lid); xf(g, (0, -.31, 0)); i.add(g, 'Lid').pt('hinge', (0, .31, .46))
    i = Item('c_ammo'); gr = PL('#4f6b3a'); i.add(rbox((.62, .36, .3), gr, .02, 2, (0, 0, .16)))
    for x in (-.24, .24): i.add(rbox((.05, .38, .32), PL('#36492a'), .01, 2, (x, 0, .16)))
    i.add(rbox((.54, .28, .02), GL('#c8ff7a'), .004, 1, (0, 0, .312))).add(rbox((.3, .01, .1), PL('#ffd23f'), .003, 1, (0, -.182, .17)))
    g = join([rbox((.64, .38, .07), gr, .018, 2, (0, 0, .03)), rbox((.12, .4, .05), PL('#36492a'), .01, 2, (0, 0, .045)), tube([(-.1, 0, .06), (-.09, 0, .11), (.09, 0, .11), (.1, 0, .06)], .012, DARK, 8)]); xf(g, (0, -.19, 0)); i.add(g, 'Lid').pt('hinge', (0, .19, .32))
def bus():
    i = Item('v_bus'); a, b, dk, gd = PL('#ff7a2f'), PL('#f7efe0'), PL('#23323f'), M('#e8b13a')
    i.add(rbox((2.7, 7.4, .5), dk, .12, 3, (0, 0, .55))).add(rbox((2.9, 7.6, 1.0), a, .22, 4, (0, 0, 1.15))).add(rbox((2.8, 7.2, 1.25), GS('#5fb8e6'), .2, 3, (0, .05, 2.15))).add(rbox((2.95, 7.6, .42), b, .18, 4, (0, .0, 2.95))).add(rbox((3.0, 7.7, .14), gd, .05, 2, (0, 0, 1.66)))
    for y in range(7):
        for s in (1, -1): i.add(rbox((.12, .16, 1.3), a, .03, 2, (s*1.4, -3.3+1.1*y, 2.2)))
    i.add(rbox((2.5, .3, .9), a, .12, 3, (0, -3.85, 1.1)))
    for k in range(5): i.add(rbox((1.3, .08, .06), gd, .02, 1, (0, -4.0, .85+.12*k)))
    for s in (1, -1):
        i.add(cyl(.24, .14, gd, 24, bevel=.03, loc=(s*.98, -3.99, 1.15), rot=(HP, 0, 0))).add(cyl(.18, .17, GL('#fff2b8'), 20, bevel=.02, loc=(s*.98, -4.0, 1.15), rot=(HP, 0, 0)))
        for y in (-2.3, 2.3): i.add(cyl(.55, .36, RB('#1b1d23'), 28, bevel=.08, loc=(s*1.32, y, .55), rot=(0, HP, 0))).add(cyl(.3, .4, gd, 20, bevel=.03, loc=(s*1.33, y, .55), rot=(0, HP, 0)))
        i.add(rbox((.7, .5, .5), dk, .1, 3, (s*1.75, 1.6, 1.9))).add(cyl(.62, .3, gd, 30, bevel=.05, loc=(s*2.3, 1.6, 1.9), rot=(HP, 0, 0))).add(cyl(.52, .34, PL('#15171c'), 28, bevel=.02, loc=(s*2.3, 1.6, 1.9), rot=(HP, 0, 0)))
        g = join([rbox((.95, .05, .13), M('#c8ccd2'), .02, 1, (0, 0, 0), (.4, 0, k*math.pi/3)) if False else xf(rbox((.95, .05, .13), M('#c8ccd2'), .02, 1), (0, 0, 0), (0, k*math.pi/3, 0)) for k in range(3)]+[cyl(.1, .2, gd, 16, bevel=.03, rot=(HP, 0, 0))]); i.add(g, 'PropL' if s > 0 else 'PropR').pt('hub'+('L' if s > 0 else 'R'), (s*2.3, 1.35, 1.9))
    # twin-lobed balloon
    for s in (1, -1):
        n = 26; pr = [(max(0, math.sin(math.pi*k/n))**.62*1.75, -5.2*math.cos(math.pi*k/n)) for k in range(n+1)]
        i.add(xf(lathe(pr, lambda c: PL('#1f8f96') if int((math.atan2(c.y, c.x)+math.pi)/(math.pi/6)) % 2 else CL('#fff4e0'), 48), (s*1.15, 0, 6.6), (HP, 0, 0)))
    for y in (-3.0, 0, 3.0): i.add(tube([(math.cos(q)*2.95, y, 6.6+math.sin(q)*1.8) for q in [2*math.pi*k/40 for k in range(40)]], .06, gd, 6, closed=True))
    for s in (1, -1):
        for y in (-3.0, -1, 1, 3.0): i.add(tube([(s*1.35, y, 3.1), (s*2.0, y*1.0, 5.2)], .035, LE('#4a2f1c'), 6))
        i.add(xf(prof([(0, 0), (1.5, .9), (1.9, .9), (1.6, -.2)], .1, a, .03), (s*1.6, 4.0, 6.9), (0, s*.9, 0)))
    i.add(xf(prof([(0, 0), (1.5, 1.3), (2.0, 1.3), (1.7, 0)], .12, a, .03), (0, 3.9, 7.9))).pt('door', (0, 3.8, 1.2))
def tools_():
    """held while building: blueprint sheet (left hand) and carpenter's pencil (right hand)"""
    i = Item('h_plan'); bl = PL('#1f6fe0'); ln = GL('#d6ecff')
    i.add(rbox((.012, .34, .24), bl, .003, 1, (0, -.17, .02)))
    for z in (-.06, 0, .06, .1): i.add(rbox((.016, .28, .003), ln, 0, 1, (0, -.17, .02+z)))
    for y in (-.06, -.13, -.2, -.28): i.add(rbox((.016, .003, .19), ln, 0, 1, (0, y, .02)))
    i.add(cyl(.016, .26, bl, 12, bevel=.002, loc=(0, 0, .02))).add(cyl(.016, .26, bl, 12, bevel=.002, loc=(0, -.34, .02)))
    i = Item('h_pencil'); y = PL('#ffc21f'); i.add(cyl(.017, .2, y, 6, bevel=.001, loc=(0, -.02, .0), rot=(HP, 0, 0))).add(cyl(.017, .05, WD('#f0cf9a'), 6, r2=.004, bevel=0, loc=(0, -.145, 0), rot=(HP, 0, 0))).add(cyl(.004, .014, DARK, 6, r2=.001, bevel=0, loc=(0, -.175, 0), rot=(HP, 0, 0))).add(cyl(.018, .025, M('#c8ccd2'), 12, bevel=.001, loc=(0, .09, 0), rot=(HP, 0, 0))).add(cyl(.0165, .03, RB('#ff7a9c'), 12, bevel=.005, loc=(0, .115, 0), rot=(HP, 0, 0)))

FNS = [ar, burst, smg, pump, auto, sniper, pistol, launcher, pick_default, pick_ice, pick_hammer, pick_neon, bb_pack, bb_jet, bb_wings, bb_shield, bb_drone, glider_canopy, glider_wing, glider_manta, items, bus, tools_]
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for f in FNS: f()
    mat = bpy.data.materials.new('Prop'); sel = []; tot = {}
    for it in Item.all:
        root = bpy.data.objects.new(it.name, None); bpy.context.collection.objects.link(root); sel.append(root); parts = {p: join(b) for p, b in it.parts.items()}
        rng = 1.2 if it.name == 'v_bus' else .3 if it.name[0] in 'gc' else .08
        if not it.name.startswith('g_'): ao(list(parts.values()), rng, 14, .85)
        n = 0
        for p, bm in parts.items():
            bmesh.ops.triangulate(bm, faces=bm.faces[:]); piv = it.pts.get({'Lid': 'hinge', 'PropL': 'hubL', 'PropR': 'hubR'}.get(p))
            box_uv(bm, .4 if it.name == 'v_bus' else 1 if it.name[0] == 'g' else 4 if it.name[0] in 'wpi' else 2)
            o = to_object(bm, it.name+'_'+p, sharp=.6); o.data.materials.append(mat); o.parent = root; sel.append(o); n += tris(o)
            if piv: o.location = piv
        for q, p in it.pts.items(): e = bpy.data.objects.new(it.name+'@'+q, None); e.location = p; e.parent = root; bpy.context.collection.objects.link(e); sel.append(e)
        tot[it.name] = n
    print(tot); export(sys.argv[1], sel)
