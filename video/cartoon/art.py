"""Cast, books and sets for the test scene: This Side of Paradise -> A Portrait of the Artist."""
import math, random
from PIL import ImageFont
from ink import D, INK, FINE, ell

BLUE, PERI, VIO, DEEP = '#2f5590', '#8f9ad8', '#565a9e', '#2b2a5c'
SKIN, SKIN_D, SKIN_L = '#f08a6c', '#c8573f', '#f9b89d'
CREAM, LILAC, RUST, RUST_D = '#f3ecdc', '#dcd3f0', '#9c3d22', '#74290f'
WARM, SKY, HAIR, ORANGE, NIGHT = '#f6dcb8', '#bcd6ee', '#2a1620', '#c4682e', '#1d2f6b'
MOUTH = '#2a0a0c'
SPINES = [BLUE, RUST, CREAM, ORANGE, SKIN, PERI, LILAC, VIO]
WX, WY, WW, WH = -300, -260, 1680, 2440          # world rectangle every set covers
SERIF_B = '/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf'


def wrap(txt, size, maxw, font=SERIF_B):
    f = ImageFont.truetype(font, int(size))
    lines, cur = [], ''
    for w in txt.split(' '):
        t = (cur + ' ' + w).strip()
        if f.getlength(t) > maxw and cur:
            lines.append(cur)
            cur = w
        else:
            cur = t
    return lines + [cur]


# ---------------------------------------------------------------- books
def cover(d, x, y, w, h, title, author=None, color=ORANGE, ragged=False, small=False, seed=0):
    """The BookJumpr cover: genre band, cream title panel, genre band - inked."""
    rng = random.Random(seed)
    lw = max(2.0, w * 0.014) if not small else 2.2
    pts = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    if ragged:
        pts = [(x, y + 6), (x + w * .3, y - 3), (x + w * .62, y + 5), (x + w - 9, y), (x + w, y + h * .22),
               (x + w - 7, y + h * .5), (x + w + 2, y + h * .8), (x + w - 12, y + h), (x + w * .55, y + h - 6),
               (x + w * .2, y + h + 3), (x + 6, y + h - 4), (x - 2, y + h * .6), (x + 5, y + h * .3)]
    d.fill(pts, color, smooth=False, jit=1.2)
    with d.clip(pts, smooth=False):
        d.rect(x - 4, y + h * .24, w + 8, h * .52, CREAM)
        if not small:
            d.ticks(x, y, w, h * .24, int(w * h / 2600), seed * 3 + 1, ang=90, lw=lw * .55, op=.35)
            d.ticks(x, y + h * .76, w, h * .24, int(w * h / 2600), seed * 3 + 2, ang=90, lw=lw * .55, op=.35)
        if ragged:
            for i in range(3):
                d.crack(x + rng.uniform(.1, .9) * w, y + rng.choice([0.02, .98]) * h, rng.choice([80, 100, 260, 280]),
                        h * .12, seed * 7 + i, lw=lw * .6)
    d.fill(ell(x + w / 2, y + h * .12, w * .15, h * .028, 8), CREAM)
    c, r = (x + w / 2, y + h * .88), w * .07
    d.fill([(c[0], c[1] - r), (c[0] + r, c[1]), (c[0], c[1] + r), (c[0] - r, c[1])], CREAM, smooth=False, jit=.4)
    if not small:
        fs = w * .098
        lines = wrap(title.upper(), fs, w * .86)
        if len(lines) > 5:
            fs = w * .086
            lines = wrap(title.upper(), fs, w * .86)
        n = len(lines) + (1.3 if author else 0)
        y0 = y + h * .5 - (n - 1) / 2 * fs * 1.17 + fs * .34
        for i, ln in enumerate(lines):
            d.text(x + w / 2, y0 + i * fs * 1.17, ln, fs, rot=rng.uniform(-.7, .7), ls=fs * .02)
        if author:
            d.text(x + w / 2, y0 + (len(lines) + .3) * fs * 1.17, author, fs * .62, FINE, weight='normal',
                   style='italic', rot=rng.uniform(-.5, .5))
        d.line([(x, y + h * .24), (x + w, y + h * .24)], lw * .7, smooth=False)
        d.line([(x, y + h * .76), (x + w, y + h * .76)], lw * .7, smooth=False)
    for i in range(len(pts)):
        d.line([pts[i], pts[(i + 1) % len(pts)]], lw, seed=7000 + i, smooth=False, press=.2)


def open_book(title, author, pw=230, ph=320, ragged=False, seed=3, with_cover=True):
    """An open book seen from outside, held up to the reader: back cover, spine, front cover. Pivot: centre."""
    d = D(2 * pw + 140, ph + 120, pw + 70, ph / 2 + 60, seed)
    sp = 26
    # page block showing above and at the sides
    d.shape([(-pw - 4, -ph / 2 - 10), (-sp / 2, -ph / 2 - 16), (sp / 2, -ph / 2 - 16), (pw + 4, -ph / 2 - 10),
             (pw + 6, ph / 2 - 6), (-pw - 6, ph / 2 - 6)], CREAM, 2.5, smooth=False)
    d.ticks(-pw, -ph / 2 - 13, 2 * pw, 6, 40, 1, ang=0, spread=4, lw=1.6, ln=(10, 30))
    if ragged:
        d.shape([(-pw - 20, -ph / 2 + 40), (-pw + 10, -ph / 2 + 30), (-pw + 16, -ph / 2 + 150), (-pw - 16, -ph / 2 + 160)],
                CREAM, 2.5, smooth=False)
        d.shape([(pw - 30, ph / 2 - 30), (pw + 22, ph / 2 - 8), (pw + 10, ph / 2 + 22), (pw - 40, ph / 2 + 4)], CREAM,
                2.5, smooth=False)
    d.box(-pw - sp / 2, -ph / 2, pw, ph, ORANGE, 3.2)                   # back cover (plain)
    d.ticks(-pw - sp / 2, -ph / 2, pw, ph, 55, 2, ang=90, lw=1.6, op=.35)
    r = pw * .07
    d.fill([(-pw / 2 - sp / 2, -r), (-pw / 2 - sp / 2 + r, 0), (-pw / 2 - sp / 2, r), (-pw / 2 - sp / 2 - r, 0)], CREAM,
           smooth=False, jit=.4)
    if with_cover:
        cover(d, sp / 2, -ph / 2, pw, ph, title, author, ragged=ragged, seed=seed)
    d.box(-sp / 2, -ph / 2 - 4, sp, ph + 8, RUST if not ragged else RUST_D, 3.2)   # spine
    for yy in (-ph * .3, ph * .3):
        d.line([(-sp / 2, yy), (sp / 2, yy)], 2.2, smooth=False)
    return d


