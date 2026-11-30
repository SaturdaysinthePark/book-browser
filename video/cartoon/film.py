"""BookJumpr cartoon, test scene (v2): one reader, one quote, one fly-through into the next reader.

  python3 video/cartoon/film.py sheet                 design sheet  -> video/out/cartoon-sheet.png
  python3 video/cartoon/film.py contact               contact sheet -> video/out/cartoon-contact.png
  python3 video/cartoon/film.py stills 20,120,230     finished frames as PNGs
  python3 video/cartoon/film.py render                the MP4       -> video/out/paradise-to-quixote-cartoon-test.mp4

Titles and the quote come from video/films/paradise-to-quixote.data.js (node video/build-data.mjs).

How motion stays smooth: faces are drawn from numbers and tweened (no swapping between drawings);
every pose and camera move eases between keys; ink wobble is seeded by geometry, so a still line never
changes; the one transition is a continuous camera move through the book's cover.
"""
import sys, os, json, math, subprocess, shutil, functools
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import chars                                     # sets the softer skin before art draws anything
from ink import D, Part, T, S, R, blit, INK, FINE
import art
from art import CREAM, RUST, ORANGE

W, H, FPS, N = 1080, 1920, 30, 300
OUT = os.path.join(ROOT, 'video', 'out')
FILM = 'paradise-to-quixote'
_s = open(os.path.join(ROOT, 'video', 'films', FILM + '.data.js'), encoding='utf-8').read()
DATA = json.loads(_s[_s.index('{'):_s.rindex('}') + 1])
B0, B1, B2 = DATA['path'][0], DATA['path'][1], DATA['path'][2]
QUOTE = DATA['hops'][0]['quote']
F_SERIF = '/usr/share/fonts/truetype/crosextra/Caladea-Regular.ttf'
F_SERIF_B = art.SERIF_B
F_SERIF_BI = '/usr/share/fonts/truetype/crosextra/Caladea-BoldItalic.ttf'
F_SERIF_I = '/usr/share/fonts/truetype/crosextra/Caladea-Italic.ttf'

LIFT, PUSH, DOOR, ARRIVE = 168, 182, 214, 240     # he offers the book · push in · cover opens · we're through
SHOTS = [(0, 100), (100, 200), (200, 300)]

# the held book: open_book(pw=230, ph=320) has its front cover at local x 13..243, y -160..160
CW, CH, CX0, CY0 = 230, 320, 13, -160


