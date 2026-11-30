"""The readers, redrawn: round, friendly storybook faces whose expressions tween smoothly.

A face is drawn from a handful of numbers (lid, pupils, brows, mouth), so any two expressions can be
blended frame by frame instead of swapping between fixed drawings.
"""
import art
from ink import D, INK, FINE, ell

# softer skin than the first pass; art's bodies and hands pick these up because they read the module globals
art.SKIN, art.SKIN_D, art.SKIN_L = '#f3aa88', '#dc8466', '#fbcdb2'
SKIN, SKIN_D, SKIN_L = art.SKIN, art.SKIN_D, art.SKIN_L
WHITE, PUPIL, BLUSH, MOUTH, TONGUE = '#fffaf2', '#2a1a22', '#ee8a7c', '#5a1f22', '#e2746a'
HONEY, HONEY_D, DARK = '#e3b35e', '#b8873a', '#3a2430'

BASE = dict(lid=1.0, px=0.0, py=0.0, brow=0.0, tilt=0.0, skew=0.0, smile=0.0, open=0.0)


def mix(a, b, k):
    return {n: a[n] + (b[n] - a[n]) * k for n in BASE}


def X(**k):
    e = dict(BASE)
    e.update(k)
    return e


def eye(d, cx, cy, rx, ry, p, lidcol, sd):
    lid = max(0.0, min(1.0, p['lid']))
    if lid < 0.1:                                       # closed: a soft downward curve with two lashes
        d.line([(cx - rx, cy - 2), (cx, cy + ry * .3), (cx + rx, cy - 2)], 5.0, seed=sd, wob=.15)
        return
    e = ell(cx, cy, rx, ry, 14)
    d.fill(e, WHITE, seed=sd, jit=0)
    with d.clip(e):
        px, py = cx + p['px'] * rx * .42, cy + p['py'] * ry * .36
        d.fill(ell(px, py, rx * .5, ry * .52, 12), PUPIL, seed=sd + 1, jit=0)
        d.fill(ell(px - rx * .16, py - ry * .2, rx * .15, ry * .15, 8), WHITE, seed=sd + 2, jit=0)
        ly = cy - ry - 2 + (1 - lid) * (2 * ry + 2)
        if lid < .99:
            d.fill([(cx - rx * 1.3, cy - ry * 1.6), (cx + rx * 1.3, cy - ry * 1.6), (cx + rx * 1.3, ly), (cx, ly + 3),
                    (cx - rx * 1.3, ly)], lidcol, smooth=False, seed=sd + 3, jit=0)
    d.line(e, 3.0, seed=sd + 4, closed=True, wob=.1)
    # the upper lid line rides the lid
    yy = ly if lid < .99 else cy - ry
    import math
    half = rx * math.sqrt(max(0.0, 1 - ((yy - cy) / ry) ** 2)) if lid < .99 else rx * .9
    d.line([(cx - max(half, rx * .5) - 3, yy + (5 if lid > .95 else 2)), (cx, yy - 1),
            (cx + max(half, rx * .5) + 3, yy + (5 if lid > .95 else 2))], 5.2, seed=sd + 5, wob=.1, press=.35)


def brow(d, cx, cy, w, side, p, color, sd, thick=7.0):
    lift = p['brow'] + (p['skew'] if side > 0 else 0)
    inner = cy - lift - p['tilt'] * 9
    outer = cy - lift + p['tilt'] * 4
    xi, xo = cx - side * w * .45, cx + side * w * .5
    d.line([(xi, inner), (cx, min(inner, outer) - 6), (xo, outer + 2)], thick, color, seed=sd, wob=.1, press=.4)


