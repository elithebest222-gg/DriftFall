"""Procedural, tileable texture generation (all original). usage: build_textures.py <outdir>
detail_a.webp: 16 x 512px layers stacked vertically, R=albedo multiplier (0.5=1x), G=roughness, B=height
detail_n.webp: matching tangent-space normals.  ground_a/ground_n: grass,dirt,sand,rock,snow,asphalt"""
import numpy as np, sys
from PIL import Image
from scipy import ndimage as nd
N = 512; out = sys.argv[1]+'/'; rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:N, 0:N]/N
def noise(f, seed=0, oct=4, aniso=(1, 1)):
    r = np.random.default_rng(seed+int(f*31)); acc = 0; amp = 1; tot = 0
    for o in range(oct):
        a, b = max(1, int(f*aniso[0]*2**o)), max(1, int(f*aniso[1]*2**o))
        if max(a, b) > N//2: break
        g = r.random((a, b)); y = yy*a; x = xx*b; i = y.astype(int); j = x.astype(int); u = y-i; v = x-j; u = u*u*(3-2*u); v = v*v*(3-2*v)
        s = lambda p, q: g[p % a, q % b]
        acc = acc+amp*((s(i, j)*(1-v)+s(i, j+1)*v)*(1-u)+(s(i+1, j)*(1-v)+s(i+1, j+1)*v)*u); tot += amp; amp *= .5
    return acc/tot
def normal(h, k):
    dx = (np.roll(h, -1, 1)-np.roll(h, 1, 1))*k; dy = (np.roll(h, -1, 0)-np.roll(h, 1, 0))*k
    n = np.dstack([-dx, dy, np.ones_like(h)]); return n/np.linalg.norm(n, axis=2, keepdims=True)*.5+.5
