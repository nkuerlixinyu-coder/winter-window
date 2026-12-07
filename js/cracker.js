/* ==========================================================================
   圣诞拉炮 — a Christmas cracker. Grab one end and pull: the paper stretches,
   the whole thing trembles, and then — 砰. The two halves fly apart, confetti,
   and out fall a paper crown and a little note (content.js cracker.notes;
   each note comes round once before any repeats).
   ========================================================================== */
(function () {
  const C = window.CONTENT || {}, K = C.cracker || {};
  const Cr = (window.Cracker = { open: false });
  const play = (n, ...a) => { const A = window.AudioFX; A && A[n] && A[n](...a); };
  const COLORS = [['#a8202f', '#6d1019'], ['#1f5a44', '#0d2c20'], ['#b98a33', '#6b4b15'], ['#2b4b8c', '#132449']];
  const CONF = ['#ffd27a', '#ff8a8a', '#fff1dc', '#9fe0c0', '#ffb46e', '#c9a7ff', '#ff5f6d'];
  let root, cv, ctx, W = 0, H = 0, dpr = 1, stage, halves, gap, out, noteEl, crownEl, hint, running = false;
  let grab = null, pull = 0, popped = false, bits = [], col = 0, lastRustle = 0, spring = null, gen = 0;
  const stopSpring = () => { if (spring) { spring.stop(); spring = null; } };
  // how far to pull: about a fifth of the screen, but never more than the room left before the edge
  const NEED = () => (grab && grab.need) || Math.max(80, Math.min(W * 0.22, 260));

  function size() {
    W = innerWidth; H = innerHeight;
    dpr = U.dpr(2, 'light');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function nextNote() {
    const L = (K.notes || []).filter(Boolean);
    if (!L.length) return '';
    let seen = U.store.get('crackerSeen', []) || [];
    let left = L.map((_, i) => i).filter((i) => !seen.includes(i));
    if (!left.length) { seen = []; left = L.map((_, i) => i); }
    const i = left[Math.floor(Math.random() * left.length)];
    seen.push(i); U.store.set('crackerSeen', seen);
    return U.fill(L[i]);
  }

  /* ---------- pulling ---------- */
  function down(e) {
    if (popped) return;
    const h = e.target.closest('.cr__half');
    if (!h) return;
    e.preventDefault();
    stopSpring();   // grabbed again while it was still springing back: she has it from where it is
    try { h.setPointerCapture(e.pointerId); } catch (x) {}
    const side = h.classList.contains('cr__l') ? -1 : 1;
    const room = side > 0 ? W - e.clientX : e.clientX;
    const need = Math.max(48, Math.min(Math.max(80, Math.min(W * 0.22, 260)), room - 18));
    // x0 so that the pull she already has is kept
    grab = { side, x0: e.clientX - side * pull * need, el: h, need };
    root.classList.add('is-pulling');
    play('rustle', 0.4);
    U.cursor && U.cursor.el && U.cursor.el.classList.add('is-down');
  }
  function move(e) {
    if (!grab || popped) return;
    const d = Math.max(0, (e.clientX - grab.x0) * grab.side);
    pull = Math.min(1.08, d / NEED());
    paint();
    const now = performance.now();
    if (now - lastRustle > 140 && pull > 0.1) { lastRustle = now; play('rustle', 0.2 + pull * 0.4); }
    if (pull >= 1) bang();
  }
  function release() {
    if (!grab) return;
    grab = null;
    root.classList.remove('is-pulling');
    if (popped) return;
    // not hard enough: it springs back
    const from = pull;
    stopSpring();
    spring = U.tween({ dur: 0.45, ease: U.ease.outBack, update: (k) => { pull = from * (1 - k); paint(); }, done: () => { spring = null; } });
  }
  function paint() {
    const p = Math.min(1, pull), side = grab ? grab.side : 1, stretch = p * Math.max(80, Math.min(W * 0.22, 260)) * 0.55;
    const shake = p > 0.45 ? (Math.random() - 0.5) * p * 5 : 0;
    halves[0].style.transform = `translate(${side < 0 ? -stretch : -stretch * 0.15}px, ${shake}px) rotate(${-p * 2}deg)`;
    halves[1].style.transform = `translate(${side > 0 ? stretch : stretch * 0.15}px, ${-shake}px) rotate(${p * 2}deg)`;
    gap.style.setProperty('--p', p.toFixed(3));
    stage.style.setProperty('--p', p.toFixed(3));
  }
  function bang() {
    if (popped || !Cr.open) return;
    popped = true;
    stopSpring();
    grab = null;
    root.classList.remove('is-pulling');
    root.classList.add('is-popped');
    play('pop', 1); setTimeout(() => play('ting', 6, 0.5), 260);
    U.buzz([30, 30, 60]);
    halves[0].animate([{ transform: halves[0].style.transform }, { transform: `translate(${-W * 0.42}px, ${H * 0.12}px) rotate(-38deg)`, opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    halves[1].animate([{ transform: halves[1].style.transform }, { transform: `translate(${W * 0.42}px, ${H * 0.1}px) rotate(34deg)`, opacity: 0 }], { duration: 1100, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
    // confetti from the middle
    const cx = W / 2, cy = H * 0.5;
    for (let i = 0; i < 150; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 260 + Math.random() * 620;
      bits.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, c: CONF[i % CONF.length], life: 2.6 + Math.random() * 1.6 });
    }
    noteEl.querySelector('p').innerHTML = nextNote();
    const g = gen;
    setTimeout(() => { if (g === gen && Cr.open) out.classList.add('is-on'); }, 420);
  }

  function reset() {
    gen++; stopSpring();
    popped = false; pull = 0; grab = null;
    col = (col + 1) % COLORS.length;
    stage.style.setProperty('--c1', COLORS[col][0]); stage.style.setProperty('--c2', COLORS[col][1]);
    crownEl.style.setProperty('--cc', CONF[(col * 3) % CONF.length]);
    halves.forEach((h) => { h.getAnimations().forEach((a) => a.cancel()); h.style.transform = ''; });
    root.classList.remove('is-popped');
    out.classList.remove('is-on');
    paint();
  }

  function tick(dt) {
    if (!Cr.open) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!bits.length) return;
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life -= dt;
      if (b.life <= 0 || b.y > H + 20) { bits.splice(i, 1); continue; }
      b.vy += 900 * dt; b.vx *= 1 - 1.6 * dt; b.vy *= 1 - 1.2 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r);
      ctx.globalAlpha = Math.min(1, b.life);
      ctx.fillStyle = b.c;
      ctx.fillRect(-b.w / 2, (-b.h / 2) * Math.abs(Math.cos(b.r * 1.3)), b.w, b.h * Math.abs(Math.cos(b.r * 1.3)) + 0.5);
      ctx.restore();
    }
  }

  Cr.show = function () {
    if (Cr.open) return;
    if (!root) build();
    Cr.open = true;
    root.hidden = false;
    document.body.classList.add('cr-open');
    size(); reset();
    void root.offsetWidth;
    root.classList.add('is-on');
    if (!running) { running = true; U.loop.add(tick); }
    U.cover('cracker', true, 700);
    play('paper', 0.4);
  };
  function hide() {
    if (!Cr.open) return;
    Cr.open = false; grab = null; stopSpring();
    root.classList.remove('is-on');
    document.body.classList.remove('cr-open');
    U.cover('cracker', false);
    setTimeout(() => { if (!Cr.open) { root.hidden = true; running = false; bits = []; U.loop.remove(tick); } }, 700);
  }
  Cr.hide = hide;

  function build() {
    root = U.el('div', 'cr');
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.innerHTML = `
      <canvas class="cr__cv" aria-hidden="true"></canvas>
      <header class="cr__head"><h2>${U.fill(K.title || '圣诞拉炮')}</h2><p class="cr__hint"><i>←</i>${U.fill((U.touch && K.hintTouch) || K.hint || '')}<i>→</i></p></header>
      <button class="cr__x" data-cursor="btn" aria-label="关上"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <div class="cr__stage">
        <div class="cr__half cr__l" data-cursor="drag" data-cursor-label="拉"><span class="cr__end"></span><span class="cr__body"><i></i></span></div>
        <div class="cr__gap"></div>
        <div class="cr__half cr__r" data-cursor="drag" data-cursor-label="拉"><span class="cr__body"><i></i></span><span class="cr__end"></span></div>
      </div>
      <div class="cr__out">
        <svg class="cr__crown" viewBox="0 0 120 60" aria-hidden="true"><path d="M6 56 L6 18 L26 36 L42 8 L60 32 L78 8 L94 36 L114 18 L114 56 Z"/></svg>
        <div class="cr__note"><p></p></div>
        <div class="cr__btns"><button class="cr__again" data-cursor="btn">${U.fill(K.again || '再拉一个')}</button><button class="cr__close" data-cursor="btn">${U.fill(K.close || '收好')}</button></div>
      </div>`;
    document.body.appendChild(root);
    cv = root.querySelector('.cr__cv'); ctx = cv.getContext('2d');
    stage = root.querySelector('.cr__stage'); halves = U.$$('.cr__half', root); gap = root.querySelector('.cr__gap');
    out = root.querySelector('.cr__out'); noteEl = root.querySelector('.cr__note'); crownEl = root.querySelector('.cr__crown');
    hint = root.querySelector('.cr__hint');
    ['click', 'pointerdown', 'touchstart', 'wheel'].forEach((n) => root.addEventListener(n, (e) => e.stopPropagation(), { passive: n !== 'click' && n !== 'pointerdown' }));
    halves.forEach((h) => {
      h.addEventListener('pointerdown', down);
      h.addEventListener('pointermove', move);
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => h.addEventListener(n, release));
    });
    root.querySelector('.cr__again').addEventListener('click', (e) => { e.stopPropagation(); reset(); play('paper', 0.4); });
    root.querySelector('.cr__close').addEventListener('click', (e) => { e.stopPropagation(); hide(); });
    root.querySelector('.cr__x').addEventListener('click', (e) => { e.stopPropagation(); hide(); });
    addEventListener('keydown', (e) => {
      if (!Cr.open) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); hide(); }
      // no mouse: Enter pulls it for her
      else if ((e.key === 'Enter' || e.key === ' ') && !popped && !e.target.closest('button')) {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.repeat) return;
        grab = { side: 1, x0: 0 };
        stopSpring();
        const from = pull;
        spring = U.tween({ dur: Math.max(0.15, 0.9 * (1 - from)), ease: U.ease.inOutCubic, update: (k) => { pull = from + (1 - from) * k; paint(); }, done: () => { spring = null; bang(); } });
      }
    }, true);
    addEventListener('resize', () => { if (Cr.open) size(); });
  }
  Cr.init = function () {};
})();
