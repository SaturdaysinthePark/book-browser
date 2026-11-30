"""Drawing core for the BookJumpr cartoon: every line is a filled, variable-width ink polygon.

D      a drawing: fills and inks collected as SVG paths, rasterised with cairosvg
Part   a rasterised drawing with mip levels, blitted with one affine transform
"""
import math, random, contextlib
import numpy as np
from PIL import Image
import cairosvg

INK = '#170b08'
FINE = '#4d140a'


def catmull(pts, n=8, closed=False):
    P = [np.array(p, float) for p in pts]
    P = [P[-1]] + P + [P[0], P[1]] if closed else [P[0]] + P + [P[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(out[0] if closed else P[-2])
    return np.array(out)


def _d(arr, close=True):
    return 'M' + ' L'.join('%.1f,%.1f' % (x, y) for x, y in arr) + ('Z' if close else '')


def ink_path(pts, w=4.0, seed=0, closed=False, taper=(1, 1), wob=0.35, press=0.25, smooth=True):
    """Point list -> filled polygon: Catmull-Rom, pressure swell, tapered ends, slight wobble."""
    rng = random.Random(seed)
    if closed:
        taper = (0, 0)
        if not smooth:
            pts = list(pts) + [pts[0]]
    c = catmull(pts, closed=closed) if smooth and len(pts) > 2 else np.array(
        [np.array(pts[i], float) + (np.array(pts[i + 1], float) - np.array(pts[i], float)) * k / 6
         for i in range(len(pts) - 1) for k in range(6)] + [np.array(pts[-1], float)])
    seg = np.hypot(*np.diff(c, axis=0).T)
    d = np.r_[0, np.cumsum(seg)]
    L = d[-1] or 1.0
    t = d / L
    tan = np.gradient(c, axis=0)
    nrm = np.c_[-tan[:, 1], tan[:, 0]]
    nrm /= (np.hypot(*nrm.T)[:, None] + 1e-9)
    k = max(3, int(L / 45) + 2)
    xs = np.linspace(0, 1, k)
    wn = np.interp(t, xs, [rng.uniform(-1, 1) for _ in range(k)])
    pn = np.interp(t, xs, [rng.uniform(-1, 1) for _ in range(k)])
    c = c + nrm * (wn * wob)[:, None]
    width = w * (1 - press + press * np.sin(np.pi * t) ** 0.7) * (1 + 0.22 * pn)
    tl = min(L * 0.38, 9 * w) + 1e-6
    if taper[0]:
        width = width * np.clip(d / tl, 0, 1) ** 0.75
    if taper[1]:
        width = width * np.clip((L - d) / tl, 0, 1) ** 0.75
    a = c + nrm * (width / 2)[:, None]
    b = c - nrm * (width / 2)[:, None]
    return _d(np.r_[a, b[::-1]])


def ell(cx, cy, rx, ry, n=12, rot=0.0, a0=0.0, a1=360.0):
    full = abs(a1 - a0) >= 360
    m = n if full else n + 1
    r = math.radians(rot)
    out = []
    for i in range(m):
        a = math.radians(a0 + (a1 - a0) * i / n)
        x, y = rx * math.cos(a), ry * math.sin(a)
        out.append((cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r)))
    return out


class D:
    """A drawing in local coordinates; (ox, oy) is where local (0,0) sits on the canvas."""

    def __init__(s, w, h, ox=0, oy=0, seed=0):
        s.w, s.h, s.ox, s.oy = w, h, ox, oy
        s.f, s.i, s.defs = [], [], []
        s._clip, s._seed, s._n = None, seed * 7919, 0

    def _sd(s, seed, pts=None):
        # stable: the same geometry always gets the same wobble, whatever was drawn before it
        if seed is None:
            seed = (hash(tuple((int(x) // 3, int(y) // 3) for x, y in pts)) & 0xfffff) if pts is not None else 0
        return s._seed + 100000 + seed

    def _add(s, layer, el):
        if s._clip:
            el = '<g clip-path="url(#%s)">%s</g>' % (s._clip, el)
        (s.f if layer == 'f' else s.i).append(el)

    def _outline(s, pts, smooth, jit, seed):
        rng = random.Random(seed)
        if smooth:
            q = [(x + rng.uniform(-jit, jit), y + rng.uniform(-jit, jit)) for x, y in pts]
            return catmull(q, closed=True)[:-1]
        q = []
        for i, (x, y) in enumerate(pts):
            x2, y2 = pts[(i + 1) % len(pts)]
            q.append((x + rng.uniform(-jit, jit), y + rng.uniform(-jit, jit)))
            if math.hypot(x2 - x, y2 - y) > 90:
                q.append(((x + x2) / 2 + rng.uniform(-jit, jit), (y + y2) / 2 + rng.uniform(-jit, jit)))
        return np.array(q)

    def fill(s, pts, color, smooth=True, jit=0.35, seed=None, op=1.0, layer='f'):
        arr = s._outline(pts, smooth, jit, s._sd(seed, pts))
        s._add(layer, '<path d="%s" fill="%s"%s/>' % (_d(arr), color, '' if op >= 1 else ' fill-opacity="%.2f"' % op))

    def line(s, pts, w=4.0, color=INK, seed=None, op=1.0, layer='i', **k):
        s._add(layer, '<path d="%s" fill="%s"%s/>' % (
            ink_path(pts, w, s._sd(seed, pts), **k), color, '' if op >= 1 else ' fill-opacity="%.2f"' % op))

    def shape(s, pts, color, w=4.0, smooth=True, seed=None, ink=INK, jit=0.35):
        sd = s._sd(seed, pts) - s._seed - 100000
        s.fill(pts, color, smooth, jit, seed=sd)
        s.line(pts, w, ink, seed=sd, closed=True, smooth=smooth, press=0.18)

    def rect(s, x, y, w, h, color, **k):
        s.fill([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], color, smooth=False, **k)

    def box(s, x, y, w, h, color, lw=4.0, **k):
        s.shape([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], color, lw, smooth=False, **k)

    def dot(s, x, y, r, color=INK, op=1.0, layer='i'):
        s.fill(ell(x, y, r, r, 7), color, jit=r * 0.12, op=op, layer=layer)

    @contextlib.contextmanager
    def clip(s, pts, smooth=True):
        cid = 'c%d' % len(s.defs)
        arr = catmull(pts, closed=True)[:-1] if smooth else np.array(pts, float)
        s.defs.append('<clipPath id="%s"><path d="%s"/></clipPath>' % (cid, _d(arr)))
        prev, s._clip = s._clip, cid
        try:
            yield
        finally:
            s._clip = prev

    def text(s, x, y, txt, size, color=INK, family='Caladea', weight='bold', anchor='middle', rot=0.0,
             style='normal', ls=0.0, layer='i'):
        txt = txt.replace('&', '&amp;').replace('<', '&lt;')
        s._add(layer, '<text x="%.1f" y="%.1f" font-family="%s" font-weight="%s" font-style="%s" font-size="%.1f" '
                      'fill="%s" text-anchor="%s" letter-spacing="%.2f" transform="rotate(%.2f %.1f %.1f)">%s</text>'
               % (x, y, family, weight, style, size, color, anchor, ls, rot, x, y, txt))

    # textures ---------------------------------------------------------------
    def ticks(s, x, y, w, h, n, seed, ln=(5, 11), ang=0.0, spread=25.0, lw=2.2, color=FINE, op=0.7):
        rng = random.Random(s._seed + 500000 + seed)
        for i in range(n):
            px, py = x + rng.random() * w, y + rng.random() * h
            a = math.radians(ang + rng.uniform(-spread, spread))
            l = rng.uniform(*ln)
            s.line([(px, py), (px + l * math.cos(a), py + l * math.sin(a))], lw, color, seed=900000 + seed * 977 + i,
                   op=op, smooth=False, wob=0.2)

    def dots(s, x, y, w, h, n, seed, r=(1.0, 2.0), color=FINE, op=0.6):
        rng = random.Random(s._seed + 600000 + seed)
        for i in range(n):
            s.dot(x + rng.random() * w, y + rng.random() * h, rng.uniform(*r), color, op)

    def dash_rows(s, x, y, w, h, rows, seed, lw=3.0, color=INK, op=0.85, gap=(8, 16), dash=(14, 46)):
        rng = random.Random(s._seed + 700000 + seed)
        for r in range(rows):
            yy = y + h * (r + 0.5) / rows
            px = x + (rng.uniform(20, 50) if rng.random() < 0.15 else 0)
            end = x + w - (rng.uniform(40, w * 0.5) if rng.random() < 0.18 else 0)
            i = 0
            while px < end - 10:
                l = min(rng.uniform(*dash), end - px)
                s.line([(px, yy + rng.uniform(-1, 1)), (px + l, yy + rng.uniform(-1, 1))], lw, color,
                       seed=800000 + seed * 131 + r * 53 + i, op=op, smooth=False, wob=0.3)
                px += l + rng.uniform(*gap)
                i += 1

    def crack(s, x, y, ang, length, seed, lw=2.2, depth=2):
        rng = random.Random(s._seed + 300000 + seed)
        pts, a = [(x, y)], ang
        for i in range(4):
            a += rng.uniform(-35, 35)
            px, py = pts[-1]
            pts.append((px + length / 4 * math.cos(math.radians(a)), py + length / 4 * math.sin(math.radians(a))))
        s.line(pts, lw, FINE, seed=300000 + seed, op=0.8, smooth=False)
        if depth:
            bx, by = pts[rng.randint(1, 3)]
            s.crack(bx, by, a + rng.choice([-55, 55]), length * 0.5, seed * 3 + 1, lw * 0.8, depth - 1)

    # raster -------------------------------------------------------------------
    def svg(s, which='fi'):
        body = (''.join(s.f) if 'f' in which else '') + (''.join(s.i) if 'i' in which else '')
        return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d"><defs>%s</defs>'
                '<g transform="translate(%.1f %.1f)">%s</g></svg>' % (s.w, s.h, s.w, s.h, ''.join(s.defs), s.ox, s.oy, body))

    def img(s, scale=2.0, which='fi'):
        import io
        png = cairosvg.svg2png(bytestring=s.svg(which).encode(), output_width=int(round(s.w * scale)),
                               output_height=int(round(s.h * scale)))
        return Image.open(io.BytesIO(png)).convert('RGBA')


class Part:
    def __init__(s, d, scale=2.0, which='fi', blur=0.0):
        from PIL import ImageFilter
        im = d.img(scale, which).convert('RGBa')
        if blur:
            im = im.filter(ImageFilter.GaussianBlur(blur * scale))
        s.ox, s.oy, s.w, s.h = d.ox, d.oy, d.w, d.h
        s.levels = [(scale, im)]
        while s.levels[-1][0] > 0.6 and min(s.levels[-1][1].size) > 64:
            sc, im = s.levels[-1]
            s.levels.append((im.reduce(2).size[0] / d.w, im.reduce(2)))
        s.levels.reverse()

    def level(s, need):
        for sc, im in s.levels:
            if sc >= need * 0.85:
                return sc, im
        return s.levels[-1]


def T(x, y):
    return np.array([[1, 0, x], [0, 1, y], [0, 0, 1.0]])


def S(sx, sy=None):
    return np.array([[sx, 0, 0], [0, sx if sy is None else sy, 0], [0, 0, 1.0]])


def R(deg):
    a = math.radians(deg)
    return np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1.0]])


def blit(frame, part, M, alpha=1.0):
    """Draw a part onto frame (H,W,3 uint8) with the 3x3 matrix M (part-local -> screen)."""
    if alpha <= 0.003:
        return
    H, W = frame.shape[:2]
    need = math.sqrt(abs(M[0, 0] * M[1, 1] - M[0, 1] * M[1, 0]))
    sc, im = part.level(need)
    A = M @ np.array([[1 / sc, 0, -part.ox], [0, 1 / sc, -part.oy], [0, 0, 1.0]])
    w, h = im.size
    cs = A @ np.array([[0, w, w, 0], [0, 0, h, h], [1, 1, 1, 1.0]])
    x0, x1 = max(0, int(math.floor(cs[0].min()))), min(W, int(math.ceil(cs[0].max())))
    y0, y1 = max(0, int(math.floor(cs[1].min()))), min(H, int(math.ceil(cs[1].max())))
    if x1 <= x0 or y1 <= y0:
        return
    B = np.linalg.inv(A) @ T(x0, y0)
    t = im.transform((x1 - x0, y1 - y0), Image.AFFINE, tuple(B[:2].ravel()), resample=Image.BICUBIC)
    src = np.asarray(t).astype(np.uint16)
    a = src[..., 3:4]
    reg = frame[y0:y1, x0:x1].astype(np.uint16)
    if alpha < 1:
        k = int(alpha * 256)
        out = (src[..., :3] * k >> 8) + reg * (255 - (a * k >> 8)) // 255
    else:
        out = src[..., :3] + reg * (255 - a) // 255
    frame[y0:y1, x0:x1] = np.clip(out, 0, 255).astype(np.uint8)
