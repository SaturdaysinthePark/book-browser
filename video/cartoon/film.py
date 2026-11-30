"""BookJumpr cartoon, test scene: one reader, one quote, one jump through the page.

  python3 video/cartoon/film.py sheet                 design sheet  -> video/out/cartoon-sheet.png
  python3 video/cartoon/film.py contact               contact sheet -> video/out/cartoon-contact.png
  python3 video/cartoon/film.py stills 20,120,230     finished frames as PNGs
  python3 video/cartoon/film.py render                the MP4       -> video/out/paradise-to-quixote-cartoon-test.mp4

Titles and the quote come from video/films/paradise-to-quixote.data.js (node video/build-data.mjs).
"""
import sys, os, json, math, subprocess, shutil
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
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
F_SERIF_BI = '/usr/share/fonts/truetype/crosextra/Caladea-BoldItalic.ttf'
F_SERIF_I = '/usr/share/fonts/truetype/crosextra/Caladea-Italic.ttf'
F_CAP = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
if not os.path.exists(F_SERIF_BI):
    F_SERIF_BI = art.SERIF_B

JUMP, LAND = 210, 256            # frames: the jump starts; scene 2 is fully in colour
SHOTS = [(0, 36), (36, 90), (90, 210), (210, 300)]


# ---------------------------------------------------------------- helpers
def sm(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (x * 6 - 15) + 10)


def lerp(a, b, k):
    return a + (b - a) * k


def track(keys, f, over=0.22):
    """Snap to each new key in one frame, then settle with a spring overshoot."""
    cur, prev, f0 = keys[0][1], keys[0][1], 0
    for kf, v in keys:
        if kf <= f:
            prev, cur, f0 = cur, v, kf
    t = (f - f0) / FPS
    return cur + (cur - prev) * over * math.exp(-t * 7) * math.cos(t * 19)


def key(keys, f):
    v = keys[0][1]
    for kf, x in keys:
        if kf <= f:
            v = x
    return v


def cam(cx, cy, z, rot=0.0):
    return T(W / 2, H / 2) @ S(z) @ R(rot) @ T(-cx, -cy)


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


def build(ink_too=True):
    if P:
        return P
    A_EX = ['neutral', 'blink', 'readL', 'readR', 'puzzled', 'sad', 'shock']
    B_EX = ['readL', 'readR', 'blink', 'lookup', 'joy', 'shock']
    for e in A_EX:
        P['am_' + e] = Part(art.amory_head(e), 4)
    P['am_body'] = Part(art.amory_body(), 3)
    P['am_lap'] = Part(art.amory_lap(), 2)
    P['am_armL'] = Part(art.sleeve(flip=True), 3)
    P['am_armR'] = Part(art.sleeve(shaded=True), 3)
    P['book1'] = Part(art.open_book(B1['t'], B1['a']), 4)
    P['handL'] = Part(art.hand(flip=True, ring=False), 4)
    P['handR'] = Part(art.hand(shaded=True, ring=True), 4)
    P['s1_back'] = Part(art.set1_back(), 1.5)
    P['s1_mid'] = Part(art.set1_mid(), 1.5)
    P['s1_fg'] = Part(art.set1_fg(), 1, blur=5)
    P['curtain1'] = Part(art.curtain(), 2)
    P['smoke'] = Part(art.smoke(), 2, blur=1.2)
    d = D(840, 1160, 20, 580, 3)
    art.cover(d, 0, -556, 800, 1112, B1['t'], B1['a'], seed=3)
    P['bigcover'] = Part(d, 1.5)
    P['page'] = Part(art.page(), 1)
    P['lbook'] = Part(art.little_book(), 2)
    d = D(40, 40, 20, 20, 1)
    d.dot(0, 0, 9)
    P['dot'] = Part(d, 2)
    # scene 2, in colour and as ink only (the page redraws itself as the set before colour floods in)
    two = {'s2_back': (art.set2_back(), 1.5, 0), 's2_table': (art.set2_table(), 1.5, 0), 's2_fg': (art.set2_fg(), 1, 5),
           'curtain2': (art.curtain(h=860, seed=62), 2, 0), 'boy_body': (art.boy_body(), 3, 0),
           'book2': (art.open_book(B2['t'], B2['a'], 180, 250, ragged=True, seed=4), 4, 0),
           'bhandL': (art.hand(flip=True, sleeve=art.DEEP, k=.8, seed=6), 4, 0),
           'bhandR': (art.hand(shaded=True, sleeve=art.BLUE, k=.8, seed=7), 4, 0),
           'flame': (art.flame(), 3, 0), 'twinkle': (art.twinkle(), 3, 0)}
    for e in B_EX:
        two['boy_' + e] = (art.boy_head(e), 4, 0)
    for k, (d, sc, bl) in two.items():
        P[k] = Part(d, sc, blur=bl)
        if ink_too:
            P[k + '#i'] = Part(d, min(sc, 2), which='i', blur=bl)
    # overlays
    d = D(560, 150, 0, 0, 5)
    pill = [(20, 8), (540, 8), (554, 30), (554, 120), (540, 142), (20, 142), (6, 120), (6, 30)]
    d.shape(pill, CREAM, 3.4)
    for i in range(4):
        x = 43 + i * 130
        for a, b in (((x, 28), (x + 62, 28)), ((x + 62, 28), (x + 62, 122)), ((x + 62, 122), (x, 122)), ((x, 122), (x, 28))):
            d.line([a, b], 2, FINE, op=.3, smooth=False)
    P['strip'] = Part(d, 2)
    for i, b in enumerate(DATA['path']):
        d = D(80, 120, 9, 13, 20 + i)
        art.cover(d, 0, 0, 62, 94, b['t'], color=b['c'], small=True, seed=i)
        P['mini%d' % i] = Part(d, 2)
    d = D(16, 16, 8, 8, 2)
    d.dot(0, 0, 4, RUST)
    P['sdot'] = Part(d, 2)
    P['card'] = img_part(quote_card())
    return P


