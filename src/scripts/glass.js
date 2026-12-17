/*!
 * Liquid glass lettering for AuditWeb.
 * The paint that follows the pointer is ported from Fluid Type by ReactHive (https://reacthive.dev/components/fluid-type).
 *
 * MIT License. Copyright (c) 2026 ReactHive (https://reacthive.dev)
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
 * permit persons to whom the Software is furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all copies or substantial portions of
 * the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
 * THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
 * TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

// How it works: the browser draws the letters itself, in white on near-black, over a small canvas that holds nothing but
// soft light. The two layers are multiplied, so the edges are as sharp as normal text while the canvas stays cheap.
const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const head = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
`;

const BLUR = `${head}
uniform sampler2D uTexture; uniform vec2 uDelta;
void main() {
  vec4 c = texture(uTexture, vUv) * 0.1633;
  vec2 d = uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.1531; d += uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.12245; d += uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.0918; d += uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.051;
  o = c;
}`;

const PAINT = `${head}
uniform sampler2D uLow, uPrev;
uniform vec2 uTexel;
uniform vec4 uFrom, uTo; // xy: pixels, z: radius, w: weight
uniform float uPush, uFloor;
uniform vec3 uFade; // velocity, weight 1, weight 2
uniform vec2 uVel;
vec2 segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}
void main() {
  vec2 s = segment(gl_FragCoord.xy, uFrom.xy, uTo.xy);
  vec2 rw = mix(uFrom.zw, uTo.zw, s.y);
  float d = (1.0 - smoothstep(-0.01, max(rw.x, 1e-4), s.x)) * step(1e-4, rw.x);
  vec2 push = (0.5 - texture(uLow, vUv).xy) * uPush;
  vec4 data = texture(uPrev, vUv + push * uTexel);
  data.xy -= 0.5;
  vec4 delta = (uFade.xxyz - 1.0) * data;
  delta += vec4(uVel * d, rw.yy * d);
  delta.zw = sign(delta.zw) * max(vec2(uFloor), abs(delta.zw));
  data += delta;
  data.xy += 0.5;
  o = clamp(data, 0.0, 1.0);
}`;

const LIGHT = `${head}
uniform sampler2D uShape, uWide, uTrail;
uniform vec2 uSize;   // the box, in letter heights
uniform vec2 uTexel;  // one pixel of the shape
uniform float uBevel; // how wide the rounded edge is, in those pixels
uniform float uTime, uFront, uSides;

// Folds of light, like silk or poured glass: each one swells slowly from dark to bright, then turns over and drops away.
// x: how bright, y: the turn of the fold, where a little warm light catches.
vec2 folds(vec2 p) {
  vec2 q = p + 0.3 * sin(p.yx * vec2(1.6, 1.3) + vec2(uTime * 0.22, -uTime * 0.17));
  q += 0.12 * sin(q.yx * 3.1 - uTime * 0.14);
  float s = fract(q.x * 0.72 + q.y * 0.52 + 0.2 * sin(q.y * 2.1 - q.x * 0.8 + uTime * 0.08));
  return vec2(pow(smoothstep(0.0, 0.8, s), 1.5) * (1.0 - smoothstep(0.8, 1.0, s)), smoothstep(0.77, 0.9, s) * (1.0 - smoothstep(0.9, 1.0, s)));
}
vec3 silver(float x) {
  vec3 c = mix(vec3(0.12, 0.18, 0.235), vec3(0.4, 0.53, 0.62), smoothstep(0.0, 0.42, x));
  c = mix(c, vec3(0.78, 0.87, 0.92), smoothstep(0.3, 0.75, x));
  return mix(c, vec3(1.0), smoothstep(0.68, 1.0, x));
}
vec3 cyan(float x) {
  vec3 c = mix(vec3(0.015, 0.18, 0.43), vec3(0.03, 0.4, 0.88), smoothstep(0.0, 0.36, x));
  c = mix(c, vec3(0.133, 0.827, 0.933), smoothstep(0.24, 0.66, x));
  return mix(c, vec3(0.86, 0.99, 1.0), smoothstep(0.76, 1.0, x));
}
// The flat colours of the small logo: white, pale tick, bracket and "Web".
vec3 flatLogo(float t) {
  vec3 c = mix(vec3(1.0), vec3(0.722, 0.902, 0.902), smoothstep(0.0, 0.3, t));
  c = mix(c, vec3(0.388, 0.835, 0.894), smoothstep(0.3, 0.7, t));
  return mix(c, vec3(0.133, 0.827, 0.933), smoothstep(0.7, 1.0, t));
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 p = vUv * uSize;
  vec4 shape = texture(uShape, vUv), wide = texture(uWide, vUv), trail = texture(uTrail, vUv);
  float inside = smoothstep(0.12, 0.4, shape.r);
  float tone = clamp(mix(wide.g / max(wide.r, 0.02), shape.g / max(shape.r, 0.02), inside), 0.0, 1.0);

  // The letters are rounded like a bead of glass: the slope is steepest at the edge and flat in the middle.
  vec2 slope = vec2(texture(uShape, vUv + vec2(uTexel.x, 0.0)).r - texture(uShape, vUv - vec2(uTexel.x, 0.0)).r,
                    texture(uShape, vUv + vec2(0.0, uTexel.y)).r - texture(uShape, vUv - vec2(0.0, uTexel.y)).r);
  vec2 n = -slope * uBevel * 1.25;
  float edge = min(1.0, length(n));

  // The pointer drags the light along with it, and the folds it leaves behind run warmer.
  vec2 drag = (trail.xy - 0.5) * 2.0;
  float wake = clamp((trail.z + trail.w) * 0.5, 0.0, 1.0);
  vec2 look = p - n * 0.05 - drag * 1.5 + vec2(0.4, -0.3) * wake;
  vec2 f = folds(look);
  // The tick never goes fully dark.
  f.x = mix(f.x, 0.42 + 0.58 * f.x, inside * clamp(shape.b / max(shape.r, 0.02), 0.0, 1.0));
  vec3 glass = mix(silver(f.x), cyan(f.x), tone);
  vec3 ember = mix(vec3(1.0, 0.46, 0.06), vec3(1.0, 0.93, 0.84), smoothstep(0.3, 0.95, f.x));
  glass = mix(glass, ember, min(1.0, f.y * (0.95 + wake)) * smoothstep(0.03, 0.45, f.x));

  // A thin line of light along the rounded edge: white from the upper left, the letter's own colour from below.
  float lit = max(dot(n, vec2(-0.55, 0.83)), 0.0);
  float back = max(dot(n, vec2(0.6, -0.8)), 0.0);
  vec3 own = mix(vec3(0.62, 0.75, 0.83), vec3(0.13, 0.7, 0.93), tone);
  glass += (own * 0.5 + 0.35) * lit * lit + own * (back * 0.45 + edge * edge * 0.22);

  // On arrival the light runs through from left to right and turns the flat logo into glass.
  float front = smoothstep(0.0, 1.0, (uFront * (uSize.x + 1.9) - p.x + 0.22 * sin(p.y * 3.4 + 0.6)) / 1.5);
  float crest = front * (1.0 - front) * 4.0;
  vec3 body = mix(flatLogo(tone), glass + crest * 0.25, front);

  // Around the letters the same light carries on as faint smoke.
  float y = vUv.y;
  float fade = smoothstep(0.0, 0.3, y) * (1.0 - smoothstep(0.66, 1.0, y));
  fade *= mix(1.0, smoothstep(0.0, 0.07, vUv.x) * smoothstep(0.0, 0.1, wide.r), uSides);
  vec3 smoke = mix(silver(f.x), cyan(f.x), tone) * f.x * f.x * f.x * vec3(0.55, 0.9, 1.0) * fade * front;
  vec3 c = mix(smoke, body, inside);
  o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
}`;

const STEP = 1 / 60;
// How many pixels of light to draw. Computers without graphics acceleration start lower.
const PIXELS = [420000, 200000, 110000];

let quick;
const accelerated = () => {
  if (quick === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    quick = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return quick;
};

async function glass(box) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('canvas');
  el.setAttribute('aria-hidden', 'true');
  el.className = 'glass-canvas';
  let tier = accelerated() ? 0 : 1;
  const gl = el.getContext('webgl2', { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return;

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const programs = { blur: BLUR, paint: PAINT, light: LIGHT };
  for (const name in programs) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, programs[name]));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    programs[name] = { p, u: {} };
  }
  // Let the graphics driver compile in the background. Asking for the result too early would freeze the page.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  while (parallel && Object.values(programs).some(({ p }) => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) {
    await new Promise((next) => setTimeout(next, 30));
  }
  for (const { p, u } of Object.values(programs)) {
    // If anything fails to compile, the page keeps its plain lettering.
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return console.warn('glass:', gl.getProgramInfoLog(p));
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i);
      u[name] = gl.getUniformLocation(p, name);
    }
  }

  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  let made = [];
  const texture = () => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  const wipe = (t) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.clearColor(0.5, 0.5, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };
  const target = (w, h) => {
    const t = { w: Math.max(16, Math.round(w)), h: Math.max(16, Math.round(h)), tex: texture(), fbo: gl.createFramebuffer() };
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, t.w, t.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    wipe(t);
    made.push(t);
    return t;
  };
  const use = (program, inputs) => {
    gl.useProgram(program.p);
    Object.entries(inputs).forEach(([name, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.uniform1i(program.u[name], i);
    });
    return program.u;
  };
  const draw = (t) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : el.width, t ? t.h : el.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const blur = (from, to, spare, spread) => {
    let u = use(programs.blur, { uTexture: from });
    gl.uniform2f(u.uDelta, spread / to.w, 0);
    draw(spare);
    u = use(programs.blur, { uTexture: spare });
    gl.uniform2f(u.uDelta, 0, spread / to.h);
    draw(to);
  };

  let W = 0, H = 0, unit = 150, bevel = 2;
  let shape, wide, curr, prev, low, spare, line;

  // Only used to bend the light near the edges, so it can be small. The visible letters are the page's own.
  const trace = () => {
    const c = document.createElement('canvas');
    c.width = el.width;
    c.height = el.height;
    const g = c.getContext('2d');
    const origin = box.getBoundingClientRect();
    g.scale(c.width / W, c.height / H);
    unit = 0;
    line = { x0: W, x1: 0, rows: [] };
    box.querySelectorAll('[data-glass]').forEach((node) => {
      const r = node.getBoundingClientRect();
      if (!r.width) return;
      const x = r.left - origin.left, y = r.top - origin.top;
      const paint = (tone) => { g.fillStyle = g.strokeStyle = `rgb(255 ${Math.round(tone * 255)} ${tone === 0.3 ? 255 : 0})`; };
      line.x0 = Math.min(line.x0, x);
      line.x1 = Math.max(line.x1, x + r.width);
      line.rows.push(y + r.height / 2);
      if (node instanceof SVGElement) {
        g.save();
        g.translate(x, y);
        g.scale(r.width / 25, r.width / 25);
        g.lineWidth = parseFloat(getComputedStyle(node).strokeWidth);
        node.querySelectorAll('path').forEach((p) => { paint(+p.dataset.tone); g.stroke(new Path2D(p.getAttribute('d'))); });
        g.restore();
        return;
      }
      const cs = getComputedStyle(node);
      paint(+node.dataset.glass);
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      const range = document.createRange();
      range.selectNodeContents(node);
      const at = range.getClientRects()[0];
      g.fillText(node.textContent, at.left - origin.left, at.top - origin.top + g.measureText('H').fontBoundingBoxAscent);
      unit = Math.max(unit, parseFloat(cs.fontSize));
    });
    const drawn = { tex: texture() };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const px = (unit * el.width) / W; // one letter height in canvas pixels
    bevel = Math.max(1.2, px * 0.014);
    // Several small blurs in a row stay perfectly smooth, where one wide one would leave a grid.
    const passes = Math.min(8, Math.ceil((bevel / 2.3) ** 2));
    const temp = target(el.width, el.height);
    shape = target(el.width, el.height);
    for (let i = 0; i < passes; i++) blur(i ? shape : drawn, shape, temp, bevel / 2.3 / Math.sqrt(passes));
    wide = target(el.width / 4, el.height / 4);
    const tempWide = target(el.width / 4, el.height / 4);
    for (let i = 0; i < 12; i++) blur(i ? wide : shape, wide, tempWide, 1);
    gl.deleteTexture(drawn.tex);
  };

  const layout = () => {
    W = box.clientWidth;
    H = box.clientHeight;
    made.forEach((t) => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); });
    made = [];
    const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(PIXELS[tier] / (W * H)));
    el.width = Math.max(1, Math.round(W * scale));
    el.height = Math.max(1, Math.round(H * scale));
    trace();
    curr = target(W / 5, H / 5);
    prev = target(W / 5, H / 5);
    low = target(W / 10, H / 10);
    spare = target(W / 10, H / 10);
  };

  const from = [0, 0, 0, 1], to = [0, 0, 0, 1], vel = [0, 0];
  // One step of the paint that follows the pointer.
  const step = (x, y, reach, fade, jump, f) => {
    from.splice(0, 4, ...to);
    to.splice(0, 4, (x / W) * curr.w, (1 - y / H) * curr.h, (reach / H) * curr.h, 1);
    if (jump) { from.splice(0, 4, ...to); vel[0] = vel[1] = 0; }
    const damp = Math.pow(0.8, f);
    [0, 1].forEach((i) => { vel[i] = vel[i] * damp + (to[i] - from[i]) * STEP * f; });
    [curr, prev] = [prev, curr];
    const u = use(programs.paint, { uPrev: prev, uLow: low });
    gl.uniform2f(u.uTexel, 1 / curr.w, 1 / curr.h);
    gl.uniform4fv(u.uFrom, from);
    gl.uniform4fv(u.uTo, to);
    gl.uniform1f(u.uPush, 18);
    gl.uniform1f(u.uFloor, 0.003);
    gl.uniform3fv(u.uFade, fade);
    gl.uniform2fv(u.uVel, vel);
    draw(curr);
    blur(curr, low, spare, 1);
    blur(low, low, spare, 1);
    blur(low, low, spare, 1);
  };

  let clock = 3, front = still ? 1 : 0;
  const show = () => {
    const u = use(programs.light, { uShape: shape, uWide: wide, uTrail: low });
    gl.uniform2f(u.uSize, W / unit, H / unit);
    gl.uniform2f(u.uTexel, 1 / shape.w, 1 / shape.h);
    gl.uniform1f(u.uBevel, bevel);
    gl.uniform1f(u.uTime, clock);
    gl.uniform1f(u.uFront, front);
    gl.uniform1f(u.uSides, W < innerWidth * 0.98 ? 1 : 0);
    draw(null);
  };

  // The loop runs for the arrival and after input, then slows to a still frame and stops.
  let raf = 0, then = 0, visible = false, lost = false, busyUntil = 0, pointing = false, pointedAt = 0, idle = 0, speed = 0, fresh = true;
  const mouse = { x: 0, y: 0 }, last = { x: 0, y: 0 };
  let slow = [];
  const frame = (now) => {
    const gap = Math.min(400, now - then), f = Math.min(4, Math.max(0.25, gap / 1000 / STEP));
    then = now;
    if (gap < 250) slow.push(gap); // longer gaps mean a hidden tab, not a slow computer
    if (slow.length === 10) {
      // If frames come too slowly, draw less light and carry on.
      if (slow.sort((a, b) => a - b)[5] > 30 && tier < PIXELS.length - 1) { tier++; layout(); fresh = true; }
      slow = [];
    }
    if (pointing && now - pointedAt > 700) pointing = false;
    const moved = Math.hypot(mouse.x - last.x, mouse.y - last.y);
    idle = moved > 0.5 ? 0 : idle + gap / 1000;
    const fade = Math.min(Math.max((idle - 0.25) * 2, 0), 1);
    const reach = Math.min(130, Math.max(44, unit * 0.46)) * Math.min(moved / f / 18, 1);
    step(mouse.x, mouse.y, pointing ? reach : 0, [Math.pow(0.965 - fade * 0.05, f), Math.pow(0.94 - fade * 0.06, f), Math.pow(0.82 - fade * 0.08, f)], fresh, f);
    fresh = false;
    last.x = mouse.x;
    last.y = mouse.y;
    if (front < 1) front = Math.min(1, front + gap / 2300);
    const busy = front < 1 || now < busyUntil;
    speed += ((busy ? 1 : 0) - speed) * Math.min(1, (gap / 1000) * (busy ? 5 : 2));
    clock += (gap / 1000) * speed * (front < 1 ? 1.6 : 1);
    if (!visible || (!busy && speed < 0.02)) {
      speed = raf = 0;
      [curr, prev, low, spare].forEach(wipe);
      fresh = true;
    } else raf = requestAnimationFrame(frame);
    show();
  };
  const wake = () => {
    if (raf || still || !visible || lost) return;
    then = performance.now();
    slow = [];
    raf = requestAnimationFrame(frame);
  };
  box.addEventListener('pointermove', (e) => {
    const b = box.getBoundingClientRect();
    mouse.x = e.clientX - b.left;
    mouse.y = e.clientY - b.top;
    if (!pointing) { fresh = true; last.x = mouse.x; last.y = mouse.y; }
    pointing = true;
    pointedAt = performance.now();
    busyUntil = pointedAt + 1500;
    wake();
  }, { passive: true });
  ['pointerleave', 'pointercancel'].forEach((t) => box.addEventListener(t, () => { pointing = false; }));

  box.prepend(el);
  layout();
  show();
  // Only switch over once the canvas has really been drawn at the size asked for.
  if (gl.isContextLost() || gl.drawingBufferHeight !== el.height || gl.drawingBufferWidth !== el.width) return el.remove();
  box.classList.add('glass-on');
  const sight = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (front < 1) wake(); }, { threshold: 0.2 });
  sight.observe(box);

  let timer = 0;
  const size = new ResizeObserver(() => {
    if (box.clientWidth === W && box.clientHeight === H) return;
    clearTimeout(timer);
    timer = setTimeout(() => { layout(); fresh = true; show(); }, 100);
  });
  size.observe(box);
  // If the browser takes the drawing away, the flat logo comes back and everything here stops.
  el.addEventListener('webglcontextlost', () => {
    lost = true;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    sight.disconnect();
    size.disconnect();
    box.classList.remove('glass-on');
    el.remove();
  });
}

const start = () => document.fonts.ready.then(() => {
  // Nothing is set up until it is about to be seen.
  const seen = (selector, rootMargin, act) => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      act(e.target);
    }), { rootMargin });
    document.querySelectorAll(selector).forEach((node) => io.observe(node));
  };
  seen('[data-glass-host]', '300px 0px', glass);
  seen('.split', '0px', (h) => h.classList.add('in'));
});
if (!matchMedia('(forced-colors: active)').matches) {
  if (document.readyState === 'complete') start();
  else addEventListener('load', start);
}