def hand(shaded=False, flip=False, ring=False, cuff=CREAM, sleeve=BLUE, seed=5, k=1.0):
    """Four fingers wrapped round a cover edge, cuff behind. Pivot: the cover edge, fingers reach toward -x."""
    d = D(190, 260, 95, 130, seed)
    sx = -1 if flip else 1
    P = lambda pts: [(sx * x * k, y * k) for x, y in pts]
    sk, sk2 = (SKIN_D, '#a8432f') if shaded else (SKIN, SKIN_D)
    d.shape(P([(34, -78), (86, -70), (90, 78), (38, 86)]), sleeve, 3.5, smooth=False)
    d.shape(P([(16, -70), (44, -76), (48, 82), (20, 78)]), cuff, 3.2, smooth=False)
    d.dot(sx * 32 * k, 40 * k, 4.5 * k, FINE)
    d.shape(P([(-6, -62), (20, -66), (24, 70), (-4, 68)]), sk, 3.2)          # back of hand
    for i, (y, ln) in enumerate([(-50, 44), (-18, 56), (14, 52), (44, 40)]):
        f = P([(14, y - 13), (-ln * .5, y - 15), (-ln, y - 10), (-ln - 7, y + 1), (-ln, y + 12), (-ln * .5, y + 14),
               (14, y + 13)])
        d.shape(f, sk, 3.0, seed=40 + i)
        d.fill(P([(-ln + 8, y - 8), (-ln - 4, y - 5), (-ln - 6, y + 2), (-ln + 8, y + 3)]), SKIN_L, jit=.2)   # nail
        d.line(P([(-3, y - 12), (3, y - 16), (9, y - 12)]), 2.2, seed=60 + i)                               # knuckle
        d.line(P([(-ln * .5 - 2, y - 9), (-ln * .5, y + 8)]), 2.0, FINE, seed=80 + i, op=.8)                # crease
        d.line(P([(-ln * .5 + 20, y - 7), (-ln * .5 + 21, y + 6)]), 1.8, FINE, seed=90 + i, op=.6)
    if ring:
        d.shape(P([(-22, 2), (-10, 0), (-9, 27), (-22, 26)]), WARM, 2.4, smooth=False)
        d.dot(sx * -16 * k, 14 * k, 3.5 * k, RUST)
    return d


def little_book():
    d = D(120, 160, 60, 80, 9)
    d.box(-40, -58, 80, 116, RUST, 6)
    d.line([(-17, -58), (-17, 58)], 5, smooth=False)
    return d


# ---------------------------------------------------------------- faces
EXPR = {
    'neutral': dict(lid=.72, pup=(0, 1)),
    'blink': dict(lid=0),
    'readL': dict(lid=.5, pup=(-7, 6)),
    'readR': dict(lid=.5, pup=(7, 6)),
    'puzzled': dict(lid=.7, pup=(2, 5), bl=(-16, -3), br=(7, 11), mouth='skew'),
    'sad': dict(lid=.42, pup=(0, 7), bl=(-3, -13), br=(-3, -13), mouth='frown'),
    'shock': dict(wide=True, bl=(-30, -5), br=(-30, -5), mouth='open', jaw=42),
    'joy': dict(lid=.5, pup=(0, 0), bl=(-10, -2), br=(-10, -2), mouth='grin', jaw=12),
    'lookup': dict(lid=1.0, pup=(0, -4), bl=(-16, -3), br=(-16, -3), mouth='o', jaw=6),
}


def eye(d, cx, cy, w, e, side, sk_lid, bags=2):
    h = w * .36
    if e.get('wide'):
        r = w * .66
        d.shape(ell(cx, cy, r, r, 10), LILAC, 3.2)
        d.dot(cx + side * 2, cy + 2, 4.2)
        d.line(ell(cx, cy, r + 2, r + 2, 6, a0=200, a1=340), 6.5, press=.5)
    else:
        lid = e.get('lid', .72)
        alm = [(cx - w / 2, cy + 1), (cx - w / 4, cy - h), (cx + w / 4, cy - h), (cx + w / 2, cy + 1),
               (cx + w / 4, cy + h * .75), (cx - w / 4, cy + h * .75)]
        if lid > 0.05:
            d.fill(alm, LILAC, jit=.3)
            px, py = e.get('pup', (0, 0))
            with d.clip(alm):
                d.fill(ell(cx + px, cy + py - 1, w * .2, w * .22, 8), INK, jit=.3, layer='i')
                ly = cy - h - 4 + (1 - lid) * (1.75 * h + 4)
                d.fill([(cx - w, cy - 2 * h), (cx + w, cy - 2 * h), (cx + w, ly), (cx, ly + 3), (cx - w, ly)], sk_lid,
                       jit=.3, layer='i')
            d.line([(cx - w / 2 - 4, cy + 3), (cx - w / 4, ly + 1), (cx + w / 4, ly + 1), (cx + w / 2 + 5, cy + 2)], 6.2,
                   press=.5)                                                              # heavy upper lash line
            d.line([(cx - w / 2 + 3, cy + 4), (cx, cy + h * .8), (cx + w / 2 - 3, cy + 4)], 2.2, FINE)
        else:
            d.line([(cx - w / 2 - 4, cy), (cx - w / 5, cy + h * .7), (cx + w / 5, cy + h * .7), (cx + w / 2 + 5, cy)],
                   6.2, press=.5)
            for i in (-1, 0, 1):
                d.line([(cx + i * w * .25, cy + h * .7), (cx + i * w * .32, cy + h * 1.1)], 2.2)
        d.line([(cx - w / 2 - 2, cy - h - 9), (cx, cy - h - 15), (cx + w / 2 + 3, cy - h - 8)], 2.2, FINE, op=.85)
    for b in range(bags):                                                                 # stacked eye bags
        yy = cy + h + 9 + b * 9 + (10 if e.get('wide') else 0)
        d.line([(cx - w * .42, yy - 3), (cx, yy + 5), (cx + w * .45, yy - 4)], 2.3 - b * .4, FINE, op=.85)


def brow(d, cx, cy, w, side, e, thick=8.0, color=HAIR):
    dy, tilt = e.get('bl' if side < 0 else 'br', (0, 0))
    xi, xo = cx - side * w * .5, cx + side * w * .55
    d.line([(xi, cy + dy + tilt), (cx, cy + dy - 4), (xo, cy + dy - tilt * .6 + 3)], thick, color, press=.55,
           taper=(0, 1))