def quote_card():
    """Cream card, ink lettering, the next book's title in rust, the source book beneath."""
    cw, ch = 960, 330
    d = D(cw, ch, 0, 0, 77)
    d.shape([(14, 22), (cw - 16, 12), (cw - 10, ch - 24), (18, ch - 12)], CREAM, 4.5, smooth=False)
    im = d.img(1)
    dr = ImageDraw.Draw(im)
    f1, f2 = ImageFont.truetype(F_SERIF, 54), ImageFont.truetype(F_SERIF_BI, 54)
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
    y = 50 + (3 - len(lines)) * 30
    for ln, wd in lines:
        x = (cw - wd) / 2
        for w, hot, ww in ln:
            dr.text((x, y), w, font=f2 if hot else f1, fill=RUST if hot else INK)
            x += ww
        y += 66
    f3 = ImageFont.truetype(art.SERIF_B, 30)
    f4 = ImageFont.truetype(F_SERIF_I, 30)
    a, b = B0['t'].upper(), '  ·  ' + B0['a']
    tw = f3.getlength(a) + f4.getlength(b)
    dr.text(((cw - tw) / 2, ch - 82), a, font=f3, fill=FINE)
    dr.text(((cw - tw) / 2 + f3.getlength(a), ch - 82), b, font=f4, fill=FINE)
    return im


# ---------------------------------------------------------------- scene 1
A_EXPR = [(0, 'readL'), (9, 'readR'), (18, 'readL'), (24, 'blink'), (27, 'readR'), (36, 'readL'), (45, 'readR'),
          (54, 'puzzled'), (64, 'blink'), (67, 'puzzled'), (74, 'readL'), (82, 'readR'), (90, 'puzzled'), (104, 'readL'),
          (113, 'readR'), (122, 'sad'), (140, 'blink'), (143, 'sad'), (158, 'neutral'), (170, 'blink'), (173, 'sad'),
          (188, 'readL'), (196, 'puzzled'), (JUMP, 'shock')]
A_POSE = {'readL': (-2, 6), 'readR': (2, 6), 'blink': (0, 6), 'puzzled': (7, 0), 'sad': (-4, 16), 'neutral': (0, -4),
          'shock': (9, -30)}
CAM1 = [(0, (540, 1010, .86), (540, 992, .93)), (36, (540, 585, 1.9), (546, 580, 2.04)),
        (90, (540, 962, 1.1), (552, 958, 1.17)), (150, (552, 958, 1.17), (524, 962, 1.2))]


def cam_pose(segs, f, end):
    def at(i, f):
        f0, a, b = segs[i]
        f1 = segs[i + 1][0] if i + 1 < len(segs) else end
        k = (f - f0) / max(1, f1 - f0)
        return [lerp(a[n], b[n], k) for n in range(3)]
    i = max(n for n in range(len(segs)) if segs[n][0] <= f)
    p = at(i, f)
    if i and f - segs[i][0] < 5:                    # a 5-frame whip between framings instead of a cut
        q = at(i - 1, f)
        k = sm((f - segs[i][0] + 1) / 5)
        p = [lerp(q[n], p[n], k) for n in range(3)]
    return p


