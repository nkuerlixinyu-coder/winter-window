/* ==========================================================================
   advent — 圣诞倒数. From the day she got this (later winters: from 12-01) to
   Christmas, one little door a day. Behind each: a day from our year, walked
   through in order (the first door is the first photo, the last door the
   newest), and a line from content.js.
   It only exists in that season: a small gift box in the corner, with a dot
   while today's door is still shut, and a line on the opening screen.
   ========================================================================== */
(function () {
  const C = window.CONTENT || {};
  const M = window.MEMORIES || { items: [], places: [] };
  const D = C.advent || {};
  const A = (window.Advent = { open: false });
  const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})/;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let root, grid, hintEl, subEl, card, cardIn, btn, S = null, doors = [], cardOn = false, hintT = 0;

  // this winter's doors, or null outside the season
  function season() {
    if (D.on === false || !(M.items || []).length) return null;
    const T = U.today, g = ISO.exec(C.gift || '');
    if (T.m !== 12) return null;
    let start = 1;
    if (g) {
      if (T.y < +g[1]) return null;                       // not given yet
      if (T.y === +g[1] && +g[2] === 12) start = +g[3];   // the first winter starts on the day she got it
    }
    if (start > 25 || T.d < start) return null;
    const days = [];
    for (let d = start; d <= 25; d++) days.push(d);
    return { y: T.y, start, days, today: T.d };
  }

  const opened = () => new Set(((U.store.get('advent', {}) || {})[S.y]) || []);
  function markOpen(d) {
    const all = U.store.get('advent', {}) || {};
    const s = new Set(all[S.y] || []);
    s.add(d);
    all[S.y] = [...s];
    U.store.set('advent', all);
  }

  // the best photo of each day, in order; the year just gone if it has enough days
  function pool(n) {
    const byDay = new Map();
    M.items.forEach((it) => {
      if (it.kind === 'video' || !it.thumb) return;
      const t = U.parseT(it.t);
      if (!t || it.guessed) return;
      const k = `${t.y}-${t.mo}-${t.d}`;
      const score = (it.star ? 2 : 0) + (it.kind === 'live' ? 0.3 : 0) - Math.abs((it.lum || 0.45) - 0.48) * 2;
      const cur = byDay.get(k);
      if (!cur || score > cur.score) byDay.set(k, { it, t, score });
    });
    let days = [...byDay.values()].sort((a, b) => a.it.ts - b.it.ts);
    const recent = days.filter((x) => x.t.y === S.y || (x.t.y === S.y - 1 && x.t.mo === 12));
    if (recent.length >= n) days = recent;
    return days;
  }

  // the chapters that open on this door's day (the first winter only)
  const chaptersOn = (d) => (window.Story ? Story.opensOnDay(S.y, 12, d) : []);
  function noteFor(i, d) {
    const key = `12-${U.pad(d)}`;
    if (D.days && D.days[key]) return D.days[key];
    const ch = chaptersOn(d);
    if (ch.length && (C.story || {}).door) return Story.say('door', ch[0]);
    if (window.Story && d === Story.dongzhi(S.y) && D.dongzhi) return D.dongzhi;
    if (i === 0 && D.first) return D.first;
    const L = D.lines || [];
    return L.length ? L[(i + S.y) % L.length] : '';
  }

  function placeOf(it) {
    const p = it && it.place >= 0 ? (M.places || [])[it.place] : null;
    return p ? p.name || p.city || '' : '';
  }

  /* ---------- the doors ---------- */
  function build() {
    grid.innerHTML = '';
    const N = S.days.length, P = pool(N);
    doors = S.days.map((d, i) => {
      const pick = P.length ? P[N === 1 ? P.length - 1 : Math.round((i * (P.length - 1)) / (N - 1))] : null;
      const el = U.el('button', `adv-d c${(i * 3 + (i >> 2)) % 5}`);
      if (d === 25) el.classList.add('is-xmas');
      el.innerHTML = `<span class="adv-d__in"></span><span class="adv-d__door"><b>${d}</b><small>${d === 25 ? U.fill(D.xmasDoor || '圣诞') : U.fill(D.month || '12 月')}</small></span>`;
      grid.appendChild(el);
      const o = { el, d, i, pick, note: noteFor(i, d) };
      el.addEventListener('click', (e) => { e.stopPropagation(); tap(o); });
      return o;
    });
    paint();
  }

  function paint() {
    const open = opened();
    doors.forEach((o) => {
      const isOpen = open.has(o.d), locked = o.d > S.today && !isOpen;
      o.el.classList.toggle('is-locked', locked);
      o.el.classList.toggle('is-today', o.d === S.today && !isOpen);
      o.el.classList.toggle('is-open', isOpen);
      if (isOpen && o.pick) o.el.querySelector('.adv-d__in').style.backgroundImage = `url("${o.pick.it.thumb}")`;
      o.el.setAttribute('data-cursor', locked ? 'default' : 'btn');
      o.el.setAttribute('data-cursor-label', locked ? '' : isOpen ? (D.again || '再看看') : (D.openLabel || '拆开'));
      o.el.setAttribute('aria-label', `12 月 ${o.d} 日`);
    });
    syncBtn();
  }

  function syncBtn() {
    if (!btn) return;
    const s = season();
    btn.hidden = !s;
    if (s) { if (!S) S = s; btn.classList.toggle('has-new', !opened().has(s.today) && s.today <= 25); }
  }

  function hint(html, sec) {
    clearTimeout(hintT);
    hintEl.classList.remove('is-on');
    hintT = setTimeout(() => {
      hintEl.innerHTML = html;
      hintEl.classList.add('is-on');
      if (sec) hintT = setTimeout(() => { hintEl.classList.remove('is-on'); hintT = setTimeout(() => { hintEl.innerHTML = countdown(); hintEl.classList.add('is-on'); }, 600); }, sec * 1000);
    }, 260);
  }

  function countdown() {
    const d = S.today;
    if (d < 25) return U.fill(D.left || '').replace('{n}', `<b>${25 - d}</b>`);
    if (d === 25) return U.fill(D.xmas || '');
    return U.fill(D.after || '');
  }

  function tap(o) {
    if (cardOn) return;
    if (o.d > S.today && !opened().has(o.d)) {
      o.el.classList.remove('is-wiggle'); void o.el.offsetWidth; o.el.classList.add('is-wiggle');
      hint(U.fill(D.wait || '').replace('{n}', `<b>${o.d - S.today}</b>`), 2.6);
      window.AudioFX && AudioFX.thump && AudioFX.thump(0.2);
      return;
    }
    if (opened().has(o.d)) { show(o); return; }
    markOpen(o.d);
    if (o.pick) o.el.querySelector('.adv-d__in').style.backgroundImage = `url("${o.pick.it.thumb}")`;
    o.el.classList.remove('is-today');
    o.el.classList.add('is-open');
    U.buzz(14);
    if (window.AudioFX) { AudioFX.paper && AudioFX.paper(0.5); AudioFX.ting && AudioFX.ting(o.i % 8, 0.45); }
    if (o.pick) { const im = new Image(); im.src = o.pick.it.src || o.pick.it.thumb; }
    // (closed in the meantime: the door stays open, the card waits for next time)
    clearTimeout(tapT);
    tapT = setTimeout(() => { if (!A.open || !S) return; paint(); show(o); if (o.d === S.today) hint(countdown()); }, 820);
  }

  /* ---------- what was behind the door ---------- */
  function show(o) {
    const it = o.pick && o.pick.it, t = o.pick && o.pick.t, place = placeOf(it);
    const left = o.d < 25 ? U.fill(D.leftFrom || D.left || '').replace('{n}', `<b>${25 - o.d}</b>`) : U.fill(D.xmas || '');
    const more = extras(o);
    cardIn.innerHTML = `
      <p class="adv-card__day">${U.fill(D.month || '12 月')} <b>${o.d}</b> ${U.fill(D.dayWord || '日')}</p>
      ${it ? `<figure class="adv-card__photo" data-cursor="btn" data-cursor-label="${esc(D.look || '看看那天')}"><img src="${it.thumb}" alt=""><figcaption>${t.y}.${t.mo}.${t.d}${place ? ' · ' + esc(place) : ''}</figcaption></figure>` : ''}
      ${o.note ? `<p class="adv-card__note">${U.fill(o.note)}</p>` : ''}
      <p class="adv-card__left">${left}</p>
      <div class="adv-card__btns${more ? ' has-go' : ''}">${more}<button class="adv-card__close" data-cursor="btn">${U.fill(D.close || '收好')}</button></div>`;
    U.$$('[data-act]', cardIn).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); act(b.dataset.act, +b.dataset.k); }));
    const img = cardIn.querySelector('img');
    if (img && it.src) { const big = new Image(); big.onload = () => { if (img.isConnected) img.src = it.src; }; big.src = it.src; }
    const fig = cardIn.querySelector('.adv-card__photo');
    if (fig) fig.addEventListener('click', (e) => {
      e.stopPropagation();
      const day = it.t.slice(0, 10), list = M.items.filter((x) => x.t && x.t.slice(0, 10) === day);
      U.emit('open-viewer', { list, index: Math.max(0, list.indexOf(it)), from: fig.getBoundingClientRect(), title: `${t.y}.${t.mo}.${t.d}${place ? ' · ' + place : ''}` });
    });
    cardIn.querySelector('.adv-card__close').addEventListener('click', (e) => { e.stopPropagation(); hideCard(); });
    cardOn = true;
    card.classList.add('is-on');
    if (o.d === 25 && window.AudioFX && AudioFX.bells) AudioFX.bells(0.7);
  }

  // what else is behind a door: a chapter that opened that day, a small game, the Christmas present
  function extras(o) {
    const out = [], key = `12-${U.pad(o.d)}`;
    const ch = chaptersOn(o.d).filter((k) => Story.isOpen(k));
    if (ch.length && (C.story || {}).doorGo) out.push(`<button class="adv-card__go" data-cursor="btn" data-act="go" data-k="${ch[0]}">${esc(Story.say('doorGo', ch[0]))}</button>`);
    const g = (D.games || {})[key];
    if (g === 'flake' && window.Flake) out.push(`<button class="adv-card__go" data-cursor="btn" data-act="flake">${U.fill((C.flake || {}).door || '剪一片雪花')}</button>`);
    if (g === 'cracker' && window.Cracker) out.push(`<button class="adv-card__go" data-cursor="btn" data-act="cracker">${U.fill((C.cracker || {}).door || '拉开它')}</button>`);
    if (o.d === 25 && window.Xmas && (C.xmas || {}).on !== false) out.push(`<button class="adv-card__go is-gift" data-cursor="btn" data-act="xmas">${U.fill(Xmas.seen(S.y) ? (C.xmas || {}).replay || '再看一遍' : (C.xmas || {}).door || '拆开圣诞礼物')}</button>`);
    return out.join('');
  }
  function act(a, k) {
    A.hide();
    setTimeout(() => {
      if (a === 'go') U.go && U.go(k);
      else if (a === 'flake') Flake.show();
      else if (a === 'cracker') Cracker.show();
      else if (a === 'xmas') Xmas.play({ film: Xmas.seen(S.y) });
    }, 420);
  }

  function hideCard() {
    if (!cardOn) return;
    cardOn = false;
    card.classList.remove('is-on');
    window.AudioFX && AudioFX.paper && AudioFX.paper(0.35);
  }

  A.show = function () {
    S = season();
    if (!S || A.open) return;
    build();
    A.open = true;
    root.hidden = false;
    void root.offsetWidth;
    root.classList.add('is-on');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('adv-open');
    U.cover('advent', true, 750);
    subEl.innerHTML = U.fill(S.start > 1 ? D.subFirst || D.sub || '' : D.sub || '').replace('{start}', S.start);
    window.AudioFX && AudioFX.whoosh && AudioFX.whoosh(0.3);
    hintEl.innerHTML = '';
    if (!opened().has(S.today) && S.today <= 25) hint(U.fill(D.todayHint || countdown()));
    else hint(countdown());
  };

  let tapT = 0;
  A.hide = function () {
    if (!A.open) return;
    A.open = false;
    clearTimeout(tapT);
    hideCard();
    root.classList.remove('is-on');
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('adv-open');
    U.cover('advent', false);
    syncBtn();
    setTimeout(() => { if (!A.open) root.hidden = true; }, 800);
  };

  A.init = function () {
    if (D.on === false) return;
    root = U.el('div', 'adv');
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('aria-label', D.title || '圣诞倒数');
    root.innerHTML = `
      <button class="adv__x" data-cursor="btn" aria-label="关上"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <header class="adv__head"><h2 class="adv__title">${U.fill(D.title || '圣诞倒数')}</h2><p class="adv__sub"></p></header>
      <div class="adv__grid"></div>
      <p class="adv__hint"></p>
      <div class="adv-card"><article class="adv-card__in"></article></div>`;
    document.body.appendChild(root);
    grid = root.querySelector('.adv__grid');
    hintEl = root.querySelector('.adv__hint');
    subEl = root.querySelector('.adv__sub');
    card = root.querySelector('.adv-card');
    cardIn = root.querySelector('.adv-card__in');
    // the page underneath never hears about clicks in here
    root.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === root) A.hide(); });
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    card.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === card) hideCard(); });
    root.querySelector('.adv__x').addEventListener('click', (e) => { e.stopPropagation(); A.hide(); });
    addEventListener('keydown', (e) => {
      if (!A.open || (window.Viewer && Viewer.open)) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cardOn ? hideCard() : A.hide(); }
    }, true);

    // the gift box in the corner
    btn = U.el('button', 'adv-btn', '<svg viewBox="0 0 24 24"><path d="M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20"/><path d="M12 7.5C10.6 4.6 7.4 4.3 7.4 6.2 7.4 7.4 9.6 7.5 12 7.5zM12 7.5c1.4-2.9 4.6-3.2 4.6-1.3 0 1.2-2.2 1.3-4.6 1.3z"/></svg><i></i>');
    btn.setAttribute('data-cursor', 'btn');
    btn.setAttribute('data-cursor-label', D.title || '圣诞倒数');
    btn.setAttribute('aria-label', D.title || '圣诞倒数');
    btn.addEventListener('click', (e) => { e.stopPropagation(); A.show(); });
    document.body.appendChild(btn);
    syncBtn();
    // past midnight with the page open: a new door (and the dot on the box)
    U.on('day', () => {
      if (!A.open) { syncBtn(); return; }
      S = season();
      if (!S) { A.hide(); return; }
      build();
      hint(!opened().has(S.today) && S.today <= 25 ? U.fill(D.todayHint || countdown()) : countdown());
    });

    // on the opening screen (not the very first time: then the whole evening comes first)
    const s = season();
    if (s && window.Gate && Gate.open) {
      S = s;
      const gi = document.querySelector('.gate__in');
      const first = document.querySelector('.gate.is-first');
      if (gi && !first && !Gate.xmas && !opened().has(s.today) && s.today <= 25 && D.gate) {
        const b = U.el('button', 'gate__adv', U.fill(D.gate));
        b.setAttribute('data-cursor', 'btn');
        // clicking it lets her in, then opens the calendar
        b.addEventListener('click', () => { Gate.after = () => A.show(); }, true);
        gi.appendChild(b);
      }
    }
  };
})();
