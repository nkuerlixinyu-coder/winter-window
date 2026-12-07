/* ==========================================================================
   肆 · 树 — a tree in a dark room, dressed in us.
   the cursor holds a glass bauble with one of your days inside it.
   click on the tree to hang it; every bauble turns on a few more lights.
   when the lights reach the top there is a star to light, and gifts below.
   ========================================================================== */
(function () {
  const T = (window.Tree = { running: false });
  const M = U.M, C = U.C;
  const NEED = 8;            // baubles until all the lights are on
  const MAX = 64;
  const TINTS = ['#b8323a', '#d9a441', '#2f6b4f', '#2c4a8a', '#c9d1dc', '#c96f86', '#8e5bb0'];

  let root, cv, ctx, W = 0, H = 0, dpr = 1, G = null;
  let bg = null, treeDark = null, treeLit = null, box = null;
  let bulbs = [], wire = [], flakes = [], sparks = [];
  let baubles = [], pool = [], poolI = 0, held = null, made = 0;
  let light = 0, starLit = false, starT = -1, ready = 0, readyT = 0;
  let hoverB = null, hoverStar = false, lastRustle = 0, lastTink = 0, demoDone = false, demo = null;
  let hintEl, giftsEl, cardEl, headSub;
  let state = { hung: [], star: false };

  /* ---------- tiny seeded random, so the tree is the same tree every time ---------- */
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- geometry ---------- */
  function geom() {
    const upright = W / H < 0.85;
    const th = upright ? Math.min(H * 0.6, W * 1.02) : Math.min(H * 0.72, W * 0.56);
    const top = upright ? Math.max(H * 0.22, 170) : H * 0.15;
    G = { cx: W * 0.5, top, th, base: top + th, bw: th * 0.78, floor: top + th * 0.93 };
    G.starY = top - th * 0.018;
    G.starR = th * 0.052;
    G.s = th / 600;
    // the window, looking out at the same winter night as the first chapter
    G.win = upright
      ? { x: W * 0.7, y: H * 0.05, w: W * 0.22, h: Math.min(W * 0.3, H * 0.15) }
      : { x: W * 0.745, y: H * 0.13, w: Math.min(W * 0.16, 300), h: Math.min(H * 0.42, 380) };
  }
  // the silhouette: a cone made of five layered tiers
  function halfW(v) {
    const lin = 0.035 + 0.965 * v;
    const k = (v * 5 + 0.38) % 1;
    const flare = 0.72 + 0.28 * Math.pow(k, 0.75);
    return G.bw * 0.5 * lin * flare;
  }
  function inside(x, y, slack = 0.94) {
    const v = (y - G.top) / G.th;
    if (v < 0.04 || v > 0.985) return false;
    return Math.abs(x - G.cx) < halfW(v) * slack;
  }

  /* ---------- the room ---------- */
  function paintRoom() {
    const c = document.createElement('canvas');
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    const fy = G.floor;
    // wall
    let gr = g.createLinearGradient(0, 0, 0, fy);
    gr.addColorStop(0, '#0b0809'); gr.addColorStop(0.7, '#130d0b'); gr.addColorStop(1, '#17100c');
    g.fillStyle = gr; g.fillRect(0, 0, W, fy);
    // wallpaper: very faint stripes
    g.globalAlpha = 0.035;
    g.fillStyle = '#e8c9a0';
    for (let x = 0; x < W; x += 26) g.fillRect(x, 0, 1, fy);
    g.globalAlpha = 1;
    // skirting board
    g.fillStyle = '#0c0807'; g.fillRect(0, fy - 16, W, 16);
    g.fillStyle = 'rgba(255,210,160,0.05)'; g.fillRect(0, fy - 16, W, 1);
    // floor boards
    gr = g.createLinearGradient(0, fy, 0, H);
    gr.addColorStop(0, '#120c09'); gr.addColorStop(1, '#070504');
    g.fillStyle = gr; g.fillRect(0, fy, W, H - fy);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
    for (let i = 1; i < 7; i++) {
      const y = fy + (H - fy) * Math.pow(i / 7, 1.6);
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    // the window
    const { x: wx, y: wy, w: ww, h: wh } = G.win;
    gr = g.createLinearGradient(0, wy, 0, wy + wh);
    gr.addColorStop(0, '#0c1630'); gr.addColorStop(1, '#1b2442');
    g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
    // distant lights through the glass
    const r = rng(31);
    for (let i = 0; i < 26; i++) {
      const x = wx + r() * ww, y = wy + wh * (0.55 + r() * 0.45), rr = 2 + r() * 7;
      const cg = g.createRadialGradient(x, y, 0, x, y, rr);
      const warm = r() < 0.7;
      cg.addColorStop(0, warm ? 'rgba(255,190,120,0.5)' : 'rgba(170,200,255,0.4)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = cg; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    // snow on the sill outside
    g.fillStyle = 'rgba(220,230,245,0.55)';
    g.beginPath(); g.moveTo(wx, wy + wh);
    for (let x = 0; x <= ww; x += 6) g.lineTo(wx + x, wy + wh - 5 - Math.sin(x * 0.09) * 2 - r() * 2);
    g.lineTo(wx + ww, wy + wh); g.closePath(); g.fill();
    // frame + muntins
    g.strokeStyle = '#1d1410'; g.lineWidth = 10; g.strokeRect(wx - 5, wy - 5, ww + 10, wh + 10);
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.moveTo(wx, wy + wh * 0.45); g.lineTo(wx + ww, wy + wh * 0.45); g.stroke();
    g.strokeStyle = 'rgba(255,220,180,0.07)'; g.lineWidth = 1; g.strokeRect(wx - 10, wy - 10, ww + 20, wh + 20);
    // the sill inside
    g.fillStyle = '#1a120e'; g.fillRect(wx - 18, wy + wh + 5, ww + 36, 9);
    // a cold blue spill of light on the wall under the window
    const sp = g.createRadialGradient(wx + ww / 2, wy + wh * 0.6, 10, wx + ww / 2, wy + wh * 0.6, wh * 1.2);
    sp.addColorStop(0, 'rgba(90,120,190,0.07)'); sp.addColorStop(1, 'rgba(90,120,190,0)');
    g.fillStyle = sp; g.fillRect(0, 0, W, H);
    return c;
  }

  /* ---------- the tree itself, painted once into a bitmap (twice: dark and lit) ---------- */
  function paintTree(lit) {
    const pad = G.th * 0.06;
    box = { x: G.cx - G.bw * 0.56 - pad, y: G.top - pad, w: G.bw * 1.12 + pad * 2, h: G.th * 1.08 + pad * 2 };
    const c = document.createElement('canvas');
    c.width = Math.round(box.w * dpr); c.height = Math.round(box.h * dpr);
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.translate(-box.x, -box.y);
    const r = rng(20251224);
    // trunk
    const tw = G.bw * 0.07;
    const tg = g.createLinearGradient(G.cx - tw, 0, G.cx + tw, 0);
    tg.addColorStop(0, '#120a06'); tg.addColorStop(0.5, lit ? '#3a2414' : '#24170e'); tg.addColorStop(1, '#0d0704');
    g.fillStyle = tg;
    g.fillRect(G.cx - tw / 2, G.top + G.th * 0.86, tw, G.th * 0.19);
    // the dark heart of the tree, so gaps between branches read as depth, not as wall
    g.fillStyle = lit ? '#0d1a0e' : '#050c08';
    g.beginPath();
    g.moveTo(G.cx, G.top + G.th * 0.03);
    for (let i = 0; i <= 120; i++) { const v = 0.03 + 0.93 * (i / 120); g.lineTo(G.cx + halfW(v) * 0.8, G.top + v * G.th); }
    for (let i = 120; i >= 0; i--) { const v = 0.03 + 0.93 * (i / 120); g.lineTo(G.cx - halfW(v) * 0.8, G.top + v * G.th); }
    g.closePath(); g.fill();
    // sprigs, back to front
    const N = Math.min(2600, Math.round(1900 * G.s));
    const sprigs = [];
    for (let i = 0; i < N; i++) {
      const v = 0.02 + 0.98 * Math.pow(r(), 0.8);
      const a = r() * Math.PI * 2;
      const rad = 0.2 + 0.8 * Math.sqrt(r());
      sprigs.push({ v, sx: Math.sin(a), z: Math.cos(a), rad, r1: r(), r2: r(), r3: r(), r4: r() });
    }
    sprigs.sort((a, b) => a.z * a.rad - b.z * b.rad);
    g.lineCap = 'round';
    for (const s of sprigs) {
      const hw = halfW(s.v);
      const x = G.cx + s.sx * hw * s.rad;
      const y = G.top + s.v * G.th - (1 - s.rad) * G.th * 0.03;
      const depth = (s.z * s.rad + 1) / 2;               // 0 back … 1 front
      const out = s.sx >= 0 ? 1 : -1;
      const droop = 0.3 + 0.55 * s.r1;
      const ang = out > 0 ? droop : Math.PI - droop;
      const fore = 0.35 + 0.65 * Math.abs(s.sx);
      const len = (10 + 30 * s.v) * (0.65 + 0.6 * s.r2) * fore * G.s;
      // colour: deep fir green. each tier shades the one below it; the outer tips catch the light;
      // in the dark the window side is a little bluer, with the lights on everything turns warm
      const tier = (s.v * 5 + 0.38) % 1;
      const shade = 0.5 + 0.5 * Math.pow(tier, 0.8);
      let hue = 152 + s.r3 * 10, sat = 22 + s.r4 * 12;
      let li = (4 + 13 * depth * depth + 4 * (1 - s.v)) * shade * (0.55 + 0.45 * s.rad) + s.r3 * 3;
      if (!lit) { li = li * 0.8 + 4 * Math.max(0, s.sx) * depth * shade; hue += 10 * Math.max(0, s.sx); }
      else { hue = 118 - 22 * depth * s.rad + s.r3 * 10; sat += 10; li = li * 1.55 + 7 * depth * s.rad * shade; }
      const ca = Math.cos(ang), sa = Math.sin(ang);
      g.strokeStyle = `hsl(${hue.toFixed(0)},${sat.toFixed(0)}%,${Math.max(2, li - 3).toFixed(1)}%)`;
      g.lineWidth = 1.2 * G.s;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + ca * len, y + sa * len); g.stroke();
      // needles
      const n = Math.max(3, Math.round(len / (2.4 * G.s)));
      g.beginPath();
      for (let j = 1; j <= n; j++) {
        const t = j / n;
        const px = x + ca * len * t, py = y + sa * len * t;
        const nl = (3.2 + 3.2 * ((j * 7.3 + s.r1 * 10) % 1)) * G.s * (1 - t * 0.35);
        const spread = 0.85 + 0.25 * ((j * 3.1 + s.r2 * 10) % 1);
        g.moveTo(px, py); g.lineTo(px + Math.cos(ang - spread) * nl, py + Math.sin(ang - spread) * nl);
        g.moveTo(px, py); g.lineTo(px + Math.cos(ang + spread) * nl, py + Math.sin(ang + spread) * nl);
      }
      g.strokeStyle = `hsl(${hue.toFixed(0)},${sat.toFixed(0)}%,${li.toFixed(1)}%)`;
      g.lineWidth = 0.9 * G.s;
      g.stroke();
      // a dusting of frost on some of the upper, front tips
      if (s.r4 < 0.14 && depth > 0.45 && s.v < 0.85) {
        g.strokeStyle = lit ? 'rgba(255,236,210,0.22)' : 'rgba(205,220,240,0.2)';
        g.lineWidth = 1.4 * G.s;
        g.beginPath(); g.moveTo(x + ca * len * 0.55, y + sa * len * 0.55 - 1); g.lineTo(x + ca * len, y + sa * len - 1); g.stroke();
      }
    }
    // the wire of the light string, draped over the front of the tree
    g.lineWidth = 1 * G.s;
    for (let i = 1; i < wire.length; i++) {
      const a = wire[i - 1], b = wire[i];
      if (a.z < -0.05 || b.z < -0.05) continue;
      g.strokeStyle = `rgba(${lit ? '40,34,22' : '12,16,14'},${(0.45 + 0.45 * b.z).toFixed(2)})`;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    return c;
  }

  /* ---------- the light string ---------- */
  function buildLights() {
    wire = []; bulbs = [];
    const turns = 5.4, n = 900;
    const r = rng(1225);
    const hook = Math.PI / 2.7;
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const v = 0.07 + 0.88 * s;
      const th = s * turns * Math.PI * 2 + 0.9;
      const hw = halfW(v) * 0.93;
      const sag = Math.sin(((th % hook) / hook) * Math.PI) * 0.016 * G.th;
      wire.push({ x: G.cx + Math.sin(th) * hw, y: G.top + v * G.th + sag, z: Math.cos(th), s });
    }
    for (let i = 3; i < wire.length; i += 6) {
      const p = wire[i];
      if (p.z < -0.12) continue;
      bulbs.push({ x: p.x, y: p.y + 2 * G.s, z: p.z, s: p.s, on: 0, want: 0, ph: r() * 10, sp: 0.6 + r() * 1.8, amber: r() < 0.3 });
    }
  }

  /* ---------- glass baubles with a day inside ---------- */
  // ball sizes: big enough to see who is in the photo
  const radFor = (i) => (22 + ((i * 7) % 5) * 2.2) * G.s;
  const lenFor = (i) => (8 + ((i * 5) % 4) * 4) * G.s;
  function makeSprite(img, rad, tint, hi) {
    const S = hi ? Math.min(4, dpr * 2.8) : Math.min(3, dpr * 1.5);
    const capH = rad * 0.34;
    const w = rad * 2, h = capH + rad * 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * S); c.height = Math.ceil(h * S);
    const g = c.getContext('2d');
    g.scale(S, S);
    const cx = rad, cy = capH + rad * 0.94;
    g.save();
    g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.clip();
    g.fillStyle = tint; g.fillRect(0, 0, w, h);
    if (img) {
      const ar = img.width / img.height, D = rad * 2 * 1.06;
      const dw = ar > 1 ? D * ar : D, dh = ar > 1 ? D : D / ar;
      g.globalAlpha = 0.97;
      g.drawImage(img, cx - dw / 2, cy - dh / 2 - rad * 0.04, dw, dh);
      g.globalAlpha = 1;
    }
    // the coloured glass
    g.globalAlpha = img ? 0.1 : 0.22; g.fillStyle = tint; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    // a sphere: dark at the rim
    let gr = g.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.1, cx, cy, rad);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.06)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = tint; g.globalAlpha = 0.6; g.lineWidth = rad * 0.09;
    g.beginPath(); g.arc(cx, cy, rad * 0.95, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    // soft window highlight + a sharp one
    gr = g.createRadialGradient(cx - rad * 0.38, cy - rad * 0.42, 0, cx - rad * 0.38, cy - rad * 0.42, rad * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.save(); g.translate(cx - rad * 0.42, cy - rad * 0.5); g.rotate(-0.7);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath(); g.ellipse(0, 0, rad * 0.16, rad * 0.07, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    // warm bounce from below
    gr = g.createRadialGradient(cx + rad * 0.3, cy + rad * 0.75, 0, cx + rad * 0.3, cy + rad * 0.75, rad * 0.6);
    gr.addColorStop(0, 'rgba(255,210,160,0.22)'); gr.addColorStop(1, 'rgba(255,210,160,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.restore();
    // the metal cap and its loop
    const cw = rad * 0.5;
    gr = g.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0);
    gr.addColorStop(0, '#5a4220'); gr.addColorStop(0.35, '#f0d088'); gr.addColorStop(0.6, '#a07c3a'); gr.addColorStop(1, '#3e2e14');
    g.fillStyle = gr;
    g.fillRect(cx - cw / 2, capH * 0.42, cw, capH * 0.72);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    for (let i = 1; i < 5; i++) g.fillRect(cx - cw / 2 + (cw * i) / 5, capH * 0.42, 0.6, capH * 0.72);
    g.strokeStyle = '#c9a75e'; g.lineWidth = Math.max(0.8, rad * 0.06);
    g.beginPath(); g.arc(cx, capH * 0.3, capH * 0.22, 0, Math.PI * 2); g.stroke();
    return { c, w, h, capH, cy };
  }

  function buildPool() {
    // one day per bauble, in the order they happened; the best-looking photo of each day
    const byDay = new Map();
    M.items.forEach((it) => {
      if (it.kind === 'video') return;
      const t = U.parseT(it.t);
      const k = `${t.y}-${t.mo}-${t.d}`;
      const score = (it.star ? 2 : 0) + (it.kind === 'live' ? 0.3 : 0) - Math.abs((it.lum || 0.45) - 0.48) * 2;
      const cur = byDay.get(k);
      if (!cur || score > cur.score) byDay.set(k, { it, score });
    });
    let days = [...byDay.values()].map((d) => d.it).sort((a, b) => a.ts - b.ts);
    if (days.length > MAX) {
      const step = days.length / MAX;
      days = Array.from({ length: MAX }, (_, i) => days[Math.floor(i * step)]);
    }
    pool = days;
  }
  function newBauble(it, i) {
    const rad = radFor(i);
    const b = { it, k: i, rad, tint: TINTS[i % TINTS.length], L: lenFor(i), ang: 0, av: 0, sprite: null, born: U.time, u: 0, v: 0, pop: 0 };
    U.loadImg(it.thumb).then((img) => { b.img = img; b.sprite = makeSprite(img, b.rad, b.tint); }).catch(() => { b.sprite = makeSprite(null, b.rad, b.tint); });
    b.sprite = makeSprite(null, b.rad, b.tint);
    return b;
  }
  function nextHeld() {
    if (baubles.length >= Math.min(MAX, pool.length)) { held = null; return; }
    const used = new Set(baubles.map((b) => b.it.id));
    while (poolI < pool.length && used.has(pool[poolI].id)) poolI++;
    if (poolI >= pool.length) { held = null; return; }
    held = newBauble(pool[poolI], made++);
    held.x = U.pointer.x; held.y = U.pointer.y;
    poolI++;
  }

  function anchorXY(b) { return [G.cx + b.u * G.th, G.top + b.v * G.th]; }
  // where the glass ball is on screen, given where its thread is tied
  function ballC(b, ax, ay) {
    const sp = b.sprite, d = b.L + (sp.cy - sp.capH * 0.15) * (b.sc || 1);
    return [ax - Math.sin(b.ang) * d, ay + Math.cos(b.ang) * d];
  }
  function attach(b, x, y) {
    b.u = (x - G.cx) / G.th; b.v = (y - G.top) / G.th;
    b.av += U.clamp(U.pointer.vx * 0.002, -4, 4);
    b.pop = 1;
    baubles.push(b);
    sortBaubles();
    window.AudioFX && AudioFX.ting(baubles.length, 0.6);
    save();
    if (baubles.length >= 3 && hintEl && !readyT && !starLit) hintEl.classList.add('is-gone');
  }
  function hang(x, y) {
    if (!held) return;
    attach(held, x, y);
    nextHeld();
  }
  function sortBaubles() { baubles.sort((a, b) => a.v - b.v); }

  /* ---------- persistence ---------- */
  function save() {
    state.hung = baubles.map((b) => ({ id: b.it.id, u: +b.u.toFixed(4), v: +b.v.toFixed(4), k: b.k }));
    state.star = starLit;
    U.store.set('tree', state);
  }
  function restore() {
    const s = U.store.get('tree');
    if (!s || !Array.isArray(s.hung)) return;
    const byId = new Map(M.items.map((it) => [it.id, it]));
    s.hung.forEach((h, i) => {
      const it = byId.get(h.id);
      if (!it) return;
      const b = newBauble(it, h.k != null ? h.k : made);
      made = Math.max(made, (h.k != null ? h.k : made) + 1);
      b.u = h.u; b.v = h.v; b.pop = 0;
      baubles.push(b);
    });
    sortBaubles();
    if (baubles.length) demoDone = true;
    light = Math.min(1, baubles.length / NEED);
    bulbs.forEach((b) => { if (1 - b.s < light) b.on = b.want = 1; });
    if (s.star) { starLit = true; starT = -10; }
    state = s;
  }

  /* ---------- lighting the star ---------- */
  function lightStar() {
    starLit = true; starT = U.time;
    U.buzz(40);
    for (let i = 0; i < 140; i++) {
      const a = Math.random() * Math.PI * 2, sp = U.rand(80, 520) * G.s;
      sparks.push({ x: G.cx, y: G.starY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0, max: U.rand(0.5, 1.6) });
    }
    window.AudioFX && (AudioFX.swell(), AudioFX.bells(1.2), AudioFX.song('jingle'));
    root.classList.add('is-lit');
    setHint((C.tree || {}).gifts || '');
    save();
  }

  function setHint(txt) {
    if (!hintEl) return;
    hintEl.classList.add('is-gone');
    setTimeout(() => { hintEl.innerHTML = U.fill(txt); hintEl.classList.toggle('is-gone', !txt); }, 700);
  }

  /* ---------- the cursor label, driven from the canvas ---------- */
  function label(txt) {
    const cur = U.cursor;
    if (!cur.el) return;
    if ((cur.label.textContent || '') === (txt || '')) return;
    cur.label.textContent = txt || '';
    cur.el.classList.toggle('has-label', !!txt);
    cur.sync && cur.sync();
  }

  /* ---------- drawing ---------- */
  let GLOW = null, GLOW2 = null;
  function glowSprite(rgb) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.18, `rgba(${rgb},0.55)`); gr.addColorStop(0.5, `rgba(${rgb},0.12)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return c;
  }

  function drawStar(x, y, R, lit, t) {
    ctx.save();
    ctx.translate(x, y);
    const k = lit ? Math.min(1, (t - starT) / 0.9) : 0;
    if (lit) {
      ctx.globalCompositeOperation = 'lighter';
      const s = R * (7 + Math.sin(t * 2) * 0.6) * (0.4 + 0.6 * k);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(GLOW, -s, -s, s * 2, s * 2);
      // long-exposure rays
      ctx.rotate(t * 0.05);
      for (let i = 0; i < 8; i++) {
        const long = i % 2 === 0;
        const len = R * (long ? 5.5 : 2.6) * (0.6 + 0.4 * k);
        const gr = ctx.createLinearGradient(0, 0, len, 0);
        gr.addColorStop(0, 'rgba(255,236,200,0.7)'); gr.addColorStop(1, 'rgba(255,236,200,0)');
        ctx.strokeStyle = gr; ctx.lineWidth = long ? 1.6 : 1;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
        ctx.rotate(Math.PI / 4);
      }
      ctx.rotate(-t * 0.05);
      ctx.globalCompositeOperation = 'source-over';
    } else if (ready > 0) {
      // it is waiting for her
      ctx.globalCompositeOperation = 'lighter';
      const p = 0.5 + 0.5 * Math.sin(t * 2.6);
      ctx.globalAlpha = ready * (0.25 + 0.35 * p);
      const s = R * (3 + p);
      ctx.drawImage(GLOW, -s, -s, s * 2, s * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? R * 0.42 : R;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    const gr = ctx.createLinearGradient(-R, -R, R, R);
    if (lit) { gr.addColorStop(0, '#fffaf0'); gr.addColorStop(0.5, '#ffe3a8'); gr.addColorStop(1, '#f6b860'); }
    else { gr.addColorStop(0, '#7a6440'); gr.addColorStop(0.5, '#4a3a22'); gr.addColorStop(1, '#2a2014'); }
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = lit ? 'rgba(255,250,230,0.9)' : `rgba(255,220,160,${0.18 + ready * 0.4})`;
    ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  function drawBauble(b, ax, ay, scale, t, alpha) {
    let sp = b.sprite;
    if (!sp) return;
    if (scale > 1.25 && b.img) { if (!b.hi) b.hi = makeSprite(b.img, b.rad, b.tint, true); sp = b.hi; }
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.translate(ax, ay);
    ctx.rotate(b.ang);
    // thread
    ctx.strokeStyle = 'rgba(230,200,150,0.55)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, b.L + 1); ctx.stroke();
    ctx.translate(0, b.L);
    ctx.scale(scale, scale);
    ctx.drawImage(sp.c, -sp.w / 2, -sp.capH * 0.15, sp.w, sp.h);
    // the tree lights reflected in the glass
    if (light > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      const k = light * (0.6 + 0.4 * Math.sin(t * 2.3 + b.rad));
      ctx.globalAlpha = k * 0.8;
      const cy = sp.cy - sp.capH * 0.15;
      [[0.32, -0.1], [0.12, 0.38], [-0.3, 0.3]].forEach(([dx, dy], i) => {
        const s = b.rad * (i ? 0.22 : 0.3);
        ctx.drawImage(GLOW2, dx * b.rad - s, cy + dy * b.rad - s, s * 2, s * 2);
      });
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  function stamp(it, x, y, a) {
    const t = U.parseT(it.t);
    ctx.font = `${Math.round(11 * Math.max(0.9, G.s))}px XMono, monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255,138,61,${a})`;
    ctx.shadowColor = 'rgba(255,120,40,0.7)'; ctx.shadowBlur = 6;
    ctx.fillText(`'${String(t.y).slice(2)} ${U.pad(t.mo)} ${U.pad(t.d)}`, x, y);
    ctx.shadowBlur = 0;
  }

  function tick(dt, t) {
    if (!T.running || !G) return;
    if (!treeDark) paint();
    const P = U.pointer;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(bg, 0, 0, W, H);

    // snow outside the window
    const wn = G.win;
    ctx.save();
    ctx.beginPath(); ctx.rect(wn.x, wn.y, wn.w, wn.h); ctx.clip();
    ctx.fillStyle = '#e8eefa';
    flakes.forEach((f) => {
      f.y += (12 + f.z * 26) * dt;
      f.x += Math.sin(t * 0.8 + f.p) * 6 * dt;
      if (f.y > wn.y + wn.h) { f.y = wn.y - 4; f.x = wn.x + Math.random() * wn.w; }
      ctx.globalAlpha = 0.25 + f.z * 0.55;
      ctx.beginPath(); ctx.arc(f.x, f.y, 0.5 + f.z * 1.3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    ctx.globalAlpha = 1;

    // lights follow the number of baubles; the star waits until they reach the top
    const target = Math.min(1, baubles.length / NEED);
    light = U.damp(light, target, 1.6, dt);
    let newly = 0;
    bulbs.forEach((b) => {
      const want = 1 - b.s < light + 0.001 ? 1 : 0;
      if (want && !b.want) newly++;
      b.want = want;
      b.on = U.damp(b.on, want, 7, dt);
    });
    if (newly && window.AudioFX && t - lastTink > 0.05) { lastTink = t; AudioFX.chime(Math.floor(U.rand(8, 14)), 0.12); }
    const glowAmt = light * 0.75 + (starLit ? 0.35 : 0);
    ready = U.damp(ready, !starLit && light > 0.985 ? 1 : 0, 2, dt);
    if (ready > 0.5 && !readyT) { readyT = t; setHint((C.tree || {}).star || ''); }

    // warm light in the room
    if (glowAmt > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      let gr = ctx.createRadialGradient(G.cx, G.top + G.th * 0.55, 0, G.cx, G.top + G.th * 0.55, G.th * 1.05);
      gr.addColorStop(0, `rgba(255,150,70,${0.16 * glowAmt})`); gr.addColorStop(0.5, `rgba(255,120,50,${0.06 * glowAmt})`); gr.addColorStop(1, 'rgba(255,120,50,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      gr = ctx.createRadialGradient(G.cx, G.floor + 30, 0, G.cx, G.floor + 30, G.bw * 1.1);
      gr.addColorStop(0, `rgba(255,170,90,${0.14 * glowAmt})`); gr.addColorStop(1, 'rgba(255,170,90,0)');
      ctx.save(); ctx.translate(0, G.floor + 30); ctx.scale(1, 0.32); ctx.translate(0, -(G.floor + 30));
      ctx.fillStyle = gr; ctx.fillRect(0, G.floor - G.bw, W, G.bw * 2.4); ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }

    // the tree
    ctx.drawImage(treeDark, box.x, box.y, box.w, box.h);
    if (treeLit && light > 0.01) {
      ctx.globalAlpha = Math.min(1, light * 0.85 + (starLit ? 0.15 : 0));
      ctx.drawImage(treeLit, box.x, box.y, box.w, box.h);
      ctx.globalAlpha = 1;
    }

    // bulbs
    ctx.globalCompositeOperation = 'lighter';
    bulbs.forEach((b, i) => {
      const d = 0.55 + 0.45 * (b.z + 1) / 2;
      if (b.on < 0.02) {
        ctx.globalAlpha = 0.18 * d;
        ctx.fillStyle = '#e8d8c0';
        ctx.fillRect(b.x - 0.8, b.y - 0.8, 1.6, 1.6);
        return;
      }
      let tw = 0.78 + 0.22 * Math.sin(t * b.sp + b.ph);
      if (starLit) tw *= 0.65 + 0.35 * Math.max(0, Math.sin(t * 3.2 - b.s * 34));
      const a = b.on * tw * d;
      const R = 15 * G.s * (0.8 + 0.3 * d);
      ctx.globalAlpha = a * 0.75;
      ctx.drawImage(b.amber ? GLOW2 : GLOW, b.x - R, b.y - R, R * 2, R * 2);
      ctx.globalAlpha = Math.min(1, a * 1.2);
      ctx.drawImage(GLOW, b.x - 2.6, b.y - 2.6, 5.2, 5.2);
    });
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // star
    const sx = G.cx, sy = G.starY;
    hoverStar = !starLit && ready > 0.6 && Math.hypot(P.x - sx, P.y - sy) < G.starR * 2.2;
    drawStar(sx, sy, G.starR * (hoverStar ? 1.12 : 1), starLit, t);

    // baubles: swing like small pendulums; brushing past them sets them going
    const overUI = !!U.cursor.hover;
    const speed = Math.hypot(P.vx, P.vy);
    // the one already looked at keeps the hover while the pointer is anywhere on its enlarged glass
    const lastHoverB = hoverB;
    hoverB = null;
    if (lastHoverB && !overUI && P.active) {
      const [ax, ay] = anchorXY(lastHoverB);
      const [bx, by] = ballC(lastHoverB, ax, ay);
      if (Math.hypot(P.x - bx, P.y - by) < lastHoverB.rad * Math.max(1.25, (lastHoverB.sc || 1) * 1.02)) hoverB = lastHoverB;
    }
    for (let i = baubles.length - 1; i >= 0; i--) {
      const b = baubles[i];
      const [ax, ay] = anchorXY(b);
      const [bx, by] = ballC(b, ax, ay);
      const dist = Math.hypot(P.x - bx, P.y - by);
      if (!hoverB && !overUI && P.active && dist < b.rad * 1.25) hoverB = b;
      if (P.active && dist < b.rad + 34 && speed > 60) b.av -= P.vx * 0.00035 * (1 - dist / (b.rad + 34)) * 60 * dt;
    }
    baubles.forEach((b) => {
      const Lp = (b.L + b.sprite.cy) / 60;
      b.av += (-(9.8 / Lp) * Math.sin(b.ang) - b.av * 1.1) * dt;
      b.av = U.clamp(b.av, -6, 6);
      b.ang += b.av * dt;
      b.pop = Math.max(0, b.pop - dt * 2.5);
      const [ax, ay] = anchorXY(b);
      const sc = (b === hoverB ? 2.5 : 1) * (1 + Math.sin(b.pop * Math.PI) * 0.18);
      b.sc = U.damp(b.sc || 1, sc, b === hoverB ? 9 : 12, dt);
    });
    baubles.slice().sort((a, b) => (a.sc || 1) - (b.sc || 1)).forEach((b) => {
      const [ax, ay] = anchorXY(b);
      drawBauble(b, ax, ay, b.sc, t);
    });
    if (hoverB) {
      const [ax, ay] = anchorXY(hoverB);
      const [bx, by] = ballC(hoverB, ax, ay);
      const k = U.clamp(((hoverB.sc || 1) - 1) / 1.5, 0, 1);
      stamp(hoverB.it, bx, by + hoverB.rad * (hoverB.sc || 1) + 16, 0.95);
      ctx.font = `${Math.round(13 * Math.max(0.9, G.s))}px XKai, KaiTi, serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255,236,214,${0.75 * k})`;
      ctx.fillText((C.tree || {}).look || '点一下，看看这天', bx, by + hoverB.rad * (hoverB.sc || 1) + 38);
    }

    // rustle when the hand moves through the branches
    if (P.active && inside(P.x, P.y, 1) && speed > 500 && t - lastRustle > 0.14 && window.AudioFX) {
      lastRustle = t; AudioFX.rustle(Math.min(1, speed / 2200));
    }

    // the bauble in her hand
    const showHeld = held && !overUI && !hoverB && !hoverStar && !cardEl.classList.contains('is-on') && !demo;
    if (held) {
      const ax = P.x, ay = P.y;
      const axl = (P.vx - (held.pvx || 0)) / Math.max(dt, 1e-3);
      held.pvx = P.vx;
      const Lp = (held.L + held.sprite.cy) / 60;
      held.av += (-(9.8 / Lp) * Math.sin(held.ang) + (axl / 60 / Lp) * 0.02 * Math.cos(held.ang) - held.av * 1.6) * dt;
      held.av = U.clamp(held.av, -8, 8);
      held.ang = U.clamp(held.ang + held.av * dt, -1.1, 1.1);
      held.fade = U.damp(held.fade || 0, showHeld && P.active ? 1 : 0, 10, dt);
      if (held.fade > 0.01) {
        drawBauble(held, ax, ay, 1, t, held.fade);
        const [bx, by] = ballC(held, ax, ay);
        stamp(held.it, bx, by + held.rad + 16, 0.75 * held.fade);
      }
    }

    // the first one, hung by somebody else so she can see how it's done
    if (demo) {
      demo.t += dt;
      const k = U.ease.inOutCubic(Math.min(1, demo.t / 1.5));
      const x = U.lerp(demo.x0, demo.x1, k), y = U.lerp(demo.y0, demo.y1, k) - Math.sin(k * Math.PI) * G.th * 0.15;
      demo.b.ang = Math.sin(demo.t * 5) * 0.25 * (1 - k);
      drawBauble(demo.b, x, y, 1, t);
      if (demo.t >= 1.5) {
        attach(demo.b, demo.x1, demo.y1);
        demo = null;
      }
    }

    // sparks from the star
    if (sparks.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life += dt;
        const px = s.x, py = s.y;
        s.vy += 160 * dt; s.vx *= 1 - dt * 1.2; s.vy *= 1 - dt * 0.8;
        s.x += s.vx * dt; s.y += s.vy * dt;
        const k = s.life / s.max;
        if (k >= 1) { sparks.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(255,${Math.round(U.lerp(240, 150, k))},${Math.round(U.lerp(200, 70, k))},${(1 - k).toFixed(2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(s.x, s.y); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // what the cursor says
    if (cardEl.classList.contains('is-on') || overUI) label(null);
    else if (hoverB) label(null);   // the enlarged ball must not be covered: its hint is drawn under it
    else if (hoverStar) label((C.tree || {}).light || '点亮它');
    else label(null);
  }

  /* ---------- gifts under the tree ---------- */
  function buildGifts() {
    giftsEl.innerHTML = '';
    const gifts = ((C.tree || {}).presents || []).slice(0, 4);
    const looks = [
      { w: 0.17, h: 0.12, x: -0.37, c: 'g--berry' },
      { w: 0.13, h: 0.15, x: 0.2, c: 'g--ivory' },
      { w: 0.11, h: 0.085, x: -0.13, c: 'g--pine' },
      { w: 0.1, h: 0.1, x: 0.36, c: 'g--gold' },
    ];
    gifts.forEach((gf, i) => {
      const L = looks[i % looks.length];
      const b = U.el('button', 'gift ' + L.c, '<span class="gift__lid"></span><span class="gift__box"></span><span class="gift__bow"><i></i><i></i></span>');
      b.setAttribute('data-cursor', 'btn');
      b.setAttribute('data-cursor-label', (C.tree || {}).open || '拆开');
      b.setAttribute('aria-label', gf.title || '礼物');
      b.dataset.i = i;
      b.dataset.x = L.x; b.dataset.w = L.w; b.dataset.h = L.h;
      b.style.setProperty('--d', (0.25 + i * 0.22) + 's');
      b.addEventListener('click', (e) => { e.stopPropagation(); openGift(b, gf); });
      giftsEl.appendChild(b);
    });
    placeGifts();
  }
  function placeGifts() {
    U.$$('.gift', giftsEl).forEach((b) => {
      const w = +b.dataset.w * G.th, h = +b.dataset.h * G.th;
      b.style.width = w + 'px'; b.style.height = h + 'px';
      b.style.left = (G.cx + +b.dataset.x * G.th - w / 2) + 'px';
      b.style.top = (G.base + G.th * 0.035 - h) + 'px';
    });
  }
  function openGift(b, gf) {
    b.classList.add('is-open');
    window.AudioFX && (AudioFX.gift ? AudioFX.gift() : AudioFX.bells(0.8));
    cardEl.querySelector('.gcard__t').innerHTML = U.fill(gf.title || '');
    cardEl.querySelector('.gcard__x').innerHTML = U.fill(gf.text || '');
    cardEl.querySelector('.gcard__n').innerHTML = U.fill(gf.note || '');
    cardEl.querySelector('.gcard__no').textContent = 'No. ' + U.pad(+b.dataset.i + 1, 3);
    const r = b.getBoundingClientRect();
    cardEl.style.setProperty('--ox', (r.left + r.width / 2 - innerWidth / 2) + 'px');
    cardEl.style.setProperty('--oy', (r.top - innerHeight / 2) + 'px');
    cardEl.classList.remove('is-on'); void cardEl.offsetWidth;
    cardEl.classList.add('is-on');
    state.opened = [...new Set([...(state.opened || []), +b.dataset.i])];
    save();
  }

  /* ---------- setup ---------- */
  function resize() {
    dpr = U.dpr(2, 'detail');
    W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    geom();
    buildLights();
    bg = null; treeDark = null; treeLit = null;   // painted lazily (see paint())
    flakes = Array.from({ length: 46 }, () => ({ x: G.win.x + Math.random() * G.win.w, y: G.win.y + Math.random() * G.win.h, z: Math.random(), p: Math.random() * 10 }));
    // bulbs keep their state across a resize
    const lit = Math.min(1, baubles.length / NEED);
    bulbs.forEach((b) => { if (1 - b.s < lit) b.on = b.want = 1; });
    baubles.forEach((b) => { b.rad = radFor(b.k); b.L = lenFor(b.k); b.sprite = makeSprite(b.img || null, b.rad, b.tint); b.hi = null; });
    if (held) { held.rad = radFor(held.k); held.L = lenFor(held.k); held.sprite = makeSprite(held.img || null, held.rad, held.tint); }
    if (giftsEl) placeGifts();
  }

  // painting the tree takes a moment, so it happens in idle time, not while the first chapter loads
  function paint() {
    if (!bg) bg = paintRoom();
    if (!treeDark) treeDark = paintTree(false);
    if (!treeLit) setTimeout(() => { if (!treeLit) treeLit = paintTree(true); }, 40);
  }

  T.init = function (el) {
    root = el;
    cv = el.querySelector('canvas');
    ctx = cv.getContext('2d');
    hintEl = el.querySelector('.tree-hint');
    giftsEl = el.querySelector('.tree-gifts');
    cardEl = el.querySelector('.gcard');
    cardEl.querySelector('.gcard__stamp').textContent = (C.meFull || C.me || '').slice(0, 1) + (C.herFull || C.her || '').slice(0, 1);
    GLOW = glowSprite('255,214,160');
    GLOW2 = glowSprite('255,160,80');
    buildPool();
    resize();
    restore();
    buildGifts();
    (state.opened || []).forEach((i) => { const g = giftsEl.children[i]; g && g.classList.add('is-open'); });
    if (starLit) root.classList.add('is-lit');
    nextHeld();
    hintEl.innerHTML = U.fill(starLit ? (C.tree || {}).gifts || '' : (C.tree || {}).hint || '');
    if (baubles.length >= 3 && !starLit) hintEl.classList.add('is-gone');
    let rz = 0;
    addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { resize(); if (T.running) paint(); }, 160); });
    // fewer pixels when frames come slowly: now if this chapter is on screen, otherwise when she next comes here
    U.on('quality', () => { if (T.running) { resize(); paint(); } else T._stale = true; });
    setTimeout(paint, 3500);

    cv.addEventListener('click', (e) => {
      if (cardEl.classList.contains('is-on')) return;
      if (hoverB) {
        const [ax, ay] = anchorXY(hoverB);
        const [bx, by] = ballC(hoverB, ax, ay);
        const r = { left: bx - hoverB.rad, top: by - hoverB.rad, width: hoverB.rad * 2, height: hoverB.rad * 2 };
        U.emit('open-viewer', { list: M.items, index: Math.max(0, M.items.indexOf(hoverB.it)), from: r });
        return;
      }
      if (hoverStar) { lightStar(); return; }
      if (held && !demo && inside(e.clientX, e.clientY)) { hang(e.clientX, e.clientY); return; }
      // a nudge: not there, on the branches
      if (held) { held.av += (Math.random() < 0.5 ? -1 : 1) * 4; hintEl.classList.remove('is-gone'); hintEl.classList.add('is-nudge'); setTimeout(() => hintEl.classList.remove('is-nudge'), 900); }
    });
    cardEl.addEventListener('click', (e) => { e.stopPropagation(); cardEl.classList.remove('is-on'); });
  };
  T.enter = function () {
    if (T._stale) { T._stale = false; resize(); }
    if (!T.running) { T.running = true; U.loop.add(tick, true); }

    // the very first visit: somebody hangs the first one for her
    if (!demoDone && !baubles.length && held) {
      demoDone = true;
      setTimeout(() => {
        if (!T._active || baubles.length) return;
        const b = held; nextHeld();
        demo = { b, t: 0, x0: G.cx + G.bw * 0.7, y0: H + 40, x1: G.cx - G.th * 0.11, y1: G.top + G.th * 0.56 };
      }, 1300);
    }
  };
  T.leave = function () {
    label(null);
    cardEl && cardEl.classList.remove('is-on');
    setTimeout(() => { if (!T._active) { T.running = false; U.loop.remove(tick); } }, 1300);
  };
  T.isLit = () => starLit;
  T.reset = function () {
    baubles = []; poolI = 0; starLit = false; starT = -1; readyT = 0; light = 0; state = { hung: [], star: false };
    bulbs.forEach((b) => { b.on = b.want = 0; });
    root.classList.remove('is-lit');
    U.$$('.gift', giftsEl).forEach((g) => g.classList.remove('is-open'));
    U.store.set('tree', null);
    nextHeld();
  };
})();
