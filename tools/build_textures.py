"""Procedural particle atlas (original). usage: build_textures.py <outdir>  writes particles.png"""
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