def voro(c, seed, jit=.9):
    r = np.random.default_rng(seed); px = (np.arange(c)[None, :]+.5+(r.random((c, c))-.5)*jit)/c; py = (np.arange(c)[:, None]+.5+(r.random((c, c))-.5)*jit)/c; val = r.random((c, c))
    d1 = np.full((N, N), 9.); d2 = d1.copy(); v = np.zeros((N, N)); ci = (yy*c).astype(int); cj = (xx*c).astype(int)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            i = ci+a; j = cj+b; dx = px[i % c, j % c]+(j//c)-xx; dy = py[i % c, j % c]+(i//c)-yy; d = np.hypot(dx, dy)*c; m = d < d1
            d2 = np.where(m, d1, np.minimum(d2, d)); v = np.where(m, val[i % c, j % c], v); d1 = np.minimum(d1, d)
    return d1, d2, v
sm = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
A = []; Nn = []
def layer(alb, rough, h, k): A.append(np.dstack([np.clip(alb, 0, 1), np.clip(rough, 0, 1), np.clip(h, 0, 1)])); Nn.append(normal(nd.gaussian_filter(h, .6, mode='wrap'), k*N/512))
def boards(n, joints, seed, vgap=.05):
    r = np.random.default_rng(seed); row = np.floor(yy*n).astype(int) % n; fy = (yy*n) % 1; off = r.random(n)[row]; u = (xx+off) % 1*joints; b = np.floor(u).astype(int); fx = u % 1
    tone = r.random((n, joints))[row, b % joints]; e = np.minimum(sm(0, vgap, fy)*sm(0, vgap, 1-fy), sm(0, .008*joints, fx)*sm(0, .008*joints, 1-fx)); return row, tone, e, fy
layer(.5+.02*(noise(4)-.5), np.full((N, N), .42), np.full((N, N), .5), 0)                                    # 0 plain
w = 72; a = np.sin(xx*w*np.pi*2); b = np.sin(yy*w*np.pi*2); wv = np.where((np.floor(xx*w)+np.floor(yy*w)) % 2 == 0, np.abs(np.sin(xx*w*np.pi)), np.abs(np.sin(yy*w*np.pi)))
layer(.44+.1*wv+.1*(noise(6, 1)-.5), .82+.1*noise(8, 2), .5*wv+.5*noise(9, 3), 1.1)                             # 1 cloth
d1, d2, v = voro(40, 5); g = sm(0, .22, d2-d1); f = noise(5, 6)
layer(.4+.1*g+.18*(f-.5), .5+.25*(1-g)+.15*f, .7*g+.3*f, 2.2)                                                   # 2 leather
k = 26; ph = np.abs((xx*k) % 1-.5); kn = np.abs(np.sin((yy*k+ph*1.2)*np.pi))*(1-.7*(2*ph)**6)
layer(.4+.16*kn, np.full((N, N), .92), kn, 2.4)                                                                 # 3 knit
s = noise(3, 9, 5, (40, 1)); sc = noise(8, 10)
layer(.46+.07*(s-.5)+.08*(sc-.5), .30+.18*s+.12*sc, .5+.2*(s-.5), .5)                                           # 4 metal
layer(.48+.05*(noise(60, 11, 2)-.5), .78+.1*noise(20, 12), noise(90, 13, 2), .9)                                # 5 rubber
row, tone, e, fy = boards(10, 2, 3); gr = noise(3, 14, 5, (22, 2)); ring = np.sin((gr*9+yy*10)*np.pi*2)*.5+.5
layer((.40+.16*(tone-.5)+.1*(gr-.5)+.03*ring)*(.45+.55*e), .72+.15*gr, e*(.8+.12*gr), 3.0)                      # 6 planks
n = 16; row = np.floor(yy*n).astype(int); u = xx*8+.5*(row % 2); bi = np.floor(u).astype(int) % 8; fx = u % 1; fy = yy*n % 1; wob = (noise(30, 15)-.5)*.05
e = sm(.03, .09, fx+wob)*sm(.03, .09, 1-fx+wob)*sm(.06, .18, fy+wob)*sm(.06, .18, 1-fy+wob); tone = np.random.default_rng(4).random((n, 8))[row, bi]; nz = noise(24, 16)
layer(np.where(e > .5, .36+.24*tone+.12*(nz-.5), .66), .85+.1*nz, e*(.75+.15*tone)+.12*nz, 3.2)                  # 7 brick
nz = noise(5, 17, 6); d1, d2, v = voro(7, 9); cr = sm(0, .018, d2-d1); cr = np.where(noise(3, 77) > .56, cr, 1)
layer(.46+.12*(nz-.5)+.05*(noise(50, 18, 2)-.5)-.06*(1-cr), .82+.12*nz, .5*nz+.3*noise(40, 19, 2)+.2*cr, 1.3)     # 8 concrete
n = 8; row = np.floor(yy*n).astype(int); u = xx*8+.5*(row % 2); bi = np.floor(u).astype(int) % 8; fx = u % 1; fy = yy*n % 1; tone = np.random.default_rng(6).random((n, 8))[row, bi]; e = sm(0, .06, fx)*sm(0, .06, 1-fx)
layer((.38+.22*tone+.08*(noise(20, 20)-.5))*(.5+.5*e)*(.62+.38*sm(0, .22, fy)), .8+.1*tone, e*(.25+.75*fy), 3.2) # 9 shingle
c = np.sin(xx*8*np.pi*2)*.5+.5; st = noise(4, 21, 5, (1, 10))
layer(.40+.1*c+.12*(st-.5), .42+.25*st, c, 5.0)                                                                  # 10 corrugated
fx = xx*4 % 1; fy = yy*4 % 1; e = sm(0, .035, fx)*sm(0, .035, 1-fx)*sm(0, .035, fy)*sm(0, .035, 1-fy); tone = np.random.default_rng(8).random((4, 4))[np.floor(yy*4).astype(int), np.floor(xx*4).astype(int)]
layer((.47+.06*(tone-.5)+.04*(noise(8, 22)-.5))*(.6+.4*e), .25+.6*(1-e), e, 2.4)                                 # 11 tiles
layer(np.full((N, N), .5), np.full((N, N), .4), np.full((N, N), .5), 0)                                          # 12 glow
layer(.5+.05*(noise(2, 23)-.5), np.full((N, N), .06), np.full((N, N), .5), 0)                                     # 13 glass
gr = noise(3, 24, 5, (3, 26)); ring = np.sin((gr*7+xx*6)*np.pi*2)*.5+.5
layer(.42+.12*(gr-.5)+.07*ring, .62+.2*gr, .6*ring+.4*gr, 1.6)                                                    # 14 wood
q = 14; ax = xx*q; ay = yy*q*1.1547; ay = yy*16; r_ = np.floor(ay).astype(int); hx = ax+.5*(r_ % 2); d = np.maximum(np.abs(hx % 1-.5)*2, np.abs(ay % 1-.5)*2); e = sm(.02, .2, 1-d)
layer(.40+.1*e, .55+.2*(1-e), e, 2.0)                                                                             # 15 hex/tech
strip = lambda L: Image.fromarray((np.concatenate(L)*255+.5).astype(np.uint8))
strip(A).save(out+'detail_a.webp', quality=88, method=4); strip(Nn).save(out+'detail_n.webp', quality=90, method=4)
# ---- ground: painterly albedo
def rgb(h): return np.array([int(h[i:i+2], 16)/255 for i in (0, 2, 4)])
def ramp(t, cs):
    t = np.clip(t, 0, 1)*(len(cs)-1); i = np.minimum(t.astype(int), len(cs)-2); f = (t-i)[..., None]; c = np.array([rgb(x) for x in cs]); return c[i]*(1-f)+c[i+1]*f
def strokes(n, l, w, seed, ang=None):
    """layered short brush strokes -> height + tone maps"""
    r = np.random.default_rng(seed); h = np.zeros((N, N)); tone = np.zeros((N, N))
    for q in range(n):
        cx, cy = r.random(2)*N; a = ang+(r.random()-.5)*1.1 if ang is not None else r.random()*6.28; L = l*(.6+.8*r.random()); s = int(L)+3; Y, X = np.mgrid[-s:s+1, -s:s+1]
        u = X*np.cos(a)+Y*np.sin(a); v = -X*np.sin(a)+Y*np.cos(a); m = np.clip(1-(np.abs(u)/L)**2, 0, 1)*np.clip(1-(np.abs(v)/(w*np.clip(1-u/L*.6, .2, 1.6)))**2, 0, 1); iy = (Y+int(cy)) % N; ix = (X+int(cx)) % N; z = q/n; t = r.random()
        M = m > .25; h[iy[M], ix[M]] = (.35+.65*z)*m[M]+.2; tone[iy[M], ix[M]] = t
    return h, tone
G = []; Gn = []
h, t = strokes(5200, 17, 2.6, 1, -1.35); G.append(ramp(.20+.38*h+.25*t+.35*(noise(4, 40)-.5), ['3c6b1e', '4f8a26', '6aa832', '8cc63f', 'a6d654'])); Gn.append(normal(nd.gaussian_filter(h, 1, mode='wrap'), 1.6))
d1, d2, v = voro(22, 41); p = sm(.05, .35, d2-d1)*(v > .55); nz = noise(5, 42, 6); G.append(ramp(.2+.5*nz+.25*p*v, ['6b4526', '7f5531', '966a3f', 'b08455', 'c49a68'])); Gn.append(normal(nz+.4*p, 2.6))
rp = np.sin((yy*14+.5*noise(3, 43)*3)*np.pi*2)*.5+.5; nz = noise(6, 44, 6); G.append(ramp(.3+.3*nz+.25*rp, ['d9b777', 'e6c98c', 'f0d9a3', 'f8e7bd'])); Gn.append(normal(.5*rp+.4*nz, 1.5))
d1, d2, v = voro(9, 45); d3, d4, v2 = voro(20, 46); st = noise(3, 47, 5, (6, 1)); G.append(ramp(.15+.35*v+.2*v2+.3*sm(0, .2, d2-d1)+.2*(st-.5), ['5d5a5c', '75716f', '8e8983', 'a69f95', 'beb6a8'])); Gn.append(normal(sm(0, .3, d2-d1)*(.5+.5*v)+.35*sm(0, .25, d4-d3), 3.4))
nz = noise(4, 48, 6); G.append(ramp(.4+.6*nz, ['c9dcf0', 'dfeaf7', 'f3f8fd', 'ffffff'])); Gn.append(normal(nz, 1.6))
nz = noise(70, 49, 2); n2 = noise(4, 50, 5); G.append(ramp(.3+.3*nz+.3*n2, ['44484f', '4f545b', '5c6169', '6b7078'])); Gn.append(normal(nz, 1.4))
strip(G).save(out+'ground_a.webp', quality=88, method=4); strip(Gn).save(out+'ground_n.webp', quality=86, method=4)
# ---- particle atlas 4x4 of 128px, white + alpha
P = 128; Y, X = np.mgrid[0:P, 0:P]/(P-1)*2-1; R = np.hypot(X, Y); T = np.arctan2(Y, X); atlas = np.zeros((4*P, 4*P, 4), np.uint8)
def cell(i, a, l=1.0):
    a = np.clip(a, 0, 1)*np.clip((1-np.maximum(np.abs(X), np.abs(Y)))*12, 0, 1); l = np.clip(l*np.ones_like(a), 0, 1); r, c = divmod(i, 4); atlas[r*P:r*P+P, c*P:c*P+P] = (np.dstack([l, l, l, a])*255).astype(np.uint8)
sub = lambda f, s: noise(f, s, 5)[::4, ::4]
cell(0, np.exp(-R**2*5)*(1-sm(.7, 1, R)))
for q in range(3): nz = sub(3, 60+q); b = 1-sm(.35, .85, R+(nz-.5)*1.1); cell(1+q, b*.95, .72+.5*(nz-.5)+.25*(-Y))                 # smoke puffs (lit from above)
cell(4, np.exp(-(np.abs(Y)*9)**2)*np.exp(-(X*1.6)**2)*(1-sm(.8, 1, R)))                                                             # spark streak
cell(5, np.clip(np.exp(-((R-.7)/.07)**2)+.25*np.exp(-((R-.6)/.15)**2), 0, 1))                                                        # ring
star = np.exp(-R*3.2)*(.35+.65*np.abs(np.cos(T*3+.4))**6)*1.8; cell(6, star*(1-sm(.75, 1, R)))                                       # muzzle star
star = np.exp(-R*2.6)*(.3+.7*np.abs(np.cos(T*2))**14)*2; cell(7, star*(1-sm(.75, 1, R)))                                             # glint
cell(8, (np.abs(Y) < .55*np.sqrt(np.clip(1-X**2, 0, 1))*(1-.4*X)).astype(float), .8+.2*(np.abs(Y) > .05))                            # leaf
cell(9, ((np.abs(X) < .75) & (np.abs(Y) < .28)).astype(float), .75+.4*(noise(3, 70, 4, (12, 1))[::4, ::4]-.5))                        # splinter
v = voro(5, 71)[2][::4, ::4]; cell(10, 1-sm(.5, .62, R+(v-.5)*.5), .6+.4*v)                                                          # rock chip
cell(11, (1-sm(.3, .36, R))+np.exp(-((R-.5)/.05)**2)*.7)                                                                             # bubble / droplet
cr = np.minimum.reduce([np.abs(np.sin(T*k+p))*R*3+R*.35 for k, p in ((1.5, .3), (2.5, 1.2), (3.5, 2))]); cell(12, np.clip(1-sm(.08, .2, R), 0, 1)+(1-sm(.05, .22, cr))*(1-sm(.4, .8, R))*.8, .1)   # bullet hole
cell(13, np.exp(-((np.abs(X)+np.abs(Y))*2.4)**2)+np.exp(-(np.minimum(np.abs(X), np.abs(Y))*16)**2)*np.exp(-R*2.4))                    # sparkle
nz = sub(5, 72); cell(14, 1-sm(.3, .8, R+(nz-.5)*1.6), 1)                                                                            # fire lick
cell(15, 1-sm(.8, .9, R))
Image.fromarray(atlas, 'RGBA').save(out+'particles.png', optimize=True)
