"""Style lab: one scene (Amory Blaine reading, This Side of Paradise) drawn once, rendered in several looks.

  python3 video/cartoon/style_lab.py          -> video/out/style-<name>.png and video/out/style-board.png

Everything is drawn in code. The scene's geometry is shared; a style only changes how it is inked,
textured, lit and finished.
"""
import os, sys, math, random
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
from ink import D as _D, ell


class D(_D):
    """Paint in the order things are drawn (inks don't float above later fills)."""
    def _add(s, layer, el):
        _D._add(s, 'f', el)


W, H = 1080, 1920
OUT = os.path.join(ROOT, 'video', 'out')

# ---------------------------------------------------------------- styles
STYLES = {
    # bold black brush ink, scratchy dry-brush texture in the fills, soft blush, hazy blurred room, glow
    'ink-haze': dict(ink='#0e0806', lw=1.0, wob=.5, press=.55, tex=True, soft=True, haze=True, lines=True,
                     pal='hot'),
    # one even line weight, flat fills, crisp everything: a printed storybook / poster look
    'clean-line': dict(ink='#1d2340', lw=.62, wob=.0, press=.0, tex=False, soft=False, haze=False, lines=True,
                       pal='poster'),
    # no black line at all: three spot inks overprinted with halftone and slight misregistration
    'riso': dict(ink='#1d3f8f', lw=.55, wob=.2, press=.2, tex=False, soft=False, haze=False, lines=True,
                 pal='hot', riso=True),
}
STY = STYLES['ink-haze']

PALS = {
    'hot': dict(wall='#5c5aa8', wall2='#4a4790', wallpat='#7472c0', shaft='#f6c98f', floor='#3b3970',
                rug='#c2364a', rug2='#f0b43c', chair='#d0433f', chair_d='#9a2a34', chairpat='#f0b43c',
                gown='#2b46a8', gown_d='#1d2f78', gownpat='#f2c240', lapel='#ea5a83', lapel_d='#b83b66',
                shirt='#fbf1e2', skin='#f4a98c', skin_d='#dd8072', skin_l='#ffd2bc', blush='#e8574e',
                hair='#16121e', hair_s='#5c6fb8', trousers='#4b4a6a', trousers_d='#33324c', slipper='#8e2531',
                cover='#e2762e', cover_d='#b65a1f', cream='#fbf1e2', page='#f4ead7', glow='#ffd28a',
                shelf='#2c2a5a', sky='#b9d2f0', city='#8b98d8', city_d='#6c76bd', lamp='#f8e3b8',
                wood='#7a3a2c', wood_d='#552520', spines=['#e2762e', '#2b46a8', '#d0433f', '#f2c240', '#ea5a83',
                                                          '#5ba37b', '#fbf1e2', '#8a62c4']),
    'poster': dict(wall='#6d7fa6', wall2='#5f7096', wallpat='#8193b8', shaft='#f3dcb0', floor='#4a5577',
                   rug='#b44b3f', rug2='#e8c170', chair='#c2553f', chair_d='#94402f', chairpat='#e8c170',
                   gown='#33508a', gown_d='#263d6b', gownpat='#e8c170', lapel='#d9806e', lapel_d='#b25e51',
                   shirt='#fbf3e6', skin='#f1b598', skin_d='#d98c76', skin_l='#fad3bf', blush='#e2766a',
                   hair='#2a2433', hair_s='#58607e', trousers='#585a70', trousers_d='#44465a', slipper='#8a3a37',
                   cover='#d9772f', cover_d='#b05e24', cream='#fbf3e6', page='#f3e9d6', glow='#f9dca0',
                   shelf='#3a4364', sky='#cfe0ef', city='#9eadd0', city_d='#8293ba', lamp='#f8e7c4',
                   wood='#7d4a36', wood_d='#5e3628', spines=['#d9772f', '#33508a', '#c2553f', '#e8c170', '#d9806e',
                                                              '#6a9f7e', '#fbf3e6', '#8a72b4']),
}
C = PALS['hot']


def rng(seed):
    return random.Random(seed)


# ---------------------------------------------------------------- pens
def L(d, pts, w=5.0, color=None, closed=False, smooth=True, op=1.0, taper=(1, 1), seed=None, fine=False):
    if not STY['lines']:
        return
    if STY['press'] == 0:
        w = 4.2 if not fine else 2.6
    d.line(pts, w * STY['lw'], color or STY['ink'], closed=closed, smooth=smooth, op=op, seed=seed,
           wob=STY['wob'], press=STY['press'], taper=taper if not closed else (0, 0))


