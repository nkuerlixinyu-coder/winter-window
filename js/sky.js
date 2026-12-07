/* ==========================================================================
   贰 · 星 — every place you have photos from becomes a star.
   places in the same city gather into one constellation; trips between
   cities are drawn as arcs, in the order they happened.
   when she arrives the stars light up one by one, in the order you went there.
   drag the timeline to travel back; press play to walk it again.
   ========================================================================== */
(function () {
  const Sky = (window.Sky = {});
  const M = U.M;

  /* ---------------- layout (shared with the viewer's mini map) ---------------- */
  let LAYOUT_CACHE = {};
  Sky.layout = function (aspect, box) {
    const key = aspect.toFixed(3) + (box || []).join(',');
    if (LAYOUT_CACHE[key]) return LAYOUT_CACHE[key];
    const P = M.places || [];
    if (!P.length) return null;
    box = box || [0.1, 0.9, 0.2, 0.8];
    const byCity = new Map();
    P.forEach((p) => {
      const k = p.city || p.name;
      if (!byCity.has(k)) byCity.set(k, []);
      byCity.get(k).push(p);
    });
    const cities = [...byCity.entries()].map(([name, ps]) => {
      const n = ps.reduce((a, p) => a + p.count, 0);
      return {
        name, places: ps, count: n,
        lat: ps.reduce((a, p) => a + p.lat * p.count, 0) / n,
        lon: ps.reduce((a, p) => a + p.lon * p.count, 0) / n,
        first: Math.min(...ps.map((p) => p.first)),
      };
    });
    const lat0 = cities.reduce((a, c) => a + c.lat, 0) / cities.length;
    const kx = Math.cos((lat0 * Math.PI) / 180);
    cities.forEach((c) => { c.gx = c.lon * kx; c.gy = -c.lat; });
    // keep the map's true shape, but spread the dense parts out a little
    const spread = (key) => {
      const vals = cities.map((c) => c[key]);
      const mn = Math.min(...vals), mx = Math.max(...vals);
      const sorted = [...vals].sort((a, b) => a - b);
      cities.forEach((c) => {
        const lin = mx > mn ? (c[key] - mn) / (mx - mn) : 0.5;
        const rank = cities.length > 1 ? sorted.indexOf(c[key]) / (cities.length - 1) : 0.5;
        c[key + 'n'] = lin * 0.55 + rank * 0.45;
      });
    };
    spread('gx'); spread('gy');
    const x0 = box[0] * aspect, x1 = box[1] * aspect, y0 = box[2], y1 = box[3];
    cities.forEach((c) => { c.x = U.lerp(x0, x1, c.gxn); c.y = U.lerp(y0, y1, c.gyn); });
    // a small box (a phone held upright) gets smaller clusters and less room between them
    const sc = Math.max(0.55, Math.min(1, Math.sqrt((x1 - x0) * (y1 - y0)) / 0.79));
    // places around their city
    cities.forEach((c) => {
      const n = c.places.length;
      const R = n === 1 ? 0 : (0.028 + 0.013 * Math.sqrt(n)) * sc;
      c.r = R;
      const loc = c.places.map((p) => {
        const dx = (p.lon - c.lon) * 111 * Math.cos((c.lat * Math.PI) / 180);
        const dy = -(p.lat - c.lat) * 111;
        return { p, dx, dy, d: Math.hypot(dx, dy) };
      });
      const maxD = Math.max(0.3, ...loc.map((l) => l.d));
      loc.forEach((l) => {
        const rr = l.d > 0 ? R * Math.sqrt(l.d / maxD) : 0;
        const a = Math.atan2(l.dy, l.dx);
        l.p._x = c.x + Math.cos(a) * rr;
        l.p._y = c.y + Math.sin(a) * rr;
        l.p._city = c;
      });
      // keep stars from touching
      for (let it = 0; it < 60; it++) {
        for (let i = 0; i < loc.length; i++) for (let j = i + 1; j < loc.length; j++) {
          const a = loc[i].p, b = loc[j].p;
          let dx = b._x - a._x, dy = b._y - a._y, d = Math.hypot(dx, dy);
          const min = 0.02 * sc;
          if (d < min) {
            if (d < 1e-6) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy); }
            const push = (min - d) / 2;
            a._x -= (dx / d) * push; a._y -= (dy / d) * push;
            b._x += (dx / d) * push; b._y += (dy / d) * push;
          }
        }
      }
    });
    // keep cities apart (as whole groups)
    for (let it = 0; it < 120; it++) {
      for (let i = 0; i < cities.length; i++) for (let j = i + 1; j < cities.length; j++) {
        const a = cities[i], b = cities[j];
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4;
        const min = a.r + b.r + 0.09 * sc;
        if (d < min) {
          const push = (min - d) / 2;
          const ux = dx / d, uy = dy / d;
          [[a, -push], [b, push]].forEach(([c, s]) => {
            c.x += ux * s; c.y += uy * s;
            c.places.forEach((p) => { p._x += ux * s; p._y += uy * s; });
          });
        }
      }
    }
    // pushing them apart may have spilled them out of the box: squeeze everything back in
    {
      const m = 0.035;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      P.forEach((p) => { a0 = Math.min(a0, p._x); a1 = Math.max(a1, p._x); b0 = Math.min(b0, p._y); b1 = Math.max(b1, p._y); });
      const bw = x1 - x0 + 2 * m, bh = y1 - y0 + 2 * m;
      const k = Math.min(1, bw / Math.max(1e-6, a1 - a0), bh / Math.max(1e-6, b1 - b0));
      if (k < 1 || a0 < x0 - m || a1 > x1 + m || b0 < y0 - m || b1 > y1 + m) {
        const mx = (a0 + a1) / 2, my = (b0 + b1) / 2;
        const hw = ((a1 - a0) * k) / 2, hh = ((b1 - b0) * k) / 2;
        const tx = Math.min(Math.max(mx, x0 - m + hw), x1 + m - hw);
        const ty = Math.min(Math.max(my, y0 - m + hh), y1 + m - hh);
        P.forEach((p) => { p._x = tx + (p._x - mx) * k; p._y = ty + (p._y - my) * k; });
        cities.forEach((c) => { c.x = tx + (c.x - mx) * k; c.y = ty + (c.y - my) * k; c.r *= k; });
      }
    }
    // constellation lines: a minimum spanning tree, like the old star charts
    cities.forEach((c) => {
      const ids = c.places.map((p) => p.id);
      c.edges = [];
      if (ids.length < 2) return;
      const inT = new Set([ids[0]]);
      while (inT.size < ids.length) {
        let best = null, bd = Infinity;
        inT.forEach((i) => ids.forEach((j) => {
          if (inT.has(j)) return;
          const d = Math.hypot(P[i]._x - P[j]._x, P[i]._y - P[j]._y);
          if (d < bd) { bd = d; best = [i, j]; }
        }));
        c.edges.push(best);
        inT.add(best[1]);
      }
    });
    const res = {
      cities,
      pos: P.map((p) => ({ x: p._x, y: p._y })),
      cityOf: P.map((p) => p._city),
    };
    LAYOUT_CACHE[key] = res;
    return res;
  };

  /* ---------------- sprites ---------------- */
  function sprite(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col));
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const GLOW = sprite(128, [[0, 'rgba(255,250,236,1)'], [0.08, 'rgba(255,236,200,0.9)'], [0.22, 'rgba(255,196,120,0.32)'], [0.5, 'rgba(255,170,90,0.08)'], [1, 'rgba(255,160,80,0)']]);
  const COOL = sprite(64, [[0, 'rgba(235,242,255,1)'], [0.2, 'rgba(200,215,255,0.35)'], [1, 'rgba(180,200,255,0)']]);

  /* ---------------- scene factory ---------------- */
  Sky.create = function (canvas, ui, opts = {}) {
    const S = { running: false };
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, bg = null, L = null;
    let tFirst = M.stats.first || Date.now(), tLast = M.stats.last || Date.now();
    // the timeline starts on the day you got together, a little before the first photo
    const tSince = U.sinceDay != null ? U.sinceDay * 86400000 : null;
    const tStart = tSince != null && tSince < tFirst ? tSince : tFirst;
    let tCut = tLast, playing = false, playT = 0;
    let hover = -1, appear = 0, parX = 0, parY = 0, overCanvas = false;
    // the order the stars light up in: by the first time you were there
    const NP = (M.places || []).length;
    const order = (M.places || []).map((p, i) => i).sort((a, b) => M.places[a].first - M.places[b].first || a - b);
    const rank = new Array(NP);
    order.forEach((pi, k) => (rank[pi] = k));
    const firstOfCity = new Set();
    { const seen = new Set(); order.forEach((pi) => { const c = M.places[pi].city || M.places[pi].name; if (!seen.has(c)) { seen.add(c); firstOfCity.add(pi); } }); }
    // each star gets its own moment: slow at first, quicker once she has the idea, slow again at the end
    const stepAt = [];
    { let t = 1.5; order.forEach((pi, k) => { stepAt.push(t); t += 0.27 + 0.55 * Math.exp(-k / 4) + (k >= NP - 4 ? 0.35 : 0) + (firstOfCity.has(order[k + 1]) ? 0.22 : 0); }); }
    let seqK = NP;                                   // how many have lit in this walk
    const litAt = new Float64Array(NP).fill(-10);    // when each one lit (for its flare)
    const wasOn = new Uint8Array(NP).fill(1);
    let lastScrubChime = 0;
    const shooting = [];
    const visits = M.visits || [];
    const userStars = opts.finale ? (U.store.get('stars', []) || []).map(([x, y]) => ({ x, y, born: -10 })) : [];
    let nextStar = null;
    S._bright = new Set((M.places || []).map((p, i) => [p.count, i]).sort((a, b) => b[0] - a[0]).slice(0, 4).map((x) => x[1]));

    function resize() {
      dpr = U.dpr(2);
      W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
      if (!W || !H) return;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      const asp = W / H;
      // desktop: the words on the left, the stars on the right. upright phone or tablet: words on top,
      // stars underneath. a phone on its side: a narrow column of words, the stars beside it
      const box = opts.finale ? [0.07, 0.93, 0.1, 0.5]
        : asp < 0.85 ? [0.1, 0.9, 0.55, 0.82]
        : H < 520 && asp > 1.3 ? [0.47, 0.9, 0.17, 0.7]
        : [0.3, 0.92, 0.17, 0.74];
      L = Sky.layout(asp, box);
      bg = paintBackground(W * 1.1, H * 1.1);
      if (opts.finale && L) placeNextStar();
      layoutLabels();
    }

    function paintBackground(w, h) {
      let seed = 20260119;
      const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const Math = Object.assign(Object.create(window.Math), { random: rnd });
      const U2 = { rand: (a, b) => a + (b - a) * rnd(), pick: (arr) => arr[Math.floor(rnd() * arr.length)] };
      const c = document.createElement('canvas');
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#03050c'); gr.addColorStop(0.55, '#070c1b'); gr.addColorStop(1, '#0d1326');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // the milky way: a soft band of dust and colour
      const band = (x) => h * (0.78 - 0.55 * (x / w)) + Math.sin(x / w * 5) * h * 0.04;
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 90; i++) {
        const x = Math.random() * w, y = band(x) + (Math.random() - 0.5) * h * 0.22;
        const r = U2.rand(h * 0.05, h * 0.18);
        const tint = U2.pick(['rgba(120,110,190,', 'rgba(90,120,200,', 'rgba(200,150,140,', 'rgba(110,140,170,']);
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, tint + '0.045)'); rg.addColorStop(1, tint + '0)');
        g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 4200; i++) {
        const inBand = Math.random() < 0.55;
        const x = Math.random() * w;
        const y = inBand ? band(x) + (Math.random() + Math.random() + Math.random() - 1.5) * h * 0.12 : Math.random() * h;
        const b = Math.pow(Math.random(), 3.2);
        const r = 0.35 + b * 1.1;
        g.fillStyle = `rgba(${220 + b * 35},${225 + b * 30},255,${0.18 + b * 0.75})`;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      // dark dust lanes inside the band
      for (let i = 0; i < 40; i++) {
        const x = Math.random() * w, y = band(x) + (Math.random() - 0.5) * h * 0.08;
        const r = U2.rand(h * 0.02, h * 0.07);
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, 'rgba(3,5,12,0.35)'); rg.addColorStop(1, 'rgba(3,5,12,0)');
        g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // horizon glow
      const hz = g.createLinearGradient(0, h * 0.75, 0, h);
      hz.addColorStop(0, 'rgba(40,40,70,0)'); hz.addColorStop(1, 'rgba(70,52,60,0.35)');
      g.fillStyle = hz; g.fillRect(0, h * 0.75, w, h * 0.25);
      return c;
    }

    /* ---------- DOM: city labels, hover card ---------- */
    const labels = U.el('div', 'sky-labels');
    ui.appendChild(labels);
    const card = U.el('div', 'star-card');
    ui.appendChild(card);
    const nowEl = U.el('div', 'sky-now');
    ui.appendChild(nowEl);
    let nowT = 0;
    function caption(i) {
      const p = M.places[i], q = L.pos[i];
      const its = M.items.filter((it) => it.place === i);
      const it = its.find((x) => x.ts === p.first) || its[0];
      const t = it && U.parseT(it.t);
      nowEl.innerHTML = `<b>${t ? `${t.y}.${U.pad(t.mo)}.${U.pad(t.d)}` : ''}</b><span>${p.name && p.name !== p.city ? p.name : (p.city || '')}</span>`;
      nowEl._x = q.x * H; nowEl._y = q.y * H;
      nowEl.classList.add('is-on');
      nowT = U.time;
    }
    function layoutLabels() {
      labels.innerHTML = '';
      if (!L) return;
      L.cities.forEach((c) => {
        const ys = c.places.map((p) => p._y);
        const el = U.el('div', 'sky-city', `<b>${c.name}</b><span>${c.count} 张</span>`);
        el.style.left = (c.x * H) + 'px';
        el.style.top = ((Math.max(...ys) + 0.035) * H) + 'px';
        c._el = el;
        labels.appendChild(el);
      });
    }

    function placeNextStar() {
      // the next star sits in the emptiest part of the sky, a little way from the last place
      const lastV = visits[visits.length - 1];
      const from = lastV ? L.pos[lastV.place] : { x: 0.5 * W / H, y: 0.4 };
      let best = null, bestD = -1;
      for (let i = 0; i < 200; i++) {
        const c = { x: U.rand(0.15, 0.85) * W / H, y: U.rand(0.18, 0.55) };
        let d = Infinity;
        L.pos.forEach((p) => { d = Math.min(d, Math.hypot(p.x - c.x, p.y - c.y)); });
        const df = Math.hypot(from.x - c.x, from.y - c.y);
        const score = d - Math.abs(df - 0.3) * 0.4;
        if (score > bestD) { bestD = score; best = c; }
      }
      nextStar = { ...best, from };
    }

    function starRadius(p) { return 1.6 + Math.sqrt(p.count) * 1.15; }

    function hit(mx, my) {
      if (!L) return -1;
      let best = -1, bd = 24;
      L.pos.forEach((p, i) => {
        const d = Math.hypot(p.x * H + parX - mx, p.y * H + parY - my);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    }

    function showCard(i) {
      if (i < 0) { card.classList.remove('is-on'); return; }
      const p = M.places[i];
      const its = M.items.filter((it) => it.place === i);
      const thumbs = [its.find((x) => x.id === p.cover) || its[0], ...its.filter((x) => x.id !== p.cover)].slice(0, 3);
      const d0 = U.parseT(new Date(p.first).toISOString()), dd = (ts) => {
        const it = its.find((x) => x.ts === ts) || its[0];
        const t = U.parseT(it.t);
        return `${t.y}.${U.pad(t.mo)}.${U.pad(t.d)}`;
      };
      const range = p.first === p.last || dd(p.first) === dd(p.last) ? dd(p.first) : `${dd(p.first)} — ${dd(p.last)}`;
      const lives = its.filter((x) => x.kind === 'live').length;
      const title = p.name && p.name !== p.city ? p.name : (p.city || '某个地方');
      card.innerHTML = `
        <div class="star-card__thumbs">${thumbs.map((t, k) => `<img src="${t.thumb}" style="--k:${k}" alt="">`).join('')}</div>
        <div class="star-card__txt">
          <div class="star-card__name">${title}${p.name && p.name !== p.city && p.city ? `<i>${p.city}</i>` : ''}</div>
          <div class="star-card__date">${range}</div>
          <div class="star-card__meta">${its.length} 张${lives ? ` · ${lives} 段实况` : ''} · ${U.coord(p.lat, p.lon)}</div>
        </div>`;
      const x = L.pos[i].x * H + parX, y = L.pos[i].y * H + parY;
      card.style.left = x + 'px';
      card.style.top = y + 'px';
      card.classList.toggle('is-left', x > W * 0.62);
      card.classList.toggle('is-up', y > H * 0.55);
      card.classList.add('is-on');
    }

    /* ---------- timeline ---------- */
    let tl = null;
    if (!opts.finale && ui.querySelector('.tl')) {
      tl = ui.querySelector('.tl');
      const track = tl.querySelector('.tl__track');
      const ticks = tl.querySelector('.tl__ticks');
      const handle = tl.querySelector('.tl__handle');
      const bigDate = ui.querySelector('.sky-bigdate');
      const span = Math.max(1, tLast - tStart);
      // months
      const f = new Date(tStart), l = new Date(tLast);
      let y = f.getFullYear(), m = f.getMonth();
      while (y < l.getFullYear() || (y === l.getFullYear() && m <= l.getMonth())) {
        const t = Date.UTC(y, m, 1);
        const k = (t - tStart) / span;
        if (k >= -0.01 && k <= 1.01) {
          const tick = U.el('i', m === 0 ? 'is-year' : '', m === 0 ? `<em>${y}</em>` : `<em>${m + 1}月</em>`);
          tick.style.left = U.clamp(k, 0, 1) * 100 + '%';
          ticks.appendChild(tick);
        }
        m++; if (m > 11) { m = 0; y++; }
      }
      visits.forEach((v) => {
        const d = U.el('b');
        d.style.left = ((v.t0 - tStart) / span) * 100 + '%';
        ticks.appendChild(d);
      });
      if (tSince != null) {
        const sd = new Date(tSince);
        const h = U.el('u', 'tl__since', `<em>${sd.getUTCMonth() + 1}.${sd.getUTCDate()} ${U.C.sinceLabel || '在一起'}</em>`);
        h.style.left = ((tSince - tStart) / span) * 100 + '%';
        ticks.appendChild(h);
      }
      const setFromX = (cx) => {
        const r = track.getBoundingClientRect();
        const k = U.clamp((cx - r.left) / r.width, 0, 1);
        tCut = tStart + k * span;
        if (playing) { playing = false; seqK = NP; tl.classList.remove('is-playing'); }
      };
      let dragging = false;
      track.addEventListener('pointerdown', (e) => { dragging = true; track.setPointerCapture(e.pointerId); setFromX(e.clientX); ui.classList.add('is-scrubbing'); });
      track.addEventListener('pointermove', (e) => { if (dragging) setFromX(e.clientX); });
      const end = () => { dragging = false; setTimeout(() => !playing && ui.classList.remove('is-scrubbing'), 900); };
      track.addEventListener('pointerup', end);
      track.addEventListener('pointercancel', end);
      tl.querySelector('.tl__play').addEventListener('click', (e) => {
        e.stopPropagation();
        S.play();
      });
      const fill = tl.querySelector('.tl__fill'), hDate = handle.querySelector('.tl__date');
      let lastK = -1, lastTxt = '';
      S._tlUpdate = () => {
        const k = U.clamp((tCut - tStart) / span, 0, 1);
        if (Math.abs(k - lastK) < 1e-5) return;
        lastK = k;
        handle.style.transform = `translateX(${(k * track.clientWidth).toFixed(1)}px)`;
        fill.style.transform = `scaleX(${k.toFixed(5)})`;
        const d = new Date(Math.min(tCut, tLast));
        const txt = `${d.getUTCFullYear()}.${U.pad(d.getUTCMonth() + 1)}`;
        const full = `${txt}.${U.pad(d.getUTCDate())}`;
        if (full !== lastTxt) { lastTxt = full; hDate.textContent = full; }
        if (bigDate && bigDate.textContent !== txt) bigDate.textContent = txt;
      };
      S._tlReset = () => { lastK = -1; };
    }
    S.play = function () {
      if (!NP) return;
      playing = true; playT = 0; tCut = tStart; seqK = 0;
      litAt.fill(-10);
      tl && tl.classList.add('is-playing');
      ui.classList.add('is-scrubbing');
    };
    S.playing = () => playing;
    function lightUp(pi, k) {
      litAt[pi] = U.time;
      window.AudioFX && (AudioFX.starNote ? AudioFX.starNote(k, firstOfCity.has(pi) ? 0.6 : 0.36) : AudioFX.chime(k % 10, 0.4));
      if (firstOfCity.has(pi) || k === NP - 1) caption(pi);
    }

    /* ---------- interaction ---------- */
    canvas.addEventListener('pointerenter', () => { overCanvas = true; });
    canvas.addEventListener('pointermove', () => { overCanvas = true; });
    canvas.addEventListener('pointerleave', () => { overCanvas = false; setStarHover(-1); });
    function setStarHover(i) {
      if (i === hover) return;
      hover = i;
      if (i >= 0) U.cursor.setHover('star', null);
      else if (U.cursor.hover === 'star') U.cursor.setHover(null);
      if (i >= 0 && window.AudioFX) AudioFX.chime(i % 10, 0.3);
      if (!opts.finale) showCard(i);
    }
    function pickStar() {
      const P = U.pointer;
      if (!overCanvas || !P.inside || !L) return -1;
      const lit = (i) => (playing ? rank[i] < seqK : M.places[i].first <= tCut);
      // stay on the star she is on until she is clearly away from it
      if (hover >= 0 && lit(hover)) {
        const q = L.pos[hover];
        if (Math.hypot(q.x * H + parX - P.x, q.y * H + parY - P.y) < 38) return hover;
      }
      const i = hit(P.x, P.y);
      return i >= 0 && lit(i) ? i : -1;
    }
    canvas.addEventListener('click', (e) => {
      const i = hit(e.clientX, e.clientY);
      if (i >= 0 && !opts.finale) {
        const list = M.items.filter((it) => it.place === i);
        const r = { left: e.clientX - 30, top: e.clientY - 30, width: 60, height: 60 };
        U.emit('open-viewer', { list, index: 0, from: r, title: (M.places[i].name || M.places[i].city) });
        return;
      }
      if (opts.finale) {
        // she places the next star herself
        const x = (e.clientX - parX) / H, y = (e.clientY - parY) / H;
        userStars.push({ x, y, born: U.time });
        U.store.set('stars', userStars.map((s) => [+s.x.toFixed(4), +s.y.toFixed(4)]));
        window.AudioFX && AudioFX.chime(userStars.length + 3, 0.8);
        U.emit('finale-star', userStars.length);
        return;
      }
      shooting.push({ x: e.clientX + U.rand(80, 200), y: e.clientY - U.rand(60, 140), vx: -U.rand(500, 800), vy: U.rand(220, 380), life: 0 });
      window.AudioFX && AudioFX.chime(Math.floor(U.rand(5, 12)), 0.4);
    });

    /* ---------- drawing ---------- */
    function curvePts(a, b, n) {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      const cx = mx - (dy / d) * d * 0.22, cy = my + (dx / d) * d * 0.22 - d * 0.05;
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, u = 1 - t;
        pts.push([u * u * a.x + 2 * u * t * cx + t * t * b.x, u * u * a.y + 2 * u * t * cy + t * t * b.y]);
      }
      return pts;
    }

    function tick(dt, now) {
      if (!S.running || !L) return;
      appear = Math.min(1, appear + dt / 2.2);
      const P = U.pointer;
      parX = U.damp(parX, (P.x / W - 0.5) * -14, 3, dt);
      parY = U.damp(parY, (P.y / H - 0.5) * -10, 3, dt);
      if (playing) {
        playT += dt;
        while (seqK < NP && playT >= stepAt[seqK]) { lightUp(order[seqK], seqK); seqK++; }
        // the date walks from one star to the next in equal time, however far apart they were
        const tA = seqK > 0 ? M.places[order[seqK - 1]].first : tStart;
        const tB = seqK < NP ? M.places[order[seqK]].first : tLast;
        const sA = seqK > 0 ? stepAt[seqK - 1] : 0, sB = seqK < NP ? stepAt[seqK] : sA + 1.2;
        tCut = U.lerp(tA, tB, U.ease.inOutSine(U.clamp((playT - sA) / Math.max(0.01, sB - sA), 0, 1)));
        if (seqK >= NP && playT > stepAt[NP - 1] + 1.4) {
          playing = false; tCut = tLast;
          tl && tl.classList.remove('is-playing');
          setTimeout(() => !playing && ui.classList.remove('is-scrubbing'), 1800);
          U.emit('sky-walked');
        }
      }
      S._tlUpdate && S._tlUpdate();
      setStarHover(pickStar());

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(bg, -W * 0.05 + parX * 0.4, -H * 0.05 + parY * 0.4, W * 1.1, H * 1.1);
      // a few background stars twinkle
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 40; i++) {
        const x = (Math.sin(i * 127.1) * 0.5 + 0.5) * W, y = (Math.sin(i * 311.7) * 0.5 + 0.5) * H * 0.9;
        const a = Math.max(0, Math.sin(now * (0.6 + (i % 7) * 0.2) + i)) * 0.5;
        ctx.globalAlpha = a;
        ctx.drawImage(COOL, x - 6 + parX * 0.4, y - 6 + parY * 0.4, 12, 12);
      }
      ctx.translate(parX, parY);
      const A = U.ease.outCubic(appear);

      // lines inside each constellation
      ctx.lineWidth = 0.8;
      const pos = L.pos;
      const visible = (i) => (playing ? rank[i] < seqK : M.places[i].first <= tCut);
      if (!playing && !opts.finale) {
        // scrubbing forward lights them too, with their flare and a (rate-limited) note
        for (let i = 0; i < NP; i++) {
          const on = M.places[i].first <= tCut;
          if (on && !wasOn[i] && ui.classList.contains('is-scrubbing')) {
            litAt[i] = U.time;
            if (U.time - lastScrubChime > 0.07) { lastScrubChime = U.time; window.AudioFX && AudioFX.starNote && AudioFX.starNote(rank[i], 0.3); }
          }
          wasOn[i] = on ? 1 : 0;
        }
      }
      ctx.strokeStyle = 'rgba(205,220,255,0.22)';
      ctx.globalAlpha = A;
      ctx.beginPath();
      const growing = [];
      L.cities.forEach((c) => {
        (c.edges || []).forEach(([i, j]) => {
          if (!visible(i) || !visible(j)) return;
          const age = U.time - Math.max(litAt[i], litAt[j]);
          if (age < 0.7) { growing.push([i, j, age / 0.7]); return; }
          ctx.moveTo(pos[i].x * H, pos[i].y * H);
          ctx.lineTo(pos[j].x * H, pos[j].y * H);
        });
      });
      ctx.stroke();
      growing.forEach(([i, j, k]) => {
        const [a, b] = litAt[i] <= litAt[j] ? [i, j] : [j, i];
        const e = U.ease.outCubic(k);
        ctx.beginPath();
        ctx.moveTo(pos[a].x * H, pos[a].y * H);
        ctx.lineTo(U.lerp(pos[a].x, pos[b].x, e) * H, U.lerp(pos[a].y, pos[b].y, e) * H);
        ctx.stroke();
      });
      // journeys between cities, as arcs, flowing forward in time
      ctx.setLineDash([2, 6]);
      ctx.lineDashOffset = -now * 12;
      for (let i = 1; i < visits.length; i++) {
        const a = visits[i - 1], b = visits[i];
        if (L.cityOf[a.place] === L.cityOf[b.place]) continue;
        if (a.t1 > tCut) break;
        const k = b.t0 <= tCut ? 1 : U.clamp((tCut - a.t1) / Math.max(1, b.t0 - a.t1), 0, 1);
        const pa = { x: pos[a.place].x * H, y: pos[a.place].y * H }, pb = { x: pos[b.place].x * H, y: pos[b.place].y * H };
        const pts = curvePts(pa, pb, 40);
        const n = Math.max(1, Math.round(40 * k));
        const g = ctx.createLinearGradient(pa.x, pa.y, pb.x, pb.y);
        g.addColorStop(0, 'rgba(255,200,130,0.55)'); g.addColorStop(1, 'rgba(255,225,170,0.25)');
        ctx.strokeStyle = g;
        ctx.globalAlpha = A * 0.85;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let j = 1; j <= n; j++) ctx.lineTo(pts[j][0], pts[j][1]);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // stars
      M.places.forEach((p, i) => {
        const q = pos[i];
        const on = visible(i);
        const base = starRadius(p);
        const tw = 1 + 0.12 * Math.sin(now * (1.1 + (i % 5) * 0.3) + i * 2.1);
        const hv = i === hover ? 1.7 : 1;
        const r = base * tw * hv * (on ? 1 : 0.55);
        const x = q.x * H, y = q.y * H;
        const age = U.time - litAt[i];
        const fl = on && age < 1.6 ? Math.exp(-age * 2.6) : 0;          // the moment it lights
        ctx.globalAlpha = A * (on ? 1 : playing ? 0.07 : 0.18);
        const g = r * 9 * (1 + fl * 2.4);
        ctx.drawImage(GLOW, x - g / 2, y - g / 2, g, g);
        if (fl > 0.01) {
          ctx.globalAlpha = A * fl * 0.7;
          ctx.strokeStyle = 'rgba(255,226,186,1)';
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.arc(x, y, r * 2 + (1 - fl) * 46, 0, Math.PI * 2); ctx.stroke();
          const sl = r * (5 + fl * 9);
          ctx.globalAlpha = A * fl * 0.8;
          ctx.save(); ctx.translate(x, y); ctx.rotate(0.25);
          ctx.beginPath(); ctx.moveTo(-sl, 0); ctx.lineTo(sl, 0); ctx.moveTo(0, -sl); ctx.lineTo(0, sl); ctx.stroke();
          ctx.restore();
        }
        if (on && (S._bright.has(i) || i === hover)) {
          const sl = r * (i === hover ? 8 : 4.5);
          ctx.globalAlpha = A * 0.5;
          ctx.strokeStyle = 'rgba(255,236,205,0.9)';
          ctx.lineWidth = 0.6;
          ctx.save(); ctx.translate(x, y); ctx.rotate(0.25);
          ctx.beginPath(); ctx.moveTo(-sl, 0); ctx.lineTo(sl, 0); ctx.moveTo(0, -sl); ctx.lineTo(0, sl); ctx.stroke();
          ctx.restore();
        }
      });

      // the future (finale): a dashed line to a star that isn't there yet, and her stars
      if (opts.finale && nextStar) {
        const lastV = visits[visits.length - 1];
        const a = lastV ? { x: pos[lastV.place].x * H, y: pos[lastV.place].y * H } : { x: nextStar.from.x * H, y: nextStar.from.y * H };
        const b = { x: nextStar.x * H, y: nextStar.y * H };
        const pts = curvePts(a, b, 40);
        ctx.setLineDash([3, 7]);
        ctx.lineDashOffset = -now * 16;
        ctx.strokeStyle = 'rgba(255,214,160,0.6)';
        ctx.globalAlpha = A;
        ctx.lineWidth = 1.1;
        ctx.beginPath(); pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
        let prev = b;
        userStars.forEach((s) => {
          const q = { x: s.x * H, y: s.y * H };
          ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          prev = q;
        });
        ctx.setLineDash([]);
        const pulse = 1 + 0.25 * Math.sin(now * 2.4);
        ctx.globalAlpha = A;
        ctx.drawImage(GLOW, b.x - 30 * pulse, b.y - 30 * pulse, 60 * pulse, 60 * pulse);
        ctx.strokeStyle = 'rgba(255,220,170,0.5)';
        ctx.beginPath(); ctx.arc(b.x, b.y, 14 + 4 * Math.sin(now * 2.4), 0, Math.PI * 2); ctx.stroke();
        S._nextXY = [b.x + parX, b.y + parY];
        userStars.forEach((s) => {
          const age = Math.min(1, (U.time - s.born) / 0.8);
          const sz = 36 * U.ease.outBack(age);
          ctx.globalAlpha = 1;
          ctx.drawImage(GLOW, s.x * H - sz / 2, s.y * H - sz / 2, sz, sz);
        });
      }

      // shooting stars
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!opts.finale && Math.random() < dt * 0.06) shooting.push({ x: U.rand(W * 0.3, W * 1.1), y: U.rand(-20, H * 0.25), vx: -U.rand(500, 800), vy: U.rand(200, 360), life: 0 });
      for (let i = shooting.length - 1; i >= 0; i--) {
        const s = shooting[i];
        s.life += dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        const a = Math.sin(Math.min(1, s.life / 1.1) * Math.PI);
        const tx = s.x - s.vx * 0.16, ty = s.y - s.vy * 0.16;
        const g = ctx.createLinearGradient(s.x, s.y, tx, ty);
        g.addColorStop(0, `rgba(255,245,225,${0.9 * a})`); g.addColorStop(1, 'rgba(255,245,225,0)');
        ctx.globalAlpha = 1;
        ctx.strokeStyle = g; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
        if (s.life > 1.1) shooting.splice(i, 1);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      labels.style.transform = `translate3d(${parX}px,${parY}px,0)`;
      if (nowEl.classList.contains('is-on')) {
        nowEl.style.transform = `translate3d(${(nowEl._x + parX).toFixed(1)}px,${(nowEl._y + parY).toFixed(1)}px,0)`;
        if (U.time - nowT > (playing ? 2.4 : 1.2)) nowEl.classList.remove('is-on');
      }
      if (L) L.cities.forEach((c) => {
        if (!c._el) return;
        const on = c.first <= tCut;
        c._el.classList.toggle('is-dim', !on);
      });
    }

    S.enter = function () {
      if (S._stale) { S._stale = false; resize(); }
      if (!S.running) { S.running = true; U.loop.add(tick, true); }
      if (!W) resize();
      appear = 0;
      S._tlReset && S._tlReset();
      if (!opts.finale && !S._walked) { S._walked = true; S.play(); }
    };
    S.leave = function () {
      setTimeout(() => { if (!S._active) { S.running = false; U.loop.remove(tick); } }, 1300);
      overCanvas = false; setStarHover(-1);
    };
    // fewer pixels when frames come slowly: now if this chapter is on screen, otherwise when she next comes here
    U.on('quality', () => { if (!W) return; if (S.running) resize(); else S._stale = true; });
    S.resize = () => { LAYOUT_CACHE = {}; resize(); };
    S.userStars = userStars;
    S.nextXY = () => S._nextXY;
    addEventListener('resize', () => { if (S.running || W) { LAYOUT_CACHE = {}; resize(); } });
    resize();
    return S;
  };
})();
