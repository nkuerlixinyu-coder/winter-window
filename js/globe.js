/* ==========================================================================
   伍 · 球 — a snow globe on the table.
   hold it and shake it (or just tap it): the snow goes up in a storm.
   when it settles, there is a different day standing inside,
   and the brass plate on the base says when and where.
   now and then it is not a photo but a little note.
   ========================================================================== */
(function () {
  const Gb = (window.Globe = { running: false });
  const M = U.M, C = U.C;
  const IS = 720;                       // the world inside the glass, drawn at this size
  let root, bgc, bg, glc, gl, prog, tex, fxc, fx, hit, plateBtn, hintEl;
  let W = 0, H = 0, dpr = 1, R = 200, cx = 0, cy = 0;
  let inner, ic, sky = null, ground = null;
  let off = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, acc = { x: 0, y: 0 }, grab = null, lastTing = 0;
  let flakes = [], storm = 0, calm = true, shown = null, pending = null, alpha = 1, shakes = 0, revealT = 0;
  let queue = [], qi = 0;

  /* ---------- what is inside: photos, now and then a note ---------- */
  function nextMemory() {
    const notes = ((C.globe || {}).notes || []).filter(Boolean);
    shakes++;
    if (notes.length && shakes > 1 && shakes % 5 === 0) {
      return Promise.resolve({ note: U.fill(notes[(shakes / 5 - 1) % notes.length]) });
    }
    if (!queue.length || qi >= queue.length) {
      const w = [];
      M.items.forEach((it) => { if (it.kind !== 'video') { w.push(it); if (it.star) w.push(it); } });
      for (let i = w.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; }
      queue = w; qi = 0;
    }
    const it = queue[qi++];
    if (!it) return Promise.resolve(null);
    return U.loadImg(it.thumb).then((img) => ({ it, img })).catch(() => ({ it, img: null }));
  }
  function prepareNext() { pending = null; nextMemory().then((m) => { pending = m; }); }

  /* ---------- the inside, painted once: night sky, snowy hill, small trees ---------- */
  const X = (u) => IS / 2 + u * IS / 2, Y = (v) => IS / 2 + v * IS / 2;
  const groundY = (u) => 0.5 + 0.17 * u * u;
  function paintInside() {
    sky = document.createElement('canvas'); sky.width = sky.height = IS;
    let g = sky.getContext('2d');
    let gr = g.createLinearGradient(0, 0, 0, IS);
    gr.addColorStop(0, '#081329'); gr.addColorStop(0.55, '#14213f'); gr.addColorStop(1, '#253255');
    g.fillStyle = gr; g.fillRect(0, 0, IS, IS);
    gr = g.createRadialGradient(X(0), Y(0.1), 0, X(0), Y(0.1), IS * 0.42);
    gr.addColorStop(0, 'rgba(255,190,120,0.22)'); gr.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, IS, IS);
    // far hills
    g.fillStyle = 'rgba(120,140,180,0.16)';
    g.beginPath(); g.moveTo(0, Y(0.36));
    for (let i = 0; i <= 40; i++) { const u = -1 + i / 20; g.lineTo(X(u), Y(0.34 - 0.06 * Math.sin(u * 3.1 + 0.7) - 0.03 * Math.sin(u * 7.3))); }
    g.lineTo(IS, IS); g.lineTo(0, IS); g.fill();

    ground = document.createElement('canvas'); ground.width = ground.height = IS;
    g = ground.getContext('2d');
    // little pines with lights, behind and beside where the picture stands
    const pine = (u, hgt, lights) => {
      const bx = X(u), by = Y(groundY(u)) + 6, h = hgt * IS / 2, w = h * 0.52;
      for (let k = 0; k < 4; k++) {
        const t = k / 4, y0 = by - h * (0.22 + t * 0.78), y1 = by - h * (0.02 + t * 0.62), ww = w * (1 - t * 0.68);
        g.fillStyle = k % 2 ? '#123124' : '#173a2b';
        g.beginPath(); g.moveTo(bx, y0); g.lineTo(bx + ww / 2, y1); g.lineTo(bx - ww / 2, y1); g.fill();
        g.fillStyle = 'rgba(235,242,255,0.75)';
        g.beginPath(); g.moveTo(bx, y0); g.lineTo(bx + ww * 0.16, y0 + (y1 - y0) * 0.3); g.lineTo(bx - ww * 0.16, y0 + (y1 - y0) * 0.3); g.fill();
      }
      const r = U.rand;
      for (let i = 0; i < lights; i++) {
        const t = 0.15 + Math.random() * 0.8, y = by - h * (1 - t) * 0.95, x = bx + (Math.random() - 0.5) * w * t * 0.8;
        const gl2 = g.createRadialGradient(x, y, 0, x, y, 7);
        gl2.addColorStop(0, 'rgba(255,214,150,0.95)'); gl2.addColorStop(1, 'rgba(255,170,90,0)');
        g.fillStyle = gl2; g.fillRect(x - 7, y - 7, 14, 14);
        r(0, 1);
      }
    };
    pine(-0.62, 0.42, 9); pine(-0.84, 0.26, 4); pine(0.66, 0.34, 7); pine(0.86, 0.2, 3);
    // the snowy hill
    gr = g.createLinearGradient(0, Y(0.45), 0, IS);
    gr.addColorStop(0, '#c9d2e4'); gr.addColorStop(0.3, '#a7b3cc'); gr.addColorStop(1, '#6d7a98');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, IS);
    for (let i = 0; i <= 60; i++) { const u = -1 + i / 30; g.lineTo(X(u), Y(groundY(u))); }
    g.lineTo(IS, IS); g.fill();
    gr = g.createRadialGradient(X(-0.2), Y(0.48), 0, X(-0.2), Y(0.48), IS * 0.35);
    gr.addColorStop(0, 'rgba(255,230,200,0.35)'); gr.addColorStop(1, 'rgba(255,230,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, IS, IS);
  }

  // a little snow lying along the top edge of whatever stands in the globe
  function snowCap(g, x0, x1, y, seed) {
    let k = seed * 9301 + 49297;
    const rnd = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
    g.fillStyle = 'rgba(236,241,252,0.96)';
    g.beginPath();
    for (let x = x0 - 2; x < x1 + 2; x += 4 + rnd() * 5) {
      const r = 2.2 + rnd() * 3.4;
      g.moveTo(x + r, y); g.arc(x, y - r * 0.25, r, 0, 6.283);
    }
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(x0, y - 4, x1 - x0, 2);
  }

  // every photo stands in the globe as a polaroid: one frame shape for portraits, one for
  // landscapes, the picture cropped to fill it (aimed a little high on tall photos — that is
  // where the faces are), graded for the night inside the glass, with snow on its top edge
  function drawMemory(g, m, a) {
    if (!m || a <= 0.01) return;
    g.save();
    g.globalAlpha = a;
    const base = Y(groundY(0)) + IS * 0.045;
    if (m.img) {
      const ar = m.img.width / m.img.height, wide = ar >= 1.15;
      // small enough to stay in the flat middle of the lens (near the rim the glass bends it)
      const FW = IS * (wide ? 0.47 : 0.36), FH = IS * (wide ? 0.4 : 0.46);
      const pad = FW * (wide ? 0.05 : 0.06), padB = FH * 0.17;
      const iw = FW - pad * 2, ih = FH - pad - padB, war = iw / ih;
      let sw, sh, sx, sy;
      if (ar > war) { sh = m.img.height; sw = sh * war; sx = (m.img.width - sw) / 2; sy = 0; }
      else { sw = m.img.width; sh = sw / war; sx = 0; sy = (m.img.height - sh) * (ar < 0.9 ? 0.28 : 0.45); }
      if (m.rot == null) m.rot = (Math.random() - 0.55) * 0.09;
      g.translate(X(0), base); g.rotate(m.rot);
      const fx0 = -FW / 2, fy0 = -FH;
      // its shadow on the snow behind, then the card
      g.shadowColor = 'rgba(5,10,30,0.5)'; g.shadowBlur = 22; g.shadowOffsetX = 6; g.shadowOffsetY = 8;
      g.fillStyle = '#d8d1c3'; g.fillRect(fx0, fy0, FW, FH);
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
      let gr = g.createLinearGradient(fx0, fy0, fx0 + FW, 0);
      gr.addColorStop(0, '#efe7d8'); gr.addColorStop(1, '#c9c1b2');
      g.fillStyle = gr; g.fillRect(fx0, fy0, FW, FH);
      // the picture
      const px = fx0 + pad, py = fy0 + pad;
      g.drawImage(m.img, sx, sy, sw, sh, px, py, iw, ih);
      // graded for the night in here: a little cooler and darker, warm light from the lamp side
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(206,212,236)'; g.fillRect(px, py, iw, ih);
      g.globalCompositeOperation = 'source-over';
      gr = g.createLinearGradient(px, py, px + iw, py + ih);
      gr.addColorStop(0, 'rgba(255,196,130,0.14)'); gr.addColorStop(0.6, 'rgba(255,196,130,0)'); gr.addColorStop(1, 'rgba(14,20,48,0.22)');
      g.fillStyle = gr; g.fillRect(px, py, iw, ih);
      gr = g.createRadialGradient(px + iw / 2, py + ih * 0.45, Math.min(iw, ih) * 0.3, px + iw / 2, py + ih / 2, Math.max(iw, ih) * 0.75);
      gr.addColorStop(0, 'rgba(10,14,34,0)'); gr.addColorStop(1, 'rgba(10,14,34,0.32)');
      g.fillStyle = gr; g.fillRect(px, py, iw, ih);
      g.strokeStyle = 'rgba(60,50,40,0.25)'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, iw - 1, ih - 1);
      // the date, written on the bottom of the card
      const t = U.parseT(m.it.t);
      if (t) {
        g.fillStyle = 'rgba(70,52,40,0.85)'; g.textAlign = 'right'; g.textBaseline = 'middle';
        g.font = `${Math.round(padB * 0.42)}px XHand, XKai, KaiTi, serif`;
        g.fillText(`${t.y}.${t.mo}.${t.d}`, fx0 + FW - pad * 1.2, fy0 + FH - padB * 0.5);
      }
      // the card catches the light along its left edge, and it has snow on top
      gr = g.createLinearGradient(fx0, 0, fx0 + FW * 0.35, 0);
      gr.addColorStop(0, 'rgba(255,214,170,0.16)'); gr.addColorStop(1, 'rgba(255,214,170,0)');
      g.fillStyle = gr; g.fillRect(fx0, fy0, FW, FH);
      snowCap(g, fx0, fx0 + FW, fy0, m.it.ts % 997);
    } else if (m.note) {
      const w = IS * 0.42, h = IS * 0.32;
      if (m.rot == null) m.rot = 0.02 + Math.random() * 0.03;
      g.translate(X(0), base); g.rotate(m.rot);
      g.shadowColor = 'rgba(5,10,30,0.5)'; g.shadowBlur = 22; g.shadowOffsetX = 6; g.shadowOffsetY = 8;
      g.fillStyle = '#e2d3b6'; g.fillRect(-w / 2, -h, w, h);
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
      const gr = g.createLinearGradient(-w / 2, -h, w / 2, 0);
      gr.addColorStop(0, '#eadcc0'); gr.addColorStop(1, '#cdbc9c');
      g.fillStyle = gr; g.fillRect(-w / 2, -h, w, h);
      g.fillStyle = 'rgba(140,40,40,0.8)';
      g.beginPath(); g.arc(w / 2 - IS * 0.035, -h + IS * 0.04, IS * 0.012, 0, 7); g.fill();
      g.fillStyle = '#4a2f1c'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const fs = IS * 0.042;
      g.font = `${fs}px XHand, XKai, KaiTi, serif`;
      const lines = wrap(g, m.note, w * 0.82);
      lines.forEach((l, i) => g.fillText(l, 0, -h / 2 + (i - (lines.length - 1) / 2) * fs * 1.45));
      snowCap(g, -w / 2, w / 2, -h, 7);
    }
    g.restore();
  }
  function wrap(g, s, maxW) {
    const out = []; let cur = '';
    for (const ch of s) {
      if (ch === '\n') { out.push(cur); cur = ''; continue; }
      if (g.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ''; }
      cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  }

  /* ---------- snow in water ---------- */
  function makeFlakes() {
    flakes = [];
    for (let i = 0; i < 520; i++) {
      const u = U.rand(-0.92, 0.92);
      const glitter = i % 8 === 0;
      flakes.push({
        x: u, y: groundY(u) - U.rand(0, 0.03), vx: 0, vy: 0, rest: true,
        s: glitter ? U.rand(1.2, 2.2) : U.rand(1.4, 3.6), glitter, ph: Math.random() * 6.28, sink: U.rand(0.7, 1.3),
      });
    }
    // a few still drifting when she comes in
    for (let i = 0; i < 40; i++) { const f = flakes[i]; f.rest = false; f.y = U.rand(-0.7, 0.3); f.x = U.rand(-0.7, 0.7); }
  }

  function stepFlakes(dt, t) {
    const ax = (-acc.x / R) * 0.32, ay = (-acc.y / R) * 0.32;
    const shake = Math.hypot(ax, ay);
    let air = 0;
    for (const f of flakes) {
      if (f.rest) {
        if (shake > 4 && Math.random() < dt * shake * 0.09) {
          f.rest = false;
          f.vx = ax * U.rand(0.02, 0.06) + U.rand(-0.4, 0.4);
          f.vy = -U.rand(0.4, 1.4) + ay * 0.03;
        } else continue;
      }
      air++;
      // the water carries them: inertia when the glass moves, a slow swirl, a gentle sink
      f.vx += (ax + Math.sin(f.y * 6 + t * 1.1 + f.ph) * 0.12) * dt;
      f.vy += (ay + 0.2 * f.sink + Math.cos(f.x * 5 + t * 0.9 + f.ph) * 0.08) * dt;
      const k = Math.exp(-dt * (f.glitter ? 1.3 : 1.7));
      f.vx *= k; f.vy *= k;
      const sp = Math.hypot(f.vx, f.vy);
      if (sp > 2.4) { f.vx *= 2.4 / sp; f.vy *= 2.4 / sp; }
      f.x += f.vx * dt; f.y += f.vy * dt;
      const r = Math.hypot(f.x, f.y), lim = 0.94;
      if (r > lim) {
        const nx = f.x / r, ny = f.y / r;
        f.x = nx * lim; f.y = ny * lim;
        const vn = f.vx * nx + f.vy * ny;
        if (vn > 0) { f.vx -= 1.6 * vn * nx; f.vy -= 1.6 * vn * ny; }
      }
      const gy = groundY(f.x) - 0.01;
      if (f.y > gy) {
        f.y = gy;
        if (Math.abs(f.vy) < 0.35 && shake < 2) { f.rest = true; f.vx = f.vy = 0; f.y = gy - Math.random() * 0.025; }
        else f.vy *= -0.2;
      }
    }
    return air / flakes.length;
  }

  function drawInside(t) {
    ic.globalAlpha = 1;
    ic.drawImage(sky, 0, 0);
    drawMemory(ic, shown, alpha);
    ic.drawImage(ground, 0, 0);
    for (const f of flakes) {
      const x = X(f.x), y = Y(f.y);
      if (f.glitter) {
        const tw = 0.5 + 0.5 * Math.sin(t * 6 + f.ph * 3);
        ic.fillStyle = `rgba(255,214,140,${(0.35 + 0.65 * tw).toFixed(2)})`;
        ic.fillRect(x - f.s / 2, y - f.s / 2, f.s, f.s);
      } else {
        ic.fillStyle = f.rest ? 'rgba(220,228,244,0.8)' : 'rgba(246,249,255,0.9)';
        ic.beginPath(); ic.arc(x, y, f.s * 0.5, 0, 6.283); ic.fill();
      }
    }
  }

  /* ---------- the glass (WebGL): a lens, a window reflected in it, a bright rim ---------- */
  const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const FS = `precision highp float;
  uniform sampler2D uTex; uniform vec2 uC; uniform float uR;
  void main(){
    vec2 p = (gl_FragCoord.xy - uC) / uR;
    float r = length(p);
    if (r > 1.0) { gl_FragColor = vec4(0.0); return; }
    float z = sqrt(max(0.0, 1.0 - r*r));
    vec3 n = vec3(p, z);
    vec2 q = p * (0.72 + 0.28*z);
    vec2 uv = vec2(0.5 + q.x*0.5, 0.5 - q.y*0.5);
    float ca = 0.006*(1.0 - z);
    vec3 col = vec3(texture2D(uTex, uv + q*ca).r, texture2D(uTex, uv).g, texture2D(uTex, uv - q*ca).b);
    col *= mix(1.0, 0.45, pow(1.0 - z, 2.0));
    float fres = pow(1.0 - z, 3.0);
    vec3 refl = mix(vec3(0.04,0.03,0.025), vec3(0.45,0.34,0.25), smoothstep(-0.9, 0.9, p.y));
    col = mix(col, refl, fres*0.6);
    vec2 w = p - vec2(-0.42, 0.44);
    float a = 0.62; w = mat2(cos(a), -sin(a), sin(a), cos(a)) * w;
    float win = (1.0 - smoothstep(0.08, 0.15, abs(w.x))) * (1.0 - smoothstep(0.15, 0.24, abs(w.y)));
    win *= 1.0 - 0.7*(1.0 - smoothstep(0.006, 0.016, abs(w.y))) - 0.7*(1.0 - smoothstep(0.006, 0.016, abs(w.x)));
    col += vec3(0.7,0.8,1.0) * max(win, 0.0) * 0.2;
    vec3 L = normalize(vec3(0.5, 0.55, 0.67)); vec3 Hh = normalize(L + vec3(0.,0.,1.));
    col += vec3(1.0,0.86,0.66) * pow(max(dot(n, Hh), 0.0), 160.0) * 0.95;
    col += vec3(1.0,0.9,0.8) * smoothstep(0.95, 0.982, r) * (1.0 - smoothstep(0.982, 1.0, r)) * 0.3;
    float al = 1.0 - smoothstep(1.0 - 1.6/uR, 1.0, r);
    gl_FragColor = vec4(col*al, al);
  }`;
  function initGL() {
    try {
      gl = glc.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
      if (!gl) return false;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      prog.p = gl.getAttribLocation(prog, 'p');
      prog.uC = gl.getUniformLocation(prog, 'uC'); prog.uR = gl.getUniformLocation(prog, 'uR'); prog.uTex = gl.getUniformLocation(prog, 'uTex');
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return true;
    } catch (e) { console.warn('globe: no webgl', e); gl = null; return false; }
  }
  // the GPU can be taken away on a phone: until it comes back, the plain 2D globe below stands in
  let glLost = false;
  const glOk = () => !!gl && !glLost;
  function drawGlass(bx, by) {
    if (!glOk()) return;
    gl.viewport(0, 0, glc.width, glc.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    const pad = 4;
    gl.scissor(Math.floor((bx - R - pad) * dpr), Math.floor((H - by - R - pad) * dpr), Math.ceil((R * 2 + pad * 2) * dpr), Math.ceil((R * 2 + pad * 2) * dpr));
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inner);
    gl.uniform1i(prog.uTex, 0);
    gl.uniform2f(prog.uC, bx * dpr, (H - by) * dpr);
    gl.uniform1f(prog.uR, R * dpr);
    gl.enableVertexAttribArray(prog.p);
    gl.vertexAttribPointer(prog.p, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }

  /* ---------- the room and the wooden base ---------- */
  function paintRoom() {
    bg.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ty = cy + R * 1.3;
    let gr = bg.createLinearGradient(0, 0, 0, ty);
    gr.addColorStop(0, '#07070b'); gr.addColorStop(1, '#120d0b');
    bg.fillStyle = gr; bg.fillRect(0, 0, W, ty);
    gr = bg.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.55);
    gr.addColorStop(0, 'rgba(255,170,100,0.07)'); gr.addColorStop(1, 'rgba(255,170,100,0)');
    bg.fillStyle = gr; bg.fillRect(0, 0, W, ty);
    // the table
    gr = bg.createLinearGradient(0, ty, 0, H);
    gr.addColorStop(0, '#24170f'); gr.addColorStop(0.08, '#1a110b'); gr.addColorStop(1, '#070504');
    bg.fillStyle = gr; bg.fillRect(0, ty, W, H - ty);
    bg.fillStyle = 'rgba(255,200,150,0.06)'; bg.fillRect(0, ty, W, 1);
    bg.globalAlpha = 0.05; bg.strokeStyle = '#000';
    for (let i = 1; i < 9; i++) { const y = ty + (H - ty) * Math.pow(i / 9, 1.7); bg.beginPath(); bg.moveTo(0, y); bg.lineTo(W, y); bg.stroke(); }
    bg.globalAlpha = 1;
  }
  function drawBase(bx, by, t) {
    const g = fx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const ty = cy + R * 1.3;
    // shadow and a little light thrown through the glass onto the table
    let gr = g.createRadialGradient(bx, ty, 0, bx, ty, R * 1.3);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(bx, ty); g.scale(1, 0.22); g.translate(-bx, -ty);
    g.fillStyle = gr; g.fillRect(bx - R * 1.4, ty - R * 1.4, R * 2.8, R * 2.8);
    g.restore();
    gr = g.createRadialGradient(bx + R * 0.5, ty + R * 0.12, 0, bx + R * 0.5, ty + R * 0.12, R * 0.9);
    gr.addColorStop(0, 'rgba(160,190,255,0.06)'); gr.addColorStop(1, 'rgba(160,190,255,0)');
    g.fillStyle = gr; g.fillRect(bx - R, ty - R * 0.2, R * 2.4, R * 0.8);

    const y0 = by + R * 0.84, y1 = by + R * 1.3 + (cy - by) * 0, hw0 = R * 0.66, hw1 = R * 0.98, ry0 = R * 0.1, ry1 = R * 0.13;
    const yb = Math.min(y1, ty);
    // walnut body
    gr = g.createLinearGradient(bx - hw1, 0, bx + hw1, 0);
    gr.addColorStop(0, '#1b0f08'); gr.addColorStop(0.3, '#4a2d1a'); gr.addColorStop(0.45, '#6a4227'); gr.addColorStop(0.7, '#3a2213'); gr.addColorStop(1, '#140a05');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(bx - hw0, y0);
    g.bezierCurveTo(bx - hw0 * 1.02, y0 + (yb - y0) * 0.5, bx - hw1 * 0.96, yb - (yb - y0) * 0.35, bx - hw1, yb);
    g.ellipse(bx, yb, hw1, ry1, 0, Math.PI, 0, true);
    g.bezierCurveTo(bx + hw1 * 0.96, yb - (yb - y0) * 0.35, bx + hw0 * 1.02, y0 + (yb - y0) * 0.5, bx + hw0, y0);
    g.ellipse(bx, y0, hw0, ry0, 0, 0, Math.PI, false);
    g.fill();
    // a soft sheen on the wood
    gr = g.createLinearGradient(0, y0, 0, yb);
    gr.addColorStop(0, 'rgba(255,200,150,0.1)'); gr.addColorStop(0.4, 'rgba(255,200,150,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = gr; g.fill();
    // brass collar where the glass sits
    gr = g.createLinearGradient(bx - hw0, 0, bx + hw0, 0);
    gr.addColorStop(0, '#4a3516'); gr.addColorStop(0.3, '#c9a25a'); gr.addColorStop(0.42, '#f3d999'); gr.addColorStop(0.6, '#a07a38'); gr.addColorStop(1, '#3a2810');
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(bx, y0, hw0 * 1.01, ry0, 0, 0, Math.PI, false);
    g.ellipse(bx, y0 + R * 0.07, hw0 * 1.03, ry0 * 1.05, 0, Math.PI, 0, true);
    g.fill();
    // the brass plate
    const pw = R * 0.74, ph = R * 0.19, px = bx - pw / 2, py = by + R * 1.0;
    gr = g.createLinearGradient(px, py, px + pw, py + ph);
    gr.addColorStop(0, '#6e5224'); gr.addColorStop(0.35, '#caa45c'); gr.addColorStop(0.55, '#e6c886'); gr.addColorStop(1, '#7a5a26');
    g.fillStyle = gr;
    rr(g, px, py, pw, ph, R * 0.025); g.fill();
    g.strokeStyle = 'rgba(60,40,15,0.55)'; g.lineWidth = 1; rr(g, px + 3, py + 3, pw - 6, ph - 6, R * 0.02); g.stroke();
    // engraved words: when and where
    const a = U.clamp(alpha * 1.2, 0, 1);
    if (shown && a > 0.02) {
      const [l1, l2] = plateText(shown);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = `rgba(56,36,14,${(0.88 * a).toFixed(2)})`;
      g.shadowColor = `rgba(255,236,190,${(0.45 * a).toFixed(2)})`; g.shadowOffsetY = 1; g.shadowBlur = 0;
      g.font = `${Math.round(R * 0.062)}px XMono, monospace`;
      g.fillText(l1, bx, py + ph * (l2 ? 0.36 : 0.5));
      if (l2) { g.font = `${Math.round(R * 0.058)}px XSerif, serif`; g.fillText(l2, bx, py + ph * 0.7); }
      g.shadowColor = 'transparent'; g.shadowOffsetY = 0;
    }
  }
  function plateText(m) {
    if (m.note) return [U.fill((C.globe || {}).noteSign || '给 {her}'), ''];
    const t = U.parseT(m.it.t);
    const p = m.it.place >= 0 ? M.places[m.it.place] : null;
    return [`${t.y} · ${U.pad(t.mo)} · ${U.pad(t.d)}`, p ? (p.name || p.city || '') : ''];
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  /* ---------- holding and shaking ---------- */
  function tick(dt, t) {
    if (!Gb.running || !W) return;
    const P = U.pointer;
    const pvx = vel.x, pvy = vel.y;
    if (grab) {
      const tx = U.clamp((P.x - grab.x) * 0.75, -R * 0.45, R * 0.45), ty = U.clamp((P.y - grab.y) * 0.75, -R * 0.3, R * 0.3);
      const nx = U.damp(off.x, tx, 24, dt), ny = U.damp(off.y, ty, 24, dt);
      vel.x = (nx - off.x) / Math.max(dt, 1e-3); vel.y = (ny - off.y) / Math.max(dt, 1e-3);
      off.x = nx; off.y = ny;
      if (Math.hypot(P.x - grab.sx, P.y - grab.sy) > 8) grab.moved = true;
    } else {
      // let go: it settles back on its spot with a little wobble
      vel.x += (-off.x * 160 - vel.x * 9) * dt; vel.y += (-off.y * 160 - vel.y * 9) * dt;
      off.x += vel.x * dt; off.y += vel.y * dt;
    }
    acc.x = U.lerp(acc.x, (vel.x - pvx) / Math.max(dt, 1e-3), 0.5);
    acc.y = U.lerp(acc.y, (vel.y - pvy) / Math.max(dt, 1e-3), 0.5);

    const air = stepFlakes(dt, t);
    storm = U.damp(storm, air, 3, dt);
    // the water moves with the glass
    window.AudioFX && AudioFX.slosh && AudioFX.slosh(Math.min(1, Math.hypot(vel.x, vel.y) / (R * 6)) * 0.8 + storm * 0.35);
    const shake = Math.hypot(acc.x, acc.y) / R;
    if (shake > 10 && t - lastTing > 0.11 && window.AudioFX) { lastTing = t; AudioFX.ting(Math.floor(Math.random() * 7), Math.min(0.5, shake / 80)); }

    // a storm hides what was inside; when it settles, there is another day
    if (storm > 0.42) calm = false;
    const want = calm ? 1 : 1 - U.clamp((storm - 0.2) / 0.25, 0, 1);
    alpha = U.damp(alpha, want, calm ? 1.6 : 4, dt);
    if (!calm && alpha < 0.03 && pending) { shown = pending; prepareNext(); calm = 'wait'; }
    if (calm === 'wait' && storm < 0.3) { calm = true; revealT = t; window.AudioFX && AudioFX.chime(3 + Math.floor(Math.random() * 4), 0.4); hintEl.classList.add('is-gone'); }

    const bx = cx + off.x, by = cy + off.y;
    drawInside(t);
    drawGlass(bx, by);
    drawBase(bx, by, t);
    // without WebGL: the inside, flat, tucked under the base
    if (!glOk()) { fx.save(); fx.globalCompositeOperation = 'destination-over'; fx.beginPath(); fx.arc(bx, by, R, 0, 6.283); fx.clip(); fx.drawImage(inner, bx - R, by - R, R * 2, R * 2); fx.restore(); }
    const canView = !!(shown && shown.it) && calm === true && revealT > 0;
    if (canView !== plateBtn._on) { plateBtn._on = canView; plateBtn.classList.toggle('is-on', canView); }
  }

  function resize() {
    W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight;
    dpr = U.dpr(2, 'detail');
    if (W / H < 0.85) { R = Math.min(H * 0.2, W * 0.34); cx = W * 0.5; cy = H * 0.47; }
    else { R = Math.min(H * 0.27, W * 0.19); cx = W * 0.56; cy = H * 0.43; }
    [bgc, glc, fxc].forEach((c) => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
    paintRoom();
    hit.style.left = cx - R + 'px'; hit.style.top = cy - R + 'px';
    hit.style.width = hit.style.height = R * 2 + 'px';
    plateBtn.style.left = cx + 'px'; plateBtn.style.top = cy + R * 1.42 + 'px';
    hintEl.style.left = cx + 'px'; hintEl.style.top = cy + R * 1.42 + 'px';
  }

  Gb.init = function (el) {
    root = el;
    [bgc, glc, fxc] = U.$$('canvas', el);
    bg = bgc.getContext('2d'); fx = fxc.getContext('2d');
    hit = el.querySelector('.globe-hit'); plateBtn = el.querySelector('.globe-view'); hintEl = el.querySelector('.globe-hint');
    inner = document.createElement('canvas'); inner.width = inner.height = IS; ic = inner.getContext('2d');
    initGL();
    glc.addEventListener('webglcontextlost', (e) => { e.preventDefault(); glLost = true; }, false);
    glc.addEventListener('webglcontextrestored', () => { glLost = !initGL(); }, false);
    paintInside();
    makeFlakes();
    resize();
    let rz = 0;
    addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(resize, 150); });
    // fewer pixels when frames come slowly: now if this chapter is on screen, otherwise when she next comes here
    U.on('quality', () => { if (Gb.running) resize(); else Gb._stale = true; });
    nextMemory().then((m) => { shown = m; prepareNext(); });

    hit.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      grab = { x: e.clientX - off.x / 0.75, y: e.clientY - off.y / 0.75, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false };
      hit.setPointerCapture && hit.setPointerCapture(e.pointerId);
      window.AudioFX && AudioFX.start();
    });
    const release = () => {
      if (!grab) return;
      // a tap is a little shake too
      if (!grab.moved) { const d = Math.random() < 0.5 ? -1 : 1; vel.x += d * R * 6; vel.y -= R * 1.6; setTimeout(() => { vel.x -= d * R * 7; }, 150); }
      grab = null;
    };
    hit.addEventListener('pointerup', release);
    hit.addEventListener('pointercancel', release);
    hit.addEventListener('click', (e) => { e.stopPropagation(); if (U.touch) motion(); });
    if (U.touch && window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission !== 'function') motion();
    plateBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!shown || !shown.it) return;
      const idx = M.items.indexOf(shown.it);
      U.emit('open-viewer', { list: M.items, index: Math.max(0, idx), from: { left: cx - R * 0.3, top: cy - R * 0.3, width: R * 0.6, height: R * 0.45 } });
    });
  };
  // on a phone, shaking the phone shakes the globe (iPhone asks once, on her first tap of the globe)
  let motionOn = false;
  function motion() {
    if (motionOn || !window.DeviceMotionEvent) return;
    const on = () => { if (motionOn) return; motionOn = true; addEventListener('devicemotion', onMotion); };
    if (typeof DeviceMotionEvent.requestPermission === 'function') DeviceMotionEvent.requestPermission().then((r) => r === 'granted' && on()).catch(() => {});
    else on();
  }
  function onMotion(e) {
    if (!Gb.running || !Gb._active || grab || document.hidden) return;
    const a = e.acceleration;
    if (!a || a.x == null) return;
    let ax = a.x, ay = -a.y;                      // the phone's axes, turned into the screen's (y down)
    const ang = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180;
    const c = Math.cos(ang), sn = Math.sin(ang);
    const sx = ax * c + ay * sn, sy = -ax * sn + ay * c;
    const m = Math.hypot(sx, sy);
    if (m < 2.2) return;                          // a hand holding a phone is never quite still
    const k = Math.min(1, (m - 2.2) / 10) / m;
    vel.x -= sx * k * R * 0.9;
    vel.y -= sy * k * R * 0.9;
  }

  Gb.enter = function () {
    if (Gb._stale) { Gb._stale = false; resize(); }
    if (!Gb.running) { Gb.running = true; U.loop.add(tick, true); }
  };
  Gb.leave = function () {
    grab = null;
    window.AudioFX && AudioFX.slosh && AudioFX.slosh(0);
    setTimeout(() => { if (!Gb._active) { Gb.running = false; U.loop.remove(tick); } }, 1300);
  };
})();
