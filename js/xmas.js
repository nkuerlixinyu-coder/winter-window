/* ==========================================================================
   圣诞节那天 — the surprise at the end of the nineteen days.
   On Christmas Day the opening screen is a present. She opens it, and a short
   film plays: 这一年的我们, month by month, one or two photos each, the music
   box playing along. It ends where it started (the very first photo), then all
   of the photos fall into place as a tree, the star on top lights, and if you
   wrote where the real present is hidden (content.js xmas.real), it says so.
   If she has the page open on Christmas Eve at midnight, it counts down first.
   It can be watched again: from the last door of the advent calendar, and from
   the promise (约).
   ========================================================================== */
(function () {
  const C = window.CONTENT || {}, X = C.xmas || {};
  const M = window.MEMORIES || { items: [], places: [] };
  const Xm = (window.Xmas = { open: false });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const MONTH = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const play = (n, ...a) => { const A = window.AudioFX; A && A[n] && A[n](...a); };

  let root, cv, ctx, W = 0, H = 0, dpr = 1, layers = [], front = 0, cap, mon, ttl, endEl, bar, skipBtn, pauseEl, boxEl, burst;
  let steps = [], si = -1, st = 0, total = 0, elapsed = 0, stage = '', paused = false, running = false;
  let flakes = [], tiles = [], tileImgs = new Map(), treeT = 0, starAt = 0, hoverTile = -1, G = null, voice = null;
  const year = () => new Date().getFullYear();

  /* ---------- which day ---------- */
  const giftYear = () => { const g = /^(\d{4})/.exec(C.gift || ''); return g ? +g[1] : 0; };
  Xm.isDay = () => { const n = new Date(); return X.on !== false && n.getMonth() === 11 && n.getDate() === 25 && n.getFullYear() >= giftYear(); };
  Xm.seen = (y = year()) => !!(U.store.get('xmasSeen', {}) || {})[y];
  Xm.ever = () => Object.keys(U.store.get('xmasSeen', {}) || {}).length > 0;
  // the days after, until the year is out: a present she has not opened yet keeps waiting for her
  Xm.late = () => { const n = new Date(); return X.on !== false && n.getMonth() === 11 && n.getDate() > 25 && n.getFullYear() >= giftYear(); };
  // on Christmas Day (or later that week), until she has opened it
  Xm.giftToday = () => (Xm.isDay() || Xm.late()) && !Xm.seen() && (M.items || []).length > 0;
  function markSeen() { const s = U.store.get('xmasSeen', {}) || {}; s[year()] = true; U.store.set('xmasSeen', s); }

  /* ---------- the film: which photos ---------- */
  const score = (x) => (x.star ? 2 : 0) + (x.kind === 'live' ? 0.3 : 0) - Math.abs((x.lum || 0.45) - 0.48) * 2;
  function best(arr, n) {
    const sorted = arr.slice().sort((a, b) => score(b) - score(a));
    const day = (x) => x.t.slice(0, 10), out = [];
    // a second photo from another day if there is one, so a month is not two of the same moment
    for (const x of sorted) if (out.length < n && !out.some((o) => day(o) === day(x))) out.push(x);
    for (const x of sorted) if (out.length < n && !out.includes(x)) out.push(x);
    return out.sort((a, b) => a.ts - b.ts);
  }
  const cityOf = (x) => { const p = x && x.place >= 0 ? (M.places || [])[x.place] : null; return p ? p.city || p.name || '' : ''; };
  const placeOf = (x) => { const p = x && x.place >= 0 ? (M.places || [])[x.place] : null; return p ? p.name || p.city || '' : ''; };
  function monthLine(key, arr) {
    if (X.months && X.months[key]) return U.fill(X.months[key]);
    const n = new Map();
    arr.forEach((x) => { const c = cityOf(x); if (c) n.set(c, (n.get(c) || 0) + 1); });
    const top = [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map((e) => e[0]);
    return `${top.map(esc).join(' · ')}${top.length ? ' · ' : ''}${arr.length} 张`;
  }
  function plan() {
    const all = (M.items || []).filter((x) => x.kind !== 'video' && x.thumb && x.t && !x.guessed).sort((a, b) => a.ts - b.ts);
    const now = Date.now();
    let list = all.filter((x) => x.ts > now - 365 * 86400000 && x.ts <= now + 86400000);
    if (list.length < 12) list = all;
    const by = new Map();
    list.forEach((x) => { const k = x.t.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(x); });
    const out = [];
    const first = list[0], last = list[list.length - 1];
    const ft = first && U.parseT(first.t), lt = last && U.parseT(last.t);
    out.push({ kind: 'title', dur: 3.4, sub: ft && lt ? `${ft.y}.${ft.mo} — ${lt.y}.${lt.mo}` : '' });
    by.forEach((arr, k) => {
      out.push({ kind: 'month', dur: 1.7, m: +k.slice(5, 7), y: +k.slice(0, 4), sub: monthLine(k, arr) });
      best(arr, arr.length >= 10 ? 2 : 1).forEach((it) => out.push({ kind: 'photo', dur: 2.6, it }));
    });
    // and back to where it all started
    if (all.length) out.push({ kind: 'photo', dur: 3.8, it: all[0], again: true });
    return out;
  }

  /* ---------- the overlay ---------- */
  function build() {
    root = U.el('div', 'xm');
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', U.fill(X.title || '这一年的我们'));
    root.innerHTML = `
      <div class="xm__ph"><img class="bg" alt=""><img class="fg" alt=""></div>
      <div class="xm__ph"><img class="bg" alt=""><img class="fg" alt=""></div>
      <canvas class="xm__cv" aria-hidden="true"></canvas>
      <div class="xm__title"><h2></h2><p></p></div>
      <div class="xm__month"><b></b><small></small></div>
      <p class="xm__cap"></p>
      <div class="xm__box">
        <button class="gift g--ivory xm-gift" data-cursor="btn" aria-label="拆开"><span class="gift__lid"></span><span class="gift__box"></span><span class="gift__bow"><i></i><i></i></span></button>
        <p class="xm__boxhint"></p>
      </div>
      <div class="xm__burst"></div>
      <div class="xm__end"></div>
      <button class="xm__skip" data-cursor="btn"></button>
      <span class="xm__pause" aria-hidden="true"><i></i><i></i></span>
      <div class="xm__bar"><i></i></div>`;
    document.body.appendChild(root);
    layers = U.$$('.xm__ph', root);
    cv = root.querySelector('.xm__cv'); ctx = cv.getContext('2d');
    cap = root.querySelector('.xm__cap'); mon = root.querySelector('.xm__month'); ttl = root.querySelector('.xm__title');
    endEl = root.querySelector('.xm__end'); bar = root.querySelector('.xm__bar i'); skipBtn = root.querySelector('.xm__skip');
    pauseEl = root.querySelector('.xm__pause'); boxEl = root.querySelector('.xm__box'); burst = root.querySelector('.xm__burst');
    skipBtn.textContent = U.fill(X.skip || '跳过');
    root.querySelector('.xm__boxhint').textContent = U.fill(X.boxHint || '点一下，拆开它');
    // nothing in here reaches the page underneath
    ['click', 'pointerdown', 'touchstart', 'wheel'].forEach((n) => root.addEventListener(n, (e) => e.stopPropagation(), { passive: n !== 'click' && n !== 'pointerdown' }));
    root.querySelector('.xm-gift').addEventListener('click', unwrap);
    skipBtn.addEventListener('click', (e) => { e.stopPropagation(); grow(); });
    root.addEventListener('click', (e) => {
      if (stage === 'film' && !e.target.closest('button')) togglePause();
      else if ((stage === 'tree' || stage === 'end') && !e.target.closest('button')) {
        // where she clicked, not where the mouse last hovered (a finger never hovers)
        hover(e.clientX, e.clientY);
        if (hoverTile >= 0) openTile(hoverTile);
      }
    });
    root.addEventListener('pointermove', (e) => { if (stage === 'tree' || stage === 'end') hover(e.clientX, e.clientY); });
    addEventListener('keydown', (e) => {
      if (!Xm.open || (window.Viewer && Viewer.open)) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
      else if (e.key === ' ' && stage === 'film') { e.preventDefault(); e.stopImmediatePropagation(); togglePause(); }
      else if (e.key === 'Enter' && stage === 'box') { e.preventDefault(); e.stopImmediatePropagation(); unwrap(); }
    }, true);
    addEventListener('resize', () => { if (Xm.open) { size(); if (stage === 'tree' || stage === 'end') layout(true); } });
  }
  function size() {
    W = innerWidth; H = innerHeight;
    dpr = U.dpr(2, 'normal');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const n = Math.round(Math.min(160, (W * H) / 9000));
    flakes = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.8, v: 14 + Math.random() * 30, ph: Math.random() * 6.3 }));
  }

  /* ---------- 1 · the present ---------- */
  let session = 0;
  Xm.play = function (opts = {}) {
    if (Xm.open || !(M.items || []).length) return;
    if (!root) build();
    Xm.open = true;
    session++;
    document.body.classList.add('xm-open');
    root.hidden = false;
    root.className = 'xm';
    // (a present closed half-way last time is wrapped again)
    root.querySelector('.xm-gift').classList.remove('is-open'); burst.classList.remove('is-on');
    void root.offsetWidth;
    root.classList.add('is-on');
    size();
    steps = plan(); si = -1; st = 0; elapsed = 0; paused = false;
    total = steps.reduce((a, s) => a + s.dur, 0);
    endEl.innerHTML = ''; cap.innerHTML = ''; bar.style.transform = 'scaleX(0)';
    layers.forEach((l) => l.classList.remove('is-on'));
    tiles = []; hoverTile = -1;
    if (!running) { running = true; U.loop.add(tick); }
    U.cover('xmas', true);   // the chapter underneath can stop drawing
    preload(0, 3);
    loadTiles();
    if (opts.film) startFilm();
    else { stage = 'box'; root.classList.add('s-box'); }
  };
  function unwrap() {
    if (stage !== 'box' || root.classList.contains('is-unwrapping')) return;
    root.classList.add('is-unwrapping');
    window.AudioFX && AudioFX.start();
    root.querySelector('.xm-gift').classList.add('is-open');
    play('gift'); U.buzz([20, 40, 20]);
    const run = session;
    setTimeout(() => { if (!Xm.open || run !== session) return; burst.classList.add('is-on'); play('bells', 0.8); }, 380);
    setTimeout(() => {
      if (!Xm.open || run !== session) return;
      root.classList.remove('s-box', 'is-unwrapping');
      burst.classList.remove('is-on');
      root.querySelector('.xm-gift').classList.remove('is-open');
      startFilm();
    }, 1700);
    markSeen();
  }

  /* ---------- 2 · the film ---------- */
  function startFilm() {
    stage = 'film';
    U.cursor && U.cursor.setHover(null, null);
    root.classList.add('s-film');
    if (window.AudioFX) { AudioFX.song('jingle'); AudioFX.music(0.8, 1.6); AudioFX.padOn(false); }
    next();
  }
  function preload(from, n) {
    for (let i = from; i < Math.min(steps.length, from + n); i++) {
      const s = steps[i];
      if (s.kind === 'photo' && !s.img) { s.img = U.loadImg(s.it.src || s.it.thumb).catch(() => U.loadImg(s.it.thumb)).catch(() => null); }
    }
  }
  function next() {
    si++;
    st = 0;
    if (si >= steps.length) { grow(); return; }
    preload(si + 1, 3);
    const s = steps[si];
    ttl.classList.toggle('is-on', s.kind === 'title');
    mon.classList.toggle('is-on', s.kind === 'month');
    if (s.kind === 'title') {
      ttl.querySelector('h2').innerHTML = U.fill(X.title || '这一年的我们');
      ttl.querySelector('p').innerHTML = esc(s.sub || '');
      layers.forEach((l) => l.classList.remove('is-on'));
      cap.classList.remove('is-on');
    } else if (s.kind === 'month') {
      mon.querySelector('b').textContent = MONTH[s.m - 1] || `${s.m} 月`;
      mon.querySelector('small').innerHTML = s.sub || '';
      layers.forEach((l) => l.classList.remove('is-on'));
      cap.classList.remove('is-on');
      play('chime', s.m % 8, 0.25);
    } else show(s);
  }
  function show(s) {
    const L = layers[front = 1 - front], O = layers[1 - front];
    const fg = L.querySelector('.fg'), bg = L.querySelector('.bg');
    const put = (src) => { fg.src = src; bg.src = s.it.thumb; };
    put(s.it.thumb);
    if (s.img) s.img.then((im) => { if (im && steps[si] === s) fg.src = im.src; });
    // a slow drift, a different way each time
    const a = Math.random() * 6.28, d = 1.6;
    fg.getAnimations().forEach((x) => x.cancel());
    fg.animate([
      { transform: `translate(${Math.cos(a) * d}%, ${Math.sin(a) * d}%) scale(1.02)` },
      { transform: `translate(${-Math.cos(a) * d}%, ${-Math.sin(a) * d}%) scale(1.09)` },
    ], { duration: (s.dur + 1.2) * 1000, easing: 'linear', fill: 'forwards' });
    L.classList.add('is-on'); O.classList.remove('is-on');
    const t = U.parseT(s.it.t), place = placeOf(s.it);
    if (s.again) cap.innerHTML = `<em>${U.fill(X.firstAgain || '还记得吗，这是我们的第一张照片')}</em><span>${t ? `${t.y}.${t.mo}.${t.d}` : ''}${place ? ' · ' + esc(place) : ''}</span>`;
    else cap.innerHTML = `<b>${t ? `${t.y}.${t.mo}.${t.d}` : ''}</b><span>${t ? WEEK[new Date(Date.UTC(t.y, t.mo - 1, t.d)).getUTCDay()] : ''}${place ? ' · ' + esc(place) : ''}</span>`;
    cap.classList.remove('is-on'); void cap.offsetWidth; cap.classList.add('is-on');
    cap.classList.toggle('is-again', !!s.again);
  }
  function togglePause() {
    paused = !paused;
    root.classList.toggle('is-paused', paused);
    U.$$('.xm__ph .fg', root).forEach((f) => f.getAnimations().forEach((a) => (paused ? a.pause() : a.play())));
  }

  /* ---------- 3 · every photo, grown into a tree ---------- */
  function loadTiles() {
    if (tileImgs.size) return;
    (M.items || []).forEach((x) => {
      if (!x.lqip && !x.thumb) return;
      const im = new Image();
      im.decoding = 'async';
      im.src = x.lqip || x.thumb;
      tileImgs.set(x.id, im);
    });
  }
  // four tiers, each widest at its foot, the lowest the widest
  const flare = (v) => { const k = (v * 4 + 0.03) % 1; return (0.06 + 0.94 * v) * (0.74 + 0.26 * Math.pow(k, 0.8)); };
  function layout(keep) {
    const items = (M.items || []).filter((x) => tileImgs.has(x.id)).sort((a, b) => a.ts - b.ts);
    const N = items.length;
    if (!N) return;
    const wide = W / H > 1.1;
    const top = wide ? H * 0.12 : H * 0.07, bot = wide ? H * 0.82 : H * 0.55;
    const hgt = bot - top, cx = wide ? W * 0.36 : W * 0.5;
    const baseW = Math.min(wide ? W * 0.5 : W * 0.86, hgt * 0.86);
    let s = Math.sqrt((baseW * hgt * 0.43) / N);
    const slotsFor = (s) => {
      const rows = Math.max(3, Math.floor(hgt / s)), out = [];
      for (let r = rows - 1; r >= 0; r--) {
        const v = (r + 0.5) / rows, n = Math.max(1, Math.round((baseW * flare(v)) / s));
        for (let c = 0; c < n; c++) out.push({ x: cx + (c - (n - 1) / 2) * s, y: top + (r + 0.5) * s * (hgt / (rows * s)) });
      }
      return out;
    };
    let slots = slotsFor(s), guard = 0;
    while (slots.length < N && guard++ < 60) { s *= 0.97; slots = slotsFor(s); }
    G = { s, cx, top, bot, wide, starY: top - s * 0.9, trunk: { x: cx, y: bot, w: s * 1.8, h: s * 1.5 } };
    // bottom row first, in the order the days happened: the tree grows through the year
    const old = tiles;
    tiles = slots.map((p, i) => {
      const it = items[Math.min(N - 1, Math.floor((i * N) / slots.length))];
      const o = keep && old[i];
      return {
        it, x: p.x, y: p.y,
        sx: o ? o.sx : Math.random() * W, sy: o ? o.sy : -s - Math.random() * H * 0.4,
        rot: o ? o.rot : (Math.random() - 0.5) * 1.6,
        delay: o ? o.delay : 0.2 + (i / slots.length) * 3.4 + Math.random() * 0.35,
        tw: Math.random() * 6.3,
      };
    });
  }
  function grow() {
    if (stage === 'tree' || stage === 'end') return;
    stage = 'tree';
    root.classList.remove('s-film', 'is-paused');
    paused = false;
    root.classList.add('s-tree');
    layers.forEach((l) => l.classList.remove('is-on'));
    ttl.classList.remove('is-on'); mon.classList.remove('is-on'); cap.classList.remove('is-on');
    bar.style.transform = 'scaleX(1)';
    layout(false);
    treeT = 0; starAt = 0;
    play('whoosh', 0.4);
    if (window.AudioFX) { AudioFX.song('silent'); AudioFX.music(0.75, 2); AudioFX.padOn(true); }
  }
  function lit() {
    stage = 'end';
    play('bells', 1); play('swell');
    U.buzz([30, 60, 30]);
    const real = U.fill(X.real || '');
    const lines = (X.end || []).map((l) => `<p class="xm__l">${U.fill(l)}</p>`).join('');
    endEl.innerHTML = `
      <div class="xm__lines">${lines}</div>
      <h2 class="xm__merry">${U.fill(X.merryEn || 'Merry Christmas')}</h2>
      <p class="xm__merry2">${U.fill(X.merry || '圣诞快乐，{her}')}</p>
      ${real ? `<p class="xm__real"><small>${U.fill(X.realPre || '')}</small>${real}</p>` : ''}
      <div class="xm__btns">
        <button class="xm__again" data-cursor="btn">${U.fill(X.again || '再看一遍')}</button>
        <button class="xm__close" data-cursor="btn">${U.fill(X.close || '收好')}</button>
      </div>
      <p class="xm__tip">${U.fill(X.tileTip || '')}</p>`;
    endEl.querySelector('.xm__again').addEventListener('click', (e) => { e.stopPropagation(); again(); });
    endEl.querySelector('.xm__close').addEventListener('click', (e) => { e.stopPropagation(); close(); });
    root.classList.add('s-end');
    if (X.voice) {
      try {
        voice = new Audio(X.voice);
        window.AudioFX && AudioFX.duck(true);
        voice.onended = () => { window.AudioFX && AudioFX.duck(false); };
        setTimeout(() => voice && voice.play().catch(() => { window.AudioFX && AudioFX.duck(false); }), 1800);
      } catch (e) {}
    }
  }
  function again() {
    root.classList.remove('s-tree', 's-end');
    endEl.innerHTML = '';
    stopVoice();
    steps = plan(); si = -1; elapsed = 0;
    total = steps.reduce((a, s) => a + s.dur, 0);
    preload(0, 3);
    stage = 'film';
    startFilm();
  }
  function hover(x, y) {
    let k = -1;
    if (G) {
      const h = G.s / 2;
      // only a photo that has landed (one still flying in is not where its place is yet)
      for (let i = 0; i < tiles.length; i++) { const t = tiles[i]; if (treeT - t.delay >= 1.15 && Math.abs(x - t.x) < h && Math.abs(y - t.y) < h) { k = i; break; } }
    }
    if (k !== hoverTile) {
      hoverTile = k;
      const t = k >= 0 && U.parseT(tiles[k].it.t);
      root.setAttribute('data-cursor-label', t ? `${t.mo}.${t.d}` : '');
      U.cursor && U.cursor.setHover(k >= 0 ? 'btn' : null, k >= 0 ? root : null);
    }
  }
  function openTile(k) {
    const it = tiles[k] && tiles[k].it;
    if (!it) return;
    const idx = M.items.indexOf(it);
    const G2 = G.s;
    if (idx >= 0) U.emit('open-viewer', { list: M.items, index: idx, from: { left: tiles[k].x - G2 / 2, top: tiles[k].y - G2 / 2, width: G2, height: G2 } });
  }
  function stopVoice() { if (voice) { try { voice.pause(); } catch (e) {} voice = null; window.AudioFX && AudioFX.duck(false); } }

  function close() {
    if (!Xm.open) return;
    Xm.open = false;
    stopVoice();
    root.classList.remove('is-on');
    document.body.classList.remove('xm-open');
    U.cover('xmas', false);
    const ch = +(document.body.dataset.ch || 0);
    window.AudioFX && AudioFX.scene(ch);
    setTimeout(() => { if (!Xm.open) { root.hidden = true; running = false; U.loop.remove(tick); stage = ''; root.className = 'xm'; } }, 900);
    U.emit('xmas-closed');
    U.syncNav && U.syncNav();
  }
  Xm.close = close;

  /* ---------- drawing ---------- */
  function drawStar(x, y, r, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = a;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 5);
    g.addColorStop(0, 'rgba(255,220,160,.55)'); g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 5, 0, 6.283); ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, an = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
    ctx.closePath();
    ctx.fillStyle = '#ffe2a8'; ctx.shadowColor = 'rgba(255,190,110,.9)'; ctx.shadowBlur = r;
    ctx.fill();
    ctx.restore();
  }
  function tick(dt) {
    if (!Xm.open && !running) return;
    if (stage === 'film' && !paused) {
      st += dt; elapsed += dt;
      bar.style.transform = `scaleX(${Math.min(1, elapsed / total).toFixed(4)})`;
      if (si >= 0 && si < steps.length && st >= steps[si].dur) next();
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if ((stage === 'tree' || stage === 'end') && G) {
      treeT += dt;
      const s = G.s, gap = Math.max(0.6, s * 0.05);
      // the trunk
      const tr = G.trunk;
      ctx.fillStyle = 'rgba(70,44,28,' + U.clamp((treeT - 0.2) / 1, 0, 1) * 0.9 + ')';
      ctx.fillRect(tr.x - tr.w / 2, tr.y - s * 0.1, tr.w, tr.h);
      let landed = 0;
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        const k = U.clamp((treeT - t.delay) / 1.15, 0, 1);
        if (k <= 0) continue;
        if (k >= 1) landed++;
        const e = U.ease.outCubic(k);
        const x = U.lerp(t.sx, t.x, e), y = U.lerp(t.sy, t.y, e), r = t.rot * (1 - e);
        const im = tileImgs.get(t.it.id);
        ctx.save();
        ctx.translate(x, y); if (r) ctx.rotate(r);
        ctx.globalAlpha = Math.min(1, k * 2.4);
        const z = s - gap;
        if (im && im.complete && im.naturalWidth) {
          const iw = im.naturalWidth, ih = im.naturalHeight, m = Math.min(iw, ih);
          ctx.drawImage(im, (iw - m) / 2, (ih - m) / 2, m, m, -z / 2, -z / 2, z, z);
        } else { ctx.fillStyle = t.it.accent || '#556'; ctx.fillRect(-z / 2, -z / 2, z, z); }
        if (i === hoverTile) { ctx.strokeStyle = 'rgba(255,236,210,.95)'; ctx.lineWidth = 1.5; ctx.strokeRect(-z / 2, -z / 2, z, z); }
        ctx.restore();
      }
      // fairy lights: a few tiles glow now and then once the tree is up
      if (starAt) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < tiles.length; i += 3) {
          const t = tiles[i], g = Math.max(0, Math.sin(U.time * 1.3 + t.tw * 3)) ** 6;
          if (g < 0.05) continue;
          ctx.globalAlpha = g * 0.55;
          const rg = ctx.createRadialGradient(t.x, t.y, 0, t.x, t.y, s * 0.9);
          rg.addColorStop(0, 'rgba(255,205,140,.9)'); rg.addColorStop(1, 'rgba(255,180,100,0)');
          ctx.fillStyle = rg; ctx.fillRect(t.x - s, t.y - s, s * 2, s * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      if (!starAt && landed >= tiles.length) { starAt = treeT; play('ting', 7, 0.6); const run = session; setTimeout(() => { if (Xm.open && run === session && stage === 'tree') lit(); }, 900); }
      if (starAt) {
        const k = U.clamp((treeT - starAt) / 0.9, 0, 1);
        drawStar(G.cx, G.starY, Math.max(9, s * 0.95) * U.ease.outBack(k) * (1 + Math.sin(U.time * 2.2) * 0.04), k);
      }
    }
    // a little snow over all of it
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    for (const f of flakes) {
      f.y += f.v * dt; f.x += Math.sin(U.time * 0.7 + f.ph) * 8 * dt;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, 6.283);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /* ---------- Christmas Eve, 23:59:50 ---------- */
  let countEl = null;
  let watching = false;
  function watchMidnight() {
    const n = new Date();
    if (watching || X.on === false || n.getMonth() !== 11 || n.getDate() !== 24 || n.getFullYear() < giftYear()) return;
    watching = true;
    const iv = setInterval(() => {
      const t = new Date(), mid = new Date(t.getFullYear(), 11, 25).getTime(), left = mid - t.getTime();
      if (left > 10500) return;
      clearInterval(iv);
      // only if she is looking right now; otherwise the present waits on the opening screen tomorrow
      if (document.hidden || left < -5000) return;
      countdown(mid);
    }, 300);
  }
  function countdown(mid) {
    countEl = U.el('div', 'xm-count', '<p class="xm-count__pre"></p><b class="xm-count__n"></b>');
    countEl.querySelector('.xm-count__pre').innerHTML = U.fill(X.countdown || '');
    document.body.appendChild(countEl);
    document.body.classList.add('xm-counting');
    requestAnimationFrame(() => countEl.classList.add('is-on'));
    let lastN = -1;
    const iv = setInterval(() => {
      const left = mid - Date.now(), n = Math.ceil(left / 1000);
      // the clock was set back mid-count: let go (and watch for midnight again), so nothing stays stuck
      if (left > 15000) {
        clearInterval(iv);
        document.body.classList.remove('xm-counting');
        const el = countEl; countEl = null;
        if (el) { el.classList.remove('is-on'); setTimeout(() => el.remove(), 1200); }
        watching = false; watchMidnight();
        return;
      }
      if (n !== lastN && n > 0) {
        lastN = n;
        const b = countEl.querySelector('.xm-count__n');
        b.textContent = n;
        b.animate([{ transform: 'scale(1.25)', opacity: 0.2 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' });
        play('chime', 10 - n, 0.35);
      }
      if (left <= 0) {
        clearInterval(iv);
        countEl.classList.add('is-zero');
        countEl.querySelector('.xm-count__pre').innerHTML = '';
        countEl.querySelector('.xm-count__n').innerHTML = U.fill(X.midnight || '圣诞快乐');
        play('bells', 1); U.buzz([40, 80, 40]);
        setTimeout(() => {
          countEl.classList.remove('is-on');
          document.body.classList.remove('xm-counting');
          setTimeout(() => { countEl && countEl.remove(); countEl = null; }, 1200);
          U.checkDay && U.checkDay();
          U.syncNav && U.syncNav();
          Xm.play();
        }, 3200);
      }
    }, 100);
  }

  Xm.init = function () {
    if (X.on === false) return;
    watchMidnight();
    U.on('day', watchMidnight);
  };
})();
