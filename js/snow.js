/* ==========================================================================
   叁 · 雪 — your photos fall like snow.
   near ones are sharp, far ones are soft. move the mouse and the wind follows.
   rest on one and it stops, turns to face you; click it and you catch it.
   ========================================================================== */
(function () {
  const Snow = (window.Snow = { running: false });
  const M = U.M;
  let sec, root, canvas, ctx, W = 0, H = 0, dpr = 1;
  let cards = [], flakes = [], queue = [], qi = 0, wind = 0, hoverCard = null, lastChime = 0;

  function nextItem() {
    if (!queue.length || qi >= queue.length) {
      // favourites fall a little more often
      const weighted = [];
      M.items.forEach((it) => { weighted.push(it); if (it.star) weighted.push(it); });
      for (let i = weighted.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [weighted[i], weighted[j]] = [weighted[j], weighted[i]]; }
      queue = weighted;
      qi = 0;
    }
    // never two of the same photo in the air at once
    for (let k = 0; k < 6; k++) {
      const it = queue[qi++ % queue.length];
      if (!cards.some((c) => c.it === it)) return it;
    }
    return queue[qi++ % queue.length];
  }

  function makeCard(initial) {
    const el = U.el('figure', 'flake');
    el.setAttribute('data-cursor-label', '接住');
    el.innerHTML = '<img alt=""><figcaption></figcaption>';
    root.appendChild(el);
    const c = { el, img: el.firstChild, cap: el.lastChild, it: null, t: 0, face: 1, lift: 0, slow: 1 };
    assign(c, initial);
    return c;
  }

  function assign(c, initial) {
    const it = nextItem();
    c.it = it;
    c.z = Math.pow(Math.random(), 0.9);                     // depth 0 far → 1 near
    // on a phone held upright the photos are a little bigger (and there are fewer of them)
    const unit = W < H ? Math.min(H / 900, W / 760) : Math.min(H / 900, W / 1300);
    const base = U.lerp(110, 250, c.z) * unit;
    const ar = it.w / it.h;
    c.w = ar >= 1 ? base * 1.12 : base * ar * 1.12;
    c.h = c.w / ar;
    c.y = initial ? Math.random() * (H + 300) - 300 : -c.h - Math.random() * 260;
    // best-of-k sampling: real snow doesn't clump into piles, so pick the spot
    // farthest from the cards already falling at about the same height
    let best = 0, bestD = -1;
    for (let k = 0; k < 8; k++) {
      const x = Math.random() * (W + 200) - 100;
      let dmin = Infinity;
      for (const o of cards) {
        if (o === c || o.x == null) continue;
        const dy = (o.y + o.h / 2) - (c.y + c.h / 2);
        const dx = (o.x + o.w / 2) - (x + c.w / 2);
        dmin = Math.min(dmin, Math.hypot(dx, dy * 1.4));
      }
      if (dmin > bestD) { bestD = dmin; best = x; }
    }
    c.x = best;
    c.vy = U.lerp(16, 46, c.z) * (H / 900);
    c.t = Math.random() * 100;                               // its own clock: it only runs while the card is falling
    c.spin = U.rand(0.25, 0.6) * (Math.random() < 0.5 ? -1 : 1);
    c.amp = U.lerp(18, 46, c.z) * unit;
    c.slow = 1; c.face = 1; c.lift = 0;
    c.far = c.z < 0.32;
    c.el.style.width = c.w + 'px';
    c.el.style.height = c.h + 'px';
    c.el.style.zIndex = Math.round(c.z * 100);
    c.el.classList.toggle('is-far', c.far);
    c.el.classList.toggle('is-small', c.w < 96);   // too small for the place and the LIVE mark: just the date
    c.el.classList.remove('is-hover');
    // far ones are out of focus: a real photo, softly blurred (never a stretched placeholder)
    c.el.style.setProperty('--blur', c.far ? (1.2 + (1 - c.z / 0.32) * 2.6).toFixed(2) + 'px' : '0px');
    c.el.style.opacity = U.lerp(0.42, 1, c.z).toFixed(2);
    c.img.decoding = 'async';
    c.img.src = it.thumb;
    const t = U.parseT(it.t);
    const place = it.place >= 0 ? (M.places[it.place].name || M.places[it.place].city) : '';
    c.cap.innerHTML = `<span class="stamp">'${String(t.y).slice(2)} ${U.pad(t.mo)} ${U.pad(t.d)}</span>${place ? `<span class="where">${place}</span>` : ''}${it.kind === 'live' ? '<span class="live-dot">LIVE</span>' : ''}`;
  }

  const count = () => Math.min(W < H ? 15 : Math.round(26 * U.clamp(W / H / 1.78, 0.85, 1.5)), Math.max(10, M.items.length));
  function resize() {
    W = sec.clientWidth || innerWidth; H = sec.clientHeight || innerHeight;
    dpr = U.dpr(1.5, 'light');
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    flakes = [];
    const n = Math.min(900, Math.round((W * H) / 5200));
    for (let i = 0; i < n; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), p: Math.random() * 10 });
    flakes.sort((a, b) => a.z - b.z);
  }

  // where the card is drawn right now, ignoring its tilt (the tilt only ever makes it smaller)
  function box(c, pad) {
    const s = 1 + c.lift * 0.1;
    const cx = c.dx + c.w / 2, cy = c.y + c.h / 2;
    return [cx - (c.w * s) / 2 - pad, cy - (c.h * s) / 2 - pad, cx + (c.w * s) / 2 + pad, cy + (c.h * s) / 2 + pad];
  }
  const within = (b, x, y) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

  function pick(P) {
    if (!P.active || !P.inside || document.body.classList.contains('viewer-open')) return null;
    const h = U.cursor.hover;
    if (h && h !== 'catch') return null;                     // over a button: the button wins
    // the one she is resting on stays hers until she has clearly moved off it
    if (hoverCard && within(box(hoverCard, 22), P.x, P.y)) return hoverCard;
    let best = null;
    for (const c of cards) {
      if (c.far || c.y > H) continue;
      const b = box(c, -Math.min(c.w, c.h) * 0.08);
      if (within(b, P.x, P.y) && (!best || c.z > best.z)) best = c;
    }
    return best;
  }

  function setHover(c) {
    if (c === hoverCard) return;
    if (hoverCard) {
      const o = hoverCard;
      o.el.classList.remove('is-hover');
      o.el.style.zIndex = Math.round(o.z * 100);
      o.el.style.opacity = U.lerp(0.42, 1, o.z).toFixed(2);
    }
    hoverCard = c;
    if (c) {
      c.el.classList.add('is-hover');
      c.el.style.zIndex = 200;
      c.el.style.opacity = 1;
      U.cursor.setHover('catch', c.el);
      if (U.time - lastChime > 0.15) { lastChime = U.time; window.AudioFX && AudioFX.chime(Math.floor(c.z * 9), 0.22); }
    } else if (U.cursor.hover === 'catch') {
      U.cursor.setHover(null);
    }
  }

  const BUCKETS = 5;
  function tick(dt) {
    if (!Snow.running) return;
    const P = U.pointer;
    wind = U.damp(wind, U.clamp(P.vx / 9, -160, 160), 1.5, dt);
    const speed = Math.hypot(P.vx, P.vy);
    // fine snow, drawn in a handful of batches instead of one path per flake
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    const T = U.time;
    let k = 0;
    for (let b = 0; b < BUCKETS; b++) {
      const zMax = (b + 1) / BUCKETS;
      ctx.beginPath();
      for (; k < flakes.length && flakes[k].z <= zMax; k++) {
        const f = flakes[k];
        f.y += (18 + f.z * 50) * dt;
        f.x += (Math.sin(T * 0.7 + f.p) * 12 + wind * (0.3 + f.z)) * dt;
        if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
        if (f.x > W + 5) f.x = -5; else if (f.x < -5) f.x = W + 5;
        const r = 0.5 + f.z * 1.7;
        ctx.moveTo(f.x + r, f.y);
        ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      }
      ctx.globalAlpha = 0.18 + ((b + 0.5) / BUCKETS) * 0.55;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // photo flakes
    setHover(pick(P));
    // a moving hand stirs the air; a hand at rest doesn't chase anything away
    const push = U.clamp((speed - 120) / 900, 0, 1);
    cards.forEach((c) => {
      const mine = c === hoverCard;
      c.slow = U.damp(c.slow, mine ? 0 : 1, mine ? 7 : 2.2, dt);
      c.face = U.damp(c.face, mine ? 0 : 1, mine ? 6 : 2.4, dt);
      c.lift = U.damp(c.lift, mine ? 1 : 0, 8, dt);
      c.t += dt * c.slow;
      c.y += c.vy * dt * c.slow;
      c.x += wind * (0.25 + c.z * 0.6) * dt * c.slow;
      const t = c.t;
      c.dx = c.x + Math.sin(t * 0.5) * c.amp;
      if (!mine && push > 0) {
        const cx = c.dx + c.w / 2, cy = c.y + c.h / 2;
        const dx = cx - P.x, dy = cy - P.y, d = Math.hypot(dx, dy);
        if (d < 180 && d > 1) c.x += (dx / d) * (180 - d) * 1.4 * push * dt * c.z;
      }
      const f = c.face;
      const rx = Math.sin(t * c.spin * 1.3) * 28 * f;
      const ry = Math.cos(t * c.spin) * 34 * f;
      const rz = Math.sin(t * 0.4 + 1) * 10 * f;
      const s = 1 + c.lift * 0.1;
      c.el.style.transform = `translate3d(${c.dx.toFixed(1)}px,${c.y.toFixed(1)}px,0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${s.toFixed(3)})`;
      if (c.y > H + 40 && !mine) assign(c, false);
      if (c.x > W + 260) c.x = -c.w - 100; else if (c.x < -c.w - 260) c.x = W + 100;
    });
  }

  function at(x, y) {
    let best = null;
    for (const c of cards) {
      if (c.far || c.y > H || c.dx == null) continue;
      if (within(box(c, 6), x, y) && (!best || c.z > best.z)) best = c;
    }
    return best;
  }
  function catchIt(e) {
    // a finger has no hover: catch whatever is under it
    const c = hoverCard || at(e.clientX, e.clientY);
    if (!c || e.button !== 0 || e.target.closest('button, a')) return;
    e.stopPropagation();
    const r = c.img.getBoundingClientRect();
    const idx = M.items.indexOf(c.it);
    window.AudioFX && AudioFX.ting && AudioFX.ting(3, 0.45);
    U.buzz(12);
    U.emit('open-viewer', { list: M.items, index: Math.max(0, idx), from: r, fromImg: c.img });
    setHover(null);
    c.y = H + 400; // it has been caught
  }

  Snow.init = function (el) {
    sec = el;
    root = el.querySelector('.snow-cards');
    canvas = el.querySelector('canvas');
    ctx = canvas.getContext('2d');
    resize();
    let rT = 0;
    addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => {
      resize();
      // upright or sideways: a different number of photos in the air
      const want = count();
      while (cards.length > want) { const c = cards.pop(); if (c === hoverCard) setHover(null); c.el.remove(); }
      cards.forEach((c) => assign(c, true));
      while (cards.length < want) cards.push(makeCard(true));
    }, 160); });
    // fewer pixels when frames come slowly: now if this chapter is on screen, otherwise when she next comes here
    U.on('quality', () => { if (Snow.running) resize(); else Snow._stale = true; });
    const n = count();
    for (let i = 0; i < n; i++) cards.push(makeCard(true));
    el.addEventListener('click', catchIt);
    const btn = el.querySelector('.snow-start');
    if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); U.emit('open-viewer', { list: M.items, index: 0, from: btn.getBoundingClientRect() }); });
  };
  Snow.enter = function () {
    if (Snow._stale) { Snow._stale = false; resize(); }
    if (!Snow.running) { Snow.running = true; U.loop.add(tick, true); }
  };
  Snow.leave = function () {
    setHover(null);
    setTimeout(() => { if (!Snow._active) { Snow.running = false; U.loop.remove(tick); } }, 1300);
  };
})();
