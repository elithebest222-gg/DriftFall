"""Small numpy synthesiser used by build_sounds.py and build_music.py. Everything is generated from oscillators and noise: no recordings go in."""
import subprocess, os, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
SR = 44100
class Wave(np.ndarray):
    """a sound that can be added to a longer or shorter one"""
    def __add__(self, o):
        if getattr(o, 'ndim', 0) == 1 and self.ndim == 1 and len(o) != len(self): n = max(len(o), len(self)); y = np.zeros(n); y[:len(self)] += np.asarray(self); y[:len(o)] += np.asarray(o); return y.view(Wave)
        return np.asarray(self).__add__(np.asarray(o)).view(Wave)
    __radd__ = __add__
wave = lambda x: np.asarray(x).view(Wave)
def T(d): return np.arange(int(SR*d))/SR
def note(n): return 440*2**((n-69)/12)
def fit(*L):
    n = max(len(x) for x in L); y = np.zeros(n)
    for x in L: y[:len(x)] += np.asarray(x)
    return wave(y)
def at(x, t): return wave(np.concatenate([np.zeros(int(SR*t)), np.asarray(x)]))
def norm(x, k=.92): return x/(np.abs(x).max()+1e-9)*k
def rms(x): return float(np.sqrt(np.mean(x**2)))
def band(x, lo=None, hi=None, o=2):
    if lo: x = sosfilt(butter(o, lo/(SR/2), 'highpass', output='sos'), x)
    if hi and hi < SR/2*.98: x = sosfilt(butter(o, hi/(SR/2), 'lowpass', output='sos'), x)
    return wave(x)
def noise(d, lo=None, hi=None, seed=0, o=2): return band(np.random.default_rng(seed).standard_normal(int(SR*d)), lo, hi, o)
def exp(d, k): return wave(np.exp(-T(d)*k))
def drive(x, k): return np.tanh(x*k)/np.tanh(k)
def fat(x, k, ms=60):
    """limits the first click so that the body behind it is as loud: this is what makes a shot sound big"""
    n = int(SR*ms/1000); return np.tanh(x/(rms(x[:n])*1.35+1e-9)*k)
def env(d, a=.005, r=.05):
    n = int(SR*d); e = np.ones(n); i, j = max(1, int(SR*a)), max(1, int(SR*r)); i, j = min(i, n), min(j, n); e[:i] *= np.linspace(0, 1, i); e[-j:] *= np.linspace(1, 0, j); return e
def fade(x, r=.02): n, j = len(x), min(len(x), int(SR*r)); e = np.ones(n); e[n-j:] = np.linspace(1, 0, j); return x*(e if x.ndim == 1 else e[:, None])
def sweep(d, f0, f1, k, fall): t = T(d); return wave(np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-t*k))/SR)*np.exp(-t*fall))
def modes(d, F, decay, seed=0, spread=.35):
    """struck metal or glass: many decaying partials"""
    r = np.random.default_rng(seed); t = T(d); y = np.zeros(len(t))
    for i, f in enumerate(F): y += np.sin(2*np.pi*f*t+r.uniform(0, 6.28))*np.exp(-t*decay*(1+r.uniform(-spread, spread)+i*.12))*(1/(1+i*.35))
    return wave(y)
def saw(f, d, det=0., n=1, seed=0, vib=0., bend=0.):
    """band-limited enough: naive saw with a polyblep corner"""
    r = np.random.default_rng(seed); t = T(d); y = np.zeros(len(t))
    for i in range(n):
        c = (i-(n-1)/2)/max(1, (n-1)/2) if n > 1 else 0; fr = f*2**(c*det/1200)*(1+vib*np.sin(2*np.pi*5.2*t+i)*np.minimum(1, t*4))*2**(bend*np.exp(-t*30)/12); dt = fr/SR; p = (r.uniform(0, 1)+np.cumsum(dt)) % 1; s = 2*p-1
        a = p < dt; s = s-np.where(a, 2*p/dt-(p/dt)**2-1, 0); b = p > 1-dt; q = (p-1)/dt; s = s-np.where(b, q*q+2*q+1, 0); y += s
    return wave(y/n**.5)
def lpenv(x, lo, hi, e): return band(x, None, lo)*(1-e)+band(x, None, hi)*e
def ir(d=1.6, k=3.6, lo=180, hi=6000, seed=5, pre=.012):
    y = np.stack([noise(d, lo, hi, seed+i)*np.exp(-T(d)*k) for i in (0, 1)], 1); y = np.concatenate([np.zeros((int(SR*pre), 2)), y]); return y/np.sqrt((y**2).sum(0))
def reverb(x, R, wet=.25):
    if x.ndim == 1: x = np.stack([x, x], 1)
    w = np.stack([fftconvolve(x[:, i], R[:, i]) for i in (0, 1)], 1); y = np.zeros_like(w); y[:len(x)] = x; return y+wet*w
def enc(x, path, br='96k'):
    x = np.asarray(x, np.float32); x = x if x.ndim == 2 else x[:, None]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', br, path], input=x.tobytes(), check=True)