def scene1(f, fr):
    cx, cy, z = cam_pose(CAM1, min(f, JUMP + 8), JUMP)
    j = f - JUMP
    if j >= 0:
        cx += 6 * math.sin(j * 2.1) * math.exp(-j / 5)
        z *= 1 + .05 * sm(j / 8)
    C = cam(cx, cy, z)
    back = np.empty_like(fr)
    back[:] = (86, 90, 158)
    blit(back, P['s1_back'], layer(C, cx, cy, .85))
    blit(back, P['curtain1'], layer(C, cx, cy, .85) @ T(318, 96) @ np.array(
        [[1, .035 * math.sin(f / 21), 0], [0, 1, 0], [0, 0, 1.0]]))
    blit(back, P['s1_mid'], C)
    for i in range(3):                              # cigarette smoke, always rising
        ph = ((f + i * 34) % 100) / 100
        blit(back, P['smoke'], C @ T(1114 + 14 * math.sin(f / 13 + i * 2), 1228 - ph * 190) @ S(.7 + ph * .7),
             alpha=math.sin(math.pi * ph) * .85)
    if z > 1.5:                                     # defocus the set behind a close-up
        back = np.asarray(Image.fromarray(back).filter(ImageFilter.GaussianBlur((z - 1.2) * 5)))
    fr[:] = back
    ex = key(A_EXPR, f)
    rot = track([(k, A_POSE[e][0]) for k, e in A_EXPR], f)
    dy = track([(k, A_POSE[e][1]) for k, e in A_EXPR], f)
    br = math.sin(f / 12.5)
    sag = sm((f - 122) / 40) * (1 - sm((f - 186) / 10))
    sh = sm(j / 2) if j >= 0 else 0                 # shock: thrown back, hands off the book
    shs = track([(0, 0), (JUMP, 1)], f, .35) if j >= 0 else 0
    body = C @ T(540, 1300) @ R(-3.5 * shs) @ S(1, 1 + .012 * br - .02 * sag + .03 * shs)
    blit(fr, P['am_body'], body)
    blit(fr, P['am_lap'], C)
    blit(fr, P['am_' + ex], body @ T(0, -552 + dy) @ R(rot + .6 * math.sin(f / 17)))
    turn = math.sin(math.pi * sm((f - 44) / 10)) if 44 <= f <= 54 else 0      # a page turn
    tremble = (2.5 * math.sin(f * 2.3) if 196 <= f < JUMP else 0)
    bk = T(540, 1090 + 3 * br + 12 * sag) @ R(1.4 * math.sin(f / 23) + 3 * turn + tremble)
    blit(fr, P['am_armL'], body @ T(-150, -432 + 8 * sag) @ R(1.2 * math.sin(f / 23) + 38 * shs))
    blit(fr, P['am_armR'], body @ T(150, -432 + 8 * sag) @ R(1.2 * math.sin(f / 23) - 5 * turn - 38 * shs))
    Mb = C @ bk
    if j >= 0:                                      # the book turns to face us: its front cover fills the frame
        k = sm(j / 6)
        Mb = Mb * (1 - k) + (T(540, 980) @ S(800 / 230) @ T(-128, 0)) * k
    if j < 6:
        blit(fr, P['book1'], Mb)
    hl = C @ bk @ T(-243, 44) if j < 0 else C @ T(540 - 243 - 170 * shs, 1134 - 150 * shs) @ R(-40 * shs)
    hr = C @ bk @ T(243 + 30 * turn, 44 - 110 * turn) @ R(-18 * turn) if j < 0 else \
        C @ T(540 + 243 + 170 * shs, 1134 - 150 * shs) @ R(40 * shs)
    blit(fr, P['handL'], hl)
    blit(fr, P['handR'], hr)
    blit(fr, P['s1_fg'], layer(C, cx, cy, 1.25))


# ---------------------------------------------------------------- scene 2
B_EXPR = [(0, 'readL'), (250, 'readR'), (258, 'readL'), (264, 'readR'), (270, 'lookup'), (282, 'blink'), (285, 'lookup'),
          (292, 'joy')]
B_POSE = {'readL': (-3, 10), 'readR': (2, 10), 'blink': (0, -6), 'lookup': (3, -8), 'joy': (-5, -12)}


