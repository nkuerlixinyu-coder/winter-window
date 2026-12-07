/* ==========================================================================
   肆 · 光 — a sparkler in the dark, photographed with a long exposure.
   the cursor is the sparkler. what you write stays in the light for a while.
   hold the mouse down and it burns brighter. “定格” keeps the picture.
   ========================================================================== */
(function () {
  const S = (window.Sparkler = { running: false });
  let root, cv, ctx, W = 0, H = 0, dpr = 1;
  let sparks = [], tip = { x: 0, y: 0, px: 0, py: 0 }, ghost = null, ghostDone = false, moved = 0, lastAudio = 0;
  let hintEl, subEl, eraseEl, printOn = false;
  // with the button held down, the light stays: strokes become "ink" that never fades
  let ink = [], cur = null, inkCv = null, inkCtx = null, inkLen = 0;

  function resize() {
    dpr = U.dpr(1.75);
    W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!inkCv) { inkCv = document.createElement('canvas'); inkCtx = inkCv.getContext('2d'); }
    inkCv.width = cv.width; inkCv.height = cv.height;
    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.forEach((pts) => drawInk(inkCtx, pts));
  }

  // one held-down stroke, drawn as a single smooth path (so it doesn't pile up light where it overlaps itself)
  const INK = [[13, 255, 140, 60, 0.12], [4.6, 255, 190, 110, 0.4], [1.7, 255, 246, 225, 0.9]];
  function drawInk(g, pts) {
    if (!pts || !pts.length) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, r, gg, b, a] of INK) {
      g.lineWidth = w;
      g.strokeStyle = `rgba(${r},${gg},${b},${a})`;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      if (pts.length === 1) g.lineTo(pts[0][0] + 0.01, pts[0][1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
        g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
      }
      if (pts.length > 1) g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      g.stroke();
    }
    g.restore();
  }
  function endInk() {
    if (!cur) return;
    ink.push(cur);
    drawInk(inkCtx, cur);
    cur = null;
    eraseEl && eraseEl.classList.add('is-on');
  }
  function clearInk() {
    ink = []; cur = null;
    inkCtx && inkCtx.clearRect(0, 0, W, H);
    eraseEl && eraseEl.classList.remove('is-on');
  }

  function heart(cx, cy, s) {
    const pts = [];
    for (let i = 0; i <= 140; i++) {
      const t = Math.PI + (i / 140) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      pts.push([cx + (x / 17) * s, cy - (y / 17) * s]);
    }
    return pts;
  }

  function emit(x, y, n, power) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = U.rand(90, 420) * power;
      sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: U.rand(0.12, 0.42), gen: 0 });
    }
  }

  // the exposure is a list of aged segments, not a faded bitmap: an 8-bit canvas
  // faded a little every frame never quite reaches black and leaves grey ghosts.
  let segs = [];
  function exposeStroke(x0, y0, x1, y1, k, slow) {
    segs.push({ x0, y0, x1, y1, k, age: 0, f: 1, slow: slow ? 0.32 : 1, born: performance.now() });
    if (segs.length > 1400) segs.splice(0, segs.length - 1400);
  }
  const PASSES = [[14, 255, 140, 60, 0.10], [5, 255, 190, 110, 0.35], [1.8, 255, 246, 225, 0.85]];
  function drawExposure(g) {
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const [w, r, gg, b, a] of PASSES) {
      g.lineWidth = w;
      for (const s of segs) {
        const al = a * s.k * s.f;
        if (al < 0.004) continue;
        g.strokeStyle = `rgba(${r},${gg},${b},${al.toFixed(3)})`;
        g.beginPath(); g.moveTo(s.x0, s.y0); g.lineTo(s.x1, s.y1); g.stroke();
      }
    }
  }

  function tick(dt, now) {
    if (!S.running) return;
    const P = U.pointer;
    // the ghost draws first, then hands the sparkler over
    const power = P.down ? 1.5 : 1;
    tip.px = tip.x; tip.py = tip.y;
    if (ghost && ghost.pts.length) {
      const n = Math.max(1, Math.round(dt * 70));
      const seg = ghost.pts.splice(0, n);
      const last = seg[seg.length - 1];
      tip.x = last[0]; tip.y = last[1];
      if (!ghost.pts.length) { ghost = null; ghostDone = 'handoff'; }
    } else if (ghostDone === 'handoff') {
      // when the ghost lets go, the sparkler simply appears in her hand
      if (P.active) { tip.x = tip.px = P.x; tip.y = tip.py = P.y; ghostDone = 'handed'; }
    } else {
      tip.x = U.damp(tip.x, P.x, 40, dt); tip.y = U.damp(tip.y, P.y, 40, dt);
    }
    // over a button, or while the print is up, the sparkler is lifted off the "paper"
    const lifted = !ghost && (!!U.cursor.hover || printOn);
    if (lifted) { tip.x = tip.px = P.x; tip.y = tip.py = P.y; }
    const dist = Math.hypot(tip.x - tip.px, tip.y - tip.py);
    const inking = P.down && !lifted && !ghost && ghostDone !== 'handoff';
    if (inking) {
      if (!cur) { tip.x = tip.px = P.x; tip.y = tip.py = P.y; cur = [[P.x, P.y]]; window.AudioFX && AudioFX.hiss && AudioFX.hiss(0.5); }
      const l = cur[cur.length - 1];
      const d = Math.hypot(tip.x - l[0], tip.y - l[1]);
      if (d > 200) { endInk(); cur = [[tip.x, tip.y]]; }
      else if (d > 0.7) { cur.push([tip.x, tip.y]); inkLen += d; }
      if (inkLen > 120 && subEl) subEl.classList.add('is-gone');
    } else {
      endInk();
      if (dist < 200 && !lifted) exposeStroke(tip.px, tip.py, tip.x, tip.y, Math.min(1, 0.55 + dist / 40), !!ghost || ghostDone === 'handoff');
    }
    if (!ghost && dist > 2) { moved += dist; if (moved > 300 && hintEl) hintEl.classList.add('is-gone'); }

    // the long exposure slowly lets go (holding the mouse keeps the shutter open longer)
    const ageRate = P.down ? 0.3 : 1;
    for (let i = segs.length - 1; i >= 0; i--) {
      const s = segs[i];
      s.age += dt * ageRate * s.slow;
      // hold bright for a moment, then an exponential tail
      s.f = s.age < 0.35 ? 1 : Math.exp(-(s.age - 0.35) / 1.25);
      if (s.f * s.k < 0.012) segs.splice(i, 1);
    }

    // sparks: they fly, fork, and fade from white to gold to red
    emit(tip.x, tip.y, Math.round((9 + dist * 0.3) * power), power);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    drawExposure(ctx);
    if (ink.length) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(inkCv, 0, 0); ctx.restore(); }
    drawInk(ctx, cur);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const born = [];
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      s.px = s.x; s.py = s.y;
      s.vy += 260 * dt;
      s.vx *= 1 - dt * 1.6; s.vy *= 1 - dt * 1.2;
      s.x += s.vx * dt; s.y += s.vy * dt;
      const k = s.life / s.max;
      if (k >= 1) {
        if (s.gen < 2 && Math.random() < 0.38) {
          for (let j = 0; j < 3; j++) {
            const a = Math.atan2(s.vy, s.vx) + U.rand(-1.1, 1.1);
            const sp = Math.hypot(s.vx, s.vy) * U.rand(0.4, 0.9) + 60;
            born.push({ x: s.x, y: s.y, px: s.x, py: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: s.max * 0.5, gen: s.gen + 1 });
          }
        }
        sparks.splice(i, 1);
        continue;
      }
      const r = 255, g = Math.round(U.lerp(245, 120, k)), b = Math.round(U.lerp(220, 40, k));
      ctx.strokeStyle = `rgba(${r},${g},${b},${(1 - k) * (s.gen ? 0.75 : 0.95)})`;
      ctx.lineWidth = s.gen ? 0.8 : 1.2;
      ctx.beginPath(); ctx.moveTo(s.px, s.py); ctx.lineTo(s.x, s.y); ctx.stroke();
    }
    sparks.push(...born);
    if (sparks.length > 2600) sparks.splice(0, sparks.length - 2600);
    // the burning tip
    const glow = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 46 * power);
    glow.addColorStop(0, 'rgba(255,250,235,0.95)');
    glow.addColorStop(0.1, 'rgba(255,215,150,0.55)');
    glow.addColorStop(0.4, 'rgba(255,140,60,0.12)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(tip.x - 50 * power, tip.y - 50 * power, 100 * power, 100 * power);
    // the stick in your hand
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(90,80,75,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tip.x + 2, tip.y + 3); ctx.lineTo(tip.x + 34, tip.y + 120); ctx.stroke();

    if (window.AudioFX && now - lastAudio > 0.03) { lastAudio = now; AudioFX.crackle(Math.min(1, 0.35 + dist / 30) * (P.down ? 1 : 0.7)); }
  }

  function shutter() {
    window.AudioFX && AudioFX.shutter();
    const flash = root.querySelector('.light-flash');
    flash.classList.remove('is-on'); void flash.offsetWidth; flash.classList.add('is-on');
    // the last moment is the hand travelling to the shutter: the camera doesn't keep it
    const cut = performance.now() - 750;
    segs = segs.filter((q) => q.born < cut);
    endInk();
    // compose a print: crop to what was written, 16:10, with a film date stamp
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of segs) {
      if (q.f * q.k < 0.06) continue;
      x0 = Math.min(x0, q.x0, q.x1); y0 = Math.min(y0, q.y0, q.y1);
      x1 = Math.max(x1, q.x0, q.x1); y1 = Math.max(y1, q.y0, q.y1);
    }
    for (const pts of ink) for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (!isFinite(x0)) { x0 = W * 0.3; x1 = W * 0.7; y0 = H * 0.3; y1 = H * 0.7; }
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    let bw = Math.max((x1 - x0) * 1.45, H * 0.55), bh = Math.max((y1 - y0) * 1.45, H * 0.55 * 0.625);
    if (bw / bh > 1.6) bh = bw / 1.6; else bw = bh * 1.6;
    const OW = 1600, OH = 1000, sc = OW / bw;
    const out = document.createElement('canvas');
    out.width = OW; out.height = OH;
    const g = out.getContext('2d');
    g.fillStyle = '#07060a'; g.fillRect(0, 0, OW, OH);
    const sky = g.createRadialGradient(OW * 0.5, OH * 1.1, 0, OW * 0.5, OH * 1.1, OW * 0.8);
    sky.addColorStop(0, 'rgba(70,30,12,0.55)'); sky.addColorStop(1, 'rgba(70,30,12,0)');
    g.fillStyle = sky; g.fillRect(0, 0, OW, OH);
    g.setTransform(sc, 0, 0, sc, -(cx - bw / 2) * sc, -(cy - bh / 2) * sc);
    drawExposure(g);
    ink.forEach((pts) => drawInk(g, pts));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    const vig = g.createRadialGradient(OW / 2, OH / 2, OH * 0.35, OW / 2, OH / 2, OW * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vig; g.fillRect(0, 0, OW, OH);
    const d = new Date();
    g.font = '34px XMono, monospace';
    g.fillStyle = '#ff8a3d';
    g.shadowColor = 'rgba(255,120,40,0.85)'; g.shadowBlur = 10;
    g.textAlign = 'right';
    g.fillText(`'${String(d.getFullYear()).slice(2)}  ${U.pad(d.getMonth() + 1)}  ${U.pad(d.getDate())}`, OW - 56, OH - 50);
    const url = out.toDataURL('image/jpeg', 0.92);
    const print = root.querySelector('.light-print');
    print.querySelector('img').src = url;
    const a = print.querySelector('a');
    a.href = url;
    a.download = `光-${d.getFullYear()}${U.pad(d.getMonth() + 1)}${U.pad(d.getDate())}.jpg`;
    print.classList.add('is-on');
    printOn = true;
  }

  S.init = function (el) {
    root = el;
    cv = el.querySelector('canvas');
    ctx = cv.getContext('2d');
    hintEl = el.querySelector('.light-hint');
    subEl = el.querySelector('.light-sub');
    eraseEl = el.querySelector('.light-erase');
    eraseEl.addEventListener('click', (e) => { e.stopPropagation(); clearInk(); window.AudioFX && AudioFX.whoosh(0.35); });
    resize();
    addEventListener('resize', resize);
    // fewer pixels when frames come slowly: now if this chapter is on screen, otherwise when she next comes here
    U.on('quality', () => { if (S.running) resize(); else S._stale = true; });
    el.querySelector('.light-shutter').addEventListener('click', (e) => { e.stopPropagation(); shutter(); });
    el.querySelector('.light-print .light-print__close').addEventListener('click', (e) => { e.stopPropagation(); el.querySelector('.light-print').classList.remove('is-on'); printOn = false; segs = []; clearInk(); });
    el.querySelector('.light-print').addEventListener('pointerdown', (e) => e.stopPropagation());
    // the Android back button: the photo goes away, the writing stays on the dark
    el.querySelector('.light-print').addEventListener('putaway', () => { el.querySelector('.light-print').classList.remove('is-on'); printOn = false; });
    // in the Android app the link cannot download: the app saves it instead
    el.querySelector('.light-print a').addEventListener('click', (e) => {
      if (!window.AppBridge) return;
      e.preventDefault();
      U.saveImage(e.currentTarget.href, e.currentTarget.download);
    });
  };
  S.enter = function () {
    if (S._stale) { S._stale = false; resize(); }
    if (!S.running) { S.running = true; U.loop.add(tick, true); }
    segs = [];
    sparks = [];
    printOn = false;
    cur = null;
    root.querySelector('.light-print').classList.remove('is-on');
    if (!S._played) {
      S._played = true;
      const pts = heart(W * 0.5, H * 0.47, Math.min(W, H) * 0.2);
      tip.x = pts[0][0]; tip.y = pts[0][1];
      ghost = { pts, t: 0 };
      ghostDone = false;
    } else {
      ghostDone = 'handoff';
    }
  };
  S.leave = function () {
    window.AudioFX && AudioFX.crackle(0);
    setTimeout(() => { if (!S._active) { S.running = false; U.loop.remove(tick); window.AudioFX && AudioFX.crackle(0); } }, 1300);
  };
})();
