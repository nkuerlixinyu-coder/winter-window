/* ==========================================================================
   core — small shared toolkit: math, dates, DOM, one RAF loop, pointer, cursor
   ========================================================================== */
(function () {
  const U = (window.U = {});

  // ?date=2026-12-24 (or 2026-12-24T23, or 2026-12-24T23:59:40) pretends it is that moment,
  // to see what she will see on a special day. a preview keeps its own progress (in this tab
  // only), so nothing she has done is touched
  U.preview = false;
  try {
    const q = /[?&]date=(\d{4})-(\d{1,2})-(\d{1,2})(?:T(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?)?/.exec(location.search);
    if (q && +q[2] >= 1 && +q[2] <= 12 && +q[3] >= 1 && +q[3] <= 31) {
      const Real = Date, now = new Real();
      const at = new Real(+q[1], +q[2] - 1, +q[3],
        q[4] != null ? +q[4] : now.getHours(), q[5] != null ? +q[5] : now.getMinutes(), q[6] != null ? +q[6] : (q[5] != null ? 0 : now.getSeconds()));
      const off = at - now;
      // a function, not a class: Date() without new must still work
      const Shifted = function (...a) {
        if (!new.target) return new Real(Real.now() + off).toString();
        return a.length ? new Real(...a) : new Real(Real.now() + off);
      };
      Shifted.prototype = Real.prototype;
      Shifted.now = () => Real.now() + off;
      Shifted.UTC = Real.UTC; Shifted.parse = Real.parse;
      window.Date = Shifted;
      U.preview = true;
    }
  } catch (e) {}

  /* ---------- math ---------- */
  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.smooth = (a, b, v) => { const t = U.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  U.rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.ease = {
    outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    outBack: (t) => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };
  // frame-rate independent damping
  U.damp = (a, b, lambda, dt) => U.lerp(a, b, 1 - Math.exp(-lambda * dt));

  /* ---------- DOM ---------- */
  U.$ = (s, r = document) => r.querySelector(s);
  U.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  U.el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  // how many pixels a full-screen canvas may use. a big or high-dpi screen renders a little
  // under its native resolution (it is all glow, blur and snow — nobody can tell) instead of
  // dropping frames; if frames still come slowly, U.quality lowers it further (see the loop)
  const BUDGET = { light: 2.2e6, normal: 3.4e6, detail: 4.6e6 };
  U.quality = 1;
  U.dpr = (cap = 2, kind = 'normal') => {
    const d = Math.min(window.devicePixelRatio || 1, cap);
    if (kind === 'small') return d;
    const px = Math.max(1, innerWidth * innerHeight);
    // U.quality scales the pixel count (so 0.8 = 80% of the pixels), on any screen
    return Math.max(0.5, Math.min(d, Math.sqrt((BUDGET[kind] || BUDGET.normal) / px)) * Math.sqrt(U.quality));
  };
  // one size for all the words and buttons: 1 at 1600x900, a little more on a big screen, a little less on a small one
  // (grows slower than the screen itself, so a 27-inch monitor feels composed rather than blown up)
  U.ui = 1;
  function uiScale() {
    const k = Math.min(innerWidth / 1600, innerHeight / 900);
    U.ui = Math.max(0.85, Math.min(1.45, Math.pow(k, 0.6)));
    document.documentElement.style.setProperty('--ui', U.ui.toFixed(3));
  }
  uiScale();
  addEventListener('resize', uiScale);
  // a phone or a tablet: no hover, a finger instead of a mouse
  U.touch = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
  if (U.touch) document.documentElement.classList.add('is-touch');
  // a small tap in the hand at the moments that matter (phones that can; iPhone browsers can't)
  // a browser from before 2021 lays most of this out wrong (inset, gap, aspect-ratio): say so plainly.
  // (the Android app checks its WebView itself and offers the update)
  if (!window.AppBridge && window.CSS && CSS.supports && !CSS.supports('inset', '0')) {
    const warn = () => { const d = document.createElement('div'); d.className = 'old-engine'; d.textContent = '这个浏览器版本有点旧，画面可能会错位。用最新的 Chrome、Edge 或 Safari 打开会好很多。'; document.body.appendChild(d); };
    document.body ? warn() : document.addEventListener('DOMContentLoaded', warn);
  }
  // opened from the packaged desktop or Android app (see tools/app): no service worker there
  U.app = /[?&]app\b/.test(location.search) || !!window.AppBridge;
  // a picture to keep: in the Android app a download link does nothing, so the app puts it in her album
  U.saveImage = (url, name) => {
    if (window.AppBridge && AppBridge.saveImage) { try { AppBridge.saveImage(url, name); return; } catch (e) {} }
    const a = document.createElement('a');
    a.download = name; a.href = url;
    document.body.appendChild(a); a.click(); a.remove();
  };
  U.buzz = (p) => { try { if (U.touch && navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  U.reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- content / stats ---------- */
  const C = (window.CONTENT = window.CONTENT || {});
  const M = (window.MEMORIES = window.MEMORIES || { items: [], places: [], visits: [], stats: {} });
  U.C = C;
  U.M = M;

  function dayIndex(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
  U.sinceDay = (() => {
    const s = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(C.since || '');
    return s ? dayIndex(+s[1], +s[2], +s[3]) : null;
  })();
  // read live (not once at load): a page left open past midnight is on the new day
  Object.defineProperty(U, 'todayDay', { get: () => { const n = new Date(); return dayIndex(n.getFullYear(), n.getMonth() + 1, n.getDate()); } });
  U.daysTogether = () => (U.sinceDay == null ? null : U.todayDay - U.sinceDay + 1);
  // whole months and years since the day you got together
  U.since = (() => { const s = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(C.since || ''); return s ? { y: +s[1], m: +s[2], d: +s[3] } : null; })();
  Object.defineProperty(U, 'today', { get: () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate(), h: n.getHours() }; } });
  U.monthsTogether = () => {
    const s = U.since, t = U.today;
    if (!s) return null;
    return (t.y - s.y) * 12 + (t.m - s.m) - (t.d < s.d ? 1 : 0);
  };
  U.yearsTogether = () => { const m = U.monthsTogether(); return m == null ? null : Math.floor(m / 12); };
  U.greet = () => { const h = U.today.h; return h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 13 ? '中午好' : h < 18 ? '下午好' : h < 23 ? '晚上好' : '夜深了'; };
  U.giftDate = () => { const g = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(C.gift || ''); return g ? `${+g[1]} 年 ${+g[2]} 月 ${+g[3]} 日` : ''; };

  U.fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));
  U.fill = (str) => {
    if (!str) return '';
    const st = M.stats || {};
    const map = {
      her: C.her || '你', me: C.me || '我', herFull: C.herFull || C.her || '你', meFull: C.meFull || C.me || '我',
      days: U.fmtNum(U.daysTogether()), photos: U.fmtNum(st.photos), places: U.fmtNum(st.places),
      km: U.fmtNum(st.km), cities: U.fmtNum(st.cities),
      months: U.fmtNum(U.monthsTogether()), years: U.fmtNum(U.yearsTogether()), giftDate: U.giftDate(), greet: U.greet(),
    };
    return String(str).replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
  };

  /* ---------- dates (always the wall-clock time where the photo was taken) ---------- */
  const WEEK = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  U.parseT = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(iso || '');
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5];
    return { y, mo, d, h, mi, wd: WEEK[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()], day: dayIndex(y, mo, d) };
  };
  U.timeWord = (h) =>
    h < 5 ? '凌晨' : h < 8 ? '清晨' : h < 11 ? '上午' : h < 13 ? '中午' : h < 17 ? '下午' : h < 19 ? '傍晚' : h < 23 ? '晚上' : '深夜';
  U.pad = (n, l = 2) => String(n).padStart(l, '0');
  U.togetherLabel = (p) => {
    if (U.sinceDay == null || !p) return '';
    const n = p.day - U.sinceDay + 1;
    const lab = C.sinceLabel || '在一起';
    if (n >= 1) return `${lab}的第 <b>${U.fmtNum(n)}</b> 天`;
    return `${lab}之前 <b>${U.fmtNum(1 - n)}</b> 天`;
  };
  U.coord = (lat, lon) => {
    const coarse = (window.MEMORIES || {}).coarse, n = coarse ? 2 : 4;
    return `${coarse ? '≈ ' : ''}${Math.abs(lat).toFixed(n)}°${lat >= 0 ? 'N' : 'S'}  ${Math.abs(lon).toFixed(n)}°${lon >= 0 ? 'E' : 'W'}`;
  };

  /* ---------- remembered progress (her stars, the tree, the promise) ----------
     add ?reset to the address to start over */
  const PK = 'xmas-p-';
  // a ?date= preview reads and writes its own copy in this tab only
  const DB = (() => { try { return U.preview ? sessionStorage : localStorage; } catch (e) { return null; } })();
  try {
    if (/[?&]reset\b/.test(location.search) && DB) {
      Object.keys(DB).filter((k) => k.indexOf(PK) === 0).forEach((k) => DB.removeItem(k));
      // take it out of the address, so reloading this tab later never wipes what she has made since
      const u = new URL(location.href);
      u.searchParams.delete('reset');
      history.replaceState(null, '', u.pathname + (u.search.length > 1 ? u.search : '') + u.hash);
    }
  } catch (e) {}
  // set() says whether it really was kept (private browsing, a full disk or a blocked
  // storage all fail quietly otherwise)
  // whatever was written this visit is also kept in memory, so with no storage at all the page
  // still remembers until it is closed (a door she opened stays open, the stars stay lit)
  const mem = new Map();
  U.store = {
    get(k, d) {
      try {
        const v = mem.has(k) ? mem.get(k) : DB.getItem(PK + k);
        return v == null ? d : JSON.parse(v);
      } catch (e) { return d; }
    },
    set(k, v) {
      const s = v == null ? null : JSON.stringify(v);
      let ok = false;
      try {
        if (s == null) { DB.removeItem(PK + k); ok = DB.getItem(PK + k) == null; }
        else { DB.setItem(PK + k, s); ok = DB.getItem(PK + k) === s; }
      } catch (e) {}
      // kept for real: storage is the truth (another tab may write it too); refused: remember it here
      if (ok) mem.delete(k); else mem.set(k, s);
      return ok;
    },
  };

  /* ---------- one RAF loop; scenes subscribe only while visible ---------- */
  // a scene subscribes with scene = true: while the photo viewer covers it, it stops drawing (U.hold)
  const subs = new Map();
  let last = performance.now();
  U.time = 0;
  U.hold = false;
  // what covers the chapters (the photo viewer, the Christmas present, the calendar, the paper, the cracker):
  // once it has faded in, the chapter underneath stops drawing, until the last of them has gone
  const holders = new Set(), holdTimers = {};
  U.cover = (who, on, after) => {
    clearTimeout(holdTimers[who]);
    if (!on) { holders.delete(who); U.hold = holders.size > 0; return; }
    const set = () => { holders.add(who); U.hold = true; };
    if (after > 0) holdTimers[who] = setTimeout(set, after); else set();
  };
  // the governor: if frames keep coming slower than ~40 fps, every canvas drops to fewer pixels.
  // it only ever steps down, and never during the first seconds or right after a stall
  let ema = 16.7, slowFor = 0, lastStep = 0;
  function govern(ms, dt) {
    if (ms > 120 || document.hidden) return;
    ema += (ms - ema) * 0.06;
    slowFor = ema > 25 ? slowFor + dt : 0;
    if (slowFor > 1.6 && U.quality > 0.55 && U.time > 4 && U.time - lastStep > 3) {
      lastStep = U.time; slowFor = 0; ema = 16.7;
      U.quality = Math.max(0.55, +(U.quality * 0.8).toFixed(3));
      U.emit('quality', U.quality);
    }
  }
  U.fps = () => 1000 / ema;
  function frame(now) {
    const ms = now - last;
    const dt = Math.min(0.05, ms / 1000);
    last = now;
    U.time += dt;
    govern(ms, dt);
    subs.forEach((scene, fn) => { if (scene && U.hold) return; try { fn(dt, U.time); } catch (e) { console.error(e); subs.delete(fn); } });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  U.loop = { add: (fn, scene) => subs.set(fn, !!scene), remove: (fn) => subs.delete(fn), size: () => subs.size };

  U.tween = ({ dur = 1, ease = U.ease.outCubic, update, done, delay = 0 }) => {
    let t = -delay;
    let stopped = false;
    const fn = (dt) => {
      if (stopped) return;
      t += dt;
      if (t < 0) return;
      const k = Math.min(1, t / dur);
      update && update(ease(k), k);
      if (k >= 1) { U.loop.remove(fn); done && done(); }
    };
    U.loop.add(fn);
    return { stop() { stopped = true; U.loop.remove(fn); } };
  };
  U.wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

  U.loadImg = (src) => new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    im.onerror = rej;
    im.src = src;
    // decode off the main thread before anyone paints it, so a big photo never stalls a frame
    if (im.decode) im.decode().then(() => res(im), () => { im.complete && im.naturalWidth ? res(im) : (im.onload = () => res(im)); });
    else im.onload = () => res(im);
  });

  /* ---------- pointer ---------- */
  const P = (U.pointer = { x: innerWidth / 2, y: innerHeight / 2, px: innerWidth / 2, py: innerHeight / 2, vx: 0, vy: 0, down: false, active: false, inside: true, lastMove: 0 });
  addEventListener('pointermove', (e) => {
    P.x = e.clientX; P.y = e.clientY; P.active = true; P.inside = true; P.lastMove = performance.now();
    Cursor.place && Cursor.place(P.x, P.y);
    if (Cursor.el && !Cursor._seen) { Cursor._seen = true; Cursor.el.classList.remove('is-out'); }
  }, { passive: true });
  // leaving the window: pointerout with nowhere to go
  addEventListener('pointerout', (e) => { if (!e.relatedTarget) { P.inside = false; Cursor.el && Cursor.el.classList.add('is-out'); } });
  addEventListener('pointerover', () => { if (!P.inside) { P.inside = true; Cursor.el && Cursor.el.classList.remove('is-out'); } });
  // a finger has no hover: where it touches is where the pointer is
  addEventListener('pointerdown', (e) => {
    P.down = true; P.x = e.clientX; P.y = e.clientY; P.active = true; P.inside = true; P.type = e.pointerType;
    if (e.pointerType === 'touch') { P.px = P.x; P.py = P.y; P.vx = P.vy = 0; }
  });
  // a touch the phone takes back (a swipe from the edge, a call coming in) never sends pointerup
  const up = () => { P.down = false; Cursor.el && Cursor.el.classList.remove('is-down'); };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  addEventListener('blur', up);
  document.addEventListener('visibilitychange', () => { if (document.hidden) up(); });
  U.loop.add((dt) => {
    const vx = (P.x - P.px) / Math.max(dt, 1e-3), vy = (P.y - P.py) / Math.max(dt, 1e-3);
    P.vx = U.lerp(P.vx, vx, 0.35); P.vy = U.lerp(P.vy, vy, 0.35);
    P.px = P.x; P.py = P.y;
  });

  /* ---------- custom cursor ---------- */
  const Cursor = (U.cursor = {
    el: null, ring: null, dot: null, label: null, mode: 'default', hover: null,
    x: -1, y: -1,
    init() {
      const el = U.el('div', 'cursor', '<div class="cursor__ring"></div><div class="cursor__dot"></div><div class="cursor__label"></div>');
      el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
      this.el = el; this.ring = el.children[0]; this.dot = el.children[1]; this.label = el.children[2];
      // the dot itself is drawn by the system, so it never lags or jumps, even on a slow frame;
      // only the ring and the label are animated here and follow it.
      // (two small files, not data: URLs — every element reads this value whenever its style is
      // worked out, and a few kilobytes of inline image made each frame noticeably slower)
      // (a finger has no pointer to draw)
      if (!U.touch) try {
        // full addresses: a url() inside a CSS variable is read against the stylesheet in some browsers, the page in others
        const a = new URL('assets/img/dot.png', document.baseURI).href, b = new URL('assets/img/dot@2x.png', document.baseURI).href;
        const set = `-webkit-image-set(url("${a}") 1x, url("${b}") 2x) 16 16, auto`;
        this.native = CSS.supports('cursor', set) ? set : `url("${a}") 16 16, auto`;
        document.documentElement.classList.add('has-native-dot');
      } catch (e) { this.native = null; }
      new MutationObserver(() => this.sync()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      document.addEventListener('pointerover', (e) => {
        const t = e.target.closest && e.target.closest('[data-cursor]');
        this.setHover(t ? t.getAttribute('data-cursor') : null, t);
      });
      addEventListener('pointerdown', () => el.classList.add('is-down'));
      addEventListener('pointerup', () => el.classList.remove('is-down'));
      addEventListener('pointercancel', () => el.classList.remove('is-down'));
      // nothing to draw until the pointer has actually been somewhere
      if (!P.active) el.classList.add('is-out');
      this.place(P.x, P.y);
    },
    // the ring and the label sit exactly on the pointer, moved the moment it moves.
    // (a ring that eases after the pointer reads as a second cursor jumping about)
    place(x, y) {
      if (!this.el || (x === this.x && y === this.y)) return;
      this.x = x; this.y = y;
      const t = `translate3d(${x}px,${y}px,0)`;
      this.ring.style.transform = t;
      this.label.style.transform = t;
      if (!this.native) this.dot.style.transform = t;
    },
    setMode(m) { this.mode = m; this.el && (this.el.dataset.mode = m); this.sync(); },
    // where the chapter's own pointer is the cursor (the bauble, the sparkler, the candle) the dot hides
    sync() {
      if (!this.el) return;
      // over the photo viewer and the other full-screen layers, the system pointer is always drawn
      const viewer = /(^|\s)(viewer|adv|xm|fl|cr)-open(\s|$)/.test(document.body.className);
      // the ring only appears around something she can touch (and as the cloth on the window)
      const ring = viewer ? !!this.hover : (this.mode === 'glass' || !!this.hover || this.el.classList.contains('has-label'));
      this.el.classList.toggle('is-ring', ring);
      if (!this.native) return;
      // only the sparkler and the candle replace the pointer; everywhere else the system draws it
      const show = viewer || this.mode !== 'hidden' || this.hover === 'btn';
      const v = show ? this.native : 'none';
      if (v !== this._nv) { this._nv = v; document.documentElement.style.setProperty('--cur', v); }
    },
    setHover(kind, target) {
      if (!this.el) return;
      this.hover = kind;
      this.el.dataset.hover = kind || '';
      const txt = target && target.getAttribute('data-cursor-label');
      this.label.textContent = txt || '';
      this.el.classList.toggle('has-label', !!txt);
      this.sync();
    },
  });

  /* ---------- tiny event bus ---------- */
  const bus = {};
  U.on = (n, f) => (bus[n] = bus[n] || []).push(f);
  U.emit = (n, ...a) => (bus[n] || []).forEach((f) => { try { f(...a); } catch (e) { console.error(e); } });

  // a new day while the page is open (left open overnight, or back from the background):
  // U.emit('day') so the calendar, the chapters and Christmas can catch up
  let dayNow = U.todayDay;
  const checkDay = () => { const d = U.todayDay; if (d !== dayNow) { dayNow = d; U.emit('day', d); } };
  setInterval(checkDay, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
  addEventListener('pageshow', checkDay);
  U.checkDay = checkDay;
})();
