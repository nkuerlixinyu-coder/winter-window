/* ==========================================================================
   sound — everything is synthesized live with WebAudio, no audio files.
   a music box that never stops, from the first snow to the last star, playing
   old carols (all public domain): Silent Night (Gruber, 1818), Deck the Halls
   (Welsh, trad.), Jingle Bells (Pierpont, 1857), We Wish You a Merry Christmas
   (English, trad.). each chapter has its own song, loudness and air around it
   (A.scene); songs change on a bar line, through a rolled chord, never with a cut.
   plus small sounds for everything she touches.
   If CONTENT.music is set, that file plays instead of the music box.
   ========================================================================== */
(function () {
  const A = (window.AudioFX = { ctx: null, on: true, started: false });
  try { const s = localStorage.getItem('xmas-sound'); if (s === '0') A.on = false; } catch (e) {}

  let ctx, master, musicBus, sfxBus, verb, verbIn, comp, wipeGain, wipeFilter, crackleGain, padGain;
  let seqTimer = null, nextTime = 0, step = 0, musicLevel = 0.7, ducked = false, mediaEl = null;
  let switchAt = 0, xfading = false, harmLog = [], sceneIdx = 0;
  let windGain, fireGain, airGain, sloshGain, sloshFilter, amb = { wind: 0, fire: 0, night: 0 };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  /* Silent Night, in C, 3/4: [midi, beats] per measure */
  const MEL = [
    [[67, 1.5], [69, .5], [67, 1]], [[64, 3]], [[67, 1.5], [69, .5], [67, 1]], [[64, 3]],
    [[74, 2], [74, 1]], [[71, 3]], [[72, 2], [72, 1]], [[67, 3]],
    [[69, 2], [69, 1]], [[72, 1.5], [71, .5], [69, 1]], [[67, 1.5], [69, .5], [67, 1]], [[64, 3]],
    [[69, 2], [69, 1]], [[72, 1.5], [71, .5], [69, 1]], [[67, 1.5], [69, .5], [67, 1]], [[64, 3]],
    [[74, 2], [74, 1]], [[77, 1.5], [74, .5], [71, 1]], [[72, 3]], [[76, 3]],
    [[72, 1.5], [67, .5], [64, 1]], [[67, 1.5], [65, .5], [62, 1]], [[60, 3]], [],
  ];
  const CH = { C: [48, 55, 64], G: [43, 50, 59], G7: [43, 50, 53], F: [41, 48, 57], D7: [50, 54, 60], Am: [45, 52, 60], E7: [40, 50, 56] };
  const HARM = ['C', 'C', 'C', 'C', 'G', 'G', 'C', 'C', 'F', 'F', 'C', 'C', 'F', 'F', 'C', 'C', 'G7', 'G7', 'C', 'C', 'C', 'G7', 'C', 'C'];

  /* Jingle Bells, chorus (Pierpont, 1857 — public domain), in C, 4/4.
     it only plays once the star on the tree is lit. */
  const J1 = [[76, 1], [76, 1], [76, 2]], J3 = [[76, 1], [79, 1], [72, 1.5], [74, 0.5]];
  const J5 = [[77, 1], [77, 1], [77, 1.5], [77, 0.5]], J6 = [[77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5]];
  const JMEL = [
    J1, J1, J3, [[76, 4]], J5, J6, [[76, 1], [74, 1], [74, 1], [76, 1]], [[74, 2], [79, 2]],
    J1, J1, J3, [[76, 4]], J5, J6, [[79, 1], [79, 1], [77, 1], [74, 1]], [[72, 4]], [],
  ];
  const JHARM = ['C', 'C', 'C', 'C', 'F', 'C', 'D7', 'G7', 'C', 'C', 'C', 'C', 'F', 'C', 'G7', 'C', 'C'];
  /* Deck the Halls (Welsh, trad.), in C, 4/4 */
  const D1 = [[67, 1.5], [65, .5], [64, 1], [62, 1]], D2 = [[60, 1], [62, 1], [64, 1], [60, 1]];
  const D3 = [[62, .5], [64, .5], [65, .5], [62, .5], [64, 1.5], [62, .5]], D4 = [[60, 1], [59, 1], [60, 2]];
  const DMEL = [
    D1, D2, D3, D4, D1, D2, D3, D4,
    [[62, 1.5], [64, .5], [65, 1], [62, 1]], [[64, 1.5], [65, .5], [67, 1], [62, 1]],
    [[64, .5], [66, .5], [67, 1], [69, .5], [71, .5], [72, 1]], [[71, 1], [69, 1], [67, 2]],
    D1, D2, [[69, .5], [69, .5], [69, .5], [69, .5], [67, 1.5], [65, .5]], [[64, 1], [62, 1], [60, 2]], [],
  ];
  const DHARM = ['C', 'C', 'G7', 'C', 'C', 'C', 'G7', 'C', 'G7', 'C', 'D7', 'G', 'C', 'C', 'F', 'C', 'C'];
  /* We Wish You a Merry Christmas (English, trad.), in C, 3/4, with its pickup (0 = rest) */
  const W1 = [[72, 1], [72, .5], [74, .5], [72, .5], [71, .5]], W2 = [[69, 1], [69, 1], [69, 1]];
  const W3 = [[74, 1], [74, .5], [76, .5], [74, .5], [72, .5]], W4 = [[71, 1], [67, 1], [67, 1]];
  const W5 = [[76, 1], [76, .5], [77, .5], [76, .5], [74, .5]], W6 = [[72, 1], [69, 1], [67, .5], [67, .5]], W7 = [[69, 1], [74, 1], [71, 1]];
  const WMEL = [[[0, 2], [67, 1]], W1, W2, W3, W4, W5, W6, W7, [[72, 2], [67, 1]], W1, W2, W3, W4, W5, W6, W7, [[72, 3]], []];
  const WHARM = ['-', 'C', 'F', 'D7', 'G', 'E7', 'F', 'G7', 'C', 'C', 'F', 'D7', 'G', 'E7', 'F', 'G7', 'C', 'C'];
  const SONGS = {
    silent: { mel: MEL, harm: HARM, beats: 3, beat: 0.64, shift: 12 },
    deck: { mel: DMEL, harm: DHARM, beats: 4, beat: 0.43, shift: 12 },
    jingle: { mel: JMEL, harm: JHARM, beats: 4, beat: 0.37, shift: 0, bells: true },
    wish: { mel: WMEL, harm: WHARM, beats: 3, beat: 0.5, shift: 12 },
  };
  /* what each chapter sounds like: its song, how loud, a pad under it, the air around it */
  const PLAN = [
    { song: 'silent', level: 0.7, pad: false, amb: { wind: 1 } },               // 壹 窗 — the first snow outside
    { song: 'silent', level: 0.72, pad: true, amb: { night: 1, wind: 0.25 } },  // 贰 星
    { song: 'deck', level: 0.6, pad: false, amb: { wind: 0.7 } },               // 叁 雪
    { song: 'deck', lit: 'jingle', level: 0.6, pad: false, amb: { fire: 1 } },  // 肆 树 (jingle once the star is lit)
    { song: 'wish', level: 0.55, pad: false, amb: { fire: 0.6 } },              // 伍 球
    { song: 'jingle', level: 0.42, pad: false, amb: { night: 0.6 } },           // 陆 光
    { song: 'silent', level: 0.42, pad: true, amb: { fire: 0.45 } },            // 柒 信
    { song: 'wish', level: 0.85, pad: true, amb: { night: 1 } },                // 捌 约
  ];
  let song = 'silent', pendingSong = null;

  function makeImpulse(sec, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * sec);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
      }
    }
    return buf;
  }
  let noiseBuf;
  function noise() {
    if (noiseBuf) return noiseBuf;
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }

  function start() {
    if (A.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iPhone: play even when the ring/silent switch is on silent (Safari 16.4+)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    ctx = A.ctx = new AC();
    A.started = true;
    // when she switches away, the music fades out and waits; when she comes back, it carries on
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) { fadeMaster(0, 0.25); setTimeout(() => { if (document.hidden && ctx.state === 'running') ctx.suspend(); }, 300); }
      else { ctx.resume().then(() => { if (A.on) fadeMaster(1, 1.2); }).catch(() => {}); }
    });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(comp); comp.connect(ctx.destination);
    verb = ctx.createConvolver();
    verb.buffer = makeImpulse(3.6, 2.6);
    verbIn = ctx.createGain(); verbIn.gain.value = 0.5;
    verbIn.connect(verb); verb.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicLevel;
    musicBus.connect(master); musicBus.connect(verbIn);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9;
    sfxBus.connect(master); sfxBus.connect(verbIn);

    // continuous sources we modulate: glass wiping hush, sparkler crackle
    const ws = ctx.createBufferSource(); ws.buffer = noise(); ws.loop = true;
    wipeFilter = ctx.createBiquadFilter(); wipeFilter.type = 'bandpass'; wipeFilter.frequency.value = 2400; wipeFilter.Q.value = 0.8;
    wipeGain = ctx.createGain(); wipeGain.gain.value = 0;
    ws.connect(wipeFilter); wipeFilter.connect(wipeGain); wipeGain.connect(sfxBus); ws.start();

    const cs = ctx.createBufferSource(); cs.buffer = noise(); cs.loop = true;
    const ch = ctx.createBiquadFilter(); ch.type = 'highpass'; ch.frequency.value = 3200;
    crackleGain = ctx.createGain(); crackleGain.gain.value = 0;
    cs.connect(ch); ch.connect(crackleGain); crackleGain.connect(sfxBus); cs.start();

    padGain = ctx.createGain(); padGain.gain.value = 0; padGain.connect(musicBus);

    // the air around each chapter: winter wind, a fire in the room, the hush of a clear night
    const bed = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = noise(); src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(master); src.start(0, Math.random() * 1.5);
      return [g, f];
    };
    [windGain] = bed('lowpass', 420, 0.6);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lg = ctx.createGain(); lg.gain.value = 0.012; lfo.connect(lg); lg.connect(windGain.gain); lfo.start();
    [fireGain] = bed('lowpass', 190, 0.5);
    [airGain] = bed('highpass', 5200, 0.4);
    [sloshGain, sloshFilter] = bed('lowpass', 520, 2.2);

    if (A.on) fadeMaster(1, 2.5);
    A.padOn(padWanted);
    A.ambience(amb, 4);
    startMusic();
    document.body.classList.add('sound-ready');
    updateButton();
  }

  function fadeMaster(v, sec) {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(v, t + sec);
  }

  /* ---------- music box voice ---------- */
  function tine(m, t, vel, bus) {
    const f = mtof(m);
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(bus || musicBus);
    const dec = 3.4 * Math.pow(440 / f, 0.35);
    const partials = [[1, 1, dec], [2, 0.16, dec * 0.35], [4.2, 0.06, 0.25], [6.27, 0.045, 0.11]];
    partials.forEach(([r, g, d], i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * r * (i === 0 ? 1 : 1.0 + (Math.random() - 0.5) * 0.002);
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0, t);
      gg.gain.linearRampToValueAtTime(g * vel, t + 0.004);
      gg.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(gg); gg.connect(out);
      o.start(t); o.stop(t + d + 0.05);
    });
    out.gain.setValueAtTime(0.22, t);
  }

  function schedule() {
    while (nextTime < ctx.currentTime + 0.25) {
      // songs only change on a bar line, once the old one has faded, through a rolled chord
      if (pendingSong && nextTime >= switchAt) {
        song = pendingSong; pendingSong = null; step = 0;
        nextTime += 0.3;
        roll(CH[SONGS[song].harm.find((h) => CH[h]) || 'C'], nextTime - 0.3);
        const t = nextTime, lv = effLevel();
        musicBus.gain.cancelScheduledValues(ctx.currentTime);
        musicBus.gain.setValueAtTime(Math.max(0.02, musicBus.gain.value), ctx.currentTime);
        musicBus.gain.linearRampToValueAtTime(lv * 0.55, t);
        musicBus.gain.linearRampToValueAtTime(lv, t + 2.6);
        xfading = false;
      }
      const S = SONGS[song], B = S.beat;
      const mi = step;
      const meas = S.mel[mi % S.mel.length];
      const hn = S.harm[mi % S.harm.length], ch = CH[hn];
      if (ch) { harmLog.push([nextTime, hn]); if (harmLog.length > 12) harmLog.shift(); }
      if (!ch) { /* a pickup bar: just the tune */ }
      else if (S.beats === 3) {
        tine(ch[0], nextTime, 0.55);
        tine(ch[1], nextTime + B, 0.28);
        tine(ch[2], nextTime + B * 2, 0.26);
      } else {
        tine(ch[0], nextTime, 0.5);
        tine(ch[2], nextTime + B, 0.2);
        tine(ch[1], nextTime + B * 2, 0.26);
        tine(ch[2], nextTime + B * 3, 0.2);
      }
      if (S.bells && meas.length) { bells(nextTime + B, 0.8); bells(nextTime + B * 3, 1); }
      if (ch && padGain && padGain.gain.value > 0.001) pad(ch, nextTime, B * S.beats);
      let tt = nextTime;
      meas.forEach(([m, b]) => { if (m) tine(m + S.shift, tt, 0.85); tt += b * B; });
      nextTime += S.beats * B;
      if (meas.length === 0) nextTime += S.beats * B; // breath before the loop
      step = mi + 1 >= S.mel.length ? 0 : mi + 1;
    }
  }
  // sleigh bells: a quick shake of small inharmonic bells
  function bells(t, v) {
    if (!A.on) return;
    for (let k = 0; k < 3; k++) {
      const tt = t + k * 0.028 + Math.random() * 0.01;
      const s = ctx.createBufferSource(); s.buffer = noise();
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 7200; hp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.05 * v * (k === 1 ? 1 : 0.6), tt); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12);
      s.connect(hp); hp.connect(g); g.connect(musicBus); s.start(tt, Math.random() * 1.5, 0.14);
      [3170, 4410, 5630].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.02);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0.012 * v / (i + 1), tt); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.22);
        o.connect(og); og.connect(musicBus); o.start(tt); o.stop(tt + 0.25);
      });
    }
  }
  // a harp-like roll up through a chord: how one song hands over to the next
  function roll(ch, t) {
    const notes = [ch[0] + 24, ch[1] + 24, ch[2] + 24, ch[0] + 36, ch[1] + 36, ch[2] + 36];
    notes.forEach((m, i) => tine(m, t + i * 0.075, 0.32 - i * 0.025));
  }
  function effLevel() { return ducked ? musicLevel * 0.25 : musicLevel; }
  function chordNow() {
    const now = ctx ? ctx.currentTime + 0.03 : 0;
    let h = 'C';
    for (const [t, n] of harmLog) if (t <= now) h = n;
    return CH[h] || CH.C;
  }
  // the ambience: little things that happen in the air, once in a while
  let ambT = 0;
  function ambienceTick() {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    if (t < ambT) return;
    ambT = t + 0.09;
    // a log settling in the fire
    if (amb.fire > 0.05 && Math.random() < 0.22 * amb.fire) {
      const tt = t + Math.random() * 0.08;
      const s = ctx.createBufferSource(); s.buffer = noise();
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 2600; f.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(0.06 * amb.fire * Math.random(), tt + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.02 + Math.random() * 0.05);
      s.connect(f); f.connect(g); g.connect(master); s.start(tt, Math.random() * 1.8, 0.1);
    }
    // a star, somewhere, a note from the chord the music box is on
    if (amb.night > 0.05 && Math.random() < 0.012 * amb.night) {
      const ch = chordNow();
      const m = ch[Math.floor(Math.random() * 3)] + 36 + (Math.random() < 0.4 ? 12 : 0);
      tine(Math.min(100, m), t + 0.02, 0.09 + Math.random() * 0.08, sfxBus);
    }
  }
  function pad(ch, t, dur) {
    ch.forEach((m, i) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m + 12) * (1 + (i - 1) * 0.0015);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + dur * 0.4); g.gain.linearRampToValueAtTime(0, t + dur * 1.1);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      o.connect(lp); lp.connect(g); g.connect(padGain);
      o.start(t); o.stop(t + dur * 1.2);
    });
  }

  function startMusic() {
    const C = window.CONTENT || {};
    if (C.music) {
      seqTimer = setInterval(ambienceTick, 60);
      mediaEl = new Audio(C.music);
      mediaEl.loop = true; mediaEl.crossOrigin = 'anonymous';
      try {
        const src = ctx.createMediaElementSource(mediaEl);
        src.connect(musicBus);
      } catch (e) { /* file:// — play directly */ }
      mediaEl.play().catch(() => {});
      return;
    }
    nextTime = ctx.currentTime + 0.9;
    step = 0;
    const p = PLAN[sceneIdx] || PLAN[0];
    song = songFor(p); pendingSong = null;
    seqTimer = setInterval(() => { schedule(); ambienceTick(); }, 60);
  }

  /* ---------- public ---------- */
  A.start = start;
  A.toggle = function () {
    A.on = !A.on;
    try { localStorage.setItem('xmas-sound', A.on ? '1' : '0'); } catch (e) {}
    if (!A.started) start();
    else fadeMaster(A.on ? 1 : 0, 0.6);
    if (!A.on) A.slosh(0);
    if (mediaEl) A.on ? mediaEl.play().catch(() => {}) : mediaEl.pause();
    updateButton();
  };
  A.music = function (level, sec = 1.2) {
    musicLevel = level;
    if (!ctx || xfading) return;
    const t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(effLevel(), t + sec);
  };
  A.duck = function (on) { ducked = on; xfading = false; A.music(musicLevel, 0.4); };
  A.ambience = function (o = {}, sec = 2.5) {
    amb = { wind: o.wind || 0, fire: o.fire || 0, night: o.night || 0 };
    if (!ctx) return;
    const t = ctx.currentTime;
    windGain.gain.setTargetAtTime(0.03 * amb.wind, t, sec / 3);
    fireGain.gain.setTargetAtTime(0.05 * amb.fire, t, sec / 3);
    airGain.gain.setTargetAtTime(0.004 * amb.night, t, sec / 3);
  };
  const songFor = (p) => (p.lit && window.Tree && Tree.isLit && Tree.isLit() ? p.lit : p.song);
  // the conductor: main.js tells it which chapter she is in
  A.scene = function (i) {
    sceneIdx = i;
    const p = PLAN[i] || PLAN[0];
    A.song(songFor(p));
    A.music(p.level, 1.8);
    A.padOn(p.pad);
    A.ambience(p.amb);
  };
  let padWanted = false;
  A.padOn = function (on) {
    padWanted = on;
    if (!ctx) return;
    const t = ctx.currentTime;
    padGain.gain.cancelScheduledValues(t);
    padGain.gain.setValueAtTime(padGain.gain.value, t);
    padGain.gain.linearRampToValueAtTime(on ? 1 : 0, t + 3);
  };
  const PENTA = [0, 2, 4, 7, 9];
  A.chime = function (i, vel = 0.7) {
    if (!ctx || !A.on) return;
    const n = 72 + PENTA[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
    tine(U.clamp(n, 60, 100), ctx.currentTime + 0.01, vel, sfxBus);
  };
  A.note = function (midi, vel = 0.6) { if (ctx && A.on) tine(midi, ctx.currentTime + 0.01, vel, sfxBus); };
  A.song = function (name) {
    if (!SONGS[name] || mediaEl) return;
    if (pendingSong ? pendingSong === name : song === name) return;
    if (!ctx || !seqTimer) { song = name; pendingSong = null; return; }
    if (song === name) { pendingSong = null; xfading = false; A.music(musicLevel, 1.2); return; }
    // let the song that is playing fade out first, then change on the next bar line
    pendingSong = name;
    switchAt = ctx.currentTime + 1.2;
    xfading = true;
    const t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(0.03, t + 1.25);
  };
  // the stars light up in tune: each one a note of the chord the music box is on right now,
  // walking up and down through it
  A.starNote = function (k, vel = 0.4) {
    if (!ctx || !A.on) return;
    const ch = chordNow();
    const pcs = [...new Set(ch.map((m) => m % 12))];
    const notes = [];
    for (let o = 6; o <= 8; o++) pcs.forEach((pc) => { const m = o * 12 + pc; if (m >= 74 && m <= 98) notes.push(m); });
    notes.sort((a, b) => a - b);
    const n = notes.length, per = 2 * n - 2, j = k % per, idx = j < n ? j : per - j;
    tine(notes[idx], ctx.currentTime + 0.01, vel, sfxBus);
  };
  // a glass ornament touching a branch: a high tine and its glassy fifth
  A.ting = function (i, vel = 0.6) {
    if (!ctx || !A.on) return;
    const n = 84 + PENTA[((i % 5) + 5) % 5];
    const t = ctx.currentTime + 0.01;
    tine(n, t, vel, sfxBus);
    tine(n + 19, t + 0.012, vel * 0.25, sfxBus);
  };
  // needles brushing past
  // wax breaking: two dry snaps and a soft knock
  A.snap = function () {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    [[0, 0.32], [0.045, 0.18], [0.11, 0.08]].forEach(([dt, v]) => {
      const s = ctx.createBufferSource(); s.buffer = noise();
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2200 + Math.random() * 1400; hp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(v, t + dt); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.05);
      s.connect(hp); hp.connect(g); g.connect(sfxBus); s.start(t + dt, Math.random() * 1.5, 0.08);
    });
    A.thump(0.3);
  };
  function burst(t, dur, type, freq, q, v, to) {
    const s = ctx.createBufferSource(); s.buffer = noise();
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t, Math.random() * 1.5, dur + 0.05);
  }
  // a thumb pressing into wax
  A.press = function () {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    burst(t, 0.06, 'lowpass', 700, 0.7, 0.18);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.06);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.1);
  };
  // stiff paper: the flap of an envelope lifting — a few crinkles and a soft sweep
  A.paper = function (v = 0.6) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    burst(t, 0.9, 'bandpass', 1200, 0.5, 0.045 * v, 2600);
    for (let i = 0; i < 5; i++) burst(t + 0.05 + Math.random() * 0.6, 0.03 + Math.random() * 0.05, 'bandpass', 2500 + Math.random() * 3000, 1.2, 0.08 * v);
  };
  // a letter sliding out of its envelope
  A.slide = function (v = 0.7) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    burst(t, 1.1, 'bandpass', 700, 0.8, 0.06 * v, 1900);
    burst(t + 0.05, 1.0, 'highpass', 4200, 0.5, 0.018 * v);
  };
  // turning to the next photo
  A.page = function (dir = 1) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    burst(t, 0.16, 'bandpass', dir > 0 ? 2400 : 1900, 0.9, 0.05, dir > 0 ? 4200 : 1200);
    burst(t + 0.02, 0.05, 'highpass', 5200, 0.6, 0.025);
  };
  // a sparkler catching
  A.hiss = function (v = 0.6) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    burst(t, 0.55, 'highpass', 3800, 0.5, 0.05 * v, 6800);
  };
  // a ribbon pulled, a lid lifted, and a little sparkle
  A.gift = function () {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    burst(t, 0.35, 'bandpass', 1600, 0.6, 0.05, 3400);
    const ch = chordNow();
    [ch[0] + 36, ch[1] + 36, ch[2] + 36, ch[0] + 48].forEach((m, i) => tine(Math.min(100, m), t + 0.22 + i * 0.07, 0.3, sfxBus));
  };
  // the opening: one low, soft bell
  A.bell = function () {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime + 0.02;
    tine(48, t, 0.5, sfxBus); tine(60, t + 0.004, 0.32, sfxBus); tine(67, t + 0.008, 0.2, sfxBus); tine(76, t + 0.012, 0.12, sfxBus);
  };
  // water moving in the snow globe (0 = still)
  A.slosh = function (amt) {
    if (!ctx) return;
    const t = ctx.currentTime;
    sloshGain.gain.setTargetAtTime(A.on ? Math.min(1, amt) * 0.09 : 0, t, 0.08);
    sloshFilter.frequency.setTargetAtTime(380 + Math.min(1, amt) * 700, t, 0.1);
  };
  A.rustle = function (v = 0.5) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noise();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 1600; bp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * v, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t, Math.random() * 1.5, 0.35);
  };
  A.bells = function (v = 1) { if (ctx && A.on) bells(ctx.currentTime + 0.01, v); };
  // scissors: two quick bright clicks
  A.snip = function (v = 0.6) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    [0, 0.06].forEach((d, i) => {
      const s = ctx.createBufferSource(); s.buffer = noise();
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = i ? 5200 : 3800; bp.Q.value = 2.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.16 * v, t + d); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.04);
      s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t + d, Math.random(), 0.05);
    });
  };
  // a cracker going off: a sharp crack, a low thud, and paper scattering
  A.pop = function (v = 1) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noise();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    s.connect(hp); hp.connect(g); g.connect(master); s.start(t, 0, 0.25);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.6 * v, t + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.32);
    for (let i = 0; i < 6; i++) setTimeout(() => A.rustle && A.rustle(0.4), 80 + i * 70);
  };
  A.wipe = function (amt) {
    if (!ctx) return;
    wipeGain.gain.setTargetAtTime(amt * 0.05, ctx.currentTime, 0.06);
    wipeFilter.frequency.setTargetAtTime(1800 + amt * 1800, ctx.currentTime, 0.1);
  };
  A.crackle = function (amt) {
    if (!ctx) return;
    crackleGain.gain.setTargetAtTime(amt * 0.03, ctx.currentTime, 0.05);
    if (A.on && Math.random() < amt * 0.5) {
      // individual pops
      const t = ctx.currentTime + Math.random() * 0.03;
      const s = ctx.createBufferSource(); s.buffer = noise();
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12 * amt * Math.random(), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2000 + Math.random() * 4000;
      s.connect(hp); hp.connect(g); g.connect(sfxBus);
      s.start(t, Math.random() * 1.5, 0.05);
    }
  };
  A.thump = function (v = 1) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    [0, 0.2].forEach((d, i) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(70, t + d); o.frequency.exponentialRampToValueAtTime(38, t + d + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime((i ? 0.5 : 0.8) * v, t + d + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.3);
      o.connect(g); g.connect(master);
      o.start(t + d); o.stop(t + d + 0.35);
    });
  };
  A.shutter = function () {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    [0, 0.07].forEach((d) => {
      const s = ctx.createBufferSource(); s.buffer = noise();
      const g = ctx.createGain(); g.gain.setValueAtTime(0.25, t + d); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3500;
      s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t + d, 0, 0.08);
    });
  };
  A.whoosh = function (v = 0.5, down) {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noise();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(down ? 2000 : 300, t); bp.frequency.exponentialRampToValueAtTime(down ? 260 : 2200, t + 0.9);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07 * v, t + 0.35); g.gain.linearRampToValueAtTime(0, t + 1.2);
    s.connect(bp); bp.connect(g); g.connect(sfxBus); s.start(t, 0, 1.3);
  };
  A.breath = function () {
    if (!ctx || !A.on) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noise();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.25); g.gain.linearRampToValueAtTime(0, t + 0.9);
    s.connect(lp); lp.connect(g); g.connect(sfxBus); s.start(t, 0, 1);
  };
  A.swell = function () {
    if (!ctx || !A.on) return;
    [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => tine(m, ctx.currentTime + 0.02 + i * 0.11, 0.5, sfxBus));
  };

  /* ---------- the little sound button ---------- */
  function updateButton() {
    const b = document.querySelector('.sound');
    if (!b) return;
    b.classList.toggle('is-on', A.on && A.started);
    b.setAttribute('aria-pressed', A.on && A.started ? 'true' : 'false');
    b.setAttribute('data-cursor-label', A.on && A.started ? '安静一点' : '听听声音');
  }
  A.bindButton = function (b) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!A.started) { A.on = true; start(); updateButton(); return; }
      A.toggle();
    });
    updateButton();
  };
  // iPhone Safari only lets sound start inside a tap (touchend / click), and may leave it suspended:
  // every tap tries again until it is really playing
  const resume = () => { if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); };
  ['click', 'touchend', 'keydown'].forEach((n) => addEventListener(n, resume, true));
  // any first gesture wakes the sound up (browsers require one)
  const wake = (e) => {
    if (e && e.target && e.target.closest && e.target.closest('.sound')) return;
    if (!A.started && A.on) start();
    if (A.started) { removeEventListener('pointerdown', wake, true); removeEventListener('keydown', wake, true); }
  };
  addEventListener('pointerdown', wake, true);
  addEventListener('keydown', wake, true);
})();