def scene2(f, fr, ink=False):
    sfx = '#i' if ink else ''
    k = sm((f - 236) / 34)
    cx, cy, z = 540, lerp(1040, 1000, k), lerp(1.42, .95, k) + .05 * max(0, f - 270) / 30
    C = cam(cx, cy, z)
    fl = 1 + .08 * math.sin(f * 1.9) + .05 * math.sin(f * 3.1)
    blit(fr, P['s2_back' + sfx], layer(C, cx, cy, .85))
    blit(fr, P['curtain2' + sfx], layer(C, cx, cy, .85) @ T(770, 100) @ np.array(
        [[1, .03 * math.sin(f / 19), 0], [0, 1, 0], [0, 0, 1.0]]))
    ex = key(B_EXPR, f)
    rot = track([(q, B_POSE[e][0]) for q, e in B_EXPR], f, .35)
    dy = track([(q, B_POSE[e][1]) for q, e in B_EXPR], f, .35)
    br = math.sin(f / 10.5)
    body = C @ T(540, 1250) @ S(1, 1 + .014 * br)
    blit(fr, P['boy_body' + sfx], body)
    blit(fr, P['boy_' + ex + sfx], body @ T(0, -346 + dy) @ R(rot + .8 * math.sin(f / 15)))
    blit(fr, P['s2_table' + sfx], C)
    blit(fr, P['flame' + sfx], C @ T(180, 1056) @ S(1, fl))
    low = track([(0, 0), (270, 1)], f, .3) if f >= 270 else 0
    bk = C @ T(540, 1112 + 2 * br + 26 * low) @ R(1.5 * math.sin(f / 19) - 4 * low)
    blit(fr, P['book2' + sfx], bk)
    blit(fr, P['bhandL' + sfx], bk @ T(-193, 30))
    blit(fr, P['bhandR' + sfx], bk @ T(193, 30))
    if not ink:
        for i, (x, y) in enumerate(((1000, 1010), (730, 1120), (1064, 1150))):
            s = max(0, math.sin(f / 4.5 + i * 2.1))
            blit(fr, P['twinkle'], C @ T(x, y) @ R(f * 3 + i * 40) @ S(.25 + .75 * s), alpha=s)
    blit(fr, P['s2_fg' + sfx], layer(C, cx, cy, 1.25))


# ---------------------------------------------------------------- the jump
_yy, _xx = np.mgrid[0:H, 0:W]
_ang = np.arctan2(_yy - 980, _xx - 560)
_dist = np.hypot(_xx - 560, _yy - 980) * (1 + .06 * np.sin(_ang * 7) + .04 * np.sin(_ang * 13 + 1))


def bez(a, b, c, t):
    return ((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1])


def compose(f):
    """One frame before finishing and overlays."""
    fr = np.zeros((H, W, 3), np.uint8)
    j = f - JUMP
    if f >= LAND:
        scene2(f, fr)
        return fr
    scene1(f, fr)
    if j < 6:
        return fr
    op = sm((j - 12) / 8)                           # the cover swings open
    grow = sm((j - 12) / 11)
    ps = lerp(.62, 1.0, grow) * (1 + .1 * sm((j - 22) / 24))
    Mp = T(540, 980) @ S(ps)
    if j >= 12:
        pg = np.empty_like(fr)
        pg[:] = (243, 236, 220)
        blit(pg, P['page'], Mp)
        pts = [(-430, -90), (-120, -640), (20, 0)]
        A_, B_, C_ = [tuple((Mp @ np.array([x, y, 1.0]))[:2]) for x, y in pts]
        nd = int(16 * sm((j - 17) / 10))
        for i in range(nd):                         # a line of ticks lifts off and becomes the dotted path
            x, y = bez(A_, B_, C_, (i + .5) / 16)
            blit(pg, P['dot'], T(x, y) @ S(.8))
        if j >= 26:                                 # the page's ink redraws itself as the next set
            s2 = np.empty_like(fr)
            s2[:] = (243, 236, 220)
            scene2(f, s2, ink=True)
            k = sm((j - 26) / 9)
            pg = (pg * (1 - k) + s2 * k).astype(np.uint8)
            fk = (j - 33) / 13                      # colour floods in from where the little book dived
            if fk > 0:
                full = np.zeros_like(fr)
                scene2(f, full)
                m = np.clip((sm(fk) * 1500 - _dist) / 26, 0, 1)[..., None]
                pg = (pg * (1 - m) + full * m).astype(np.uint8)
        t = sm((j - 20) / 13)
        if 20 <= j < 34:                            # the little rust book rides the path into the page
            x, y = bez(A_, B_, C_, t)
            blit(pg, P['lbook'], T(x, y) @ R(38 + 50 * t + 8 * math.sin(j)) @ S(1.25 * (1 - sm((t - .7) / .3) * .9)))
        x0, x1 = int(lerp(140, 0, grow)), int(lerp(940, W, grow))
        y0, y1 = int(lerp(424, 0, grow)), int(lerp(1536, H, grow))
        fr[y0:y1, x0:x1] = pg[y0:y1, x0:x1]
    if op < .97:
        kx = 1 - op
        bob = 1 + .05 * math.exp(-(j - 6) / 3) * math.cos((j - 6) * 1.1)
        M = T(140, 980) @ S(bob) @ np.array([[kx, 0, 0], [-.22 * op, 1, 0], [0, 0, 1.0]])
        blit(fr, P['bigcover'], M)
    return fr