def F(d, pts, color, smooth=True, op=1.0, seed=None):
    d.fill(pts, color, smooth=smooth, jit=0, op=op, seed=seed)


def SH(d, pts, color, w=5.0, smooth=True, seed=None):
    F(d, pts, color, smooth, seed=seed)
    L(d, pts, w, closed=True, smooth=smooth, seed=seed)


def scratch(d, region, color, n, seed, ang=80, ln=(10, 26), lw=2.4, op=.75, spread=18, smooth=True):
    """Dry-brush marks: short directional strokes in a darker tone, clipped to a shape."""
    if not STY['tex']:
        return
    xs, ys = [p[0] for p in region], [p[1] for p in region]
    with d.clip(region, smooth=smooth):
        d.ticks(min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys), n, seed, ln=ln, ang=ang, spread=spread,
                lw=lw, color=color, op=op)


def blotch(d, region, color, n, seed, r=(6, 16), op=.9, smooth=True):
    """Irregular ink blots (for dark armour-like or lacquered areas)."""
    if not STY['tex']:
        return
    R_ = rng(seed)
    xs, ys = [p[0] for p in region], [p[1] for p in region]
    with d.clip(region, smooth=smooth):
        for i in range(n):
            x, y, rr = R_.uniform(min(xs), max(xs)), R_.uniform(min(ys), max(ys)), R_.uniform(*r)
            pts = [(x + rr * R_.uniform(.5, 1.2) * math.cos(a), y + rr * R_.uniform(.5, 1.2) * math.sin(a))
                   for a in np.linspace(0, 2 * math.pi, 7)[:-1]]
            d.fill(pts, color, jit=0, op=op)


def tf(pts, cx, cy, s=1.0, rot=0.0):
    a = math.radians(rot)
    ca, sa = math.cos(a), math.sin(a)
    return [(cx + s * (x * ca - y * sa), cy + s * (x * sa + y * ca)) for x, y in pts]


def paisley(d, x, y, s, rot, col, accent, seed):
    tear = [(0, -30), (14, -20), (19, 0), (12, 20), (-4, 27), (-17, 16), (-16, -2), (-8, -14), (-6, -26), (-14, -36),
            (-6, -40)]
    pts = tf(tear, x, y, s, rot)
    d.fill(pts, col, jit=0)
    if STY['lines']:
        d.line(pts, 1.8 * STY['lw'] + .4, STY['ink'], closed=True, wob=.2, press=.2, seed=seed)
    d.fill(ell(*tf([(1, 6)], x, y, s, rot)[0], 6 * s, 7 * s, 8), accent, jit=0)
    if STY['lines']:
        d.line(tf([(-8, -16), (-2, -6), (8, -2), (10, 10)], x, y, s, rot), 1.4 * STY['lw'] + .4, STY['ink'], wob=.1,
               press=.2, seed=seed + 1)
    for k in range(3):
        a = math.radians(rot + 200 + k * 40)
        d.dot(x + 24 * s * math.cos(a), y + 24 * s * math.sin(a), 2.2 * s, col)


def medallion(d, x, y, s, col, col2):
    for a in range(0, 360, 45):
        r1 = 16 * s
        d.fill(ell(x + r1 * math.cos(math.radians(a)), y + r1 * math.sin(math.radians(a)), 6 * s, 3 * s, 6, rot=a), col,
               jit=0)
    d.fill(ell(x, y, 7 * s, 7 * s, 8), col2, jit=0)
    d.dot(x, y, 2.4 * s, col)