def mouth(d, cx, cy, w, e, sk_d):
    kind, jaw = e.get('mouth', 'flat'), e.get('jaw', 0)
    if kind == 'flat':
        d.line([(cx - w / 2, cy + 2), (cx - w / 6, cy - 1), (cx + w / 6, cy + 1), (cx + w / 2, cy - 1)], 4)
        d.line([(cx - w / 5, cy + 12), (cx + w / 5, cy + 12)], 2, FINE, op=.7)
    elif kind == 'frown':
        d.line([(cx - w / 2, cy + 11), (cx - w / 4, cy), (cx + w / 4, cy), (cx + w / 2, cy + 11)], 4.2)
        d.line([(cx - w / 2 - 5, cy + 6), (cx - w / 2 - 2, cy + 18)], 2.2, FINE)
        d.line([(cx + w / 2 + 5, cy + 6), (cx + w / 2 + 2, cy + 18)], 2.2, FINE)
        d.line([(cx - w / 5, cy + 14), (cx + w / 5, cy + 14)], 2, FINE, op=.7)
    elif kind == 'skew':
        d.line([(cx - w / 2, cy + 7), (cx - w / 6, cy + 3), (cx + w / 5, cy - 2), (cx + w / 2, cy - 10)], 4.2)
        d.line([(cx + w / 2 + 4, cy - 18), (cx + w / 2 + 9, cy - 8), (cx + w / 2 + 5, cy + 2)], 2.2, FINE)
        d.line([(cx - w / 5, cy + 15), (cx + w / 6, cy + 12)], 2, FINE, op=.7)
    elif kind == 'o':
        d.shape(ell(cx, cy + jaw * .5, w * .2, w * .16 + jaw * .5, 8), MOUTH, 3.2)
    elif kind == 'open':
        rx, ry = w * .5, jaw * .62 + 6
        cy2 = cy + jaw * .5
        rim = ell(cx, cy2, rx, ry, 10)
        d.shape(rim, sk_d, 3.4)
        inner = ell(cx, cy2, rx - 6, ry - 5, 10)
        d.fill(inner, MOUTH, jit=.3)
        with d.clip(inner):
            d.fill(ell(cx + 2, cy2 + ry * .65, rx * .6, ry * .5, 8), '#d9604f', jit=.4)
            d.line([(cx - 2, cy2 + ry * .3), (cx, cy2 + ry * .8)], 2, FINE, layer='f')
            tw = (rx * 2 - 16) / 5
            for i in range(5):
                x = cx - rx + 8 + i * tw
                d.shape([(x + 1, cy2 - ry - 2), (x + tw - 1, cy2 - ry - 2), (x + tw - 2, cy2 - ry * .52), (x + 2, cy2 - ry * .52)],
                        CREAM, 1.8, smooth=False, jit=.4)
                d.shape([(x + 3, cy2 + ry + 2), (x + tw - 3, cy2 + ry + 2), (x + tw - 4, cy2 + ry * .68), (x + 4, cy2 + ry * .68)],
                        CREAM, 1.8, smooth=False, jit=.4)
    elif kind == 'grin':
        top = [(cx - w * .62, cy - 6), (cx - w * .3, cy + 1), (cx + w * .3, cy + 1), (cx + w * .62, cy - 6)]
        bot = [(cx + w * .4, cy + 16 + jaw), (cx, cy + 24 + jaw), (cx - w * .4, cy + 16 + jaw)]
        shp = top + bot
        d.shape(shp, MOUTH, 3.4)
        with d.clip(shp):
            d.rect(cx - w, cy - 10, 2 * w, 13, sk_d)                                     # gums
            tw = w * 1.1 / 6
            for i in range(6):
                x = cx - w * .55 + i * tw
                d.shape([(x, cy + 1), (x + tw, cy + 1), (x + tw - 1, cy + 15), (x + 1, cy + 15)], CREAM, 1.8,
                        smooth=False, jit=.4)
            d.fill(ell(cx, cy + 30 + jaw, w * .3, 12, 8), '#d9604f', jit=.4)
        d.line([(cx - w * .7, cy - 14), (cx - w * .66, cy - 2)], 2.2, FINE)
        d.line([(cx + w * .7, cy - 14), (cx + w * .66, cy - 2)], 2.2, FINE)


def amory_head(expr):
    """Thin, long, hungover: centre-parted slick hair, long nose, stacked eye bags. Pivot: under the chin."""
    e = EXPR[expr]
    j = e.get('jaw', 0)
    d = D(440, 560, 220, 470, 21)
    for sx in (-1, 1):                                                                   # ears
        ear = [(sx * 138, -275), (sx * 172, -290), (sx * 186, -240), (sx * 170, -180), (sx * 140, -190)]
        d.shape(ear, SKIN if sx < 0 else SKIN_D, 3.4)
        d.line([(sx * 160, -265), (sx * 170, -235), (sx * 156, -205)], 2.2, FINE)
    head = [(0, -12 + j), (66, -34 + j), (108, -104 + j * .6), (133, -196), (146, -292), (122, -372), (52, -412),
            (-52, -414), (-124, -370), (-148, -290), (-138, -198), (-112, -108 + j * .6), (-70, -36 + j)]
    d.fill(head, SKIN, seed=1)
    with d.clip(head):
        d.fill([(40, -430), (95, -300), (62, -230), (86, -150), (58, -70 + j), (20, 0 + j), (200, 0 + j), (200, -430)],
               SKIN_D, smooth=False, jit=.5)                                             # cast shadow, hard edge
        d.fill(ell(-62, -330, 46, 26, 8, rot=-20), SKIN_L, jit=.5)                       # brow bone
        d.fill(ell(-84, -168, 26, 38, 8, rot=10), SKIN_L, jit=.5)                        # cheekbone
        d.dots(-120, -120, 240, 95 + j, 60, 3, r=(1.0, 1.9), color=HAIR, op=.5)          # stubble
        d.ticks(-110, -110, 220, 80 + j, 36, 4, ln=(4, 7), ang=80, lw=1.6, color=HAIR, op=.55)
        d.dots(-120, -330, 240, 150, 26, 5, r=(.8, 1.4), op=.45)                         # pores
    d.line(head, 4.2, seed=1, closed=True)
    hair = [(-150, -262), (-158, -330), (-128, -396), (-56, -438), (-4, -424), (50, -442), (128, -396), (158, -330),
            (150, -262), (139, -246), (128, -306), (88, -346), (24, -356), (0, -384), (-24, -356), (-88, -346),
            (-128, -306), (-139, -246)]
    d.fill(hair, HAIR, smooth=False, jit=1.4, layer='i')
    for sx in (-1, 1):                                                                   # barbed sideburns
        for i in range(3):
            d.fill([(sx * 146, -262 + i * 9), (sx * 126, -252 + i * 10), (sx * 143, -272 + i * 9)], HAIR, smooth=False,
                   jit=.5)
    d.line([(-110, -385), (-60, -412), (-20, -400)], 3, VIO, op=.9)                      # shine
    d.line([(40, -410), (90, -396), (120, -360)], 2.4, VIO, op=.8)
    d.line([(0, -424), (0, -384)], 2.2, CREAM, op=.8, smooth=False)
    d.line([(-60, -300), (0, -306), (56, -298)], 2, FINE, op=.6)                         # forehead lines
    d.line([(-40, -286), (10, -290)], 1.8, FINE, op=.5)
    for sx in (-1, 1):
        eye(d, sx * 44, -214, 46, e, sx, SKIN_D)
        brow(d, sx * 46, -256, 60, sx, e)
    d.fill([(-6, -206), (8, -206), (14, -150), (-4, -140)], SKIN_L, jit=.5)              # nose bridge light
    d.line([(10, -212), (15, -170), (24, -138), (12, -124), (-2, -128)], 4)              # long nose
    d.line([(-22, -134), (-14, -124), (-4, -128)], 3.2)
    d.fill(ell(-10, -130, 4, 2.6, 6), INK, jit=.2, layer='i')
    d.fill(ell(13, -129, 4, 2.6, 6), INK, jit=.2, layer='i')
    d.line([(-36, -128), (-48, -100 + j * .3), (-44, -72 + j * .6)], 2.2, FINE, op=.8)   # nose-to-jowl folds
    d.line([(38, -128), (50, -100 + j * .3), (46, -72 + j * .6)], 2.2, FINE, op=.8)
    mouth(d, 2, -82 + j * .25, 64, e, SKIN_D)
    d.line([(-14, -40 + j), (2, -36 + j), (16, -41 + j)], 2.2, FINE, op=.8)              # chin
    return d


