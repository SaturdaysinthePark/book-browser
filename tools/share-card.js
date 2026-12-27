// The link-preview cards (1200×630), drawn inside the running site so they use its real covers, type and colours.
// tools/render-og.mjs loads the site, adds this file, and calls BJCard.site(), BJCard.book(id) or BJCard.author(slug) for each picture.
(function () {
  // the running app: catch it the next time it renders
  var P = window.__BJ.P, app, was = P.renderVals; P.renderVals = function () { app = this; return was.apply(this, arguments); };
  window.dispatchEvent(new Event('resize')); window.BJCardReady = function () { return !!(app && app.books && app.all); };
  var h = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
  var css = document.createElement('style');
  css.textContent = `
  #card{position:fixed;inset:0;z-index:99999;width:1200px;height:630px;overflow:hidden;background:#f7f5f0;color:#141414;font-family:Cabin,sans-serif;}
  body>:not(#card):not(svg){visibility:hidden !important;}   /* nothing of the page itself may show through */
  *{view-transition-name:none !important;}::view-transition{display:none !important;}   /* a view transition draws the header above everything */
  #card *{animation:none !important;transition:none !important;}
  #card .bk{position:absolute;border-radius:3px;box-shadow:0 2px 4px rgba(20,16,8,.3),0 10px 22px rgba(20,16,8,.2);}
  #card .bk .cv-in{box-shadow:none;}#card .bk .cv-in::before{opacity:.45;}#card .bk .cv-b::before{opacity:.42;}#card .bk .cv-b::after{opacity:.3;}
  #card svg.tr{position:absolute;inset:0;width:1200px;height:630px;}
  #card .logo{position:absolute;display:flex;align-items:center;gap:13px;font:400 46px/1 'Instrument Serif',serif;white-space:nowrap;}
  #card .t{font-family:'Instrument Serif',serif;letter-spacing:-.012em;}
  #card .pen{position:absolute;overflow:visible;fill:none;stroke:#a8432a;stroke-linecap:round;}`;
  document.head.appendChild(css);
  var card = document.createElement('div'); card.id = 'card'; document.body.appendChild(card);
  var logo = function (x, y, s) { return '<div class="logo" style="left:' + x + 'px;top:' + y + 'px;transform:scale(' + (s || 1) + ');transform-origin:0 0"><svg width="48" height="46" viewBox="1 2 62 60"><path d="M15 16 C20 2 44 2 49 16" fill="none" stroke="#141414" stroke-width="3" stroke-dasharray="4.6 4.9"/><use href="#i-logo" x="1" y="2" width="62" height="60"/></svg>BookJumpr.com</div>'; };
  // quieter print than on the site: at this size the flecks only add noise (and file size)
  var book = function (id, x, y, w, lit) { var b = app.books[id]; return '<div class="bk" style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;--lit:' + (lit === 0 ? 0 : 1) + '">' + app.coverHTML(b) + '</div>'; };
  var dots = function (f, n) { var s = ''; for (var k = 0; k <= n; k++) { var p = f(k / n); s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.6"/>'; } return s; };
  var pen = function (x, y, w) { return '<svg class="pen" style="left:' + x + 'px;top:' + y + 'px" width="' + w + '" height="20" viewBox="0 0 200 17" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" stroke-width="5" d="M3 8 C52 3 121 2 197 6 C150 7 98 10 60 14"/></svg>'; };

  // the site: its wall, one book lit and the book it mentions, and the line
  var site = function () {
    var L = ['homer/iliad', 'mary-shelley/frankenstein', 'jane-austen/pride-and-prejudice', 'charles-dickens/oliver-twist', 'leo-tolstoy/war-and-peace', 'bram-stoker/dracula', 'miguel-de-cervantes/don-quixote', 'herman-melville/moby-dick', 'charlotte-bronte/jane-eyre',
      'j-d-salinger/the-catcher-in-the-rye', 'william-shakespeare/hamlet', 'emily-bronte/wuthering-heights', 'james-joyce/ulysses', 'dante-alighieri/the-divine-comedy', 'f-scott-fitzgerald/the-great-gatsby', 'lewis-carroll/alice-s-adventures-in-wonderland', 'louisa-may-alcott/little-women', 'homer/the-odyssey', 'george-eliot/middlemarch', 'daniel-defoe/robinson-crusoe', 'henry-david-thoreau/walden', 'fyodor-dostoevsky/crime-and-punishment', 'gustave-flaubert/madame-bovary', 'jonathan-swift/gulliver-s-travels'].filter(function (k) { return app.books[k]; });
    var A = 'stephen-chbosky/the-perks-of-being-a-wallflower', B = 'j-d-salinger/the-catcher-in-the-rye'; L = L.filter(function (k) { return k !== B; });
    var w = 138, step = 156, up = w * 1.6 + 18, s = '', n = 0, X = [-46, 110, 952, 1108];
    X.forEach(function (x, c) { var y0 = c === 1 ? -14 : c === 2 ? -78 : c ? -190 : -130; for (var r = 0; r < 4; r++) { var y = y0 + r * up; if (y > 630) break; var id = c === 1 && r === 1 ? A : c === 2 && r === 1 ? B : L[n++]; s += book(id, x, y, w, id === A || id === B ? 1 : 0); } });
    var p0 = [262, 300], p1 = [938, 236], f = function (u) { var a = 1 - u, q = [580, -150]; return [a * a * p0[0] + 2 * a * u * q[0] + u * u * p1[0], a * a * p0[1] + 2 * a * u * q[1] + u * u * p1[1]]; };
    card.innerHTML = '<svg class="tr">' + dots(f, 52) + '</svg>' + s + '<svg style="position:absolute;left:541px;top:166px" width="118" height="114" viewBox="1 2 62 60"><path d="M15 16 C20 2 44 2 49 16" fill="none" stroke="#141414" stroke-width="3" stroke-dasharray="4.6 4.9"/><use href="#i-logo" x="1" y="2" width="62" height="60"/></svg>' +
      '<div class="t" style="position:absolute;left:264px;width:672px;top:296px;text-align:center;font-size:158px;line-height:1">BookJumpr</div>' +
      '<div class="t" style="position:absolute;left:264px;width:672px;top:488px;text-align:center;font-size:50px;line-height:1.1;white-space:nowrap">Every book is a door to <span id="mb">more books.</span></div>';
    var m = card.querySelector('#mb').getBoundingClientRect(), o = card.getBoundingClientRect(); card.insertAdjacentHTML('beforeend', pen(m.left - o.left - 4, 545, m.width + 4));
  };

  // one book, as a path read left to right: the best known books that mention it ("Mentioned by…") flow in along dashed
  // lines that curve together and run straight into its cover; one line leaves it and splits to the best known books it
  // mentions ("Mentions…"). Up to four each side, "…and N more" under a side that has more. A book that only mentions,
  // or is only mentioned, gets just that half, centred. The title and author sit across the top.
  var one = function (id) {
    var b = app.books[id], B = app.books;
    var uniq = function (list) { var seen = {}; return list.filter(function (k) { if (seen[k] || !B[k] || k === id) return false; seen[k] = 1; return true; }); };
    var ins = uniq(b.in), outs = uniq(b.out);
    // the best known, each title once, none of the books kept off the home page, and never the same book on both sides
    var pick = function (list, not) { var names = {}; return list.filter(function (k) { return app._homeOk(k) && not.indexOf(k) < 0; }).sort(function (x, y) { return B[y].in.length - B[x].in.length || (x < y ? -1 : 1); }).filter(function (k) { var t = B[k].title.toLowerCase(); if (names[t]) return false; names[t] = 1; return true; }).slice(0, 4); };
    var L = pick(ins, []), R = pick(outs, L);
    var w = 92, hh = w * 1.6, gx = 12, gy = 14, gw = 2 * w + gx, cw = 196, ch = cw * 1.6, cy = 214, mid = cy + ch / 2, span = 186;
    // where things go: the full path is centred on the cover; a half path is centred as a whole
    var x0 = (1200 - (gw + span + cw)) / 2, cx = L.length && R.length ? 502 : L.length ? x0 + gw + span : x0;
    var lx = cx - span - gw, rx = cx + cw + span, s = '', tr = '';
    var rowsY = function (n) { var rows = Math.ceil(n / 2), H = rows * hh + (rows - 1) * gy, y0 = mid - H / 2, o = []; for (var r = 0; r < rows; r++) o.push(y0 + r * (hh + gy) + hh / 2); return o; };
    var place = function (list, x0) { var rows = Math.ceil(list.length / 2), H = rows * hh + (rows - 1) * gy, y0 = mid - H / 2;
      list.forEach(function (k, i) { var r = Math.floor(i / 2), alone = i === list.length - 1 && list.length % 2; s += book(k, x0 + (alone ? (w + gx) / 2 : (i % 2) * (w + gx)), y0 + r * (hh + gy), w, 1); }); };
    var dash = 'fill="none" stroke="#141414" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="9 7"';
    var chev = function (x, y) { return '<path d="M-11 -10 L0 0 L-11 10" fill="none" stroke="#141414" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"/>'; };
    var P = function (d) { return '<path ' + dash + ' d="' + d.replace(/-?\d+\.\d+/g, function (n) { return (+n).toFixed(1); }) + '"/>'; };
    if (L.length) {   // in: each row runs straight a little, curves to the middle; the merged line runs straight into the cover
      place(L, lx); var e = lx + gw + 14, a = e + 14, bL = cx - 14, m = e + (bL - e) * 0.62;
      rowsY(L.length).forEach(function (y) { tr += P('M' + e + ' ' + y + ' L' + a + ' ' + y + ' C' + (a + (m - a) * 0.55) + ' ' + y + ' ' + (a + (m - a) * 0.45) + ' ' + mid + ' ' + m + ' ' + mid + ' L' + bL + ' ' + mid); });
      tr += chev(bL, mid);
    }
    if (R.length) {   // out: one line leaves the cover, splits early, each branch curves out and straightens before its arrow
      place(R, rx); var bR = cx + cw + 14, m2 = bR + 22, re = rx - 14, z = re - 30;
      rowsY(R.length).forEach(function (y) { tr += P('M' + bR + ' ' + mid + ' L' + m2 + ' ' + mid + ' C' + (m2 + (z - m2) * 0.55) + ' ' + mid + ' ' + (m2 + (z - m2) * 0.45) + ' ' + y + ' ' + z + ' ' + y + ' L' + re + ' ' + y) + chev(re, y); });
    }
    s += book(id, cx, cy, cw, 1);
    var half = function (n) { var rows = Math.ceil(n / 2); return (rows * hh + (rows - 1) * gy) / 2; };   // each side's labels hug its own covers
    var lab = function (x, y, txt) { return txt ? '<div style="position:absolute;left:' + (x - 60) + 'px;top:' + y + 'px;width:' + (gw + 120) + 'px;text-align:center;white-space:nowrap;font:600 21px/1.2 Cabin,sans-serif;color:#a8432a">' + txt + '</div>' : ''; };
    var more = function (shown, total) { return total > shown ? '…and ' + (total - shown) + ' more' : ''; };
    var by = b.author && b.author !== 'Anonymous' ? 'by ' + b.author : '';
    card.dataset.path = '1';
    card.innerHTML = '<svg class="tr">' + tr + '</svg>' + s + logo(44, 36, 0.62) +
      '<div id="cw" style="position:absolute;left:250px;width:700px;top:60px;height:106px;display:flex;align-items:center;justify-content:center"><div class="t" id="ct" style="line-height:1;white-space:nowrap">' + h(b.title) + '</div></div>' +
      (by ? '<div style="position:absolute;left:0;width:1200px;top:160px;text-align:center;font:400 25px/1.2 Cabin,sans-serif;opacity:.75;white-space:nowrap">' + h(by) + '</div>' : '') +
      (L.length ? lab(lx, mid - half(L.length) - 36, 'Mentioned by…') + lab(lx, mid + half(L.length) + 12, more(L.length, ins.length)) : '') +
      (R.length ? lab(rx, mid - half(R.length) - 36, 'Mentions…') + lab(rx, mid + half(R.length) + 12, more(R.length, outs.length)) : '');
    // the title: as large as fits on one line, then without its subtitle, then shortened
    var t = document.getElementById('ct'), box = document.getElementById('cw'), z = 78, name = b.title;
    var fits = function () { t.style.fontSize = z + 'px'; return t.scrollWidth <= box.clientWidth; };
    while (!fits() && z > 46) z -= 3;
    if (!fits()) { name = name.split(/: /)[0]; t.textContent = name; z = 78; while (!fits() && z > 46) z -= 3; }
    while (!fits() && name.length > 12) { name = name.replace(/\s+\S*$/, ''); t.textContent = name + '…'; }
  };
  // one author: the name, and up to eight of their books in order of publication — the best known, and always the first
  var author = function (slug) {
    card.dataset.path = '';
    var B = app.all.filter(function (b) { return b.id.split('/')[0] === slug && app._homeOk(b.id); }), agg = app.authorAgg(slug), n = app.all.filter(function (b) { return b.id.split('/')[0] === slug; }).length, s = '';
    if (!B.length) return false;      // all kept off the home page: no card
    var when = function (x, y) { return (x.year || 9999) - (y.year || 9999) || ((x.pub || '99') < (y.pub || '99') ? -1 : (x.pub || '99') > (y.pub || '99') ? 1 : x.id < y.id ? -1 : 1); };
    var first = B.slice().sort(when)[0], L = B.slice().sort(function (x, y) { return (y === first) - (x === first) || y.in.length - x.in.length || y.out.length - x.out.length || (x.id < y.id ? -1 : 1); }).slice(0, 8).sort(when), k = L.length;
    var cols = k < 4 ? k : k === 4 ? 2 : k < 7 ? 3 : 4, rows = Math.ceil(k / cols), w = [0, 280, 225, 184][k] || (cols === 4 ? 148 : 156), gx = 16, gy = 20, W = cols * w + (cols - 1) * gx, H = rows * w * 1.6 + (rows - 1) * gy, X = 1200 - 48 - W, Y = (630 - H) / 2;
    L.forEach(function (b, i) { var r = Math.floor(i / cols), left = Math.min(cols, k - r * cols); s += book(b.id, X + (i % cols) * (w + gx) + (cols - left) * (w + gx) / 2, Y + r * (w * 1.6 + gy), w, 1); });
    var i = agg.in.total, o = agg.out.total, red = i >= o && i ? 'Mentioned ' + (i === 1 ? 'once' : i === 2 ? 'twice' : i + ' times') + ' in other books' : o ? 'Mentions ' + o + ' other book' + (o === 1 ? '' : 's') : '';
    card.innerHTML = s + logo(52, 50) + '<div id="cw" style="position:absolute;left:52px;top:140px;width:' + (X - 52 - 40) + 'px;height:430px;display:flex;flex-direction:column;justify-content:center"><div class="t" id="ct" style="line-height:.98;text-wrap:balance">' + h(B[0].author) + '</div><div style="font:400 30px/1.2 Cabin,sans-serif;margin-top:18px;opacity:.78">' + n + ' books</div>' + (red ? '<div style="font:600 30px/1.25 Cabin,sans-serif;margin-top:12px;color:#a8432a;text-wrap:balance">' + red + '</div>' : '') + '</div>';
    var t = document.getElementById('ct'), box = document.getElementById('cw'), z = 104, fits = function () { t.style.fontSize = z + 'px'; return t.offsetHeight <= z * 3.2 && t.scrollWidth <= box.clientWidth && box.scrollHeight <= box.clientHeight; };
    while (!fits() && z > 38) z -= 3;
  };
  // anything that would look wrong: a title that's cut, covers without words, something off the card
  var check = function () {
    var t = document.getElementById('ct'), box = document.getElementById('cw'); if (!t || !t.textContent.trim()) return 'no title';
    if (t.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1) return 'title does not fit';
    var bad = ''; [].forEach.call(card.querySelectorAll('.bk'), function (b) { var r = b.getBoundingClientRect(), m = [].filter.call(b.querySelectorAll('.cv-lg,.cv-md'), function (e) { return getComputedStyle(e).display !== 'none'; }); if (r.left < 0 || r.right > 1200 || r.top < 0 || r.bottom > 630) bad = 'cover off the card'; if (m.length !== 1) bad = 'cover without a title'; if (card.dataset.path ? r.top < box.getBoundingClientRect().bottom : r.left < box.getBoundingClientRect().right) bad = 'cover on the title'; });
    return bad;
  };
  window.BJCard = { books: function () { return app.books; }, site: site, book: one, author: author, check: check };
})();
