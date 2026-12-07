/* ==========================================================================
   小彩蛋 — little things nobody tells her about (until he does).
   · type 520 (or 1314, or his name) anywhere: hearts drift up, and he answers
   · on a phone, tap the chapter name in the corner five times
   · the browser tab counts the days
   ========================================================================== */
(function () {
  const C = U.C;
  const E = (window.Extras = {});
  const eggs = () => C.eggs || {};
  let buf = '', busy = false;

  // the tab title: 冬夜的窗 · 第 323 天
  const days = U.daysTogether();
  if (days && days > 0) document.title = `${document.title} · 第 ${days} 天`;

  function heartSVG(c) {
    return `<svg viewBox="0 0 32 29" aria-hidden="true"><path fill="${c}" d="M16 28.4 13.7 26.3C5.6 19 .2 14.1.2 8.1.2 3.2 4 -.6 8.9-.6c2.7 0 5.4 1.3 7.1 3.3C17.7.7 20.4-.6 23.1-.6c4.9 0 8.7 3.8 8.7 8.7 0 6-5.4 10.9-13.5 18.2L16 28.4z"/></svg>`;
  }

  E.hearts = function (key) {
    const e = eggs()[key];
    if (!e || busy) return;
    busy = true;
    const layer = U.el('div', 'egg');
    layer.setAttribute('aria-live', 'polite');
    const cols = ['#ff9aa8', '#ffb3a1', '#ffd3a8', '#f7768a', '#ffc2cf'];
    const n = Math.round(U.clamp((innerWidth * innerHeight) / 32000, 18, 46));
    for (let i = 0; i < n; i++) {
      const h = U.el('i', 'egg__h', heartSVG(U.pick(cols)));
      const s = U.rand(14, 40);
      h.style.cssText = `left:${U.rand(2, 98).toFixed(1)}%;width:${s.toFixed(0)}px;--dx:${U.rand(-80, 80).toFixed(0)}px;--r:${U.rand(-30, 30).toFixed(0)}deg;--t:${U.rand(3.6, 6.4).toFixed(2)}s;--d:${U.rand(0, 2.4).toFixed(2)}s;--o:${U.rand(0.55, 0.95).toFixed(2)}`;
      layer.appendChild(h);
    }
    const msg = U.el('div', 'egg__msg', `<b>${U.fill(e[0] || '')}</b>${e[1] ? `<small>${U.fill(e[1])}</small>` : ''}`);
    layer.appendChild(msg);
    document.body.appendChild(layer);
    requestAnimationFrame(() => layer.classList.add('is-on'));
    // a little arpeggio, from the chord that is playing right now
    const A = window.AudioFX;
    if (A && A.started) {
      if (A.duck && !document.body.classList.contains('viewer-open')) { A.duck(true); setTimeout(() => { if (!document.body.classList.contains('viewer-open')) A.duck(false); }, 3200); }
      [0, 1, 2, 3, 4, 6].forEach((k, i) => setTimeout(() => A.starNote && A.starNote(k + 2, 0.5 - i * 0.04), 160 + i * 170));
    }
    setTimeout(() => layer.classList.add('is-off'), 5200);
    setTimeout(() => { layer.remove(); busy = false; }, 7000);
  };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return;
    if (!e.key || e.key.length !== 1) return;
    buf = (buf + e.key.toLowerCase()).slice(-16);
    for (const k of Object.keys(eggs())) {
      if (buf.endsWith(String(k).toLowerCase())) { buf = ''; E.hearts(k); break; }
    }
  });

  /* ---------- little findings under the numbers in 贰 · 星 ---------- */
  (function facts() {
    const el = document.querySelector('.sky-fact');
    const F = (C.sky || {}).facts;
    const M = U.M;
    if (!el || !F || !(M.items || []).length) return;
    const items = M.items.filter((x) => !x.guessed && U.parseT(x.t));
    const P = M.places || [];
    const pname = (i) => (i >= 0 && P[i] ? P[i].name || P[i].city || '' : '');
    const dateOf = (t) => `${t.y}.${t.mo}.${t.d}`;
    const km = (a, b) => {
      const r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
      const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
      return 6371 * 2 * Math.asin(Math.sqrt(h));
    };
    const list = [];
    // the day with the most photos
    const days = new Map();
    items.forEach((x) => { const k = x.t.slice(0, 10); if (!days.has(k)) days.set(k, []); days.get(k).push(x); });
    const busy = [...days.values()].sort((a, b) => b.length - a.length)[0];
    if (F.busiest && busy && busy.length >= 6) list.push({ txt: F.busiest.replace('{date}', `<b>${dateOf(U.parseT(busy[0].t))}</b>`).replace('{n}', `<b>${busy.length}</b>`), open: busy });
    // home is where most photos were taken; the farthest place, and the one visited most after home
    if (P.length > 1) {
      const home = P.reduce((a, b) => (b.count > a.count ? b : a));
      const homeName = home.city || home.name;
      const far = P.filter((p) => p !== home).map((p) => [p, km(home, p)]).sort((a, b) => b[1] - a[1])[0];
      if (F.farthest && far && far[1] > 80) {
        const pi = P.indexOf(far[0]);
        list.push({ txt: F.farthest.replace('{place}', ` <b>${far[0].name || far[0].city}</b> `).replace('{home}', homeName).replace('{km}', `<b>${U.fmtNum(Math.round(far[1]))}</b>`), open: M.items.filter((x) => x.place === pi), title: far[0].name || far[0].city });
      }
      const byCity = new Map();
      P.forEach((p, i) => { const c = p.city || p.name; if (!c || c === homeName) return; byCity.set(c, (byCity.get(c) || []).concat(i)); });
      const often = [...byCity.entries()].map(([c, ids]) => [c, ids, M.items.filter((x) => ids.includes(x.place)).length]).sort((a, b) => b[2] - a[2])[0];
      if (F.often && often && often[2] >= 5) list.push({ txt: F.often.replace('{home}', homeName).replace('{place}', ` <b>${often[0]}</b> `), open: M.items.filter((x) => often[1].includes(x.place)), title: often[0] });
    }
    // the latest at night (counted from 5 in the morning)
    const late = items.map((x) => [x, U.parseT(x.t)]).sort((a, b) => ((b[1].h * 60 + b[1].mi + 1140) % 1440) - ((a[1].h * 60 + a[1].mi + 1140) % 1440))[0];
    if (F.latest && late && (late[1].h >= 23 || late[1].h < 5)) {
      const t = late[1];
      list.push({ txt: F.latest.replace('{date}', `<b>${dateOf(t)}</b>`).replace('{time}', `${U.timeWord(t.h)} <b>${U.pad(t.h)}:${U.pad(t.mi)}</b>`), open: [late[0]] });
    }
    // the very first
    const first = items.slice().sort((a, b) => a.ts - b.ts)[0];
    if (F.first && first) {
      const pl = pname(first.place);
      const tx = (pl ? F.first.replace('{place}', ` <b>${pl}</b>`) : F.first.replace(/\s*在?\{place\}/, '')).replace('{date}', `<b>${dateOf(U.parseT(first.t))}</b>`);
      list.push({ txt: tx, open: [first] });
    }
    if (!list.length) return;
    let k = Math.floor(Math.random() * list.length), timer = 0;
    const show = () => {
      el.classList.remove('is-on');
      setTimeout(() => { el.innerHTML = U.fill(list[k].txt); el.classList.add('is-on'); }, 700);
    };
    const cycle = () => { clearInterval(timer); timer = setInterval(() => { if (document.body.dataset.ch === '1' && !document.body.classList.contains('viewer-open')) { k = (k + 1) % list.length; show(); } }, 7000); };
    setTimeout(() => { show(); cycle(); }, 3200);
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const f = list[k];
      if (!f || !f.open.length) return;
      const idx = f.open.length === 1 ? M.items.indexOf(f.open[0]) : 0;
      U.emit('open-viewer', f.open.length === 1 ? { list: M.items, index: Math.max(0, idx), from: el.getBoundingClientRect() } : { list: f.open, index: 0, from: el.getBoundingClientRect(), title: f.title });
    });
  })();

  // added to the home screen, it opens like an app; pages she has seen keep working offline
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !U.app && !/[?&]nosw/.test(location.search)) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  // no keyboard on a phone: five quick taps on the chapter name
  const tag = document.querySelector('.chap-tag');
  if (tag) {
    let taps = [];
    tag.style.pointerEvents = 'auto';
    tag.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = performance.now();
      taps = taps.filter((x) => now - x < 2200);
      taps.push(now);
      if (taps.length >= 5) { taps = []; const k = Object.keys(eggs())[0]; k && E.hearts(k); }
    });
  }
})();
