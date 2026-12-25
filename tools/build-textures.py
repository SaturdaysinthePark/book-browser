# Makes the print-and-wear images laid over every cover (textures/, see P.coverHTML in app.js and .cv in index.html).
# All tile seamlessly, and the seeds are fixed, so the same files come out each time. Needs numpy + Pillow:
#   python3 tools/build-textures.py        (from the repo root)
#   paper.webp  card grain          ink.webp   dry flecks where the card shows through the colour
#   scuff.webp  soft rubbed patches rub.svg    the worn spine edge (one long strip; each book starts at its own offset)
import random
import numpy as np
from PIL import Image

OUT = 'textures/'

def tiles(N, only, quality):
    global R
    R=np.random.default_rng(7)
    fx=np.fft.fftfreq(N)[:,None];fy=np.fft.fftfreq(N)[None,:]
    def blur(a,sx,sy=None):
        sy=sy or sx;return np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*np.pi**2*((fx*sx)**2+(fy*sy)**2))).real
    def n(sx,sy=None): a=blur(R.standard_normal((N,N)),sx,sy);return (a-a.mean())/a.std()
    def sm(x,a,b): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
    def save(name,light,dark,L=(247,236,208),D=(58,38,20),q=quality):
        if name not in only: return
        # combine a light layer and a dark layer into one RGBA image
        a=1-(1-light)*(1-dark);w=np.where(a>1e-4,light/np.maximum(light+dark,1e-4),0)[...,None]
        rgb=np.array(L)*w+np.array(D)*(1-w);im=np.dstack([rgb,np.clip(a,0,1)*255]).round().clip(0,255).astype('uint8')
        Image.fromarray(im,'RGBA').save(OUT+name,'WEBP',quality=q,alpha_quality=70,method=6)
    big=n(38);mid=n(11);fine=n(.75);fib=n(.6,4)+n(4,.6)
    # paper: soft tooth of uncoated card
    save('paper.webp',.16*sm(fine*.7+fib*.35,.3,2.2)+.03*sm(mid,-1,3),.13*sm(-fine*.7-fib*.35,.4,2.4)+.03*sm(-mid,-1,3))
    # ink: dry flecks where the card shows through, patchy
    g=n(.72)+.4*mid+.5*big
    save('ink.webp',.6*sm(g,1.6,2.9)+.10*sm(big,.1,1.9),.10*sm(-g,1.6,3)+.05*sm(-big,.3,2))
    # scuff: broad rubbed patches, a few hairs and freckles
    ve=n(26,5);h=np.zeros((N,N))
    for _ in range(16):
        x,y=R.uniform(0,N,2);a=R.uniform(0,6.28);
        for t in range(R.integers(18,70)): h[int(y)%N,int(x)%N]=1;x+=np.cos(a);y+=np.sin(a);a+=R.normal(0,.05)
    h=np.clip(blur(h,.55)*2.4,0,1);f=np.zeros((N,N))
    yy,xx=np.mgrid[:N,:N]
    for _ in range(11):
        x,y=R.uniform(6,N-6,2);r=R.uniform(1,3.2);f=np.maximum(f,np.exp(-(((xx-x)**2+(yy-y)**2)/(r*r)))*R.uniform(.2,.5))
    save('scuff.webp',.34*sm(ve*.8+n(.85)*.8,.95,2.8)+.0*h,.5*f,D=(150,98,44))

tiles(256, ('paper.webp',), 45)
tiles(448, ('ink.webp', 'scuff.webp'), 62)

R = random.Random(44)
def strip(w, f, op):
    pts = []; y = 0
    while y < 1270: pts.append((max(0, R.gauss(w * .55, w * .5)), y)); y += R.randint(5, 17)
    x0 = pts[0][0]
    return f'<path d="M0 0L{x0:.1f} 0L' + 'L'.join(f'{x:.1f} {y}' for x, y in pts[1:]) + f'L{x0:.1f} 1280L0 1280Z" fill="{f}" opacity="{op}"/>'
ticks = ''.join(f'<path d="M{R.uniform(2.5,6.5):.1f} {R.randint(6,1260)}l{R.uniform(-1,2):.1f} {R.randint(3,9)}" stroke="#f6ecd2" stroke-width="1.1" stroke-linecap="round" opacity=".6"/>' for _ in range(26))
open(OUT + 'rub.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 1280" preserveAspectRatio="none">{strip(3.4,"#f6ecd2",.85)}{strip(1.6,"#d8c39a",.7)}{ticks}</svg>\n')