# ---------------------------------------------------------------- the background (gets blurred and hazed)
def background():
    d = D(W, H)
    F(d, [(0, 0), (W, 0), (W, 1500), (0, 1500)], C['wall'], smooth=False)
    # damask wallpaper
    for r in range(22):
        for c in range(9):
            x, y = 40 + c * 128 + (r % 2) * 64, 20 + r * 74
            d.fill(ell(x, y, 22, 34, 10), C['wall2'], jit=0)
            d.fill(ell(x, y, 9, 14, 8), C['wallpat'], jit=0)
            for sx in (-1, 1):
                d.line([(x + sx * 10, y - 30), (x + sx * 34, y - 6), (x + sx * 22, y + 20)], 3, C['wallpat'], op=.9,
                       wob=.1)
    # window and the warm shaft through it
    F(d, [(70, 200), (430, 200), (430, 930), (70, 930)], C['sky'], smooth=False)
    sk = [(70, 940), (70, 640), (130, 640), (130, 520), (220, 520), (220, 700), (280, 700), (280, 440), (360, 440),
          (360, 610), (430, 610), (430, 940)]
    F(d, sk, C['city'], smooth=False)
    for bx, by, n in ((150, 550, 5), (300, 470, 7), (380, 640, 4), (90, 670, 4)):
        for k in range(n):
            d.rect(bx, by + k * 48, 14, 22, C['glow'], op=.9)
            d.rect(bx + 30, by + k * 48, 14, 22, C['glow'], op=.9)
    F(d, [(70, 940), (70, 760), (430, 820), (430, 940)], C['city_d'], smooth=False)
    for p in ([(50, 180), (450, 180), (450, 210), (50, 210)], [(240, 200), (258, 200), (258, 930), (240, 930)],
              [(70, 545), (430, 545), (430, 563), (70, 563)], [(40, 925), (470, 925), (470, 962), (40, 962)]):
        SH(d, p, C['wood'], 3.5, smooth=False)
    L(d, [(70, 200), (430, 200), (430, 930), (70, 930)], 4, closed=True, smooth=False)
    # curtain
    cur = [(450, 160), (560, 160), (575, 560), (540, 980), (500, 1000), (470, 600)]
    SH(d, cur, C['chair_d'], 4)
    scratch(d, cur, '#6d1d28', 60, 3, ang=88, ln=(30, 70), spread=4)
    # bookcase, right
    F(d, [(700, 120), (1080, 120), (1080, 1060), (700, 1060)], C['shelf'], smooth=False)
    R_ = rng(7)
    for s in range(4):
        base = 330 + s * 240
        x = 714
        while x < 1070:
            w, h = R_.uniform(22, 44), R_.uniform(140, 200)
            col = R_.choice(C['spines'])
            SH(d, [(x, base - h), (x + w, base - h), (x + w, base), (x, base)], col, 2.8, smooth=False)
            L(d, [(x + 3, base - h * .78), (x + w - 3, base - h * .78)], 2.2, smooth=False)
            x += w + R_.choice([0, 2, 0])
        SH(d, [(700, base), (1080, base), (1080, base + 20), (700, base + 20)], C['wood'], 3, smooth=False)
    SH(d, [(700, 110), (1080, 110), (1080, 130), (700, 130)], C['wood'], 3, smooth=False)
    # framed print
    SH(d, [(530, 120), (660, 120), (660, 300), (530, 300)], C['wood'], 3.5, smooth=False)
    F(d, [(548, 138), (642, 138), (642, 282), (548, 282)], C['cream'], smooth=False)
    F(d, ell(595, 210, 30, 44, 10), C['lapel'])
    # floor and rug
    F(d, [(0, 1500), (W, 1500), (W, H), (0, H)], C['floor'], smooth=False)
    for i in range(12):
        L(d, [(i * 110 - 200, 1500), (i * 150 - 600, H)], 2.5, smooth=False, op=.6)
    SH(d, [(0, 1500), (W, 1500), (W, 1530), (0, 1530)], C['wood_d'], 3, smooth=False)
    return d


def glows(style_soft):
    """Soft light: the window shaft, lamp glow, bokeh from city windows. Drawn on black, added on top."""
    d = D(W, H)
    F(d, [(430, 200), (1080, 900), (1080, 1500), (760, 1500), (430, 930)], '#ffd8a0', smooth=False, op=.55)
    F(d, ell(960, 1010, 260, 260, 20), '#ffcf88', op=.65)
    if style_soft:
        R_ = rng(3)
        for i in range(14):
            x, y = R_.uniform(80, 420), R_.uniform(420, 900)
            F(d, ell(x, y, 14, 14, 12), '#ffe2a8', op=.45)
    return d


