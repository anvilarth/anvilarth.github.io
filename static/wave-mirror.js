(() => {
  const wrap = document.querySelector('.hero-mirror');
  const canvas = document.getElementById('wave-mirror');
  if (!wrap || !canvas) return;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) {
    wrap.classList.add('is-fallback');
    return;
  }

  const VOL_W = 240;
  const VOL_H = 300;
  const VOL_D = 120;
  const WAVE_W = 120;
  const WAVE_H = 150;

  const camBtn = document.getElementById('mirror-cam');
  const labelEl = document.getElementById('mirror-label');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const state = {
    camActive: false,
    writeHead: 0,
    filledSlices: 0,
    t: 0,
    lastWrite: -1000,
    px: 0.5,
    py: 0.5,
    impulse: 0,
    pointerDown: false,
    visible: true,
    dark: 0,
    targetDark: 0,
    vidW: 640,
    vidH: 480
  };

  function readDark() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark') return 1;
    if (attr === 'light') return 0;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 1 : 0;
  }
  state.dark = state.targetDark = readDark();
  const themeObs = new MutationObserver(() => {
    state.targetDark = readDark();
    if (!state.camActive) prefillDemo();
  });
  themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    state.targetDark = readDark();
    if (!state.camActive) prefillDemo();
  });

  const QUAD_VS = `#version 300 es
  out vec2 vUv;
  void main() {
    vUv = vec2((gl_VertexID & 1) << 1, gl_VertexID & 2);
    gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const DEMO_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform float uTime;
  uniform vec2 uPtr;
  uniform float uDark;

  float sdSeg(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
    return length(pa - ba * h);
  }

  vec2 curvePt(float s, float t, vec2 ptr) {
    float a = s * 6.2831853;
    vec2 q = vec2(
      sin(a + t * 0.52) * 0.29 + cos(a * 2.0 - t * 0.35) * 0.09,
      cos(a * 1.5 - t * 0.41) * 0.35 + sin(a - t * 0.62) * 0.10
    );
    return mix(q, ptr * 0.40 + q * 0.70, 0.22);
  }

  void main() {
    vec2 p = (vUv - 0.5) * vec2(0.8, 1.0);
    vec2 ptr = (uPtr - 0.5) * vec2(0.8, 1.0);
    float t = uTime;

    float dRib = 1e5;
    float sBest = 0.0;
    vec2 prev = curvePt(0.0, t, ptr);
    for (int i = 1; i <= 16; i++) {
      float s = float(i) / 16.0;
      vec2 cur = curvePt(s, t, ptr);
      float d = sdSeg(p, prev, cur);
      if (d < dRib) {
        dRib = d;
        sBest = s;
      }
      prev = cur;
    }

    float core = exp(-dRib * 30.0);
    float silk = exp(-dRib * 8.2);
    float aura = exp(-dRib * 2.8);

    vec2 orbA = curvePt(fract(t * 0.09), t, ptr);
    vec2 orbB = curvePt(fract(t * 0.09 + 0.5), t, ptr);
    float haloA = exp(-length(p - orbA) * 9.0);
    float haloB = exp(-length(p - orbB) * 11.0);

    float ringR = 0.18 + 0.045 * sin(t * 0.72);
    float dRing = abs(length(p - vec2(sin(t * 0.29) * 0.11, cos(t * 0.24) * 0.13)) - ringR);
    float ring = exp(-dRing * 28.0);

    vec3 paperBg = mix(vec3(0.976, 0.961, 0.933), vec3(0.941, 0.910, 0.863), clamp(length(p) * 1.4, 0.0, 1.0));
    vec3 lTerra = vec3(0.643, 0.282, 0.157);
    vec3 lPeach = vec3(0.902, 0.635, 0.431);
    vec3 lBlush = vec3(0.918, 0.678, 0.608);
    vec3 lTeal = vec3(0.247, 0.435, 0.416);
    vec3 lInk = vec3(0.145, 0.118, 0.094);
    vec3 lRibCol = mix(lTerra, lPeach, 0.5 + 0.5 * sin(sBest * 6.28318 + t * 0.52));
    lRibCol = mix(lRibCol, lTeal, 0.34 * smoothstep(0.35, 0.95, sin(sBest * 3.14159 - t * 0.34)));
    vec3 lightCol = paperBg;
    lightCol = mix(lightCol, lBlush, clamp(aura * 0.36, 0.0, 1.0));
    lightCol = mix(lightCol, lRibCol, clamp(silk * 0.76, 0.0, 1.0));
    lightCol = mix(lightCol, lInk, clamp(core * 0.58, 0.0, 1.0));
    lightCol = mix(lightCol, lTerra, clamp(haloA * 0.62, 0.0, 1.0));
    lightCol = mix(lightCol, lTeal, clamp(haloB * 0.52, 0.0, 1.0));
    lightCol = mix(lightCol, lTerra, clamp(ring * 0.42, 0.0, 1.0));

    vec3 darkBg = mix(vec3(0.122, 0.100, 0.078), vec3(0.086, 0.074, 0.059), clamp(length(p) * 1.45, 0.0, 1.0));
    vec3 dIvory = vec3(0.925, 0.878, 0.796);
    vec3 dAmber = vec3(0.898, 0.569, 0.322);
    vec3 dTerra = vec3(0.792, 0.353, 0.196);
    vec3 dTeal = vec3(0.294, 0.510, 0.482);
    vec3 dRibCol = mix(dTerra, dAmber, 0.5 + 0.5 * sin(sBest * 6.28318 + t * 0.52));
    dRibCol = mix(dRibCol, dTeal, 0.30 * smoothstep(0.35, 0.95, sin(sBest * 3.14159 - t * 0.34)));
    vec3 darkCol = darkBg
      + dRibCol * (silk * 0.52 + aura * 0.16)
      + dIvory * core * 0.56
      + mix(dIvory, dAmber, 0.45) * haloA * 0.46
      + dTeal * haloB * 0.42
      + mix(dAmber, dTerra, 0.4) * ring * 0.38;
    darkCol = darkCol / (1.0 + max(darkCol - 0.72, 0.0) * 1.1);

    vec3 col = mix(lightCol, clamp(darkCol, 0.0, 1.0), uDark);
    fragColor = vec4(col, 1.0);
  }`;

  const CAM_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform sampler2D uCam;
  uniform float uVidAsp;
  void main() {
    float volAsp = 0.8;
    vec2 s = vUv - 0.5;
    if (uVidAsp > volAsp) {
      s.x *= volAsp / uVidAsp;
    } else {
      s.y *= uVidAsp / volAsp;
    }
    vec2 uv = vec2(0.5 - s.x, 0.5 - s.y);
    fragColor = vec4(texture(uCam, clamp(uv, 0.0, 1.0)).rgb, 1.0);
  }`;

  const WAVE_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  out vec4 fragColor;
  uniform sampler2D uState;
  uniform vec2 uTexel;
  uniform vec2 uDrop;
  uniform float uImpulse;

  float dec(vec2 rg) {
    return ((floor(rg.x * 255.0 + 0.5) + rg.y * (255.0 / 256.0)) / 256.0) * 2.0 - 1.0;
  }
  vec2 enc(float h) {
    float v = clamp(h * 0.5 + 0.5, 0.0, 0.99998) * 256.0;
    float hi = floor(v);
    float lo = (v - hi) * (256.0 / 255.0);
    return vec2(hi / 255.0, clamp(lo, 0.0, 1.0));
  }

  void main() {
    vec4 cur = texture(uState, vUv);
    float h = dec(cur.rg);
    float hp = dec(cur.ba);
    float hL = dec(texture(uState, vUv - vec2(uTexel.x, 0.0)).rg);
    float hR = dec(texture(uState, vUv + vec2(uTexel.x, 0.0)).rg);
    float hD = dec(texture(uState, vUv - vec2(0.0, uTexel.y)).rg);
    float hU = dec(texture(uState, vUv + vec2(0.0, uTexel.y)).rg);

    float lap = (hL + hR + hD + hU - 4.0 * h);
    float nextH = (2.0 * h - hp + 0.24 * lap) * 0.988;

    if (uImpulse > 0.001) {
      float d = length((vUv - uDrop) * vec2(0.8, 1.0));
      nextH += exp(-d * d * 140.0) * uImpulse * 0.52;
    }

    float edge = smoothstep(0.0, 0.08, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
    nextH *= mix(0.86, 1.0, edge);
    nextH = clamp(nextH, -0.98, 0.98);
    fragColor = vec4(enc(nextH), enc(h));
  }`;

  const DISPLAY_FS = `#version 300 es
  precision highp float;
  precision highp sampler3D;
  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler3D uVol;
  uniform sampler2D uWave;
  uniform vec2 uWaveTexel;
  uniform float uHead;
  uniform float uDepth;
  uniform float uFilled;
  uniform float uDark;
  uniform float uCam;

  float dec(vec2 rg) {
    return ((floor(rg.x * 255.0 + 0.5) + rg.y * (255.0 / 256.0)) / 256.0) * 2.0 - 1.0;
  }

  float sampleWave(vec2 uv) {
    vec2 p = uv / uWaveTexel - 0.5;
    vec2 f = fract(p);
    vec2 base = (floor(p) + 0.5) * uWaveTexel;
    float a = dec(texture(uWave, base).rg);
    float b = dec(texture(uWave, base + vec2(uWaveTexel.x, 0.0)).rg);
    float c = dec(texture(uWave, base + vec2(0.0, uWaveTexel.y)).rg);
    float d = dec(texture(uWave, base + uWaveTexel).rg);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  vec3 sampleLag(vec2 uv, float lag01) {
    float maxSpan = max(0.0, uFilled - 1.5);
    float idx = uHead - 0.5 - clamp(lag01, 0.0, 1.0) * maxSpan;
    float z = fract((idx + uDepth) / uDepth);
    return texture(uVol, vec3(uv, z)).rgb;
  }

  void main() {
    float h = sampleWave(vUv);
    float hL = sampleWave(vUv - vec2(uWaveTexel.x * 1.5, 0.0));
    float hR = sampleWave(vUv + vec2(uWaveTexel.x * 1.5, 0.0));
    float hD = sampleWave(vUv - vec2(0.0, uWaveTexel.y * 1.5));
    float hU = sampleWave(vUv + vec2(0.0, uWaveTexel.y * 1.5));
    vec2 grad = vec2(hR - hL, hU - hD) * 0.5;

    float eps = 0.0018;
    float sm = sqrt(h * h + eps);
    float mag = sm - sqrt(eps);
    float trough = 0.5 * (sm - h);
    float lag = clamp(mag * 1.35 + trough * 0.35, 0.0, 1.0);

    vec2 refractUv = clamp(vUv + grad * 0.032, 0.002, 0.998);
    vec3 col = sampleLag(refractUv, lag);
    vec3 prev = sampleLag(refractUv, min(1.0, lag + 0.06));
    float crest = clamp(length(grad) * 6.0, 0.0, 1.0);
    float motion = length(col - prev);

    vec3 lightAccent = vec3(0.643, 0.282, 0.157);
    vec3 lightSheen = vec3(1.0, 0.976, 0.933);
    vec3 darkAccent = vec3(0.878, 0.478, 0.306);
    if (uDark > 0.5 || uCam > 0.5) {
      col = mix(col, col * vec3(1.02, 0.96, 0.90) + darkAccent * 0.12, lag * 0.24);
      col += mix(darkAccent, vec3(0.95, 0.89, 0.79), 0.32) * crest * (0.14 + motion * 0.36);
      col = col / (1.0 + max(col - 0.84, 0.0) * 1.3);
    } else {
      col = mix(col, lightAccent, crest * (0.14 + motion * 0.24));
      col = mix(col, lightSheen, crest * 0.22);
    }

    float vig = smoothstep(1.08, 0.28, length((vUv - 0.5) * vec2(1.04, 1.0)));
    vec3 edgeTint = mix(vec3(0.955, 0.933, 0.895), vec3(0.086, 0.074, 0.059), uDark);
    col = mix(mix(col, edgeTint, 0.16), col, vig);
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }`;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  }
  function makeProg(fsSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, QUAD_VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  const demoProg = makeProg(DEMO_FS);
  const camProg = makeProg(CAM_FS);
  const waveProg = makeProg(WAVE_FS);
  const dispProg = makeProg(DISPLAY_FS);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  function createTex2D(w, h, data, filter) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return tex;
  }
  function createFBO(tex) {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return fb;
  }

  const volTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D, volTex);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.REPEAT);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, VOL_W, VOL_H, VOL_D, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  const sliceTex = createTex2D(VOL_W, VOL_H, null, gl.LINEAR);
  const sliceFBO = createFBO(sliceTex);
  const camTex = createTex2D(2, 2, new Uint8Array([24, 20, 16, 255, 24, 20, 16, 255, 24, 20, 16, 255, 24, 20, 16, 255]), gl.LINEAR);

  const waveInit = new Uint8Array(WAVE_W * WAVE_H * 4);
  for (let i = 0; i < waveInit.length; i += 4) {
    waveInit[i] = 128;
    waveInit[i + 1] = 0;
    waveInit[i + 2] = 128;
    waveInit[i + 3] = 0;
  }
  const waveTex = [createTex2D(WAVE_W, WAVE_H, waveInit, gl.NEAREST), createTex2D(WAVE_W, WAVE_H, waveInit, gl.NEAREST)];
  const waveFBO = [createFBO(waveTex[0]), createFBO(waveTex[1])];
  let waveIdx = 0;

  function clearWave() {
    for (let i = 0; i < 2; i++) {
      gl.bindTexture(gl.TEXTURE_2D, waveTex[i]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WAVE_W, WAVE_H, gl.RGBA, gl.UNSIGNED_BYTE, waveInit);
    }
    waveIdx = 0;
    state.impulse = 0;
  }

  let videoEl = null;
  let mediaStream = null;

  function stopCamera() {
    if (mediaStream) {
      mediaStream.getTracks().forEach((tr) => tr.stop());
      mediaStream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
      videoEl = null;
    }
    state.camActive = false;
    wrap.classList.remove('is-live');
    if (camBtn) {
      camBtn.setAttribute('aria-pressed', 'false');
      camBtn.lastElementChild.textContent = 'Camera';
    }
    if (labelEl) labelEl.textContent = 'Wave mirror';
    prefillDemo();
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false
      });
      mediaStream = stream;
      videoEl = document.createElement('video');
      videoEl.playsInline = true;
      videoEl.muted = true;
      videoEl.srcObject = stream;
      await videoEl.play();
      state.vidW = videoEl.videoWidth || 640;
      state.vidH = videoEl.videoHeight || 480;
      state.camActive = true;
      state.filledSlices = 0;
      state.lastWrite = -1000;
      clearWave();
      wrap.classList.add('is-live');
      if (camBtn) {
        camBtn.setAttribute('aria-pressed', 'true');
        camBtn.lastElementChild.textContent = 'Live';
      }
      if (labelEl) labelEl.textContent = '4s wave mirror';
      state.px = 0.5;
      state.py = 0.5;
      state.impulse = 0.85;
      stepIngest(performance.now());
      drawDisplay();
    } catch {
      if (labelEl) labelEl.textContent = 'Camera blocked';
      setTimeout(() => { if (!state.camActive && labelEl) labelEl.textContent = 'Wave mirror'; }, 2200);
    }
  }

  if (camBtn) {
    camBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.camActive ? stopCamera() : startCamera();
    });
  }

  function pointerUV(e) {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / Math.max(1, r.height)))
    ];
  }
  canvas.addEventListener('pointerdown', (e) => {
    const [x, y] = pointerUV(e);
    state.pointerDown = true;
    state.px = x;
    state.py = y;
    state.impulse = 1.0;
    if (reducedMotion.matches) renderOnce(performance.now());
  });
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = pointerUV(e);
    if (state.pointerDown || Math.hypot(x - state.px, y - state.py) > 0.025) {
      state.px = x;
      state.py = y;
      state.impulse = Math.max(state.impulse, state.pointerDown ? 0.92 : 0.42);
    }
  });
  const endPtr = () => { state.pointerDown = false; };
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function stepIngest(nowMs) {
    if (nowMs - state.lastWrite < 33) return;
    if (state.camActive && (!videoEl || videoEl.readyState < 2)) return;
    state.lastWrite = nowMs;
    gl.viewport(0, 0, VOL_W, VOL_H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sliceFBO);
    if (state.camActive) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, camTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoEl);
      gl.useProgram(camProg);
      gl.uniform1i(gl.getUniformLocation(camProg, 'uCam'), 0);
      gl.uniform1f(gl.getUniformLocation(camProg, 'uVidAsp'), state.vidW / Math.max(1, state.vidH));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      gl.useProgram(demoProg);
      gl.uniform1f(gl.getUniformLocation(demoProg, 'uTime'), state.t);
      gl.uniform2f(gl.getUniformLocation(demoProg, 'uPtr'), state.px, state.py);
      gl.uniform1f(gl.getUniformLocation(demoProg, 'uDark'), state.dark);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindTexture(gl.TEXTURE_3D, volTex);
    gl.copyTexSubImage3D(gl.TEXTURE_3D, 0, 0, 0, state.writeHead, 0, 0, VOL_W, VOL_H);
    state.writeHead = (state.writeHead + 1) % VOL_D;
    state.filledSlices = Math.min(VOL_D, state.filledSlices + 1);
  }

  function stepWave() {
    const nextW = 1 - waveIdx;
    gl.viewport(0, 0, WAVE_W, WAVE_H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, waveFBO[nextW]);
    gl.useProgram(waveProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, waveTex[waveIdx]);
    gl.uniform1i(gl.getUniformLocation(waveProg, 'uState'), 0);
    gl.uniform2f(gl.getUniformLocation(waveProg, 'uTexel'), 1 / WAVE_W, 1 / WAVE_H);
    gl.uniform2f(gl.getUniformLocation(waveProg, 'uDrop'), state.px, state.py);
    gl.uniform1f(gl.getUniformLocation(waveProg, 'uImpulse'), state.impulse);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    waveIdx = nextW;
    state.impulse *= 0.48;
    if (state.impulse < 0.005) state.impulse = 0;
  }

  function drawDisplay() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(dispProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, volTex);
    gl.uniform1i(gl.getUniformLocation(dispProg, 'uVol'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, waveTex[waveIdx]);
    gl.uniform1i(gl.getUniformLocation(dispProg, 'uWave'), 1);
    gl.uniform2f(gl.getUniformLocation(dispProg, 'uWaveTexel'), 1 / WAVE_W, 1 / WAVE_H);
    gl.uniform1f(gl.getUniformLocation(dispProg, 'uHead'), state.writeHead);
    gl.uniform1f(gl.getUniformLocation(dispProg, 'uDepth'), VOL_D);
    gl.uniform1f(gl.getUniformLocation(dispProg, 'uFilled'), Math.max(1, state.filledSlices));
    gl.uniform1f(gl.getUniformLocation(dispProg, 'uDark'), state.dark);
    gl.uniform1f(gl.getUniformLocation(dispProg, 'uCam'), state.camActive ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function prefillDemo() {
    state.dark = state.targetDark;
    state.writeHead = 0;
    state.filledSlices = 0;
    const baseT = state.t;
    for (let i = 0; i < VOL_D; i++) {
      state.t = baseT + i * 0.033;
      state.lastWrite = -1000;
      stepIngest(0);
    }
    clearWave();
    state.px = 0.44;
    state.py = 0.56;
    state.impulse = 0.85;
    for (let i = 0; i < 16; i++) stepWave();
    state.px = 0.62;
    state.py = 0.39;
    state.impulse = 0.72;
    for (let i = 0; i < 10; i++) stepWave();
    drawDisplay();
  }
  prefillDemo();

  function renderOnce(nowMs) {
    stepIngest(nowMs);
    stepWave();
    drawDisplay();
  }

  const io = new IntersectionObserver((entries) => {
    state.visible = entries[0] ? entries[0].isIntersecting : true;
  }, { threshold: 0.02 });
  io.observe(wrap);

  let prevMs = performance.now();
  function frame(nowMs) {
    requestAnimationFrame(frame);
    if (!state.visible || document.hidden || reducedMotion.matches) return;
    const dt = Math.min(0.05, (nowMs - prevMs) * 0.001);
    prevMs = nowMs;
    state.t += dt;
    state.dark += (state.targetDark - state.dark) * Math.min(1, dt * 8);
    if (!state.camActive && Math.sin(state.t * 1.15) > 0.992 && state.impulse === 0) {
      state.px = 0.5 + Math.cos(state.t * 0.63) * 0.22;
      state.py = 0.5 + Math.sin(state.t * 0.81) * 0.20;
      state.impulse = 0.55;
    }
    renderOnce(nowMs);
  }
  requestAnimationFrame(frame);
})();