def boy_head(expr):
    """Stephen as a small boy: huge round head, round spectacles, a fringe, freckles. Pivot: under the chin."""
    e = EXPR[expr]
    j = e.get('jaw', 0) * .6
    d = D(480, 480, 240, 410, 31)
    for sx in (-1, 1):
        ear = [(sx * 170, -200), (sx * 212, -222), (sx * 222, -165), (sx * 196, -118), (sx * 168, -130)]
        d.shape(ear, SKIN_D if sx < 0 else SKIN, 3.4)
        d.line([(sx * 194, -196), (sx * 204, -165), (sx * 188, -140)], 2.2, FINE)
    head = [(0, -8 + j), (80, -22 + j), (146, -76 + j * .5), (178, -160), (172, -252), (120, -326), (40, -352),
            (-50, -350), (-126, -322), (-174, -250), (-180, -160), (-148, -76 + j * .5), (-82, -22 + j)]
    d.fill(head, SKIN, seed=1)
    with d.clip(head):
        d.fill([(-240, -400), (-70, -400), (-112, -250), (-76, -150), (-104, -60 + j), (-60, 10 + j), (-240, 10 + j)],
               SKIN_D, smooth=False, jit=.5)                                             # lamp is on his right
        d.fill(ell(96, -112, 34, 26, 8), SKIN_L, jit=.5)
        d.fill(ell(40, -300, 60, 22, 8, rot=8), SKIN_L, jit=.5)
        d.dots(-120, -122, 240, 46, 30, 3, r=(1.3, 2.4), color=RUST, op=.7)              # freckles
    d.line(head, 4.2, seed=1, closed=True)
    hair = [(-182, -200), (-190, -280), (-140, -352), (-50, -386), (50, -388), (134, -356), (184, -286), (180, -204),
            (160, -262), (118, -246), (92, -288), (52, -250), (22, -296), (-18, -252), (-56, -292), (-92, -250),
            (-128, -280), (-160, -250)]
    d.fill(hair, HAIR, smooth=False, jit=1.4, layer='i')
    d.fill([(30, -384), (52, -428), (70, -382)], HAIR, smooth=False, jit=.8, layer='i')             # cowlick
    d.line([(-120, -330), (-60, -360), (0, -352)], 3, VIO, op=.9)
    for sx in (-1, 1):
        eye(d, sx * 62, -168, 40, e, sx, SKIN_D, bags=1)
        brow(d, sx * 62, -232, 52, sx, e, thick=6.5)
        d.fill(ell(sx * 62, -166, 50, 50, 12), LILAC, op=.22, jit=.3)                    # lens
        d.line(ell(sx * 62, -166, 50, 50, 12), 4.4, closed=True, seed=300 + sx)
        d.line([(sx * 86, -196), (sx * 94, -180)], 3, CREAM, op=.9)                      # glint
        d.line([(sx * 112, -170), (sx * 176, -186)], 3.2, smooth=False)
    d.line([(-12, -176), (0, -184), (12, -176)], 4)
    d.line([(-8, -112), (0, -100), (12, -104), (14, -116)], 3.4)                         # button nose
    mouth(d, 0, -62 + j * .3, 52, e, SKIN_D)
    return d


# ---------------------------------------------------------------- bodies
def amory_body():
    """Dressing gown, long neck, cream shirt. Pivot: the waist."""
    d = D(520, 700, 260, 640, 41)
    neck = [(-40, -470), (-36, -585), (38, -585), (42, -470)]
    d.shape(neck, SKIN, 3.6, smooth=False)
    with d.clip(neck, smooth=False):
        d.fill([(6, -600), (60, -600), (60, -440), (-8, -440), (14, -520)], SKIN_D, smooth=False, jit=.4)
    d.line([(-6, -536), (2, -524), (-4, -510)], 2.2, FINE)
    gown = [(-46, -480), (-150, -452), (-178, -380), (-170, -200), (-182, 20), (182, 20), (170, -200), (178, -380),
            (150, -452), (46, -480), (0, -430)]
    d.fill(gown, BLUE, smooth=False)
    with d.clip(gown, smooth=False):
        d.fill([(40, -500), (200, -500), (200, 40), (96, 40), (130, -200), (96, -330)], DEEP, smooth=False, jit=.5, op=.55)
        rng = random.Random(4)
        for r in range(9):                                                                # medallion pattern
            for c in range(7):
                x, y = -190 + c * 62 + (r % 2) * 31, -450 + r * 56
                d.fill([(x, y - 9), (x + 7, y), (x, y + 9), (x - 7, y)], CREAM, smooth=False, jit=.6, op=.9)
                d.dot(x, y, 2.2, RUST)
                for a in (45, 135, 225, 315):
                    d.line([(x + 12 * math.cos(math.radians(a)), y + 12 * math.sin(math.radians(a))),
                            (x + 19 * math.cos(math.radians(a)), y + 19 * math.sin(math.radians(a)))], 2, CREAM, op=.8,
                           smooth=False)
    for i in range(len(gown)):
        d.line([gown[i], gown[(i + 1) % len(gown)]], 4, seed=500 + i, smooth=False, press=.2)
    shirt = [(-44, -482), (0, -300), (44, -482), (0, -452)]
    d.shape(shirt, CREAM, 3.2, smooth=False)
    for sx in (-1, 1):                                                                    # collar points + lapels
        d.shape([(sx * 44, -486), (sx * 8, -462), (sx * 30, -420), (sx * 58, -452)], CREAM, 3.2, smooth=False)
        d.shape([(sx * 60, -474), (sx * 96, -440), (sx * 44, -160), (0, -120), (0, -300)], VIO, 3.6, smooth=False)
        d.ticks(sx * 50 - 30, -430, 60, 260, 16, 7 + sx, ang=75, lw=1.8, op=.5)
    d.shape([(-184, -30), (184, -30), (184, 12), (-184, 12)], RUST, 3.4, smooth=False)   # sash
    d.shape([(-20, -34), (20, -34), (16, 16), (-16, 16)], RUST_D, 3, smooth=False)
    return d