# ---------------------------------------------------------------- the chair (mid ground)
def chair(d):
    back = [(210, 1460), (190, 1050), (215, 700), (300, 560), (520, 500), (760, 520), (880, 620), (930, 900),
            (920, 1460)]
    SH(d, back, C['chair'], 6)
    with d.clip(back):
        F(d, [(700, 450), (1000, 450), (1000, 1500), (820, 1500), (860, 900)], C['chair_d'], smooth=False)
        for r in range(12):
            for c in range(8):
                x, y = 220 + c * 96 + (r % 2) * 48, 560 + r * 86
                medallion(d, x, y, 1.0, C['chairpat'], C['chair_d'])
    scratch(d, back, '#7a1e2a', 140, 11, ang=95, ln=(14, 40), spread=10, op=.5)
    for x in (380, 560, 740):
        d.dot(x, 640, 8, C['chair_d'])
    # wings
    for sx, pts in ((-1, [(200, 760), (130, 820), (120, 1180), (170, 1400), (240, 1400), (250, 900)]),
                    (1, [(900, 760), (990, 820), (1000, 1180), (950, 1400), (880, 1400), (880, 900)])):
        SH(d, pts, C['chair'] if sx < 0 else C['chair_d'], 6)
        scratch(d, pts, '#7a1e2a', 50, 20 + sx, ang=90, ln=(20, 40), spread=6, op=.5)
    # arms
    for sx, cx in ((-1, 210), (1, 900)):
        arm = [(cx - 90, 1330), (cx - 50, 1272), (cx + 50, 1270), (cx + 92, 1330), (cx + 88, 1640), (cx - 86, 1640)]
        SH(d, arm, C['chair'] if sx < 0 else C['chair_d'], 6)
        L(d, ell(cx, 1335, 54, 44, 12), 3, closed=True, fine=True)
        scratch(d, arm, '#7a1e2a', 50, 30 + sx, ang=90, ln=(20, 50), spread=5, op=.5)
    skirt = [(140, 1600), (970, 1600), (970, 1720), (140, 1720)]
    SH(d, skirt, C['chair_d'], 5, smooth=False)
    for i in range(30):
        x = 150 + i * 27.5
        L(d, [(x, 1716), (x + 2, 1752)], 4, C['chairpat'] if not STY['lines'] else None, fine=True)


# ---------------------------------------------------------------- Amory Blaine
HX, HY, HS, HR = 522, 728, .92, -6.0          # head placement: he bows toward the book, face turned left


def H_(pts):
    return tf(pts, HX, HY, HS, HR)


FACE_L = [(-10, -238), (60, -232), (120, -205), (160, -160), (178, -95), (176, -10), (160, 70), (146, 120),
          (110, 170), (50, 210), (-10, 232), (-60, 236), (-92, 220), (-104, 192), (-104, 150), (-112, 112),
          (-118, 72), (-132, 14), (-120, -26), (-138, -62), (-130, -120), (-100, -186), (-55, -226)]
FACE = tf(FACE_L, HX, HY, HS, HR)


def amory(d, soft):
    # --- body: gown, shirt, bow tie
    torso = [(300, 1075), (360, 1010), (450, 990), (620, 985), (760, 1030), (820, 1100), (850, 1300), (830, 1620),
             (300, 1620), (280, 1300)]
    SH(d, torso, C['gown'], 6)
    with d.clip(torso):
        F(d, [(640, 960), (900, 960), (900, 1640), (700, 1640), (720, 1200)], C['gown_d'], smooth=False)
        R_ = rng(5)
        for r in range(13):
            for c in range(10):
                x, y = 280 + c * 62 + (r % 2) * 31, 1000 + r * 50
                paisley(d, x, y, .55, R_.uniform(-25, 25) + 20, C['gownpat'], C['lapel'], 900 + r * 10 + c)
    scratch(d, torso, '#101c52', 160, 41, ang=70, ln=(10, 26), spread=14, op=.55)
    neck = H_([(-24, 180), (100, 140), (112, 330), (-16, 350)])
    SH(d, neck, C['skin_d'], 5)
    shirt = [(440, 995), (520, 1010), (600, 990), (585, 1150), (520, 1210), (455, 1150)]
    SH(d, shirt, C['shirt'], 4.5)
    for sx, pts in ((-1, [(445, 990), (505, 1020), (470, 1060), (432, 1030)]),
                    (1, [(600, 985), (545, 1018), (585, 1055), (618, 1026)])):
        SH(d, pts, C['shirt'], 4)
    bow = [(490, 1030), (522, 1046), (556, 1026), (560, 1068), (522, 1058), (488, 1070)]
    SH(d, bow, STY['ink'] if STY['lines'] else C['hair'], 3, smooth=False)
    for sx, pts in ((-1, [(450, 990), (520, 1180), (470, 1400), (380, 1100), (360, 1015)]),
                    (1, [(612, 984), (720, 1025), (650, 1140), (560, 1380), (590, 1150)])):
        SH(d, pts, C['lapel'] if sx < 0 else C['lapel_d'], 5)
        scratch(d, pts, '#8a2848', 40, 50 + sx, ang=80, ln=(14, 30), spread=8, op=.5)
    # --- far arm (sleeve up to the book) and near arm resting on the chair arm
    far = [(310, 1080), (250, 1180), (250, 1330), (330, 1370), (380, 1300), (360, 1160)]
    SH(d, far, C['gown'], 6)
    near = [(780, 1060), (860, 1160), (900, 1330), (850, 1400), (760, 1360), (730, 1240)]
    SH(d, near, C['gown_d'], 6)
    for pts, sd in ((far, 61), (near, 62)):
        with d.clip(pts):
            for r in range(7):
                for c in range(4):
                    paisley(d, min(p[0] for p in pts) + 14 + c * 50 + (r % 2) * 25, 1080 + r * 50, .55, 30,
                            C['gownpat'], C['lapel'], sd * 10 + r * 3 + c)
        scratch(d, pts, '#101c52', 50, sd, ang=60, ln=(10, 24), spread=12, op=.55)
    # --- head
    head(d, soft)
    # --- the book, held up with its cover toward us
    book(d)
    hands(d)


