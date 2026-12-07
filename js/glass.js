/* ==========================================================================
   壹 · 窗 — a fogged window on a winter night (WebGL)
   outside:  out-of-focus street lights, strings of Christmas bulbs, snow
   on glass: condensation you can wipe away; it slowly comes back.
             wiped edges bead up, drops collect and run down, leaving trails.
             someone has already written something with a finger.
   ========================================================================== */
(function () {
  const VERT = `attribute vec2 aPos; varying vec2 vUv;
  void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.,1.); }`;

  const COMMON = `
  precision highp float;
  varying vec2 vUv;
  float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  vec2 hash22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
  float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
    return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
  float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+17.1; a*=.5; } return v; }
  float segDist(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-7),0.,1.); return length(pa-ba*h); }
  `;

  /* ---- the world outside, rendered at reduced resolution ---- */
  const SCENE = COMMON + `
  uniform vec2 uRes; uniform float uTime; uniform vec2 uPar;
  vec3 bokeh(vec2 p, vec2 c, float r, vec3 col){
    float d = length(p-c);
    float disc = 1.0 - smoothstep(r*0.86, r, d);
    float rim = smoothstep(r*0.45, r*0.97, d);
    return col * disc * (0.5 + 0.5*rim);
  }
  void main(){
    float asp = uRes.x/uRes.y;
    vec2 p = vec2((vUv.x-.5)*asp, vUv.y-.5);
    // night sky → warm street glow
    vec3 col = mix(vec3(0.06,0.055,0.095), vec3(0.016,0.032,0.08), smoothstep(-0.52,0.42,p.y));
    col += vec3(0.20,0.10,0.045)*exp(-pow((p.y+0.58)*3.6,2.0))*0.55;
    col += vec3(0.03,0.05,0.10)*exp(-pow((p.y-0.05)*2.2,2.0))*0.5;
    // silhouettes of rooftops, very dark
    float roof = -0.18 + 0.06*step(0.5, fract(p.x*1.3+0.2)) + 0.03*sin(p.x*9.0) + 0.035*step(0.62, fract(p.x*2.7));
    col *= mix(1.0, 0.55, smoothstep(roof+0.01, roof-0.01, p.y)*smoothstep(-0.48,-0.2,p.y));
    // three depths of bokeh lights
    for (int L=0; L<3; L++){
      float fl = float(L);
      vec2 pp = p + uPar*(0.012+0.022*fl);
      for (int i=0; i<18; i++){
        float fi = float(i)*1.37 + fl*31.7;
        vec2 c = vec2((h11(fi*1.7)-.5)*asp*1.2, mix(-0.52, 0.30, pow(h11(fi*3.1), 1.35)));
        c.x += sin(uTime*0.06 + fi)*0.012;
        float r = mix(0.022, 0.062, h11(fi*5.3)) * (0.65 + fl*0.42);
        float k = h11(fi*7.7);
        vec3 bc = k<.42 ? vec3(1.0,0.60,0.28) : k<.60 ? vec3(1.0,0.80,0.52) : k<.74 ? vec3(0.95,0.28,0.20)
                : k<.85 ? vec3(0.32,0.78,0.50) : vec3(0.68,0.80,1.0);
        float tw = 0.78 + 0.22*sin(uTime*(0.35+h11(fi)*0.9) + fi*2.0);
        col += bokeh(pp, c, r, bc) * 0.62 * tw * (1.0 - fl*0.12);
      }
    }
    // strings of bulbs across the street
    for (int s=0; s<3; s++){
      float fs = float(s);
      float y0 = 0.33 - fs*0.13; float sag = 0.06 + fs*0.025; float span = 1.25 + fs*0.1;
      vec2 pp = p + uPar*(0.03 + fs*0.012);
      for (int i=0; i<20; i++){
        float t = (float(i)+0.5)/20.0;
        float x = (t-0.5)*asp*span;
        float y = y0 - sag*(1.0-pow(2.0*t-1.0, 2.0));
        float m3 = mod(float(i)+fs*2.0, 4.0);
        vec3 bc = m3<1. ? vec3(1.0,0.74,0.40) : m3<2. ? vec3(1.0,0.42,0.26) : m3<3. ? vec3(1.0,0.86,0.62) : vec3(0.55,0.85,0.6);
        float r = 0.010 + 0.0035*fs;
        float tw = 0.8 + 0.2*sin(uTime*1.7 + float(i)*2.3 + fs);
        col += bokeh(pp, vec2(x,y), r, bc) * 0.95 * tw;
        vec2 dd = pp-vec2(x,y);
        col += bc * 0.00006 / (0.0004 + dot(dd,dd)) * tw;
      }
    }
    // a Christmas tree across the street, wrapped in lights
    {
      vec2 tp = p + uPar*0.026 - vec2(asp*0.27, 0.0);
      float top = 0.17, bot = -0.44, hw = 0.2;
      float ty = clamp((top - tp.y)/(top-bot), 0., 1.);
      float cone = step(abs(tp.x), ty*hw + 0.004) * step(bot, tp.y) * step(tp.y, top);
      col = mix(col, col*0.45 + vec3(0.0,0.012,0.008), cone*0.85);
      for (int i=0; i<56; i++){
        float fi = float(i);
        float t = pow((fi+0.5)/56.0, 0.85);
        float y = top - t*(top-bot) + (h11(fi*9.1)-.5)*0.012;
        float x = sin(fi*2.39996)*t*hw*(0.35+0.65*h11(fi*3.3));
        float k = h11(fi*5.9);
        vec3 bc = k<.5 ? vec3(1.0,0.74,0.38) : k<.72 ? vec3(1.0,0.9,0.7) : k<.88 ? vec3(1.0,0.36,0.22) : vec3(0.45,0.85,0.55);
        float tw = 0.65 + 0.35*sin(uTime*(1.2+h11(fi)*2.0) + fi*1.7);
        col += bokeh(tp, vec2(x,y), 0.0105 + 0.004*h11(fi*7.3), bc) * 0.95 * tw;
      }
      vec2 st = tp - vec2(0.0, top + 0.012);
      col += vec3(1.0,0.86,0.6) * (0.0009/(0.00025 + dot(st,st))) * (0.85 + 0.15*sin(uTime*2.0));
      col += vec3(1.0,0.6,0.3) * exp(-dot(tp-vec2(0.,-0.15), tp-vec2(0.,-0.15))*9.0) * 0.07;
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

  const BLUR = `precision highp float; varying vec2 vUv;
  uniform sampler2D uTex; uniform vec2 uDir;
  void main(){
    vec3 c = texture2D(uTex, vUv).rgb*0.2270270270;
    c += texture2D(uTex, vUv+uDir*1.3846153846).rgb*0.3162162162;
    c += texture2D(uTex, vUv-uDir*1.3846153846).rgb*0.3162162162;
    c += texture2D(uTex, vUv+uDir*3.2307692308).rgb*0.0702702703;
    c += texture2D(uTex, vUv-uDir*3.2307692308).rgb*0.0702702703;
    gl_FragColor = vec4(c,1.);
  }`;

  /* ---- condensation simulation: r = fog amount (1 = fogged), g = water left behind ---- */
  const MAX_DROPS = 28;
  const MASK = COMMON + `
  uniform sampler2D uPrev; uniform sampler2D uText; uniform sampler2D uSecret; uniform sampler2D uHalo;
  uniform float uAsp, uDt, uTime, uRefog, uTextP, uInit;
  uniform vec4 uBrush; uniform float uBrushR;
  uniform vec4 uGhost; uniform float uGhostR;
  uniform vec3 uBreath;
  uniform vec4 uDropSeg[${MAX_DROPS}];
  uniform float uDropR[${MAX_DROPS}];
  void main(){
    vec2 uv = vUv;
    vec4 prev = texture2D(uPrev, uv);
    float m = mix(prev.r, 1.0, uInit);
    float wet = prev.g;
    vec2 pa = uv*vec2(uAsp,1.);
    // fog comes back unevenly — and faster near the edges of the glass
    float n = noise(pa*5.0 + uTime*0.03);
    float edge = smoothstep(0.42, 0.0, min(min(uv.x,1.-uv.x)*uAsp, min(uv.y,1.-uv.y)));
    float rate = uRefog*(0.45 + 1.1*n + 1.4*edge);
    rate *= 1.0 - texture2D(uSecret, uv).a*0.78;   // the old finger trace takes longer to fog over
    // around the written words the fog is thicker: it wipes off only partly and comes straight back,
    // so the words can never be wiped away
    float halo = texture2D(uHalo, uv).r * clamp(uTextP*1.1, 0., 1.);
    rate = mix(rate, 0.75, halo);
    m += rate*uDt + (hash12(uv*977.0 + fract(uTime)*91.0)-0.5)/255.0;
    wet = max(0.0, wet - uDt*0.05);
    // the finger
    if (uBrushR > 0.0){
      float d = segDist(pa, uBrush.xy*vec2(uAsp,1.), uBrush.zw*vec2(uAsp,1.));
      float k = 1.0 - smoothstep(uBrushR*0.5, uBrushR, d + (noise(pa*60.)-.5)*uBrushR*0.25);
      k *= 1.0 - 0.6*halo;
      m = mix(m, 0.0, k); wet = max(wet, k);
    }
    if (uGhostR > 0.0){
      float d = segDist(pa, uGhost.xy*vec2(uAsp,1.), uGhost.zw*vec2(uAsp,1.));
      float k = (1.0 - smoothstep(uGhostR*0.45, uGhostR, d)) * (1.0 - halo);
      m = mix(m, 0.0, k); wet = max(wet, k);
    }
    // running drops clear a thin trail
    for (int i=0; i<${MAX_DROPS}; i++){
      float r = uDropR[i];
      if (r <= 0.0) continue;
      vec4 s = uDropSeg[i];
      float d = segDist(pa, s.xy*vec2(uAsp,1.), s.zw*vec2(uAsp,1.));
      float k = 1.0 - smoothstep(r*0.2, r*0.5, d);
      m = mix(m, 0.12, k); wet = max(wet, k*0.3);
    }
    // what was written stays written (a slight smear remains)
    vec4 tx = texture2D(uText, uv);
    float rev = (1.0 - smoothstep(uTextP-0.025, uTextP, tx.g)) * tx.a;
    m = min(m, 1.0 - rev*0.93);
    // breathing on the glass fogs it up again
    // ...except where someone once wrote with a finger: that trace shows up in fresh breath
    if (uBreath.z > 0.0){
      float d = length(pa - uBreath.xy*vec2(uAsp,1.));
      float b = 1.0 - smoothstep(uBreath.z*0.3, uBreath.z, d);
      float sec = texture2D(uSecret, uv).a;
      m = max(m, b);
      m = mix(m, 0.16, b*sec*0.92);
      wet = max(wet, b*sec*0.35);
    }
    gl_FragColor = vec4(clamp(m,0.,1.), clamp(wet,0.,1.), 0., 1.);
  }`;

  /* ---- final composite ---- */
  const FINAL = COMMON + `
  uniform sampler2D uScene, uBlur, uMask;
  uniform vec2 uRes, uMaskRes; uniform float uTime, uFade, uClear;
  uniform vec4 uDrops[${MAX_DROPS}];
  float snowLayer(vec2 p, float scale, float speed, float size, float dens, float t){
    p *= scale;
    p.y += t*speed;
    p.x += sin(p.y*0.35 + t*0.25)*0.35;
    vec2 id = floor(p); vec2 f = fract(p) - 0.5;
    vec2 r = hash22(id);
    if (r.x > dens) return 0.0;
    vec2 o = (hash22(id+3.1)-0.5)*0.7;
    float d = length(f - o);
    return (1.0 - smoothstep(size*0.25, size, d)) * (0.5 + 0.5*r.y);
  }
  void main(){
    vec2 uv = vUv;
    float asp = uRes.x/uRes.y;
    vec2 pa = uv*vec2(asp,1.);
    vec4 mk = texture2D(uMask, uv);
    vec2 tx = 1.5/uMaskRes;
    float gx = texture2D(uMask, uv+vec2(tx.x,0.)).r - texture2D(uMask, uv-vec2(tx.x,0.)).r;
    float gy = texture2D(uMask, uv+vec2(0.,tx.y)).r - texture2D(uMask, uv-vec2(0.,tx.y)).r;
    float grad = clamp(length(vec2(gx,gy))*3.0, 0., 1.);
    float m = mk.r * (1.0 - uClear);
    float wet = mk.g;
    float en = noise(pa*26.)*0.6 + noise(pa*75.)*0.4;
    float fog = smoothstep(0.28, 0.72, m + (en-0.5)*0.28);

    // ---------- droplets: condensation beads (static) + running drops ----------
    vec2 dn = vec2(0.0); float dm = 0.0; float spec = 0.0;
    // beads collect where the fog was wiped (edges) and inside freshly wiped areas
    float beadAmt = clamp(grad*1.4 + wet*0.22, 0., 1.) * (1.0 - uClear);
    if (beadAmt > 0.02){
      vec2 g = pa*46.0; vec2 id = floor(g); vec2 f = fract(g);
      for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++){
        vec2 cid = id + vec2(float(i), float(j));
        vec2 rr = hash22(cid*1.31);
        if (rr.x > beadAmt*0.9) continue;
        vec2 c = vec2(float(i), float(j)) + 0.2 + 0.6*hash22(cid*2.7);
        float rad = 0.08 + 0.22*rr.y*rr.y;
        vec2 dv = (f - c); dv.y *= 1.08;
        float l = length(dv)/rad;
        if (l < 1.0){
          float a = 1.0 - smoothstep(0.82, 1.0, l);
          if (a > dm){ dm = a; dn = dv/rad; }
        }
      }
    }
    for (int i=0; i<${MAX_DROPS}; i++){
      vec4 d = uDrops[i];
      if (d.w <= 0.0) continue;
      vec2 dv = pa - vec2(d.x*asp, d.y);
      dv.y = dv.y > 0.0 ? dv.y*0.72 : dv.y*1.05;   // heavier at the bottom, a tail on top
      float l = length(dv)/d.z;
      if (l < 1.0){
        float a = (1.0 - smoothstep(0.8, 1.0, l)) * d.w;
        if (a > dm){ dm = a; dn = dv/d.z; }
      }
    }
    float h = sqrt(max(0.0, 1.0 - dot(dn,dn)));
    vec3 N = normalize(vec3(dn*1.2, h));
    spec = pow(max(0.0, dot(N, normalize(vec3(-0.45, 0.6, 0.65)))), 28.0);

    // ---------- outside ----------
    vec2 ruv = uv - dn*vec2(1.0/asp, 1.0)*0.055*dm;            // a drop is a tiny lens
    vec3 sharp = texture2D(uScene, ruv).rgb;
    vec3 blurred = texture2D(uBlur, uv).rgb;
    vec3 blurredR = texture2D(uBlur, ruv).rgb;
    float t = uTime;
    float sn = snowLayer(pa, 26.0, 0.55, 0.16, 0.55, t) * 0.55
             + snowLayer(pa+7.3, 14.0, 0.85, 0.20, 0.45, t) * 0.8
             + snowLayer(pa+2.1, 6.5, 1.25, 0.32, 0.28, t) * 0.55;
    vec3 snowC = vec3(0.86,0.89,0.96);
    sharp += snowC*sn*0.85;

    // ---------- the fog itself ----------
    vec3 fogC = blurred*2.1 + blurred*blurred*1.6 + vec3(0.030,0.040,0.062);
    fogC *= 0.92 + 0.16*noise(pa*210.0);
    fogC += snowC*sn*0.05;
    // frost feathers in the corners
    vec2 cd = min(uv, 1.0-uv) * vec2(asp, 1.0);
    float fr = fbm(pa*7.0 + vec2(fbm(pa*3.0)*2.0));
    float frost = 1.0 - smoothstep(0.06, 0.34, length(cd) + (fr-0.5)*0.16);   // only in the corners
    frost = max(frost, (1.0 - smoothstep(0.0, 0.05, cd.y + (fr-0.5)*0.05)) * step(uv.y, 0.5) * 0.7); // a rim at the sill
    float feathers = pow(1.0 - abs(2.0*fbm(pa*26.0 + fr*3.0) - 1.0), 8.0);
    vec3 frostC = vec3(0.70,0.78,0.90) * (0.10 + 0.45*feathers);

    vec3 col = mix(sharp, fogC, fog);
    col = mix(col, col*0.7 + frostC, frost*0.6);
    // droplets show a sharp, slightly darker, refracted world, with a highlight
    vec3 dropC = sharp*1.08 + spec*0.75;
    dropC *= 0.7 + 0.3*h;
    col = mix(col, dropC, dm*0.95);
    // a lamp inside the room, reflected faintly on the glass
    col += vec3(1.0,0.62,0.32)*0.05*smoothstep(1.1, 0.0, length((uv-vec2(0.08,0.0))*vec2(asp*0.6,1.0)));
    // vignette
    float v = length((uv-0.5)*vec2(asp*0.75, 1.0));
    col *= 0.55 + 0.45*smoothstep(1.05, 0.2, v);
    // gentle filmic curve
    col = 1.0 - exp(-col*1.25);
    col = pow(col, vec3(0.97, 1.0, 1.03));
    gl_FragColor = vec4(col*uFade, 1.0);
  }`;

  /* ======================================================================== */
  const Glass = (window.Glass = {});
  let canvas, gl, progs = {}, tri, fbo = {}, textTex, haloTex, secretTex, secretAt = [0.5, 0.2], W = 0, H = 0, asp = 1;
  let sceneScale = 0.5, maskScale = 0.5, pixelRatio = 1;
  let running = false, fade = 0, clear = 0, init = 1, timeStart = 0;
  let brush = null, ghost = null, ghostQueue = [], breath = 0, breathP = [0, 0];
  let textP = -0.05, textStart = Infinity, textPts = [], textReady = false;
  const drops = [];
  let last = { x: -1, y: -1 }, frameTimes = [], lastIdleHeart = 0, heartCount = 0, ghostBreathed = false, breathed = 0;
  let wipedTotal = 0;

  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.split('\n').map((l, i) => i + 1 + ': ' + l).join('\n'));
    return s;
  }
  function prog(frag) {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const name = info.name.replace(/\[0\]$/, '');
      u[name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }
  function target(w, h, old) {
    // the one it replaces is let go of first (a resize must not leave the old ones on the GPU)
    if (old) { gl.deleteFramebuffer(old.f); gl.deleteTexture(old.t); }
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  function draw(p, tgt) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, tgt ? tgt.f : null);
    gl.viewport(0, 0, tgt ? tgt.w : canvas.width, tgt ? tgt.h : canvas.height);
    gl.useProgram(p.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function bindTex(p, name, tex, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u[name], unit);
  }

  // a phone can take the GPU away (long in the background, low on memory): wait, then build it all again
  let lost = false;
  Glass.init = function (cv) {
    canvas = cv;
    gl = canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (!gl) { document.body.classList.add('no-webgl'); return false; }
    if (!setup()) return false;
    let rz = 0;
    addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (lost) return; resize(); buildText(); }); });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('dblclick', onBreath);
    document.addEventListener('visibilitychange', () => { frameTimes = []; Glass._lastMs = 0; });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      for (const k in fbo) delete fbo[k];
      if (!setup()) return;
      lost = false;
      if (textReady) buildText();
    }, false);
    return true;
  };
  function setup() {
    try {
      progs.scene = prog(SCENE);
      progs.blur = prog(BLUR);
      progs.mask = prog(MASK);
      progs.final = prog(FINAL);
    } catch (e) {
      console.error(e);
      document.body.classList.add('no-webgl');
      return false;
    }
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
      if (/swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(r)) { pixelRatio = 0.32; sceneScale = 0.35; Glass.soft = true; }
    } catch (e) {}
    tri = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tri);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    textTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    haloTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, haloTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 1, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array([0]));
    secretTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, secretTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    resize();
    return true;
  }

  function resize() {
    const cssW = canvas.clientWidth || innerWidth, cssH = canvas.clientHeight || innerHeight;
    let pr = U.dpr(1.5) * pixelRatio;
    const maxPx = 2.6e6;
    if (cssW * cssH * pr * pr > maxPx) pr = Math.sqrt(maxPx / (cssW * cssH));
    W = Math.round(cssW * pr); H = Math.round(cssH * pr);
    canvas.width = W; canvas.height = H;
    asp = W / H;
    const sw = Math.max(64, Math.round(W * sceneScale)), shh = Math.max(64, Math.round(H * sceneScale));
    fbo.scene = target(sw, shh, fbo.scene);
    const bw = Math.max(32, Math.round(W / 8)), bh = Math.max(32, Math.round(H / 8));
    fbo.blurA = target(bw, bh, fbo.blurA);
    fbo.blurB = target(bw, bh, fbo.blurB);
    const ms = maskScale * Math.min(1, pixelRatio * 1.6);
    const mw = Math.max(64, Math.round(cssW * ms)), mh = Math.max(64, Math.round(cssH * ms));
    fbo.maskA = target(mw, mh, fbo.maskA);
    fbo.maskB = target(mw, mh, fbo.maskB);
    init = 1;
  }

  /* ---------- the words someone wrote on the glass ---------- */
  function buildText() {
    if (!gl) return;
    const C = U.C.glass || {};
    const line1 = C.script || 'Merry Christmas';
    const line2 = U.fill(C.line2 || '');
    const tw = fbo.maskA.w, th = fbo.maskA.h;
    const cv = document.createElement('canvas');
    cv.width = tw; cv.height = th;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, tw, th);
    c.translate(tw * 0.5, th * (line2 ? 0.42 : 0.46));
    c.rotate(-0.05);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const s1 = Math.min(th * 0.2, tw * 0.13);
    c.font = `${s1}px XScript, 'Brush Script MT', cursive`;
    const w1 = c.measureText(line1).width;
    const lines = [{ text: line1, font: c.font, size: s1, y: 0, w: w1, stroke: s1 * 0.075, o0: 0, o1: 0.7 }];
    if (line2) {
      // a finger writes Chinese big and with thin strokes, or it turns into blots
      let s2 = s1 * 0.6;
      c.font = `${s2}px XHand, XKai, 'Kaiti SC', KaiTi, serif`;
      let w2 = c.measureText(line2).width;
      if (w2 > w1 * 0.92) { s2 *= (w1 * 0.92) / w2; c.font = `${s2}px XHand, XKai, 'Kaiti SC', KaiTi, serif`; w2 = c.measureText(line2).width; }
      lines.push({ text: line2, font: c.font, size: s2, y: s1 * 0.98, w: w2, stroke: s2 * 0.045, o0: 0.75, o1: 1.0, dx: (w1 - w2) * 0.3 });
    }
    lines.forEach((l) => {
      const x0 = -l.w / 2 + (l.dx || 0), x1 = l.w / 2 + (l.dx || 0);
      const g = c.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, `rgb(255,${Math.round(l.o0 * 255)},0)`);
      g.addColorStop(1, `rgb(255,${Math.round(l.o1 * 255)},0)`);
      c.font = l.font;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillStyle = g; c.strokeStyle = g; c.lineWidth = l.stroke;
      c.strokeText(l.text, x0, l.y);
      c.fillText(l.text, x0, l.y);
    });
    // find the lower edges of the strokes: that's where drops will gather
    const img = c.getImageData(0, 0, tw, th).data;
    textPts = [];
    for (let y = 2; y < th - 4; y += 2) {
      for (let x = 2; x < tw - 2; x += 2) {
        const i = (y * tw + x) * 4;
        if (img[i + 3] > 160 && img[i + 3 + tw * 4 * 3] < 30) textPts.push({ x: x / tw, y: 1 - y / th, o: img[i + 1] / 255 });
      }
    }
    textPts.sort((a, b) => a.o - b.o);
    buildHalo(img, tw, th, s1);
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    textReady = true;
    buildSecret();
  }

  // the fog plate around the words: the text's coverage, spread out and flattened
  function buildHalo(img, tw, th, size) {
    const f = 4, hw = Math.ceil(tw / f), hh = Math.ceil(th / f);
    let a = new Float32Array(hw * hh), b = new Float32Array(hw * hh);
    for (let y = 0; y < th; y += 2) for (let x = 0; x < tw; x += 2) {
      const v = img[(y * tw + x) * 4 + 3] / 255, j = ((y / f) | 0) * hw + ((x / f) | 0);
      if (v > a[j]) a[j] = v;
    }
    const r = Math.max(2, Math.round((size * 0.3) / f));
    const pass = (src, dst, horiz) => {
      const n = horiz ? hw : hh, m = horiz ? hh : hw;
      for (let o = 0; o < m; o++) {
        let acc = 0;
        const at = (i) => (horiz ? o * hw + i : i * hw + o);
        for (let i = -r; i <= r; i++) acc += src[at(Math.min(n - 1, Math.max(0, i)))];
        for (let i = 0; i < n; i++) {
          dst[at(i)] = acc / (2 * r + 1);
          acc += src[at(Math.min(n - 1, i + r + 1))] - src[at(Math.max(0, i - r))];
        }
      }
    };
    for (let k = 0; k < 2; k++) { pass(a, b, true); pass(b, a, false); }
    const out = new Uint8Array(hw * hh);
    for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
      const v = Math.min(1, a[y * hw + x] * 5);
      out[(hh - 1 - y) * hw + x] = Math.round(v * v * (3 - 2 * v) * 255);
    }
    gl.bindTexture(gl.TEXTURE_2D, haloTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, hw, hh, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, out);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /* ---------- an older message, written on this glass some other night.
     it can't be seen until you breathe on it (double-click). ---------- */
  function buildSecret() {
    const txt = U.fill((U.C.glass || {}).secret || '');
    if (!txt) return;
    const tw = fbo.maskA.w, th = fbo.maskA.h;
    const cv = document.createElement('canvas');
    cv.width = tw; cv.height = th;
    const c = cv.getContext('2d');
    const size = Math.min(th * 0.15, tw * 0.09);
    c.font = `${size}px XHand, XKai, 'Kaiti SC', KaiTi, serif`;
    const w = c.measureText(txt).width;
    const cx = tw * 0.5, cy = th * (1 - secretAt[1]);
    c.translate(cx, cy); c.rotate(0.04);
    c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineWidth = size * 0.035; c.lineJoin = 'round';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeText(txt, -size * 0.45, 0);
    c.fillText(txt, -size * 0.45, 0);
    // and a small heart after it, drawn the way a finger would
    const hx = w / 2 + size * 0.25, hs = size * 0.36;
    c.lineWidth = size * 0.08; c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = (i / 60) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      c[i ? 'lineTo' : 'moveTo'](hx + (x / 17) * hs, -(y / 17) * hs);
    }
    c.stroke();
    secretAt[0] = (cx - size * 0.2) / tw;
    gl.bindTexture(gl.TEXTURE_2D, secretTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /* ---------- drops ---------- */
  function spawnDrop(x, y, r, hold) {
    if (drops.length >= MAX_DROPS) drops.shift();
    drops.push({ x, y, px: x, py: y, r, vy: 0, hold: hold == null ? U.rand(0.4, 2.2) : hold, a: 0, life: 0, dx: U.rand(-1, 1) * 0.004 });
  }
  function updateDrops(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.px = d.x; d.py = d.y;
      d.life += dt;
      d.a = Math.min(1, d.a + dt * 3);
      if (d.hold > 0) { d.hold -= dt; d.r = Math.min(d.r * (1 + dt * 0.08), 0.0085); continue; }
      // stop-and-go, the way water actually runs down glass
      // each time it starts again it picks a slightly different way down
      if (Math.random() < dt * 0.8) { d.hold = U.rand(0.25, 1.6); d.dx = U.rand(-1, 1) * 0.004; }
      d.vy = U.damp(d.vy, 0.025 + d.r * 6, 2.5, dt);
      d.y -= d.vy * dt;
      d.x += d.dx * dt / asp;
      d.r *= 1 - dt * 0.13;           // it leaves itself behind as it runs
      if (d.y < -0.04 || d.r < 0.0024) drops.splice(i, 1);
    }
  }

  /* ---------- interaction ---------- */
  function toUv(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return [(cx - r.left) / r.width, 1 - (cy - r.top) / r.height];
  }
  let lastTap = null;
  function onDown(e) {
    const [x, y] = toUv(e.clientX, e.clientY); last.x = x; last.y = y;
    if (e.pointerType !== 'touch') return;
    const now = performance.now();
    if (lastTap && now - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) { lastTap = null; onBreath(e); }
    else lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
  let lastBreath = 0;
  function onBreath(e) {
    const now = performance.now();
    if (now - lastBreath < 600) return;          // two taps and a dblclick for the same breath
    lastBreath = now;
    const [x, y] = toUv(e.clientX, e.clientY);
    breathP = [x, y]; breath = 1;
    breathed++;
    window.AudioFX && AudioFX.breath();
    if (breathed >= 2) U.emit('glass-breathed');
  }

  function heartPath(cx, cy, s) {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      pts.push([cx + (x / 17) * s / asp, cy + (y / 17) * s]);
    }
    return pts;
  }
  function drawGhostHeart() {
    const side = Math.random() < 0.5 ? U.rand(0.12, 0.26) : U.rand(0.74, 0.88);
    const pts = heartPath(side, U.rand(0.72, 0.82), U.rand(0.055, 0.075));
    ghostQueue = pts;
    heartCount++;
  }

  /* ---------- frame ---------- */
  function tick(dt, now) {
    if (!running || lost) return;
    const t = now - timeStart;
    fade = Math.min(1, fade + dt / 2.4);
    // the words are only written once she is here (after the opening, see gate.js)
    if (!Glass.wait && t > 1.3 && textStart === Infinity && textReady) textStart = t;
    let writing = 0;
    if (textStart !== Infinity) {
      const k = U.clamp((t - textStart) / 4.6, 0, 1);
      textP = -0.03 + U.ease.inOutSine(k) * 1.08;
      // a fingertip on cold glass
      if (k > 0.02 && k < 0.97) writing = 0.28 + 0.22 * Math.abs(Math.sin(t * 7.3)) * (0.6 + 0.4 * Math.sin(t * 2.1));
      // drops gather under freshly written strokes
      if (k > 0 && k < 1 && Math.random() < dt * 1.5 && textPts.length) {
        const cands = textPts.filter((p) => p.o < textP - 0.02 && p.o > textP - 0.25);
        if (cands.length) { const p = U.pick(cands); spawnDrop(p.x, p.y - 0.004, U.rand(0.0035, 0.0065), U.rand(0.6, 3.5)); }
      }
    }

    // the user's finger
    const P = U.pointer;
    const [ux, uy] = toUv(P.x, P.y);
    const rect = canvas.getBoundingClientRect();
    const inside = P.active && P.x >= rect.left && P.x <= rect.right && P.y >= rect.top && P.y <= rect.bottom && !document.body.classList.contains('is-ui-hover');
    const R = P.down ? 0.085 : 0.048;
    if (inside) {
      if (last.x < 0) { last.x = ux; last.y = uy; }
      const dx = (ux - last.x) * asp, dy = uy - last.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.0004 || P.down) {
        brush = [last.x, last.y, ux, uy, R];
        wipedTotal += len;
        if (Math.random() < Math.min(0.5, len * 2.2)) spawnDrop(ux + U.rand(-0.6, 0.6) * R / asp, uy - R * 0.85, U.rand(0.003, 0.0058));
        window.AudioFX && AudioFX.wipe(Math.max(writing, Math.min(1, len / dt / 1.6)));
      } else { brush = null; window.AudioFX && AudioFX.wipe(writing); }
      last.x = ux; last.y = uy;
    } else { brush = null; last.x = -1; window.AudioFX && AudioFX.wipe(writing); }

    // the ghost finger draws little hearts when you stop playing for a while
    const idle = (performance.now() - P.lastMove) / 1000;
    if (textP > 1 && idle > 7 && t - lastIdleHeart > 13 && heartCount < 4 && !ghostQueue.length) {
      lastIdleHeart = t;
      if (heartCount >= 1 && !ghostBreathed && !breathed && (U.C.glass || {}).secret) {
        // somebody breathes on the glass, and a word nobody wiped shows through
        ghostBreathed = true;
        breathP = [secretAt[0] + U.rand(-0.06, 0.02), secretAt[1] + 0.01]; breath = 1;
        window.AudioFX && AudioFX.breath();
        U.emit('glass-ghost-breath');
      } else drawGhostHeart();
    }
    ghost = null;
    if (ghostQueue.length > 1) {
      const n = Math.max(1, Math.round(dt * 46));
      const a = ghostQueue[0];
      const b = ghostQueue[Math.min(n, ghostQueue.length - 1)];
      ghost = [a[0], a[1], b[0], b[1], 0.016];
      ghostQueue.splice(0, n);
      if (Math.random() < 0.07) spawnDrop(b[0], b[1] - 0.01, U.rand(0.0028, 0.0045));
    } else ghostQueue = [];

    updateDrops(dt);
    breath = Math.max(0, breath - dt * 2.2);

    // adaptive quality — measured in real time, not the clamped dt
    const nowMs = performance.now();
    const real = Glass._lastMs ? (nowMs - Glass._lastMs) / 1000 : 0.016;
    Glass._lastMs = nowMs;
    frameTimes.push(real);
    // (one very long frame is the page coming back from the background, not a slow phone)
    if (real > 0.6) frameTimes = [];
    else if (real > 0.15 && frameTimes.length > 2 && pixelRatio > 0.2) { frameTimes = []; pixelRatio *= 0.6; resize(); buildText(); }
    else if (frameTimes.length > 60) {
      const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
      frameTimes = [];
      if (avg > 0.024 && pixelRatio > 0.3) { pixelRatio *= 0.8; resize(); buildText(); }
    }
    render(dt, now);
  }

  function render(dt, now) {
    const P = U.pointer;
    const par = [(P.x / innerWidth - 0.5) * -1, (P.y / innerHeight - 0.5)];
    Glass._par = Glass._par || [0, 0];
    Glass._par[0] = U.damp(Glass._par[0], par[0], 2.5, dt);
    Glass._par[1] = U.damp(Glass._par[1], par[1], 2.5, dt);

    // 1. outside world
    let p = progs.scene;
    gl.useProgram(p.p);
    gl.uniform2f(p.u.uRes, fbo.scene.w, fbo.scene.h);
    gl.uniform1f(p.u.uTime, now);
    gl.uniform2f(p.u.uPar, Glass._par[0], Glass._par[1]);
    draw(p, fbo.scene);
    // 2. blur for the fog
    p = progs.blur;
    gl.useProgram(p.p);
    bindTex(p, 'uTex', fbo.scene.t, 0);
    gl.uniform2f(p.u.uDir, 1 / fbo.scene.w * 2, 0);
    draw(p, fbo.blurA);
    for (let i = 0; i < 3; i++) {
      bindTex(p, 'uTex', fbo.blurA.t, 0);
      gl.uniform2f(p.u.uDir, 0, (1.4 + i) / fbo.blurA.h);
      draw(p, fbo.blurB);
      bindTex(p, 'uTex', fbo.blurB.t, 0);
      gl.uniform2f(p.u.uDir, (1.4 + i) / fbo.blurA.w, 0);
      draw(p, fbo.blurA);
    }
    // 3. condensation
    p = progs.mask;
    gl.useProgram(p.p);
    bindTex(p, 'uPrev', fbo.maskA.t, 0);
    bindTex(p, 'uText', textTex, 1);
    bindTex(p, 'uSecret', secretTex, 2);
    bindTex(p, 'uHalo', haloTex, 3);
    gl.uniform1f(p.u.uAsp, asp);
    gl.uniform1f(p.u.uDt, dt);
    gl.uniform1f(p.u.uTime, now);
    gl.uniform1f(p.u.uRefog, 0.075);
    gl.uniform1f(p.u.uTextP, textP);
    gl.uniform1f(p.u.uInit, init);
    init = 0;
    if (brush) { gl.uniform4f(p.u.uBrush, brush[0], brush[1], brush[2], brush[3]); gl.uniform1f(p.u.uBrushR, brush[4]); }
    else gl.uniform1f(p.u.uBrushR, 0);
    if (ghost) { gl.uniform4f(p.u.uGhost, ghost[0], ghost[1], ghost[2], ghost[3]); gl.uniform1f(p.u.uGhostR, ghost[4]); }
    else gl.uniform1f(p.u.uGhostR, 0);
    gl.uniform3f(p.u.uBreath, breathP[0], breathP[1], breath > 0 ? 0.16 * breath + 0.05 : 0);
    const seg = new Float32Array(MAX_DROPS * 4), rad = new Float32Array(MAX_DROPS);
    drops.forEach((d, i) => { seg.set([d.px, d.py + d.r * 0.4, d.x, d.y], i * 4); rad[i] = d.hold > 0 ? 0 : d.r; });
    gl.uniform4fv(p.u.uDropSeg, seg);
    gl.uniform1fv(p.u.uDropR, rad);
    draw(p, fbo.maskB);
    const tmp = fbo.maskA; fbo.maskA = fbo.maskB; fbo.maskB = tmp;
    // 4. composite
    p = progs.final;
    gl.useProgram(p.p);
    bindTex(p, 'uScene', fbo.scene.t, 0);
    bindTex(p, 'uBlur', fbo.blurA.t, 1);
    bindTex(p, 'uMask', fbo.maskA.t, 2);
    gl.uniform2f(p.u.uRes, W, H);
    gl.uniform2f(p.u.uMaskRes, fbo.maskA.w, fbo.maskA.h);
    gl.uniform1f(p.u.uTime, now);
    gl.uniform1f(p.u.uFade, U.ease.inOutSine(fade));
    gl.uniform1f(p.u.uClear, clear);
    const dd = new Float32Array(MAX_DROPS * 4);
    drops.forEach((d, i) => dd.set([d.x, d.y, d.r, d.a], i * 4));
    gl.uniform4fv(p.u.uDrops, dd);
    draw(p, null);
  }

  Glass.enter = function () {
    if (!gl) return;
    if (!running) { running = true; if (!timeStart) timeStart = U.time; U.loop.add(tick, true); }
    if (clear > 0) U.tween({ dur: 1.6, update: (k) => (clear = 1 - k) });
    if (!textReady) {
      const fontsReady = document.fonts ? Promise.race([document.fonts.load('80px XScript'), U.wait(2.5)]).then(() => Promise.race([document.fonts.load('40px XHand', U.fill((U.C.glass || {}).line2 || '')), U.wait(1.5)])) : Promise.resolve();
      fontsReady.then(buildText);
    }
  };
  Glass.leave = function () {
    if (!gl) return;
    U.tween({ dur: 0.9, update: (k) => (clear = k) });
    setTimeout(() => { if (Glass._leaving) { running = false; U.loop.remove(tick); window.AudioFX && AudioFX.wipe(0); } }, 1300);
    Glass._leaving = true;
  };
  Glass.resume = function () { Glass._leaving = false; };
  // the opening has been dismissed: start writing a moment from now
  Glass.wait = false;
  Glass.begin = function () { if (!Glass.wait) return; Glass.wait = false; timeStart = U.time - 0.4; };
  Glass.wiped = () => wipedTotal;
})();