def sleeve(flip=False, shaded=False, seed=43):
    """Upper arm down to an elbow resting on the chair, forearm foreshortened. Pivot: the shoulder."""
    d = D(300, 480, 90 if not flip else 210, 60, seed)
    sx = -1 if flip else 1
    pts = [(sx * x, y) for x, y in [(-46, 4), (8, -34), (62, -6), (122, 110), (166, 262), (172, 342), (132, 388),
                                    (82, 362), (60, 300), (50, 200), (-4, 96)]]
    d.fill(pts, BLUE)
    with d.clip(pts):
        if shaded:
            d.rect(-300, -80, 600, 560, DEEP, op=.5)
        for r in range(8):
            for c in range(5):
                x, y = sx * (-60 + c * 62 + (r % 2) * 31), -30 + r * 56
                d.fill([(x, y - 9), (x + 7, y), (x, y + 9), (x - 7, y)], CREAM, smooth=False, jit=.6, op=.9)
                d.dot(x, y, 2.2, RUST)
    d.line(pts, 4, closed=True, seed=3)
    d.line([(sx * 70, 210), (sx * 100, 250), (sx * 96, 300)], 2.4, FINE)                 # elbow folds
    d.line([(sx * 60, 170), (sx * 84, 190)], 2.2, FINE)
    return d


def amory_lap():
    """Plaid blanket over the knees, slippers. World coordinates."""
    d = D(700, 620, -210, -1230, 45)
    bl = [(292, 1262), (788, 1262), (836, 1500), (806, 1744), (276, 1744), (246, 1500)]
    for x in (400, 610):
        d.shape([(x, 1736), (x + 76, 1730), (x + 96, 1790), (x - 14, 1794)], RUST_D, 3.4)
        d.ticks(x, 1745, 70, 30, 8, x, ang=20, lw=1.8)
    d.fill(bl, CREAM, smooth=False)
    with d.clip(bl, smooth=False):
        for i in range(8):
            d.rect(250 + i * 78, 1240, 26, 520, BLUE, op=.75)
            d.rect(240, 1262 + i * 66, 620, 22, BLUE, op=.6)
            d.line([(288 + i * 78, 1240), (288 + i * 78, 1760)], 3, RUST, smooth=False, layer='f')
            d.line([(240, 1300 + i * 66), (860, 1300 + i * 66)], 3, RUST, smooth=False, layer='f')
        d.fill([(620, 1240), (860, 1240), (860, 1760), (720, 1760), (760, 1500)], DEEP, smooth=False, op=.35)
        d.ticks(250, 1262, 580, 480, 90, 3, ang=45, lw=1.6, op=.4)
    for i in range(len(bl)):
        d.line([bl[i], bl[(i + 1) % len(bl)]], 4, seed=i, smooth=False, press=.2)
    d.line([(540, 1290), (530, 1500), (545, 1730)], 3, FINE)                             # between the knees
    d.line([(330, 1500), (420, 1470), (500, 1492)], 2.6, FINE)
    d.line([(600, 1490), (680, 1466), (770, 1500)], 2.6, FINE)
    return d


def boy_body():
    """Dark jacket, big Eton collar. Pivot: the waist (hidden behind the table)."""
    d = D(420, 440, 210, 380, 51)
    d.shape([(-34, -300), (-30, -352), (30, -352), (34, -300)], SKIN_D, 3.4, smooth=False)
    jk = [(-50, -312), (-128, -286), (-162, -200), (-170, 40), (170, 40), (162, -200), (128, -286), (50, -312)]
    d.fill(jk, BLUE, smooth=False)
    with d.clip(jk, smooth=False):
        d.fill([(-220, -330), (-40, -330), (-80, -100), (-50, 60), (-220, 60)], DEEP, smooth=False, op=.6)
        d.ticks(-170, -300, 340, 340, 110, 2, ang=60, ln=(5, 9), lw=1.8, color=DEEP, op=.7)   # tweed
    for i in range(len(jk)):
        d.line([jk[i], jk[(i + 1) % len(jk)]], 4, seed=i, smooth=False, press=.2)
    for sx in (-1, 1):
        d.shape([(sx * 4, -318), (sx * 62, -326), (sx * 112, -276), (sx * 84, -236), (sx * 6, -262)], CREAM, 3.4)
    d.shape([(-16, -266), (16, -266), (22, -216), (0, -200), (-22, -216)], RUST, 3.2, smooth=False)   # bow
    d.line([(0, -200), (0, 30)], 3, smooth=False)
    for y in (-150, -90, -30):
        d.dot(12, y, 5, CREAM)
    return d


# ---------------------------------------------------------------- set dressing
def stack(d, x, base, n, seed, w=200, hh=(30, 46)):
    rng = random.Random(seed)
    y = base
    for i in range(n):
        h = rng.uniform(*hh)
        bw = w * rng.uniform(.72, 1.0)
        bx = x + (w - bw) * rng.random()
        col = rng.choice(SPINES)
        y -= h
        if rng.random() < .35:                                                           # page edge toward us
            d.box(bx, y, bw, h, CREAM, 3)
            d.ticks(bx + 6, y + 4, bw - 12, h - 8, int(bw / 12), seed * 31 + i, ang=0, spread=3, ln=(20, 60), lw=1.5, op=.5)
            d.box(bx, y, 12, h, col, 2.6)
        else:
            d.box(bx, y, bw, h, col, 3)
            d.line([(bx + bw * .16, y + 2), (bx + bw * .16, y + h - 2)], 2.2, smooth=False)
            d.line([(bx + bw * .84, y + 2), (bx + bw * .84, y + h - 2)], 2.2, smooth=False)
            if col != CREAM:
                d.rect(bx + bw * .3, y + h * .32, bw * .4, h * .36, CREAM, op=.85)
    return y


def spine_row(d, x0, x1, base, seed, hh=(120, 170)):
    rng = random.Random(seed)
    x = x0
    while x < x1 - 20:
        w, h = rng.uniform(20, 46), rng.uniform(*hh)
        col = rng.choice(SPINES)
        if rng.random() < .12 and x + h < x1:                                            # a book lying flat
            d.box(x, base - w, h * .8, w, col, 2.6)
            x += h * .8 + 2
            continue
        d.box(x, base - h, w, h, col, 2.6)
        d.line([(x + 3, base - h * .8), (x + w - 3, base - h * .8)], 2, smooth=False)
        d.line([(x + 3, base - h * .2), (x + w - 3, base - h * .2)], 2, smooth=False)
        x += w + rng.choice([0, 0, 2])