def mouth(d, cx, cy, w, p, sd):
    sm, op, sk = p['smile'], p['open'], p['skew'] * .35
    yl, yr = cy - sm * 10 + sk, cy - sm * 10 - sk
    mid = cy + sm * 9
    if op < 0.06:
        d.line([(cx - w / 2, yl), (cx, mid), (cx + w / 2, yr)], 4.2, seed=sd, wob=.1)
        if sm > .35:
            d.line([(cx - w / 2 - 6, yl - 6), (cx - w / 2 - 1, yl + 3)], 2.4, FINE, seed=sd + 1)
            d.line([(cx + w / 2 + 6, yr - 6), (cx + w / 2 + 1, yr + 3)], 2.4, FINE, seed=sd + 2)
        return
    top = [(cx - w / 2, yl), (cx - w / 4, mid - 2 - op * 4), (cx + w / 4, mid - 2 - op * 4), (cx + w / 2, yr)]
    bot = [(cx + w * .36, yr + op * 18), (cx, mid + op * 44), (cx - w * .36, yl + op * 18)]
    shp = top + bot
    d.fill(shp, MOUTH, seed=sd, jit=0)
    with d.clip(shp):
        d.fill(ell(cx, mid + op * 44, w * .3, op * 16 + 4, 10), TONGUE, seed=sd + 1, jit=0)
        if sm > .2:
            d.fill([(cx - w, mid - 30), (cx + w, mid - 30), (cx + w, mid + 3), (cx - w, mid + 3)], WHITE, smooth=False,
                   seed=sd + 2, jit=0)
    d.line(shp, 4.0, seed=sd + 3, closed=True, wob=.1)


def amory_head(p):
    """Amory Blaine, about twenty: oval face, honey hair with a side part, a slim bow tie below. Pivot: chin."""
    d = D(360, 420, 180, 380, 121)
    for sx in (-1, 1):
        ear = ell(sx * 118, -150, 20, 30, 10)
        d.shape(ear, SKIN if sx < 0 else SKIN_D, 3.0, seed=10 + sx)
        d.line([(sx * 116, -164), (sx * 124, -150), (sx * 116, -136)], 2.2, FINE, seed=12 + sx)
    head = [(0, 0), (60, -12), (102, -58), (120, -136), (116, -214), (88, -274), (30, -300), (-30, -300), (-88, -274),
            (-116, -214), (-120, -136), (-102, -58), (-60, -12)]
    d.fill(head, SKIN, seed=1, jit=0)
    with d.clip(head):
        d.fill([(50, -320), (140, -320), (140, 20), (40, 20), (90, -90), (96, -200)], SKIN_D, seed=2, jit=0)
        for sx in (-1, 1):
            d.fill(ell(sx * 66, -98, 24, 14, 10), BLUSH, seed=3 + sx, jit=0, op=.45)
    d.line(head, 3.8, seed=1, closed=True, wob=.15)
    hair = [(-122, -170), (-126, -244), (-94, -300), (-36, -330), (34, -334), (96, -310), (128, -258), (124, -180),
            (110, -214), (80, -246), (24, -256), (-18, -244), (-54, -262), (-92, -244), (-112, -208)]
    d.shape(hair, HONEY, 3.6, seed=5)
    with d.clip(hair):
        d.fill([(40, -360), (160, -360), (160, -150), (100, -200), (60, -260)], HONEY_D, seed=6, jit=0)
    d.line([(-30, -250), (-42, -296), (-38, -326)], 2.6, FINE, seed=7)
    d.line([(-92, -286), (-40, -312), (10, -312)], 3.0, '#fff2d0', seed=8, op=.8)
    for sx in (-1, 1):
        eye(d, sx * 44, -148, 19, 23, p, SKIN if sx < 0 else SKIN_D, 20 + sx * 10)
        brow(d, sx * 46, -190, 50, sx, p, HONEY_D, 40 + sx)
    d.line([(6, -142), (12, -112), (2, -104)], 3.4, seed=50)
    mouth(d, 2, -62, 48, p, 60)
    return d