def head(d, soft):
    ear = H_([(100, -6), (132, -26), (148, 14), (140, 70), (108, 84)])
    hair = H_([(-138, -112), (-132, -196), (-76, -256), (16, -272), (110, -248), (172, -186), (194, -100), (190, -10),
               (172, 60), (130, 40), (110, -36), (96, -84), (50, -128), (0, -150), (-40, -176), (-80, -150),
               (-112, -132)])
    F(d, FACE, C['skin'])
    with d.clip(FACE):
        F(d, H_([(60, -260), (220, -260), (220, 260), (40, 260), (70, 120), (100, -40)]), C['skin_d'])
        F(d, H_([(-120, -150), (-60, -170), (-40, -120), (-90, -96)]), C['skin_l'], op=.8)
        F(d, H_([(-60, 236), (60, 200), (120, 240), (0, 260)]), C['skin_d'])
    L(d, FACE, 6, closed=True, seed=11)
    # nose first: the far eye sits just behind its bridge
    F(d, H_([(-112, -30), (-122, 6), (-146, 54), (-150, 74), (-136, 88), (-112, 90), (-102, 70), (-104, 0)]), C['skin'])
    L(d, H_([(-112, -30), (-122, 6), (-146, 54), (-150, 74), (-136, 88), (-112, 90), (-100, 82)]), 5, seed=32)
    L(d, H_([(-128, 80), (-118, 74), (-110, 82)]), 3, fine=True, seed=33)
    # eyes: almond, heavy upper lid with a small outer wing, looking down at the page
    for (ex, ey, w, h, sd) in ((-106, -22, 22, 12, 20), (-26, -24, 60, 18, 21)):
        alm = H_([(ex - w / 2, ey), (ex - w / 4, ey - h * .45), (ex + w / 4, ey - h * .5), (ex + w / 2, ey - 2),
                  (ex + w / 4, ey + h * .5), (ex - w / 4, ey + h * .5)])
        F(d, alm, '#f6eef4')
        with d.clip(alm):
            F(d, ell(*H_([(ex - w * .1, ey + h * .38)])[0], w * .24, h * .62, 12), C['hair'])
            F(d, ell(*H_([(ex - w * .18, ey + h * .05)])[0], w * .05, w * .05, 6), '#ffffff')
        L(d, H_([(ex - w / 2 - 4, ey + 1), (ex - w / 4, ey - h * .52), (ex + w / 4, ey - h * .56), (ex + w / 2 + 6, ey - 4),
                 (ex + w / 2 + 14, ey - 9)]), 7.5 if w > 30 else 5.5, seed=sd)
        L(d, H_([(ex - w / 3, ey - h * 1.15), (ex + w / 3, ey - h * 1.2)]), 2.4, fine=True, seed=sd + 50, op=.8)
        L(d, H_([(ex - w / 4, ey + h * .62), (ex + w / 3, ey + h * .58)]), 2.0, fine=True, seed=sd + 60, op=.55)
    brow_c = STY['ink'] if STY['lines'] else C['hair']
    L(d, H_([(-136, -54), (-120, -62), (-100, -58)]), 7, brow_c, seed=30)
    L(d, H_([(-62, -58), (-24, -70), (22, -62)]), 9, brow_c, seed=31)
    # mouth: thin and faintly pursed - bored, not unkind
    L(d, H_([(-104, 140), (-84, 137), (-64, 140), (-50, 145)]), 4.5, seed=34)
    L(d, H_([(-90, 160), (-70, 161)]), 2.4, fine=True, seed=35, op=.7)
    L(d, H_([(-86, 208), (-76, 213)]), 2.2, fine=True, seed=37, op=.5)
    scratch(d, FACE, '#c06a5e', 22, 38, ang=-60, ln=(6, 12), spread=20, op=.3)
    # hair: slicked black, a side part, a forelock swept back; blue shine bands follow the comb lines
    F(d, hair, C['hair'])
    with d.clip(hair):
        for (a, b) in (((-118, -150), (40, -232)), ((-70, -170), (130, -206)), ((30, -146), (176, -120)),
                       ((-120, -196), (-20, -250))):
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            F(d, H_([a, (m[0], m[1] - 20), b, (b[0] - 12, b[1] + 12), (m[0], m[1] - 6), (a[0] + 8, a[1] + 8)]),
              C['hair_s'], op=.95)
    L(d, hair, 5.5, closed=True, seed=14)
    L(d, H_([(-40, -176), (-30, -222), (6, -256)]), 2.6, fine=True, seed=15)
    SH(d, ear, C['skin_d'], 5, seed=12)
    L(d, H_([(120, 0), (134, 18), (126, 52), (114, 62)]), 3, fine=True, seed=13)


