# Random and photo-seeded palette explorer, how the app's colours were picked (ADR-030). Writes
# candidates.json and sheet.png next to where it runs. Put some photos in src/*.jpg first (I used ten
# Perth photos from Wikimedia Commons), then:
#   uv run --with numpy --with pillow python palettes.py 721069
# The seed makes it repeatable. Sky pool is palette 12 and Pink Lake neon is palette 42 of seed 721069.
import json, random, sys, glob, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SEED = int(sys.argv[1]) if len(sys.argv) > 1 else random.SystemRandom().randrange(10**6)
rng = np.random.default_rng(SEED)
print('seed', SEED)

# --- OKLab helpers ---
def srgb_to_lin(c): c = np.asarray(c, float); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lin_to_srgb(c): c = np.asarray(c, float); return np.where(c <= 0.0031308, 12.92 * c, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
def rgb_to_oklab(rgb): return (M2 @ np.cbrt(M1 @ srgb_to_lin(rgb).T)).T
def oklab_to_rgb(lab):
    lms = np.linalg.solve(M2, np.asarray(lab, float).T) ** 3
    return lin_to_srgb(np.linalg.solve(M1, lms).T)
def lch(L, C, h):
    return np.array([L, C * np.cos(np.radians(h)), C * np.sin(np.radians(h))])
def in_gamut(rgb): return np.all(rgb >= -1e-4) and np.all(rgb <= 1 + 1e-4)
def fit(L, C, h):
    while C > 0:
        rgb = oklab_to_rgb(lch(L, C, h))
        if in_gamut(rgb): return np.clip(rgb, 0, 1)
        C -= 0.005
    return np.clip(oklab_to_rgb(lch(L, 0, h)), 0, 1)
def hexof(rgb): return '#%02X%02X%02X' % tuple(int(round(v * 255)) for v in np.clip(rgb, 0, 1))
def rgbof(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def lum(rgb): l = srgb_to_lin(rgb); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
def contrast(a, b): la, lb = sorted([lum(a), lum(b)], reverse=True); return (la + 0.05) / (lb + 0.05)
def de(a, b): return float(np.linalg.norm(rgb_to_oklab(a) - rgb_to_oklab(b))) * 100

# The looks that read as AI-made, plus our own first mockups and the current app.
DEFAULT_PAIRS = [('#F4F1EA', '#D97757'), ('#F4F1EA', '#2F5D46'), ('#0B0B0B', '#C6FF00'), ('#111111', '#FF4F1F'),
                 ('#3B2C85', '#FFB000'), ('#FFFFFF', '#7B5CD6'), ('#FFFFFF', '#00A3A1'), ('#14201C', '#FFB000'),
                 ('#0F172A', '#38BDF8'), ('#FFFFFF', '#2563EB'), ('#18181B', '#A78BFA'), ('#F6F1E7', '#1F4D3A')]
def near_default(bg, primary):
    return any(de(bg, rgbof(b)) < 9 and de(primary, rgbof(p)) < 14 for b, p in DEFAULT_PAIRS)

def roles_ok(p):
    bg, ink, pri, sec, acc = (rgbof(p[k]) for k in ('bg', 'ink', 'primary', 'secondary', 'accent'))
    on = rgbof(p['onPrimary'])
    return (contrast(bg, ink) >= 7 and contrast(pri, on) >= 4.5 and contrast(pri, bg) >= 1.6
            and de(pri, sec) > 18 and de(pri, acc) > 18 and de(sec, acc) > 14 and not near_default(bg, pri))

def finish(bg, ink, pri, sec, acc, origin):
    on = '#FFFFFF' if contrast(pri, rgbof('#FFFFFF')) >= contrast(pri, rgbof(hexof(ink))) else hexof(ink)
    return dict(bg=hexof(bg), ink=hexof(ink), primary=hexof(pri), onPrimary=on, secondary=hexof(sec), accent=hexof(acc), origin=origin)

HARMONIES = {'analogous': [0, 30, -35], 'complement': [0, 180, 25], 'triad': [0, 120, 240], 'split': [0, 150, 210], 'tetrad': [0, 90, 180], 'wild': None}
def random_palette():
    h0 = rng.uniform(0, 360)
    name = rng.choice(list(HARMONIES))
    offs = HARMONIES[name] or list(rng.uniform(0, 360, 3))
    dark = rng.random() < 0.3
    if dark:
        bg = fit(rng.uniform(0.17, 0.27), rng.uniform(0.02, 0.09), h0 + offs[1])
        ink = fit(rng.uniform(0.94, 0.98), rng.uniform(0, 0.03), h0)
    else:
        tinted = rng.random() < 0.55
        bg = fit(rng.uniform(0.9, 0.985) if tinted else 0.99, rng.uniform(0.02, 0.07) if tinted else 0.005, h0 + rng.choice(offs))
        ink = fit(rng.uniform(0.17, 0.27), rng.uniform(0.02, 0.08), h0 + offs[1])
    pri = fit(rng.uniform(0.45, 0.78), rng.uniform(0.12, 0.3), h0)
    sec = fit(rng.uniform(0.5, 0.88), rng.uniform(0.08, 0.25), h0 + offs[1])
    acc = fit(rng.uniform(0.55, 0.9), rng.uniform(0.12, 0.3), h0 + offs[2])
    return finish(bg, ink, pri, sec, acc, f'random {name}, hue {h0:.0f}' + (', dark' if dark else ''))

def kmeans(X, k, iters=25):
    C = X[rng.choice(len(X), k, replace=False)]
    for _ in range(iters):
        lab = np.argmin(((X[:, None] - C[None]) ** 2).sum(-1), 1)
        C = np.array([X[lab == i].mean(0) if np.any(lab == i) else C[i] for i in range(k)])
    counts = np.bincount(lab, minlength=k)
    return C, counts

def photo_palettes(path, n=6):
    im = np.asarray(Image.open(path).convert('RGB').resize((320, 240))) / 255
    px = im.reshape(-1, 3)[rng.choice(320 * 240, 4000, replace=False)]
    lab = rgb_to_oklab(px)
    C, counts = kmeans(lab, 7)
    out = []
    name = os.path.basename(path)[:-4]
    for _ in range(n):
        order = rng.permutation(len(C))
        chroma = np.hypot(C[:, 1], C[:, 2])
        hues = np.degrees(np.arctan2(C[:, 2], C[:, 1]))
        vivid = [i for i in np.argsort(-chroma) if chroma[i] > 0.04] or list(np.argsort(-chroma))
        pick = list(rng.choice(vivid, size=min(3, len(vivid)), replace=False))
        while len(pick) < 3: pick.append(order[len(pick)])
        p0, s0, a0 = pick
        boost = lambda i, L: fit(L, max(chroma[i] * rng.uniform(1.1, 1.8), 0.06), hues[i])
        dark = rng.random() < 0.3
        base = order[0]
        if dark:
            bg = fit(rng.uniform(0.17, 0.26), min(chroma[base], 0.08), hues[base]); ink = fit(0.96, 0.015, hues[base])
        else:
            bg = fit(rng.uniform(0.9, 0.98), min(chroma[base] * 0.6, 0.06), hues[base]); ink = fit(rng.uniform(0.17, 0.25), min(chroma[p0], 0.07), hues[p0])
        out.append(finish(bg, ink, boost(p0, rng.uniform(0.48, 0.72)), boost(s0, rng.uniform(0.55, 0.85)), boost(a0, rng.uniform(0.6, 0.9)), f'photo {name}' + (', dark' if dark else '')))
    return out

cands = [random_palette() for _ in range(900)]
for f in sorted(glob.glob('src/*.jpg')):
    for _ in range(6): cands += photo_palettes(f)
ok = [c for c in cands if roles_ok(c)]
print(len(cands), 'made,', len(ok), 'passed contrast and the not-a-default check')

# Keep a spread: greedy farthest-point on the primary + bg colours.
feat = lambda c: np.concatenate([rgb_to_oklab(rgbof(c['primary'])) * 2, rgb_to_oklab(rgbof(c['bg'])), rgb_to_oklab(rgbof(c['accent']))])
F = np.array([feat(c) for c in ok])
chosen = [int(rng.integers(len(ok)))]
while len(chosen) < 60:
    d = np.min(np.linalg.norm(F[:, None] - F[chosen][None], axis=-1), axis=1)
    chosen.append(int(np.argmax(d)))
pick = [ok[i] for i in chosen]
for i, c in enumerate(pick): c['id'] = f'{SEED}-{i:02d}'
json.dump(pick, open('candidates.json', 'w'), indent=1)

W, H, cols = 300, 150, 6
sheet = Image.new('RGB', (W * cols, H * ((len(pick) + cols - 1) // cols)), 'white')
d = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 15); small = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 11)
except Exception: font = small = ImageFont.load_default()
for i, c in enumerate(pick):
    x, y = (i % cols) * W, (i // cols) * H
    d.rectangle([x, y, x + W - 4, y + H - 4], fill=c['bg'])
    d.rectangle([x + 10, y + 38, x + 150, y + 96], fill=c['primary'])
    d.text((x + 18, y + 58), 'Let\'s go', fill=c['onPrimary'], font=font)
    d.rectangle([x + 158, y + 38, x + 220, y + 96], fill=c['secondary'])
    d.rectangle([x + 228, y + 38, x + 286, y + 96], fill=c['accent'])
    d.text((x + 10, y + 10), f"{i:02d} Out and About", fill=c['ink'], font=font)
    d.text((x + 10, y + 108), c['origin'][:44], fill=c['ink'], font=small)
sheet.save('sheet.png')
print('wrote', len(pick))
