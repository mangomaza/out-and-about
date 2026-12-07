# Traces a picture to the eight scene colours as an SVG with class names, like src/scenes. It's how
# the restaurant, market, public art, zoo and aquarium scenes were made (ADR-034):
#   uv run --with vtracer --with pillow --with numpy python -I docs/brand/trace-scene.py <in.png> <out.svg>
# That writes the day file, plus a <out>-quantised.png to check the colours against, which doesn't
# get committed. The night file is the same paths with the night <style> from DESIGN.md swapped in.
import sys, re, io
import numpy as np
from PIL import Image, ImageFilter
import vtracer

PALETTE = {'sky':'#B5EAF5','sun':'#F9694F','leaf':'#0492A7','grass':'#7ED3E2','earth':'#F7A58F','water':'#3AA6CF','sand':'#FFFFFF','ink':'#220E0A'}
NAMES = list(PALETTE)
RGB = np.array([[int(h[i:i+2],16) for i in (1,3,5)] for h in PALETTE.values()], float)

def quantise(img, width):
    img = img.convert('RGB')
    img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    px = np.asarray(img, float)
    dist = ((px[:, :, None, :] - RGB[None, None]) ** 2).sum(-1)
    idx = dist.argmin(-1).astype(np.uint8)
    # A mode filter clears the speckles that anti-aliasing leaves between two colours
    lab = Image.fromarray(idx, 'L').filter(ImageFilter.ModeFilter(5))
    idx = np.asarray(lab)
    return Image.fromarray(RGB[idx].astype(np.uint8), 'RGB')

def trace(src, out, width=720):
    q = quantise(Image.open(src), width)
    buf = io.BytesIO(); q.save(buf, 'PNG')
    config = vtracer.Config(clustering='color-cluster', hierarchical='stacked', mode='spline', filter_speckle=12,
        color_precision=8, layer_difference=8, corner_threshold=60, length_threshold=4.0, max_iterations=10,
        splice_threshold=45, path_precision=0)
    svg = vtracer.convert_bytes(buf.getvalue(), config, 'png')
    def cls(m):
        h = m.group(1)
        c = np.array([int(h[i:i+2],16) for i in (1,3,5)], float)
        return f'class="{NAMES[int(((RGB - c) ** 2).sum(1).argmin())]}"'
    paths = re.findall(r'<path[^>]*/>', svg)
    body = []
    for p in paths:
        p = re.sub(r'fill="(#[0-9A-Fa-f]{6})"', cls, p)
        t = re.search(r'transform="translate\(([-\d.]+),([-\d.]+)\)"', p)
        d = re.search(r' d="([^"]+)"', p).group(1).strip()
        c = re.search(r'class="(\w+)"', p).group(1)
        if t and (t.group(1), t.group(2)) != ('0', '0'):
            body.append(f'<path class="{c}" transform="translate({t.group(1)},{t.group(2)})" d="{d}"/>')
        else:
            body.append(f'<path class="{c}" d="{d}"/>')
    style = '<style>' + ''.join(f'.{k}{{fill:{v}}}' for k, v in PALETTE.items()) + '</style>'
    w, h = q.size
    open(out, 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">\n{style}\n' + '\n'.join(body) + '\n</svg>\n')
    q.save(out.replace('.svg', '-quantised.png'))

if __name__ == '__main__':
    trace(sys.argv[1], sys.argv[2])