def book(d):
    # page block peeking above, back cover (left), spine, front cover (right) in slight perspective
    F(d, [(330, 1138), (522, 1122), (742, 1150), (738, 1170), (330, 1160)], C['page'], smooth=False)
    L(d, [(330, 1138), (522, 1122), (742, 1150)], 3, smooth=False)
    back = [(322, 1150), (510, 1140), (506, 1430), (328, 1422)]
    SH(d, back, C['cover_d'], 5, smooth=False)
    scratch(d, back, '#7d3a12', 50, 70, ang=90, ln=(10, 30), spread=6, op=.55, smooth=False)
    front = [(530, 1142), (748, 1168), (740, 1450), (526, 1432)]
    SH(d, front, C['cover'], 5, smooth=False)
    panel = [(530, 1210), (746, 1232), (742, 1356), (528, 1342)]
    F(d, panel, C['cream'], smooth=False)
    L(d, [(530, 1210), (746, 1232)], 3, smooth=False)
    L(d, [(528, 1342), (742, 1356)], 3, smooth=False)
    scratch(d, [(530, 1142), (748, 1168), (746, 1232), (530, 1210)], '#9a4a16', 30, 71, ang=90, ln=(8, 20), spread=8,
            op=.5, smooth=False)
    scratch(d, [(528, 1342), (742, 1356), (740, 1450), (526, 1432)], '#9a4a16', 30, 72, ang=90, ln=(8, 20), spread=8,
            op=.5, smooth=False)
    for i, ln in enumerate(['A PORTRAIT OF', 'THE ARTIST AS A', 'YOUNG MAN']):
        d.text(637, 1254 + i * 26, ln, 22, STY['ink'] if STY['lines'] else '#1d2340', rot=4.5)
    d.text(637, 1336, 'James Joyce', 16, '#4d140a', weight='normal', style='italic', rot=4.5)
    F(d, ell(638, 1184, 30, 8, 10, rot=6), C['cream'])
    F(d, [(634, 1390), (648, 1404), (634, 1418), (620, 1404)], C['cream'], smooth=False)
    spine = [(508, 1132), (532, 1134), (528, 1440), (504, 1436)]
    SH(d, spine, C['cover_d'], 4, smooth=False)


def hands(d):
    sk, skd = C['skin'], C['skin_d']
    # far hand: fingers curl onto the back cover's left edge
    for i, y in enumerate((1196, 1236, 1276, 1314)):
        f = [(296, y - 15), (342, y - 17), (360, y - 6), (362, y + 8), (344, y + 17), (296, y + 15)]
        SH(d, f, sk, 4.5, seed=80 + i)
        L(d, [(332, y - 12), (334, y + 12)], 2.2, fine=True, seed=90 + i, op=.6)
    # near hand: wraps the front cover's right edge
    palm = [(744, 1222), (796, 1214), (810, 1300), (784, 1378), (742, 1374)]
    SH(d, palm, skd, 5, seed=85)
    for i, y in enumerate((1236, 1278, 1318, 1354)):
        ln = [26, 32, 30, 24][i]
        f = [(748, y - 16), (748 - ln * .6, y - 18), (748 - ln, y - 8), (748 - ln - 5, y + 3), (748 - ln, y + 13),
             (748 - ln * .6, y + 17), (748, y + 15)]
        SH(d, f, sk, 4.5, seed=95 + i)
        L(d, [(748 - ln * .5, y - 12), (748 - ln * .5 + 1, y + 12)], 2.2, fine=True, seed=99 + i, op=.6)


