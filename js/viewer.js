/* ==========================================================================
   the memory viewer — one moment at a time, in the order it happened.
   when / where / how far into “us” it was, a line of words, the live photo
   moving when you look at it. ← → / wheel / filmstrip / space = slideshow.
   ========================================================================== */
(function () {
  const V = (window.Viewer = { open: false });
  const M = U.M;
  let root, stage, frames, metaEl, stripEl, stripInner, countEl, ctxEl, amb, progressEl, mapCv;
  let list = [], idx = 0, cur = 0, slideshow = false, slideT = 0, lastWheel = 0, liveTimer = 0, preT = 0, kb = null;

  function build() {
    root = U.el('div', 'viewer');
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = `
      <div class="viewer__amb"><div class="amb"></div><div class="amb"></div></div>
      <div class="viewer__top">
        <div class="viewer__ctx"></div>
        <div class="viewer__count"></div>
        <div class="viewer__btns">
          <button class="vbtn viewer__play" data-cursor="btn" data-cursor-label="自动放映" aria-label="自动放映"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></button>
          <button class="vbtn viewer__close" data-cursor="btn" data-cursor-label="回去" aria-label="关闭"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        </div>
      </div>
      <div class="viewer__stage">
        <div class="vframe"><img class="vimg" alt=""><video class="vvid" playsinline preload="none"></video><div class="vlive"><i></i><span>实况</span></div></div>
        <div class="vframe"><img class="vimg" alt=""><video class="vvid" playsinline preload="none"></video><div class="vlive"><i></i><span>实况</span></div></div>
        <div class="vnav vnav--prev" data-cursor="prev" data-cursor-label="上一张"></div>
        <div class="vnav vnav--next" data-cursor="next" data-cursor-label="下一张"></div>
      </div>
      <aside class="viewer__meta"></aside>
      <div class="viewer__strip"><div class="strip__inner"></div></div>
      <div class="viewer__progress"><i></i></div>`;
    document.body.appendChild(root);
    stage = root.querySelector('.viewer__stage');
    frames = U.$$('.vframe', root).map((el) => ({ el, img: el.querySelector('.vimg'), vid: el.querySelector('.vvid'), live: el.querySelector('.vlive'), it: null }));
    metaEl = root.querySelector('.viewer__meta');
    stripEl = root.querySelector('.viewer__strip');
    stripInner = root.querySelector('.strip__inner');
    countEl = root.querySelector('.viewer__count');
    ctxEl = root.querySelector('.viewer__ctx');
    amb = U.$$('.amb', root);
    progressEl = root.querySelector('.viewer__progress i');

    root.querySelector('.viewer__close').addEventListener('click', close);
    root.querySelector('.viewer__play').addEventListener('click', (e) => { e.stopPropagation(); toggleShow(); });
    root.querySelector('.vnav--prev').addEventListener('click', () => go(-1));
    root.querySelector('.vnav--next').addEventListener('click', () => go(1));
    root.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.target.closest('.viewer__strip')) { stripEl.scrollLeft += e.deltaY + e.deltaX; return; }
      const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const now = performance.now();
      if (Math.abs(d) < 8 || now - lastWheel < 420) return;
      lastWheel = now;
      go(d > 0 ? 1 : -1);
    }, { passive: false });
    // drag / swipe
    let sx = null;
    stage.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    stage.addEventListener('pointerup', (e) => { if (sx != null && Math.abs(e.clientX - sx) > 60) go(e.clientX < sx ? 1 : -1); sx = null; });
    // live photos play when you look at them
    frames.forEach((f) => {
      f.el.addEventListener('pointerenter', () => { if (f.it && f.it.video && f === frames[cur]) playLive(f, true); });
    });
    root.addEventListener('click', (e) => { if (e.target === root || e.target.classList.contains('viewer__amb')) close(); });
    addEventListener('keydown', (e) => {
      if (!V.open) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
      else if (e.key === 'Escape') close();
      else if (e.key === ' ') { e.preventDefault(); toggleShow(); }
      else if (e.key === 'Home') { e.preventDefault(); show(0, 0); }
      else if (e.key === 'End') { e.preventDefault(); show(list.length - 1, 0); }
    });
    addEventListener('resize', () => { if (V.open) fit(frames[cur], list[idx]); });
    U.loop.add(tickShow);
  }

  /* ---------- geometry ---------- */
  function stageBox() {
    const r = stage.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  function fit(f, it) {
    const b = stageBox();
    const ar = it.w / it.h;
    let w = b.w, h = w / ar;
    if (h > b.h) { h = b.h; w = h * ar; }
    f.el.style.width = w + 'px';
    f.el.style.height = h + 'px';
    f.el.style.left = (b.w - w) / 2 + 'px';
    f.el.style.top = (b.h - h) / 2 + 'px';
    return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h };
  }

  /* ---------- open / close ---------- */
  V.show = function ({ list: l, index = 0, from, title }) {
    if (!root) build();
    list = l && l.length ? l : M.items;
    idx = U.clamp(index, 0, list.length - 1);
    ctxEl.innerHTML = title ? `<b>${title}</b><span>· ${list.length} 个瞬间</span>` : `<b>我们的 ${U.fmtNum(list.length)} 个瞬间</b><span>· 按时间</span>`;
    const key = list.length + ':' + list[0].id + ':' + list[list.length - 1].id;
    // the filmstrip is built after the photo has flown in, not during it
    if (key !== stripKey) {
      stripKey = key; stripInner.innerHTML = '';
      clearTimeout(stripT);
      stripT = setTimeout(() => { buildStrip(); markStrip(true); }, 950);
    }
    root.classList.add('is-open');
    U.cover('viewer', true, 800);
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('viewer-open');
    V.open = true;
    window.AudioFX && AudioFX.whoosh(0.5);
    show(idx, 0, from);
  };
  function close() {
    if (!V.open) return;
    clearTimeout(liveTimer); clearTimeout(preT);
    stopShow();
    window.AudioFX && AudioFX.whoosh(0.35, true);
    frames.forEach((f) => { f.vid.pause(); f.el.classList.remove('is-playing'); });
    window.AudioFX && AudioFX.duck(false);
    root.classList.remove('is-open');
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('viewer-open');
    U.cover('viewer', false);
    V.open = false;
    U.emit('viewer-close');
  }
  V.close = close;

  /* ---------- one moment ---------- */
  function go(d) {
    if (!list.length) return;
    const n = idx + d;
    if (n >= 0 && n < list.length) window.AudioFX && AudioFX.page && AudioFX.page(d);
    if (n < 0 || n >= list.length) {
      // a soft bump at the ends
      const f = frames[cur];
      f.el.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-d * 18}px)` }, { transform: 'translateX(0)' }], { duration: 380, easing: 'ease-out' });
      return;
    }
    show(n, d);
  }

  function show(n, dir, from) {
    idx = n;
    const it = list[idx];
    const prev = frames[cur];
    cur = dir === 0 && !prev.it ? cur : 1 - cur;
    const f = frames[cur];
    const old = f === prev ? null : prev;
    f.it = it;
    clearTimeout(liveTimer);
    frames.forEach((fr) => { fr.vid.pause(); fr.el.classList.remove('is-playing'); });
    window.AudioFX && AudioFX.duck(false);

    // image: thumbnail at once, full resolution as soon as it arrives
    f.img.src = it.thumb;
    f.img.style.transform = '';
    const want = it.src;
    U.loadImg(want).then(() => { if (f.it === it) f.img.src = want; }).catch(() => {});
    f.live.style.display = it.video ? '' : 'none';
    f.vid.removeAttribute('src');
    if (it.video) { f.vid.src = it.video; f.vid.preload = 'auto'; }
    const target = fit(f, it);

    f.el.getAnimations().forEach((a) => a.cancel());
    if (from) {
      const sx = from.width / target.w, sy = from.height / target.h;
      const tx = from.left + from.width / 2 - (target.x + target.w / 2);
      const ty = from.top + from.height / 2 - (target.y + target.h / 2);
      f.el.animate([
        { transform: `translate(${tx}px,${ty}px) scale(${sx},${sy})`, opacity: 0.6 },
        { transform: 'none', opacity: 1 },
      ], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' });
    } else {
      f.el.animate([
        { transform: `translateX(${dir * 60}px) scale(.985)`, opacity: 0 },
        { transform: 'none', opacity: 1 },
      ], { duration: 760, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' });
    }
    f.el.classList.add('is-front');
    if (old) {
      old.el.classList.remove('is-front');
      old.el.getAnimations().forEach((a) => a.cancel());
      old.el.animate([
        { transform: 'none', opacity: 1 },
        { transform: `translateX(${-dir * 50}px) scale(.985)`, opacity: 0 },
      ], { duration: 600, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'both' });
    }

    // ambient colour behind everything
    const a = amb[cur], b = amb[1 - cur];
    const c = it.colors || ['#223', '#334'];
    a.style.background = `radial-gradient(60% 70% at 30% 40%, ${it.accent || c[1]}55, transparent 70%),
      radial-gradient(70% 60% at 75% 70%, ${c[1] || c[0]}66, transparent 70%),
      radial-gradient(90% 90% at 50% 50%, ${c[0]}aa, #05070d 85%)`;
    a.style.setProperty('--img', `url("${it.lqip}")`);
    a.classList.add('is-on'); b.classList.remove('is-on');

    countEl.innerHTML = `<b>${U.pad(idx + 1, String(list.length).length)}</b><span>/ ${list.length}</span>`;
    renderMeta(it);
    markStrip();
    // the next and the previous photo, once she stays on this one a moment (flipping fast
    // never starts a pile of full-size downloads and decodes)
    clearTimeout(preT);
    preT = setTimeout(() => { preload(idx + 1); preload(idx - 1); }, 350);

    if (it.video) liveTimer = setTimeout(() => playLive(f, false), from ? 1000 : 650);
    if (slideshow) { slideT = 0; kenBurns(f); }
  }

  function preload(i) { if (i >= 0 && i < list.length) U.loadImg(list[i].src).catch(() => {}); }

  function playLive(f, user) {
    const v = f.vid;
    if (!V.open || f !== frames[cur] || !v.src) return;
    try { v.currentTime = 0; } catch (e) {}
    v.muted = !(window.AudioFX && AudioFX.on && AudioFX.started);
    v.volume = 0.7;
    const it = f.it, still = () => V.open && f === frames[cur] && f.it === it;
    const p = v.play();
    // refused even muted (low power mode): it stays a still photo, and the slideshow moves on.
    // (cut short because she closed it or turned the page: nothing more to do)
    const no = () => { if (still()) { f.el.classList.remove('is-playing'); window.AudioFX && AudioFX.duck(false); } };
    if (p && p.catch) p.catch((e) => {
      if ((e && e.name === 'AbortError') || !still()) return;
      v.muted = true; window.AudioFX && AudioFX.duck(false);
      v.play().catch(no);
    });
    f.el.classList.add('is-playing');
    if (!v.muted) window.AudioFX && AudioFX.duck(true);
    v.onended = () => { f.el.classList.remove('is-playing'); window.AudioFX && AudioFX.duck(false); if (slideshow) slideT = Math.max(slideT, 4.2); };
  }

  /* ---------- the words beside the photo ---------- */
  function renderMeta(it) {
    const t = U.parseT(it.t);
    const p = it.place >= 0 ? M.places[it.place] : null;
    const sameDay = list.filter((x) => U.parseT(x.t).day === t.day);
    const dayIdx = sameDay.indexOf(it);
    const together = U.togetherLabel(t);
    const placeName = p ? (p.name && p.name !== p.city ? p.name : p.city || p.name) : '';
    const sub = p ? [p.name && p.name !== p.city ? p.city : '', p.country && p.country !== '中国' ? p.country : ''].filter(Boolean).join(' · ') : '';
    metaEl.classList.remove('is-in');
    void metaEl.offsetWidth;
    metaEl.innerHTML = `
      <div class="m-date"><span class="m-year">${t.y}</span><span class="m-md">${U.pad(t.mo)}<i>.</i>${U.pad(t.d)}</span></div>
      <div class="m-when">${t.wd}<i>·</i>${U.timeWord(t.h)} ${U.pad(t.h)}:${U.pad(t.mi)}${it.guessed ? '<em title="这张图没有拍摄信息，时间取自文件">≈</em>' : ''}</div>
      ${together ? `<div class="m-together">${together}</div>` : ''}
      ${it.title ? `<div class="m-title">${it.title}</div>` : ''}
      ${it.note ? `<p class="m-note">${it.note}</p>` : ''}
      ${p ? `<div class="m-place"><svg viewBox="0 0 24 24"><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0113 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg><b>${placeName}</b>${sub ? `<span>${sub}</span>` : ''}</div>
      <div class="m-coord">${U.coord(it.lat, it.lon)}${it.alt != null ? ` · 海拔 ${it.alt}m` : ''}</div>
      <canvas class="m-map"></canvas>` : `<div class="m-place m-place--none"><b>这张照片没有记下地点</b></div>`}
      ${sameDay.length > 1 ? `<div class="m-day">这一天的第 ${dayIdx + 1} / ${sameDay.length} 张</div>` : ''}
      ${it.cam || it.exp ? `<div class="m-cam">${[it.cam, it.lens, it.exp].filter(Boolean).join('<i>·</i>')}</div>` : ''}
      ${it.kind === 'live' ? `<div class="m-hint">把鼠标放在照片上，它会动</div>` : ''}`;
    metaEl.classList.add('is-in');
    if (p) drawMap(metaEl.querySelector('.m-map'), it.place);
  }

  function drawMap(cv, placeIdx) {
    const L = Sky.layout(1.75, [0.06, 0.94, 0.1, 0.9]);
    if (!L) return;
    const w = cv.clientWidth || 260, h = cv.clientHeight || 148, d = U.dpr(2, 'small');
    cv.width = w * d; cv.height = h * d;
    const g = cv.getContext('2d');
    g.scale(d, d);
    const s = h;
    const ox = (w - 1.75 * s) / 2;
    const P = (i) => [ox + L.pos[i].x * s, L.pos[i].y * s];
    g.strokeStyle = 'rgba(255,214,160,0.22)';
    g.lineWidth = 0.7;
    g.setLineDash([2, 3]);
    g.beginPath();
    (M.visits || []).forEach((v, k) => { const [x, y] = P(v.place); k ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
    g.setLineDash([]);
    M.places.forEach((p, i) => {
      const [x, y] = P(i);
      g.fillStyle = i === placeIdx ? '#ffe2b8' : 'rgba(210,222,255,0.45)';
      g.beginPath(); g.arc(x, y, i === placeIdx ? 2.6 : 1 + Math.sqrt(p.count) * 0.25, 0, Math.PI * 2); g.fill();
    });
    const [x, y] = P(placeIdx);
    const gr = g.createRadialGradient(x, y, 0, x, y, 16);
    gr.addColorStop(0, 'rgba(255,200,130,0.55)'); gr.addColorStop(1, 'rgba(255,200,130,0)');
    g.fillStyle = gr; g.fillRect(x - 16, y - 16, 32, 32);
    g.strokeStyle = 'rgba(255,226,184,0.7)';
    g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.stroke();
  }

  /* ---------- filmstrip ---------- */
  let stripKey = '', stripT = 0;
  function buildStrip() {
    stripInner.innerHTML = '';
    let lastMonth = '';
    list.forEach((it, i) => {
      const t = U.parseT(it.t);
      const mk = `${t.y}-${t.mo}`;
      if (mk !== lastMonth) {
        lastMonth = mk;
        stripInner.appendChild(U.el('span', 'strip__month', `<b>${t.mo}月</b><i>${t.y}</i>`));
      }
      const b = U.el('button', 'strip__item' + (it.kind === 'live' ? ' is-live' : ''));
      b.style.setProperty('--ar', (it.w / it.h).toFixed(3));
      b.style.backgroundImage = `url("${it.lqip}")`;
      b.setAttribute('aria-label', `${t.y}年${t.mo}月${t.d}日`);
      b.innerHTML = `<img loading="lazy" decoding="async" src="${it.thumb}" alt="">`;
      b.addEventListener('click', (e) => { e.stopPropagation(); if (i !== idx) show(i, i > idx ? 1 : -1); });
      stripInner.appendChild(b);
    });
  }
  function markStrip(instant) {
    const items = U.$$('.strip__item', stripInner);
    items.forEach((b, i) => b.classList.toggle('is-cur', i === idx));
    const b = items[idx];
    if (b) {
      const left = b.offsetLeft - stripEl.clientWidth / 2 + b.clientWidth / 2;
      stripEl.scrollTo({ left, behavior: instant ? 'auto' : 'smooth' });
    }
  }

  /* ---------- slideshow ---------- */
  function toggleShow() { slideshow ? stopShow() : startShow(); }
  function startShow() {
    slideshow = true; slideT = 0;
    root.classList.add('is-show');
    kenBurns(frames[cur]);
  }
  function stopShow() {
    slideshow = false;
    root.classList.remove('is-show');
    progressEl.style.transform = 'scaleX(0)';
    if (kb) kb.cancel();
  }
  function kenBurns(f) {
    if (kb) kb.cancel();
    const o = U.pick(['50% 40%', '40% 50%', '60% 55%', '50% 60%']);
    f.img.style.transformOrigin = o;
    kb = f.img.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }], { duration: 7000, easing: 'linear', fill: 'forwards' });
  }
  function tickShow(dt) {
    if (!V.open || !slideshow) return;
    const f = frames[cur];
    const playingLive = f.el.classList.contains('is-playing');
    if (!playingLive) slideT += dt;
    const D = 5.2;
    progressEl.style.transform = `scaleX(${Math.min(1, slideT / D)})`;
    if (slideT >= D) {
      slideT = 0;
      if (idx >= list.length - 1) { stopShow(); return; }
      show(idx + 1, 1);
    }
  }

  U.on('open-viewer', (o) => V.show(o));
})();
