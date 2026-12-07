/* ==========================================================================
   开场 · 初雪 — before the window, the first snow of the year.
   a dark page where snow slowly starts to fall, a date, a few words.
   one click lets her in (and wakes the music up — browsers need that click).
   the first time it says 下雪了; later visits greet her by the time of day,
   and on the days that matter (your anniversary, every 19th, Christmas…)
   it says something for that day.
   ========================================================================== */
(function () {
  const Gate = (window.Gate = { open: false });
  const C = U.C;
  let root, cv, ctx, W = 0, H = 0, dpr = 1, flakes = [], t0 = 0, running = false, done = false, papers = [];

  const pad = U.pad;
  const md = (m, d) => `${pad(m)}-${pad(d)}`;

  const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})/;
  const dayIdx = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  // days from today until the next time it is month m, day d (0 = today)
  const until = (m, d) => {
    const T = U.today;
    let k = dayIdx(T.y, m, d) - U.todayDay;
    if (k < 0) k = dayIdx(T.y + 1, m, d) - U.todayDay;
    return k;
  };
  const bday = () => { const b = /^(\d{1,2})-(\d{1,2})$/.exec(C.birthday || ''); return b ? [+b[1], +b[2]] : null; };

  // a small line under the date when something is coming up (only the nearest one)
  function soon() {
    const O = (C.opening || {}).soon || {}, S = U.since, T = U.today;
    const c = [];
    const add = (n, max, txt) => { if (txt && n >= 1 && n <= max) c.push([n, txt]); };
    if (S) {
      const n = until(S.m, S.d), yrs = T.y - S.y + (dayIdx(T.y, S.m, S.d) < U.todayDay ? 1 : 0);
      if (yrs >= 1) add(n, 60, (O.since || '').replace('{years}', yrs));
      // the next 19th
      let y = T.y, m = T.m;
      if (T.d >= S.d) { m++; if (m > 12) { m = 1; y++; } }
      const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();   // the 31st in a 30-day month is the 30th
      const nm = dayIdx(y, m, Math.min(S.d, dim)) - U.todayDay;
      const months = (y - S.y) * 12 + (m - S.m);
      if (months >= 1 && months % 12) add(nm, 6, (O.monthly || '').replace('{months}', months));
    }
    const g = ISO.exec(C.gift || '');
    if (g) { const n = until(+g[2], +g[3]); if (U.todayDay + n > dayIdx(+g[1], +g[2], +g[3])) add(n, 30, O.gift); }
    const b = bday();
    if (b) add(until(b[0], b[1]), 30, O.birthday);
    add(until(12, 25), 24, O.christmas);
    // the next chapter that is still waiting for its day (after Christmas, so a tie goes to Christmas)
    const nx = window.Story && Story.next();
    if (nx) add(nx.n, 10, nx.n === 1 ? (O.chapterTomorrow || O.chapter) : O.chapter);
    c.sort((a, b) => a[0] - b[0]);
    return c.length ? c[0][1].replace('{n}', `<b>${c[0][0]}</b>`) : '';
  }

  // 那年今天: a photo from this day in an earlier year; otherwise one picked by the date
  function photo() {
    const M = U.M, items = (M.items || []).filter((x) => x.kind !== 'video' && x.thumb);
    if (!items.length) return null;
    const T = U.today, O = C.opening || {};
    const same = items.filter((x) => { const t = U.parseT(x.t); return t && t.mo === T.m && t.d === T.d && t.y < T.y; });
    if (same.length) {
      const p = same.find((x) => x.star) || same[U.todayDay % same.length];
      return { it: p, cap: (O.onThisDay || '').replace('{n}', T.y - U.parseT(p.t).y) };
    }
    // the same photo all day, a different one tomorrow (favourites a little more often)
    const pool = items.filter((x) => x.star);
    const list = pool.length >= 12 && U.todayDay % 3 ? pool : items;
    let h = U.todayDay * 2654435761 % 4294967296;
    h = (h ^ (h >>> 13)) >>> 0;
    return { it: list[h % list.length], cap: O.photoOfDay || '' };
  }

  // which words to say today
  function words() {
    const O = C.opening || {};
    const first = !U.store.get('firstOpen', null);
    const T = U.today, S = U.since;
    let w = Object.assign({}, first ? O.first : O.again);
    const days = O.days || {};
    if (!first) {
      const g = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(C.gift || '');
      let special = null;
      if (S && T.m === S.m && T.d === S.d && T.y > S.y) special = days.since;
      else if (g && T.m === +g[2] && T.d === +g[3] && T.y > +g[1]) special = days.gift;
      else if (bday() && T.m === bday()[0] && T.d === bday()[1] && days.birthday) special = days.birthday;
      else if (days[md(T.m, T.d)]) special = days[md(T.m, T.d)];
      else if (S && T.d === S.d && U.monthsTogether() > 0) special = days.monthly;
      if (special) w = Object.assign(w, special);
    }
    // Christmas Day, until the present is opened: the opening screen is the present
    if (window.Xmas && Xmas.giftToday()) { w = Object.assign(w, (C.xmas || {}).gate || {}, Xmas.late() ? (C.xmas || {}).gateLate || {} : {}); w.xmas = true; }
    w.go = w.xmas && w.go ? w.go : first ? O.go : (O.goAgain || O.go);
    w.tip = first ? O.tip : (O.tipAgain || O.tip || '').replace('{n}', (U.store.get('visits', 0) || 0) + 1);
    w.soon = first ? '' : soon();
    w.photo = first || w.xmas ? null : photo();
    w.first = first;
    return w;
  }

  function resize() {
    const ow = W, oh = H;
    W = innerWidth; H = innerHeight;
    dpr = U.dpr(1.5, 'light');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const n = Math.min(420, Math.round((W * H) / 6500));
    if (!flakes.length || !ow || !oh) { flakes = Array.from({ length: n }, (_, i) => newFlake(true, i < n * 0.08)); return; }
    // turned sideways, or the address bar came and went: the snow already falling stays where it was
    flakes.forEach((f) => { f.x *= W / ow; f.y *= H / oh; f.vy *= H / oh; });
    while (flakes.length < n) flakes.push(newFlake(true, false));
    if (flakes.length > n) flakes.length = n;
  }
  function newFlake(anywhere, bokeh) {
    const z = bokeh ? U.rand(0.85, 1) : Math.pow(Math.random(), 1.6);
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : -20,
      z, r: bokeh ? U.rand(5, 13) : 0.5 + z * 2.1, bokeh,
      vy: (bokeh ? 34 : 14 + z * 40) * (H / 900), ph: Math.random() * 6.28,
      born: anywhere ? U.rand(0, 7) : 0,       // the snow starts slowly: each flake waits its turn
    };
  }
  const SOFT = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.45, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  })();

  // the snowflakes she cut and kept (flake.js) fall with the snow, slowly turning
  function loadPapers() {
    const list = (U.store.get('flakes', []) || []).slice(0, 4);
    papers = list.map((src, i) => {
      const im = new Image(); im.src = src;
      // the newest one comes into sight soon after the snow starts; the others a little later
      return { im, x: W * (0.15 + Math.random() * 0.7), y: i ? -60 - H * (0.1 + i * 0.4) : H * 0.04, s: (38 + Math.random() * 22) * Math.max(0.8, U.ui), r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.7, vy: 22 + Math.random() * 14, ph: Math.random() * 6, a: 0 };
    });
  }
  function drawPapers(dt, t) {
    if (!papers.length || t < 2.5) return;
    for (const p of papers) {
      p.y += p.vy * dt * (H / 900); p.x += Math.sin(U.time * 0.5 + p.ph) * 14 * dt; p.r += p.vr * dt;
      if (p.y > H + p.s) { p.y = -p.s - Math.random() * H * 0.6; p.x = W * (0.1 + Math.random() * 0.8); }
      if (!p.im.complete || !p.im.naturalWidth) continue;
      p.a = Math.min(1, p.a + dt / 2);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.globalAlpha = 0.9 * p.a;
      ctx.drawImage(p.im, -p.s / 2, -p.s / 2, p.s, p.s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function tick(dt) {
    if (!running) return;
    const t = U.time - t0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const P = U.pointer, wind = (P.x / W - 0.5) * 18;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (const f of flakes) {
      if (t < f.born) continue;
      const a = Math.min(1, (t - f.born) / 2);
      f.y += f.vy * dt;
      f.x += (Math.sin(U.time * 0.6 + f.ph) * 10 * (0.4 + f.z) + wind * f.z) * dt;
      if (f.y > H + 20) { Object.assign(f, newFlake(false, f.bokeh)); f.born = 0; }
      if (f.bokeh) {
        ctx.globalAlpha = 0.5 * a;
        const s = f.r * 2.4;
        ctx.drawImage(SOFT, f.x - s, f.y - s, s * 2, s * 2);
      } else if (a >= 1) {
        ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, 6.283);
      }
    }
    ctx.globalAlpha = 0.75;
    ctx.fill();
    // the ones still fading in
    for (const f of flakes) {
      if (f.bokeh || t < f.born) continue;
      const a = (t - f.born) / 2;
      if (a >= 1) continue;
      ctx.globalAlpha = 0.75 * a;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawPapers(dt, t);
  }

  function enter() {
    if (done) return;
    done = true;
    window.AudioFX && (AudioFX.start(), AudioFX.bell && AudioFX.bell());
    U.store.set('firstOpen', U.store.get('firstOpen', null) || `${U.today.y}-${pad(U.today.m)}-${pad(U.today.d)}`);
    U.store.set('visits', (U.store.get('visits', 0) || 0) + 1);
    U.store.set('lastOpen', Date.now());
    root.classList.add('is-going');
    document.body.classList.remove('gated');
    Gate.open = false;
    setTimeout(() => { window.Glass && Glass.begin && Glass.begin(); }, 900);
    setTimeout(() => { running = false; U.loop.remove(tick); root.remove(); }, 2600);
    if (Gate.after) setTimeout(Gate.after, 1500);
    U.emit('begun');
  }

  Gate.init = function (show) {
    root = document.querySelector('.gate');
    if (!root) return;
    if (!show) { root.remove(); done = true; U.store.set('firstOpen', U.store.get('firstOpen', null) || `${U.today.y}-${pad(U.today.m)}-${pad(U.today.d)}`); return; }
    Gate.open = true;
    document.body.classList.add('gated');
    if (window.Glass) Glass.wait = true;
    const w = words();
    root.classList.toggle('is-first', !!w.first);
    root.classList.toggle('is-xmas', !!w.xmas);
    if (w.xmas) Gate.after = () => Xmas.play();
    Gate.xmas = !!w.xmas;
    root.querySelector('.gate__date').textContent = `${U.today.y} · ${pad(U.today.m)} · ${pad(U.today.d)}`;
    root.querySelector('.gate__pre').innerHTML = U.fill(w.pre || '');
    root.querySelector('.gate__big').innerHTML = U.fill(w.big || '');
    root.querySelector('.gate__line').innerHTML = U.fill(w.line || '').replace(/(\d[\d,]*)/g, '<b>$1</b>');
    root.querySelector('.gate__go span').innerHTML = U.fill(w.go || '');
    root.querySelector('.gate__go small').innerHTML = U.fill(w.tip || '');
    if (w.soon) {
      const s = U.el('p', 'gate__soon');
      s.innerHTML = U.fill(w.soon);
      root.querySelector('.gate__in').appendChild(s);
    }
    // a chapter that opened today: one line to go straight to it
    const fresh = window.Story ? Story.openedToday() : [];
    if (!w.first && !w.xmas && fresh.length && (C.story || {}).gateNew) {
      const k = fresh[0];
      const b = U.el('button', 'gate__adv gate__new', Story.say('gateNew', k));
      b.setAttribute('data-cursor', 'btn');
      b.addEventListener('click', () => { Gate.after = () => U.go && U.go(k); }, true);
      root.querySelector('.gate__in').appendChild(b);
    }
    const fig = root.querySelector('.gate__photo');
    if (w.photo && fig) {
      const p = w.photo.it, t = U.parseT(p.t);
      fig.hidden = false;
      fig.querySelector('img').src = p.thumb;
      fig.querySelector('figcaption').textContent = w.photo.cap || (t ? `${t.y}.${t.mo}.${t.d}` : '');
      fig.setAttribute('data-cursor', 'btn');
      fig.setAttribute('data-cursor-label', '看看');
      // clicking the photo lets her in, then opens it
      fig.addEventListener('click', () => {
        Gate.after = () => {
          const idx = U.M.items.indexOf(p);
          if (idx >= 0) U.emit('open-viewer', { list: U.M.items, index: idx, from: fig.getBoundingClientRect() });
        };
      }, true);
    }
    cv = root.querySelector('canvas');
    ctx = cv.getContext('2d');
    resize();
    loadPapers();
    addEventListener('resize', () => { if (running) resize(); });
    t0 = U.time; running = true;
    U.loop.add(tick);
    requestAnimationFrame(() => root.classList.add('is-on'));
    root.addEventListener('click', enter);
    addEventListener('keydown', (e) => { if (Gate.open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); enter(); } });
  };
})();