# ---------------------------------------------------------------- finishing
_rng = np.random.default_rng(7)
_mot = np.asarray(Image.fromarray((_rng.random((40, 24)) * 255).astype(np.uint8)).resize((W + 240, H + 240), Image.BICUBIC),
                  np.float32) / 255 - .5
_vig = 1 - .2 * (((_xx - W / 2) / (W / 2)) ** 2 + ((_yy - H / 2) / (H / 2)) ** 2) ** 1.2 / 2


def finish(fr, f):
    im = Image.fromarray(fr).filter(ImageFilter.GaussianBlur(.8))                       # soften the ink
    im = im.filter(ImageFilter.UnsharpMask(radius=5, percent=60, threshold=0))           # faint pale rim
    y, cb, cr = im.convert('YCbCr').split()
    cb = cb.filter(ImageFilter.GaussianBlur(2.6)).transform((W, H), Image.AFFINE, (1, 0, 2, 0, 1, 0))
    cr = cr.filter(ImageFilter.GaussianBlur(2.6)).transform((W, H), Image.AFFINE, (1, 0, -2, 0, 1, 0))
    im = Image.merge('YCbCr', (y, cb, cr)).convert('RGB')
    a = np.asarray(im, np.float32) / 255
    bloom = np.asarray(im.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(7)).resize((W, H), Image.BILINEAR),
                       np.float32) / 255
    a = a + np.clip(bloom - .62, 0, 1) * .38
    ox, oy = int(120 + 100 * math.sin(f / 90)), int(120 + 100 * math.cos(f / 70))
    a *= (1 + .07 * _mot[oy:oy + H, ox:ox + W])[..., None]                               # drifting mottling
    a *= np.array([1.035, 1.0, .95], np.float32)                                         # warmth
    a = a * .93 + np.array([.085, .05, .035], np.float32) * .8                           # lifted deep-brown blacks
    a *= _vig[..., None]
    g = np.random.default_rng(1000 + f).normal(0, .016, (H, W)).astype(np.float32)       # luminance-only grain
    a += g[..., None]
    return (np.clip(a, 0, 1) * 255).astype(np.uint8)


# ---------------------------------------------------------------- overlays
CAPS = [(4, 31, 'Every book'), (31, 58, 'mentions'), (58, 86, 'another book.')]


def overlays(fr, f):
    blit(fr, P['strip'], T(260, 48))
    blit(fr, P['mini0'], T(303, 76))
    if f >= 258:                                    # landing adds a link to the chain
        n = int(5 * sm((f - 258) / 10))
        for i in range(n):
            blit(fr, P['sdot'], T(379 + i * 12, 123))
        if f >= 268:
            s = track([(0, 0), (268, 1)], f, .45)
            blit(fr, P['mini1'], T(433 + 31, 76 + 47) @ S(s) @ R(-6 * (1 - s)) @ T(-31, -47))
    if 90 <= f < JUMP + 3:
        s = track([(0, .86), (90, 1)], f, .3)
        a = min(1, (f - 89) / 3) * (1 - sm((f - JUMP) / 3))
        blit(fr, P['card'], T(540, 1500) @ S(s) @ T(-480, -165), alpha=a)
    for f0, f1, txt in CAPS:
        if f0 <= f < f1:
            im = Image.fromarray(fr)
            dr = ImageDraw.Draw(im)
            font = ImageFont.truetype(F_CAP, 96)
            col = (255, 226, 26) if f - f0 >= 3 else (150, 132, 16)
            dr.text((540, 1520), txt, font=font, fill=col, anchor='mm', stroke_width=11, stroke_fill=(23, 11, 8))
            fr[:] = np.asarray(im)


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
    for n, (a, b) in enumerate(SHOTS):                                                    # one MP4 per shot, then concat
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
    print(out)