def sparkle(d, x, y, r, color='#fffaf0'):
    d.fill([(x, y - r), (x + r * .16, y - r * .16), (x + r, y), (x + r * .16, y + r * .16), (x, y + r),
            (x - r * .16, y + r * .16), (x - r, y), (x - r * .16, y - r * .16)], color, smooth=False, jit=.3, layer='i')


def world():
    return D(WW, WH, -WX, -WY)


def set1_back():
    """A New York room, about 1919, by day: one warm shaft from the window across a cool wall."""
    d = world()
    d.rect(WX, WY, WW, 1760, VIO)
    d.fill([(250, 150), (1380, 1050), (1380, 1500), (900, 1500), (250, 800)], WARM, smooth=False)
    for r in range(22):                                                                   # wallpaper medallions
        for c in range(20):
            x, y = WX + 40 + c * 86 + (r % 2) * 43, WY + 30 + r * 78
            d.line([(x - 9, y), (x, y - 12), (x + 9, y), (x, y + 12), (x - 9, y)], 1.8, FINE, op=.33, smooth=False)
            d.dot(x, y, 1.8, FINE, .4)
    d.rect(WX, 1500, WW, 700, '#3d3a70')                                                 # floor in shadow
    d.fill([(900, 1500), (1380, 1500), (1380, 2180), (1240, 2180)], '#e7a583', smooth=False)
    for i in range(15):                                                                   # plank seams and grain
        x = 540 + (i - 7) * 150
        d.line([(540 + (i - 7) * 118, 1500), (x + (i - 7) * 60, 2180)], 2.6, op=.75, smooth=False)
    d.ticks(WX, 1520, WW, 640, 240, 1, ang=86, spread=6, ln=(12, 34), lw=1.8, op=.5)
    d.shape(ell(540, 1830, 640, 250, 14), BLUE, 3.6)                                     # rug
    d.line(ell(540, 1830, 590, 216, 14), 3, CREAM, closed=True, op=.9, layer='f')
    for a in range(0, 360, 12):
        x, y = 540 + 615 * math.cos(math.radians(a)), 1830 + 233 * math.sin(math.radians(a))
        d.fill([(x, y - 8), (x + 8, y), (x, y + 8), (x - 8, y)], RUST, smooth=False, jit=.6)
    d.rect(WX, 1440, WW, 62, DEEP)
    d.line([(WX, 1440), (1380, 1440)], 3.2, smooth=False)
    d.line([(WX, 1502), (1380, 1502)], 3.6, smooth=False)
    # window
    d.box(-190, 110, 470, 730, CREAM, 4)
    win = [(-160, 140), (250, 140), (250, 790), (-160, 790)]
    d.fill(win, SKY, smooth=False)
    with d.clip(win, smooth=False):
        sk = [(-160, 800), (-160, 520), (-100, 520), (-100, 430), (-30, 430), (-30, 560), (40, 560), (40, 380),
              (120, 380), (120, 610), (190, 610), (190, 480), (250, 480), (250, 800)]
        d.shape(sk, PERI, 3, smooth=False)
        d.shape([(52, 330), (108, 330), (104, 380), (56, 380)], VIO, 2.6, smooth=False)   # water tower
        d.fill([(50, 330), (80, 304), (110, 330)], VIO, smooth=False)
        for bx, by, n in ((-90, 450, 5), (50, 410, 7), (200, 505, 5), (-150, 545, 4), (130, 640, 3)):
            for k in range(n):
                d.rect(bx, by + k * 44, 13, 20, CREAM, op=.8)
                d.rect(bx + 26, by + k * 44, 13, 20, CREAM, op=.8)
        d.shape(ell(-70, 230, 70, 22, 8), CREAM, 2.2)                                    # cloud
    for i in range(4):
        d.line([win[i], win[(i + 1) % 4]], 3.4, seed=i, smooth=False)
    d.box(38, 140, 14, 650, CREAM, 2.6)
    d.box(-160, 452, 410, 14, CREAM, 2.6)
    d.box(-210, 836, 510, 34, CREAM, 3.6)                                                # sill
    # wall-hung bookcase, above the shaft
    d.box(790, -60, 600, 590, DEEP, 4)
    for s in range(3):
        base = 120 + s * 190
        spine_row(d, 806, 1376, base, 70 + s)
        d.box(790, base, 600, 16, RUST_D, 3)
    d.box(430, 60, 190, 240, RUST_D, 3.6)                                                # a framed print
    d.box(450, 80, 150, 200, CREAM, 2.4)
    d.shape(ell(525, 190, 44, 60, 9), PERI, 2.4)
    d.line([(500, 250), (525, 150), (552, 250)], 2.4, FINE)
    d.crack(700, -250, 80, 190, 5)
    return d


def curtain(color=RUST, seed=61, h=760):
    """Pivot: the rod."""
    d = D(260, h + 80, 130, 30, seed)
    pts = [(-90, 0), (90, 0), (100, h * .5), (84, h), (40, h - 16), (0, h + 4), (-44, h - 14), (-96, h), (-104, h * .5)]
    d.fill(pts, color)
    with d.clip(pts):
        d.fill([(10, -10), (130, -10), (130, h + 20), (40, h + 20), (26, h * .5)], RUST_D, smooth=False, op=.75)
        for r in range(12):
            for c in range(4):
                sparkle(d, -70 + c * 50 + (r % 2) * 25, 40 + r * 68, 9, WARM)
    d.line(pts, 4, closed=True, seed=1)
    for x in (-50, -4, 46):
        d.line([(x, 14), (x + 8, h * .5), (x - 4, h - 20)], 2.6, FINE)
    d.box(-120, -16, 240, 18, DEEP, 3)
    return d


