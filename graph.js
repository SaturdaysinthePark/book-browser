/* BookJumpr — the network page: every book a dot, every mention a line, in six shapes the same dots move between.
 *
 *   map        genres as territories on a surface whose edges join: it can be dragged for ever in any direction
 *   whole      the network's real shape
 *   rings      around one book: one jump away, two, three …
 *   wheel      genres round a wheel, their mentions across it
 *   time       by year
 *   influence  how many books it mentions (across) against how many mention it (up)
 *
 * Choosing a book lights its lines in every shape: rust for the books it mentions, blue for the books that mention
 * it, dashes running from the one that does the mentioning to the one mentioned.
 *
 * Positions live in a texture and the graphics chip does the moving (WebGL2). Names, axes and areas are drawn on
 * plain canvases under and over it. Nothing is redrawn while nothing changes. Data: graph-data.js.
 *
 *   var g = new BJGraph({ host, data, books: [{ id, title, short, year, genre, color, named }], links: Int32Array [a, b, …] (a mentions b),
 *     genres: [{ key, name, color }], shape, root, focus, reduced, inset() → {l, t, r, b}, onPick(id | null), tip(id) → html, dark });
 *   g.setShape(name, root), setFocus(id, animate), setPath(ids), pathTo(a, b), fit(animate), zoomBy(f), setDark(on), snap(), destroy()
 */
