/* ==========================================================================
   伍 · 信 — a letter you can only read by candlelight.
   the cursor is the flame. lines you have read stay faintly lit.
   read it all and the room warms; then there is a question, and a seal
   to hold down until your heart beats fast enough to say yes.
   ========================================================================== */
(function () {
  const L = (window.Letter = { running: false });
  let litBox = null;
  let root, room, base, lit, flame, ask, seal, ring, lines = [], rects = [], warm = false;
  let fx = innerWidth / 2, fy = innerHeight / 2, flick = 1, hold = 0, holding = false, nextBeat = 0, done = false;
  let env, envBody, opened = false;

  function buildText(el) {
    const C = U.C.letter || {};
    const parts = [`<p class="ln ln--greet">${U.fill(C.greeting || '')}</p>`];
    (C.lines || []).forEach((t) => parts.push(t ? `<p class="ln">${U.fill(t)}</p>` : '<p class="ln ln--gap"></p>'));
    parts.push(`<p class="ln ln--sign">${U.fill(C.sign || '')}</p>`);
    parts.push(`<p class="ln ln--date">${U.fill(C.date || '')}</p>`);
    el.innerHTML = parts.join('');
  }

  // the whole page has to fit on the screen (a short laptop, a phone): the words get smaller rather than cut off
  function fit() {
    const page = base.parentNode;
    room.style.setProperty('--fit', '1');
    const avail = innerHeight * 0.94;
    for (let i = 0; i < 3; i++) {
      const h = page.scrollHeight;
      if (h <= avail) break;
      const k = parseFloat(room.style.getPropertyValue('--fit')) * (avail / h) * 0.99;
      room.style.setProperty('--fit', Math.max(0.55, k).toFixed(3));
    }
    return parseFloat(room.style.getPropertyValue('--fit'));
  }
  function measure() {
    const keep = lines.map((l) => l.read);
    fit();
    lines = U.$$('.ln:not(.ln--gap)', base).map((el, i) => ({ el, litEl: U.$$('.ln:not(.ln--gap)', lit)[i], p: 0, read: !!keep[i] }));
    rects = lines.map((l) => l.el.getBoundingClientRect());
  }
  // if the candle is hard to steer (or the words are too small), the whole letter can simply be lit
  function lightAll() {
    if (warm) return;
    lines.forEach((l, i) => { if (!l.read) { l.read = true; l.el.classList.add('is-read'); l.litEl && l.litEl.classList.add('is-read'); } });
    warmUp();
  }

  function tick(dt, now) {
    if (!L.running) return;
    const P = U.pointer;
    fx = U.damp(fx, P.x, 30, dt);
    fy = U.damp(fy, P.y, 30, dt);
    flick = U.damp(flick, 0.86 + Math.random() * 0.28, 18, dt);
    const r = room.getBoundingClientRect();
    const R = (warm ? 900 : 230) * flick * U.ui;
    // only the lit copy of the letter reads these (set there, and not inherited — see main.css),
    // so moving the candle doesn't make every line of the letter work out its style again
    litBox.style.setProperty('--lx', fx - r.left + 'px');
    litBox.style.setProperty('--ly', fy - r.top + 'px');
    litBox.style.setProperty('--lr', R + 'px');
    flame.style.transform = `translate3d(${fx}px,${fy}px,0) scale(${0.92 + flick * 0.1},${0.9 + flick * 0.16}) rotate(${(P.vx / 60).toFixed(1)}deg)`;
    if (ghost) {
      // the sheet in flight is lit by the same candle
      const gb = ghost.getBoundingClientRect();
      ghost.style.setProperty('--gx', fx - gb.left + 'px');
      ghost.style.setProperty('--gy', fy - gb.top + 'px');
    }
    if (!opened) {
      // the envelope is lit by the candle too
      const e = envBody.getBoundingClientRect();
      envBody.style.setProperty('--ex', fx - e.left + 'px');
      envBody.style.setProperty('--ey', fy - e.top + 'px');
      envBody.style.setProperty('--er', 320 * flick + 'px');
      return;
    }

    if (!warm) {
      let n = 0;
      lines.forEach((l, i) => {
        const b = rects[i];
        const cy = b.top + b.height / 2;
        const near = Math.abs(fy - cy) < 46 && fx > b.left - 60 && fx < b.left + Math.max(b.width, 80) + 60;
        if (near && !l.read) {
          l.p += dt * 1.25;
          if (l.p >= 1) { l.read = true; l.el.classList.add('is-read'); l.litEl && l.litEl.classList.add('is-read'); window.AudioFX && AudioFX.chime(i % 8, 0.18); }
        }
        if (l.read) n++;
      });
      if (lines.length && n / lines.length >= 0.82) warmUp();
    }

    if (warm && !done) {
      if (holding) hold = Math.min(1, hold + dt / 2.4);
      else hold = Math.max(0, hold - dt * 0.9);
      ring.style.strokeDashoffset = (1 - hold) * 100;
      seal.style.setProperty('--h', hold.toFixed(3));
      root.style.setProperty('--beat', '0');
      if (hold > 0.02) {
        nextBeat -= dt;
        if (nextBeat <= 0) {
          nextBeat = U.lerp(1.0, 0.36, hold);
          window.AudioFX && AudioFX.thump(0.5 + hold * 0.6);
          seal.animate([{ scale: '1' }, { scale: String(1.04 + hold * 0.05) }, { scale: '1' }], { duration: 260, easing: 'ease-out' });
          ask.animate([{ scale: '1' }, { scale: String(1 + hold * 0.008) }, { scale: '1' }], { duration: 320, easing: 'ease-out' });
        }
      }
      if (hold >= 1) yes();
    }
  }

  function warmUp() {
    if (warm) return;
    warm = true;
    clearTimeout(skipT);
    root.classList.add('is-warm');
    window.AudioFX && AudioFX.swell();
    // let her see the whole letter in the light for a moment before the question
    setTimeout(() => { root.classList.add('is-asking'); if (L._active) U.cursor.setMode(L.cursorMode()); }, 5200);
  }

  function yes() {
    done = true;
    holding = false;
    root.classList.add('is-yes');
    window.AudioFX && AudioFX.swell();
    U.buzz([30, 60, 30]);
    setTimeout(() => U.emit('promise'), 1300);
  }

  // opening it, slowly: her press sinks the seal a little; the wax cracks along the edge of the
  // flap and a few crumbs fall; the flap lifts and takes the top half with it; the letter slides
  // out, then comes up to her and becomes the page she reads by candlelight
  const A = () => window.AudioFX || {};
  const play = (name, ...args) => { const a = A(); a[name] && a[name](...args); };
  function crumbs() {
    const box = envBody.getBoundingClientRect(), w = box.width;
    const cx = w * 0.5, cy = w * 0.62 * 0.58, S = w * 0.25;
    for (let i = 0; i < 11; i++) {
      const u = 0.12 + Math.random() * 0.76;
      const b = U.el('b', 'env__crumb');
      const sz = 0.6 + Math.random() * 1.1;
      b.style.left = cx + (u - 0.5) * S + 'px';
      b.style.top = cy + (Math.random() - 0.4) * S * 0.06 + 'px';
      b.style.borderRadius = `${30 + Math.random() * 40}% ${30 + Math.random() * 40}% ${30 + Math.random() * 40}% ${30 + Math.random() * 40}%`;
      envBody.appendChild(b);
      const dx = (u - 0.5) * S * 0.9 + (Math.random() - 0.5) * 30, up = 8 + Math.random() * 22, fall = S * (0.7 + Math.random() * 0.9);
      const rot = (Math.random() - 0.5) * 720, d = 700 + Math.random() * 500;
      b.animate([
        { transform: `translate(0,0) rotate(0) scale(${sz})`, opacity: 1, easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: `translate(${dx * 0.45}px,${-up}px) rotate(${rot * 0.4}deg) scale(${sz})`, opacity: 1, offset: 0.3, easing: 'cubic-bezier(.5,0,.9,.6)' },
        { transform: `translate(${dx}px,${fall}px) rotate(${rot}deg) scale(${sz})`, opacity: 0 },
      ], { duration: d, delay: Math.random() * 60, fill: 'forwards' }).onfinish = () => b.remove();
    }
  }
  // the sheet leaves the envelope and becomes the letter: it flies from where it is to where the
  // letter will be, darkening on the way to the colour the letter has in the unlit room
  let ghost = null;
  function flyOut() {
    const paper = env.querySelector('.env__paper');
    const a = paper.getBoundingClientRect();
    const b = root.querySelector('.letter--base').getBoundingClientRect();
    const g = (ghost = U.el('div', 'env-ghost', '<i></i>'));
    root.appendChild(g);
    paper.style.visibility = 'hidden';
    const box = (r, lift = 0) => ({ left: r.left + 'px', top: r.top - lift + 'px', width: r.width + 'px', height: r.height + 'px' });
    const mid = { left: U.lerp(a.left, b.left, 0.4), top: U.lerp(a.top, b.top, 0.4), width: U.lerp(a.width, b.width, 0.4), height: U.lerp(a.height, b.height, 0.4) };
    const dur = 1700;
    g.animate([box(a), Object.assign(box(mid, 26), { offset: 0.42 }), box(b)], { duration: dur, easing: 'cubic-bezier(.55,0,.2,1)', fill: 'forwards' });
    g.style.setProperty('--lines', 1);
    g.firstChild.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: dur, easing: 'ease-in-out', fill: 'forwards' });
    let t0 = performance.now();
    const fadeLines = () => { const k = Math.min(1, (performance.now() - t0) / (dur * 0.45)); g.style.setProperty('--lines', (1 - k).toFixed(3)); if (k < 1 && ghost === g) requestAnimationFrame(fadeLines); };
    fadeLines();
    setTimeout(() => {
      g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 800, easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => { g.remove(); if (ghost === g) ghost = null; };
    }, dur);
  }
  function openEnvelope() {
    if (opened || env.classList.contains('is-break')) return;
    play('start');
    env.classList.add('is-break', 'is-press');
    play('press');
    setTimeout(() => { env.classList.remove('is-press'); env.classList.add('is-crack'); play('snap'); U.buzz(18); crumbs(); }, 170);
    setTimeout(() => { env.classList.add('is-open'); play('paper', 0.7); }, 640);
    setTimeout(() => { env.classList.add('is-out'); play('slide', 0.8); }, 1500);
    setTimeout(() => {
      flyOut();
      env.classList.add('is-gone');
      root.classList.add('is-opened');
      play('whoosh', 0.35);
      opened = true;
      setTimeout(measure, 2600);
    }, 2750);
  }

  L.init = function (el) {
    root = el;
    env = el.querySelector('.env');
    envBody = el.querySelector('.env__body');
    env.querySelector('.env__to').textContent = U.fill((U.C.letter || {}).envTo || '');
    env.querySelector('.env__mark').textContent = `${new Date().getFullYear()} · Christmas`;
    env.querySelector('.env__hint').textContent = U.fill((U.C.letter || {}).envOpen || '');
    envBody.addEventListener('click', (e) => { e.stopPropagation(); openEnvelope(); });
    // the envelope is optional (content.js letter.envelope); without it the letter is simply there
    if (!(U.C.letter || {}).envelope) { opened = true; root.classList.add('is-opened', 'no-env'); env.hidden = true; }
    room = el.querySelector('.letter-room');
    base = el.querySelector('.letter--base .letter__text');
    lit = el.querySelector('.letter--lit .letter__text');
    litBox = el.querySelector('.letter--lit');
    flame = el.querySelector('.flame');
    ask = el.querySelector('.ask');
    seal = el.querySelector('.seal');
    ring = el.querySelector('.seal__ring circle.on');
    const C = U.C;
    const s = (C.letter || {});
    buildText(base); buildText(lit);
    ask.querySelector('.ask__q').innerHTML = U.fill((C.ask || {}).question || '');
    ask.querySelector('.ask__hold').innerHTML = U.fill((C.ask || {}).hold || '');
    seal.querySelector('.seal__mark').textContent = '';
    const start = (e) => {
      e.preventDefault(); e.stopPropagation();
      if (done) return;
      if (e.pointerId != null) { try { seal.setPointerCapture(e.pointerId); } catch (x) {} }
      if (!holding) nextBeat = 0;
      holding = true;
      seal.classList.add('is-held');
      window.AudioFX && AudioFX.start();
    };
    const stop = () => { holding = false; seal.classList.remove('is-held'); };
    seal.addEventListener('pointerdown', start);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => seal.addEventListener(n, stop));
    addEventListener('pointerup', stop);
    addEventListener('blur', stop);
    seal.addEventListener('contextmenu', (e) => e.preventDefault());
    seal.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); });
    seal.addEventListener('keyup', stop);
    addEventListener('resize', () => { if (L.running) measure(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (L.running) measure(); });
    skip = el.querySelector('.letter-skip');
    if (skip) {
      skip.textContent = U.fill(s.skip || '');
      skip.addEventListener('click', (e) => { e.stopPropagation(); lightAll(); });
    }
  };
  let skip = null, skipT = 0;
  L.enter = function () {
    if (!L.running) { L.running = true; U.loop.add(tick, true); }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      measure();
      // the way out shows itself after a while; at once if the page had to shrink a lot
      clearTimeout(skipT);
      // (on a phone the candle is a fingertip, which hides what it lights: sooner there)
      if (!warm && skip && (U.C.letter || {}).skip) skipT = setTimeout(() => { if (!warm && L._active) skip.classList.add('is-on'); }, parseFloat(room.style.getPropertyValue('--fit')) < 0.8 ? 3000 : U.touch ? 15000 : 30000);
    }));
    document.body.classList.add('in-letter');
  };
  L.leave = function () {
    holding = false; seal && seal.classList.remove('is-held');
    clearTimeout(skipT);
    document.body.classList.remove('in-letter');
    setTimeout(() => { if (!L._active) { L.running = false; U.loop.remove(tick); } }, 1300);
  };
  L.isWarm = () => warm;
  // the candle is the pointer while she reads; for the question she gets an ordinary one back
  L.cursorMode = () => (root && root.classList.contains('is-asking') ? 'default' : 'hidden');
})();