def set1_mid():
    """The wingback chair, lamp table and the stacks around it."""
    d = world()
    for x in (250, 800):
        d.box(x, 1712, 34, 60, DEEP, 3)
    back = [(232, 1500), (200, 1100), (214, 700), (286, 524), (430, 468), (650, 468), (794, 524), (866, 700),
            (880, 1100), (848, 1500)]
    d.fill(back, RUST)
    with d.clip(back):
        d.fill([(600, 400), (900, 400), (900, 1520), (700, 1520), (760, 1000)], RUST_D, smooth=False)
        for r in range(11):                                                               # brocade scrolls
            for c in range(8):
                x, y = 230 + c * 86 + (r % 2) * 43, 500 + r * 92
                d.line([(x - 16, y + 6), (x - 6, y - 12), (x + 8, y - 4), (x + 2, y + 8), (x + 14, y + 12)], 2.4, WARM, op=.7)
                d.dot(x + 20, y - 12, 2.6, WARM, .8)
    d.line(back, 4.4, closed=True, seed=2)
    for x in (360, 540, 720):                                                             # buttons
        d.dot(x, 620, 6, RUST_D)
        d.line([(x - 12, 610), (x, 622), (x + 12, 610)], 2, FINE)
    for sx, col in ((-1, RUST), (1, RUST_D)):
        cx = 540 + sx * 300
        arm = [(cx - 84, 1180), (cx - 40, 1128), (cx + 46, 1130), (cx + 86, 1190), (cx + 80, 1560), (cx - 78, 1560)]
        d.shape(arm, col, 4.2)
        d.line(ell(cx, 1196, 50, 40, 8), 2.6, FINE, closed=True)
        d.ticks(cx - 60, 1260, 120, 280, 14, 8 + sx, ang=90, lw=2, color=WARM, op=.5)
    d.box(226, 1540, 628, 180, RUST_D, 4)
    d.ticks(232, 1690, 616, 28, 60, 9, ang=90, spread=5, ln=(14, 24), lw=2.2, color=WARM, op=.8)   # fringe
    # lamp table
    d.box(990, 1262, 20, 440, DEEP, 3)
    d.shape([(930, 1700), (1000, 1672), (1070, 1700), (1060, 1722), (940, 1722)], DEEP, 3.4, smooth=False)
    d.shape(ell(1000, 1256, 128, 30, 12), RUST_D, 3.8)
    d.ticks(890, 1240, 220, 30, 18, 10, ang=0, spread=6, ln=(14, 30), lw=1.6, op=.6)
    d.shape([(978, 1150), (1022, 1150), (1034, 1246), (966, 1246)], BLUE, 3.4, smooth=False)
    d.shape([(950, 1010), (1050, 1010), (1086, 1150), (914, 1150)], CREAM, 3.8, smooth=False)
    d.ticks(916, 1142, 168, 20, 26, 11, ang=90, spread=5, ln=(10, 18), lw=2, color=RUST, op=.9)
    for i in range(5):
        d.line([(962 + i * 19, 1018), (934 + i * 33, 1140)], 1.8, FINE, op=.5, smooth=False)
    sparkle(d, 1052, 1148, 22)
    d.shape([(900, 1196), (936, 1196), (932, 1250), (904, 1250)], LILAC, 2.8, smooth=False)   # tumbler
    d.rect(905, 1224, 27, 24, ORANGE, op=.85)
    d.shape(ell(1078, 1250, 34, 10, 8), CREAM, 2.8)                                      # ashtray
    d.shape([(1066, 1242), (1112, 1228), (1114, 1235), (1068, 1249)], CREAM, 2.2, smooth=False)
    d.dot(1114, 1231, 3.5, ORANGE)
    # stacks on the floor
    stack(d, -230, 1760, 9, 21, 190)
    top = stack(d, 20, 1840, 6, 22, 210)
    d.shape([(40, top - 6), (120, top - 44), (200, top - 6)], ORANGE, 3, smooth=False)   # a book left face-down
    stack(d, 1130, 1830, 5, 23, 200)
    return d


def set1_fg():
    d = world()
    stack(d, -300, 2200, 9, 31, 400, (52, 74))
    stack(d, 1010, 2200, 6, 32, 380, (52, 74))
    return d


def smoke(seed=0):
    d = D(120, 260, 60, 250, 70 + seed)
    d.line([(0, 0), (-14, -50), (12, -100), (-10, -150), (8, -200), (-2, -240)], 9, CREAM, op=.5, press=.6, wob=2)
    d.line([(4, -20), (16, -70), (-6, -120), (14, -180)], 4, CREAM, op=.4, press=.6, wob=2)
    return d


def set2_back():
    """A Dublin parlour in the evening: lamp-salmon light, cobalt shadow, a pale moon in the window."""
    d = world()
    d.rect(WX, WY, WW, WH, BLUE)
    d.fill(ell(210, 800, 560, 600, 16), '#f3a58c', jit=2)
    for r in range(18):                                                                   # floral wallpaper
        for c in range(17):
            x, y = WX + 50 + c * 100 + (r % 2) * 50, WY + 40 + r * 82
            for a in range(0, 360, 72):
                d.line([(x + 5 * math.cos(math.radians(a)), y + 5 * math.sin(math.radians(a))),
                        (x + 15 * math.cos(math.radians(a)), y + 15 * math.sin(math.radians(a)))], 3, INK, op=.3, smooth=False)
            d.dot(x, y, 2.6, INK, .4)
            d.line([(x, y + 18), (x + 8, y + 34), (x - 2, y + 46)], 1.8, INK, op=.25)
    d.rect(WX, 1050, WW, 1200, VIO)                                                      # wainscot
    d.fill([(WX, 1050), (520, 1050), (700, 1300), (WX, 1300)], '#b9799a', smooth=False)
    d.box(WX, 1040, WW, 40, DEEP, 3.4)
    for x in range(WX + 60, 1380, 240):
        d.line([(x, 1090), (x, 1300)], 2.6, smooth=False, op=.8)
    # window
    d.box(770, 120, 520, 800, DEEP, 4)
    win = [(804, 154), (1256, 154), (1256, 886), (804, 886)]
    d.fill(win, NIGHT, smooth=False)
    with d.clip(win, smooth=False):
        for rr, op in ((150, .10), (112, .16), (84, .26)):
            d.fill(ell(1040, 370, rr, rr, 14), LILAC, op=op, jit=.5)                     # halo
        d.fill(ell(1040, 370, 58, 58, 12), CREAM, jit=.6)
        d.fill(ell(1022, 356, 12, 9, 6), LILAC, op=.6)
        d.dots(804, 154, 452, 380, 22, 4, r=(1.5, 3), color=CREAM, op=.9)
        roofs = [(804, 900), (804, 700), (880, 640), (960, 700), (960, 740), (1030, 690), (1100, 740), (1100, 660),
                 (1190, 600), (1256, 650), (1256, 900)]
        d.shape(roofs, DEEP, 3, smooth=False)
        for cx in (900, 1130):
            d.box(cx, 580, 34, 90, DEEP, 2.6)
            d.line([(cx + 16, 574), (cx + 4, 530), (cx + 26, 490), (cx + 10, 440)], 7, LILAC, op=.4, press=.6, wob=2)
        for wx, wy in ((850, 760), (1000, 790), (1150, 720), (1200, 800)):
            d.rect(wx, wy, 20, 28, WARM)
    for i in range(4):
        d.line([win[i], win[(i + 1) % 4]], 3.4, seed=i, smooth=False)
    d.box(1022, 154, 16, 732, DEEP, 2.6)
    d.box(804, 500, 452, 16, DEEP, 2.6)
    d.box(740, 906, 580, 40, DEEP, 3.6)
    # oval family portrait
    d.shape(ell(330, 330, 150, 190, 14), RUST_D, 4)
    d.shape(ell(330, 330, 122, 160, 14), CREAM, 2.8)
    with d.clip(ell(330, 330, 122, 160, 14)):
        d.shape([(210, 520), (240, 420), (330, 380), (420, 420), (450, 520)], DEEP, 2.6)
        d.shape(ell(330, 300, 62, 78, 10), '#b9799a', 2.6)
        d.fill([(268, 330), (330, 420), (392, 330), (372, 300), (330, 344), (288, 300)], HAIR, jit=1)   # beard
        d.fill(ell(330, 236, 66, 30, 8), HAIR, jit=1)
    return d


