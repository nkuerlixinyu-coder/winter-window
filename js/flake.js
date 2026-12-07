/* ==========================================================================
   剪雪花 — a sheet of paper, folded twelve times into a thin wedge.
   Drag to cut a strip away; drag a loop and the whole shape inside it falls
   out; tap to punch a little hole. Then unfold it: the wedge flips open and
   fans out into six, and whatever she cut is a snowflake nobody else has.
   One she likes can be kept: from then on it falls with the snow on the
   opening screen (gate.js draws it).
   ========================================================================== */
(function () {
  const C = window.CONTENT || {}, F = C.flake || {};
  const Fl = (window.Flake = { open: false });
  const play = (n, ...a) => { const A = window.AudioFX; A && A[n] && A[n](...a); };
  const HALF = Math.PI / 12;              // half of the 30° wedge
  let root, cv, ctx, W = 0, H = 0, dpr = 1, q = 1;
  let mask, mctx, R = 300, Mw = 0, ax = 0, ay = 0, cutW = 14;
  // the paper keeps its own size (R) once cut; a turned phone only changes how big it is shown (vs)
  let vs = 1;
  let stage = 'cut', drawing = false, path = [], undo = [], dirty = true, unfoldT = 0, spin = 0, full = null, cuts = 0;
  let hintEl, btns, msg, running = false;

  /* ---------- the folded paper ---------- */
  function sector(g) {
    g.beginPath();
    g.moveTo(Mw / 2, R);
    g.arc(Mw / 2, R, R, -Math.PI / 2 - HALF, -Math.PI / 2 + HALF);
    g.closePath();
  }
  function fresh() {
    mask = document.createElement('canvas');
    mask.width = Math.ceil(Mw * q); mask.height = Math.ceil(R * q);
    mctx = mask.getContext('2d');
    mctx.setTransform(q, 0, 0, q, 0, 0);
    mctx.fillStyle = '#fbf8f1';
    sector(mctx); mctx.fill();
    // a faint paper grain
    mctx.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 140; i++) { mctx.fillStyle = `rgba(160,140,110,${Math.random() * 0.05})`; mctx.fillRect(Math.random() * Mw, Math.random() * R, 1 + Math.random() * 3, 1); }
    mctx.globalCompositeOperation = 'source-over';
    undo = []; cuts = 0; dirty = true;
  }
  function size() {
    W = innerWidth; H = innerHeight;
    dpr = U.dpr(2, 'normal'); q = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    R = fitR();
    Mw = Math.ceil(2 * R * Math.sin(HALF)) + 4;
    vs = 1;
    ax = W / 2; ay = H * 0.86;
    cutW = Math.max(10, R * 0.032);
    dirty = true;
  }
  // the biggest sheet that fits between the title and the buttons
  const fitR = () => Math.max(160, Math.min(H * (0.86 - 0.19), (W * 0.86) / (2 * Math.sin(HALF))));
  // a point on the screen, in the paper's own coordinates
  const toPaper = (x, y) => ({ x: (x - (ax - (Mw * vs) / 2)) / vs, y: (y - (ay - R * vs)) / vs });

  /* ---------- cutting ---------- */
  function snapshot() {
    const c = document.createElement('canvas'); c.width = mask.width; c.height = mask.height;
    c.getContext('2d').drawImage(mask, 0, 0);
    undo.push(c); if (undo.length > 8) undo.shift();
  }
  function cutSeg(a, b) {
    mctx.globalCompositeOperation = 'destination-out';
    mctx.lineCap = 'round'; mctx.lineJoin = 'round'; mctx.lineWidth = cutW;
    mctx.beginPath(); mctx.moveTo(a.x, a.y); mctx.lineTo(b.x, b.y); mctx.stroke();
    mctx.globalCompositeOperation = 'source-over';
    dirty = true;
  }
  function down(e) {
    if (stage !== 'cut') return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    drawing = true;
    snapshot();
    const p = toPaper(e.clientX, e.clientY);
    path = [p];
    play('snip');
    hintEl.classList.add('is-dim');
  }
  let lastSnip = 0;
  function move(e) {
    if (!drawing) return;
    const p = toPaper(e.clientX, e.clientY), a = path[path.length - 1];
    if (Math.hypot(p.x - a.x, p.y - a.y) < 2) return;
    cutSeg(a, p);
    path.push(p);
    const now = performance.now();
    if (now - lastSnip > 120) { lastSnip = now; play('rustle', 0.25); }
  }
  function up() {
    if (!drawing) return;
    drawing = false;
    const a = path[0], b = path[path.length - 1];
    let len = 0;
    for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    mctx.globalCompositeOperation = 'destination-out';
    mctx.fillStyle = '#000';
    if (len < 6) {
      // a tap: a small round hole
      mctx.beginPath(); mctx.arc(a.x, a.y, cutW * 0.95, 0, 6.283); mctx.fill();
    } else if (len > cutW * 5 && Math.hypot(a.x - b.x, a.y - b.y) < Math.max(cutW * 2.6, len * 0.12)) {
      // a loop: the whole piece inside it falls out
      mctx.beginPath(); path.forEach((p, i) => (i ? mctx.lineTo(p.x, p.y) : mctx.moveTo(p.x, p.y))); mctx.closePath(); mctx.fill();
      play('paper', 0.35);
    }
    mctx.globalCompositeOperation = 'source-over';
    path = []; cuts++; dirty = true;
    btns.classList.toggle('has-cuts', cuts > 0);
  }
  function back() {
    const c = undo.pop();
    if (!c) return;
    mctx.save(); mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, mask.width, mask.height); mctx.drawImage(c, 0, 0);
    mctx.restore();
    cuts = Math.max(0, cuts - 1); dirty = true;
    btns.classList.toggle('has-cuts', cuts > 0);
    play('paper', 0.2);
  }

  /* ---------- unfolding ---------- */
  // the whole snowflake, drawn once: six pairs of the wedge and its mirror image
  function flakeCanvas(size, bg) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    if (bg) { const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size * 0.7); gr.addColorStop(0, '#1b2a4a'); gr.addColorStop(1, '#070b16'); g.fillStyle = gr; g.fillRect(0, 0, size, size); }
    const k = (size * 0.47) / R;
    g.translate(size / 2, size / 2);
    if (bg) { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = size * 0.02; g.shadowOffsetY = size * 0.008; }
    // each wedge, and its mirror image folded over the wedge's edge (30° on)
    for (let i = 0; i < 6; i++) for (const m of [1, -1]) {
      g.save(); g.rotate((i * Math.PI) / 3 + (m < 0 ? Math.PI / 6 : 0)); g.scale(m * k, k);
      g.drawImage(mask, -Mw / 2, -R, Mw, R);
      g.restore();
    }
    return c;
  }
  function unfold() {
    if (stage !== 'cut') return;
    stage = 'unfold'; unfoldT = 0; spin = 0;
    root.classList.add('is-unfolding');
    play('paper', 0.7); setTimeout(() => play('paper', 0.5), 380);
    hintEl.classList.add('is-dim');
  }
  function drawWedge(cx, cy, scale, rot, flip) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(flip * scale, scale);
    ctx.drawImage(mask, -Mw / 2, -R, Mw, R);
    ctx.restore();
  }

  /* ---------- the frame ---------- */
  function tick(dt) {
    if (!Fl.open) return;
    if (stage === 'cut' && !dirty) return;
    dirty = false;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (stage === 'cut') {
      // the shadow under the paper, the paper, and its two fold lines
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
      ctx.drawImage(mask, ax - (Mw * vs) / 2, ay - R * vs, Mw * vs, R * vs); ctx.restore();
      ctx.save(); ctx.translate(ax, ay); ctx.setLineDash([4, 7]); ctx.strokeStyle = 'rgba(255,230,200,.28)'; ctx.lineWidth = 1;
      [-HALF, HALF].forEach((a) => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(a) * R * vs * 1.02, -Math.cos(a) * R * vs * 1.02); ctx.stroke(); });
      ctx.restore();
      return;
    }
    // unfolding: 0–.35 the wedge flips open into its mirror; .35–1 the six pieces fan out,
    // while the whole thing moves from the bottom of the screen to the middle and gets smaller
    unfoldT = Math.min(1.6, unfoldT + dt / 1.9);
    const u = Math.min(1, unfoldT);
    const Rf = Math.min(W, H) * 0.36, k = U.lerp(vs, Rf / R, U.ease.inOutCubic(u));
    const cx = W / 2, cy = U.lerp(ay, H * 0.47, U.ease.inOutCubic(u));
    const f1 = U.ease.inOutCubic(U.clamp(u / 0.35, 0, 1)), f2 = U.ease.outCubic(U.clamp((u - 0.32) / 0.68, 0, 1));
    if (u >= 1) spin += dt * 0.12;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
    if (u >= 1 && full) {
      ctx.translate(cx, cy); ctx.rotate(spin);
      const s = (Rf / R) * R * 2 / 0.94;
      ctx.drawImage(full, -s / 2, -s / 2, s, s);
    } else {
      // the mirror swings open over the fold (30°), then the six pairs fan out
      for (let i = 5; i >= 0; i--) {
        const rot = (i * Math.PI) / 3 * f2 + spin;
        drawWedge(cx, cy, k, rot + (Math.PI / 6) * f1, U.lerp(1, -1, f1));
        drawWedge(cx, cy, k, rot, 1);
      }
    }
    ctx.restore();
    if (u >= 1 && !full) {
      full = flakeCanvas(Math.round(Rf * 2 * dpr / 0.94), false);
      root.classList.remove('is-unfolding'); root.classList.add('is-done');
      stage = 'done';
      play('swell');
      msg.textContent = '';
    }
  }

  /* ---------- keep it / save it ---------- */
  function keep() {
    const img = flakeCanvas(192, false).toDataURL('image/png');
    const list = U.store.get('flakes', []) || [];
    list.unshift(img);
    if (!U.store.set('flakes', list.slice(0, 6))) { msg.textContent = U.fill(F.noStore || '这个浏览器存不下，先存成图片吧'); return; }
    msg.textContent = U.fill(F.kept || '');
    root.querySelector('.fl__keep').disabled = true;
    play('ting', 5, 0.5);
  }
  function save() {
    U.saveImage(flakeCanvas(1024, true).toDataURL('image/png'), '雪花.png');
    play('shutter');
  }
  function again() {
    size();
    stage = 'cut'; full = null; unfoldT = 0;
    root.classList.remove('is-done', 'is-unfolding');
    root.querySelector('.fl__keep').disabled = false;
    msg.textContent = '';
    hintEl.classList.remove('is-dim');
    fresh();
    btns.classList.remove('has-cuts');
  }

  Fl.show = function () {
    if (Fl.open) return;
    if (!root) build();
    Fl.open = true;
    root.hidden = false;
    document.body.classList.add('fl-open');
    again();
    void root.offsetWidth;
    root.classList.add('is-on');
    if (!running) { running = true; U.loop.add(tick); }
    U.cover('flake', true, 700);
    play('paper', 0.5);
  };
  function hide() {
    if (!Fl.open) return;
    Fl.open = false; drawing = false;
    root.classList.remove('is-on');
    document.body.classList.remove('fl-open');
    U.cover('flake', false);
    setTimeout(() => { if (!Fl.open) { root.hidden = true; running = false; U.loop.remove(tick); } }, 700);
  }
  Fl.hide = hide;
  function build() {
    root = U.el('div', 'fl');
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.innerHTML = `
      <canvas class="fl__cv"></canvas>
      <header class="fl__head"><h2>${U.fill(F.title || '剪一片雪花')}</h2><p class="fl__hint"></p></header>
      <button class="fl__x" data-cursor="btn" aria-label="关上"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="fl__btns">
        <button class="fl__undo" data-cursor="btn">撤销</button>
        <button class="fl__unfold" data-cursor="btn">${U.fill(F.unfold || '展开')}</button>
        <button class="fl__again" data-cursor="btn">${U.fill(F.again || '再剪一片')}</button>
        <button class="fl__keep" data-cursor="btn">${U.fill(F.keep || '让它落下来')}</button>
        <button class="fl__save" data-cursor="btn">${U.fill(F.save || '存成图片')}</button>
        <button class="fl__close" data-cursor="btn">${U.fill(F.close || '收好')}</button>
      </div>
      <p class="fl__msg" aria-live="polite"></p>`;
    document.body.appendChild(root);
    cv = root.querySelector('.fl__cv'); ctx = cv.getContext('2d');
    hintEl = root.querySelector('.fl__hint'); btns = root.querySelector('.fl__btns'); msg = root.querySelector('.fl__msg');
    hintEl.textContent = U.fill((U.touch && F.hintTouch) || F.hint || '');
    ['click', 'pointerdown', 'touchstart', 'wheel'].forEach((n) => root.addEventListener(n, (e) => e.stopPropagation(), { passive: n !== 'click' && n !== 'pointerdown' }));
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => cv.addEventListener(n, up));
    const on = (sel, fn) => root.querySelector(sel).addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    on('.fl__undo', back); on('.fl__unfold', unfold); on('.fl__again', again); on('.fl__keep', keep); on('.fl__save', save);
    on('.fl__close', hide); on('.fl__x', hide);
    addEventListener('keydown', (e) => {
      if (!Fl.open) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); hide(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); back(); }
    }, true);
    // a new size: an uncut sheet is folded again to fit; a cut one keeps its cuts and is shown bigger or smaller to fit
    addEventListener('resize', () => {
      if (!Fl.open) return;
      // turned mid-cut: that one cut is taken back (its end would join up with a point on the new layout)
      if (drawing) {
        drawing = false; path = [];
        const c = undo.pop();
        if (c) { mctx.save(); mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, mask.width, mask.height); mctx.drawImage(c, 0, 0); mctx.restore(); }
      }
      if (stage === 'cut' && !cuts) { size(); fresh(); return; }
      W = innerWidth; H = innerHeight; dpr = U.dpr(2, 'normal');
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      vs = fitR() / R;
      ax = W / 2; ay = H * 0.86; dirty = true;
      if (full) full = flakeCanvas(Math.round(Math.min(W, H) * 0.36 * 2 * dpr / 0.94), false);
    });
  }
  Fl.init = function () {};
})();
