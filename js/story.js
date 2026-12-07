/* ==========================================================================
   story — 从初雪到圣诞. In the first winter the chapters open one by one, on the
   days written in content.js (chapters[i].opens). Before the day she gets it
   everything is open (so you can look at all of it), and once a chapter's day
   has come it stays open for good — after Christmas, the whole thing is hers.
   Dates are read live (not once at load), so a page left open past midnight
   moves on by itself.
   ========================================================================== */
(function () {
  const C = window.CONTENT || {}, ST = C.story || {};
  const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})/;
  const dayIdx = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const parse = (s) => { const m = ISO.exec(s || ''); return m ? { y: +m[1], m: +m[2], d: +m[3], day: dayIdx(+m[1], +m[2], +m[3]) } : null; };
  const gift = parse(C.gift);
  const chs = C.chapters || [];
  const opens = chs.map((c) => (ST.on === false ? null : parse(c.opens)));
  const S = (window.Story = { gift });

  S.today = () => { const n = new Date(); return dayIdx(n.getFullYear(), n.getMonth() + 1, n.getDate()); };
  // before she gets it: everything open, for you to look at (a small flag says so).
  // not in the packaged apps: those are hers, and opened a day early they show what the gift day shows
  S.preview = () => !U.app && !!gift && S.today() < gift.day && opens.some(Boolean);
  S.scheduled = (i) => !!opens[i];
  // a chapter that has opened stays open, even if the clock later says an earlier day
  // (a phone set back, a flight across time zones): remembered per chapter and date
  // each chapter its own mark (two tabs open at once cannot write over each other's);
  // a ?date= preview goes by the pretend date alone and neither reads nor leaves marks
  const keep = !U.preview;
  const seenKey = (i) => 'opened:' + i + '@' + (chs[i] || {}).opens;
  const known = {};
  const seen = (i) => {
    if (!keep) return false;
    if (!known[i] && U.store.get(seenKey(i), 0)) known[i] = true;
    return !!known[i];
  };
  S.isOpen = (i) => {
    const o = opens[i];
    if (!o || S.preview()) return true;
    if (S.today() >= o.day) {
      if (keep && !seen(i)) { known[i] = true; U.store.set(seenKey(i), 1); }
      return true;
    }
    return seen(i);
  };
  S.daysUntil = (i) => { const o = opens[i]; return o && !seen(i) ? Math.max(0, o.day - S.today()) : 0; };
  S.label = (i) => { const o = opens[i]; return o ? `${o.m}.${o.d}` : ''; };
  S.dateWord = (i) => { const o = opens[i]; return o ? `${o.m} 月 ${o.d} 日` : ''; };
  // which chapters open on a given date (this year's calendar, any year): for the advent doors
  S.opensOnDay = (y, m, d) => opens.map((o, i) => (o && o.y === y && o.m === m && o.d === d ? i : -1)).filter((i) => i >= 0);
  S.openedToday = () => (S.preview() ? [] : opens.map((o, i) => (o && o.day === S.today() ? i : -1)).filter((i) => i >= 0));
  // the nearest chapter still to come
  S.next = () => {
    if (S.preview()) return null;
    let best = null;
    opens.forEach((o, i) => { if (o && o.day > S.today() && !seen(i) && (!best || o.day < best.o.day)) best = { i, o }; });
    return best ? { i: best.i, n: best.o.day - S.today(), date: `${best.o.m} 月 ${best.o.d} 日` } : null;
  };
  S.name = (i) => (chs[i] || {}).name || (chs[i] || {}).cn || '';
  // a line from content.js story with {cn} {date} {n} filled in
  S.say = (key, i, extra) => {
    const n = S.daysUntil(i);
    return U.fill(ST[key] || '')
      .replace(/\{cn\}/g, S.name(i))
      .replace(/\{date\}/g, S.dateWord(i))
      .replace(/\{n\}/g, extra != null ? extra : n);
  };

  // 冬至: the longest night (the usual formula for the 21st century; 12-21 or 12-22)
  S.dongzhi = (y) => { const Y = y % 100; return Math.floor(Y * 0.2422 + 21.94) - Math.floor(Y / 4); };
})();