# ---------------------------------------------------------------- easing
def sm(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def smoo(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (x * 6 - 15) + 10)


def lerp(a, b, k):
    return a + (b - a) * k


def tween(keys, f, dur=10):
    """Ease from each key's value to the next over `dur` frames, starting at that key's frame."""
    v = keys[0][1]
    for kf, x in keys[1:]:
        if f >= kf:
            k = smoo((f - kf) / dur)
            v = lerp(v, x, k) if not isinstance(v, dict) else chars.mix(v, x, k)
    return v


def path(keys, f):
    """Smooth path through (frame, value) keys: eases in and out of every key, no stops in between jumps."""
    if f <= keys[0][0]:
        return keys[0][1]
    for (f0, a), (f1, b) in zip(keys, keys[1:]):
        if f < f1:
            k = smoo((f - f0) / (f1 - f0))
            return tuple(lerp(a[i], b[i], k) for i in range(len(a)))
    return keys[-1][1]


def cam(cx, cy, z):
    return T(W / 2, H / 2) @ S(z) @ T(-cx, -cy)


def layer(C, cx, cy, p):
    return C @ T(-(cx - 540) * (p - 1), -(cy - 960) * (p - 1))


def img_part(im):
    p = Part.__new__(Part)
    p.ox = p.oy = 0
    p.w, p.h = im.size
    p.levels = [(1.0, im.convert('RGBa'))]
    return p


# ---------------------------------------------------------------- parts
P = {}


def build():
    if P:
        return P
    P['am_body'] = Part(art.amory_body(), 3)
    P['am_lap'] = Part(art.amory_lap(), 2)
    P['am_armL'] = Part(art.sleeve(flip=True), 3)
    P['am_armR'] = Part(art.sleeve(shaded=True), 3)
    P['book1'] = Part(art.open_book(B1['t'], B1['a'], with_cover=False), 4)
    d = D(840, 1160, 20, 24, 3)
    art.cover(d, 0, 0, 800, 1112, B1['t'], B1['a'], seed=3)
    P['cover1'] = Part(d, 1.6)
    P['handL'] = Part(chars.hand(flip=True), 4)
    P['handR'] = Part(chars.hand(shaded=True), 4)
    P['s1_back'] = Part(art.set1_back(), 1.5)
    P['s1_mid'] = Part(art.set1_mid(), 1.5)
    P['s1_fg'] = Part(art.set1_fg(), 1, blur=4)
    P['curtain1'] = Part(art.curtain(), 2)
    P['smoke'] = Part(art.smoke(), 2, blur=1.2)
    P['s2_back'] = Part(art.set2_back(), 1.5)
    P['s2_table'] = Part(art.set2_table(), 1.5)
    P['s2_fg'] = Part(art.set2_fg(), 1, blur=4)
    P['curtain2'] = Part(art.curtain(h=860, seed=62), 2)
    P['boy_body'] = Part(art.boy_body(), 3)
    P['book2'] = Part(art.open_book(B2['t'], B2['a'], 180, 250, ragged=True, seed=4), 4)
    P['bhandL'] = Part(chars.hand(flip=True, sleeve=art.DEEP, k=.8, seed=6), 4)
    P['bhandR'] = Part(chars.hand(shaded=True, sleeve=art.BLUE, k=.8, seed=7), 4)
    P['flame'] = Part(art.flame(), 3)
    P['twinkle'] = Part(art.twinkle(), 3)
    P['page'] = Part(art.page(), 1)
    return P


@functools.lru_cache(maxsize=64)
def _head(who, key):
    p = dict(zip(sorted(chars.BASE), key))
    return Part((chars.amory_head if who == 'am' else chars.boy_head)(p), 2.6)


def head(who, p):
    # quantise so near-identical frames share a drawing; steps are far below a pixel
    return _head(who, tuple(round(p[n], 2) for n in sorted(chars.BASE)))


# ---------------------------------------------------------------- acting
def reading_eyes(f, f0, period=34):
    """Eyes run along a line left to right, then flick back (a 3-frame saccade)."""
    t = (f - f0) % period
    if t < period - 4:
        return lerp(-.65, .65, t / (period - 4))
    return lerp(.65, -.65, (t - (period - 4)) / 4)


def blink(f, at):
    for b in at:
        if b <= f < b + 6:
            return [1, .45, 0, 0, .5, 1][f - b]
    return 1.0


A_KEYS = [(0, chars.READ), (66, chars.PUZZLED), (98, chars.READ), (124, chars.GLUM), (156, chars.CURIOUS)]
A_BLINK = [26, 92, 150, 196]


def amory_face(f):
    p = dict(tween(A_KEYS, f, 9))
    if f < 66 or 98 <= f < 124:
        p['px'] = reading_eyes(f, 0 if f < 66 else 98)
    p['lid'] = min(p['lid'], blink(f, A_BLINK)) if blink(f, A_BLINK) < 1 else p['lid']
    return p


B_KEYS = [(0, chars.READ), (272, chars.LOOKUP), (284, chars.DELIGHT)]
B_BLINK = [258, 292]


def boy_face(f):
    p = dict(tween(B_KEYS, f, 8))
    if f < 272:
        p['px'] = reading_eyes(f, 230, 30)
    b = blink(f, B_BLINK)
    if b < 1:
        p['lid'] = min(p['lid'], b)
    return p


# ---------------------------------------------------------------- scene 1
CAM1 = [(0, (540, 1010, .9)), (62, (540, 870, 1.32)), (150, (552, 880, 1.3)), (LIFT + 10, (560, 960, 1.22))]


def book1_matrix(f):
    """The held book's pose in world space. He lifts it toward us before we fly in."""
    br = math.sin(f / 12.5)
    turn = math.sin(math.pi * sm((f - 104) / 12)) if 104 <= f <= 116 else 0
    lift = smoo((f - LIFT) / 16)
    sag = sm((f - 124) / 24) * (1 - lift)
    return (T(540, 1090 + 3 * br + 10 * sag - 70 * lift) @ R(1.2 * math.sin(f / 23) * (1 - lift) + 2.5 * turn)
            @ S(1 + .1 * lift)), turn, sag, lift


def cover_quad(M):
    return [tuple((M @ np.array([x, y, 1.0]))[:2]) for x, y in
            ((CX0, CY0), (CX0 + CW, CY0), (CX0 + CW, CY0 + CH), (CX0, CY0 + CH))]


def camera1(f):
    """Before the push: the scene's own camera. During it: aim at the cover and close in on it."""
    cx, cy, z = path(CAM1, f)
    if f < PUSH:
        return cx, cy, z
    Bk = book1_matrix(f)[0]
    q = cover_quad(Bk)
    tx, ty = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
    k = smoo((f - PUSH) / (DOOR - PUSH))
    cx, cy = lerp(cx, tx, k), lerp(cy, ty, k)
    fill = 0.86 * W / (CW * 1.1)                    # the cover nearly fills the width at DOOR
    z = math.exp(lerp(math.log(z), math.log(fill), k))
    if f > DOOR:                                     # keep accelerating through the opened cover
        z *= math.exp(((f - DOOR) / (ARRIVE - DOOR)) ** 2 * 1.35)
    return cx, cy, z


def scene1(f, fr):
    cx, cy, z = camera1(f)
    C = cam(cx, cy, z)
    fr[:] = (86, 90, 158)
    blit(fr, P['s1_back'], layer(C, cx, cy, .85))
    blit(fr, P['curtain1'], layer(C, cx, cy, .85) @ T(318, 96) @ np.array(
        [[1, .03 * math.sin(f / 21), 0], [0, 1, 0], [0, 0, 1.0]]))
    blit(fr, P['s1_mid'], C)
    for i in range(3):
        ph = ((f + i * 34) % 100) / 100
        blit(fr, P['smoke'], C @ T(1114 + 14 * math.sin(f / 13 + i * 2), 1228 - ph * 190) @ S(.7 + ph * .7),
             alpha=math.sin(math.pi * ph) * .8)
    Bk, turn, sag, lift = book1_matrix(f)
    br = math.sin(f / 12.5)
    tilt = tween([(0, 0.0), (66, 5.0), (98, -1.0), (124, 2.0), (156, -3.0)], f, 12)
    nod = tween([(0, 6.0), (66, 0.0), (98, 6.0), (124, 14.0), (156, -6.0)], f, 12)
    body = C @ T(540, 1300) @ S(1, 1 + .012 * br - .015 * sag)
    blit(fr, P['am_body'], body)
    blit(fr, P['am_lap'], C)
    blit(fr, head('am', amory_face(f)), body @ T(0, -552 + nod + 1.5 * br) @ R(tilt + .5 * math.sin(f / 17)) @ S(1.2))
    blit(fr, P['am_armL'], body @ T(-150, -432 + 8 * sag) @ R(1.0 * math.sin(f / 23) + 10 * lift))
    blit(fr, P['am_armR'], body @ T(150, -432 + 8 * sag) @ R(1.0 * math.sin(f / 23) - 4 * turn - 10 * lift))
    Mb = C @ Bk
    blit(fr, P['book1'], Mb)
    if f < DOOR:
        blit(fr, P['cover1'], Mb @ T(CX0, CY0) @ S(CW / 800))
    blit(fr, P['handL'], Mb @ T(-243, 44))
    blit(fr, P['handR'], Mb @ T(243 + 26 * turn, 44 - 90 * turn) @ R(-14 * turn))
    if f < PUSH + 6:
        blit(fr, P['s1_fg'], layer(C, cx, cy, 1.25))
    return C @ Bk


# ---------------------------------------------------------------- scene 2
def scene2(f, fr):
    k = smoo((f - DOOR) / 56)
    cx, cy, z = 540, lerp(1060, 1000, k), lerp(1.7, .96, k) + .035 * max(0, f - 270) / 30
    C = cam(cx, cy, z)
    fr[:] = (47, 85, 144)
    blit(fr, P['s2_back'], layer(C, cx, cy, .85))
    blit(fr, P['curtain2'], layer(C, cx, cy, .85) @ T(770, 100) @ np.array(
        [[1, .03 * math.sin(f / 19), 0], [0, 1, 0], [0, 0, 1.0]]))
    br = math.sin(f / 10.5)
    tilt = tween([(0, -2.0), (272, 4.0), (284, -3.0)], f, 10)
    nod = tween([(0, 10.0), (272, -10.0)], f, 10)
    body = C @ T(540, 1250) @ S(1, 1 + .014 * br)
    blit(fr, P['boy_body'], body)
    blit(fr, head('boy', boy_face(f)), body @ T(0, -346 + nod + br) @ R(tilt + .6 * math.sin(f / 15)) @ S(1.05))
    blit(fr, P['s2_table'], C)
    fl = 1 + .07 * math.sin(f * .9) + .04 * math.sin(f * 1.7)
    blit(fr, P['flame'], C @ T(180, 1056) @ S(1, fl))
    turn = math.sin(math.pi * sm((f - 258) / 12)) if 258 <= f <= 270 else 0
    low = smoo((f - 272) / 10)
    bk = C @ T(540, 1112 + 2 * br + 24 * low) @ R(1.2 * math.sin(f / 19) - 3 * low + 2 * turn)
    blit(fr, P['book2'], bk)
    blit(fr, P['bhandL'], bk @ T(-193, 30))
    blit(fr, P['bhandR'], bk @ T(193 + 20 * turn, 30 - 60 * turn) @ R(-12 * turn))
    for i, (x, y) in enumerate(((1000, 1010), (730, 1120), (1064, 1150))):
        s = max(0, math.sin(f / 6 + i * 2.1))
        blit(fr, P['twinkle'], C @ T(x, y) @ R(f * 2 + i * 40) @ S(.25 + .7 * s), alpha=s)
    blit(fr, P['s2_fg'], layer(C, cx, cy, 1.25))


# ---------------------------------------------------------------- the fly-through
def perspective_blit(frame, part, quad):
    """Draw a whole part into a screen quad (corners TL, TR, BR, BL) with a true perspective warp."""
    sc, im = part.level(max(math.dist(quad[0], quad[1]) / part.w, math.dist(quad[1], quad[2]) / part.h))
    x0, y0 = max(0, int(min(p[0] for p in quad))), max(0, int(min(p[1] for p in quad)))
    x1, y1 = min(W, int(math.ceil(max(p[0] for p in quad)))), min(H, int(math.ceil(max(p[1] for p in quad))))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return
    # the part's own rectangle (its drawing area) in image pixels
    src = [(0, 0), (im.size[0], 0), (im.size[0], im.size[1]), (0, im.size[1])]
    A, b = [], []
    for (X_, Y_), (u, v) in zip([(p[0] - x0, p[1] - y0) for p in quad], src):
        A.append([X_, Y_, 1, 0, 0, 0, -u * X_, -u * Y_]); b.append(u)
        A.append([0, 0, 0, X_, Y_, 1, -v * X_, -v * Y_]); b.append(v)
    co = np.linalg.solve(np.array(A, float), np.array(b, float))
    t = np.asarray(im.transform((x1 - x0, y1 - y0), Image.PERSPECTIVE, tuple(co), Image.BICUBIC)).astype(np.uint16)
    a = t[..., 3:4]
    reg = frame[y0:y1, x0:x1].astype(np.uint16)
    frame[y0:y1, x0:x1] = np.clip(t[..., :3] + reg * (255 - a) // 255, 0, 255).astype(np.uint8)


def poly_mask(quad, feather=0.0):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in quad], fill=255)
    if feather:
        m = m.filter(ImageFilter.GaussianBlur(feather))
    return np.asarray(m, np.float32)[..., None] / 255