def lap(d):
    legs = [(300, 1600), (840, 1600), (900, 1700), (860, 1880), (560, 1900), (300, 1880), (260, 1700)]
    SH(d, legs, C['trousers'], 6)
    with d.clip(legs):
        F(d, [(600, 1580), (920, 1580), (920, 1920), (640, 1920)], C['trousers_d'], smooth=False)
        if STY['tex']:
            for i in range(26):                        # a fine check on the trousers
                d.line([(250 + i * 28, 1590), (250 + i * 28 + 40, 1920)], 1.8, '#2a2940', op=.5, wob=.2)
    L(d, [(560, 1610), (575, 1760), (560, 1900)], 3.5, seed=120)
    scratch(d, legs, '#26253a', 70, 121, ang=100, ln=(12, 30), spread=8, op=.5)
    # gown skirt over the knees
    sk = [(280, 1560), (470, 1540), (450, 1700), (330, 1760), (250, 1700)]
    SH(d, sk, C['gown'], 6)
    with d.clip(sk):
        for r in range(5):
            for c in range(5):
                paisley(d, 270 + c * 50 + (r % 2) * 25, 1560 + r * 50, .55, 10, C['gownpat'], C['lapel'], 700 + r * 3 + c)


def foreground(d):
    # side table with a lamp at right, a book stack at lower left (these get defocused in ink-haze)
    SH(d, ell(980, 1430, 150, 34, 16), C['wood'], 6)
    SH(d, [(966, 1440), (994, 1440), (994, 1920), (966, 1920)], C['wood_d'], 5, smooth=False)
    SH(d, [(900, 1380), (930, 1380), (926, 1432), (904, 1432)], '#d9e2ef', 4, smooth=False)
    F(d, [(904, 1404), (926, 1404), (925, 1430), (905, 1430)], '#e8a040', smooth=False)
    SH(d, [(990, 1240), (1060, 1240), (1080, 1400), (970, 1400)], C['lamp'], 5, smooth=False)
    SH(d, [(1010, 1400), (1040, 1400), (1046, 1430), (1004, 1430)], C['wood_d'], 4, smooth=False)
    R_ = rng(9)
    y = 1920
    for i in range(6):
        h = R_.uniform(56, 80)
        w = R_.uniform(230, 290)
        x = R_.uniform(-60, 10)
        y -= h
        col = R_.choice(C['spines'])
        SH(d, [(x, y), (x + w, y), (x + w, y + h), (x, y + h)], col, 5, smooth=False)
        L(d, [(x + w * .82, y + 6), (x + w * .82, y + h - 6)], 3, smooth=False)


# ---------------------------------------------------------------- rendering
def raster(d, ss=2):
    return d.img(ss).resize((W, H), Image.LANCZOS)


def over(base, top):
    base.alpha_composite(top)
    return base


def softfx():
    """Airbrushed blush on cheek, nose and ear, like the warm gradients in old cel paint."""
    d = D(W, H)
    for (x, y, rx, ry) in ((-46, 46, 36, 22), (-142, 66, 14, 12), (122, 30, 16, 28)):
        F(d, ell(*H_([(x, y)])[0], rx, ry, 14), C['blush'], op=.55)
    return d


def render(name):
    global STY, C
    STY = STYLES[name]
    C = PALS[STY['pal']]
    soft = STY['soft']
    bg = raster(background()).convert('RGBA')
    if STY['haze']:
        bg = bg.filter(ImageFilter.GaussianBlur(5))
        fog = Image.new('RGBA', (W, H), (150, 140, 205, 255))
        bg = Image.blend(bg, fog, .22)
    frame = bg
    g = raster(glows(soft)).convert('RGBA')
    if soft:
        g = g.filter(ImageFilter.GaussianBlur(26))
    a = np.asarray(frame, np.float32)
    ga = np.asarray(g, np.float32)
    a[..., :3] = a[..., :3] + ga[..., :3] * (ga[..., 3:4] / 255) * (.55 if soft else .25)
    frame = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    mid = D(W, H)
    chair(mid)
    frame = over(frame, raster(mid))
    fig = D(W, H)
    lap(fig)
    amory(fig, soft)
    frame = over(frame, raster(fig))
    if soft:
        s = raster(softfx()).filter(ImageFilter.GaussianBlur(14))
        fm = D(W, H)
        F(fm, FACE, '#ffffff')
        F(fm, H_([(-112, -30), (-122, 6), (-146, 54), (-150, 74), (-136, 88), (-112, 90), (-102, 70)]), '#ffffff')
        F(fm, ell(*H_([(122, 30)])[0], 30, 52, 12), '#ffffff')
        m = np.asarray(raster(fm), np.float32)[..., 3:4] / 255
        sa = np.asarray(s, np.float32)
        a = np.asarray(frame, np.float32)
        k = sa[..., 3:4] / 255 * m * .6
        a[..., :3] = a[..., :3] * (1 - k) + (a[..., :3] * sa[..., :3] / 255) * k
        frame = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    fg = D(W, H)
    foreground(fg)
    fgi = raster(fg)
    if STY['haze']:
        fgi = fgi.filter(ImageFilter.GaussianBlur(4))
    frame = over(frame, fgi)
    out = frame.convert('RGB')
    if STY.get('riso'):
        out = riso(out)
    else:
        out = finish(out, soft)
    out.save(os.path.join(OUT, 'style-%s.png' % name))
    return out