def contact():
    build()
    picks = [(18, 'Land: wide push'), (60, 'Read: close-up'), (112, 'Quote: two-shot'), (150, 'Quote: he sags'),
             (213, 'Jump: shock'), (219, 'Jump: cover'), (228, 'Jump: opens'), (238, 'Jump: little book'),
             (247, 'Page becomes set'), (253, 'Colour floods'), (266, 'Land: parlour'), (296, 'He looks up')]
    cw, chh = 360, 640
    sheet = Image.new('RGB', (4 * cw + 50, 3 * (chh + 60) + 20), CREAM)
    dr = ImageDraw.Draw(sheet)
    font = ImageFont.truetype(art.SERIF_B, 26)
    for i, (f, name) in enumerate(picks):
        im = Image.fromarray(frame(f)).resize((cw, chh), Image.LANCZOS)
        x, y = 10 + (i % 4) * (cw + 10), 10 + (i // 4) * (chh + 60)
        sheet.paste(im, (x, y))
        dr.text((x + 4, y + chh + 10), '%d. %s  (%.1fs)' % (i + 1, name, f / FPS), font=font, fill=INK)
    sheet.save(os.path.join(OUT, 'cartoon-contact.png'))


def sheet():
    build(ink_too=False)
    Wd, Hd = 2400, 3000
    fr = np.empty((Hd, Wd, 3), np.uint8)
    fr[:] = (243, 236, 220)
    for i, e in enumerate(['neutral', 'blink', 'readL', 'puzzled', 'sad', 'shock']):
        blit(fr, P['am_' + e], T(230 + i * 390, 620) @ S(.8))
    for i, e in enumerate(['readL', 'blink', 'lookup', 'joy', 'shock']):
        blit(fr, P['boy_' + e], T(250 + i * 400, 1140) @ S(.8))
    blit(fr, P['book1'], T(2190, 1010) @ S(.75))
    blit(fr, P['handL'], T(1990, 1320) @ S(1.2))
    blit(fr, P['handR'], T(2290, 1320) @ S(1.2))
    blit(fr, P['bigcover'], T(60, 1960) @ S(.5))
    blit(fr, P['book2'], T(760, 1900) @ S(.9))
    blit(fr, P['lbook'], T(1080, 1800) @ R(38))
    for name, f, x in (('s1', 20, 1240), ('s2', 290, 1820)):
        im = Image.fromarray(compose(f)).resize((540, 960), Image.LANCZOS)
        fr[1500:2460, x:x + 540] = np.asarray(im)
    im = Image.fromarray(fr)
    dr = ImageDraw.Draw(im)
    f1, f2 = ImageFont.truetype(art.SERIF_B, 50), ImageFont.truetype(F_SERIF_I, 38)
    dr.text((60, 40), 'BookJumpr cartoon · design sheet · %s to %s' % (B0['t'], B1['t']), font=f1, fill=INK)
    dr.text((60, 180), 'Amory Blaine: the reader in This Side of Paradise', font=f2, fill=FINE)
    dr.text((60, 700), 'Stephen as a boy: the reader in A Portrait of the Artist', font=f2, fill=FINE)
    dr.text((1900, 780), 'the held book, hands', font=f2, fill=FINE)
    dr.text((60, 1440), 'the cover we jump through · the next book · the little book', font=f2, fill=FINE)
    dr.text((1240, 1440), 'sets: New York, day · Dublin parlour, evening', font=f2, fill=FINE)
    pal = [('cobalt', art.BLUE), ('skin', art.SKIN), ('skin shadow', art.SKIN_D), ('skin light', art.SKIN_L),
           ('cream', CREAM), ('rust', RUST), ('cover', ORANGE), ('lilac', art.LILAC), ('violet', art.VIO), ('ink', INK)]
    for i, (n, c) in enumerate(pal):
        x = 60 + i * 232
        dr.rectangle((x, 2620, x + 200, 2800), fill=c, outline=INK, width=4)
        dr.text((x, 2812), '%s %s' % (n, c), font=ImageFont.truetype(F_SERIF, 26), fill=INK)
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
