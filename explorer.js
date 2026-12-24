/*
 * BookJumpr — network Explorer (#/network with ?net=v2).
 *
 * A calmer alternative to the full constellation map, built from the book page's neighbourhood
 * fan: one book sits in the middle, the books that mention it fan in from the left (blue), the
 * books it mentions fan out to the right (rust), mutual mentions get a two-way ink edge. You
 * explore by jumping from fan to fan — the clicked pill glides into the centre (a same-document
 * View Transition) and the book you came from slides into place in the new fan.
 *
 * Loaded lazily by app.js; it extends the BookJumpr component prototype (window.__BJ.P) with
 * render helpers, so it shares the app's data, covers (coverHTML), fan layout (fanLayout),
 * mention notes (noteEl), search (matches) and routing (navigate).
 *
 * Explorer+ (?net=v4) is the same page with a few living layers on top: the fan's lines flow in
 * the mention's direction and the centre has a slow heartbeat; a spark runs along the edge you
 * just hopped; genre chips filter (and label) big fans; the panel opens with a mini star map of
 * the whole network (genre-coloured, your hops drawn across it) that expands to a full-screen
 * view. The star map is atlas.js with its Explorer+ options, over stars-data.js.
 */
(function () {
  'use strict';
  var BJ = window.__BJ;
  if (!BJ) return;
  var P = BJ.P, h = BJ.h;
  var SMALL = "10px 'IBM Plex Mono', monospace";

  // ---- jumping ---------------------------------------------------------------------------
  // Name the clicked element "bjx-c" and the current centre "bjx-p": after the route change the
  // new centre pill (class .bjx-center → bjx-c) morphs out of the clicked pill, and the book we
  // came from (now a neighbour in the new fan) receives "bjx-p", so it slides into its new spot.
  P.xJump = function (id, fromEl) {
    if (!id || !this.books[id]) return;
    if (this._netMode && this._netMode() === 'atlas') { this.mapFocus(id); return; }   // the Atlas moves its camera instead
    var self = this, next = this._vNext(), r = this.state.route;
    var prev = next ? (r.page === 'book' ? r.id : null) : r.page === 'network' ? r.focus : null;
    if (prev === id) return;
    if (next && prev && this._shHop(id, fromEl)) return;
    var cur = document.querySelector('.bjx-center');
    if (fromEl && fromEl.style) { fromEl.style.viewTransitionName = 'bjx-c'; fromEl.setAttribute('data-vtn', '1'); }
    if (cur && prev) { cur.style.viewTransitionName = 'bjx-p'; cur.setAttribute('data-vtn', '1'); }
    this.setState({ xHover: null, xPathOpen: false, xPathTo: null, xPathQ: '', xGenre: null });
    this.navigate(next ? { page: 'book', id: id } : { page: 'network', focus: id }, next ? '#/' + id : '#/network/' + id, null, function () {
      if (!prev) return;
      var el = document.querySelector('.bjx-pill[data-id="' + CSS.escape(prev) + '"]');
      if (el) { el.style.viewTransitionName = 'bjx-p'; el.setAttribute('data-vtn', '1'); }
    });
    if (prev && this._xLive()) setTimeout(function () { self.xSpark(prev); }, 480);
  };

  // Explorer+: a spark runs along the edge between the book you came from and the new centre.
  P.xSpark = function (from) {
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var fan = document.querySelector('.bjx-fan'), q = CSS.escape(from);
    var g = fan && fan.querySelector('.bjx-eg[data-id="' + q + '"] .ng-e');
    if (!g || !g.animate) return;
    // Edges are drawn in the mention's direction; the spark always travels from the old book inward.
    var inward = g.classList.contains('in'), sp = document.createElement('i');
    sp.className = 'bjx-spark ' + (inward ? 'in' : g.classList.contains('out') ? 'out' : 'both');
    sp.style.offsetPath = 'path("' + g.getAttribute('d') + '")';
    fan.appendChild(sp);
    var a = sp.animate([{ offsetDistance: inward ? '0%' : '100%', opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { offsetDistance: inward ? '100%' : '0%', opacity: 0 }],
      { duration: 760, easing: 'cubic-bezier(.45,0,.25,1)' });
    a.onfinish = a.oncancel = function () { sp.remove(); };
  };

  // ---- genre (Explorer+) -----------------------------------------------------------------
  var GENRE_LABEL = { 'FICTION': 'Fiction', 'POETRY & EPICS': 'Poetry & epics', 'DRAMA & PLAYS': 'Drama', 'CRIME & MYSTERY': 'Crime & mystery',
    'SCI-FI': 'Sci-fi', 'FANTASY': 'Fantasy', 'HORROR': 'Horror', 'ADVENTURE & TRAVEL': 'Adventure & travel', 'HISTORY': 'History',
    'BIOGRAPHY & MEMOIR': 'Lives & memoirs', 'PHILOSOPHY': 'Philosophy', 'PSYCHOLOGY': 'Psychology', 'POLITICS & WORLD': 'Politics',
    'BUSINESS & ECONOMICS': 'Business', 'ESSAYS & JOURNALISM': 'Essays', 'HUMOR & COMEDY': 'Humour', 'FOOD & COOKING': 'Food', 'MISC': 'Other' };
  var MISC_DOT = '#b3ad9f';
  P.xGenreKey = function (id) { return this.genreOf(this.books[id]).name; };
  P.xGenreLabel = function (name) { return GENRE_LABEL[name] || name; };
  P.xGenreColor = function (name) { return name === 'MISC' ? MISC_DOT : (this.genreByName(name) || this.GEN3[17]).color; };
  // Genres among a book's neighbours, biggest first (Other last).
  P.xGenres = function (b) {
    var self = this, cnt = {}, seen = {};
    b.out.concat(b.in).forEach(function (id) { if (seen[id] || !self.books[id]) return; seen[id] = 1; var g = self.xGenreKey(id); cnt[g] = (cnt[g] || 0) + 1; });
    return Object.keys(cnt).map(function (g) { return { g: g, n: cnt[g] }; })
      .sort(function (x, y) { return (x.g === 'MISC') - (y.g === 'MISC') || y.n - x.n; });
  };

  // Shortest undirected chain of mentions between two books (BFS).
  P.xPath = function (a, b) {
    if (a === b) return [a];
    var books = this.books, prev = {}, q = [a], seen = {};
    seen[a] = 1;
    while (q.length) {
      var x = q.shift(), bx = books[x], nb = bx.out.concat(bx.in);
      for (var i = 0; i < nb.length; i++) {
        var y = nb[i];
        if (seen[y]) continue;
        seen[y] = 1; prev[y] = x;
        if (y === b) { var path = [b]; while (path[0] !== a) path.unshift(prev[path[0]]); return path; }
        q.push(y);
      }
    }
    return null;
  };

  P.xCountTxt = function (id) {
    var x = this.books[id], n = x.in.length + x.out.length - 1;
    return n > 0 ? '+' + n : '';
  };

  // ---- the fan ---------------------------------------------------------------------------
  P.explorerFan = function (b, W, availH) {
    var self = this, books = this.books, st = this.state, plus = this._xLive();
    if (plus && st.xGenre) {   // genre chip: both sides narrowed before layout (mutual pairs stay mutual)
      var keep = function (id) { return self.xGenreKey(id) === st.xGenre; };
      b = { id: b.id, title: b.title, out: b.out.filter(keep), in: b.in.filter(keep) };
    }
    var FONT = "12px 'IBM Plex Mono', monospace";
    var narrow = W < 560;
    var extra = function (it) {
      if (it.more) return 0;
      var c = self.xCountTxt(it.id);
      return 24 + (c ? self._measure(c, SMALL) + 8 : 0);
    };
    var cap = st.xAll === b.id ? 80 : Math.max(5, Math.min(16, Math.floor((availH - 90) / 38)));
    var lay = this.fanLayout(b, W, {
      cap: cap, font: FONT, cfont: "italic 22px 'Instrument Serif', serif", ph: 30, row: 38, ch: 42, extra: extra, touch: self._vNext(),
      gap: function (w) { return Math.max(120, Math.min(w * 0.17, 240)); }
    });
    if (lay.empty) return h('div', { className: 'bjx-empty' }, 'No connections logged for ' + b.title + '.');
    var PH = lay.PH, hot = st.xHover;
    var arrow = function (id, col) {
      return h('marker', { key: id, id: id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6.5, markerHeight: 6.5, orient: 'auto-start-reverse' },
        h('path', { d: 'M0 1 L9 5 L0 9 z', fill: col }));
    };
    // the new site keeps the lines plain: colour says in / out, no arrowheads
    var heads = !self._vNext();
    var svgKids = heads ? [h('defs', { key: 'd' }, arrow('bjxA-out', '#9c3d22'), arrow('bjxA-in', '#2f5590'), arrow('bjxA-both', '#141414'))] : [];
    var pills = [];
    lay.items.forEach(function (n) {
      var it = n.it, k = it.k || 'more', id = it.id, isHot = id && id === hot;
      // each edge sits in its own group so hover-dimming (group opacity) composes with the draw-in fade
      // Explorer+: a second dashed path streams along the line in the mention's direction (mutual stays still)
      if (n.d) svgKids.push(h('g', { key: 'e' + n.i, 'data-id': id, className: 'bjx-eg' + (isHot ? ' is-hot' : '') },
        h('path', { className: 'ng-e ' + k + (isHot ? ' is-hot' : ''), d: n.d, pathLength: 1, style: { '--i': n.i },
          markerEnd: heads ? 'url(#bjxA-' + k + ')' : null, markerStart: heads && k === 'both' ? 'url(#bjxA-both)' : null }),
        plus && k !== 'both' ? h('path', { className: 'ng-flow ' + k, d: n.d, style: { '--i': n.i } }) : null));
      // the line's colour already says in / out; on the new site the pill's genre dot is the only dot
      if (!it.more && !self._vNext()) svgKids.push(h('circle', { key: 'c' + n.i, className: 'bjx-dot ' + k, cx: n.x, cy: n.y, r: 4.6, style: { '--i': n.i } }));
      // Hovered neighbour: faint stubs hint at where it leads next.
      if (isHot) {
        var onward = Math.min(8, books[id].in.length + books[id].out.length - 1), side = n.anchor === 'start' ? 1 : -1;
        var ox = side > 0 ? n.px + n.tw + 6 : n.px - 6;
        for (var s = 0; s < onward; s++) {
          var a = (s - (onward - 1) / 2) * 0.32;
          svgKids.push(h('line', { key: 'g' + s, className: 'bjx-ghost', x1: ox, y1: n.y, x2: ox + side * 34 * Math.cos(a), y2: n.y + 34 * Math.sin(a) }));
        }
      }
      var go = it.more ? function () { self.setState({ xAll: b.id }); } : function (e) { self.xJump(id, e.currentTarget); };
      var kids = it.more ? [h('span', { key: 't', className: 't' }, n.txt)] : [
        self._vNext() ? h('i', { key: 'cv', className: 'gdot', style: { background: self.xGenreColor(self.xGenreKey(id)) } })
          : h('span', { key: 'cv', className: 'mcv' }, self.cover(books[id])),
        h('span', { key: 't', className: 't' }, n.txt),
        self.xCountTxt(id) ? h('span', { key: 'n', className: 'n', title: 'one jump further: ' + self.xCountTxt(id).slice(1) + ' more books' }, self.xCountTxt(id)) : null
      ];
      pills.push(h('button', {
        key: (id || 'more') + ':' + n.i, 'data-id': id || '', className: 'bjx-pill k-' + k + (n.anchor === 'end' ? ' left' : '') + (isHot ? ' is-hot' : ''),
        style: { left: n.px, top: n.y - PH / 2, width: n.tw, height: PH, '--i': n.i },
        onClick: go, onMouseEnter: it.more ? null : function () { if (self.state.xHover !== id) self.setState({ xHover: id }); },
        onFocus: it.more ? null : function () { self.setState({ xHover: id }); },
        title: it.more ? 'Show all' : books[id].title + (books[id].author ? ' — ' + books[id].author : '')
      }, kids));
    });
    var c = lay.center;
    pills.push(h('div', { key: 'center', className: 'bjx-center', style: { left: c.x, top: c.y, width: c.w, height: c.h, justifyContent: c.anchor === 'middle' ? 'center' : 'flex-start' } }, c.t));
    if (!narrow) {
      var hy = Math.max(10, lay.cy - (Math.max(lay.L.length, lay.Rt.length) - 1) / 2 * lay.ROW - 30);
      if (lay.L.length) svgKids.push(h('text', { key: 'hl', className: 'ng-head', x: lay.cx - lay.G - 34, y: hy, textAnchor: 'end' }, '← mentioned by ' + b.in.filter(function (x) { return b.out.indexOf(x) === -1; }).length));
      if (lay.Rt.length) svgKids.push(h('text', { key: 'hr', className: 'ng-head', x: lay.cx + lay.G + 34, y: hy }, 'mentions ' + b.out.length + ' →'));
    }
    return h('div', { key: 'fan:' + b.id, className: 'bjx-fan' + (hot ? ' has-hot' : ''), style: { width: W, height: lay.H },
      onMouseLeave: function () { if (self.state.xHover) self.setState({ xHover: null }); } },
      h('svg', { width: W, height: lay.H, viewBox: '0 0 ' + W + ' ' + lay.H }, svgKids), pills);
  };

  // ---- side panel ------------------------------------------------------------------------
  P.explorerPanel = function (b) {
    var self = this, books = this.books, st = this.state, hot = st.xHover && books[st.xHover] ? books[st.xHover] : null;
    var kids = [];
    var yl = this.yearLabel(b.year);
    var next = this._vNext(), openMap = next ? function () { self.xZoomOut(b.id); } : function () { self.xOpenFull(); };
    if (this._xLive()) {
      kids.push(h('div', { key: 'mini', className: 'bjx-mini' },
        h('div', { className: 'bjx-mini-h' }, h('span', { className: 'eyebrow' }, 'Where you are'),
          h('button', { className: 'bjx-mini-open', onClick: openMap }, next ? 'Zoom out ⤢' : 'Full map ↗')),
        h('div', { key: this._xMapReady() ? 'm1' : 'm0', className: 'bjx-mini-map', ref: this._xMiniRef(), role: 'button', tabIndex: 0, 'aria-label': next ? 'Zoom out to the star map' : 'Open the full star map',
          onKeyDown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMap(); } } })));
    }
    kids.push(this.bookHead(b, {
      eyebrow: next ? null : this._netMode && this._netMode() === 'atlas' ? 'Selected book' : 'In the middle',
      tag: next ? 'h1' : 'h2', coverCls: next ? 'vt-hero' : null }));
    if (b.synopsis) kids.push(h('p', { key: 'syn', className: 'bjx-syn' }, b.synopsis));
    kids.push(h('div', { key: 'act', className: 'bjx-act' },
      next ? h('button', { className: 'pill solid', onClick: function () { self.xZoomOut(b.id); } }, 'Zoom out to the map ⤢')
        : h('button', { className: 'pill solid', onClick: function (e) { self.goBook(b.id); } }, 'Open book page'),
      next ? null : h('button', { className: 'pill', onClick: function () { self.setState({ xPathOpen: !st.xPathOpen, xPathTo: null, xPathQ: '' }); } }, st.xPathOpen ? 'Close path finder' : 'Find a path to…')));

    if (st.xPathOpen && !next) {
      var pk = [];
      pk.push(h('input', { key: 'in', className: 'bjx-input', placeholder: 'Another book…', value: st.xPathQ || '', autoFocus: true,
        onChange: function (e) { self.setState({ xPathQ: e.target.value, xPathTo: null }); } }));
      if (st.xPathQ && !st.xPathTo) {
        pk.push(h('div', { key: 'sg', className: 'sg-pop bjx-sg' }, this.matches(st.xPathQ).filter(function (m) { return m.id !== b.id; }).slice(0, 6).map(function (m) {
          return h('button', { key: m.id, onMouseDown: function (e) { e.preventDefault(); self.setState({ xPathTo: m.id, xPathQ: m.title }); } },
            h('span', { className: 'sg-cv' }, self.cover(m)), h('span', { className: 'sg-t' }, h('span', { className: 't' }, m.title), h('span', { className: 'a' }, m.author || '')));
        })));
      }
      if (st.xPathTo) {
        var path = this.xPath(b.id, st.xPathTo);
        if (!path) pk.push(h('p', { key: 'np', className: 'bjx-note' }, 'No chain of mentions connects these two.'));
        else {
          var chain = [];
          path.forEach(function (id, i) {
            if (i) {
              var u = path[i - 1], fwd = books[u].out.indexOf(id) !== -1, back = books[id].out.indexOf(u) !== -1;
              chain.push(h('span', { key: 'a' + i, className: 'bjx-arr ' + (fwd && back ? 'both' : fwd ? 'out' : 'in'), title: fwd && back ? 'mention each other' : fwd ? books[u].title + ' mentions ' + books[id].title : books[id].title + ' mentions ' + books[u].title }, fwd && back ? '⇄' : fwd ? '→' : '←'));
            }
            chain.push(h('button', { key: id, className: 'bjx-chip' + (i === 0 ? ' here' : ''), onClick: function (e) { if (i) self.xJump(id, e.currentTarget); } },
              h('span', { className: 'mcv' }, self.cover(books[id])), books[id].title));
          });
          pk.push(h('div', { key: 'pl', className: 'bjx-path' }, h('div', { className: 'eyebrow' }, (path.length - 1) + (path.length === 2 ? ' jump' : ' jumps')), chain));
        }
      }
      kids.push(h('div', { key: 'pf', className: 'bjx-pf' }, pk));
    }

    // How the hovered neighbour connects (with the mention's own words when we have them).
    if (hot) {
      var out = b.out.indexOf(hot.id) !== -1, inn = b.in.indexOf(hot.id) !== -1;
      var lines = [];
      if (out) lines.push(h('div', { key: 'o', className: 'bjx-rel out' }, h('b', null, b.title), ' mentions ', h('b', null, hot.title)), this.noteEl(b.id, hot.id) ? h('div', { key: 'on' }, this.noteEl(b.id, hot.id)) : null);
      if (inn) lines.push(h('div', { key: 'i', className: 'bjx-rel in' }, h('b', null, hot.title), ' mentions ', h('b', null, b.title)), this.noteEl(hot.id, b.id) ? h('div', { key: 'inn' }, this.noteEl(hot.id, b.id)) : null);
      kids.push(h('div', { key: 'hot', className: 'bjx-hot' }, h('div', { className: 'eyebrow' }, 'How they connect'), lines,
        h('div', { className: 'bjx-note' }, 'Click it to jump · ' + (hot.in.length + hot.out.length) + ' connections of its own')));
    } else {
      kids.push(h('p', { key: 'tip', className: 'bjx-note tip' }, 'Hover a book to see how it connects. Click to jump to it.'));
    }
    return h('aside', { className: 'bjx-side' }, kids);
  };

  // Cover, eyebrow, title, author link and counts: the top of the book page's sidebar and the network map's.
  // o: { eyebrow (default "Book · genre"), tag ('h2'), coverCls, href (title and cover link to the book) }
  P.bookHead = function (b, o) {
    o = o || {};
    var self = this, yl = this.yearLabel(b.year), gl = this.genreOf(b).name;
    var eyebrow = o.eyebrow || 'Book' + (gl === 'MISC' ? '' : ' · ' + this.xGenreLabel(gl).toLowerCase());
    var go = this._linkGo(function () { self.xOpenBook(b.id); });
    return h('div', { key: 'head', className: 'bjx-head' },
      h('div', { className: 'bjx-hcv' }, o.href ? h('a', { href: '/' + b.id, onClick: go, 'aria-label': b.title }, this.cover(b, o.coverCls)) : this.cover(b, o.coverCls)),
      h('div', { className: 'bjx-hmeta' },
        h('div', { className: 'eyebrow' }, eyebrow),
        h(o.tag || 'h2', null, o.href ? h('a', { className: 'bjx-tlink', href: '/' + b.id, onClick: go }, b.title) : b.title),
        h('div', { className: 'by' }, this.authorEl(b.author), b.author && yl ? '  ·  ' : '', yl || ''),
        h('div', { className: 'cnt' }, h('i', { className: 'dot out' }), 'mentions ' + b.out.length, h('i', { className: 'dot in' }), 'mentioned by ' + b.in.length)));
  };
  // The network map's sidebar (wide screens): the selected book with a big Open button and a peek at its
  // links, or, with nothing selected, how to start and a few famous books to start from.
  P.mapSide = function (sel) {
    var self = this, books = this.books, kids = [];
    var focus = function (id) { self.mapFocus(id); };
    var row = function (id) {
      var bk = books[id];
      return h('button', { key: id, className: 'bjx-srow', onClick: function () { focus(id); } },
        h('span', { className: 'cv' }, self.cover(bk)),
        h('span', { className: 'tx' }, h('span', { className: 't' }, bk.title), h('span', { className: 'a' }, bk.author || '')));
    };
    if (!sel) {
      kids.push(h('div', { key: 'intro', className: 'bjx-sintro' },
        h('div', { className: 'eyebrow' }, 'The network'),
        h('h2', null, 'Pick a star to see the book'),
        h('p', null, 'Every dot is a book; every line is one book mentioning another. Click a dot to see its links, then open its page.')));
      var top = (this.statsData ? this.statsData().books : []).slice(0, 5).map(function (r) { return r.cv; });
      if (top.length) kids.push(h('div', { key: 'start', className: 'bjx-slist' },
        h('div', { className: 'eyebrow' }, 'Start with'), top.map(function (b) { return row(b.id); })));
      return h('aside', { className: 'bjx-side bjx-mapside' }, kids);
    }
    kids.push(h('button', { key: 'x', className: 'bjx-sx', 'aria-label': 'Close', title: 'Close (Esc)', onClick: function () { self.mapFocus(null); } }, '×'));
    kids.push(this.bookHead(sel, { href: true }));
    if (sel.synopsis) kids.push(h('p', { key: 'syn', className: 'bjx-syn' }, sel.synopsis));
    var open = this._linkGo(function () { self.xOpenBook(sel.id); });
    kids.push(h('div', { key: 'act', className: 'bjx-act bjx-sact' },
      h('a', { className: 'pill solid bjx-open', href: '/' + sel.id, onClick: open }, 'Open book page →')));
    var rank = function (x, y) { return (books[y].in.length + books[y].out.length) - (books[x].in.length + books[x].out.length); };
    [['out', 'Mentions'], ['in', 'Mentioned by']].forEach(function (d) {
      var ids = sel[d[0]].filter(function (id) { return books[id]; }).sort(rank);
      if (!ids.length) return;
      kids.push(h('div', { key: d[0], className: 'bjx-slist' },
        h('div', { className: 'eyebrow' }, h('i', { className: 'dot ' + d[0] }), d[1] + ' · ' + ids.length),
        ids.slice(0, 3).map(row),
        ids.length > 3 ? h('a', { className: 'bjx-smore', href: '/' + sel.id, onClick: open }, '+ ' + (ids.length - 3) + ' more on the book page') : null));
    });
    kids.push(h('p', { key: 'tip', className: 'bjx-note tip' }, 'Tip: double-click a star to open its page.'));
    return h('aside', { className: 'bjx-side bjx-mapside' }, kids);
  };

  // ---- trail -----------------------------------------------------------------------------
  P.explorerTrail = function (curId) {
    var self = this, next = this._vNext(), t = ((next ? this._trail : this._xTrail) || []).filter(function (id) { return self.books[id]; });
    if (t.length < 2) return null;
    var kids = [h('svg', { key: 'i', className: 'ic', 'aria-hidden': true }, h('use', { href: '#i-trail' })), h('span', { key: 'l', className: 'lbl' }, 'Your jumps')];
    t.forEach(function (id, i) {
      if (i) kids.push(h('svg', { key: 'h' + i, className: 'hop', viewBox: '0 0 26 14' }, h('path', { d: 'M2 12 Q13 -2 24 12' })));
      kids.push(h('button', { key: id, className: id === curId ? 'cur' : '', title: self.books[id].title, 'aria-label': self.books[id].title,
        onClick: function (e) { if (id !== curId) self.xJump(id, e.currentTarget); } }, self.cover(self.books[id])));
    });
    kids.push(h('button', { key: 'clr', className: 'clr', onClick: function () {
      var keep = curId ? [curId] : [];
      if (next) { self._trail = keep; try { sessionStorage.setItem('bj-trail', JSON.stringify(keep)); } catch (e) {} } else self._xTrail = keep;
      self.forceUpdate();
    } }, 'clear'));
    return h('nav', { className: 'trail bjx-trail', 'aria-label': 'Books you jumped through' }, kids);
  };

  // ---- entry -----------------------------------------------------------------------------
  P.explorerEntry = function () {
    var self = this, books = this.books, st = this.state, q = st.xQ || '';
    var sugg = q.trim() ? this.matches(q).slice(0, 7) : [];
    var pick = function (id, el) { self.setState({ xQ: '' }); self.xJump(id, el); };
    var pp = (this._popPool || []).slice(0, 8);
    var regions = (window.BookJumprRegions && window.BookJumprRegions.regions) || [];
    var pool = this._ensureWallPool(), plus = this._xLive();
    return h('div', { className: 'bjx-entry' },
      h('div', { className: 'eyebrow' }, plus ? 'Network · Explorer+' : 'Network · Explorer'),
      h('h1', null, 'Start from a book, then follow the mentions.'),
      h('p', { className: 'lede' }, (this.state.vw || 1024) < 560
        ? 'Each book opens its neighbourhood: the books that mention it above, the books it mentions below. Tap any of them to jump.'
        : 'Each book opens its neighbourhood: the books it mentions on the right, the books that mention it on the left. Click any of them to jump.'),
      h('div', { className: 'bjx-q' },
        h('input', { className: 'bjx-input big', placeholder: 'Search a book…', value: q, 'aria-label': 'Search a book',
          onChange: function (e) { self.setState({ xQ: e.target.value }); },
          onKeyDown: function (e) { if (e.key === 'Enter' && sugg[0]) pick(sugg[0].id, e.currentTarget); } }),
        sugg.length ? h('div', { className: 'sg-pop bjx-sg' }, sugg.map(function (m) {
          return h('button', { key: m.id, onMouseDown: function (e) { e.preventDefault(); pick(m.id, e.currentTarget); } },
            h('span', { className: 'sg-cv' }, self.cover(m)), h('span', { className: 'sg-t' }, h('span', { className: 't' }, m.title), h('span', { className: 'a' }, m.author || '')),
            h('span', { className: 's' }, self.subFor(m)));
        })) : null),
      h('div', { className: 'bjx-chips' },
        pp.map(function (b) { return h('button', { key: b.id, onClick: function (e) { pick(b.id, e.currentTarget); } }, b.title); }),
        h('button', { key: 'rnd', className: 'rnd', onClick: function (e) { var c = pool[Math.floor(Math.random() * Math.min(300, pool.length))]; if (c) pick(c.id, e.currentTarget); } }, '↯ Surprise me'),
        plus ? h('button', { key: 'stars', className: 'stars', onClick: function () { self.xOpenFull(); } }, '✦ See every book as a star') : null),
      plus ? this.explorerStarts() : regions.length ? h('section', { className: 'bjx-regions' },
        h('div', { className: 'sec-h' }, h('h2', null, 'Reading neighbourhoods'), h('span', { className: 'cap' }, 'clusters of books that keep mentioning each other')),
        h('div', { className: 'bjx-rgrid' }, regions.map(function (r, i) {
          var hubs = r.hubKeys.filter(function (k) { return books[k] && self._homeOk(k); });
          if (!hubs.length) return null;
          return h('button', { key: i, className: 'bjx-region', onClick: function (e) { pick(hubs[0], e.currentTarget); } },
            h('div', { className: 'covers' }, hubs.slice(0, 5).map(function (k) { return h('span', { key: k }, self.cover(books[k])); })),
            h('div', { className: 'nm' }, r.name),
            h('div', { className: 'au' }, r.authors.join(' · ')),
            h('div', { className: 'sz' }, r.size + ' books'));
        }))) : null);
  };

  // Explorer+ entry: places to start — the same shelves the themed home wall uses (most
  // name-dropped, great name-droppers, found inside…, genre shelves), each opening on its top book.
  P.explorerStarts = function () {
    var self = this, books = this.books, rows = this._hxRows(0);
    return h('section', { className: 'bjx-regions bjx-starts' },
      h('div', { className: 'sec-h' }, h('h2', null, 'Places to start'), h('span', { className: 'cap' }, 'pick a shelf — you start at its most connected book')),
      h('div', { className: 'bjx-rgrid' }, rows.map(function (r, i) {
        var ids = r.ids.filter(function (k) { return books[k]; });
        if (!ids.length) return null;
        var top = books[ids[0]];
        var g = r.label.indexOf('Found inside') === 0 || r.label.indexOf('Most') === 0 || r.label.indexOf('The great') === 0 ? null : self.genreOf(books[ids[0]]).name;
        return h('button', { key: i, className: 'bjx-region', onClick: function (e) { self.setState({ xQ: '' }); self.xJump(top.id, e.currentTarget); } },
          h('div', { className: 'covers' }, ids.slice(0, 5).map(function (k) { return h('span', { key: k }, self.cover(books[k])); })),
          h('div', { className: 'nm' }, g ? h('i', { className: 'sw', style: { background: self.xGenreColor(g) } }) : null, r.label),
          h('div', { className: 'au' }, 'starts at ' + top.title),
          h('div', { className: 'sz' }, ids.length + (ids.length === 48 ? '+' : '') + ' books'));
      })));
  };

  // ---- star map (Explorer+): mini-map in the panel, full-screen view ------------------------
  P._xStarOpts = function (extra) {
    var self = this, o = {
      data: window.BookJumprStars, regions: false, flow: true, twinkle: true,
      colorOf: function (k) { var g = self.books[k] ? self.xGenreKey(k) : 'MISC'; return g === 'MISC' ? 'rgba(179,173,159,0.6)' : self.xGenreColor(g); },
      title: function (k) { var b = self.books[k]; return b ? b.title : ''; },
      neighbors: function (k) { var b = self.books[k]; return b ? { out: b.out, in: b.in } : { out: [], in: [] }; }
    };
    for (var k in extra) o[k] = extra[k];
    return o;
  };
  P._xMiniRef = function () {
    var self = this;
    return this._xMiniFn || (this._xMiniFn = function (el) {
      if (self._xMini) { self._xMini.destroy(); self._xMini = null; }
      if (!el || !window.BJAtlas || !window.BookJumprStars) return;
      var wd = self._vLab() && window.BookJumprLayouts ? self._layoutData('wrap') : null, tor = wd && wd.guides && wd.guides.torus;
      self._xMini = new window.BJAtlas(self._xStarOpts({ root: el, mini: true, data: wd || window.BookJumprStars, wrapX: tor ? tor.P : 0, wrapY: tor ? tor.PY : 0,
        onClick: function () { if (self._vNext()) self.xZoomOut(); else self.xOpenFull(); } }));
      var f = self._xCur();
      if (f) self._xMini.setFocus(f, false);
    });
  };
  P.xOpenFull = function () {
    var f = this.state.route.page === 'network' ? this.state.route.focus : null;
    this.setState({ xFull: true, xSel: f || null, xFq: '' });
  };
  P.xCloseFull = function () { this.setState({ xFull: false, xSel: null, xFq: '' }); };
  P.xHopFromFull = function (id) {
    this.setState({ xFull: false, xSel: null, xFq: '' });
    if (id && id !== this.state.route.focus) this.xJump(id, null);
  };
  P._xFullRef = function () {
    var self = this;
    return this._xFullFn || (this._xFullFn = function (el) {
      if (self._xFullMap) { self._xFullMap.destroy(); self._xFullMap = null; window.__xfull = null; }
      if (self._xFullKey) { window.removeEventListener('keydown', self._xFullKey); self._xFullKey = null; }
      if (!el || !window.BJAtlas || !window.BookJumprStars) return;
      var m = self._xFullMap = window.__xfull = new window.BJAtlas(self._xStarOpts({
        root: el,
        onFocus: function (k) { self.setState({ xSel: k }); m.setFocus(k); },
        bottomInset: function () { var c = window.innerWidth < 760 && document.querySelector('.bjx-fcard'); return c ? c.getBoundingClientRect().height + 16 : 0; }
      }));
      el.addEventListener('dblclick', function (e) {
        var r = el.getBoundingClientRect(), i = m.pick(e.clientX - r.left, e.clientY - r.top, 6);
        if (i >= 0) self.xHopFromFull(m.keys[i]);
      });
      self._xFullKey = function (e) {
        if (e.key !== 'Escape') return;
        if (e.target && e.target.tagName === 'INPUT' && self.state.xFq) self.setState({ xFq: '' });
        else self.xCloseFull();
      };
      window.addEventListener('keydown', self._xFullKey);
      var f = self.state.xSel;
      if (f) m.setFocus(f, false);
    });
  };
  // The book in the middle: the book page's book (?v=next) or the network route's focus.
  P._xCur = function () {
    var r = this.state.route;
    return this._vNext() ? (r.page === 'book' ? r.id : r.page === 'network' ? r.focus || null : null) : r.page === 'network' ? r.focus || null : null;
  };
  // Keep the star maps in step with the route / selection (called from componentDidUpdate).
  P._xStarSync = function () {
    var r = this.state.route;
    if (this.state.xFull && r.page !== 'network') this.setState({ xFull: false, xSel: null });
    // a new book (from anywhere: home, search, back button) starts unfiltered
    var bk = r.page === 'book' ? r.id : null;
    if (bk !== this._xLastBook) { this._xLastBook = bk; if (this.state.xGenre || this.state.xHover || this.state.shPick || this.state.shSide) this.setState({ xGenre: null, xHover: null, shPick: null, shSide: null, shSort: null }); }
    var f = this._xCur(), mi = this._xMini;
    if (mi) { var cur = mi.focus >= 0 ? mi.keys[mi.focus] : null; if (cur !== f) mi.setFocus(f); }
    var sm = this._stars;
    if (sm && r.page === 'network' && !this._xMorphing) { var sc = sm.focus >= 0 ? sm.keys[sm.focus] : null, want = r.focus || null; if (sm.setShape) sm.setShape(this._grShape(), this._grRoot()); if (sc !== want) sm.setFocus(want); }
  };
  P.explorerFull = function () {
    var self = this, st = this.state, books = this.books, sel = st.xSel && books[st.xSel] ? books[st.xSel] : null;
    var q = st.xFq || '', sugg = q.trim() ? this.matches(q).slice(0, 7) : [];
    var find = function (id) { self.setState({ xFq: '', xSel: id }); if (self._xFullMap) self._xFullMap.setFocus(id); };
    var m = function () { return self._xFullMap; };
    // genre legend: the most common genres across the network
    if (!this._xGenTop) {
      var cnt = {};
      (window.BookJumprStars.nodes || []).forEach(function (nd) { if (books[nd[0]]) { var g = self.xGenreKey(nd[0]); cnt[g] = (cnt[g] || 0) + 1; } });
      this._xGenTop = Object.keys(cnt).filter(function (g) { return g !== 'MISC'; }).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 9);
    }
    var card = null;
    if (sel) {
      var yl = this.yearLabel(sel.year);
      card = h('div', { className: 'bjx-fcard' },
        h('div', { className: 'bjx-fcv' }, this.cover(sel)),
        h('div', { className: 'bjx-fmeta' },
          h('div', { className: 'eyebrow' }, sel.id === st.route.focus ? 'You are here' : 'Selected star'),
          h('h3', null, sel.title),
          h('div', { className: 'by' }, self.authorEl(sel.author), sel.author && yl ? '  ·  ' : '', yl || ''),
          h('div', { className: 'cnt' }, h('i', { className: 'dot out' }), 'mentions ' + sel.out.length, h('i', { className: 'dot in' }), 'mentioned by ' + sel.in.length),
          h('div', { className: 'bjx-act' },
            sel.id === st.route.focus
              ? h('button', { className: 'pill solid', onClick: function () { self.xCloseFull(); } }, 'Back to its fan')
              : h('button', { className: 'pill solid', onClick: function () { self.xHopFromFull(sel.id); } }, 'Hop here →'),
            h('button', { className: 'pill', onClick: function () { self.setState({ xFull: false }); self.goBook(sel.id); } }, 'Book page'))));
    }
    return h('div', { key: 'xfull', className: 'bjx-full', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Star map of every book' },
      h('div', { className: 'bjx-full-map', ref: this._xFullRef() }),
      h('div', { className: 'bjx-fbar' },
        h('div', { className: 'bjx-ftitle' }, h('span', { className: 'eyebrow' }, 'Every book, as stars'), h('span', { className: 'sub' }, 'coloured by genre')),
        h('div', { className: 'atlas-q' },
          h('input', { className: 'atlas-input', placeholder: 'Find a star…', value: q, 'aria-label': 'Find a book on the star map',
            onChange: function (e) { self.setState({ xFq: e.target.value }); },
            onKeyDown: function (e) { if (e.key === 'Enter' && sugg[0]) find(sugg[0].id); } }),
          sugg.length ? h('div', { className: 'sg-pop atlas-sg' }, sugg.map(function (x) {
            return h('button', { key: x.id, onMouseDown: function (e) { e.preventDefault(); find(x.id); } },
              h('span', { className: 'sg-cv' }, self.cover(x)), h('span', { className: 'sg-t' }, h('span', { className: 't' }, x.title), h('span', { className: 'a' }, x.author || '')));
          })) : null),
        h('div', { className: 'atlas-zoom' },
          h('button', { onClick: function () { if (m()) m().zoomBy(1 / 1.4); }, 'aria-label': 'Zoom out' }, '−'),
          h('button', { onClick: function () { if (m()) m().zoomBy(1.4); }, 'aria-label': 'Zoom in' }, '+'),
          h('button', { className: 'fit', onClick: function () { if (m()) m().fit(true); } }, 'Fit')),
        h('button', { className: 'bjx-fclose', onClick: function () { self.xCloseFull(); }, 'aria-label': 'Close the star map' }, '✕')),
      h('div', { className: 'bjx-flegend' },
        this._xGenTop.map(function (g) { return h('span', { key: g }, h('i', { className: 'sw', style: { background: self.xGenreColor(g) } }), self.xGenreLabel(g)); }),
        h('span', { key: 'o' }, h('i', { className: 'sw', style: { background: MISC_DOT } }), 'Genre unknown'),
        h('span', { key: 'lo' }, h('i', { className: 'ln out' }), 'mentions'),
        h('span', { key: 'li' }, h('i', { className: 'ln in' }), 'mentioned by'),
        h('span', { key: 'h', className: 'hint' }, sel ? 'Double-click a star to hop · Esc to close' : 'Click a star to see its links · Esc to close')),
      card);
  };

  // ---- the book page -----------------------------------------------------------------------
  // The book's cover in the middle and the books it is linked to as covers around it: the ones that mention it
  // on the left, the ones it mentions on the right (above and below on phones). Trails of dots fan out from the
  // cover, one to each row, so the picture stays calm however many books there are. When they don't all fit, a
  // "See all" tile opens that side as a wall. Choosing a book hops it along to the middle (_shHop).
  // React lays the covers out (shPlan); the trails are drawn over them from where they really are (_shDraw).
  P.bookNext = function (b) {
    var self = this, vw = this.state.vw || window.innerWidth, vh = window.innerHeight, phone = vw < 760, wide = vw >= 1000;
    this._shQueue();
    if (phone) return h('div', { className: 'bjx-page bkn-page sh-phone' }, this.shStage(b, vw, 0, true),
      h('button', { key: 'map', className: 'bkn-zoom', onClick: function () { self.xZoomOut(b.id); } }, 'See it on the map ⤢'), this.shSheet(b), this.bookLists(b),
      h('div', { key: 'story', style: { padding: '0 16px' } }, this.bookStoryEl(b)));
    var W = wide ? vw - 400 : vw, H = Math.max(560, Math.min(1000, vh - 56 - 74));
    var main = h('div', { key: 'main', className: 'bjx-main sh-main' },
      h('div', { className: 'bjx-top sh-top' }, this.explorerTrail(b.id),
        h('button', { className: 'bkn-zoom', onClick: function () { self.xZoomOut(b.id); } }, 'See it on the map ⤢')),
      this.shStage(b, W, H, false),
      h('div', { className: 'sh-below' }, this.bookLists(b), this.bookStoryEl(b)));
    var panel = this.shPanel(b);
    return h('div', { className: 'bjx-page bkn-page' + (wide ? ' wide' : ' stacked') }, wide ? [main, panel] : [panel, main]);
  };

  // Fiction first, then nonfiction, then books with no genre yet, each from most mentioned to least. The page never says so.
  P.shOrder = function (ids, sort) {
    var self = this, B = this.books, bare = function (t) { return t.replace(/^(The|A|An) /, ''); };
    var kind = function (id) { return self.genreOf(B[id]).name === 'MISC' ? 2 : self._isFiction(B[id].genre) ? 0 : 1; };
    return ids.filter(function (id) { return B[id]; }).sort(function (x, y) {
      if (sort === 'a') return bare(B[x].title).localeCompare(bare(B[y].title));
      if (sort === 'y') return (B[x].year || 9999) - (B[y].year || 9999);
      return kind(x) - kind(y) || B[y].in.length - B[x].in.length || B[y].out.length - B[x].out.length || (x < y ? -1 : 1);
    });
  };
  // The first m of an ordered list, with nonfiction keeping its share of the places, at the end.
  P.shTrim = function (L, m) {
    if (L.length <= m) return L;
    var self = this, non = function (id) { return !self._isFiction(self.books[id].genre); };
    var N = L.filter(non), F = L.filter(function (id) { return !non(id); });
    var k = N.length ? Math.max(Math.min(2, N.length), Math.round(m * N.length / L.length)) : 0;
    k = Math.max(k, m - F.length);
    return F.slice(0, m - k).concat(N.slice(0, k));
  };
  // Where everything goes. → { h, ctr: {x, y, w}, items: [{ id, s, x, y, w, cap }], labels, more, rows, groups }
  P.shPlan = function (b, W, H, phone, side, sort) {
    var self = this, sides = [[-1, b.in], [1, b.out]].map(function (q) { return [q[0], self.shOrder(q[1], side ? sort : null)]; })
      .filter(function (q) { return q[1].length && (!side || q[0] === side); });
    var two = sides.length === 2, p = { h: H, items: [], labels: [], more: [], rows: [], groups: [] };
    var each = function (L, s, at, w, extra) { L.forEach(function (id, k) { var q = at(k); p.items.push(Object.assign({ id: id, s: s, x: q[0], y: q[1], w: w }, extra)); }); };
    if (phone) {
      if (two) {   // the book between two rows you swipe
        var rh = 98 * 1.6;
        p.ctr = { x: 20, y: 252, w: 118 }; p.head = { x: 150, y: 252 }; p.h = 700;
        sides.forEach(function (q) {
          var up = q[0] < 0, n = q[1].length, L = n > 12 ? self.shTrim(q[1], 11) : q[1], tw = (L.length + (n > 12)) * 108 - 10, x0 = Math.max(16, (W - tw) / 2);
          p.labels.push({ s: q[0], n: n, x: 20, y: up ? 6 : 670, all: n > 12 });
          p.rows.push({ s: q[0], y: up ? 40 : 498, h: rh + 20, w: x0 * 2 + tw, ids: L, x0: x0, more: n > 12 ? n - 11 : 0 });
          p.groups.push({ s: q[0], n: n, vert: true, up: up });
        });
        return p;
      }
      var c = W < 520 ? 3 : W < 680 ? 4 : 5, gap = 18, w = (W - 36 - gap * (c - 1)) / c, cap = c * 4;
      p.ctr = { x: 22, y: 18, w: 112 }; p.head = { x: 150, y: 14 };
      if (!sides.length) { p.h = 220; return p; }
      var s = sides[0][0], A = sides[0][1], n = A.length, top = side ? 312 : 256, L = !side && n > cap ? this.shTrim(A, cap - 1) : A, sy = w * 1.6 + 14;
      p.labels.push({ s: s, n: n, x: side || n === 1 ? 20 : 54, y: top - 34 });
      if (side) p.tools = { x: 16, y: 216 };
      var at = function (k) { return [18 + (k % c) * (w + gap), top + 4 + Math.floor(k / c) * sy + (k % c === 1 ? 12 : 0)]; };
      if (n === 1) p.items.push({ id: A[0], s: s, x: W / 2 - 66, y: top + 8, w: 132 }); else each(L, s, at, w);
      if (L.length < n) p.more.push({ s: s, n: n - L.length, x: at(cap - 1)[0], y: at(cap - 1)[1], w: w });
      p.h = n === 1 ? top + 236 : top + 4 + Math.ceil(Math.min(n, side ? n : cap) / c) * sy + 14;
      if (!side) p.groups.push({ s: s, n: n });
      return p;
    }
    if (side) {   // one side as a wall that scrolls
      p.ctr = { x: 24, y: 72, w: 118 };
      p.tools = { x: 24, y: 6 };
      var V = sides[0] ? sides[0][1] : [], x1 = 176, ww = 92, cc = Math.max(2, Math.floor((W - x1 - 30) / (ww + 16)));
      p.labels.push({ s: side, n: V.length, x: x1, y: 12 });
      each(V, side, function (k) { return [10 + (k % cc) * (ww + 16), 12 + Math.floor(k / cc) * (ww * 1.6 + 14) + (k % 2 ? 12 : 0)]; }, ww);
      p.scroll = { x: x1 - 10, y: 58, h: Math.ceil(V.length / cc) * (ww * 1.6 + 14) + 30 };
      p.groups.push({ s: side, n: V.length, edge: x1 - 6 });
      return p;
    }
    if (!sides.length) { p.ctr = { x: W / 2 - 88, y: 60, w: 176 }; p.h = 400; return p; }
    if (b.in.length + b.out.length === 1) p.h = H = Math.min(H, 580);
    var z = Math.max(0.82, Math.min(1.3, W / 860, H / 720)), cw = Math.round((two ? 150 : 176) * z);
    if (two && W < 720) cw = Math.round(cw * 0.86);
    var bw = Math.round((two ? 82 : 88) * z), gx = Math.round((two ? 6 : 10) * z), gy = 14, rowsMax = Math.max(3, Math.min(5, Math.floor((H - 64) / (bw * 1.6 + gy))));
    var far = Math.round((two ? 90 : 120) * z), room = two ? (W - cw) / 2 - 14 : W - cw - far - 48, colsMax;
    if (two) far = Math.max(58, Math.min(far, room - (3 * (bw + gx) - gx)));
    colsMax = Math.max(two ? 1 : 2, Math.floor(((two ? room - far : room) + gx) / (bw + gx)));
    var blocks = sides.map(function (q) {
      var n = q[1].length;
      if (n <= 3) { var fw = Math.round(Math.min((n === 3 ? 108 : 124) * z, ((H - 60) / n - 50) / 1.6)), st = fw * 1.6 + 50; return { s: q[0], L: q[1], n: n, few: true, w: fw, bw: fw, h: n * st, sy: st }; }
      var c = 2; while (c < colsMax && Math.ceil(n / c) > rowsMax) c++;
      c = Math.min(c, colsMax);
      var fits = Math.ceil(n / c) <= rowsMax, L = fits ? q[1] : self.shTrim(q[1], c * rowsMax - 1), r = fits ? Math.ceil(n / c) : rowsMax;
      return { s: q[0], L: L, n: n, c: c, r: r, w: bw, bw: c * (bw + gx) - gx, h: r * (bw * 1.6 + gy) - gy, sx: bw + gx, sy: bw * 1.6 + gy, more: n - L.length };
    });
    var cy = H / 2 + 12, total = cw + far + blocks[0].bw, cx = two ? W / 2 : blocks[0].s > 0 ? Math.max(28, (W - total) / 2) + cw / 2 : W - Math.max(28, (W - total) / 2) - cw / 2;
    p.ctr = { x: cx - cw / 2, y: cy - cw * 0.8, w: cw };
    blocks.forEach(function (k) {
      var gap = k.few && !two ? Math.min(190, far * 1.5) : far, near = cx + k.s * (cw / 2 + gap), left = k.s < 0 ? near - k.bw : near, top = Math.max(46, Math.min(cy - k.h / 2 + (k.few ? 20 : 0), H - k.h - 4)), mids = [], i;
      if (k.few) each(k.L, k.s, function (j) { return [left, top + j * k.sy]; }, k.w, { cap: true });
      else {
        var at = function (j) { return [left + (j % k.c) * k.sx, top + Math.floor(j / k.c) * k.sy]; };
        each(k.L, k.s, at, k.w);
        if (k.more) { var m = at(k.L.length); p.more.push({ s: k.s, n: k.more, x: m[0], y: m[1], w: k.w }); }
        for (i = 0; i < k.r; i++) mids.push(top + i * k.sy + k.w * 0.8);
      }
      p.labels.push({ s: k.s, n: k.n, x: left + k.bw / 2, y: top - 43, mid: true });
      p.groups.push({ s: k.s, n: k.n, few: k.few, edge: near, mids: mids });
    });
    return p;
  };

  P.shStage = function (b, W, H, phone) {
    var self = this, st = this.state, books = this.books, side = st.shSide && st.shSide.b === b.id ? st.shSide.s : 0;
    var p = this.shPlan(b, W, H, phone, side, st.shSort), hot = st.xHover || (st.shPick && st.shPick.b === b.id ? st.shPick.id : null);
    if (!phone && !hot) hot = this.shFirst(b, p);
    this._shP = p; this._shHot = hot;
    var cover = function (it, key) {
      var bk = books[it.id];
      return h('a', { key: key, className: 'sh-b' + (it.id === hot ? ' is-hot' : ''), 'data-id': it.id, 'data-s': it.s, href: '/' + it.id, draggable: false,
        'aria-label': bk.title + (bk.author ? ', ' + bk.author : ''), style: { left: it.x, top: it.y, width: it.w },
        onMouseEnter: phone ? null : function () { self.shPick(b.id, it.id); }, onFocus: phone ? null : function () { self.shPick(b.id, it.id); },
        onClick: self._linkGo(function (e) { if (phone && hot !== it.id) self.shPick(b.id, it.id); else self.xJump(it.id, e.currentTarget); }) },
        self.cover(bk), it.cap ? h('span', { className: 'sh-cap' }, bk.title) : null);
    };
    var more = function (m, key) {
      return h('button', { key: key, type: 'button', className: 'sh-more', style: { left: m.x, top: m.y, width: m.w, height: m.w * 1.6 }, onClick: function () { self.shOpen(b.id, m.s); } },
        h('i'), h('i'), h('i'), h('span', null, h('b', null, '+' + m.n), 'See all'));
    };
    var kids = [h('svg', { key: 'svg', className: 'sh-trails', 'aria-hidden': true })];
    kids.push(h('div', { key: 'ctr', className: 'sh-c', style: { left: p.ctr.x, top: p.ctr.y, width: p.ctr.w } }, this.cover(b, 'vt-hero')));
    if (p.head) kids.push(h('div', { key: 'head', className: 'bkp-meta sh-head', style: { left: p.head.x, top: p.head.y } }, this.shHead(b)));
    p.labels.forEach(function (l) {
      kids.push(h('div', { key: 'l' + l.s, className: 'sh-l' + (l.mid ? ' mid' : ''), style: { left: l.x, top: l.y } }, l.s < 0 ? 'Mentioned in ' : 'Mentions ', h('b', null, l.n), l.n === 1 ? ' book' : ' books'));
      if (l.all) kids.push(h('button', { key: 'a' + l.s, type: 'button', className: 'sh-all', style: { top: l.y - 6 }, onClick: function () { self.shOpen(b.id, l.s); } }, 'See all'));
    });
    if (!p.items.length && !p.rows.length) kids.push(h('p', { key: 'none', className: 'sh-none', style: { top: p.ctr.y + p.ctr.w * 1.6 + 20 } }, 'No connections logged yet.'));
    if (p.tools) kids.push(h('div', { key: 'tools', className: 'sh-tools', style: { top: p.tools.y } },
      h('button', { type: 'button', className: 'sh-bt back', onClick: function () { self.shOpen(b.id, 0); } }, phone ? '←' : '← Back', phone ? h('span', { className: 'vh' }, 'Back') : null),
      [['y', 'Oldest'], ['a', 'A to Z']].map(function (o) {
        var on = st.shSort === o[0];
        return h('button', { key: o[0], type: 'button', className: 'sh-bt', 'aria-pressed': on, onClick: function () { self.shOpen(b.id, side, on ? null : o[0]); } }, o[1]);
      })));
    var list = p.items.map(function (it) { return cover(it, it.s + it.id); });
    if (p.scroll) kids.push(h('div', { key: 'wall', className: 'sh-wall', style: { left: p.scroll.x, top: p.scroll.y }, onScroll: function () { self._shQueue(); } }, list, h('div', { key: 'end', style: { height: p.scroll.h } })));
    else kids = kids.concat(list);
    p.rows.forEach(function (r) {
      kids.push(h('div', { key: 'r' + r.s, className: 'sh-row', style: { top: r.y, height: r.h }, onScroll: function () { self._shQueue(); } },
        r.ids.map(function (id, k) { return cover({ id: id, s: r.s, x: r.x0 + k * 108, y: 10, w: 98 }, r.s + id); }),
        r.more ? more({ n: r.more, s: r.s, x: r.x0 + r.ids.length * 108, y: 10, w: 98 }, 'more') : null, h('div', { key: 'end', style: { width: r.w, height: 1 } })));
    });
    p.more.forEach(function (m) { kids.push(more(m, 'more' + m.s)); });
    return h('div', { key: 'stage:' + b.id, className: 'sh' + (phone ? ' phone' : '') + (side ? ' open' : '') + (st.xArriving ? ' arriving' : ''), style: { height: p.h }, ref: this._shRef(),
      onMouseLeave: function () { if (self.state.xHover) self.setState({ xHover: null }); } }, kids);
  };
  P.shPick = function (b, id) {
    var k = this.state.shPick;
    if (this._shBusy || (k && k.b === b && k.id === id && !this.state.xHover)) return;
    this.setState({ shPick: { b: b, id: id }, xHover: null }, function () {   // phones: keep the cover clear of the sheet
      var sh = document.querySelector('.sh-sheet'), el = sh && document.querySelector('.sh-b.is-hot');
      if (!el) return;
      var r = el.getBoundingClientRect(), over = r.bottom - (window.innerHeight - sh.offsetHeight - 24);
      if (over > 0) window.scrollBy({ top: over, behavior: reducedMotion() ? 'auto' : 'smooth' });
    });
  };
  // The line shown before anyone points at a book: the first cover on show that comes with a real quote.
  P.shFirst = function (b, p) {
    var self = this, ids = p.items, N = this._notes || {}, note = function (it) { return N[it.s < 0 ? it.id + '|' + b.id : b.id + '|' + it.id] || ''; };
    var said = ids.filter(function (it) { var t = note(it); return t && !self.noteIsRemark(t); });
    var good = (said.length * 2 > ids.length && said.filter(function (it) { return note(it).length > 40; })[0]) || ids[0];
    return good ? good.id : null;
  };

  P.shHead = function (b) {
    var yl = this.yearLabel(b.year), g = this.genreOf(b).name, bits = [];
    if (b.author) bits.push(h('span', { key: 'a' }, this.authorEl(b.author)));
    if (yl) bits.push(yl);
    if (g !== 'MISC') bits.push(this.xGenreLabel(g));
    var by = []; bits.forEach(function (x, i) { if (i) by.push(' · '); by.push(x); });
    return h(React.Fragment, null, h('h1', { className: b.title.length > 24 ? 'long' : b.title.length > 17 ? 'mid' : null }, b.title), h('div', { className: 'by' }, by),
      b.synopsis ? h('p', { className: 'sh-syn' + (this.state.bkSyn === b.id ? ' open' : '') }, b.synopsis) : null);
  };
  // How two books connect, in the words of the one that does the mentioning.
  P.shLines = function (b, id) {
    var self = this, B = this.books, o = B[id], dirs = [];
    if (b.out.indexOf(id) !== -1) dirs.push([b, o]);
    if (b.in.indexOf(id) !== -1) dirs.push([o, b]);
    return dirs.map(function (d) {
      var note = self.noteEl(d[0].id, d[1].id);
      return h('div', { key: d[0].id, className: 'sh-line', style: { '--mk': self.coverColor(self.genreOf(d[1])) } }, note,
        h('div', { className: 'sh-src' }, note ? d[0].title + (d[0].author ? ', ' + d[0].author : '') : d[0].title + ' mentions ' + d[1].title));
    });
  };
  P.shJumpBtn = function (id) {
    var self = this, t = this.books[id].title.split(':')[0];
    return h('a', { className: 'sh-go', href: '/' + id, onClick: this._linkGo(function () { self.xJump(id, document.querySelector('.sh-b[data-id="' + CSS.escape(id) + '"]')); }) }, 'Jump to ' + (t.length > 26 ? t.slice(0, 25).trim() + '…' : t));
  };
  P.shPanel = function (b) {
    var hot = this._shHot;
    return h('aside', { key: 'panel', className: 'bjx-side sh-side' }, h('div', { className: 'bjx-hmeta sh-head' }, this.shHead(b)),
      hot && this.books[hot] ? h('div', { key: 'hot', className: 'sh-hot', 'aria-live': 'polite' }, this.shLines(b, hot), this.shJumpBtn(hot)) : null);
  };
  // Phones: the first tap on a cover brings its line up from the bottom; the second (or the button) jumps.
  P.shSheet = function (b) {
    var self = this, k = this.state.shPick;
    if (!k || k.b !== b.id || !this.books[k.id]) return null;
    return h('div', { key: 'sheet', className: 'sh-sheet', role: 'dialog', 'aria-label': 'How they connect' },
      h('button', { type: 'button', className: 'x', 'aria-label': 'Close', onClick: function () { self.setState({ shPick: null }); } }, '×'), h('div', { className: 'q' }, this.shLines(b, k.id)), this.shJumpBtn(k.id));
  };

  // ---- the trails ----
  P._shRef = function () {
    var self = this;
    return this._shFn || (this._shFn = function (el) {
      if (!el) return;
      self._shEl = el; self._shLast = undefined; self._shQueue();
    });
  };
  P._shQueue = function () {
    var self = this;
    if (this._shRaf) return;
    this._shRaf = requestAnimationFrame(function () { self._shRaf = 0; self._shDraw(); });
  };
  P._shAt = function (el) {   // a box in the stage's own coordinates (transforms ignored, scrolling counted)
    var w = el.offsetWidth, hh = el.offsetHeight, x = 0, y = 0, n = el;
    while (n && n !== this._shEl) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; if (n && n !== this._shEl) { x -= n.scrollLeft; y -= n.scrollTop; } }
    return { x: x, y: y, w: w, h: hh };
  };
  var dotsAlong = function (d, cls, live) {
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d);
    var L = p.getTotalLength(), n = Math.max(2, Math.round(L / 11)), out = [];
    for (var i = 0; i <= n; i++) { var q = p.getPointAtLength(L * i / n); out.push([q.x, q.y, live ? Math.round(240 * i / n) : -1]); }
    return { cls: cls, pts: out };
  };
  P._shDraw = function () {
    var el = this._shEl, p = this._shP, self = this;
    if (!el || !el.isConnected || !p) return;
    var svg = el.querySelector('.sh-trails'), ce = el.querySelector('.sh-c');
    if (!svg || !ce || this._shBusy || this.state.xArriving) { if (svg) svg.innerHTML = ''; return; }
    var c = this._shAt(ce), W = el.clientWidth, hot = this._shHot, live = hot !== this._shLast && this._shLast !== undefined && !reducedMotion(), T = [];
    this._shLast = hot;
    var all = [].map.call(el.querySelectorAll('.sh-b'), function (e) { return { id: e.getAttribute('data-id'), s: +e.getAttribute('data-s'), r: self._shAt(e) }; });
    var tone = function (on, any) { return !any ? '' : on ? 'hi' : 'lo'; };
    p.groups.forEach(function (g) {
      var A = all.filter(function (x) { return x.s === g.s; }), H = A.filter(function (x) { return x.id === hot; })[0], n, s = g.s;
      if (el.classList.contains('phone')) {
        var b = c.y + c.h;
        if (g.vert) A = A.filter(function (x) { var m = x.r.x + x.r.w / 2; return m > 4 && m < W - 4; }).slice(0, 5);
        else A = A.slice(0, Math.min(A.length, 3));
        n = A.length;
        A.forEach(function (x, k) {
          var r = x.r, m = r.x + r.w / 2, on = tone(x === H, H), x1 = c.x + c.w / 2 + (k - (n - 1) / 2) * 22;
          if (g.vert) {
            var y1 = g.up ? c.y - 7 : b + 7, y2 = g.up ? r.y + r.h + 8 : r.y - 8, dy = (y2 - y1) * 0.62;
            T.push(dotsAlong('M' + x1 + ' ' + y1 + 'C' + x1 + ' ' + (y1 + dy) + ' ' + m + ' ' + (y2 - dy) + ' ' + m + ' ' + y2, on));
          } else if (n > 1 && !k) T.push(dotsAlong('M36 ' + (b + 9) + 'L36 ' + (r.y - 8), on));
          else { var yy = b + (k === 2 ? -5 : 8), X = k === 1 ? r.x + r.w - 22 : m; T.push(dotsAlong('M' + (c.x + c.w + 9) + ' ' + yy + 'L' + (X - 22) + ' ' + yy + 'Q' + X + ' ' + yy + ' ' + X + ' ' + (yy + 22) + 'L' + X + ' ' + (r.y - 8), on)); }
        });
        return;
      }
      var side = function (y1, x2, y2, bend) { var a = s < 0 ? c.x - 7 : c.x + c.w + 7, dx = (x2 - a) * bend; return 'M' + a + ' ' + y1 + 'C' + (a + dx) + ' ' + y1 + ' ' + (x2 - dx) + ' ' + y2 + ' ' + x2 + ' ' + y2; };
      if (g.few || el.classList.contains('open')) {
        if (!g.few) {   // the wall: only the chosen book has a trail, as far as the wall's edge
          s = 1; var wall = el.querySelector('.sh-wall');
          if (H && wall && H.r.y + H.r.h * 0.6 > wall.offsetTop && H.r.y + 20 < p.h) { var ym = H.r.y + H.r.h / 2; T.push(dotsAlong(side(Math.max(c.y + 20, Math.min(c.y + c.h - 20, ym)), g.edge, ym, 0.5), '', live)); }
          return;
        }
        n = A.length;
        A.forEach(function (x, k) { T.push(dotsAlong(side(c.y + c.h / 2 + (k - (n - 1) / 2) * Math.min(54, c.h / 4), s < 0 ? x.r.x + x.r.w + 7 : x.r.x - 7, x.r.y + x.r.w * 0.8, 0.55), tone(x === H, H), live && x === H)); });
        return;
      }
      n = g.mids.length;
      var at = !H ? -1 : g.mids.reduce(function (m, y, k) { var t = H.r.y + H.r.h / 2; return Math.abs(y - t) < Math.abs(g.mids[m] - t) ? k : m; }, 0);
      g.mids.forEach(function (y, k) { T.push(dotsAlong(side(c.y + c.h / 2 + (k - (n - 1) / 2) * Math.min(48, c.h * 0.8 / n), g.edge - s * 7, y, 0.55), tone(k === at, H), live && k === at)); });
    });
    // dots never run over words
    var words = [].map.call(el.querySelectorAll('.sh-l, .sh-head h1, .sh-head .by, .sh-syn'), function (e) { var r = self._shAt(e); if (e.classList.contains('mid')) r.x -= r.w / 2; return r; });
    svg.innerHTML = T.map(function (t) {
      return '<g class="' + t.cls + '">' + t.pts.filter(function (q) { return !words.some(function (r) { return q[0] > r.x - 7 && q[0] < r.x + r.w + 7 && q[1] > r.y - 3 && q[1] < r.y + r.h + 3; }); })
        .map(function (q) { return '<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="3"' + (q[2] < 0 ? '' : ' class="on" style="animation-delay:' + q[2] + 'ms"') + '/>'; }).join('') + '</g>';
    }).join('');
  };

  // ---- moving ----
  var vbox = function (el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  // The chosen book hops in an arc into the middle, and the one you leave slides to its own place among the new
  // book's links. Returns false when it can't (reduced motion, nothing to start from): the caller just navigates.
  P._shHop = function (id, fromEl) {
    var el = document.querySelector('.sh'), was = this._xCur(), self = this, src = fromEl && fromEl.querySelector ? fromEl.querySelector('.cv') : null;
    if (this._shBusy) return true;
    if (!el || !src || !was || was === id || reducedMotion() || document.hidden || !window.ReactDOM || !el.animate) return false;
    var r0 = vbox(src), c0 = vbox(el.querySelector('.sh-c')), S0 = vbox(el), L = this._xMorphLayer(), old = el.cloneNode(true);
    if (!r0.w) { L.remove(); return false; }
    var at = [].map.call(el.querySelectorAll('.sh-row, .sh-wall'), function (x) { return [x.scrollLeft, x.scrollTop]; });
    [].forEach.call(old.querySelectorAll('.sh-c, .sh-trails, .sh-b[data-id="' + CSS.escape(id) + '"]'), function (x) { x.remove(); });
    Object.assign(old.style, { position: 'fixed', left: S0.x + 'px', top: S0.y + 'px', width: S0.w + 'px' });
    var fly = function (bid, r) { var d = document.createElement('div'); d.className = 'sh-fly'; d.style.width = r.w + 'px'; d.innerHTML = self.coverHTML(self.books[bid]); L.appendChild(d); return d; };
    L.appendChild(old);
    [].forEach.call(old.querySelectorAll('.sh-row, .sh-wall'), function (x, k) { x.scrollLeft = at[k][0]; x.scrollTop = at[k][1]; });
    this._shBusy = true;
    this._xSwapRoute({ page: 'book', id: id }, '#/' + id);
    var now = document.querySelector('.sh'), ctr = now && now.querySelector('.sh-c');
    if (!ctr) { L.remove(); this._shBusy = false; return true; }
    var r1 = vbox(ctr), back = [].filter.call(now.querySelectorAll('.sh-b[data-id="' + CSS.escape(was) + '"]'), function (x) { var q = vbox(x); return q.y < window.innerHeight && q.x + q.w > 0 && q.x < window.innerWidth; })[0], rb = back && vbox(back);
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'forwards' });
    ctr.style.visibility = 'hidden'; if (back) back.style.visibility = 'hidden';
    var rise = function (x, d) { x.animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 320, delay: d, fill: 'backwards', easing: 'ease-out' }); };
    [].forEach.call(now.querySelectorAll('.sh-b, .sh-more, .sh-l, .sh-all'), function (x, k) { rise(x, 460 + Math.min(k, 22) * 18); });
    [].forEach.call(document.querySelectorAll('.sh-head, .sh-hot'), function (x) { x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 260, fill: 'backwards' }); });
    var a = fly(id, r1), b = fly(was, c0), T = 820, t0 = performance.now(), ez = function (u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(2 - 2 * u, 2) / 2; };
    a.classList.add('up'); L.insertBefore(b, a);
    var p0 = [r0.x + r0.w / 2, r0.y + r0.h / 2], p1 = [r1.x + r1.w / 2, r1.y + r1.h / 2], top = Math.max(-20, Math.min(r0.y, r1.y) - 70), mid = [(p0[0] + p1[0]) / 2, top];
    var done = function () { ctr.style.visibility = ''; if (back) back.style.visibility = ''; L.remove(); self._shBusy = false; self._shLast = undefined; self._shQueue(); };
    var step = function (t) {
      if (!ctr.isConnected) { done(); return; }   // went somewhere else on the way
      var u = Math.max(0, Math.min(1, (t - t0) / T)), e = ez(u), q = function (k) { return (1 - e) * (1 - e) * p0[k] + 2 * e * (1 - e) * mid[k] + e * e * p1[k]; }, w = r0.w + (r1.w - r0.w) * e;
      a.style.transform = 'translate(' + (q(0) - w / 2) + 'px,' + (q(1) - w * 0.8) + 'px) scale(' + w / r1.w + ') rotate(' + -5 * Math.sin(Math.PI * e) + 'deg)';
      var v = ez(Math.min(1, u * 1.15));
      if (rb) b.style.transform = 'translate(' + (c0.x + (rb.x - c0.x) * v) + 'px,' + (c0.y + (rb.y - c0.y) * v) + 'px) scale(' + (c0.w + (rb.w - c0.w) * v) / c0.w + ')';
      else { b.style.transform = 'translate(' + c0.x + 'px,' + c0.y + 'px)'; b.style.opacity = 1 - Math.min(1, u * 2.4); }
      if (u < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
    return true;
  };
  // "See all" and back: the covers already on show glide to their new places and the rest fill in around them.
  P.shOpen = function (b, s, sort) {
    if (this._shBusy) return;
    var self = this, el = this._shEl, R = {}, key = function (x) { return x.classList.contains('sh-c') ? 'c' : x.getAttribute('data-id'); };
    [].forEach.call(el.querySelectorAll('.sh-c, .sh-b'), function (x) { var r = vbox(x); if (r.y < window.innerHeight + 60 && r.y > -200) R[key(x)] = r; });
    window.ReactDOM.flushSync(function () { self.setState({ shSide: s ? { b: b, s: s } : null, shSort: s && sort ? sort : null, shPick: null, xHover: null }); });
    var now = this._shEl, S = vbox(now);
    if (S.y < 0) window.scrollTo(0, 0);
    if (reducedMotion() || !now.animate) return;
    this._shBusy = true;
    var n = 0;
    [].forEach.call(now.querySelectorAll('.sh-c, .sh-b, .sh-more'), function (x) {
      var o = R[key(x)], r = vbox(x);
      if (r.y > window.innerHeight + 60) return;
      if (o) x.animate([{ translate: (o.x - r.x) + 'px ' + (o.y - r.y) + 'px', scale: String(o.w / r.w), transformOrigin: '0 0' }, { translate: '0 0', scale: '1', transformOrigin: '0 0' }], { duration: 560, easing: 'cubic-bezier(.4,0,.15,1)' });
      else x.animate([{ opacity: 0, scale: '.86' }, { opacity: 1, scale: '1' }], { duration: 300, delay: 260 + Math.min(n++, 30) * 14, fill: 'backwards' });
    });
    setTimeout(function () { self._shBusy = false; self._shLast = undefined; self._shQueue(); }, 580);
  };

  P.bookLists = function (b) {
    var self = this, st = this.state, books = this.books, vw = st.vw || window.innerWidth, tabs = vw < 1000, CAP = tabs ? 20 : 12;
    var keep = function (id) { return !!books[id]; };
    var byDeg = function (x, y) { return (books[y].in.length + books[y].out.length) - (books[x].in.length + books[x].out.length); };
    var col = function (side) {
      var out = side === 'out', ids = (out ? b.out : b.in).filter(keep).sort(byDeg);
      // every card is in the page (search engines read the full list, with its lines); past CAP they stay
      // folded away until "Show all"
      var all = (out ? st.allOut : st.allIn) === b.id;
      var cards = ids.map(function (id, i) {
        var bk = books[id], yl = self.yearLabel(bk.year), hot = st.xHover === id;
        var mutual = out ? b.in.indexOf(id) !== -1 : b.out.indexOf(id) !== -1;
        return h('article', { key: id, className: 'bkn-card' + (hot ? ' is-hot' : '') + (!all && i >= CAP ? ' is-folded' : ''),
          onMouseEnter: tabs ? null : function () { if (self.state.xHover !== id) self.setState({ xHover: id }); },
          onMouseLeave: tabs ? null : function () { if (self.state.xHover === id) self.setState({ xHover: null }); } },
          h('a', { className: 'bkn-cv', href: '/' + id, 'aria-label': bk.title, onClick: self._linkGo(function (e) { self.xJump(id, e.currentTarget); }) }, self.cover(bk)),
          h('div', { className: 'bkn-body' },
            h('a', { className: 'bkn-t', href: '/' + id, onFocus: tabs ? null : function () { self.setState({ xHover: id }); },
              onClick: self._linkGo(function (e) { self.xJump(id, e.currentTarget.closest('.bkn-card').querySelector('.bkn-cv')); }) }, bk.title),
            h('div', { className: 'bkn-a' }, bk.author ? self.authorEl(bk.author) : 'author unknown', yl ? '  ·  ' + yl : '', mutual ? h('span', { className: 'mut', title: 'they mention each other' }, ' ⇄') : null),
            out ? self.noteEl(b.id, id) : self.noteEl(id, b.id)));
      });
      return h('section', { key: side, className: 'bkn-col ' + side + (tabs && side !== shownSide ? ' is-off' : '') },
        tabs ? h('div', { className: 'bkn-cap' }, out ? 'Books found inside ' + b.title : 'Books that reference ' + b.title)
          : h('div', { className: 'bkn-h' },
            h('h2', null, out ? 'Mentions' : 'Mentioned by'),
            h('span', { className: 'count ' + side }, ids.length),
            h('span', { className: 'cap' }, (out ? 'found inside ' : 'that reference ') + b.title)),
        cards.length ? h('div', { className: 'bkn-cards' }, cards)
          : h('p', { className: 'bjx-note' }, out ? 'It doesn’t mention any books.' : 'No book mentions it.'),
        !all && ids.length > CAP ? h('button', { className: 'pill more', onClick: function () { self.setState(out ? { allOut: b.id } : { allIn: b.id }); } }, 'Show all ' + ids.length) : null);
    };
    var shownSide = st.bkTab && st.bkTab.id === b.id ? st.bkTab.side : b.in.length > b.out.length ? 'in' : 'out';
    if (!tabs) return h('div', { key: 'lists', className: 'bkn-lists' }, col('out'), col('in'));
    var side = shownSide;
    var tab = function (sd, label, n) {
      return h('button', { key: sd, role: 'tab', 'aria-selected': side === sd ? 'true' : 'false', className: 'bkn-tab ' + sd + (side === sd ? ' on' : ''),
        onClick: function () { self.setState({ bkTab: { id: b.id, side: sd } }); } }, label, h('span', { className: 'n' }, n));
    };
    return h('div', { key: 'lists', className: 'bkn-lists tabbed' },
      h('div', { className: 'bkn-tabs', role: 'tablist' }, tab('out', 'Mentions', b.out.length), tab('in', 'Mentioned by', b.in.length)),
      col('out'), col('in'));   // both lists are in the page; the tab only shows one
  };

  // ---- ?v=next: the network page is the star map ---------------------------------------------
  // One BJAtlas per layout: the genre continents (stars-data.js) or, in ?v=lab, a point layout from
  // layouts-data.js (wrap / petals / fame). Switching layouts re-mounts the map.
  P._starsRef = function (lk) {
    var self = this, key = lk || 'stars';
    this._starsFns = this._starsFns || {};
    return this._starsFns[key] || (this._starsFns[key] = function (el) {
      if (self._stars) { self._stars.destroy(); self._stars = null; window.__stars = null; }
      if (!el || !window.BJAtlas || !window.BookJumprStars) return;
      var data = lk ? self._layoutData(lk) : window.BookJumprStars;
      if (!data) return;
      // a chart on a tall phone screen: spread its rows to use the height (each neighbourhood stays round)
      if (data.guides && data.guides.axes && data.guides.axes.grid) {
        var er = el.getBoundingClientRect();
        if (er.width < 760 && er.height > er.width) {
          var A0 = data.guides.axes, hx = Math.max(Math.abs(A0.x0), Math.abs(A0.x1)), hy = Math.max(Math.abs(A0.y0), Math.abs(A0.y1));
          var ins = 0;
          [].forEach.call(document.querySelectorAll('.bjx-stars .bjx-fbar, .lab-switch'), function (x) { ins = Math.max(ins, x.getBoundingClientRect().bottom - er.top + 14); });
          var f = ((er.height - ins - 74 - 128) / (er.width - 2 * 58)) * (hx / hy);
          if (f > 1.05) data = self._stretchChart(data, Math.min(3, f));
        }
      }
      var m = self._stars = window.__stars = new window.BJAtlas(self._xStarOpts({
        root: el, data: data,
        regions: !lk || lk === 'petals' || lk === 'wrap' || lk === 'fame', regionCircles: false, regionTint: lk !== 'petals', bundle: lk === 'fame', bundleNarrow: !lk || lk === 'wrap',
        wrapX: data.guides && data.guides.torus ? data.guides.torus.P : 0,
        wrapY: data.guides && data.guides.torus ? data.guides.torus.PY : 0,
        regionZoom: lk !== 'wrap',
        dust: lk === 'wrap', gravity: lk === 'wrap',
        regionColor: function (R) { return self.xGenreColor(R.genre); },
        guides: data.guides && (data.guides.rings || data.guides.axes) ? data.guides : null,
        labelTop: !lk ? 0 : window.innerWidth < 760 ? (lk === 'fame' ? 0 : 10) : 25,   // phones: no always-on titles on the chart (they cover the dots)
        onFocus: function (k) { self.mapFocus(k); },
        topInset: function () {   // keep the framing clear of the search bar / switcher
          var bottom = 0, top = el.getBoundingClientRect().top;
          [].forEach.call(document.querySelectorAll('.bjx-stars .bjx-fbar, .lab-switch'), function (x) { bottom = Math.max(bottom, x.getBoundingClientRect().bottom - top); });
          return bottom ? bottom + 14 : 0;
        },
        bottomInset: function () { var c = window.innerWidth < 760 && document.querySelector('.bjx-fcard'); return c ? c.getBoundingClientRect().height + 16 : 0; }
      }));
      el.addEventListener('dblclick', function (e) {
        var r = el.getBoundingClientRect(), i = m.pick(e.clientX - r.left, e.clientY - r.top, 6);
        if (i >= 0) self.xOpenBook(m.keys[i]);
      });
      var f = self.state.route.focus;
      if (f) m.setFocus(f, false);
    });
  };
  // Stretch a binned chart vertically: rows (and the lines between them) move apart by f, but each
  // neighbourhood keeps its round shape around its row's centre.
  P._stretchChart = function (data, f) {
    var regs = data.regions, A = data.guides.axes;
    return {
      nodes: data.nodes.map(function (n) { var R = regs[n[3]]; return [n[0], n[1], R.y * f + (n[2] - R.y), n[3], n[4]]; }),
      regions: regs.map(function (R) { return Object.assign({}, R, { y: R.y * f, ly: R.y * f + (R.ly - R.y) }); }),
      guides: { axes: Object.assign({}, A, { y0: A.y0 * f, y1: A.y1 * f, by: A.by.map(function (v) { return v * f; }), ty: A.ty.map(function (t) { return { y: t.y * f, t: t.t }; }) }) }
    };
  };
  // ?v=lab: a point layout expanded into BJAtlas's data shape (cached)
  P._layoutData = function (lk) {
    var D = window.BookJumprLayouts, L = D && D.layouts[lk];
    if (!L) return null;
    this._layoutCache = this._layoutCache || {};
    if (this._layoutCache[lk]) return this._layoutCache[lk];
    var nodes = D.keys.map(function (k, i) { return [k, L.xy[2 * i], L.xy[2 * i + 1], L.reg[i], D.deg[i]]; });
    return (this._layoutCache[lk] = { nodes: nodes, regions: L.regions, guides: L.guides });
  };
  // The network page's views: the starfield and the Influence chart (+ Petals with ?net=petals).
  P._labViews = function () {
    var v = [['wrap', 'Network'], ['fame', 'Influence']];
    if (this._q && this._q('net') === 'petals') v.splice(1, 0, ['petals', 'Petals']);
    return v;
  };
  P._labView = function () {
    var v = this.state.xView;   // arriving on the page (menu, zoom out) always starts on Network
    if (!v && this._q && this._q('net') === 'petals') v = 'petals';
    return this._labViews().some(function (x) { return x[0] === v; }) ? v : 'wrap';
  };
  // Switching views morphs every star from where it is now to where it sits in the next layout.
  P.labSetView = function (v) {
    if (v === this._labView()) return;
    var self = this, from = this._stars, snap = null;
    var reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (from && !reduced && !document.hidden) {
      snap = {};
      for (var i = 0; i < from.N; i++) snap[from.keys[i]] = [from.sx(from._x(i)), from.sy(from._y(i)), from._r(i, true)];
    }
    this.setState({ xView: v }, function () { if (snap && self._stars && self._stars !== from) self._labMorph(snap, self._stars); });
  };
  P._labMorph = function (snap, to) {
    var self = this, host = to.host, cv = to.canvas, W = to.W, H = to.H, dpr = to.dpr;
    var o = document.createElement('canvas');
    o.className = 'lab-morph'; o.width = Math.round(W * dpr); o.height = Math.round(H * dpr);
    o.style.cssText = 'position:absolute;left:0;top:0;width:' + W + 'px;height:' + H + 'px;pointer-events:none;';
    host.appendChild(o);
    var c = o.getContext('2d'), pts = [];
    for (var i = 0; i < to.N; i++) {
      var a = snap[to.keys[i]]; if (!a) continue;
      var b = [to.sx(to._x(i)), to.sy(to._y(i)), to._r(i, true)];
      var onA = a[0] > -40 && a[0] < W + 40 && a[1] > -40 && a[1] < H + 40, onB = b[0] > -40 && b[0] < W + 40 && b[1] > -40 && b[1] < H + 40;
      if (!onA && !onB) continue;   // off screen before and after: nothing to see
      pts.push({ a: a, b: b, col: to.col ? to.col[i] : '#888', d: Math.random() * 0.18 });
    }
    cv.style.transition = 'none'; cv.style.opacity = '0';
    var t0 = performance.now(), D = 950;
    var step = function (t) {
      var p = Math.min(1, (t - t0) / D);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalAlpha = 1; c.fillStyle = '#f7f5f0'; c.fillRect(0, 0, W, H);
      for (var j = 0; j < pts.length; j++) {
        var P2 = pts[j], q = Math.max(0, Math.min(1, (p - P2.d) / 0.82)), e = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
        var x = P2.a[0] + (P2.b[0] - P2.a[0]) * e, y = P2.a[1] + (P2.b[1] - P2.a[1]) * e, r = P2.a[2] + (P2.b[2] - P2.a[2]) * e;
        c.globalAlpha = 0.85; c.fillStyle = P2.col; c.beginPath(); c.arc(x, y, Math.max(1, r), 0, 6.2832); c.fill();
      }
      if (p < 1) { self._labRaf = requestAnimationFrame(step); return; }
      cv.style.transition = 'opacity .28s ease'; cv.style.opacity = '1';
      o.style.transition = 'opacity .28s ease'; o.style.opacity = '0';
      setTimeout(function () { o.remove(); cv.style.transition = ''; }, 320);
    };
    cancelAnimationFrame(this._labRaf);
    this._labRaf = requestAnimationFrame(step);
  };
  P.labMap = function (focus) {
    if (this._graphOn()) return this.graphPage(focus);
    var self = this, view = this._labView();
    var switcher = h('div', { key: 'sw', className: 'lab-switch', role: 'tablist' }, this._labViews().map(function (v) {
      return h('button', { key: v[0], role: 'tab', 'aria-selected': view === v[0] ? 'true' : 'false', className: view === v[0] ? 'on' : '', onClick: function () { self.labSetView(v[0]); } }, v[1]);
    }));
    return this.starMap(focus, view, switcher);
  };

  // ---------- the network page: one graph, six shapes (graph.js draws it; graph-data.js says where the dots sit) ----------
  // [shape, name, short name, what it shows]; genres come two ways, and "whole" is only reached at ?view=whole
  var SHAPES = [['rings', 'Around a book', 'Around', 'One book in the middle, and everything a jump or two away'],
    ['map', 'Genres', 'Genres', 'Every book, side by side with its own kind'],
    ['time', 'Through time', 'Time', 'Every book in the year it came out'],
    ['influence', 'Influence', 'Influence', 'Who gets mentioned, and who does the mentioning']];
  var ALSO = { wheel: 1, whole: 1 };
  // small pictures of the views
  var VIEW_ICON = {
    rings: [['circle', { cx: 12, cy: 12, r: 2.6, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 12, cy: 12, r: 8.5, strokeDasharray: '2.4 2.9' }]],
    map: [['circle', { cx: 7, cy: 8, r: 3.6, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 17, cy: 7, r: 2.2, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 16, cy: 16.5, r: 4, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 6.5, cy: 17.5, r: 1.8, fill: 'currentColor', stroke: 'none' }]],
    wheel: [['circle', { cx: 12, cy: 12, r: 8.5, strokeWidth: 3, strokeDasharray: '10 3.35' }], ['path', { d: 'M5 9 Q12 12 17 5.500 M6 17 Q12 12 19 14' }]],
    time: [['path', { d: 'M3 18 H21 M4 18 Q12 2 20 18 M10 18 Q15 9 20 18' }]],
    influence: [['path', { d: 'M4 3 V20 H21' }], ['circle', { cx: 9, cy: 15, r: 2.4, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 13, cy: 10, r: 1.8, fill: 'currentColor', stroke: 'none' }], ['circle', { cx: 18, cy: 6, r: 2.4, fill: 'currentColor', stroke: 'none' }]],
    find: [['circle', { cx: 10.5, cy: 10.5, r: 6.5 }], ['path', { d: 'M15.500 15.500 L21 21' }]]
  };
  VIEW_ICON.whole = VIEW_ICON.map;
  var viewIcon = function (k) { return h('svg', { className: 'vi', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', 'aria-hidden': 'true' }, VIEW_ICON[k].map(function (p, n) { return h(p[0], Object.assign({ key: n }, p[1])); })); };
  // where "around a book" starts when nobody has chosen one: well known, with a readable number of links both ways
  var STARTERS = ['herman-melville/moby-dick', 'jane-austen/pride-and-prejudice', 'mary-shelley/frankenstein', 'charlotte-bronte/jane-eyre', 'emily-bronte/wuthering-heights', 'f-scott-fitzgerald/the-great-gatsby', 'charles-dickens/great-expectations', 'charles-dickens/david-copperfield', 'gustave-flaubert/madame-bovary', 'fyodor-dostoevsky/crime-and-punishment', 'leo-tolstoy/anna-karenina', 'louisa-may-alcott/little-women'];
  var plainTitle = function (t) { var s = String(t || '').split(/: | \(/)[0]; if (s.length < 3) s = t; return s.length > 34 ? s.slice(0, 32).replace(/[\s,;-]+$/, '') + '…' : s; };
  P._grShape = function () {
    var v = this.state.xView; if (!v && this._q) v = this._q('view');
    return ALSO[v] || SHAPES.some(function (s) { return s[0] === v; }) ? v : 'rings';
  };
  // the middle of "around a book": the chosen book, or the last one that was
  P._grRoot = function () { var f = this.state.route.focus; if (f && this.books[f]) this._grLast = f; if (!this._grLast) {
    var self = this, L = STARTERS.filter(function (k) { return self.books[k]; }), seen = true; try { seen = !!localStorage.getItem('bj-graph-seen'); localStorage.setItem('bj-graph-seen', '1'); } catch (e) { /* private window */ }
    this._grLast = L[seen ? Math.floor(Math.random() * L.length) : 0] || Object.keys(this.books)[0];
  } return this._grLast; };
  P._grText = function (s) {
    return {
      map: ['Books by genre', 'Neighbours share a genre. Big dots are the books everyone mentions. It never ends: keep dragging.'],
      whole: ['Every book, every mention', 'Bursts are books that mention dozens of others. The specks round the edge aren’t linked to the rest yet.'],
      wheel: ['Genres talking to each other', 'Each line is a mention. Three in four cross from one genre to another.'],
      time: ['Books look back', 'Every arc is a book reaching back to an older one. Early dates are best guesses. The pale books under the line have no year yet.'],
      influence: ['Who gets mentioned, who does the mentioning', 'Higher: mentioned by more books. Further right: mentions more books.']
    }[s];
  };
  P._grInset = function () {
    var el = this._grHost; if (!el) return { l: 0, t: 0, r: 0, b: 0 };
    var R = el.getBoundingClientRect(), s = this._grShape(), sm = R.width < 760, bot = 0, side = 0, q = function (c) { var e = document.querySelector(c); return e ? e.getBoundingClientRect() : null; }, sw = q('.gr-bar'), cd = q('.gr-card'), cp = q('.gr-cap');
    if (cd) { if (sm) bot = R.bottom - cd.top; else side = R.right - cd.left; } else if (sm && cp) bot = R.bottom - cp.top;
    var i = { l: sm ? 8 : 24, t: (sw ? sw.bottom - R.top : 60) + (sm ? 10 : 14), r: side + (sm ? 8 : 24), b: bot + (sm ? 10 : 18) };
    if (s === 'influence') { i.l += sm ? 52 : 74; i.r += sm ? 10 : 70; i.t += sm ? 24 : 48; i.b += sm ? 66 : 92; if (!sm) i.l = Math.max(i.l, 330); }
    if (s === 'wheel') { i.t += 12; i.b += 12; if (sm) { i.l += 4; i.r += 4; } }
    return i;
  };
  P._grRef = function () {
    var self = this;
    return this._grFn || (this._grFn = function (el) {
      if (self._stars) { self._stars.destroy(); self._stars = null; window.__stars = null; }
      self._grHost = el; if (!el) return;
      var books = self.books, B = [], L = [], at = {}, dark = false; try { dark = localStorage.getItem('bj-graph-dark') === '1'; } catch (e) { /* private window */ }
      Object.keys(books).forEach(function (k) { var b = books[k]; at[k] = B.length; B.push({ id: k, short: plainTitle(b.title), year: +b.year || 0, genre: self.xGenreKey(k), quiet: !self._homeOk(k) }); });
      B.forEach(function (x, i) { books[x.id].out.forEach(function (k) { if (at[k] != null) L.push(i, at[k]); }); });
      var f = self.state.route.focus;
      self._stars = window.__stars = new window.BJGraph({
        host: el, data: window.BookJumprGraph, books: B, links: L, dark: dark, reduced: reducedMotion(),
        genres: self.GEN3.map(function (g) { return { key: g.name, name: self.xGenreLabel(g.name), color: g.name === 'MISC' ? '#a8a092' : g.color }; }),
        shape: self._grShape(), root: self._grRoot(), focus: f && books[f] ? f : null,
        inset: function () { return self._grInset(); },
        keepOut: function () { var r = el.getBoundingClientRect(); return [].map.call(document.querySelectorAll('.gr-cap, .gr-tools, .gr-bar, .gr-card'), function (x) { var b = x.getBoundingClientRect(); return [b.left - r.left - 4, b.right - r.left + 4, b.top - r.top - 4, b.bottom - r.top + 4]; }); },
        onPick: function (k) { if (self.state.grFrom && k) { self.grPath(self.state.grFrom, k); return; } if (!k && self.state.grPath) { self.setState({ grPath: null }); self._stars.setPath(null); return; } self.setState({ grPath: null, grFrom: null }); self.mapFocus(k); },
        onOpen: function (k) { self.xOpenBook(k); },
        tip: function (k) { var b = books[k], g = self.xGenreKey(k), e = document.createElement('i'), t = function (s) { e.textContent = s; return e.innerHTML; }, y = self.yearLabel(b.year); return '<b>' + t(b.title) + '</b><span>' + t([b.author, y].filter(Boolean).join(', ')) + '</span><span class="g"><i style="background:' + self.xGenreColor(g) + '"></i>' + t(self.xGenreLabel(g)) + '</span>' + (b.out.length ? '<span class="o">mentions ' + b.out.length + '</span>' : '') + (b.in.length ? '<span class="n">mentioned by ' + b.in.length + '</span>' : ''); }
      });
    });
  };
  P.grPath = function (a, b) { var p = this._stars ? this._stars.pathTo(a, b) : [], self = this; this.setState({ grFrom: null, grPath: { a: a, b: b, ids: p }, xFq: '' }, function () { if (self._stars) self._stars.setPath(p); }); };
  // the chosen book, or the chain between two: beside the graph on wide screens, a card at the foot on phones
  P._grCard = function (sel, sm) {
    var self = this, st = this.state, books = this.books, p = st.grPath, x = function (f) { return h('button', { key: 'x', className: 'bjx-fx gr-x', 'aria-label': 'Close', title: 'Close (Esc)', onClick: f }, '×'); };
    if (p) {
      var close = function () { self.setState({ grPath: null }); if (self._stars) self._stars.setPath(null); };
      var L = p.ids.map(function (id, i) { var nx = p.ids[i + 1]; return h('li', { key: id }, h('button', { onClick: function () { self.setState({ grPath: null }); self.mapFocus(id); if (self._stars) self._stars.setPath(null); } }, h('span', { className: 'cv' }, self.cover(books[id])), h('span', { className: 'tx' }, h('b', null, books[id].title), h('span', null, books[id].author || ''))), nx ? h('i', { className: books[id].out.indexOf(nx) >= 0 ? 'o' : 'n' }, books[id].out.indexOf(nx) >= 0 ? '↓ mentions' : '↑ is mentioned by') : null); });
      return h('aside', { className: 'gr-card path' }, x(close), h('h3', null, p.ids.length ? (p.ids.length - 1) + (p.ids.length === 2 ? ' jump' : ' jumps') : 'No path yet'), p.ids.length ? h('ol', null, L) : h('p', null, 'Nothing links these two books so far.'));
    }
    if (!sel) return null;
    var open = this._linkGo(function () { self.xOpenBook(sel.id); }), v = this._grShape(), from = st.grFrom === sel.id;
    var acts = h('div', { className: 'gr-acts' },
      h('a', { className: 'pill solid', href: '/' + sel.id, onClick: open }, 'Open book'),
      h('button', { className: 'pill' + (from ? ' on' : ''), 'aria-pressed': from ? 'true' : 'false', onClick: function () { self.setState({ grFrom: from ? null : sel.id }, function () { if (!from) { var i = document.querySelector('.gr .atlas-input'); if (i && !sm) i.focus(); } }); } }, from ? 'Now choose a book' : 'Path to another'),
      v === 'rings' ? null : h('button', { className: 'pill', onClick: function () { self.grSet('rings'); } }, 'Put in the middle'));
    var rank = function (a, b) { return books[b].in.length + books[b].out.length - books[a].in.length - books[a].out.length; };
    var list = function (d, t) { var ids = sel[d].filter(function (k) { return books[k]; }).sort(rank); return ids.length ? h('div', { key: d, className: 'gr-list ' + d }, h('h4', null, h('i'), t + ' ' + ids.length + (ids.length === 1 ? ' book' : ' books')), sm ? null : ids.slice(0, 5).map(function (k) { return h('button', { key: k, onMouseEnter: function () { if (self._stars) self._stars.peek(k); }, onMouseLeave: function () { if (self._stars) self._stars.peek(null); }, onClick: function () { self.mapFocus(k); } }, h('span', { className: 'cv' }, self.cover(books[k])), h('span', { className: 'tx' }, h('b', null, books[k].title), h('span', null, books[k].author || ''))); }), !sm && ids.length > 5 ? h('a', { href: '/' + sel.id, onClick: open }, 'All ' + ids.length) : null) : null; };
    return h('aside', { className: 'gr-card' }, x(function () { self.setState({ grFrom: null }); self.mapFocus(null); }),
      h('div', { className: 'gr-hd' }, h('a', { className: 'cv', href: '/' + sel.id, onClick: open, 'aria-label': 'Open ' + sel.title }, this.cover(sel)), h('div', null, h('h3', null, sel.title), h('p', null, [sel.author, this.yearLabel(sel.year)].filter(Boolean).join(', ')))),
      !sm && sel.synopsis ? h('p', { className: 'gr-syn' }, sel.synopsis) : null,
      sm ? h('div', { className: 'gr-both' }, list('out', 'Mentions'), list('in', 'Mentioned by')) : null, acts, sm ? null : list('out', 'Mentions'), sm ? null : list('in', 'Mentioned by'));
  };
  // a well-linked book you haven't just been shown
  P.grSurprise = function () {
    var self = this, last = this._grSeen || (this._grSeen = []), pool = this._grPool || (this._grPool = Object.keys(this.books).filter(function (k) { var b = self.books[k]; return self._homeOk(k) && b.in.length + b.out.length >= 8; }));
    var L = pool.filter(function (k) { return last.indexOf(k) < 0 && k !== self.state.route.focus; }), k = L[Math.floor(Math.random() * L.length)];
    if (!k) return; last.push(k); if (last.length > 30) last.shift();
    if (this.state.grFrom) { this.grPath(this.state.grFrom, k); return; }
    this.setState({ grPath: null }); if (this._stars && this._stars.path) this._stars.setPath(null); this.mapFocus(k);
  };
  P.grSet = function (v) {
    var now = this._grShape(), genres = { map: 1, wheel: 1 };
    if (v === 'map') v = genres[now] ? (now === 'map' ? 'wheel' : 'map') : this._grGenre || 'map';   // choosing Genres again turns it over
    if (genres[v]) this._grGenre = v;
    if (this.state.grPath && v === 'rings') { this.setState({ grPath: null }); if (this._stars) this._stars.setPath(null); }
    this.setState({ xView: v, grMenu: false });
  };
  // Search: what you type, or, before that, somewhere to start.
  P.grSearch = function (from) {
    var self = this, st = this.state, q = st.xFq || '', books = this.books, typed = q.trim(), open = !!st.grFind, vw = st.vw || window.innerWidth;
    var trail = (st.trail || []).map(function (t) { return typeof t === 'string' ? t : t && t.id; }).filter(function (k, i, L) { return books[k] && L.indexOf(k) === i; }).slice(-3).reverse();
    var L = typed ? this.matches(q).slice(0, 7) : open ? trail.concat(STARTERS.filter(function (k) { return books[k] && trail.indexOf(k) < 0; })).slice(0, 5).map(function (k) { return books[k]; }) : [];
    var at = Math.min(st.grAt == null ? (typed ? 0 : -1) : st.grAt, L.length - 1);
    var go = function (id) { self.setState({ xFq: '', grFind: false, grAt: null, grPath: null }); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (from) self.grPath(from.id, id); else self.mapFocus(id); };
    return h('div', { className: 'atlas-q' }, viewIcon('find'),
      h('input', { className: 'atlas-input', type: 'text', autoComplete: 'off', spellCheck: false, placeholder: from ? 'Path from ' + plainTitle(from.title) + ' to…' : vw < 760 ? 'Find a book…' : 'Find a book or author', value: q, 'aria-label': 'Search the network by book or author', role: 'combobox', 'aria-expanded': L.length ? 'true' : 'false',
        onFocus: function () { self.setState({ grFind: true, grMenu: false }); }, onBlur: function () { self.setState({ grFind: false, grAt: null }); },
        onChange: function (e) { self.setState({ xFq: e.target.value, grAt: null, grFind: true }); },
        onKeyDown: function (e) {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (L.length) self.setState({ grAt: (at + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length }); }
          else if (e.key === 'Enter' && L[at]) go(L[at].id);
          else if (e.key === 'Escape') { e.stopPropagation(); if (q) self.setState({ xFq: '', grAt: null }); else e.target.blur(); }
        } }),
      h('kbd', { 'aria-hidden': 'true' }, (/Mac/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl ') + 'K'),
      L.length ? h('div', { className: 'sg-pop atlas-sg' }, typed ? null : h('div', { className: 'gr-try' }, trail.length ? 'Pick up where you were, or try' : 'Try one of these'), L.map(function (x, n) {
        return h('button', { key: x.id, className: n === at ? 'on' : '', tabIndex: -1, onMouseDown: function (e) { e.preventDefault(); go(x.id); }, onMouseEnter: function () { if (at !== n) self.setState({ grAt: n }); } },
          h('span', { className: 'sg-cv' }, self.cover(x)), h('span', { className: 'sg-t' }, h('span', { className: 't' }, x.title), h('span', { className: 'a' }, x.author || '')), x.in.length ? h('span', { className: 's' }, 'in ' + x.in.length + (x.in.length === 1 ? ' book' : ' books')) : null);
      })) : typed && open ? h('div', { className: 'sg-pop atlas-sg' }, h('div', { className: 'gr-try' }, 'No book or author by that name yet')) : null);
  };
  P.graphPage = function (focus) {
    var self = this, sel = focus && this.books[focus] ? this.books[focus] : null, v = this._grShape(), sm = (this.state.vw || window.innerWidth) < 760, m = function () { return self._stars; }, dark = this.state.grDark, t = this._grText(v), card = this._grCard(sel, sm);
    if (dark == null) { try { dark = localStorage.getItem('bj-graph-dark') === '1'; } catch (e) { dark = false; } }
    var from = this.state.grFrom && this.books[this.state.grFrom], mouse = typeof matchMedia !== 'undefined' && !matchMedia('(pointer: coarse)').matches, menu = this.state.grMenu, genre = v === 'map' || v === 'wheel';
    var start = v === 'rings' ? this.books[this._grRoot()] : null, find = function () { var i = document.querySelector('.gr .atlas-input'); if (i) i.focus(); };
    var both = start && start.out.length && start.in.length, books = function (n) { return n + (n === 1 ? ' book' : ' books'); };
    var cap = start ? h('div', { key: 'start', className: 'gr-cap start' }, h('h2', null, plainTitle(start.title)),
      h('p', null, start.out.length ? h('span', null, h('b', { className: 'o' }, 'Red lines'), ' go to the ' + books(start.out.length) + ' it mentions.') : null, both ? ' ' : null, start.in.length ? h('span', null, h('b', { className: 'n' }, 'Blue lines'), ' come from the ' + books(start.in.length) + ' that mention' + (start.in.length === 1 ? 's' : '') + ' it.') : null),
      h('div', { className: 'gr-acts' }, h('button', { className: 'pill solid', onClick: find }, 'Find your own book'), h('button', { className: 'pill', onClick: function () { self.xOpenBook(start.id); } }, 'Open this one'))) :
      h('div', { key: 'cap', className: 'gr-cap', 'aria-live': 'polite' }, h('h2', null, t[0]), h('p', null, t[1]), mouse && !sm ? h('p', { className: 'how' }, 'Scroll or drag to move. ' + (/Mac/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl') + ' + scroll, or pinch, to zoom.') : null);
    var cur = SHAPES.filter(function (s) { return s[0] === (v === 'wheel' ? 'map' : v); })[0] || ['whole', 'Whole network', 'Whole'], other = v === 'map' ? 'wheel' : 'map';
    var bar = h('div', { className: 'gr-bar bjx-fbar' }, this.grSearch(from),
      h('button', { className: 'gr-luck', onClick: function () { self.grSurprise(); }, 'aria-label': 'Surprise me: show a book at random', title: 'Surprise me' }, h('svg', { className: 'ic', 'aria-hidden': 'true' }, h('use', { href: '#i-shuffle' }))),
      h('button', { className: 'gr-view' + (menu ? ' open' : ''), 'aria-haspopup': 'menu', 'aria-expanded': menu ? 'true' : 'false', title: 'Change view', onClick: function () { self.setState({ grMenu: !menu }); }, onKeyDown: function (e) { if (e.key === 'Escape' && menu) { e.stopPropagation(); self.setState({ grMenu: false }); } } }, viewIcon(v), h('span', null, sm ? cur[2] : cur[1]), h('i', { 'aria-hidden': 'true' })),
      genre ? h('button', { className: 'gr-flip', onClick: function () { self.grSet('map'); }, title: v === 'map' ? 'Show as a wheel' : 'Show as a map', 'aria-label': v === 'map' ? 'Show genres as a wheel' : 'Show genres as a map' }, viewIcon(other)) : null,
      menu ? h('div', { className: 'gr-menu', role: 'menu', 'aria-label': 'Change view', onKeyDown: function (e) { var b = [].slice.call(e.currentTarget.querySelectorAll('button')), n = b.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); b[(n + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); } if (e.key === 'Escape') { e.stopPropagation(); self.setState({ grMenu: false }); } } }, SHAPES.map(function (s) {
        var on = s[0] === cur[0]; return h('button', { key: s[0], role: 'menuitemradio', 'aria-checked': on ? 'true' : 'false', className: on ? 'on' : '', 'data-view': s[0], onClick: function () { self.grSet(s[0]); } }, viewIcon(s[0] === 'map' && self._grGenre ? self._grGenre : s[0]), h('span', null, h('b', null, s[1]), h('small', null, s[0] === 'map' && genre ? 'Press again to see it as a ' + (v === 'map' ? 'wheel' : 'map') : s[3])));
      })) : null);
    return h('div', { className: 'bjx-full bjx-stars gr' + (dark ? ' dark' : '') + (card ? ' has-card' : '') },
      h('div', { key: 'map', className: 'gr-map', ref: this._grRef() }),
      menu ? h('div', { className: 'gr-shut', onClick: function () { self.setState({ grMenu: false }); } }) : null, bar,
      card ? null : cap,
      h('div', { className: 'gr-tools' },
        h('button', { onClick: function () { if (m()) m().zoomBy(1.6); }, 'aria-label': 'Zoom in', className: 'z' }, '+'), h('button', { onClick: function () { if (m()) m().zoomBy(1 / 1.6); }, 'aria-label': 'Zoom out', className: 'z' }, '−'),
        h('button', { onClick: function () { if (m()) m().fit(); }, className: 'fit' }, 'Fit'),
        h('button', { 'aria-label': dark ? 'Light background' : 'Dark background', title: dark ? 'Light background' : 'Dark background', 'aria-pressed': dark ? 'true' : 'false', onClick: function () { try { localStorage.setItem('bj-graph-dark', dark ? '0' : '1'); } catch (e) { /* private window */ } self.setState({ grDark: !dark }); if (m()) m().setDark(!dark); } }, '◐')),
      card);
  };

  // The selected book's card on a map view (stars, and the lab views): cover, counts, Open, and a corner × to close.
  P.mapCard = function (sel, o) {
    var self = this, yl = this.yearLabel(sel.year), g = this.xGenreLabel(this.xGenreKey(sel.id));
    o = o || {};
    return h('div', { className: 'bjx-fcard' },
      h('button', { className: 'bjx-fx', 'aria-label': 'Close', title: 'Close (Esc)', onClick: function () { self.mapFocus(null); } }, '×'),
      h('a', { className: 'bjx-fcv', href: '/' + sel.id, 'aria-label': sel.title, onClick: this._linkGo(function () { if (o.open) o.open(sel.id); else self.xOpenBook(sel.id); }) }, this.cover(sel)),
      h('div', { className: 'bjx-fmeta' },
        h('div', { className: 'eyebrow' }, o.eyebrow || (g === 'Unsorted' || g === 'Other' ? 'Selected' : g)),
        h('h3', null, sel.title),
        h('div', { className: 'by' }, self.authorEl(sel.author), sel.author && yl ? '  ·  ' : '', yl || ''),
        h('div', { className: 'cnt' }, h('i', { className: 'dot out' }), 'mentions ' + sel.out.length, h('i', { className: 'dot in' }), 'mentioned by ' + sel.in.length),
        h('div', { className: 'bjx-act' },
          h('button', { className: 'pill solid', onClick: function () { if (o.open) o.open(sel.id); else self.xOpenBook(sel.id); } }, 'Open book →'))));
  };
  // "Search by book or author…" for the map views; picking one selects it (mapFocus).
  P.mapSearch = function (hint, go) {
    var self = this, q = this.state.xFq || '', sugg = q.trim() ? this.matches(q).slice(0, 7) : [], vw = this.state.vw || window.innerWidth;
    var find = function (id) { self.setState({ xFq: '', grPath: null }); if (go) go(id); else self.mapFocus(id); };
    return h('div', { className: 'atlas-q' },
      h('input', { className: 'atlas-input', placeholder: hint ? hint : vw < 340 ? 'Search…' : vw < 430 ? 'Book or author…' : 'Search by book or author…', value: q, 'aria-label': 'Search the map by book or author',
        onChange: function (e) { self.setState({ xFq: e.target.value }); },
        onKeyDown: function (e) { if (e.key === 'Enter' && sugg[0]) find(sugg[0].id); if (e.key === 'Escape') self.setState({ xFq: '' }); } }),
      sugg.length ? h('div', { className: 'sg-pop atlas-sg' }, sugg.map(function (x) {
        return h('button', { key: x.id, onMouseDown: function (e) { e.preventDefault(); find(x.id); } },
          h('span', { className: 'sg-cv' }, self.cover(x)), h('span', { className: 'sg-t' }, h('span', { className: 't' }, x.title), h('span', { className: 'a' }, x.author || '')));
      })) : null);
  };
  P.starMap = function (focus, lk, extra) {
    var self = this, books = this.books, sel = focus && books[focus] ? books[focus] : null;
    var m = function () { return self._stars; };
    var wide = (this.state.vw || window.innerWidth) >= 1000;
    var card = sel && !wide ? this.mapCard(sel) : null;
    return h('div', { className: 'bjx-full bjx-stars' + (wide ? ' has-side' : '') }, h('div', { className: 'bjx-mapcol' },
      h('div', { key: 'map:' + (lk || 'stars'), className: 'bjx-full-map', ref: this._starsRef(lk) }),
      h('div', { className: 'bjx-fbar' },
        this.mapSearch(),
        h('div', { className: 'atlas-zoom' },
          h('button', { onClick: function () { if (m()) m().zoomBy(1 / 1.4); }, 'aria-label': 'Zoom out' }, '−'),
          h('button', { onClick: function () { if (m()) m().zoomBy(1.4); }, 'aria-label': 'Zoom in' }, '+'),
          h('button', { className: 'fit', onClick: function () { if (m()) m().fit(true); } }, 'Fit'))),
      // one quiet line of how-to: what clears a selection, how to zoom (⌘ on Macs, Ctrl elsewhere)
      // (phones: the Influence chart's own captions do this job, and the hint would sit on them)
      lk === 'fame' && typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? null :
      h('div', { className: 'bjx-fkey' }, h('span', { className: 'hint' }, (function () {
        if (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) return sel ? 'Tap empty space to clear · pinch to zoom' : 'Drag to move · pinch to zoom · tap a star';
        var mod = /Mac/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl';
        var zoom = lk === 'wrap' ? 'scroll to travel · ' + mod + ' + scroll or pinch to zoom' : 'scroll or pinch to zoom';
        return sel ? 'Esc to clear · ' + zoom : zoom + ' · click a star';
      })())),
      card, extra || null), wide ? this.mapSide(sel) : null);
  };

  // ---- morphs between the fan and the star map ---------------------------------------------
  var EASE = 'cubic-bezier(.22,.8,.24,1)';
  var box = function (r) { return { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }; };
  var reducedMotion = function () { return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; };
  P._xMorphLayer = function () { var L = document.createElement('div'); L.className = 'bjx-morph'; document.body.appendChild(L); return L; };
  // Where the fan's pills sit on screen (layout boxes: ignores their entrance transform).
  P._xPillSnap = function () {
    var self = this, out = [], shelves = document.querySelector('.sh');
    if (shelves) {   // the book's cover and every linked cover that's on screen
      var sr = shelves.getBoundingClientRect(), cc = shelves.querySelector('.sh-c');
      if (cc) out.push({ id: this._xCur(), r: cc.getBoundingClientRect(), center: true, cover: true, t: '', el: cc });
      [].forEach.call(shelves.querySelectorAll('.sh-b[data-id]'), function (el) {
        var r = el.getBoundingClientRect(), id = el.getAttribute('data-id');
        if (!self.books[id] || r.right < sr.left || r.left > sr.right || r.bottom < 0 || r.top > window.innerHeight) return;
        out.push({ id: id, r: { left: r.left, top: r.top, width: r.width, height: r.height }, cover: true, t: '', el: el });
      });
      return out;
    }
    var fan = document.querySelector('.bjx-fan');
    if (!fan) return out;
    var fr = fan.getBoundingClientRect();
    var at = function (el) { return { left: fr.left + el.offsetLeft, top: fr.top + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }; };
    var c = fan.querySelector('.bjx-center');
    if (c) { var cr0 = at(c); out.push({ id: this._xCur(), r: cr0, center: true, t: c.textContent, el: c, dot: { left: cr0.left + cr0.width / 2 - 6, top: cr0.top + cr0.height / 2 - 6, width: 12, height: 12 } }); }
    [].forEach.call(fan.querySelectorAll('.bjx-pill[data-id]'), function (el) {
      var id = el.getAttribute('data-id');
      if (!id || !self.books[id]) return;
      var r = at(el);
      if (r.top + r.height < 0 || r.top > window.innerHeight) return;
      var t = el.querySelector('.t');
      var gd = el.querySelector('.gdot');   // offsets within the pill: unaffected by its entrance transform
      out.push({ id: id, r: r, t: t ? t.textContent : '', el: el, dot: gd ? { left: r.left + gd.offsetLeft, top: r.top + gd.offsetTop, width: gd.offsetWidth, height: gd.offsetHeight } : null });
    });
    return out;
  };
  // A star's dot on screen, or null when it's off the visible map.
  P._xStarPt = function (m, id) {
    var i = m.idx[id];
    if (i == null) return null;
    var cr = m.canvas.getBoundingClientRect(), x = cr.left + m.sx(m._x ? m._x(i) : m.wx[i]), y = cr.top + m.sy(m._y ? m._y(i) : m.wy[i]), rad = Math.max(3, m._r(i));
    if (x < cr.left - 10 || x > cr.right + 10 || y < cr.top - 10 || y > cr.bottom + 10) return null;
    return { left: x - rad, top: y - rad, width: rad * 2, height: rad * 2 };
  };
  // The flying shape: a copy of the real pill / cover / centre (so it lands as exactly what's
  // underneath, with no swap), or a plain chip when there's no element.
  P._xChip = function (L, it) {
    if (it.el) {
      var cs = getComputedStyle(it.el), cl = it.el.cloneNode(true);
      cl.removeAttribute('data-vtn'); cl.removeAttribute('data-id');
      cl.classList.add('bjx-mclone');
      cl.style.cssText += ';position:fixed;margin:0;animation:none;transition:none;transform:none;opacity:1;visibility:visible;view-transition-name:none;overflow:hidden;box-sizing:border-box;';
      L.appendChild(cl);
      it.look = { radius: cs.borderRadius, bg: cs.backgroundColor, border: cs.borderTopWidth };
      return cl;
    }
    var e = document.createElement('i');
    e.className = 'bjx-mchip' + (it.center ? ' c' : '') + (it.cover ? ' cvr' : '');
    e.textContent = it.t || '';
    L.appendChild(e);
    return e;
  };
  P._xSwapRoute = function (route, hash) {
    var self = this;
    this._pushTrail(route);
    window.ReactDOM.flushSync(function () { self.setState({ route: route, q: '', suggestFor: null, xHover: null, xPathOpen: false, xPathTo: null, xPathQ: '' }); });
    this._silent = true;
    this._setHash(hash);
    setTimeout(function () { self._silent = false; }, 0);
    window.scrollTo(0, 0);
  };

  // Book → map: each pill flies to its star and shrinks into the dot while the map fades in around it.
  // A genre-colour dot in the morph layer (the star, on its way to / from its pill's dot).
  P._xDot = function (L, col) {
    var d = document.createElement('i');
    d.className = 'bjx-mdot'; d.style.background = col;
    L.appendChild(d);
    return d;
  };
  // The pill clipped to a circle around its dot: radius 0 = only the dot, full = the whole pill.
  var dotClip = function (it, rad) {
    var ox = it.dot.left + it.dot.width / 2 - it.r.left, oy = it.dot.top + it.dot.height / 2 - it.r.top;
    return 'circle(' + rad.toFixed(1) + 'px at ' + ox.toFixed(1) + 'px ' + oy.toFixed(1) + 'px)';
  };
  var fullR = function (it) {
    var ox = it.dot.left + it.dot.width / 2 - it.r.left, oy = it.dot.top + it.dot.height / 2 - it.r.top;
    return Math.hypot(Math.max(ox, it.r.width - ox), Math.max(oy, it.r.height - oy)) + 3;
  };
  var centreOf = function (b) { return { left: b.left + b.width / 2, top: b.top + b.height / 2, width: 0, height: 0 }; };
  P.xZoomOut = function (id) {
    id = id || this._xCur();
    if (!id || !this.books[id]) return;
    var self = this, route = { page: 'network', focus: id }, hash = '#/network/' + id;
    if (!this._xMapReady()) { this.navigate(route, hash); return; }   // map still loading: just go there
    if (this.state.xView) this.setState({ xView: null });   // zooming out lands on the Network view
    if (reducedMotion() || document.hidden || !window.ReactDOM || !document.querySelector('.bjx-fan, .sh') || this._xMorphing) { this.navigate(route, hash); return; }
    var items = this._xPillSnap(), L = this._xMorphLayer();
    // the fan's lines fade out instead of vanishing
    var svg0 = document.querySelector('.bjx-fan > svg, .sh > svg.sh-trails');
    if (svg0) {
      var sr0 = svg0.getBoundingClientRect(), sc = svg0.cloneNode(true);
      sc.setAttribute('class', (svg0.getAttribute('class') || '') + ' bjx-mlines');
      Object.assign(sc.style, box(sr0), { position: 'fixed' });
      L.appendChild(sc);
      sc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
    }
    var chips = items.map(function (it) { var c = self._xChip(L, it); Object.assign(c.style, box(it.r)); return c; });
    var dots = items.map(function (it) { return it.dot ? self._xDot(L, self.xGenreColor(self.xGenreKey(it.id))) : null; });
    this._xMorphing = true;
    this._xSwapRoute(route, hash);
    var m = this._stars;
    if (!m) { L.remove(); this._xMorphing = false; return; }
    if (m.focus < 0 || m.keys[m.focus] !== id) m.setFocus(id, false);
    (m.setShape ? m.host : m.canvas).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, delay: 220, easing: EASE, fill: 'backwards' });
    var chrome = document.querySelectorAll('.bjx-stars .bjx-fbar, .bjx-stars .lab-switch, .bjx-stars .bjx-fkey, .bjx-stars .bjx-fcard, .gr-bar, .gr-cap, .gr-tools, .gr-luck, .gr-card');
    [].forEach.call(chrome, function (el) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 560, fill: 'backwards' }); });
    var SH = 260, D = 640, last = 0;
    items.forEach(function (it, j) {
      var to = self._xStarPt(m, it.id), c = chips[j], col = self.xGenreColor(self.xGenreKey(it.id)), dl = Math.min(j, 24) * 9;
      last = Math.max(last, dl);
      if (!it.dot) {   // covers (phone shelves): the old shape morph
        var lk = it.look || {};
        if (!to) { c.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.7)' }], { duration: 280, fill: 'forwards' }); return; }
        [].forEach.call(c.children, function (k) { k.animate([{ opacity: 1 }, { opacity: 0, offset: 0.3 }, { opacity: 0 }], { duration: D, delay: dl, fill: 'forwards' }); });
        c.animate([Object.assign({ borderRadius: lk.radius || '4px', backgroundColor: lk.bg || col }, box(it.r)), Object.assign({ borderRadius: '50%', backgroundColor: col }, box(to))],
          { duration: D, delay: dl, easing: EASE, fill: 'forwards' });
        return;
      }
      // 1) the pill folds into its dot, 2) the dot flies to its star
      var d = dots[j];
      Object.assign(d.style, box(it.dot));
      if (it.center) d.style.opacity = '0';
      c.animate([{ clipPath: dotClip(it, fullR(it)) }, { clipPath: dotClip(it, 0) }], { duration: SH, delay: dl * 0.5, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
      if (it.center) d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: SH * 0.6, fill: 'forwards' });
      d.animate([box(it.dot), to ? box(to) : centreOf(it.dot)], { duration: D, delay: SH + dl, easing: EASE, fill: 'forwards' });
      if (!to) d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: SH + dl, fill: 'forwards' });
    });
    setTimeout(function () {
      self._xMorphing = false;
      L.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = function () { L.remove(); };
    }, SH + D + last + 40);
  };

  // Map → book: each star flies to its pill's genre dot and the pill grows out of it; the book you
  // opened lands in the middle and its pill grows from there. Then the fan's lines fade in.
  P.xOpenBook = function (id) {
    if (!id || !this.books[id]) return;
    var self = this, m = this._stars, route = { page: 'book', id: id }, hash = '#/' + id;
    if (reducedMotion() || document.hidden || !m || !window.ReactDOM || this._xMorphing) { this.goBook(id); return; }
    var b = this.books[id], pts = {};
    [id].concat(b.out, b.in).forEach(function (k) { if (!pts[k]) { var p = self._xStarPt(m, k); if (p) pts[k] = p; } });
    var L = this._xMorphLayer(), cr = m.canvas.getBoundingClientRect(), snap = document.createElement('canvas');
    snap.width = m.canvas.width; snap.height = m.canvas.height;
    snap.getContext('2d').drawImage(m.snap ? m.snap() : m.canvas, 0, 0);
    snap.className = 'bjx-msnap';
    Object.assign(snap.style, box(cr));
    L.appendChild(snap);
    this._xMorphing = true;
    this._pushTrail(route);
    window.ReactDOM.flushSync(function () { self.setState({ route: route, xArriving: true, xGenre: null, q: '', suggestFor: null, xHover: null, xPathOpen: false, xFq: '' }); });
    this._silent = true; this._setHash(hash); setTimeout(function () { self._silent = false; }, 0);
    window.scrollTo(0, 0);
    var items = this._xPillSnap(), D = 620, GROW = 340, last = 0;
    snap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 560, delay: 120, easing: 'ease-out', fill: 'forwards' });
    var chips = items.map(function (it) { var c = self._xChip(L, it); Object.assign(c.style, box(it.r)); return c; });
    items.forEach(function (it, j) {
      var c = chips[j], from = pts[it.id], col = self.xGenreColor(self.xGenreKey(it.id)), lk = it.look || {}, dl = Math.min(j, 24) * 9;
      last = Math.max(last, dl);
      if (!it.dot) {   // covers (phone shelves): the shape morph
        if (!from) { c.animate([{ opacity: 0, transform: 'scale(.85)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: 280, easing: EASE, fill: 'both' }); return; }
        [].forEach.call(c.children, function (k) { k.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: D, delay: dl, fill: 'both' }); });
        c.animate([Object.assign({ borderRadius: '50%', backgroundColor: col }, box(from)), Object.assign({ borderRadius: lk.radius || '4px', backgroundColor: lk.bg || col }, box(it.r))],
          { duration: D, delay: dl, easing: EASE, fill: 'both' });
        return;
      }
      // the star flies to the dot; the pill grows out of it
      var d = self._xDot(L, col);
      d.animate([from ? box(from) : centreOf(it.dot), box(it.dot)], { duration: from ? D : 260, delay: from ? dl : 260 + dl, easing: EASE, fill: 'both' });
      var at = (from ? D : 520) + dl - 60;
      c.animate([{ clipPath: dotClip(it, 0) }, { clipPath: dotClip(it, fullR(it)) }], { duration: GROW, delay: at, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' });
      if (it.center) d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: at + 120, fill: 'forwards' });
    });
    setTimeout(function () {
      self._xMorphing = false;
      self.setState({ xArriving: false, xLanded: id });   // 'landed': pills stay put, the lines just fade in
      requestAnimationFrame(function () { L.remove(); });
    }, D + GROW + last + 40);
  };

  // ---- page ------------------------------------------------------------------------------
  // Explorer+: genre chips over the fan — a legend of what's here, and a filter for big fans.
  P.explorerGenres = function (b) {
    var self = this, st = this.state, gs = this.xGenres(b);
    if (gs.length < 2) return null;
    var chip = function (g, label, n, on) {
      return h('button', { key: g || 'all', className: 'bjx-gchip' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false',
        onClick: function () { self.setState({ xGenre: g, xAll: null, xHover: null }); } },
        g ? h('i', { className: 'sw', style: { background: self.xGenreColor(g) } }) : null, label, n != null ? h('span', { className: 'n' }, n) : null);
    };
    var kids = [chip(null, 'All', b.out.length + b.in.filter(function (x) { return b.out.indexOf(x) === -1; }).length, !st.xGenre)];
    gs.slice(0, 7).forEach(function (x) { kids.push(chip(x.g, self.xGenreLabel(x.g), x.n, st.xGenre === x.g)); });
    if (st.xGenre && !gs.slice(0, 7).some(function (x) { return x.g === st.xGenre; })) kids.push(chip(st.xGenre, self.xGenreLabel(st.xGenre), null, true));
    return h('div', { className: 'bjx-genres', role: 'group', 'aria-label': 'Filter by genre' }, kids);
  };

  P.explorer = function (focus) {
    var b = focus && this.books[focus], plus = this._xLive();
    var full = plus && this.state.xFull ? this.explorerFull() : null;
    if (!b) return plus ? h(React.Fragment, null, this.explorerEntry(), full) : this.explorerEntry();
    var vw = this.state.vw || window.innerWidth, vh = window.innerHeight;
    var wide = vw >= 1000, W = wide ? vw - 400 - 64 : vw - 32;
    var availH = vh - 56 - 90 - (plus ? 44 : 0);
    return h('div', { className: 'bjx-page' + (wide ? ' wide' : '') + (plus ? ' bjx-plus' : '') },
      h('div', { className: 'bjx-main' },
        h('div', { className: 'bjx-top' },
          h('button', { className: 'bjx-back', onClick: this._setHash.bind(this, '#/network') }, '← All starting points'),
          this.explorerTrail(b.id)),
        plus ? this.explorerGenres(b) : null,
        h('div', { className: 'bjx-stage' }, this.explorerFan(b, Math.max(300, W), availH)),
        h('div', { className: 'bjx-legend' }, h('span', null, h('i', { className: 'ln in' }), 'mentioned by'), h('span', null, h('i', { className: 'ln out' }), 'mentions'), h('span', null, h('i', { className: 'ln both' }), 'mention each other'), h('span', { className: 'cnt' }, '+12 = books one more jump away'))),
      this.explorerPanel(b), full);
  };

  window.__BJ.explorerReady = true;
})();