def finish(im, soft):
    a = np.asarray(im, np.float32) / 255
    yy, xx = np.mgrid[0:H, 0:W]
    if soft:
        bloom = np.asarray(im.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(8)).resize((W, H)),
                           np.float32) / 255
        a = a + np.clip(bloom - .6, 0, 1) * .45
        a = a * np.array([1.03, 1.0, .96]) * .95 + np.array([.04, .02, .03])
        vig = 1 - .22 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2) ** 1.3 / 2
        a *= vig[..., None]
        g = np.random.default_rng(3).normal(0, .022, (H, W))
        a += g[..., None]
    else:
        g = np.random.default_rng(3).normal(0, .008, (H, W))
        a += g[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def riso(im):
    """Split the picture into three spot inks (fluorescent pink, yellow, medium blue), halftone each and print
    them slightly out of register on cream paper."""
    paper = np.array([246, 238, 222], np.float32) / 255
    inks = np.array([[255, 72, 176], [255, 216, 0], [50, 85, 200]], np.float32) / 255
    a = np.asarray(im, np.float32) / 255
    la = -np.log(np.clip(a / paper, 1e-3, 1))                     # optical density per channel
    li = -np.log(np.clip(inks, 1e-3, 1))                          # 3 inks x 3 channels
    cov = np.clip(la.reshape(-1, 3) @ np.linalg.pinv(li), 0, 1.6).reshape(H, W, 3)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    outd = np.zeros((H, W, 3), np.float32)
    for i, (ang, off) in enumerate(((15, (2, -1)), (75, (-2, 2)), (45, (0, 0)))):
        c = np.roll(cov[..., i], off, axis=(0, 1))
        t = math.radians(ang)
        u, v = (xx * math.cos(t) + yy * math.sin(t)) / 7, (-xx * math.sin(t) + yy * math.cos(t)) / 7
        screen = (np.cos(u * 2 * math.pi) * np.cos(v * 2 * math.pi) + 1) / 2   # dot screen, 0..1
        on = np.clip((np.clip(c, 0, 1) - screen) * 6 + .5, 0, 1)
        on = np.where(c > 1, 1, on)
        outd += on[..., None] * li[i][None, None, :] * .92
    res = paper * np.exp(-outd)
    grain = np.random.default_rng(5).normal(0, .03, (H, W))[..., None]
    res = np.clip(res + grain * .5, 0, 1)
    return Image.fromarray((res * 255).astype(np.uint8))


def board(ims):
    names = list(ims)
    cw, ch = 540, 960
    font = ImageFont.truetype('/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf', 34)
    small = ImageFont.truetype('/usr/share/fonts/truetype/crosextra/Caladea-Italic.ttf', 24)
    B = Image.new('RGB', (len(names) * (cw + 20) + 20, ch + 520 + 120), '#f3ecdc')
    dr = ImageDraw.Draw(B)
    notes = {'ink-haze': 'brush ink · dry-brush texture · haze, glow',
             'clean-line': 'even line · flat colour · crisp and quiet',
             'riso': 'no black line · 3 spot inks · halftone · off-register'}
    for i, n in enumerate(names):
        x = 20 + i * (cw + 20)
        dr.text((x, 16), '%s  %s' % ('ABC'[i], n), font=font, fill='#170b08')
        dr.text((x, 58), notes.get(n, ''), font=small, fill='#4d140a')
        B.paste(ims[n].resize((cw, ch), Image.LANCZOS), (x, 100))
        crop = ims[n].crop((300, 480, 780, 960)).resize((cw, cw), Image.LANCZOS)
        B.paste(crop.crop((0, 0, cw, 520)), (x, 100 + ch + 20))
    B.save(os.path.join(OUT, 'style-board.png'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    names = sys.argv[1:] or list(STYLES)
    ims = {n: render(n) for n in names}
    if len(ims) > 1:
        board(ims)