_yy, _xx = np.mgrid[0:H, 0:W]


def compose(f):
    fr = np.zeros((H, W, 3), np.uint8)
    if f >= ARRIVE:
        scene2(f, fr)
        return fr
    Mb = scene1(f, fr)
    if f >= PUSH:                                    # the room falls away into shadow around the cover
        q = cover_quad(Mb)
        k = smoo((f - PUSH) / (DOOR - PUSH))
        m = poly_mask(q, 40)
        dark = np.array([30, 24, 52], np.float32)
        fr[:] = (fr * (m + (1 - m) * (1 - .82 * k)) + dark * (1 - m) * .82 * k).astype(np.uint8)
    if f < DOOR:
        return fr
    # behind the cover: the first page, then the next book's world through it
    q = cover_quad(Mb)
    inside = np.zeros_like(fr)
    s2 = np.zeros_like(fr)
    scene2(f, s2)
    pg = np.empty_like(fr)
    pg[:] = (243, 236, 220)
    w = math.dist(q[0], q[1]) / CW
    blit(pg, P['page'], T((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2) @ S(w * CW / 1500 * 1.0))
    r = smoo((f - DOOR - 4) / 16) * 1500             # a soft iris opens from the page's centre
    cxp, cyp = (q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2
    im = np.clip((r - np.hypot(_xx - cxp, _yy - cyp)) / 140, 0, 1)[..., None]
    inside[:] = (pg * (1 - im) + s2 * im).astype(np.uint8)
    m = poly_mask(q, 2)
    fr[:] = (fr * (1 - m) + inside * m).astype(np.uint8)
    # the cover swings open on its spine, toward us
    th = math.radians(100 * smoo((f - DOOR) / 18))
    if th < math.radians(88):
        (lx, ty), (rx_, _), (_, by), _ = q
        wv = rx_ - lx
        fz = 1400.0

        def pr(x, y, zz):
            s = fz / (fz - zz)
            return (cxp + (x - cxp) * s, cyp + (y - cyp) * s)
        ex, ez = lx + wv * math.cos(th), wv * math.sin(th)
        quad = [pr(lx, ty, 0), pr(ex, ty, ez), pr(ex, by, ez), pr(lx, by, 0)]
        perspective_blit(fr, P['cover1'], quad)
        shade = math.sin(th) * .5                    # it darkens as it turns from the light
        if shade > .01:
            m2 = poly_mask(quad)
            fr[:] = (fr * (1 - m2 * shade)).astype(np.uint8)
    return fr


# ---------------------------------------------------------------- finishing
_rng = np.random.default_rng(7)
_mot = np.asarray(Image.fromarray((_rng.random((40, 24)) * 255).astype(np.uint8)).resize((W + 240, H + 240), Image.BICUBIC),
                  np.float32) / 255 - .5
_vig = 1 - .18 * (((_xx - W / 2) / (W / 2)) ** 2 + ((_yy - H / 2) / (H / 2)) ** 2) ** 1.2 / 2
_GRAIN = [np.random.default_rng(1000 + i).normal(0, .011, (H, W)).astype(np.float32) for i in range(6)]


def finish(fr, f):
    im = Image.fromarray(fr).filter(ImageFilter.GaussianBlur(.55))
    a = np.asarray(im, np.float32) / 255
    bloom = np.asarray(im.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(7)).resize((W, H), Image.BILINEAR),
                       np.float32) / 255
    a = a + np.clip(bloom - .66, 0, 1) * .3
    ox, oy = int(120 + 100 * math.sin(f / 120)), int(120 + 100 * math.cos(f / 95))
    a *= (1 + .045 * _mot[oy:oy + H, ox:ox + W])[..., None]
    a *= np.array([1.03, 1.0, .955], np.float32)
    a = a * .95 + np.array([.06, .035, .03], np.float32)
    a *= _vig[..., None]
    a += _GRAIN[(f // 2) % 6][..., None]             # grain changes every other frame: film, not fizz
    return (np.clip(a, 0, 1) * 255).astype(np.uint8)


# ---------------------------------------------------------------- the one caption track: the quote
QUOTE_IN, WORD = 26, 5                               # first word appears at frame 26, a new word every 5 frames
QUOTE_OUT = LIFT + 4


@functools.lru_cache(maxsize=1)
def quote_layout():
    cw = 960
    f1, f2 = ImageFont.truetype(F_SERIF, 56), ImageFont.truetype(F_SERIF_BI, 56)
    q = QUOTE
    i = q.find(B1['t'])
    j = i + len(B1['t'])
    while i > 0 and q[i - 1] in '“"‘\'_':
        i -= 1
    while j < len(q) and q[j] in '”"’\'_':
        j += 1
    toks = [(w, 0) for w in q[:i].split()] + [(w, 1) for w in q[i:j].split()] + [(w, 0) for w in q[j:].split()]
    lines, cur, x = [], [], 0
    for w, hot in toks:
        wd = (f2 if hot else f1).getlength(w + ' ')
        if x + wd > cw - 110 and cur:
            lines.append((cur, x))
            cur, x = [], 0
        cur.append((w, hot, wd))
        x += wd
    lines.append((cur, x))
    return cw, lines, f1, f2


@functools.lru_cache(maxsize=64)
def quote_card(nw):
    cw, lines, f1, f2 = quote_layout()
    ch = 120 + 70 * len(lines)
    d = D(cw, ch, 0, 0, 77)
    d.shape([(14, 18), (cw - 14, 12), (cw - 10, ch - 18), (16, ch - 12)], CREAM, 4.0, smooth=False, seed=1)
    im = d.img(1)
    dr = ImageDraw.Draw(im)
    y, n = 40, 0
    for ln, wd in lines:
        x = (cw - wd) / 2
        for w, hot, ww in ln:
            if n < nw:
                dr.text((x, y), w, font=f2 if hot else f1, fill=RUST if hot else INK)
            n += 1
            x += ww
        y += 70
    f3, f4 = ImageFont.truetype(F_SERIF_B, 30), ImageFont.truetype(F_SERIF_I, 30)
    a, b = B0['t'].upper(), '  ·  ' + B0['a']
    tw = f3.getlength(a) + f4.getlength(b)
    dr.text(((cw - tw) / 2, ch - 64), a, font=f3, fill=FINE)
    dr.text(((cw - tw) / 2 + f3.getlength(a), ch - 64), b, font=f4, fill=FINE)
    return img_part(im)


# ---------------------------------------------------------------- the chain tag (top)
@functools.lru_cache(maxsize=4)
def tag(i):
    b = DATA['path'][i]
    f1, f2 = ImageFont.truetype(F_SERIF_B, 40), ImageFont.truetype(F_SERIF_I, 28)
    tw = max(f1.getlength(b['t']), f2.getlength(b['a'])) + 230
    tw = min(tw, 1000)
    d = D(int(tw), 150, 0, 0, 90 + i)
    d.shape([(8, 10), (tw - 8, 8), (tw - 6, 140), (10, 142)], CREAM, 3.4, smooth=False, seed=1)
    art.cover(d, 22, 24, 66, 100, b['t'], color=b['c'], small=True, seed=i)
    im = d.img(1)
    dr = ImageDraw.Draw(im)
    dr.text((110, 36), b['t'], font=f1, fill=INK)
    dr.text((110, 88), b['a'], font=f2, fill=FINE)
    for k in range(4):                               # where we are in the chain: four links, this one filled
        x = tw - 26 - (3 - k) * 26
        dr.ellipse((x - 8, 22, x + 8, 38), fill=RUST if k <= i else CREAM, outline=INK, width=3)
    return img_part(im)


def overlays(fr, f):
    k_out = smoo((f - (ARRIVE - 18)) / 10)
    k_in = smoo((f - ARRIVE) / 12)
    for i, k in ((0, 1 - k_out), (1, k_in)):
        if k > .01:
            t = tag(i)
            blit(fr, t, T(540 - t.w / 2, 40 - 190 * (1 - k)), alpha=k)
    if QUOTE_IN <= f < QUOTE_OUT + 8:
        nw = 1 + (f - QUOTE_IN) // WORD
        c = quote_card(min(nw, 99))
        a = min(1, (f - QUOTE_IN + 1) / 5) * (1 - smoo((f - QUOTE_OUT) / 8))
        rise = 20 * (1 - smoo((f - QUOTE_IN) / 8))
        blit(fr, c, T(540 - c.w / 2, 1560 + rise), alpha=a)


def frame(f):
    fr = finish(compose(f), f)
    overlays(fr, f)
    return fr


# ---------------------------------------------------------------- outputs
def _job(f):
    Image.fromarray(frame(f)).save(os.path.join(OUT, 'cartoon-frames', '%04d.png' % f), compress_level=1)
    return f


def render():
    import multiprocessing as mp
    fd = os.path.join(OUT, 'cartoon-frames')
    shutil.rmtree(fd, ignore_errors=True)
    os.makedirs(fd)
    build()
    with mp.get_context('fork').Pool(4) as pool:
        for i, f in enumerate(pool.imap_unordered(_job, range(N), chunksize=4)):
            if i % 30 == 0:
                print('frame', i, flush=True)
    parts = []
    for n, (a, b) in enumerate(SHOTS):
        p = os.path.join(fd, 'shot%d.mp4' % n)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(FPS), '-start_number', str(a), '-i',
                        os.path.join(fd, '%04d.png'), '-frames:v', str(b - a), '-c:v', 'libx264', '-crf', '17',
                        '-pix_fmt', 'yuv420p', '-preset', 'slow', p], check=True)
        parts.append(p)
    lst = os.path.join(fd, 'list.txt')
    open(lst, 'w').write(''.join("file '%s'\n" % p for p in parts))
    out = os.path.join(OUT, FILM + '-cartoon-test.mp4')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy',
                    '-movflags', '+faststart', out], check=True)
    shutil.rmtree(fd, ignore_errors=True)
    print(out)