def boy_head(p):
    """Stephen as a small boy: a big round head, round spectacles, a dark fringe, a few freckles. Pivot: chin."""
    d = D(420, 440, 210, 400, 131)
    for sx in (-1, 1):
        d.shape(ell(sx * 166, -160, 22, 32, 10), SKIN_D if sx < 0 else SKIN, 3.0, seed=10 + sx)
    head = [(0, 0), (82, -16), (146, -70), (172, -160), (160, -252), (108, -318), (0, -344), (-108, -318), (-160, -252),
            (-172, -160), (-146, -70), (-82, -16)]
    d.fill(head, SKIN, seed=1, jit=0)
    with d.clip(head):
        d.fill([(-200, -360), (-60, -360), (-110, -200), (-80, -60), (-120, 20), (-200, 20)], SKIN_D, seed=2, jit=0)
        for sx in (-1, 1):
            d.fill(ell(sx * 92, -94, 26, 15, 10), BLUSH, seed=3 + sx, jit=0, op=.45)
            for i, (fx, fy) in enumerate([(70, -112), (88, -104), (104, -114), (80, -92), (98, -88)]):
                d.dot(sx * fx, fy, 2.6, art.RUST, .65)
    d.line(head, 3.8, seed=1, closed=True, wob=.15)
    hair = [(-172, -176), (-170, -262), (-120, -330), (-40, -362), (50, -362), (128, -330), (172, -262), (172, -176),
            (150, -232), (100, -246), (60, -226), (10, -248), (-40, -226), (-90, -248), (-140, -232)]
    d.shape(hair, DARK, 3.6, seed=5)
    d.fill([(26, -358), (40, -398), (58, -390), (52, -356)], DARK, seed=6, jit=0)
    d.line([(26, -358), (40, -398), (58, -390)], 3.0, seed=7)
    d.line([(-120, -318), (-60, -346), (-4, -350)], 3.0, art.PERI, seed=8, op=.9)
    for sx in (-1, 1):
        eye(d, sx * 58, -158, 24, 28, p, SKIN if sx < 0 else SKIN_D, 20 + sx * 10)
        brow(d, sx * 58, -222, 46, sx, p, DARK, 40 + sx, 6.0)
        lens = ell(sx * 58, -156, 48, 46, 16)
        d.fill(lens, art.LILAC, seed=45 + sx, op=.16, jit=0, layer='i')
        d.line(lens, 4.0, seed=47 + sx, closed=True, wob=.1)
        d.line([(sx * 106, -166), (sx * 168, -176)], 3.4, seed=49 + sx, smooth=False)
        d.line([(sx * 80, -188), (sx * 90, -176)], 3.2, WHITE, seed=51 + sx, op=.9)
    d.line([(-10, -164), (0, -172), (10, -164)], 3.6, seed=55)
    d.line([(-6, -112), (2, -100), (12, -106)], 3.2, seed=56)
    mouth(d, 0, -60, 42, p, 60)
    return d


def hand(shaded=False, flip=False, sleeve=art.BLUE, cuff=art.CREAM, k=1.0, seed=5):
    """Four soft rounded fingers over a cover edge, cuff behind. Pivot: the cover edge."""
    d = D(190, 260, 95, 130, seed)
    sx = -1 if flip else 1
    P = lambda pts: [(sx * x * k, y * k) for x, y in pts]
    sk = SKIN_D if shaded else SKIN
    d.shape(P([(34, -78), (86, -70), (90, 78), (38, 86)]), sleeve, 3.4, smooth=False, seed=1)
    d.shape(P([(16, -70), (44, -76), (48, 82), (20, 78)]), cuff, 3.0, smooth=False, seed=2)
    d.shape(P([(-6, -62), (20, -66), (24, 70), (-4, 68)]), sk, 3.0, seed=3)
    for i, (y, ln) in enumerate([(-48, 40), (-16, 50), (16, 47), (46, 36)]):
        f = P([(14, y - 13), (-ln * .55, y - 15), (-ln, y - 8), (-ln - 6, y + 1), (-ln, y + 10), (-ln * .55, y + 14),
               (14, y + 13)])
        d.shape(f, sk, 3.0, seed=40 + i)
        d.line(P([(-ln * .5, y - 8), (-ln * .5 + 1, y + 6)]), 2.0, FINE, seed=80 + i, op=.55)
    return d


# expressions, as numbers
READ = X(lid=.82, py=.55)
PUZZLED = X(lid=.95, px=.1, py=.2, skew=12, smile=-.25, brow=2)
GLUM = X(lid=.6, py=.6, tilt=1.0, smile=-.55, brow=-2)
CURIOUS = X(lid=1, px=0, py=-.15, brow=8, smile=.15)
LOOKUP = X(lid=1, px=0, py=-.35, brow=10, smile=.35, open=.2)
DELIGHT = X(lid=1, px=0, py=-.1, brow=11, smile=.9, open=.6)
