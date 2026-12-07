/* ==========================================================================
   main — eight chapters, one verb each:
   擦 wipe the window · 连 trace the stars · 接 catch the snow · 挂 decorate the tree ·
   摇 shake the snow globe · 写 write with light · 读 read by candlelight · 约 promise
   ========================================================================== */
(function () {
  const C = U.C, M = U.M;
  const chapters = U.$$('.ch');
  // something is open over the chapters: page turning waits
  U.busy = () => Viewer.open || Gate.open || Advent.open || !!(window.Xmas && Xmas.open) || !!(window.Flake && Flake.open) || !!(window.Cracker && Cracker.open) || document.body.classList.contains('xm-counting');
  // once she has said yes, the last chapter stays open on later visits
  let cur = 0, busy = false, unlocked = !!U.store.get('promised', false), lastNav = 0;

  /* ---------- fill text from content.js ---------- */
  // on a phone, a text may have a '...Touch' twin (按住左键 → 手指按住)
  U.$$('[data-fill]').forEach((el) => {
    const get = (path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), C);
    const key = el.getAttribute('data-fill');
    const v = (U.touch && get(key + 'Touch')) || get(key);
    if (v != null) el.innerHTML = U.fill(v);
  });
  if (M.demo) U.$('.demo-flag').hidden = false;

  /* ---------- scenes ---------- */
  U.cursor.init();
  const glassOk = Glass.init(U.$('.ch-window canvas'));
  const sky = Sky.create(U.$('.ch-sky canvas'), U.$('.ch-sky .sky-ui'));
  const fin = Sky.create(U.$('.ch-finale canvas'), U.$('.ch-finale .fin-ui'), { finale: true });
  Snow.init(U.$('.ch-snow'));
  Tree.init(U.$('.ch-tree'));
  Globe.init(U.$('.ch-globe'));
  Sparkler.init(U.$('.ch-light'));
  Letter.init(U.$('.ch-letter'));
  AudioFX.bindButton(U.$('.sound'));

  const Finale = {
    timers: [],
    enter() {
      fin.enter();
      fin._active = true;
      const root = U.$('.ch-finale');
      root.classList.remove('s1', 's2', 's3', 's4', 's5');
      const L = (C.finale || {}).lines || [];
      U.$$('.fin-line', root).forEach((el, i) => (el.innerHTML = U.fill(L[i] || '')));
      const days = U.daysTogether();
      U.$('.fin-days', root).innerHTML = days ? `今天，是我们${C.sinceLabel || '在一起'}的第 <b>${U.fmtNum(days)}</b> 天` : '';
      const inv = U.$('.fin-invite', root);
      inv.textContent = U.fill((C.finale || {}).invite || '');
      const at = (s, fn) => this.timers.push(setTimeout(fn, s * 1000));
      at(0.8, () => root.classList.add('s1'));
      at(3.6, () => root.classList.add('s2'));
      at(6.8, () => root.classList.add('s3'));
      // after Christmas: the film can be watched again from here
      U.$('.fin-next', root).hidden = !(window.Xmas && Xmas.ever());
      at(9.6, () => {
        root.classList.add('s4');
        const xy = fin.nextXY();
        if (xy) { inv.style.left = xy[0] + 'px'; inv.style.top = xy[1] + 'px'; }
      });
    },
    leave() {
      this.timers.forEach(clearTimeout); this.timers = [];
      fin._active = false;
      fin.leave();
    },
  };
  U.on('finale-star', (n) => {
    const root = U.$('.ch-finale');
    const inv = U.$('.fin-invite', root);
    inv.classList.add('is-gone');
    if (n >= 3) root.classList.add('s5');
  });
  U.$('.fin-again').addEventListener('click', (e) => { e.stopPropagation(); go(0); });
  U.$('.fin-next').addEventListener('click', (e) => { e.stopPropagation(); window.Xmas && Xmas.play({ film: true }); });
  // the hidden words on the window: a hint appears only after the ghost has given it away
  U.on('glass-ghost-breath', () => setTimeout(() => U.$('.glass-hint').classList.add('is-on'), 2600));
  U.on('glass-breathed', () => U.$('.glass-hint').classList.remove('is-on'));

  const scenes = [
    { enter: () => { Glass.resume(); Glass.enter(); }, leave: () => Glass.leave() },
    { enter: () => { sky._active = true; sky.enter(); countUp(); }, leave: () => { sky._active = false; sky.leave(); } },
    { enter: () => { Snow._active = true; Snow.enter(); }, leave: () => { Snow._active = false; Snow.leave(); } },
    { enter: () => { Tree._active = true; Tree.enter(); }, leave: () => { Tree._active = false; Tree.leave(); } },
    { enter: () => { Globe._active = true; Globe.enter(); }, leave: () => { Globe._active = false; Globe.leave(); } },
    { enter: () => { Sparkler._active = true; Sparkler.enter(); }, leave: () => { Sparkler._active = false; Sparkler.leave(); } },
    { enter: () => { Letter._active = true; Letter.enter(); }, leave: () => { Letter._active = false; Letter.leave(); } },
    Finale,
  ];
  const cursorModes = ['glass', 'star', 'default', 'tree', 'default', 'hidden', () => Letter.cursorMode(), 'star'];
  const modeOf = (i) => (typeof cursorModes[i] === 'function' ? cursorModes[i]() : cursorModes[i]);
  const FIN = 7, LAST = scenes.length - 1;     // the promise: it opens once she says yes
  const lockAll = (on) => U.$$('.rail__i').forEach((b, k) => k >= FIN && b.classList.toggle('is-locked', on));

  /* ---------- chapter tag + rail ---------- */
  const chs = C.chapters || [];
  const rail = U.$('.rail');
  chs.forEach((c, i) => {
    const b = U.el('button', 'rail__i' + (i >= FIN && !unlocked ? ' is-locked' : ''), `<span class="rail__n">${c.num}</span><span class="rail__t">${c.cn}<em>${c.en}</em><small class="rail__d"></small></span>`);
    b.setAttribute('data-cursor', 'btn');
    b.setAttribute('aria-label', `${c.num} · ${c.cn}`);
    b.addEventListener('click', (e) => { e.stopPropagation(); go(i); });
    rail.appendChild(b);
  });
  // chapters whose day has not come yet: dimmed, with the day they open
  function syncRail() {
    U.$$('.rail__i').forEach((b, i) => {
      const later = !Story.isOpen(i);
      b.classList.toggle('is-later', later);
      b.querySelector('.rail__d').textContent = later ? Story.label(i) : '';
      b.setAttribute('data-cursor-label', later ? Story.label(i) : '');
    });
  }
  syncRail();
  if (Story.preview() && (C.story || {}).preview) {
    const f = U.el('div', 'story-flag', U.fill(C.story.preview));
    document.body.appendChild(f);
  }
  function setTag(i) {
    const c = chs[i] || {};
    const tag = U.$('.chap-tag');
    tag.classList.remove('is-on');
    void tag.offsetWidth;
    tag.querySelector('b').textContent = c.num || '';
    tag.querySelector('span').textContent = c.cn || '';
    tag.querySelector('em').textContent = c.en || '';
    tag.classList.add('is-on');
    U.$$('.rail__i').forEach((b, k) => b.classList.toggle('is-on', k === i));
  }

  /* ---------- numbers that count up ---------- */
  let counted = false;
  function countUp() {
    if (counted) return;
    counted = true;
    const st = Object.assign({}, M.stats, { days: U.daysTogether() || 0 });
    U.$$('[data-count]').forEach((el, i) => {
      const to = +st[el.getAttribute('data-count')] || 0;
      U.tween({ dur: 2.2, delay: 0.4 + i * 0.12, ease: U.ease.outExpo, update: (k) => (el.textContent = U.fmtNum(Math.round(to * k))) });
    });
  }

  /* ---------- navigation ---------- */
  const maxIdx = () => {
    const m = unlocked ? LAST : FIN - 1;
    for (let k = 1; k <= m; k++) if (!Story.isOpen(k)) return k - 1;
    return m;
  };
  // a small note when she tries to go on to a chapter whose day has not come yet
  const lockNote = U.el('p', 'lock-note');
  lockNote.setAttribute('aria-live', 'polite');
  document.body.appendChild(lockNote);
  let lockT = 0;
  function sayLocked(k) {
    lockNote.innerHTML = Story.say(Story.daysUntil(k) === 1 ? 'lockedSoon' : 'locked', k).replace(/(\d+)/g, '<b>$1</b>');
    lockNote.classList.add('is-on');
    clearTimeout(lockT);
    lockT = setTimeout(() => lockNote.classList.remove('is-on'), 3200);
    window.AudioFX && AudioFX.thump && AudioFX.thump(0.15);
  }
  // says whether it really moved (the Android back button only counts as used if it did)
  function go(i, instant) {
    if (busy || i === cur || i < 0) return false;
    if (i > maxIdx()) {
      // the first chapter on the way that is waiting for its day (a chapter waiting for the promise just stays quiet)
      for (let k = cur + 1; k <= Math.min(i, LAST); k++) if (!Story.isOpen(k)) { sayLocked(k); break; }
      return false;
    }
    busy = true;
    const dir = i > cur ? 1 : -1;
    const from = chapters[cur], to = chapters[i];
    scenes[cur].leave();
    from.classList.remove('is-active');
    from.classList.add('is-leaving');
    from.style.setProperty('--dir', dir);
    to.style.setProperty('--dir', dir);
    to.classList.add('is-active', 'is-entering');
    void to.offsetWidth;
    to.classList.remove('is-entering');
    const prev = cur;
    cur = i;
    scenes[i].enter();
    AudioFX.scene(i);
    U.cursor.setMode(modeOf(i));
    document.body.dataset.ch = i;
    setTag(i);
    syncMnav(i);
    AudioFX.whoosh(0.35);
    try { history.replaceState(null, '', '#' + (i + 1)); } catch (e) {}
    setTimeout(() => { chapters[prev].classList.remove('is-leaving'); busy = false; }, instant ? 50 : 1250);
    return true;
  }
  U.go = go;

  addEventListener('wheel', (e) => {
    if (U.busy()) return;
    if (e.target.closest && e.target.closest('.viewer, .light-print')) return;
    const now = performance.now();
    if (Math.abs(e.deltaY) < 12 || now - lastNav < 1300) return;
    lastNav = now;
    go(cur + (e.deltaY > 0 ? 1 : -1));
  }, { passive: true });
  addEventListener('keydown', (e) => {
    if (U.busy()) return;
    if (e.target.closest && e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(cur + 1); }
    else if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
    else if (e.key === 'Home') go(0);
  });
  // a swipe turns the page, except where the finger is drawing (the misted glass, the sparkler,
  // the snow globe, the timeline, the seal she holds)
  const NOSWIPE = '.ch-window canvas, .ch-light, .globe-hit, .tl__track, .seal, .viewer, .gcard, .mnav, .rail, .adv, .adv-btn, .xm, .fl, .cr';
  let ty = null, tx = 0, tt = 0;
  addEventListener('touchstart', (e) => {
    ty = null;
    if (e.touches.length !== 1 || (e.target.closest && e.target.closest(NOSWIPE))) return;
    ty = e.touches[0].clientY; tx = e.touches[0].clientX; tt = performance.now();
  }, { passive: true });
  addEventListener('touchend', (e) => {
    if (ty == null || U.busy()) return;
    const d = ty - e.changedTouches[0].clientY, dx = tx - e.changedTouches[0].clientX;
    if (Math.abs(d) > 70 && Math.abs(d) > Math.abs(dx) * 1.4 && performance.now() - tt < 900) go(cur + (d > 0 ? 1 : -1));
    ty = null;
  });
  const mUp = U.$('.mnav__up'), mDown = U.$('.mnav__down');
  mUp.addEventListener('click', (e) => { e.stopPropagation(); go(cur - 1); });
  mDown.addEventListener('click', (e) => { e.stopPropagation(); go(cur + 1); });
  // the down arrow stays while a chapter is only waiting for its day (pressing it says when)
  function syncMnav(i) {
    mUp.disabled = i <= 0;
    const waiting = i + 1 <= (unlocked ? LAST : FIN - 1) && !Story.isOpen(i + 1);
    mDown.disabled = i >= maxIdx() && !waiting;
  }
  U.$('.scroll-cue').addEventListener('click', () => go(1));

  /* ---------- the promise ---------- */
  U.on('promise', () => {
    unlocked = true;
    U.store.set('promised', true);
    lockAll(false);
    syncRail();
    syncMnav(cur);
    document.body.classList.add('flash');
    setTimeout(() => document.body.classList.remove('flash'), 1800);
    setTimeout(() => go(FIN), 200);
  });

  /* ---------- start ---------- */
  const startAt = (() => {
    const q = /[?&]ch=(\d)/.exec(location.search), h = /^#(\d)$/.exec(location.hash);
    if (q) return +q[1];          // ?ch=3 counts from 0
    if (h) return +h[1] - 1;      // #4 counts from 1, also after ?reset
    return 0;
  })();
  // (only for checking things: ?nogate plus a link to the ending opens it without the promise)
  if (startAt >= FIN && /[?&]nogate/.test(location.search)) { unlocked = true; lockAll(false); syncRail(); }
  U.cursor.setMode(modeOf(0));
  document.body.dataset.ch = 0;
  setTag(0);
  syncMnav(0);
  scenes[0].enter();
  AudioFX.scene(0);
  if (!glassOk) U.$('.glass-fallback').classList.add('is-on');
  requestAnimationFrame(() => {
    document.body.classList.remove('is-intro');
    if (startAt > 0 && startAt <= LAST) setTimeout(() => go(startAt, true), 60);
  });
  // the opening (the first snow) only when she starts at the beginning; a link to a chapter skips it
  Gate.init(startAt === 0 && !/[?&]nogate/.test(location.search));
  Advent.init();
  Xmas.init();
  window.Flake && Flake.init();
  window.Cracker && Cracker.init();
  // a new day with the page open: a chapter may have opened (core.js says when)
  U.on('day', () => { syncRail(); syncMnav(cur); });
  U.syncNav = () => { syncRail(); syncMnav(cur); };
  // the Android back button (tools/app): closes whatever is on top, then steps back a chapter.
  // false = nothing left to close here (the app then asks for a second press to leave)
  U.back = () => {
    // the last ten seconds before Christmas: hold still (on the opening screen too)
    if (document.body.classList.contains('xm-counting')) return true;
    if (Gate.open) return false;
    if (Viewer.open || Advent.open || (window.Xmas && Xmas.open) || (window.Flake && Flake.open) || (window.Cracker && Cracker.open)) {
      dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      return true;
    }
    // a gift card under the tree
    const card = U.$('.gcard.is-on');
    if (card && chapters[cur].contains(card)) { card.click(); return true; }
    // the light-painting photo: put it away, but keep what she wrote (the × button starts over)
    const print = U.$('.light-print.is-on');
    if (print && chapters[cur].contains(print)) { print.dispatchEvent(new Event('putaway')); return true; }
    if (busy) return true;
    return cur > 0 && go(cur - 1);
  };
  const cue = () => setTimeout(() => document.body.classList.add('cue-on'), 9000);
  if (Gate.open) U.on('begun', cue); else cue();
})();