def contact():
    build()
    picks = [(10, 'Land: wide push'), (50, 'Quote types in, reading'), (80, 'Puzzled'), (140, 'Glum'),
             (175, 'He offers the book'), (198, 'Push into the cover'), (218, 'Cover opens'), (226, 'Through the page'),
             (234, 'The parlour appears'), (250, 'Arrive: Stephen reading'), (280, 'Looks up'), (296, 'Delighted')]
    cw, chh = 360, 640
    sheet = Image.new('RGB', (4 * cw + 50, 3 * (chh + 60) + 20), CREAM)
    dr = ImageDraw.Draw(sheet)
    font = ImageFont.truetype(F_SERIF_B, 26)
    for i, (f, name) in enumerate(picks):
        im = Image.fromarray(frame(f)).resize((cw, chh), Image.LANCZOS)
        x, y = 10 + (i % 4) * (cw + 10), 10 + (i // 4) * (chh + 60)
        sheet.paste(im, (x, y))
        dr.text((x + 4, y + chh + 10), '%d. %s  (%.1fs)' % (i + 1, name, f / FPS), font=font, fill=INK)
    sheet.save(os.path.join(OUT, 'cartoon-contact.png'))


def sheet():
    build()
    Wd, Hd = 2400, 2400
    fr = np.empty((Hd, Wd, 3), np.uint8)
    fr[:] = (243, 236, 220)
    for i, e in enumerate([chars.READ, chars.PUZZLED, chars.GLUM, chars.CURIOUS, chars.X(lid=0)]):
        blit(fr, head('am', e), T(260 + i * 460, 560) @ S(1.1))
    for i, e in enumerate([chars.READ, chars.LOOKUP, chars.DELIGHT, chars.CURIOUS, chars.X(lid=0)]):
        blit(fr, head('boy', e), T(260 + i * 460, 1100) @ S(1.0))
    for name, f, x in (('s1', 20, 60), ('s2', 296, 660)):
        im = Image.fromarray(compose(f)).resize((540, 960), Image.LANCZOS)
        fr[1250:2210, x:x + 540] = np.asarray(im)
    blit(fr, P['cover1'], T(1300, 1300) @ S(.5))
    blit(fr, P['book2'], T(1990, 1640) @ S(1))
    im = Image.fromarray(fr)
    dr = ImageDraw.Draw(im)
    f1, f2 = ImageFont.truetype(F_SERIF_B, 50), ImageFont.truetype(F_SERIF_I, 36)
    dr.text((60, 40), 'BookJumpr cartoon v2 · design sheet', font=f1, fill=INK)
    dr.text((60, 120), 'Amory Blaine (This Side of Paradise): read · puzzled · glum · curious · blink', font=f2, fill=FINE)
    dr.text((60, 640), 'Stephen as a boy (A Portrait of the Artist): read · look up · delight · curious · blink', font=f2, fill=FINE)
    dr.text((1300, 1250), 'the cover we fly through · the next book', font=f2, fill=FINE)
    im.save(os.path.join(OUT, 'cartoon-sheet.png'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'render'
    if cmd == 'sheet':
        sheet()
    elif cmd == 'contact':
        contact()
    elif cmd == 'stills':
        build()
        for f in sys.argv[2].split(','):
            Image.fromarray(frame(int(f))).save(os.path.join(OUT, 'cartoon-%04d.png' % int(f)))
    else:
        render()
