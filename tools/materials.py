# Paints the game's own weathered wood, brick and sheet metal for custom/. Everything is drawn here from scratch.
# One picture covers one wall (4 m x 3.2 m) and repeats without a seam. Run from the folder of the game. Needs numpy and Pillow.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1024, 820
rng = np.random.default_rng(7)

def noise(sx, sy):
    """soft noise in -1..1 with blobs about sx x sy pixels, repeating at the edges"""
    nx, ny = max(2, round(W / sx)), max(2, round(H / sy))
    g = rng.random((ny, nx)).astype(np.float32)
    big = Image.fromarray((np.tile(g, (3, 3)) * 255).astype(np.uint8)).resize((W * 3, H * 3), Image.BICUBIC)
    return np.asarray(big.crop((W, H, W * 2, H * 2)), np.float32) / 127.5 - 1

def rough(mask, amount, size):   # ragged outline: every pixel looks up the mask a little beside itself
    yy, xx = np.mgrid[0:H, 0:W]
    return mask[(yy + (noise(size, size) * amount).astype(int)) % H, (xx + (noise(size, size) * amount).astype(int)) % W]

def rect(x, y, w, h):
    yy, xx = np.mgrid[0:H, 0:W]
    return (((xx - x) % W < w) & ((yy - y) % H < h)).astype(np.float32)

def mix(img, col, a): return img * (1 - a[..., None]) + np.array(col, np.float32) * a[..., None]
def blur(a, r): return np.asarray(Image.fromarray((np.tile(a, (3, 3)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)).crop((W, H, W * 2, H * 2)), np.float32) / 255

def lay(img, m, paint, bevel=5, depth=26):
    """puts one board, brick or sheet on the picture: a soft shadow below, light on the upper edge, dark on the lower"""
    img *= 1 - (blur(np.roll(m, (6, 4), (0, 1)), 5) * (1 - m) * .45)[..., None]
    hi = blur(np.clip(m - np.roll(m, bevel, 0), 0, 1), 1.5); lo = blur(np.clip(m - np.roll(m, -bevel, 0), 0, 1), 2)
    face = paint + (hi * depth - lo * depth * 1.3)[..., None]
    return img * (1 - m[..., None]) + face * m[..., None]

def flat(col): return np.ones((H, W, 3), np.float32) * np.array(col, np.float32)
def finish(img, name):
    img = img + (noise(70, 60) * 9 + noise(14, 12) * 5 + noise(3, 3) * 4)[..., None]
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(f'custom/{name}.png', optimize=True)

def wood():
    img = flat((54, 42, 34)); n = 6; h = H / n
    tones = [(142, 112, 86), (158, 126, 94), (128, 101, 80), (170, 138, 102), (136, 115, 96)]
    for row in range(n):
        x = int(rng.integers(W)); left = W
        while left > 0:
            w = left if left < 640 else int(rng.integers(340, 580)); y = int(row * h) + 3
            m = rough(rect(x, y, w - 6, int(h) - 6), 5, 22)
            p = flat(tones[rng.integers(len(tones))])
            p += (noise(260, 7) * 20 + noise(90, 3) * 13 + noise(180, 40) * 10)[..., None]     # grain along the board
            p = mix(p, (74, 52, 38), np.clip((noise(170, 5) - .42) * 2.6, 0, .8))               # dark cracks
            p = mix(p, (205, 180, 145), np.clip((noise(130, 4) - .5) * 2.2, 0, .55))            # worn light streaks
            img = lay(img, m, p)
            d = Image.new('L', (W * 3, H * 3)); g = ImageDraw.Draw(d)
            for nx in (x + 24, x + w - 32):
                for ny in (y + h * .28, y + h * .68): g.ellipse([nx % W + W - 6, ny + H - 6, nx % W + W + 6, ny + H + 6], fill=255)
            img = mix(img, (62, 54, 50), np.asarray(d.crop((W, H, W * 2, H * 2)), np.float32) / 255)
            x += w; left -= w
    finish(img, 'wood')

def brick():
    img = flat((168, 158, 144)) + (noise(9, 9) * 16)[..., None]; rows, cols = 8, 4; h, w = H / rows, W / cols
    tones = [(142, 84, 66), (156, 96, 72), (126, 76, 64), (164, 108, 80), (132, 90, 76)]
    for r in range(rows):
        for c in range(cols):
            x, y = int(c * w + (r % 2) * w / 2) + 6, int(r * h) + 6
            m = rough(rect(x, y, int(w) - 12, int(h) - 11), 6, 16)
            p = flat(tones[rng.integers(len(tones))]) + (noise(90, 40) * 15 + noise(22, 16) * 9)[..., None]
            p = mix(p, (84, 52, 44), np.clip((noise(11, 8) - .72) * 3, 0, .6))                   # pits
            p = mix(p, (196, 172, 150), np.clip((noise(60, 22) - .55) * 1.4, 0, .4))            # dusty wear
            img = lay(img, m, p, 6, 30)
    finish(img, 'brick')

def metal():
    img = flat((66, 70, 76))
    sheets = [(0, 0, 410, 280, (128, 142, 154), False), (392, 0, 350, 260, (146, 150, 142), True), (724, 0, 318, 290, (156, 138, 108), False),
              (0, 264, 300, 320, (118, 134, 124), True), (282, 246, 480, 330, (138, 150, 162), False), (744, 274, 298, 310, (134, 130, 140), False),
              (0, 566, 540, 264, (146, 140, 132), False), (522, 560, 260, 270, (112, 130, 148), False), (764, 566, 278, 264, (142, 150, 154), True)]
    for x, y, w, h, col, ribbed in sheets:
        m = rough(rect(x, y, w, h), 9, 34)
        p = flat(col) + (noise(220, 120) * 16 + noise(50, 140) * 9)[..., None]
        if ribbed: p += (np.sin((np.arange(W) - x) / 44 * 2 * np.pi) * 24)[None, :, None]
        p = mix(p, (176, 176, 170), np.clip((noise(60, 46) * .8 + noise(14, 12) * .35 - .55) * 4, 0, .6))                  # paint worn off
        inner = blur(rect(x + 34, y + 34, w - 68, h - 68), 22)
        rust = np.clip((noise(60, 46) * .7 + noise(16, 14) * .35 + (1 - inner) * .85 - .72) * 3.2, 0, 1)   # creeps in from the edges
        run = np.clip((noise(9, 150) - .35) * 2, 0, 1) * np.clip(1 - ((np.arange(H) - y) % H) / (h * .7), 0, 1)[:, None]
        p = mix(p, (132, 86, 56), np.clip(rust + run * .7, 0, .92)); p = mix(p, (86, 54, 40), np.clip(rust - .65, 0, 1))
        p = mix(p, (214, 220, 224), np.clip((noise(46, 3) - .8) * 3, 0, .4))                    # scratches
        img = lay(img, m, p, 4, 34)
        d = Image.new('L', (W * 3, H * 3)); g = ImageDraw.Draw(d)
        for bx in (x + 26, x + w - 26):
            for by in (y + 26, y + h // 2, y + h - 26): g.ellipse([bx % W + W - 8, by % H + H - 8, bx % W + W + 8, by % H + H + 8], fill=255)
        dot = np.asarray(d.crop((W, H, W * 2, H * 2)), np.float32) / 255
        img = lay(img, dot, img + 14, 3, 60)
    finish(img, 'metal')

wood(); brick(); metal()
