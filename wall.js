/* BookJumpr — the default home: a wall of books around the words.
 *
 * The headline, a line from a real book and the search sit still in the middle; the wall pans in any direction around
 * them. Books shrink out of the way as they near the words and grow back past them. Every few seconds a book lights up and
 * a book it mentions hops out of it to its own place on the wall; the next jump starts from a book that is still lit.
 * Behind it all is hand-drawn graph paper with doodles, which drifts a little slower than the books.
 *
 * Imperative (no React) and transforms only, like home.js, which still draws the older homes (?home=a|b|c).
 * The loop sleeps whenever nothing moves. The slow "breath" starts at the visitor's first move, or after 12s, so a slow
 * phone can finish loading first. Reduced motion: no breath, no flight; jumps simply light up.
 *
 * new BJDoorWall({ root, stage, pool: [book ids], html(id, big), color(id), book(id) → { title, author, named }, papers,
 *                  onOpen(id, el), reduced })
 */
(function () {
  'use strict';

  // [the book that mentions, the book it mentions, the line, the words in it that name the book]. Each is a mention in the
  // database with its saved line (some are shortened); tools/test-site.mjs checks that they still are.
  var JUMPS = [
    ['stephen-chbosky/the-perks-of-being-a-wallflower', 'william-shakespeare/hamlet', 'I have spent the whole vacation reading Hamlet.', 'Hamlet'],
    ['stephen-chbosky/the-perks-of-being-a-wallflower', 'j-d-salinger/the-catcher-in-the-rye', 'It’s The Catcher in the Rye.', 'The Catcher in the Rye'],
    ['stephen-chbosky/the-perks-of-being-a-wallflower', 'henry-david-thoreau/walden', 'Kelly’s favorite book just happens to be Walden by Henry David Thoreau.', 'Walden'],
    ['j-d-salinger/the-catcher-in-the-rye', 'f-scott-fitzgerald/the-great-gatsby', 'I was crazy about The Great Gatsby. Old Gatsby. Old sport.', 'The Great Gatsby'],
    ['j-d-salinger/the-catcher-in-the-rye', 'william-shakespeare/romeo-and-juliet', 'Oh, Romeo and Juliet! Lovely! Didn’t you just love it?', 'Romeo and Juliet'],
    ['j-d-salinger/the-catcher-in-the-rye', 'somerset-maugham/of-human-bondage', 'You take that book Of Human Bondage, by Somerset Maugham, though.', 'Of Human Bondage'],
    ['j-d-salinger/the-catcher-in-the-rye', 'charles-dickens/oliver-twist', 'He’s carrying this copy of Oliver Twist and so’s she.', 'Oliver Twist'],
    ['somerset-maugham/of-human-bondage', 'gustave-flaubert/madame-bovary', 'Hayward talked of Richard Feverel and Madame Bovary, of Verlaine, Dante, and Matthew Arnold.', 'Madame Bovary'],
    ['haruki-murakami/norwegian-wood', 'j-d-salinger/the-catcher-in-the-rye', 'No War and Peace, no Kenzaburo Oe, no Catcher in the Rye.', 'Catcher in the Rye'],
    ['jo-walton/among-others', 'charlotte-bronte/jane-eyre', 'It’s very tragic actually, a bit like Jane Eyre.', 'Jane Eyre'],
    ['jo-walton/among-others', 'aldous-huxley/brave-new-world', 'You’d have to start with babies, like Brave New World, which I see now is influenced by Plato.', 'Brave New World'],
    ['aldous-huxley/brave-new-world', 'william-shakespeare/king-lear', 'Do you remember that bit in King Lear?', 'King Lear'],
    ['aldous-huxley/brave-new-world', 'william-shakespeare/romeo-and-juliet', 'Upstairs in his room the Savage was reading Romeo and Juliet.', 'Romeo and Juliet'],
    ['john-green/looking-for-alaska', 'herman-melville/moby-dick', 'He lay on the top bunk, reading for his English class. Moby-Dick.', 'Moby-Dick'],
    ['elena-ferrante/the-story-of-a-new-name', 'louisa-may-alcott/little-women', 'I looked for Little Women, I found it.', 'Little Women'],
    ['louisa-may-alcott/little-women', 'walter-scott/ivanhoe', 'Meg went back to toast her feet and read Ivanhoe, and Jo began to dig paths with great energy.', 'Ivanhoe'],
    ['harper-lee/to-kill-a-mockingbird', 'walter-scott/ivanhoe', 'Jem sat down in a cane-bottom chair and opened Ivanhoe.', 'Ivanhoe'],
    ['donna-tartt/the-secret-history', 'f-scott-fitzgerald/the-great-gatsby', 'When I could no longer concentrate on Greek ... I read The Great Gatsby.', 'The Great Gatsby'],
    ['donna-tartt/the-goldfinch', 'leo-tolstoy/war-and-peace', 'Oh, yes. Prince Boris! War and Peace. I’m named like him.', 'War and Peace'],
    ['r-f-kuang/babel', 'adam-smith/the-wealth-of-nations', 'The boy glanced at the title. The Wealth of Nations, by Adam Smith.', 'The Wealth of Nations'],
    ['r-f-kuang/babel', 'mary-shelley/frankenstein', 'He greatly enjoyed Mary Shelley’s Frankenstein.', 'Frankenstein'],
    ['david-mitchell/the-bone-clocks', 'james-joyce/ulysses', 'Will I die without ever reading Ulysses to the end?', 'Ulysses'],
    ['roberto-bolano/the-savage-detectives', 'daniel-defoe/robinson-crusoe', 'I felt like Robinson Crusoe when he discovers the footstep in the sand.', 'Robinson Crusoe'],
    ['j-d-salinger/franny-and-zooey', 'j-m-barrie/peter-pan', 'Even before the curtain goes up at ‘Peter Pan,’ I’m a goddam puddle of tears.', 'Peter Pan'],
    ['sally-rooney/beautiful-world-where-are-you', 'leo-tolstoy/anna-karenina', 'No, I think at the time I’d just finished reading Anna Karenina.', 'Anna Karenina'],
    ['carlos-ruiz-zafon/the-shadow-of-the-wind', 'fyodor-dostoevsky/the-brothers-karamazov', 'The day was turning out to be longer than The Brothers Karamazov.', 'The Brothers Karamazov'],
    ['toni-morrison/god-help-the-child', 'homer/the-odyssey', 'Until I was in prison I’d never read The Odyssey or Jane Austen.', 'The Odyssey'],
    ['d-h-lawrence/the-rainbow', 'emily-bronte/wuthering-heights', 'He bought her a copy of Wuthering Heights from a bookstall.', 'Wuthering Heights'],
    ['willa-cather/one-of-ours', 'miguel-de-cervantes/don-quixote', 'I’m no sissy, but that fellow’s a regular Don Quixote.', 'Don Quixote'],
    ['min-jin-lee/pachinko', 'charles-dickens/david-copperfield', 'My favorite is the first one he gave me, David Copperfield. I admire David.', 'David Copperfield']
  ];
  // What the empty search box suggests; pressing Enter on it opens the book.
  var TRY = ['haruki-murakami/norwegian-wood', 'donna-tartt/the-goldfinch', 'herman-melville/moby-dick', 'charlotte-bronte/jane-eyre', 'haruki-murakami/kafka-on-the-shore',
    'donna-tartt/the-secret-history', 'miguel-de-cervantes/don-quixote', 'james-joyce/ulysses', 'louisa-may-alcott/little-women', 'elena-ferrante/my-brilliant-friend'];

  // ---------- the paper ----------
  var TILE = 624;
  var rng = function (s) { return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  // Graph paper drawn by hand: every line wanders a little (whole waves, so the tile repeats), lifts now and then,
  // presses harder in places, and is sometimes gone over twice.
  var gridTile = function (ink) {
    var q = rng(20), u = function (a, b) { return a + (b - a) * q(); }, cell = 26, s = '';
    var line = function (k, vert) {
      var W = [[u(0.35, 0.95), Math.round(u(1, 3)), u(0, 6.28)], [u(0.2, 0.5), Math.round(u(4, 7)), u(0, 6.28)], [u(0.08, 0.22), Math.round(u(11, 17)), u(0, 6.28)]];
      var off = k * cell + cell / 2 + u(-1.5, 1.5);
      var f = function (t) { return off + 1.9 * W.reduce(function (m, w) { return m + w[0] * Math.sin(w[1] * t / TILE * 6.2832 + w[2]); }, 0); };
      var run = function (a, b, dy, w, o) {
        var d = ''; for (var t = a; ; t = Math.min(b, t + 13)) { d += (d ? 'L' : 'M') + (vert ? (f(t) + dy).toFixed(1) + ' ' + t.toFixed(0) : t.toFixed(0) + ' ' + (f(t) + dy).toFixed(1)); if (t >= b) break; }
        s += '<path d="' + d + '" stroke-width="' + w.toFixed(2) + '" stroke-opacity="' + o.toFixed(2) + '"/>';
      };
      var x = 0, n = 1 + Math.floor(q() * 3);
      for (var i = 1; i <= n; i++) { var c = Math.max(x + 40, TILE * i / (n + 1) + u(-60, 60)); run(x, c - u(3, 11), 0, u(0.75, 1.45), u(0.55, 1)); x = c; }
      run(x, TILE, 0, u(0.75, 1.45), u(0.55, 1));
      if (q() < 0.22) { var a = u(0, TILE - 190); run(a, a + u(90, 180), 1.8, 0.8, 0.6); }
    };
    for (var k = 0; k < TILE / cell; k++) { line(k, 0); line(k, 1); }
    return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + TILE + '" height="' + TILE + '"><g fill="none" stroke="' + ink + '" stroke-linecap="round">' + s + '</g></svg>') + '")';
  };
  var P = function (d, x) { return '<path d="' + d + '"' + (x || '') + '/>'; };
  var BOOK = function (t) { return '<g transform="' + t + '">' + P('M-5 -7 L5 -7.5 L5.4 7 L-5.2 7.3 Z M-2.4 -7 L-2.2 7') + '</g>'; };
  var STAR = function (s) { return P('M0 -9 C1 -3 3 -1 9 0 C3 1 1 3 0 9 C-1 3 -3 1 -9 0 C-3 -1 -1 -3 0 -9 Z', ' transform="scale(' + s + ')"'); };
  var OPEN = function (r) { return P('M0 -6 C-5 -10 -13 -10 -18 -8 V9 C-13 7 -5 7 0 11 C5 7 13 7 18 9 V-8 C13 -10 5 -10 0 -6 Z M0 -6 V11 M-14 -3 C-10 -4 -6 -3 -4 -1 M-14 2 C-10 1 -6 2 -4 4 M14 -3 C10 -4 6 -3 4 -1', ' transform="rotate(' + r + ') scale(1.2)"'); };
  // Doodles round 0,0: the first set in the paper's own ink, the second in coloured pencil.
  var INKED = [BOOK('rotate(38)'), STAR(1.3), STAR(0.85), OPEN(-8), OPEN(6),
    P('M0 0 c-6 4 -8 10 -4 15 c4 3 9 0 8 -5 c-1 -4 -6 -4 -6 -4 M14 0 c-6 4 -8 10 -4 15 c4 3 9 0 8 -5 c-1 -4 -6 -4 -6 -4', ' transform="translate(-6 -10) scale(1.5)"'),
    P('M4 -8 c3 -4 9 -1 8 4 c-1 7 -11 8 -14 1 c-4 -9 5 -18 15 -15 c12 4 13 20 2 26 c-8 4 -18 1 -23 -6'),
    P('M-46 14 c20 -30 54 -24 46 -2 c-6 16 -28 7 -14 -14 c12 -16 36 -18 52 -9 M30 -21 l9 10 l-13 6'),
    '<g transform="rotate(-12)">' + P('M-29 -19 H27 Q31 -18 30 -14 L31 15 Q30 20 26 19 L-27 20 Q-32 19 -31 15 L-32 -15 Q-32 -19 -29 -19 Z', ' stroke-dasharray="5 4"') + P('M-17 -5 L17 -6 M-17 4 L9 5') + '</g>',
    P('M-36 0 q9 -12 18 0 t18 0 t18 0 t18 0')];
  var PENCIL = [P('M-14 0 a9 9 0 1 0 .1 -.1 M8 0 a9 9 0 1 0 .1 -.1 M-5 -1 q3 -4 5 -1 M-23 -2 l-6 -9 M17 -3 l7 -8', ' transform="translate(0 4) rotate(-8)"'),
    P('M0 -20 L1 20 L-6 14 L-13 21 L-13 -19 Z', ' transform="rotate(5)"'),
    P('M-14 -6 H12 V4 Q11 14 0 14 Q-13 14 -14 4 Z M12 -3 q9 -1 8 5 q-1 6 -9 5 M-6 -12 q-4 -4 0 -8 M3 -12 q-4 -4 0 -8'),
    P('M-5 -24 H5 L5.5 14 L0 25 L-5.5 14 Z M-5.5 14 H5.5 M-5 -18 H5', ' transform="rotate(40)"'),
    P('M4 18 c-15 -12 -9 -32 9 -34 c-11 10 -7 27 11 28 c-5 6 -13 9 -20 6 Z', ' transform="translate(-10 0)"'),
    '<g transform="rotate(-14)">' + P('M-12 -11 L11 -12 L12 11 L-11 12 Z') + P('M-5 -5 h.1 M5 -5 h.1 M0 0 h.1 M-5 6 h.1 M5 6 h.1', ' stroke-width="4"') + '</g>',
    P('M-14 -10 q12 -17 24 -2 q12 15 -3 22 q-15 6 -14 -8 M-2 28 h.1', ' transform="translate(2 -6)"'),
    P('M-14 -2 l30 -12 l-11 30 l-6 -14 Z'), P('M0 -8 c-9 -11 -25 2 -1 20 c25 -17 10 -32 1 -20 Z'),
    P('M-42 14 Q0 -34 38 8', ' stroke-dasharray=".1 7" stroke-width="3"') + BOOK('translate(48 -2) rotate(44)')];

  // ---------- helpers ----------
  var el = function (cls, parent, tag) { var e = document.createElement(tag || 'div'); e.className = cls; if (parent) parent.appendChild(e); return e; };
  var sm = function (a, b, v) { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
  var ease = function (u) { return u * u * u * (u * (6 * u - 15) + 10); };
  var hypot = function (a, b) { return Math.sqrt(a * a + b * b); };
  var mod = function (v, n) { return ((v % n) + n) % n; };
  var shuffled = function (a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  // Text that reads on a cover colour: ink, or cream on the dark ones.
  var inkOn = function (hex) {
    var l = [1, 3, 5].reduce(function (s, i, k) { var v = parseInt(hex.substr(i, 2), 16) / 255; return s + [0.2126, 0.7152, 0.0722][k] * (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }, 0);
    return l > 0.2 ? '#141414' : '#fdf8ea';
  };
  var BREATH = 8200, HOP = 1350, REST = 3400;

  var Wall = function (o) {
    this.o = o; this.root = o.root; this.stage = o.stage; this.still = !!o.reduced;
    var q = function (s) { return o.root.querySelector(s); };
    this.panel = q('[data-dw-panel]'); this.line = q('[data-dw-line]'); this.input = q('input'); this.die = q('[data-dw-die]');
    this.jumps = JUMPS.filter(function (j) { return o.book(j[0]) && o.book(j[1]); });
    this.sx = this.sy = this.vx = this.vy = 0; this.amp = 0; this.lit = []; this.hops = []; this.done = {}; this.found = []; this.timers = []; this.dim = 0;
    var now = performance.now(); this.born = this.last = now; this.next = now + 1400; this.quiet = -1e9;
    this._build(); this._listen(); this._hint(); this._first();
    var self = this; this.frame = function (t) { self.raf = 0; if (!self.dead) { self._tick(t); } };
    this._wake();
  };
  var W = Wall.prototype;

  W._later = function (f, ms) { var self = this; var id = setTimeout(function () { if (!self.dead) f(); }, ms); this.timers.push(id); if (this.timers.length > 60) this.timers = this.timers.slice(-40); return id; };
  W._wake = function () { if (!this.raf && !this.dead) { this.raf = requestAnimationFrame(this.frame); } };

  // ---------- building ----------
  W._build = function () {
    var o = this.o, st = this.stage, vw = this.root.clientWidth || innerWidth, vh = this.root.clientHeight || innerHeight;
    st.innerHTML = '';
    this.vw = vw; this.vh = vh; this.narrow = vw < 640;
    var cw = this.cw = Math.round(this.narrow ? Math.max(57, Math.min(88, vw * 0.149)) : Math.max(88, Math.min(128, vw * 0.0744)));
    this.ch = cw * 1.6; this.gap = Math.round(cw * 0.14); this.stepX = cw + this.gap; this.stepY = this.ch + this.gap;
    var nc = Math.ceil(vw / this.stepX) + 2; nc += nc % 2;                      // even, so the stagger meets itself where the wall wraps
    var nr = Math.ceil(vh / this.stepY) + 2;
    this.LX = nc * this.stepX; this.LY = nr * this.stepY; this.x0 = (vw - (this.LX - this.gap)) / 2;
    st.style.setProperty('--cw', cw + 'px');

    this.pan = el('dw-paper', st); this.pan.style.cssText = 'left:' + -TILE + 'px;top:' + -TILE + 'px;width:' + (vw + 2 * TILE) + 'px;height:' + (vh + 2 * TILE) + 'px';
    this.pan.style.backgroundImage = gridTile(getComputedStyle(this.root).getPropertyValue('--pl').trim() || '#000');
    this._doodles(el('dw-dood', st));

    // Books come from the pool in order (best known first) and are never on show twice.
    var layer = el('dw-layer', st), pool = o.pool; this.cells = []; this.at = {};
    var want = Math.max(nc * nr, 96), first = [], known = {}; pool.forEach(function (id) { known[id] = 1; });
    this.jumps.forEach(function (j) { [j[0], j[1]].forEach(function (id) { if (known[id] === 1 && first.length < nc * nr * 0.7) { known[id] = 2; first.push(id); } }); });
    var rest = pool.filter(function (id) { return known[id] === 1; }), seats = shuffled(first.concat(rest.slice(0, Math.max(0, nc * nr - first.length))));      // the books that jump are in the wall from the start
    var order = seats.concat(shuffled(rest.slice(nc * nr - first.length, want - first.length))), spare = rest.slice(Math.max(0, want - first.length));
    this.queue = order.slice(nc * nr).concat(spare);
    for (var c = 0, n = 0; c < nc; c++) for (var r = 0; r < nr; r++) {
      if (n >= order.length) break;
      var a = el('dw-bk', layer, 'a'), q = { el: a, inn: el('dw-in', a), bx: this.x0 + c * this.stepX + cw / 2, by: r * this.stepY + (c % 2) * this.ch * 0.45, ph: ((c * 37 + r * 53) % 100) / 100 - 0.5, lit: 0, d: 1 };
      a.tabIndex = -1; a.draggable = false; a._q = q; this.cells.push(q); this._face(q, order[n++]);
    }
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('class', 'dw-trail'); st.appendChild(this.svg);
    this.fly = el('dw-fly', st); this.flyShade = el('dw-shade', this.fly); this.flyIn = el('dw-in', this.fly);
    this.lit = []; this.hops = []; this.flight = this.plan = this.src = null; this.found = [];
    this._measure(); this.rx = this.RX; this.ry = this.RY;
    this.rest0 = null; this.loose = false; if (this.narrow) this.sy = this._seat(0, 0)[1];
  };
  // Phones: six columns fit the screen, the words take the middle four, and a whole book stands on either side (.dw-panel in
  // index.html is that wide). The place to rest nearest (px, py): columns lined up like that, at the height with the most books in view.
  W._seat = function (px, py) {
    var best = -1e9, at = py, k, i;
    for (k = -12; k <= 12; k++) {
      var s = py + k / 24 * this.stepY, n = -Math.abs(k) * 0.012;
      for (i = 0; i < this.cells.length; i++) {
        var q = this.cells[i], x = mod(q.bx + this.cw, this.LX) - this.cw, y = mod(q.by + s, this.LY) - this.stepY * 0.6;
        if (this._clearOf(x, y, 4)) n += Math.max(0, Math.min(this.vh, y + this.ch / 2) - Math.max(0, y - this.ch / 2)) / this.ch * (x > -this.cw / 2 && x < this.vw + this.cw / 2 ? 1 : 0);
      }
      if (n > best) { best = n; at = s; }
    }
    return [Math.round(px / this.stepX) * this.stepX, at];
  };
  // Does a whole cover here keep off the words and the search box?
  W._clearOf = function (x, y, m) {
    var w = this.cw / 2 + m, h = this.ch / 2 + m;
    return !this.words.some(function (b) { return x + w > b.l && x - w < b.r && y + h > b.t && y - h < b.b; });
  };
  W._doodles = function (box) {
    var q = rng(77), cols = this.narrow ? 4 : 8, rows = 6, W1 = this.vw + 140, H1 = this.vh + 100, cells = [], bag = [], i;
    for (i = 0; i < cols * rows; i++) cells.push(i);
    INKED.concat(INKED).forEach(function (d) { bag.push([0, d]); }); PENCIL.concat(PENCIL).forEach(function (d) { bag.push([1, d]); });
    var mix = function (a) { for (var n = a.length - 1; n > 0; n--) { var j = Math.floor(q() * (n + 1)), t = a[n]; a[n] = a[j]; a[j] = t; } return a; };
    mix(cells); mix(bag);
    this.dood = bag.slice(0, cells.length).map(function (b, n) {
      var c = cells[n] % cols, r = Math.floor(cells[n] / cols), e = el('dw-d' + (b[0] ? ' pencil' : ''), box);
      e.innerHTML = '<svg viewBox="-60 -40 120 80" width="120" height="80" aria-hidden="true">' + b[1] + '</svg>';
      return { el: e, x: (c + 0.5 + (q() - 0.5) * 0.56) * W1 / cols, y: (r + 0.5 + (q() - 0.5) * 0.5) * H1 / rows };
    });
  };
  W._measure = function () {
    var p0 = this.panel, R = this.root.getBoundingClientRect(), p = this.panel.getBoundingClientRect(), n = this.narrow, box = function (e) { var b = e && e.getBoundingClientRect(); return b && b.width ? { l: b.left - R.left, r: b.right - R.left, t: b.top - R.top, b: b.bottom - R.top } : null; };
    this.cx = p.left - R.left + p.width / 2; this.cy = p.top - R.top + p.height / 2; this.pw = p.width; this.ph = p.height;
    this.RX = p.width / 2 + this.cw * (n ? 0.22 : 0.42) + 8; this.RY = p.height / 2 + this.ch * 0.4 + 8;
    this.words = ['.dw-h1', '[data-dw-line]', '.dw-search'].map(function (s) { return box(p0.querySelector(s)); }).filter(Boolean);
    this.corners = [box(this.root.querySelector('.dw-home')), box(this.root.querySelector('.hx-nav'))].filter(Boolean);
  };

  // ---------- books ----------
  W._face = function (q, id) {
    if (q.id && this.at[q.id] === q) delete this.at[q.id];
    q.id = id; this.at[id] = q; q.el.href = '/' + id; q.inn.innerHTML = this.o.html(id, this.cw >= 130);
  };
  W._light = function (q, v, ms) {
    q.el.style.transition = ms ? '--lit ' + ms + 'ms ease-in-out' : 'none'; q.el.style.setProperty('--lit', v); q.lit = v;
    clearTimeout(q.zt); if (v) q.el.style.zIndex = 1; else q.zt = setTimeout(function () { q.el.style.zIndex = ''; }, ms || 0);
  };
  // the next book waiting that isn't on the wall
  W._spare = function () { for (var i = 0; i < this.queue.length; i++) if (!this.at[this.queue[i]]) return this.queue[i]; return this.queue[0]; };
  // Put another book in a place. If that book is already somewhere on the wall they trade places.
  W._swap = function (q, id) {
    if (q.id === id) return;
    var o = this.at[id], old = q.id;
    if (!o) { this.queue = this.queue.filter(function (x) { return x !== id; }); this.queue.push(old); }
    [[q, id], [o, old]].forEach(function (p) { if (p[0]) { p[0].id = p[1]; p[0].el.href = '/' + p[1]; } });
    delete this.at[old]; this.at[id] = q; if (o) this.at[old] = o;
    this._turn(o ? [q, o] : [q]);
  };
  // One cover dissolves into the next: the old one lies on top and fades, so the page never shows through.
  W._turn = function (cells) {
    var self = this;
    cells.forEach(function (q) {
      var old = q.inn.lastElementChild; [].slice.call(q.inn.children, 0, -1).forEach(function (e) { e.remove(); });
      q.inn.innerHTML = self.o.html(q.id, self.cw >= 130); if (self.still || !old || !q.inn.animate) return;
      var top = el('dw-was', q.inn); top.appendChild(old);
      top.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-in-out', fill: 'forwards' }).onfinish = function () { top.remove(); };
    });
  };
  W._place = function (q, t) {
    var LX = this.LX, LY = this.LY, cw = this.cw, y = mod(q.by + this.sy, LY) - this.stepY * 0.6, gx = mod(q.bx + this.sx + cw, LX) - cw;
    // a book that leaves one side comes back on the other as a different one
    if (q.y0 != null && (Math.abs(y - q.y0) > LY / 2 || Math.abs(gx - q.x0) > LX / 2)) {
      if (q.lit) { this._light(q, 0); this.lit = this.lit.filter(function (z) { return z !== q; }); }
      if (q !== this.plan && this.queue.length) { var id = this.queue.shift(); this.queue.push(q.id); this._face(q, id); }
    }
    q.y0 = y; q.x0 = gx;
    var dx = gx - this.cx, dy = y - this.cy, R = hypot(dx, dy) || 1, ux = dx / R, uy = dy / R;
    var r = Math.pow(Math.pow(Math.abs(dx / this.rx), 4) + Math.pow(Math.abs(dy / this.ry), 4), 0.25) || 0.001;
    // books shrink out of the way of the words; their neighbours lean aside a little
    var x = gx + ux * (this.narrow ? 0 : 22) * sm(0.8, 1.1, r) * (1 - sm(1.1, 2.3, r)), s = sm(0.8, 1.14, r);
    if (this.narrow) {      // little room: a book is either there or not, and pops in and out quickly, so none is left half-shrunk
      var there = this._clearOf(x, y, q.v > 0.5 ? 3 : 6) ? 1 : 0;
      if (q.v == null || this.still) q.v = there; else if (Math.abs(there - q.v) > 0.01) { q.v += (there - q.v) * 0.24; this.busyFade = true; } else q.v = there;
      s = q.v;
    }
    // the breath: in and out from the middle, each book a little behind its neighbour, so each draws a small uneven loop
    if (this.amp > 0.001) {
      var p = t / BREATH * 6.2832 - R * 0.0034 + q.ph * 0.7, a = this.amp, br = Math.sin(p) + 0.22 * Math.sin(2 * p + 0.6), sw = Math.cos(p) * 0.8;
      x += a * (ux * br * 2.3 - uy * sw * 2); y += a * (uy * br * 2.3 + ux * sw * 2 + sw * 0.6); s *= 1 + a * 0.0035 * br;
    }
    var inn = this.still ? 1 : sm(0, 620, t - this.born - 150 - R * 0.95);        // the wall grows out from the words on arrival
    s *= 0.72 + 0.28 * inn;
    var want = this.dim && !q.hit ? 0.2 : 1; if (Math.abs(want - q.d) > 0.004) { q.d += (want - q.d) * 0.12; this.busyFade = true; } else q.d = want;
    q.x = x; q.y = y; q.s = s; q.r = r;
    var st = q.el.style; st.transform = 'translate3d(' + (x - cw / 2).toFixed(2) + 'px,' + (y - this.ch / 2).toFixed(2) + 'px,0) scale(' + s.toFixed(4) + ')';
    var op = ((this.narrow ? s : sm(0.36, 0.58, s)) * inn * q.d).toFixed(3), hid = s < (this.narrow ? 0.02 : 0.36) * (0.72 + 0.28 * inn) ? 'hidden' : 'visible';
    if (op !== q.op) { q.op = op; st.opacity = op; } if (hid !== q.hid) { q.hid = hid; st.visibility = hid; }
  };

  // ---------- the loop ----------
  W._tick = function (t) {
    var dt = Math.min(50, t - this.last) / 1000, self = this, moving = false; this.last = t; this.busyFade = false;
    if (this.drag == null) {
      this.sy += this.vy * dt; this.sx += this.vx * dt; var f = Math.exp(-dt * 3.2); this.vy *= f; this.vx *= f;
      if (hypot(this.vx, this.vy) < 3) this.vx = this.vy = 0; else { this.quiet = t; moving = true; }
      if (this.narrow && this.loose && !this.dim && hypot(this.vx, this.vy) < 70) {      // glide the last bit to a place with books all round
        this.loose = false; this.vx = this.vy = 0; var to = this._seat(this.sx, this.sy); this.rest0 = { x: this.sx, y: this.sy, dx: to[0] - this.sx, dy: to[1] - this.sy, t: t };
      }
      if (this.rest0) {
        var z = this.rest0, k = this.still ? 1 : Math.min(1, (t - z.t) / 620), e = 1 - Math.pow(1 - k, 3); this.sx = z.x + z.dx * e; this.sy = z.y + z.dy * e;
        if (k < 1) { this.quiet = t; moving = true; } else this.rest0 = null;
      }
    } else moving = true;
    var breathe = this.touched && !this.still ? 1 : 0; this.amp += (breathe - this.amp) * Math.min(1, dt * 1.5);
    if (t < (this.sizing || 0)) { this._measure(); moving = true; }
    if (Math.abs(this.RX - this.rx) + Math.abs(this.RY - this.ry) > 0.5) { this.rx += (this.RX - this.rx) * 0.14; this.ry += (this.RY - this.ry) * 0.14; moving = true; }
    for (var i = 0; i < this.cells.length; i++) this._place(this.cells[i], t);
    this._drift();
    if (this.flight) this._step(t);
    else if (t > this.next && !this.busy && t - this.quiet > 1500 && this.drag == null && !this.pt && !this.dim && !document.hidden) this._go(t);
    // a trail lasts only as long as both of its books are lit
    this.hops.slice().forEach(function (h) { if ((!self.flight || h !== self.flight.hop) && !(h.a.lit && h.b.lit)) self._fade(h, 600); });
    this._dots();
    if (moving || breathe || this.busyFade || this.flight || this.busy || t - this.born < 2200) this._wake();
    else { clearTimeout(this.nap); this.nap = setTimeout(function () { self.last = performance.now(); self._wake(); }, Math.max(60, Math.min(700, this.next - t))); }
  };
  W._drift = function () {
    var px = this.sx * 0.6, py = this.sy * 0.6, vw = this.vw, vh = this.vh, self = this;
    if (px === this.px0 && py === this.py0 && this.rx === this.rx0 && this.cy === this.cy0) return;
    this.px0 = px; this.py0 = py; this.rx0 = this.rx; this.cy0 = this.cy;
    this.pan.style.transform = 'translate3d(' + mod(px, TILE).toFixed(1) + 'px,' + mod(py, TILE).toFixed(1) + 'px,0)';
    this.dood.forEach(function (d) {      // doodles make way for the words too
      var x = mod(d.x + px + 70, vw + 140) - 70, y = mod(d.y + py + 50, vh + 100) - 50;
      var r = Math.pow(Math.pow(Math.abs((x - self.cx) / (self.pw / 2 + 34)), 4) + Math.pow(Math.abs((y - self.cy) / (self.ph / 2 + 30)), 4), 0.25), s = sm(0.97, 1.14, r);
      d.el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(' + s.toFixed(3) + ')'; d.el.style.opacity = Math.min(1, s * 1.6).toFixed(2);
    });
  };

  // ---------- jumps ----------
  W._path = function (u, a, b, l) { var dx = b.x - a.x, dy = b.y - a.y; return [a.x + dx * u, a.y + dy * u - (l == null ? 1 : l) * (this.ch * 0.32 + hypot(dx, dy) * 0.16) * 4 * u * (1 - u)]; };
  W._safe = function (q) {
    var w = this.cw / 2, h = this.ch / 2, n = this.narrow, m = n ? 0.7 : 1;      // phones have little room: a cover may hang off the edge a bit
    if (!((n ? q.v > 0.98 : q.r > 1.12 && q.s > 0.95) && q.x > w * (n ? 0.9 : 1) && q.x < this.vw - w * (n ? 0.9 : 1) && q.y > h * m && q.y < this.vh - h * m)) return false;
    return !this.corners.some(function (c) { return q.x + w > c.l - 6 && q.x - w < c.r + 6 && q.y + h > c.t - 6 && q.y - h < c.b + 14; });
  };
  // Where the next book lands. It should open up a new part of the wall: far from every lit book, in a new direction from the
  // trails already leaving this one, on another side of the words if it can — and its flight stays off lit covers and the words.
  W._pick = function (a, id) {
    var self = this, cw = this.cw, ch = this.ch, cx = this.cx, cy = this.cy, pw = this.pw / 2, ph = this.ph / 2, n = this.narrow, best = null;
    var lit = this.lit.filter(function (q) { return q !== a; }), far = function (p, q) { return hypot((p.x - q.x) / cw, (p.y - q.y) / ch); };
    var side = function (q) { return Math.atan2((q.y - cy) / self.vh, (q.x - cx) / self.vw); }, turn = function (m, k) { var d = Math.abs(m - k) % 6.2832; return Math.min(d, 6.2832 - d); };
    var live = this.hops.filter(function (h) { return !h.out; }), gone = live.filter(function (h) { return h.a === a || h.b === a; }).map(function (h) { var o = h.a === a ? h.b : h.a; return Math.atan2(o.y - a.y, o.x - a.x); });
    var NEAR = n ? 1.6 : 2.4, WANT = n ? 2.7 : 4.3, SPREAD = n ? 2 : 3.4, WORDS = n ? 9 : 4, CLEAR = 3;
    this.cells.forEach(function (b) {
      if (b === a || lit.indexOf(b) >= 0 || !self._safe(b)) return; var home = id && b.id === id;
      var d = far(b, a); if (d < (home ? NEAR * 0.75 : NEAR) || (n && (a.y - cy) * (b.y - cy) < 0)) return;       // phones: a jump never crosses the words
      var s = Math.random() * 0.8 - (home ? 7 : 0) + (Math.abs(b.x - cx) < pw + cw * 0.5 ? Math.max(0, ph + ch * 0.56 - Math.abs(b.y - cy)) * 0.12 : 0);
      lit.forEach(function (q) { s += Math.max(0, SPREAD - far(b, q)) * 3 + Math.max(0, 1.1 - turn(side(b), side(q))) * 1.2; });
      var g = Math.atan2(b.y - a.y, b.x - a.x); gone.forEach(function (o) { s += Math.max(0, 1 - turn(g, o)) * 3.5; });
      s += Math.abs(d - WANT) * 0.7 + (Math.abs(b.x - a.x) < cw * 1.05 ? 2.5 : 0) + Math.max(0, Math.abs(b.y - a.y) / (Math.abs(b.x - a.x) + 1) - 1.1) * 2.2;
      if (best && s > best[0]) return;
      var w = 99, lift = 1; [1, 0.6, 0.3, 0.08].forEach(function (l) {      // fly lower if that keeps it off the words
        var c = (1 - l) * 1.5; if (c >= w) return;
        for (var k = 1; k < 16; k++) {
          var p = self._path(k / 16, a, b, l), x = p[0], y = p[1];
          if (Math.abs(x - cx) < pw + 12 && Math.abs(y - cy) < ph + 10) c += WORDS * 1.5; else if (Math.abs(x - cx) < pw + cw * 0.46 && Math.abs(y - cy) < ph + ch * 0.47) c += CLEAR * 1.5;
          if (y < 14 || x < 10 || x > self.vw - 10) c += 0.7;
          if (lit.some(function (q) { return Math.abs(x - q.x) < cw / 2 + 10 && Math.abs(y - q.y) < ch / 2 + 10; })) c += 9;
        }
        if (c < w) { w = c; lift = l; }
      }); s += w;
      live.forEach(function (h) { for (var k = 1; k < 16; k++) { var p = self._path(k / 16, h.a, h.b, h.l); if (Math.abs(p[0] - b.x) < cw / 2 + 8 && Math.abs(p[1] - b.y) < ch / 2 + 8) { s += 6; break; } } });
      if (!best || s < best[0]) best = [s, b, lift];
    });
    this.cost = best ? best[0] + (id && best[1].id === id ? 7 : 0) : 99; if (best) best[1].lift = best[2]; return best && best[1];
  };
  // Which jump comes next: from the book that has just landed if it mentions another, else from one still lit, else a new start.
  W._edge = function (fresh0) {
    var self = this, left = this.jumps.filter(function (j, i) { j.i = i; return !self.done[i]; }), k;
    if (!left.length) { this.done = {}; left = this.jumps; }
    for (k = fresh0 ? -1 : this.lit.length - 1; k >= 0; k--) { var q = this.lit[k], from = left.filter(function (j) { return j[0] === q.id; }); if (from.length && this._safe(q)) return { j: from[0], a: q }; }
    var hub = {}; left.forEach(function (j) { hub[j[0]] = (hub[j[0]] || 0) + 1; });
    var fresh = left.filter(function (j) { return !self.lit.some(function (q) { return q.id === j[0] || q.id === j[1]; }); }); if (!fresh.length) fresh = left;
    fresh = shuffled(fresh).sort(function (x, y) { return Math.min(2, hub[y[0]]) - Math.min(2, hub[x[0]]); });       // prefer a book with a few jumps in it
    return { j: fresh[0], a: null };
  };
  // Gets a jump ready well before it happens, so the book it will land on is quietly in place.
  W._ready = function (fresh0) {
    if (performance.now() < (this.rest || 0) || !this.jumps.length) return false;
    var self = this, E = this._edge(fresh0), a = E.a, b, shown = [this.at[E.j[1]], a ? null : this.at[E.j[0]]].filter(function (q) { return q && q.lit; }); this.fresh = !a;
    if (shown.length) { shown.forEach(function (q) { self._drop(q); }); this.rest = performance.now() + 2300; return false; }      // it is still lit from an earlier jump
    if (!a) {      // a new start: from a book already on the wall that has somewhere to go
      var top = null, can = this.jumps.filter(function (j, i) { j.i = i; var q = self.at[j[0]], z = self.at[j[1]]; return !self.done[i] && q && !q.lit && !(z && z.lit) && self._safe(q); });
      shuffled(can).slice(0, 10).forEach(function (j) { var q = self.at[j[0]]; self._pick(q, j[1]); var c = self.cost + (self.src === q ? 4 : 0) - (can.filter(function (k) { return k[0] === j[0]; }).length > 1 ? 2 : 0); if (self.cost < 99 && (!top || c < top[0])) top = [c, q, j]; });
      if (top) { a = top[1]; E.j = top[2]; }
      else {
        shuffled(this.cells.filter(function (q) { return !q.lit && self._safe(q); })).slice(0, 9).forEach(function (q) { self._pick(q); var c = self.cost + (self.src === q ? 4 : 0); if (self.cost < 99 && (!top || c < top[0])) top = [c, q]; });
        if (!top) return false; a = top[1]; this._swap(a, E.j[0]);
      }
    }
    b = this._pick(a, E.j[1]);
    if (!this.fresh && (!b || this.cost > 16)) {      // boxed in: let the other lit books go and look again; failing that, start somewhere roomier
      this.lit.filter(function (q) { return q !== a; }).forEach(function (q) { self._drop(q); }); this.hops.slice().forEach(function (h) { self._fade(h, 900); });
      b = this._pick(a, E.j[1]); if (!b || this.cost > 16) return this._ready(true);      // this book stays lit until the new one lights up
    }
    if (!b) return false;
    this.src = a; this.plan = b; this.jump = E.j; return true;
  };
  W._go = function (t) {
    var J = this.jump, self = this;
    if (!this.plan || !this._safe(this.plan) || !this._safe(this.src) || this.src.id !== J[0] || (this.at[J[1]] && this.at[J[1]].lit)) { this.plan = null; this.next = t + (this._ready() ? 950 : 600); return; }
    var a = this.src, b = this.plan;
    if (this.fresh) { this.fresh = false; this.lit.slice().forEach(function (q) { self._drop(q); }); this._light(a, 1, this.still ? 0 : 1100); this.lit.push(a); this.next = t + 1500; return; }
    var old = this.lit.filter(function (q) { return q !== a; }); while (old.length > (this.narrow ? 0 : 2)) this._drop(old.shift());
    var N = Math.max(5, Math.round(hypot(b.x - a.x, b.y - a.y) * 1.25 / 13)), u = [], s = '', g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    for (var k = 1; k < N; k++) { u.push(k / N); s += '<circle r="3.3" opacity="0"/>'; } g.innerHTML = s; this.svg.appendChild(g);
    var hop = { a: a, b: b, g: g, u: u, at: 0, l: b.lift || 1 }; this.hops.push(hop);
    this.flyIn.innerHTML = this.o.html(J[1], this.cw >= 130); this.done[J.i] = 1; this.flight = { a: a, b: b, hop: hop, t0: t, j: J };
    // if that book is also somewhere else on the wall, another takes its seat there while everyone watches the jump
    var twin = this.at[J[1]]; if (twin && twin !== b && this.queue.length) this._swap(twin, this._spare());
  };
  W._step = function (t) {
    var f = this.flight, u = Math.min(1, this.still ? 1 : (t - f.t0) / HOP), g = ease(u), p = this._path(g, f.a, f.b, f.hop.l), hump = Math.sin(Math.PI * g), self = this;
    // it slides out from behind the book it leaves (.dw-fly lies under a lit cover), a touch smaller, so it never shows on top of it
    var z = (0.9 + 0.1 * g + 0.09 * hump) * (f.a.s + (f.b.s - f.a.s) * g); f.hop.at = g;
    if (!this.still) {
      this.fly.style.opacity = 1; this.flyShade.style.opacity = hump;
      this.fly.style.transform = 'translate3d(' + (p[0] - this.cw / 2).toFixed(2) + 'px,' + (p[1] - this.ch / 2).toFixed(2) + 'px,0) rotate(' + (-7 * hump * (1 - g)).toFixed(3) + 'deg) scale(' + z.toFixed(4) + ')';
    }
    if (!f.said && g > 0.55) { f.said = 1; this.now = f.j; this._say(); }
    if (u >= 1) {      // the wall's own copy lights up underneath first, then the flying one goes: no flicker
      if (!f.end) {
        f.end = 1;
        if (f.b.id !== f.j[1]) { var gone = f.b.id, o = this.at[f.j[1]]; this.queue = this.queue.filter(function (x) { return x !== f.j[1]; }); this._face(f.b, f.j[1]); if (!o) this.queue.push(gone); else if (o !== f.b) { o.id = null; this._face(o, gone); } }      // changed while covered
        this._light(f.b, 1); return;
      }
      if (f.end++ < 4) return;
      if (f.hop.moved) this._fade(f.hop, 500);      // the wall moved under it: it lands, and its trail goes
      this.fly.style.opacity = 0; this.lit.push(f.b); this.flight = this.plan = null; this.next = t + REST;
      this._later(function () { if (!self.busy && !self.flight && !self.plan && !self.dim) self._ready(); }, 1300);
    }
  };
  W._drop = function (q) { var self = this; this._light(q, 0, this.still ? 0 : 2200); this.lit = this.lit.filter(function (z) { return z !== q; }); this.hops.slice().forEach(function (h) { if (h.a === q || h.b === q) self._fade(h, 1600); }); };
  W._clear = function (ms) { var self = this; this.lit.slice().forEach(function (q) { self._drop(q); }); this.hops.slice().forEach(function (h) { self._fade(h, ms); }); };
  W._fade = function (h, ms) { var self = this; if (h.out) return; h.out = 1; h.g.style.transition = 'opacity ' + ms + 'ms ease-in-out'; h.g.style.opacity = 0; this._later(function () { h.g.remove(); self.hops = self.hops.filter(function (z) { return z !== h; }); }, ms + 60); };
  W._dots = function () {
    var self = this, w = this.cw / 2, d = this.ch / 2;
    this.hops.forEach(function (h) {
      var a = h.a, b = h.b, op = Math.max(0, Math.min(1, (Math.min(a.s, b.s) - 0.6) * 4)); h.g.setAttribute('opacity', op.toFixed(2)); if (!op) return;
      for (var k = 0, c = h.g.firstChild; c; k++, c = c.nextSibling) {
        var p = self._path(h.u[k], a, b, h.l), x = p[0], y = p[1];
        var under = (Math.abs(x - a.x) < w * a.s + 5 && Math.abs(y - a.y) < d * a.s + 5) || (Math.abs(x - b.x) < w * b.s + 5 && Math.abs(y - b.y) < d * b.s + 5);
        c.setAttribute('cx', x.toFixed(1)); c.setAttribute('cy', y.toFixed(1)); c.setAttribute('opacity', !under && h.u[k] <= h.at ? 1 : 0);
      }
    });
  };

  // ---------- the words ----------
  // The line in the middle: the latest jump's, or the book under the pointer.
  W._first = function () { var self = this; this.now = this.jumps.filter(function (j) { return self.jumps.filter(function (k) { return k[0] === j[0]; }).length > 1; })[0] || this.jumps[0]; this._words(); };
  W._words = function () {
    var o = this.o, box = this.line, id = this.pt || (this.now && this.now[1]), self = this; if (!id) return;
    var b = o.book(id), col = o.color(id), a = document.createElement('a'), q = el('dw-q', null, 'span'), f = el('dw-f', null, 'span');
    a.href = '/' + id; a.style.background = col; a.style.color = inkOn(col); a.addEventListener('click', function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return; e.preventDefault(); o.onOpen(id, self.at[id] && self.at[id].s > 0.9 ? self.at[id].el : null); });
    if (this.pt) { a.textContent = b.title; q.appendChild(a); f.textContent = [b.author || 'Author unknown', b.named ? 'mentioned in ' + b.named + (b.named === 1 ? ' book' : ' books') : 'not mentioned yet'].join(' · '); }
    else {
      var J = this.now, i = J[2].indexOf(J[3]), src = o.book(J[0]); a.textContent = J[3];
      q.appendChild(document.createTextNode('“' + J[2].slice(0, i))); q.appendChild(a); q.appendChild(document.createTextNode(J[2].slice(i + J[3].length) + '”'));
      f.textContent = src.title + (this.narrow || !src.author ? '' : ', ' + src.author);
    }
    box.textContent = ''; box.appendChild(q); box.appendChild(f);
  };
  W._say = function () {
    var self = this, box = this.line; if (this.still || !box.animate) { this._words(); return; }
    box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150 }).onfinish = function () { if (self.dead) return; self._words(); box.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' }); };
  };
  W._point = function (id) { if (this.pt === id) return; this.pt = id; this.quiet = performance.now(); this._say(); this._wake(); };
  // The empty search box suggests real books, typing one title after another.
  W._hint = function () {
    var self = this, box = this.input, L = TRY.filter(function (id) { return self.o.book(id); }), k = 0, n = 0, back = false; if (!box || !L.length) return;
    this.suggestion = L[0]; if (this.still) { box.placeholder = 'Try “' + this.o.book(L[0]).title + '”'; return; }
    var go = function () {
      if (self.dead) return; var id = L[k % L.length], T = self.o.book(id).title, wait = 62 + Math.random() * 50;
      if (box.value || document.hidden) wait = 700;
      else {
        if (!back) { if (++n > T.length) { back = true; n = T.length; wait = 2600; } } else { n--; wait = 24; if (n <= 0) { back = false; n = 0; k++; wait = 380; } }
        self.suggestion = id; box.placeholder = 'Try “' + T.slice(0, n) + (n === T.length ? '”' : '');
      }
      self.hintT = setTimeout(go, wait);
    }; go();
  };
  // Typing gathers the matching books on the wall and dims the rest. ids: the best matches, or none to clear.
  W.find = function (ids) {
    var self = this, on = !!ids; if (!on && !this.dim) return;
    this.found.forEach(function (q) { self._light(q, 0, 500); q.hit = 0; }); this.found = []; this.plan = null;
    if (this.flight) { this._light(this.flight.b, 0); this.flight = null; this.fly.style.opacity = 0; }
    this._clear(300); this.dim = on ? 1 : 0; this.quiet = performance.now(); this._wake(); if (!on) return;
    var ring = this.cells.filter(function (q) { return self._safe(q); }).sort(function (a, b) { return a.r - b.r; });
    ids.slice(0, 8).forEach(function (id) {
      var q = self.at[id]; if (!q || !self._safe(q) || q.r > 1.9) { q = ring.filter(function (z) { return !z.hit && ids.indexOf(z.id) < 0; })[0]; if (!q) return; self._swap(q, id); }
      self.found.push(q); q.hit = 1; self._light(q, 1, 450);
    });
  };
  // The dice: every book hops out of the wall and another hops in, in a ring from the words outward.
  W.shuffle = function () {
    if (this.busy) return; var self = this, H = this.ch; this.busy = 1; this.touched = 1; this.hops.slice().forEach(function (h) { self._fade(h, 300); });
    if (this.flight) { this.flight = null; this.fly.style.opacity = 0; } this.plan = null; this.lit.slice().forEach(function (q) { self._light(q, 0, 200); }); this.lit = [];
    if (this.die && this.die.animate && !this.still) this.die.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg) scale(1.15)', offset: 0.7 }, { transform: 'rotate(360deg)' }], { duration: 700, easing: 'cubic-bezier(.3,0,.2,1)' });
    var all = shuffled(this.cells.map(function (q) { return q.id; }).concat(this.queue)), n = this.cells.length; this.queue = all.slice(n);
    var next = all.slice(0, n), set = function (q, k) { q.id = null; self._face(q, next[k]); };
    if (this.still) { this.at = {}; this.cells.forEach(set); this.busy = 0; this.next = performance.now() + 900; this._wake(); return; }
    this.at = {}; next.forEach(function (id, k) { self.at[id] = self.cells[k]; });
    this.cells.forEach(function (q, k) {
      if (q.hid === 'hidden') { set(q, k); return; }
      var d = hypot(q.x - self.cx, q.y - self.cy) * 0.55, s = k % 2 ? 1 : -1;
      var out = q.inn.animate([{ transform: 'none', opacity: 1, easing: 'cubic-bezier(.3,0,.6,1)' }, { transform: 'translateY(' + -H * 0.16 + 'px) rotate(' + 5 * s + 'deg)', opacity: 1, offset: 0.5, easing: 'ease-in' }, { transform: 'translateY(' + H * 0.06 + 'px) rotate(' + 8 * s + 'deg) scale(.6)', opacity: 0 }], { duration: 380, delay: d, fill: 'forwards' });
      out.onfinish = function () {
        if (self.dead) return; set(q, k); out.cancel();
        q.inn.animate([{ transform: 'translateY(' + H * 0.06 + 'px) rotate(' + -7 * s + 'deg) scale(.6)', opacity: 0, easing: 'ease-out' }, { transform: 'translateY(' + -H * 0.12 + 'px) rotate(' + -2 * s + 'deg)', opacity: 1, offset: 0.55, easing: 'ease-in-out' }, { transform: 'none', opacity: 1 }], { duration: 480 });
      };
    });
    this._later(function () { self.busy = 0; self.next = performance.now() + 100; self._wake(); }, 1500); this._wake();
  };
  W.resetEngage = function () { this.vx = this.vy = 0; this._wake(); };
  // The panel is about to change size or place (the search was focused on a phone): follow it.
  W.settle = function () { this.sizing = performance.now() + 700; this._wake(); };

  // ---------- input ----------
  W._moved = function () {      // no jump until the wall has been still for a moment; the trails bow out
    var self = this; this.loose = true; this.rest0 = null; this.quiet = performance.now(); this.hops.slice().forEach(function (h) { if (self.flight && h === self.flight.hop) h.moved = 1; else self._fade(h, 500); }); if (this.pt) this._point(null); this._wake();
  };
  W._listen = function () {
    var self = this, R = this.root, S = this.stage, on = this.on = [], add = function (t, e, f, o) { t.addEventListener(e, f, o); on.push([t, e, f, o]); };
    var start = function () { if (!self.touched) { self.touched = 1; self._wake(); } };
    ['pointermove', 'pointerdown', 'wheel', 'keydown'].forEach(function (e) { add(window, e, start, { passive: true }); }); this._later(start, 12000);
    add(R, 'wheel', function (e) {
      if (e.target.closest && e.target.closest('.hx-sugg')) return; e.preventDefault(); if (e.ctrlKey) return;
      var u = e.deltaMode === 1 ? 26 : 1, flip = e.shiftKey && !e.deltaX; self.vx -= (flip ? e.deltaY : e.deltaX) * 1.6 * u; self.vy -= (flip ? 0 : e.deltaY) * 1.6 * u;
      var v = hypot(self.vx, self.vy); if (v > 5200) { self.vx *= 5200 / v; self.vy *= 5200 / v; } self._moved();
    }, { passive: false });
    add(S, 'pointerdown', function (e) { if (e.button > 0) return; self.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), id: e.pointerId, far: false }; self.vx = self.vy = 0; if (self.input && document.activeElement === self.input) self.input.blur(); });
    add(window, 'pointermove', function (e) {
      var d = self.drag; if (!d || e.pointerId !== d.id) return; if (!d.far && hypot(e.clientX - d.x0, e.clientY - d.y0) < 7) return;
      var now = performance.now(), n = Math.max(8, now - d.t), dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.far) { d.far = true; R.setAttribute('data-drag', ''); dx = dy = 0; }
      self.sx += dx; self.sy += dy; self.vx = self.vx * 0.5 + dx / n * 500; self.vy = self.vy * 0.5 + dy / n * 500; d.x = e.clientX; d.y = e.clientY; d.t = now; self._moved();
    });
    var up = function (e) { var d = self.drag; if (!d || (e.pointerId !== d.id)) return; if (performance.now() - d.t > 90) self.vx = self.vy = 0; self.dragged = d.far; self.drag = null; R.removeAttribute('data-drag'); setTimeout(function () { self.dragged = false; }, 0); self._wake(); };
    add(window, 'pointerup', up); add(window, 'pointercancel', up);
    add(S, 'dragstart', function (e) { e.preventDefault(); });
    add(S, 'click', function (e) {
      var a = e.target.closest('.dw-bk'); if (self.dragged) { e.preventDefault(); return; } if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
      e.preventDefault(); self.o.onOpen(a._q.id, a);
    });
    // Point at a book and the middle tells you about it; the jumps wait, but not for a pointer that has been left lying there.
    if (window.matchMedia && matchMedia('(hover: hover)').matches) add(S, 'pointermove', function (e) {
      if (e.pointerType === 'touch') return; var a = self.drag ? null : e.target.closest('.dw-bk'), id = a ? a._q.id : null; clearTimeout(self.idle); self.idle = setTimeout(function () { self._point(null); }, 6000);
      if (id === self.over) return; self.over = id; clearTimeout(self.ptT); self.ptT = setTimeout(function () { if (!self.dead && !self.dim) self._point(self.over); }, id ? 170 : 260);
    });
    add(R, 'pointerleave', function () { self.over = null; clearTimeout(self.ptT); self._point(null); });
    add(window, 'resize', function () { clearTimeout(self.rz); self.rz = setTimeout(function () {
      if (self.dead) return; var w = R.clientWidth, h = R.clientHeight; if (w === self.vw && Math.abs(h - self.vh) < 160) { self.vh = h; self.settle(); return; }     // a phone's address bar or keyboard: no rebuild
      self.dim = 0; self.busy = 0; self._build(); self.px0 = null; self.next = performance.now() + 1200; self._wake(); }, 160); });
    add(document, 'visibilitychange', function () { if (!document.hidden) { self.last = performance.now(); self.next = Math.max(self.next, self.last + 900); self._wake(); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!self.dead) self.settle(); });
  };
  W.destroy = function () {
    this.dead = true; cancelAnimationFrame(this.raf); clearTimeout(this.nap); clearTimeout(this.hintT); clearTimeout(this.idle); clearTimeout(this.ptT); clearTimeout(this.rz); this.timers.forEach(clearTimeout);
    this.on.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); }); this.stage.innerHTML = '';
  };

  Wall.JUMPS = JUMPS;
  window.BJDoorWall = Wall;
})();