def set2_table():
    """The parlour table: plaid cloth, oil lamp, and the island cave made of tissue and chocolate foil."""
    d = world()
    top = [(WX, 1210), (1380, 1210), (1380, 1300), (WX, 1300)]
    d.fill(top, '#f1c7a6', smooth=False)
    d.fill([(520, 1210), (1380, 1210), (1380, 1300), (640, 1300)], '#b9799a', smooth=False)
    d.line([(WX, 1210), (1380, 1210)], 3.6, smooth=False)
    cloth = [(WX, 1296), (1380, 1296), (1380, 2180), (WX, 2180)]
    d.fill(cloth, RUST, smooth=False)
    with d.clip(cloth, smooth=False):
        for i in range(24):
            d.rect(WX + i * 74, 1290, 24, 900, CREAM, op=.8)
            d.line([(WX + 46 + i * 74, 1290), (WX + 46 + i * 74, 2180)], 3, BLUE, smooth=False, layer='f')
        for i in range(13):
            d.rect(WX, 1330 + i * 74, WW, 24, CREAM, op=.65)
            d.line([(WX, 1376 + i * 74), (1380, 1376 + i * 74)], 3, BLUE, smooth=False, layer='f')
        d.fill([(560, 1290), (1380, 1290), (1380, 2180), (760, 2180)], DEEP, smooth=False, op=.45)
    d.line([(WX, 1298), (1380, 1298)], 4, smooth=False)
    for x in (-60, 300, 700, 1080):
        d.line([(x, 1320), (x + 20, 1700), (x - 10, 2160)], 2.8, FINE, op=.8)
    # oil lamp
    d.shape([(120, 1216), (240, 1216), (226, 1180), (206, 1150), (154, 1150), (134, 1180)], ORANGE, 3.8)
    d.shape(ell(180, 1120, 62, 40, 10), ORANGE, 3.8)
    d.line([(134, 1112), (180, 1100), (226, 1112)], 2.4, FINE)
    d.shape([(150, 1084), (210, 1084), (204, 1060), (156, 1060)], RUST_D, 3, smooth=False)
    ch = [(152, 1060), (140, 990), (158, 930), (166, 850), (194, 850), (202, 930), (220, 990), (208, 1060)]
    d.fill(ch, LILAC, op=.45)
    d.line(ch, 3.4, closed=True, seed=4)
    d.line([(160, 1040), (152, 992), (166, 940)], 3, CREAM, op=.9)
    # the island cave
    d.shape([(700, 1226), (724, 1090), (790, 990), (880, 946), (980, 968), (1050, 1050), (1090, 1160), (1100, 1226)],
            RUST, 4)
    d.shape([(740, 1226), (760, 1110), (816, 1030), (884, 1000), (960, 1020), (1010, 1090), (1040, 1226)], LILAC, 3.2)
    d.shape([(790, 1226), (806, 1130), (850, 1070), (896, 1056), (944, 1080), (972, 1140), (984, 1226)], ORANGE, 3.2)
    d.shape([(836, 1226), (846, 1160), (874, 1118), (900, 1110), (928, 1124), (946, 1166), (950, 1226)], DEEP, 3.2)
    d.ticks(710, 980, 380, 240, 46, 6, ang=70, spread=50, ln=(8, 16), lw=2, op=.55)      # tissue creases
    for x, y, r, a in ((730, 1120, 44, -20), (1000, 1010, 40, 30), (1064, 1150, 46, 12), (800, 1010, 36, -40)):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        d.shape([(x - r * ca, y - r * sa), (x - r * ca + 8 * sa, y - r * sa - 8 * ca), (x + r * ca + 8 * sa, y + r * sa - 8 * ca),
                 (x + r * ca, y + r * sa)], CREAM if r % 4 else WARM, 2.2, smooth=False)   # foil strips
    for x, y, col in ((716, 1200, SKIN), (770, 1070, CREAM), (1040, 1100, SKIN), (930, 962, CREAM), (1090, 1206, WARM)):
        for a in range(0, 360, 72):                                                       # paper flowers
            d.shape(ell(x + 13 * math.cos(math.radians(a)), y + 13 * math.sin(math.radians(a)), 9, 9, 6), col, 1.8)
        d.dot(x, y, 5, RUST_D)
    d.shape([(1110, 1226), (1114, 1150), (1126, 1226)], DEEP, 2.4, smooth=False)         # a paper palm
    for a in (-150, -120, -90, -60, -30):
        d.line([(1118, 1150), (1118 + 60 * math.cos(math.radians(a)), 1150 + 44 * math.sin(math.radians(a)) - 8),
                (1118 + 84 * math.cos(math.radians(a)), 1160 + 30 * math.sin(math.radians(a)))], 5, BLUE, press=.6)
    # cup and saucer
    d.shape(ell(390, 1262, 62, 14, 10), CREAM, 3)
    d.shape([(352, 1206), (428, 1206), (418, 1256), (362, 1256)], CREAM, 3.2, smooth=False)
    d.line(ell(440, 1228, 14, 16, 6, a0=-90, a1=90), 3.2)
    d.line([(358, 1222), (422, 1222)], 2.4, BLUE, smooth=False)
    return d


def flame():
    d = D(80, 120, 40, 110, 81)
    d.shape([(0, 0), (-16, -24), (-10, -56), (0, -96), (12, -54), (16, -22)], ORANGE, 3)
    d.fill([(0, -6), (-7, -24), (0, -56), (7, -24)], WARM)
    sparkle(d, 20, -50, 16)
    return d


def twinkle():
    d = D(80, 80, 40, 40, 82)
    sparkle(d, 0, 0, 30)
    return d


def set2_fg():
    d = world()
    d.shape([(900, 2200), (930, 1960), (1020, 1900), (1300, 1880), (1390, 1930), (1390, 2200)], DEEP, 5)
    for x in (990, 1110, 1230):
        d.line([(x, 1930), (x + 10, 2190)], 5, VIO)
    return d


def page():
    """The page we fall into: cream, with rows of ink ticks for text. Pivot: centre."""
    w, h = 1500, 2500
    d = D(w, h, w / 2, h / 2, 91)
    d.rect(-w / 2, -h / 2, w, h, CREAM)
    d.ticks(-w / 2, -h / 2, w, h, 240, 1, ln=(3, 7), lw=1.6, op=.25)
    d.dash_rows(-430, -760, 860, 1560, 26, 2, lw=5.5, dash=(30, 110), gap=(16, 30))
    d.dash_rows(-200, -900, 400, 60, 1, 3, lw=7, dash=(60, 140), gap=(20, 30))
    return d