(function () {
  'use strict';
  var TEX = 128, OUT = [0.66, 0.23, 0.11], INN = [0.16, 0.33, 0.62], SERIF = "'Instrument Serif', Georgia, serif", SANS = "Cabin, 'Gill Sans', Helvetica, Arial, sans-serif";
  var ease = function (u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2; };
  var rgb = function (h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

  // positions, shared by both programs: from.xy → to.xy, each dot leaving a little before or after its neighbours
  var POS = '#version 300 es\nprecision highp float;uniform highp sampler2D P;uniform float T;uniform vec3 V;uniform vec2 S,O,wrap;' +
    'float ez(float u){u=clamp(u,0.,1.);return u<.5?4.*u*u*u:1.-pow(2.-2.*u,3.)/2.;}' +
    'vec2 at(int i){vec4 p=texelFetch(P,ivec2(i%128,i/128),0);return mix(p.xy,p.zw,ez(T*1.22-.22*fract(float(i)*.6180339)));}' +
    'vec4 clip(vec2 s){return vec4(s.x/S.x*2.-1.,1.-s.y/S.y*2.,0.,1.);}\n';
  var DOT_V = POS + 'uniform float uR,uPx,uDim,uPass,uDust,uTime;uniform vec3 uCur;layout(location=0) in vec4 c;layout(location=1) in float on;out vec2 q;out float R,rim;out vec4 col;' +
    'void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 s=(at(gl_InstanceID)+O)*V.x+V.yz,to=uCur.xy-s;float dl=length(to),fall=max(0.,1.-dl/150.)*uCur.z,pull=.36*fall;s+=to*pull/(1.+pull);bool dust=c.w<1.5&&on<.5;' +
    'R=max(c.w*uR*(dust?mix(1.,.62*(1.+.6*fall),uDust):1.),.62);rim=!dust&&R>3.2?1.:0.;if(uDim>.5&&((on>.5)!=(uPass>.5))){gl_Position=vec4(9.);return;}' +
    'q=k*(R+1.);col=vec4(c.rgb,uDim>.5&&uPass<.5?.2:(uDim<.5&&on>.1&&on<.5?.3:1.));if(uDim<.5&&on<.1)col.a*=mix(1.,dust?.34+.66*fall:(c.w<2.01?.8+.2*fall:1.),uDust);' +
    'float hs=fract(sin(float(gl_InstanceID)*12.9898)*43758.5453);if(uTime>0.&&hs<.04&&!dust)col.a*=.75+.25*sin(uTime*(1.6+hs*55.)+float(gl_InstanceID));gl_Position=clip(s+q);}';
  var DOT_F = '#version 300 es\nprecision highp float;in vec2 q;in float R,rim;in vec4 col;uniform float uPx;out vec4 o;void main(){float a=clamp((R-length(q))*uPx+.5,0.,1.)*col.a;if(a<=0.)discard;float e=rim*clamp((length(q)-R+1.1)*uPx,0.,1.)*.5;vec3 k=mix(col.rgb,vec3(.08),e);o=vec4(k*a,a);}';
  // a line: straight, bent through the wheel's middle (uPull) or arched over the years (uArc)
  var LINE_V = POS + 'uniform float uN,uPull,uArc,uW,uTree,uHot,uBend;uniform vec2 C;layout(location=0) in vec2 e;layout(location=1) in float kind;out float side,along,len,kd,wd,wt;out float end;' +
    'vec2 bz(vec2 a,vec2 b,vec2 c,vec2 d,float u){float v=1.-u;return v*v*v*a+3.*v*v*u*b+3.*v*u*u*c+u*u*u*d;}' +
    'void main(){int s=gl_VertexID>>1;float u=float(s)/uN,g=float(gl_VertexID&1)*2.-1.;vec2 a=at(int(e.x)),b=at(int(e.y));if(wrap.x>0.)b-=wrap*round((b-a)/wrap);' +
    'if(uTree>.5&&kind<1.5){gl_Position=vec4(9.);return;}a=(a+O)*V.x+V.yz;b=(b+O)*V.x+V.yz;vec2 m=C*V.x+V.yz;float up=abs(b.x-a.x)*.227*uArc;' +
    'vec2 c1=mix(mix(a,b,1./3.),mix(a,m,uPull),step(.001,uPull)),c2=mix(mix(a,b,2./3.),mix(b,m,uPull),step(.001,uPull));c1.y-=up;c2.y-=up;vec2 dv=b-a,pv=vec2(-dv.y,dv.x)*uBend*(mod(kind,2.)>.5?-1.:1.)*.6667;c1+=pv;c2+=pv;' +
    'vec2 p=bz(a,c1,c2,b,u),t=bz(a,c1,c2,b,min(1.,u+.01))-bz(a,c1,c2,b,max(0.,u-.01));float l=length(t);vec2 n=l>1e-5?vec2(-t.y,t.x)/l:vec2(0.,1.);' +
    'wd=uW*(uHot>.5&&kind>1.5?2.3:1.);wt=1.;if(uTree>.5){float f=fract(kind),w=floor(f*32.)/32.;wt=w*mix(.08,1.,kind<3.?u:1.-u);}if(uHot>1.5&&kind<1.5)wt=.3;side=g*(wd*.5+.8);len=length(b-a)*(1.+.6*uPull+.12*uArc);along=u*len;end=u;kd=kind;gl_Position=clip(p+n*side);}';
  var LINE_F = '#version 300 es\nprecision highp float;in float side,along,len,kd,wd,wt,end;uniform vec4 uC,uC2;uniform float uPx,uFlow,uStem,uGrow;out vec4 o;' +
    'void main(){float a=clamp((wd*.5-abs(side))*uPx+.5,0.,1.)*min(1.,wd*uPx)*wt;vec4 c=uC;if(uFlow<-1.5){c=mod(kd,2.)>.5?uC2:uC;}if((mod(kd,2.)>.5?1.-end:end)>uGrow)discard;if(uFlow>=0.){c=mod(kd,2.)>.5?uC2:uC;float d=mod(along-uFlow,15.);a*=smoothstep(0.,1.2,d)*(1.-smoothstep(8.8,10.,d));}else if(kd>.5&&kd<1.5)c.a*=uStem;a*=c.a;if(a<=.002)discard;o=vec4(c.rgb*a,a);}';

  // an arrowhead part of the way along each lit line, pointing at the book that is mentioned
  var TIP_V = LINE_V.replace(/void main[\s\S]*$/, '').replace('out float side,along,len,kd,wd,wt;out float end;', 'uniform float uAt,uSize;out float kd,wt;') +
    'void main(){vec2 a=at(int(e.x)),b=at(int(e.y));if(wrap.x>0.)b-=wrap*round((b-a)/wrap);a=(a+O)*V.x+V.yz;b=(b+O)*V.x+V.yz;vec2 m=C*V.x+V.yz;float up=abs(b.x-a.x)*.227*uArc,at0=uAt+(uSize<7.?.24*fract(float(gl_InstanceID)*.6180339)-.16:0.),u=at0;' +
    'vec2 c1=mix(mix(a,b,1./3.),mix(a,m,uPull),step(.001,uPull)),c2=mix(mix(a,b,2./3.),mix(b,m,uPull),step(.001,uPull));c1.y-=up;c2.y-=up;vec2 dv=b-a,pv=vec2(-dv.y,dv.x)*uBend*(mod(kind,2.)>.5?-1.:1.)*.6667;c1+=pv;c2+=pv;vec2 p=bz(a,c1,c2,b,u),t=bz(a,c1,c2,b,u+.02)-bz(a,c1,c2,b,u-.02);float l=length(t);' +
    'if(length(b-a)<uSize*(uBend>0.?8.:16.)){gl_Position=vec4(9.);return;}t/=max(l,1e-5);vec2 n=vec2(-t.y,t.x);vec2 q=gl_VertexID==0?t*1.25:(gl_VertexID==1?n-t*.75:-n-t*.75);kd=mod(kind,2.);wt=uHot>1.5&&kind<1.5?.3:1.;gl_Position=clip(p+q*uSize*(kind>1.5?1.5:1.));}';
  var TIP_F = '#version 300 es\nprecision highp float;in float kd,wt;uniform vec4 uC,uC2;out vec4 o;void main(){vec4 c=(kd>.5?uC2:uC)*vec4(1.,1.,1.,wt);o=vec4(c.rgb*c.a,c.a);}';

  function Graph(o) {
    var self = this, host = o.host, mk = function (cls) { var c = document.createElement('canvas'); c.className = cls; host.appendChild(c); return c; };
    this.o = o; this.host = host; this.reduced = !!o.reduced; this.dark = !!o.dark;
    this.under = mk('gr-under'); this.canvas = mk('gr-gl'); this.over = mk('gr-over');
    this.over.setAttribute('role', 'img'); this.over.setAttribute('aria-label', 'The network of books. Use the search box to choose a book.'); this.tipEl = document.createElement('div'); this.tipEl.className = 'gr-tip'; this.tipEl.hidden = true; host.appendChild(this.tipEl);
    var gl = this.gl = this.canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.u = this.under.getContext('2d'); this.g = this.over.getContext('2d');
    this._books(); this._gl();
    this.on = []; this.shape = o.shape || 'map'; this._size(); this.root = o.root != null && this.idx[o.root] != null ? this.idx[o.root] : this.rank[0];
    this.focus = -1; this.hov = -1; this.path = null; this.cur = [0, 0, 0]; this.T = 1; this.v = { k: 1, x: 0, y: 0 };
    var p = this._layout(this.shape); this.x = Float32Array.from(p[0]); this.y = Float32Array.from(p[1]); this._upload(this.x, this.y, this.x, this.y); this.pull = this.shape === 'wheel' ? 0.82 : 0; this.arc = this.shape === 'time' ? 1 : 0;
    this._extent(); this._size(); this.v = this._home(); if (this.shape === 'rings') this._tree(); this._light(); this._events(); if (o.focus != null) this.setFocus(o.focus, false); this.paint(); this.draw();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { self.wide = {}; self.draw(); });
  }
  var G = Graph.prototype;

  // ---------- the books ----------
  G._books = function () {
    var B = this.o.books, E = this.o.links, n = this.N = B.length, i, self = this;
    this.keys = B.map(function (b) { return b.id; }); this.idx = {}; for (i = 0; i < n; i++) this.idx[this.keys[i]] = i;
    this.out = B.map(function () { return []; }); this.inn = B.map(function () { return []; });
    for (i = 0; i < E.length; i += 2) { this.out[E[i]].push(E[i + 1]); this.inn[E[i + 1]].push(E[i]); }
    this.adj = B.map(function (b, k) { var s = {}, L = []; self.out[k].concat(self.inn[k]).forEach(function (x) { if (!s[x]) { s[x] = 1; L.push(x); } }); return L; });
    this.deg = this.adj.map(function (a) { return a.length; });
    this.R = this.deg.map(function (d) { return Math.min(8.5, 0.9 + Math.sqrt(d) * 0.55); });
    this.rank = this.keys.map(function (k, j) { return j; }).sort(function (a, b) { return self.deg[b] - self.deg[a]; });
    this.at = {}; var K = this.o.data.k, ai = {}; for (i = 0; i < K.length; i++) ai[K[i]] = i; this.where = this.keys.map(function (k) { return ai[k] == null ? -1 : ai[k]; });
    var col = {}; this.o.genres.forEach(function (g, j) { col[g.key] = j; }); this.gen = B.map(function (b) { return col[b.genre] == null ? self.o.genres.length - 1 : col[b.genre]; });
    this.wide = {};
  };
  // a fixed shape from the data file; a book added since it was built starts beside the first book it's linked to
  G._fixed = function (name) {
    var D = this.o.data[name], n = this.N, X = new Float32Array(n), Y = new Float32Array(n), i, j, w = this.where, late = [];
    for (i = 0; i < n; i++) { if (w[i] < 0) late.push(i); else { X[i] = D[2 * w[i]]; Y[i] = D[2 * w[i] + 1]; } }
    for (i = 0; i < late.length; i++) { var q = late[i], a = q * 2.4; j = this.adj[q].filter(function (x) { return w[x] >= 0; })[0]; X[q] = (j == null ? 0 : X[j]) + Math.cos(a) * 14; Y[q] = (j == null ? 0 : Y[j]) + Math.sin(a) * 14; }
    return [X, Y];
  };
  G._layout = function (s) {
    if (s === 'rings') return this._rings(this.root);
    if (s === 'wheel') return this._wheel();
    if (s === 'time') return this._time();
    return s === 'influence' ? this._chart() : this._fixed(s);
  };
  G._chart = function () {
    var p = this._fixed('influence'), A = this.o.data.axes, X = p[0], Y = p[1], i = this._inset(), r = (this.W - i.l - i.r) / Math.max(1, this.H0 - i.t - i.b) / ((A.x1 - A.x0) / (A.y0 - A.y1)), fx = Math.max(1, Math.min(1.9, r)), fy = Math.max(1, Math.min(1.7, 1 / r));
    var mid = function (b, up) { var a = []; for (var k = 0; k < b.length - 1; k++) a.push((b[k] + b[k + 1]) / 2); return function (v) { for (var k = 0; k < a.length - 1; k++) if (up ? v < b[k + 1] : v > b[k + 1]) return a[k]; return a[a.length - 1]; }; }, mx = mid(A.bx, true), my = mid(A.by, false);
    for (var q = 0; q < this.N; q++) { if (Y[q] > A.y0) { X[q] *= fx; Y[q] += A.y0 * (fy - 1); continue; } X[q] += mx(X[q]) * (fx - 1); Y[q] += my(Y[q]) * (fy - 1); }
    var sx = function (x) { return x * fx; }, sy = function (y) { return y * fy; };
    this.ax = { x0: A.x0 * fx, x1: A.x1 * fx, y0: A.y0 * fy, y1: A.y1 * fy, bx: A.bx.map(sx), by: A.by.map(sy), tx: A.tx.map(function (t) { return { x: t.x * fx, t: t.t }; }), ty: A.ty.map(function (t) { return { y: t.y * fy, t: t.t }; }), xt: A.xt, caps: A.caps };
    this.bins = this.o.data.bins.map(function (b) { return [b[0] + mx(b[0]) * (fx - 1), b[1] + my(b[1]) * (fy - 1), b[2], b[3]]; });
    return [X, Y];
  };
  G._inset = function () { return this.o.inset ? this.o.inset(this.shape) : { l: 0, t: 0, r: 0, b: 0 }; };
  // everything at its distance from one book: a tree of shortest ways, each branch as wide as what hangs from it
  G._rings = function (root) {
    var n = this.N, X = new Float32Array(n), Y = new Float32Array(n), dist = new Int8Array(n).fill(-1), par = new Int32Array(n).fill(-1), kids = this.adj.map(function () { return []; }), q = [root], w = new Float32Array(n), cnt = [], self = this, i, k;
    dist[root] = 0;
    for (i = 0; i < q.length; i++) { var a = q[i], L = this.adj[a].slice().sort(function (x, y) { return self.deg[y] - self.deg[x]; }); for (k = 0; k < L.length; k++) if (dist[L[k]] < 0) { dist[L[k]] = Math.min(120, dist[a] + 1); par[L[k]] = a; kids[a].push(L[k]); q.push(L[k]); } }
    for (i = q.length - 1; i >= 0; i--) { var b = q[i], t = 0; for (k = 0; k < kids[b].length; k++) t += w[kids[b][k]]; w[b] = Math.max(1, t); cnt[dist[b]] = (cnt[dist[b]] || 0) + 1; }
    // rings are spaced by how many books they hold
    var RR = [0], r = 0; for (i = 1; i < cnt.length; i++) { RR.push(i === 1 ? 430 : i === 2 ? 745 : 850 + (i - 3) * 38); }
    var st = [[root, -Math.PI, Math.PI]];
    while (st.length) {
      var c = st.pop(), v = c[0], s = c[1], e = c[2], d = dist[v], thick = d ? (((v * 7919) % 100) / 100 - 0.5) * (d === 1 ? Math.min(150, cnt[1] * 2.6) : d === 2 ? 90 : 30) : 0, m = (s + e) / 2;
      X[v] = Math.cos(m) * (RR[d] + thick); Y[v] = Math.sin(m) * (RR[d] + thick);
      var M = []; kids[v].sort(function (x, y) { return w[y] - w[x]; }).forEach(function (x, j) { if (j % 2) M.push(x); else M.unshift(x); });
      if (!d) M = kids[v].map(function (x, j) { return [x, (j * 0.6180339) % 1]; }).sort(function (a, b) { return a[1] - b[1]; }).map(function (q) { return q[0]; });   // big and small branches shared out all the way round
      var u = s; for (k = 0; k < M.length; k++) { var f = (e - s) * (d ? w[M[k]] / w[v] : 0.4 * w[M[k]] / w[v] + 0.6 / M.length); st.push([M[k], u, u + f]); u += f; }
    }
    var off = 0, last = 1010; for (i = 0; i < n; i++) if (dist[i] < 0) { var h = off++ * 2.39996; X[i] = Math.cos(h) * (last + (i % 6) * 9); Y[i] = Math.sin(h) * (last + (i % 6) * 9); }
    this.ring = { r: RR, n: cnt, par: par, dist: dist, root: root, edge: 1000 };
    return [X, Y];
  };
  G._wheel = function () {
    var n = this.N, X = new Float32Array(n), Y = new Float32Array(n), Gs = this.o.genres.map(function () { return []; }), self = this, gap = 0.022, rows = 9, a = -Math.PI / 2;
    this.rank.forEach(function (i) { Gs[self.gen[i]].push(i); });
    var N = Gs.map(function (g) { return g.length ? Math.max(rows * 3, g.length) : 0; }), S = N.reduce(function (p, q) { return p + q; }, 0), tot = Math.PI * 2 - gap * Gs.filter(function (g) { return g.length; }).length;
    this.slices = [];
    Gs.forEach(function (g, k) { if (!g.length) return; var w = tot * N[k] / S, c = Math.floor(g.length / rows) + 1, mid = a + w / 2; g.forEach(function (i, j) { var row = Math.floor(j / c), z = j % c, t = mid + (z % 2 ? 1 : -1) * Math.ceil(z / 2) / c * w * 0.97, r = 804 + row * 16.3; X[i] = Math.cos(t) * r; Y[i] = Math.sin(t) * r; }); self.slices.push([mid, w, k]); a += w + gap; });
    return [X, Y];
  };
  var YEARS = [[-900, -960], [0, -900], [1500, -760], [1700, -560], [1800, -350], [1900, 80], [1950, 330], [2000, 640], [new Date().getFullYear() + 1, 975]];
  G._yearX = function (y) { for (var k = 1; k < YEARS.length; k++) if (y <= YEARS[k][0]) { var a = YEARS[k - 1], b = YEARS[k]; return a[1] + (b[1] - a[1]) * Math.max(0, y - a[0]) / (b[0] - a[0]); } return 975; };
  // dated books stand on the line; undated ones hang under it, below the newest book they're linked to
  G._time = function () {
    var n = this.N, X = new Float32Array(n), Y = new Float32Array(n), up = {}, dn = {}, B = this.o.books, bw = 8.4, o = 0, self = this;
    this.rank.forEach(function (i) {
      var y = B[i].year, dated = !!y;
      if (!y) self.adj[i].forEach(function (b) { var t = B[b].year; if (t && (!y || t > y)) y = t; });
      if (!y) { X[i] = -955 + (o % 34) * bw; Y[i] = 236 + Math.floor(o / 34) * 8.4; o++; return; }
      var s = Math.round(self._yearX(y) / bw), M = dated ? up : dn, w = dated ? 4 : 18, k = s, best = 1e9;
      for (var d = -w; d <= w; d++) { var h = (M[s + d] || 0) + Math.abs(d) * (dated ? 1.2 : 0.42); if (h < best) { best = h; k = s + d; } }
      var v = M[k] = (M[k] || 0) + 1; X[i] = k * bw; Y[i] = dated ? 60 - v * 8.4 - self.R[i] * 0.5 : 100 + v * 6.4;
    });
    return [X, Y];
  };

  // ---------- the graphics chip ----------
  G._gl = function () {
    var gl = this.gl, self = this, sh = function (t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    var prog = function (v, f) { var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); var U = {}, c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (var i = 0; i < c; i++) { var a = gl.getActiveUniform(p, i); U[a.name] = gl.getUniformLocation(p, a.name); } return { p: p, u: U }; };
    this.dot = prog(DOT_V, DOT_F); this.line = prog(LINE_V, LINE_F); this.head = prog(TIP_V, TIP_F);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); }); this.rows = Math.ceil(this.N / TEX);
    var buf = function (data, use) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use || gl.STATIC_DRAW); return b; };
    var vao = function (parts) { var v = gl.createVertexArray(); gl.bindVertexArray(v); parts.forEach(function (q, i) { gl.bindBuffer(gl.ARRAY_BUFFER, q[0]); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, q[1], gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null); return v; };
    this.cb = buf(this._colors()); this.lit = new Float32Array(this.N); this.lb = buf(this.lit, gl.DYNAMIC_DRAW); this.dots = vao([[this.cb, 4], [this.lb, 1]]);
    // a single line for a pair that mention each other
    var E = this.o.links, seen = {}, L = []; for (var i = 0; i < E.length; i += 2) { var a = E[i], b = E[i + 1], k = a < b ? a * this.N + b : b * this.N + a; if (seen[k]) continue; seen[k] = 1; L.push(a, b); }
    this.pairs = L; this.M = L.length / 2; this.kind = new Float32Array(this.M); for (i = 0; i < this.M; i++) this.kind[i] = this.deg[L[2 * i]] < 2 || this.deg[L[2 * i + 1]] < 2 ? 1 : 0;
    this.eb = buf(new Float32Array(L)); this.kb = buf(this.kind, gl.DYNAMIC_DRAW); this.lines = vao([[this.eb, 2], [this.kb, 1]]);
    this.heb = buf(new Float32Array(2), gl.DYNAMIC_DRAW); this.hkb = buf(new Float32Array(1), gl.DYNAMIC_DRAW); this.hot = vao([[this.heb, 2], [this.hkb, 1]]); this.H = 0;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', function () { self.lost = false; self._gl(); self._upload(self.x, self.y, self.x, self.y); self._light(); self.draw(); });
  };
  G._colors = function () { var A = new Float32Array(this.N * 4), Gs = this.o.genres, d = this.dark ? 0.32 : 0; for (var i = 0; i < this.N; i++) { var c = rgb(Gs[this.gen[i]].color); A.set([c[0] + (1 - c[0]) * d, c[1] + (1 - c[1]) * d, c[2] + (1 - c[2]) * d, this.R[i]], i * 4); } return A; };
  G._upload = function (x0, y0, x1, y1) { var gl = this.gl, A = new Float32Array(TEX * this.rows * 4); for (var i = 0; i < this.N; i++) { A[4 * i] = x0[i]; A[4 * i + 1] = y0[i]; A[4 * i + 2] = x1[i]; A[4 * i + 3] = y1[i]; } gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TEX, this.rows, 0, gl.RGBA, gl.FLOAT, A); };
  // Which dots are lit, and which lines are drawn in colour. A chosen book (or path) stays put: pointing at one of its
  // links makes that line bold, pointing at anything else only names it. With nothing chosen, pointing lights the book.
  G._light = function () {
    var gl = this.gl, L = this.lit, E = [], K = [], self = this, rings = this.shape === 'rings', h = this.hov, i, B = this.o.books, base = this.path ? -1 : rings ? this.root : this.focus >= 0 ? this.focus : h, way = this.path, bold = {}, par = rings && this.ring.par, strong = false;
    L.fill(0); this.any = false; this.chain = null;
    var tie = function (a, b) { return a < b ? a + ':' + b : b + ':' + a; };
    if (rings && !way && h >= 0 && h !== base && par[h] >= 0) { this.chain = [h]; while (par[this.chain[0]] >= 0) this.chain.unshift(par[this.chain[0]]); for (i = 1; i < this.chain.length; i++) bold[tie(this.chain[i - 1], this.chain[i])] = 1; strong = true; }
    else if (!way && h >= 0 && h !== base && base >= 0 && this.adj[base].indexOf(h) >= 0) { bold[tie(base, h)] = 1; strong = true; }
    var line = function (a, b, k) { E.push(a, b); K.push(k + (bold[tie(a, b)] ? 2 : 0)); };
    if (base >= 0) { L[base] = 1; this.any = !rings && base === this.focus; this.out[base].forEach(function (b) { L[b] = 1; line(base, b, 0); }); this.inn[base].forEach(function (a) { L[a] = 1; line(a, base, 1); }); }
    var steps = function (w, k) { for (i = 0; i < w.length; i++) { L[w[i]] = 1; if (i) { var a = w[i - 1], b = w[i], f = self.out[a].indexOf(b) >= 0; if (f) line(a, b, 0); else line(b, a, 1); } } };
    if (way) { this.any = true; steps(way); } else if (this.chain) steps(this.chain.slice(1));
    if (h >= 0) L[h] = 1;
    if (rings) for (i = 0; i < this.N; i++) if (!L[i] && (this.ring.dist[i] > 2 || this.ring.dist[i] < 0)) L[i] = 0.25;   // three jumps and more: dust
    if (this.shape === 'time') for (i = 0; i < this.N; i++) if (!B[i].year && !L[i]) L[i] = 0.25;   // no year: quieter
    this.way = way; this.lead = rings ? -1 : base; this.strong = strong; this.soft = !rings && !way && base >= 0 && base !== this.focus; if (base !== this.was || way) { this.born = performance.now(); this.was = base; } this.H = K.length; this.flow = performance.now() + 9000;   // the dashes run for a while, then rest
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lb); gl.bufferData(gl.ARRAY_BUFFER, L, gl.DYNAMIC_DRAW);
    if (this.H) { gl.bindBuffer(gl.ARRAY_BUFFER, this.heb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(E), gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, this.hkb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(K), gl.DYNAMIC_DRAW); }
  };
  // Point at a book: named at once; lit after a beat when nothing is chosen, so crossing the graph doesn't flicker.
  G.point = function (i, quiet) { if (i === this.want) return; var self = this; this.want = i; clearTimeout(this.wait); if (!quiet) this.tip(i); var go = function () { if (self.dead) return; self.hov = self.want; self._light(); self.draw(); }; if (i < 0 || this.focus >= 0 || this.path || quiet) go(); else this.wait = setTimeout(go, 110); };
  G.peek = function (id) { this.point(id != null && this.idx[id] != null ? this.idx[id] : -1, true); };
  G._tree = function () { var K = Float32Array.from(this.kind), p = this.ring && this.ring.par, L = this.pairs, d = this.ring && this.ring.dist, kids = {}, i, a, b; if (p) { for (i = 0; i < this.N; i++) if (p[i] >= 0) kids[p[i]] = (kids[p[i]] || 0) + 1; for (i = 0; i < this.M; i++) { a = L[2 * i]; b = L[2 * i + 1]; var up = p[b] === a ? a : p[a] === b ? b : -1; if (up < 0) continue; K[i] = (up === a ? 2 : 3) + Math.max(d[up] === 1 ? 0.04 : 0, Math.min(0.96, (d[up] === 1 ? 0.95 : 0) / Math.pow(1 + kids[up] / 14, 0.45))); } } this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.kb); this.gl.bufferData(this.gl.ARRAY_BUFFER, K, this.gl.DYNAMIC_DRAW); };

  // ---------- the view ----------
  G._size = function () { var r = this.host.getBoundingClientRect(), d = this.dpr = Math.min(2, window.devicePixelRatio || 1), self = this; this.W = Math.max(50, r.width); this.H0 = Math.max(50, r.height); [this.under, this.canvas, this.over].forEach(function (c) { c.width = Math.round(self.W * d); c.height = Math.round(self.H0 * d); }); this.small = this.W < 760; };
  var SPAN = { whole: [1010, 1010], wheel: [1010, 1010], time: [985, 330] };
  G._home = function () {
    var i = this.o.inset ? this.o.inset(this.shape) : { l: 0, t: 0, r: 0, b: 0 }, w = this.W - i.l - i.r, h = this.H0 - i.t - i.b, s = this.shape, c = { x: i.l + w / 2, y: i.t + h / 2 }, P = this.o.data.period;
    if (s === 'map') { c.k = Math.max(this.W / P[0], h / P[1]) * 1.25; c.x += 70 * c.k; c.y += 215 * c.k; return c; }
    if (s === 'influence') { var A = this.ax; c.k = Math.min(w / (A.x1 - A.x0), h / (A.y0 - A.y1)); return c; }
    if (s === 'time' && this.small) { c.k = Math.min(0.46, h / 900); c.x = i.l + w / 2 - 200 * c.k; return c; }   // phones: a timeline to drag along, opening on the 1900s
    var S = s === 'rings' ? (this.small ? [820, 960] : [this.ring.edge, this.ring.edge]) : SPAN[s]; c.k = Math.min(w / (2 * S[0]), h / (2 * S[1])); if (s === 'time') c.y += 40 * c.k; return c;
  };
  G.fit = function (move) { this.free = false; this._to(this._home(), move !== false); };
  G._hold = function (v) { if (this.shape === 'map') return v; var e = this.ext, i = this._inset(), cx = i.l + (this.W - i.l - i.r) / 2, cy = i.t + (this.H0 - i.t - i.b) / 2, x = (cx - v.x) / v.k, y = (cy - v.y) / v.k, X = Math.max(e[0], Math.min(e[1], x)), Y = Math.max(e[2], Math.min(e[3], y)); return X === x && Y === y ? v : { k: v.k, x: cx - X * v.k, y: cy - Y * v.k }; };
  G._extent = function () { var a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (var i = 0; i < this.N; i++) { a = Math.min(a, this.x[i]); b = Math.max(b, this.x[i]); c = Math.min(c, this.y[i]); d = Math.max(d, this.y[i]); } var p = (b - a) * 0.12, q = (d - c) * 0.12; this.ext = [a + p, b - p, c + q, d - q]; };
  G._to = function (t, move) { if (!move || this.reduced) { this.fly = null; this.v = t; this.draw(); return; } this.fly = { a: this.v, b: t, t0: performance.now(), d: 900 }; this.draw(); };
  G.zoomBy = function (f, x, y, now) { var i = this.o.inset ? this.o.inset(this.shape) : { l: 0, t: 0, r: 0, b: 0 }, v = this.fly && !now ? this.fly.b : this.v; if (x == null) { x = i.l + (this.W - i.l - i.r) / 2; y = i.t + (this.H0 - i.t - i.b) / 2; } var lo = this.shape === 'map' ? Math.max(0.3, this.W / this.o.data.period[0] * 0.5) : this._home().k * 0.8, k = Math.max(lo, Math.min(9, v.k * f)), z = k / v.k; this.free = true; this._to(this._hold({ k: k, x: x - (x - v.x) * z, y: y - (y - v.y) * z }), !now); };
  G.sx = function (x) { return x * this.v.k + this.v.x; }; G.sy = function (y) { return y * this.v.k + this.v.y; };
  // on the endless map: the copy of a book nearest the middle of the screen
  G._near = function (i) { var v = this.v, x = this.x[i], y = this.y[i]; if (this.shape === 'map') { var P = this.o.data.period, cx = (this.W / 2 - v.x) / v.k, cy = (this.H0 / 2 - v.y) / v.k; x += P[0] * Math.round((cx - x) / P[0]); y += P[1] * Math.round((cy - y) / P[1]); } return [x, y]; };
  G._x = function (i) { return this._near(i)[0]; }; G._y = function (i) { return this._near(i)[1]; };
  var DOTS = { map: [1.02, 0.5], whole: [0.95, 0.82], rings: [1.05, 0.7], wheel: [1.15, 0.7], time: [1.15, 0.7], influence: [1, 0.8] };
  G._rk = function () { var d = DOTS[this.shape]; return d[0] * Math.pow(this.v.k / 0.4, d[1]) * (this.small && this.shape !== 'map' ? 1.2 : 1); };
  G._r = function (i) { return Math.max(0.62, this.R[i] * this._rk()); };
  G.pick = function (px, py, tol, thumb) { var v = this.v, P = this.shape === 'map' ? this.o.data.period : null, b = -1, m = 1e9, rk = this._rk(), wx = (px - v.x) / v.k, wy = (py - v.y) / v.k; for (var i = 0; i < this.N; i++) { var dx = this.x[i] - wx, dy = this.y[i] - wy; if (P) { dx -= P[0] * Math.round(dx / P[0]); dy -= P[1] * Math.round(dy / P[1]); } var d = Math.hypot(dx, dy) * v.k - this.R[i] * rk; if (d < tol) { if (thumb) d = Math.max(0, d) - tol * 0.95 * (this.R[i] - 0.9) / 6; if (d < m) { m = d; b = i; } } }
    if (b >= 0 && this.R[b] * rk >= 4 && Math.hypot(this.sx(this._x(b)) - px, this.sy(this._y(b)) - py) <= this.R[b] * rk + 1) return b;   // right on a dot you can see
    var tg = this.tags || []; for (var q = 0; q < tg.length; q++) if (px > tg[q][0] && px < tg[q][1] && py > tg[q][2] && py < tg[q][3]) return tg[q][4];
    return b; };

  // ---------- changing things ----------
  G.setShape = function (s, root) {
    var r = root != null && this.idx[root] != null ? this.idx[root] : this.root; if (s === this.shape && (s !== 'rings' || r === this.root)) return;
    var same = s === this.shape; if (this.shape === 'map' && !same) { var c = this._near(this.focus >= 0 ? this.focus : 0), i0 = this.focus >= 0 ? this.focus : 0; this.v = { k: this.v.k, x: this.v.x + (c[0] - this.x[i0]) * this.v.k, y: this.v.y + (c[1] - this.y[i0]) * this.v.k }; }
    this.shape = s; this.root = r; var p = this._layout(s); if (s === 'rings') this._tree();
    this._upload(this.x, this.y, p[0], p[1]); this.x = Float32Array.from(p[0]); this.y = Float32Array.from(p[1]); this._extent(); this.free = false; this.tip(-1); this.want = this.hov = -1; this._light();
    this.mor = { t0: performance.now(), d: this.reduced ? 1 : 1350, p0: this.pull, p1: s === 'wheel' ? 0.82 : 0, a0: this.arc, a1: s === 'time' ? 1 : 0 }; this.T = 0;
    if (this.path && s !== 'rings') this._frame(this.path, true); else if (this.focus >= 0 && (s === 'map' || (s === 'time' && this.small))) this._frame([this.focus].concat(this.adj[this.focus]), true); else this._to(this._home(), true); if (this.fly) this.fly.d = 1150; this.draw();
  };
  G.setFocus = function (id, move) {
    var i = id == null ? -1 : this.idx[id]; if (i == null) i = -1; if (i === this.focus && !this.path) return; this.focus = i; this.path = null; this.want = this.hov = -1; clearTimeout(this.wait); this._light(); this.tip(-1);
    if (move !== false && !this.free && this.shape !== 'map' && !(this.shape === 'time' && this.small)) { this._to(this._home(), true); return; }
    if (i >= 0 && this.shape !== 'rings') { if (move === false) { this._frame([i].concat(this.adj[i]), false); } else if (this.shape === 'map' || !this._seen(i)) this._frame([i].concat(this.adj[i]), true); }
    this.draw();
  };
  G._seen = function (i) { var q = this._near(i), x = this.sx(q[0]), y = this.sy(q[1]), n = this.o.inset ? this.o.inset(this.shape) : { l: 0, t: 0, r: 0, b: 0 }; return x > n.l + 20 && x < this.W - n.r - 20 && y > n.t + 20 && y < this.H0 - n.b - 20; };
  G.pathTo = function (a, b) { var s = this.idx[a], t = this.idx[b], p = new Int32Array(this.N).fill(-2), q = [s]; if (s == null || t == null) return []; p[s] = -1; for (var i = 0; i < q.length && p[t] === -2; i++) { var L = this.adj[q[i]]; for (var k = 0; k < L.length; k++) if (p[L[k]] === -2) { p[L[k]] = q[i]; q.push(L[k]); } } if (p[t] === -2) return []; var r = []; for (var x = t; x >= 0; x = p[x]) r.unshift(this.keys[x]); return r; };
  G.setPath = function (ids) { var self = this, L = (ids || []).map(function (k) { return self.idx[k]; }).filter(function (i) { return i != null; }); this.path = L.length ? L : null; this.want = this.hov = -1; this._light(); if (this.path) this.free = true; if (this.path) this._frame(this.path, true); this.draw(); };
  G._frame = function (L, move) {
    var P = this.shape === 'map' ? this.o.data.period : null, q0 = this._near(L[0]), a = q0[0], b = a, c = q0[1], d = c, x = this.x, y = this.y;
    L.slice(0, 40).forEach(function (i) { var X = x[i], Y = y[i]; if (P) { X += P[0] * Math.round((q0[0] - X) / P[0]); Y += P[1] * Math.round((q0[1] - Y) / P[1]); } a = Math.min(a, X); b = Math.max(b, X); c = Math.min(c, Y); d = Math.max(d, Y); });
    var i = this.o.inset ? this.o.inset(this.shape, true) : { l: 0, t: 0, r: 0, b: 0 }, w = this.W - i.l - i.r, h = this.H0 - i.t - i.b, k = Math.max(this._home().k * 0.8, Math.min(1.9, (w - 90) / (b - a + 20), (h - 80) / (d - c + 20)));
    var cx = (a + b) / 2, cy = (c + d) / 2; if ((b - a) * k > w || (d - c) * k > h) { cx = q0[0]; cy = q0[1]; } this._to({ k: k, x: i.l + w / 2 - cx * k, y: i.t + h / 2 - cy * k }, move);
  };
  G.setDark = function (on) { this.dark = !!on; this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.cb); this.gl.bufferData(this.gl.ARRAY_BUFFER, this._colors(), this.gl.STATIC_DRAW); this.draw(); };

  // ---------- drawing ----------
  G.draw = function () { this.stale = true; if (this.said !== !!this.free) { this.said = !!this.free; this.host.classList.toggle('moved', this.said); } this._ask(); };
  G._ask = function () { var self = this; if (this.raf || this.dead) return; this.raf = requestAnimationFrame(function (t) { self.raf = 0; self._tick(t); }); };
  G._tick = function (t) {
    if (this.dead || this.lost) return; var more = false, lean = false, f = this.fly, m = this.mor;
    if (f) { var u = Math.min(1, Math.max(0, (t - f.t0) / f.d)), e = ease(u), k = f.a.k * Math.pow(f.b.k / f.a.k, e), g = Math.abs(f.b.k - f.a.k) < 1e-4 ? e : (k - f.a.k) / (f.b.k - f.a.k); this.v = { k: k, x: f.a.x + (f.b.x - f.a.x) * g, y: f.a.y + (f.b.y - f.a.y) * g }; if (u >= 1) this.fly = null; else more = true; }
    if (m) { var q = Math.min(1, Math.max(0, (t - m.t0) / m.d)), z = ease(q); this.T = q; this.pull = m.p0 + (m.p1 - m.p0) * z; this.arc = m.a0 + (m.a1 - m.a0) * z; if (q >= 1) this.mor = null; else more = true; }
    if (this.vel) { var dt = Math.min(40, t - (this.vt || t)); this.vt = t; this.v = this._hold({ k: this.v.k, x: this.v.x + this.vel[0] * dt, y: this.v.y + this.vel[1] * dt }); var s = Math.pow(0.9955, dt); this.vel = [this.vel[0] * s, this.vel[1] * s]; if (Math.hypot(this.vel[0], this.vel[1]) < 0.02) { this.vel = null; this.vt = 0; } else more = true; }
    // the cursor's pull fades in and out, and trails a little behind it
    var w = this.last && this.focus < 0 && !this.path && this.shape === 'map' && !this.reduced && !this.held ? 1 : 0, c = this.cur;
    if (w && c[2] < 0.02) { c[0] = this.last[0]; c[1] = this.last[1]; }
    if (this.last && w) { c[0] += (this.last[0] - c[0]) * 0.28; c[1] += (this.last[1] - c[1]) * 0.28; }
    c[2] += (w - c[2]) * 0.12; if (Math.abs(w - c[2]) > 0.01 || (w && Math.hypot(this.last[0] - c[0], this.last[1] - c[1]) > 0.4)) lean = true; else c[2] = w;
    this.now = t; this.paint(!this.stale); this.stale = false;
    if (more) this.draw(); else if (lean) this._ask(); else if (this.H && !this.reduced && !document.hidden && t < (this.soft ? this.born + 700 : this.flow)) this._ask();   // only the dashes move: the words can stay
    else if (this.shape === 'map' && !this.reduced && !this.small && !this.twk) { var me = this; this.twk = setTimeout(function () { me.twk = 0; if (!document.hidden) me._ask(); }, 70); }
  };
  G._tiles = function () { if (this.shape !== 'map') return [[0, 0]]; var P = this.o.data.period, v = this.v, a = [], x0 = Math.floor((-v.x / v.k + P[0] / 2) / P[0]), x1 = Math.floor(((this.W - v.x) / v.k + P[0] / 2) / P[0]), y0 = Math.floor((-v.y / v.k + P[1] / 2) / P[1]), y1 = Math.floor(((this.H0 - v.y) / v.k + P[1] / 2) / P[1]); for (var i = x0; i <= x1; i++) for (var j = y0; j <= y1; j++) a.push([i * P[0], j * P[1]]); return a.length ? a : [[0, 0]]; };
  G.paint = function (dashes) {
    var gl = this.gl, s = this.shape, v = this.v, k = v.k, d = this.dpr, dk = this.dark, fg = dk ? [0.98, 0.96, 0.89] : [0.08, 0.08, 0.08], ink = dk ? fg : [0.45, 0.42, 0.36], T = this.T, L = this.line, D = this.dot, self = this, tiles = this.mor ? [[0, 0]] : this._tiles(), any = this.any, P = this.o.data.period;
    if (!dashes) this._ground(tiles);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    var common = function (p) { gl.useProgram(p.p); gl.uniform1i(p.u.P, 0); gl.uniform1f(p.u.T, T); gl.uniform3f(p.u.V, k, v.x, v.y); gl.uniform2f(p.u.S, self.W, self.H0); gl.uniform2f(p.u.O, 0, 0); gl.uniform1f(p.u.uPx, d); };
    // every line, faint enough that crossings build up like ink; the genre map and the chart stay clear until a book is chosen
    var bent = this.pull > 0.001 || this.arc > 0.001, z = Math.max(0.6, Math.min(2.2, Math.pow(k / this._home().k, 0.5))), base = { map: 0, influence: 0, whole: 0.075, rings: 0.5, wheel: 0.075, time: 0.05 }[s] * (bent ? Math.min(1, 1 / z) : z) * (dk ? 1.3 : 1) * (this.small && s !== 'whole' ? 0.55 : 1) * (any ? 0.35 : 1);
    if (this.mor) base = Math.max(base, 0.03 * (1 - T)) * (s === 'map' || s === 'influence' ? 1 : 0.4 + 0.6 * T);
    common(L); gl.uniform2f(L.u.wrap, 0, 0); gl.uniform1f(L.u.uPull, this.pull); gl.uniform1f(L.u.uArc, this.arc); gl.uniform2f(L.u.C, 0, 0);
    if (base > 0.002) { gl.bindVertexArray(this.lines); var N = bent ? 18 : 1; gl.uniform1f(L.u.uN, N); gl.uniform1f(L.u.uTree, s === 'rings' && !this.mor ? 1 : 0); gl.uniform1f(L.u.uW, Math.min(1.1, 0.7 * z)); gl.uniform1f(L.u.uGrow, 2); gl.uniform1f(L.u.uBend, 0); gl.uniform1f(L.u.uFlow, -1); gl.uniform1f(L.u.uStem, s === 'whole' ? 4 : 1); gl.uniform1f(L.u.uHot, 0); gl.uniform4f(L.u.uC, ink[0], ink[1], ink[2], Math.min(0.55, base)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (N + 1), this.M); }
    var dots = function (pass) { common(D); gl.bindVertexArray(self.dots); gl.uniform1f(D.u.uR, self._rk()); gl.uniform1f(D.u.uDim, any ? 1 : 0); gl.uniform1f(D.u.uPass, pass); gl.uniform1f(D.u.uDust, s === 'map' && !self.mor ? Math.max(0, Math.min(1, 2 - (k / self._home().k - 1) * 2)) : 0); gl.uniform3f(D.u.uCur, self.cur[0], self.cur[1], s === 'map' && !self.mor ? self.cur[2] : 0); gl.uniform1f(D.u.uTime, s === 'map' && !self.reduced ? (self.now || 0) / 1000 % 6283 : 0); tiles.forEach(function (o) { gl.uniform2f(D.u.O, o[0], o[1]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, self.N); }); };
    dots(0);
    if (this.H) {
      common(L); gl.bindVertexArray(this.hot); var way = !!this.way, soft = this.soft, bend = bent || s === 'rings' ? 0 : 0.18, n2 = bent || bend ? 24 : 1, grow = this.reduced ? 1 : ease(Math.min(1, ((this.now || performance.now()) - (this.born || 0)) / 620)), w = way ? 3.2 : soft ? 1.3 : this.small ? 1.2 : this.H > 60 ? 1.6 : 2.1, al = way ? 1 : soft ? 0.6 : 0.9 * Math.max(0.6, Math.min(1, 36 / this.H)), a = dk ? [0.98, 0.62, 0.42] : OUT, b = dk ? [0.6, 0.76, 1] : INN;
      gl.uniform2f(L.u.wrap, s === 'map' && !this.mor ? P[0] : 0, P[1]); gl.uniform1f(L.u.uPull, this.pull); gl.uniform1f(L.u.uArc, this.arc); gl.uniform2f(L.u.C, 0, 0); gl.uniform1f(L.u.uTree, 0); gl.uniform1f(L.u.uHot, this.strong ? 2 : 1); gl.uniform1f(L.u.uN, n2); gl.uniform1f(L.u.uW, w); gl.uniform1f(L.u.uStem, 1);
      gl.uniform1f(L.u.uGrow, grow >= 1 ? 2 : grow); gl.uniform1f(L.u.uBend, bend); gl.uniform1f(L.u.uFlow, soft || grow < 1 ? -2 : this.reduced ? 0 : ((this.now || 0) * 0.03) % 15); gl.uniform4f(L.u.uC, a[0], a[1], a[2], al); gl.uniform4f(L.u.uC2, b[0], b[1], b[2], al);
      var near = tiles; if (s === 'map' && !this.mor) { near = []; tiles.forEach(function (o) { for (var i = -1; i < 2; i++) for (var j = -1; j < 2; j++) near.push([o[0] + i * P[0], o[1] + j * P[1]]); }); near = near.filter(function (o, i) { return near.findIndex(function (q) { return q[0] === o[0] && q[1] === o[1]; }) === i; }); }
      near.forEach(function (o) { gl.uniform2f(L.u.O, o[0], o[1]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (n2 + 1), self.H); });
      if (!this.mor && !soft && grow >= 1) { var A = this.head; common(A); gl.uniform1f(A.u.uBend, bend); gl.uniform1f(A.u.uHot, this.strong ? 2 : 1); gl.uniform2f(A.u.wrap, s === 'map' ? P[0] : 0, P[1]); gl.uniform1f(A.u.uPull, this.pull); gl.uniform1f(A.u.uArc, this.arc); gl.uniform2f(A.u.C, 0, 0); gl.uniform1f(A.u.uAt, way ? 0.55 : 0.62); gl.uniform1f(A.u.uSize, way ? 8 : this.small ? 3 : this.H > 60 ? 4 : 5.2); gl.uniform4f(A.u.uC, a[0], a[1], a[2], 1); gl.uniform4f(A.u.uC2, b[0], b[1], b[2], 1); near.forEach(function (o) { gl.uniform2f(A.u.O, o[0], o[1]); gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, self.H); }); }
    }
    if (any) dots(1);
    gl.bindVertexArray(null); if (!dashes) this._words(tiles);
  };
  // under the dots: genre washes, rings, the chart's grid
  G._ground = function (tiles) {
    var g = this.u, v = this.v, k = v.k, s = this.shape, d = this.dpr, dk = this.dark, fg = dk ? '251,244,226' : '20,20,20', D = this.o.data, self = this; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.W, this.H0); var a = this.mor ? Math.max(0, this.T * 3 - 2) : 1; if (!a) return; g.globalAlpha = a;
    if (s === 'map') tiles.forEach(function (o) { D.regions.forEach(function (r) { var x = (r[2] + o[0]) * k + v.x, y = (r[3] + o[1]) * k + v.y, R = r[4] * k * 1.08; if (x + R < 0 || x - R > self.W || y + R < 0 || y - R > self.H0) return; var c = self._gc(r[0]), q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, c + (dk ? '48' : '20')); q.addColorStop(0.7, c + (dk ? '26' : '11')); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); }); });
    if (s === 'rings') { g.strokeStyle = 'rgba(' + fg + ',.16)'; g.lineWidth = 1; this.ring.r.forEach(function (r, i) { if (!i || i > 2) return; g.beginPath(); g.arc(v.x, v.y, r * k, 0, 7); g.stroke(); }); }
    if (s === 'influence') { var A = this.ax, X = function (x) { return x * k + v.x; }, Y = function (y) { return y * k + v.y; }; g.strokeStyle = 'rgba(' + fg + ',.16)'; g.lineWidth = 1; g.beginPath(); A.bx.forEach(function (x) { g.moveTo(X(x), Y(A.y0)); g.lineTo(X(x), Y(A.y1)); }); A.by.forEach(function (y) { g.moveTo(X(A.x0), Y(y)); g.lineTo(X(A.x1), Y(y)); }); g.stroke(); g.strokeStyle = 'rgba(' + fg + ',.75)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(A.x0), Y(A.y1)); g.lineTo(X(A.x0), Y(A.y0)); g.lineTo(X(A.x1), Y(A.y0)); g.stroke(); }
    if (s === 'time') { g.strokeStyle = 'rgba(' + fg + ',.5)'; g.beginPath(); g.moveTo(-985 * k + v.x, 70 * k + v.y); g.lineTo(985 * k + v.x, 70 * k + v.y); g.stroke(); }
    g.globalAlpha = 1;
  };
  G._gc = function (key) { var L = this.o.genres; for (var i = 0; i < L.length; i++) if (L[i].key === key) return L[i].color; return '#a8a092'; };
  // names, only where there's room: the most connected first, more of them the closer you are
  G._words = function (tiles) {
    var g = this.g, v = this.v, k = v.k, s = this.shape, d = this.dpr, dk = this.dark, fg = dk ? '#fbf4e2' : '#141414', bg = dk ? '#2d4038' : this.o.paper || '#f7f5f0', sm = this.small, W = this.W, H = this.H0, self = this, B = this.o.books, D = this.o.data, box = []; this.tags = [];
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); if (this.mor) return; g.lineJoin = 'round';
    (this.o.keepOut ? this.o.keepOut() : []).forEach(function (r) { box.push(r); });
    var put = function (t, x, y, z, f, o) { o = o || {}; var ft = (f.indexOf('italic ') === 0 ? 'italic ' + z + 'px ' + f.slice(7) : z + 'px ' + f), key = ft + t, w = (self.wide[key] || (g.font = ft, self.wide[key] = g.measureText(t).width)) + 10, x0 = o.al === 'left' ? x - 5 : o.al === 'right' ? x - w + 5 : x - w / 2, r = [x0, x0 + w, y - z - 3, y + 5], pd = o.pad || 0; if (r[1] < 0 || r[0] > W || r[3] < 0 || r[2] > H) return 0; if (!o.force && (r[0] < 3 || r[1] > W - 3 || box.some(function (b) { return r[0] - pd < b[1] && r[1] + pd > b[0] && r[2] - pd * 0.4 < b[3] && r[3] + pd * 0.4 > b[2]; }))) return 0; box.push(r); g.font = ft; g.textAlign = o.al || 'center'; g.globalAlpha = o.a || 1; g.strokeStyle = bg; g.lineWidth = 4.5; g.strokeText(t, x, y); g.fillStyle = o.c || fg; g.fillText(t, x, y); g.globalAlpha = 1; return 1; };
    var lead = this.lead, short = function (i) { return B[i].short; }, at = function (i, o) { var q = o ? [self.x[i] + o[0], self.y[i] + o[1]] : self._near(i); return [q[0] * k + v.x, q[1] * k + v.y]; };
    var name = function (i, z, o, f, col, pad) { var p = at(i, o); var ok = put(short(i), p[0], p[1] - self._r(i) - 5, z, 'italic ' + SERIF, { force: f, c: col, pad: pad }); if (ok) self.tags.push(box[box.length - 1].concat(i)); return ok; };
    // the chosen book, or the chain, with a ring round it
    var ring = function (i) { var p = at(i); g.beginPath(); g.arc(p[0], p[1], self._r(i) + 4, 0, 7); g.strokeStyle = fg; g.lineWidth = 2; g.stroke(); };
    if (lead >= 0) { ring(lead); if (this.tipEl.hidden || this.want !== lead) name(lead, sm ? 21 : 27, null, 1); } else if (this.way) this.way.forEach(function (i) { ring(i); name(i, sm ? 18 : 22, null, 1); }); else if (s === 'rings') { if (this.chain) this.chain.forEach(function (i) { ring(i); if (i !== self.hov) name(i, sm ? 18 : 22, null, 1); }); ring(this.root); if (!this.chain) name(this.root, sm ? 20 : 26, null, 1); }
    if (this.hov >= 0 && this.hov !== lead && !this.chain) ring(this.hov);
    if (s === 'influence') {
      var A = this.ax, X = function (x) { return x * k + v.x; }, Y = function (y) { return y * k + v.y; }, z0 = sm ? 13 : 15, tick = function (t, x, y, al) { put(t, x, y, z0, SANS, { al: al, a: 0.85 }); };
      A.caps.forEach(function (c) { var l = c.c[1] === 'l', t = c.c[0] === 't', y = t ? Y(A.y1) - (sm ? 14 : 34) : Y(A.y0) + (sm ? 62 : 78); put(c.t.replace('Name-droppers', 'Big mentioners'), l ? X(A.x0) : X(A.x1), y, sm ? 18 : 23, SERIF, { al: l ? 'left' : 'right' }); if (!sm) put(c.s, l ? X(A.x0) : X(A.x1), y + 19, 14, SANS, { al: l ? 'left' : 'right', a: 0.7 }); });
      A.tx.forEach(function (t) { tick(t.t, X(t.x), Y(A.y0) + 20); }); A.ty.forEach(function (t) { tick(t.t, X(A.x0) - 9, Y(t.y) + 5, 'right'); });
      put(A.xt, X(A.x1), Y(A.y0) + 41, z0, SANS, { al: 'right' }); g.save(); g.translate(X(A.x0) - (sm ? 44 : 60), Y((A.y0 + A.y1) / 2)); g.rotate(-Math.PI / 2); g.font = z0 + 'px ' + SANS; g.textAlign = 'center'; g.fillStyle = fg; g.fillText('mentioned by more books →', 0, 0); g.restore();
      if (!this.any) this.bins.forEach(function (b) { if (b[3] > 150) put(b[3].toLocaleString('en-US') + ' books', X(b[0]), Y(b[1]) + 6, sm ? 14 : 18, SERIF, {}); });
    }
    if (s === 'map') tiles.forEach(function (o) { D.regions.forEach(function (r) { var gl = self.o.genres.filter(function (q) { return q.key === r[0]; })[0]; put(gl ? gl.name : r[1], (r[2] + o[0]) * k + v.x, (r[3] + o[1]) * k + v.y, Math.round((sm ? 19 : 22) + Math.min(13, r[4] / 26)), SERIF, { c: gl && !dk ? gl.color : null, a: self.any ? 0.55 : 0.95 }); }); });
    if (s === 'wheel') this.slices.forEach(function (q) { if (q[1] < 0.09) return; var r = 998 * k, x = Math.cos(q[0]), y = Math.sin(q[0]); put(self.o.genres[q[2]].name, v.x + x * r, v.y + y * r + 6, sm ? 15 : 20, SERIF, { al: x > 0.25 ? 'left' : x < -0.25 ? 'right' : 'center' }); });
    if (s === 'time') [[0, 'year 0'], [1500, '1500'], [1600, '1600'], [1700, '1700'], [1800, '1800'], [1900, '1900'], [1950, '1950'], [2000, '2000'], [YEARS[YEARS.length - 1][0], String(YEARS[YEARS.length - 1][0])]].forEach(function (y) { put(y[1], self._yearX(y[0]) * k + v.x, 80 * k + v.y + 6, sm ? 13 : 15, SANS, { force: 1 }); }), put((sm ? '↑ ' : '↓ ') + B.filter(function (b) { return !b.year; }).length.toLocaleString('en-US') + ' books whose year isn’t filled in yet', (sm ? 80 : -959) * k + v.x, (sm ? 230 : 150) * k + v.y, sm ? 13 : 15, SANS, { al: sm ? 'center' : 'left', a: 0.9 });
    if (s === 'rings') this.ring.r.forEach(function (r, i) { if (i && i < 3 && self.ring.n[i] > 2) put(i + (i < 2 ? ' jump' : ' jumps'), v.x, v.y - r * k - 4, sm ? 13 : 15, SANS, { a: 0.9 }); });
    var OC = dk ? '#fa9e6b' : '#a83a1c', IC = dk ? '#99c2ff' : '#29549e', tint = function (h, i) { return self.out[h].indexOf(i) >= 0 ? OC : IC; }, near = function (h, n) { self.adj[h].slice().sort(function (a, b) { return self.deg[b] - self.deg[a]; }).slice(0, n).forEach(function (i) { if (!B[i].quiet) name(i, sm ? 15 : 17, null, 0, tint(h, i)); }); };
    if (lead >= 0 && !this.soft) { near(lead, sm ? 11 : 30); return; }
    if (s === 'rings' && !this.chain) { near(this.root, sm ? 14 : 60); if (k / this._home().k < 1.6) return; }
    if (this.way) return;
    var base = { map: sm ? 8 : 24, whole: sm ? 7 : 13, rings: sm ? 6 : 16, wheel: sm ? 0 : 12, time: sm ? 5 : 20, influence: sm ? 5 : 22 }[s], n = Math.min(sm ? 30 : 110, Math.round(base * Math.pow(k / this._home().k, 1.7))), c = 0, R = this.rank;
    for (var q = 0; q < R.length && c < n; q++) { var i = R[q]; if (B[i].quiet || (s === 'time' && !B[i].year)) continue; for (var t = 0; t < tiles.length; t++) { var p = at(i, tiles[t]); if (p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue; c += name(i, s === 'map' ? (sm ? 14.5 : 15.5) : c < 5 ? (sm ? 17 : 21) : (sm ? 14.5 : 16.5), tiles[t], 0, null, s === 'map' ? 14 : 0); } }
  };

  // ---------- hands ----------
  G.tip = function (i) { var t = this.tipEl; if (i < 0) { t.hidden = true; return; } var q = this._near(i), x = this.sx(q[0]), y = this.sy(q[1]), r = this._r(i); t.innerHTML = this.o.tip(this.keys[i]); t.hidden = false; var w = t.offsetWidth, h = t.offsetHeight; t.style.transform = 'translate(' + Math.round(Math.max(6, Math.min(this.W - this._inset().r - w + 10, x + r + 12))) + 'px,' + Math.round(y - r - h - 10 < 6 ? y + r + 12 : y - r - h - 10) + 'px)'; };
  G._events = function () {
    var self = this, c = this.over, T = {}, n = 0, moved = 0, trail = [], add = function (el, t, f, o) { el.addEventListener(t, f, o); self.on.push([el, t, f, o]); };
    var at = function (e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, two = function () { var k = Object.keys(T); return [T[k[0]], T[k[1]]]; };
    add(c, 'wheel', function (e) { e.preventDefault(); self.vel = null; self.point(-1); clearTimeout(self.settle); self.settle = setTimeout(function () { if (self.last && !self.dead) self.point(self.pick(self.last[0], self.last[1], 6)); }, 220); var p = at(e), u = e.deltaMode === 1 ? 24 : 1; if (!e.ctrlKey && !e.metaKey) { self.fly = null; self.tip(-1); self.free = true; self.v = self._hold({ k: self.v.k, x: self.v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u, y: self.v.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * u }); self.draw(); return; } self.tip(-1); self.zoomBy(Math.exp(-Math.max(-40, Math.min(40, e.deltaY * u)) * 0.01), p[0], p[1], true); }, { passive: false });
    add(c, 'pointerdown', function (e) { if (e.button > 0) return; try { c.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ } if (!T[e.pointerId]) n++; T[e.pointerId] = at(e); if (n === 1) moved = 0; self.fly = null; self.vel = null; trail = []; });
    add(c, 'pointermove', function (e) {
      var p = at(e), o = T[e.pointerId];
      if (!o) { if (e.pointerType === 'touch' || self.mor) return; self.last = p; if (self.shape === 'map') self._ask(); var i = self.pick(p[0], p[1], 6); c.style.cursor = i >= 0 ? 'pointer' : ''; self.point(i); return; }
      if (n === 2) { var a = two(), d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), m0 = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; T[e.pointerId] = p; a = two(); var m1 = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; self.v = { k: self.v.k, x: self.v.x + m1[0] - m0[0], y: self.v.y + m1[1] - m0[1] }; self.zoomBy(Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) / (d0 || 1), m1[0], m1[1], true); moved = 99; return; }
      moved += Math.hypot(p[0] - o[0], p[1] - o[1]); T[e.pointerId] = p; if (moved < 4) return; c.style.cursor = 'grabbing'; self.last = null; self.point(-1); trail.push([e.timeStamp, p[0], p[1]]); if (trail.length > 6) trail.shift(); self.free = true; self.v = self._hold({ k: self.v.k, x: self.v.x + p[0] - o[0], y: self.v.y + p[1] - o[1] }); self.draw();
    });
    var up = function (e) {
      if (!T[e.pointerId]) return; delete T[e.pointerId]; n--; c.style.cursor = ''; if (n > 0 || e.type !== 'pointerup') return; var p = at(e);
      if (moved < (e.pointerType === 'touch' ? 9 : 5)) { if (self.mor) return; var i = self.pick(p[0], p[1], e.pointerType === 'touch' ? 22 : 4, e.pointerType === 'touch'); self.o.onPick(i < 0 ? null : self.keys[i]); return; }
      var a = trail[0], b = trail[trail.length - 1]; if (a && b && b[0] - a[0] > 8 && e.timeStamp - b[0] < 60 && !self.reduced && moved < 90000) { self.vel = [(b[1] - a[1]) / (b[0] - a[0]), (b[2] - a[2]) / (b[0] - a[0])]; self.vt = 0; self.draw(); }
    };
    add(c, 'pointerup', up); add(c, 'pointercancel', up); add(c, 'pointerleave', function () { self.last = null; self.point(-1); self._ask(); });
    add(c, 'dblclick', function (e) { var p = at(e), i = self.pick(p[0], p[1], 8); if (i < 0) self.zoomBy(2, p[0], p[1]); else if (self.o.onOpen) self.o.onOpen(self.keys[i]); });
    add(document, 'keydown', function (e) { if (e.key === 'Escape' && !/INPUT|TEXTAREA/.test((e.target || {}).tagName)) self.o.onPick(null); });
    add(document, 'visibilitychange', function () { self.draw(); });
    if (window.ResizeObserver) { this.ro = new ResizeObserver(function () { var w = self.W, h = self.H0; var r = self.host.getBoundingClientRect(); if (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1) return; var c0 = [(w / 2 - self.v.x) / self.v.k, (h / 2 - self.v.y) / self.v.k], z = self.v.k / self._home().k; self._size(); var k = self._home().k * z; self.fly = null; self.v = { k: k, x: self.W / 2 - c0[0] * k, y: self.H0 / 2 - c0[1] * k }; self.paint(); }); this.ro.observe(this.host); }
  };
  G.snap = function () { var c = document.createElement('canvas'), g = c.getContext('2d'); c.width = this.canvas.width; c.height = this.canvas.height; this.paint(); g.drawImage(this.under, 0, 0); g.drawImage(this.canvas, 0, 0); g.drawImage(this.over, 0, 0); return c; };
  G.destroy = function () { this.dead = true; clearTimeout(this.twk); clearTimeout(this.wait); cancelAnimationFrame(this.raf); this.on.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); }); if (this.ro) this.ro.disconnect(); var x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); this.host.innerHTML = ''; };
  Graph.ok = function () { if (Graph._ok == null) { try { var g = document.createElement('canvas').getContext('webgl2'); Graph._ok = !!g; var x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { Graph._ok = false; } } return Graph._ok; };
  window.BJGraph = Graph;
})();
