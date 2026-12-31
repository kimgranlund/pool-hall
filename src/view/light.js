// The light pass: every shadow on the table (balls, cue, cushions, and what they cast on each other) worked out per
// pixel from the one key light in scene.js. It is one WebGL canvas over the balls and under the cue, black, with the
// share of the light that each point loses as its alpha. The canvas's opacity (styles/game.css) sets how dark that is.
//
// Each caster draws only the patch its shadow can reach, laid over the others: the light left is the product of what
// each leaves, so where two shadows overlap the cloth gets no darker than one full shadow. Last come the balls'
// faces, each in place of the cloth behind it. Untouched cloth costs nothing, which is what keeps a phone quick.

import { B, CUSH, EYE, el } from './scene.js';

/** @typedef {import('./scene.js').Mapping} Mapping */
/** @typedef {import('./scene.js').KeyLight} KeyLight */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').Params} Params */
/** @typedef {[number, number, number]} P3 */
/** The cue's centre line, world metres. @typedef {{ tip: P3, butt: P3 }} CueLine */
/** @typedef {{ balls: readonly BallState[], cue: CueLine | null }} Casters */

/** Contact shade: how much a touching thing hides of the light that comes from the whole room, as a share of a full shadow. */
const ROOM = 0.35;
/** Cushion and rail height drawn, and the cue's radius at the tip and the butt, m. */
const NOSE = 0.036, TIP_R = 0.0065, BUTT_R = 0.0145;
/** The most balls a rack has: 15 and the cue ball. */
const MOST = 16;
/** Canvas pixels per CSS pixel at most: the shadows are soft, so a 3x phone gains nothing from more. */
const SHARP = 2;
/** The longest canvas side: a table magnified in the design guide would otherwise ask for more than a phone can hold. */
const LONGEST = 4096;
/** The strip along each cushion that its shade reaches, m. */
const EDGE = 0.07;
/** Names of renderers that draw on the processor. */
const SOFTWARE = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;
/** How high the cue still casts a plain shadow, m. */
const PLAIN_TOP = 0.3;

const VERTEX = `attribute vec2 a; uniform vec2 at, u, v, size; varying vec2 q;
void main() { q = at + u*a.x + v*a.y; gl_Position = vec4((q + ${B.toFixed(5)})/size*2. - 1., 0., 1.); }`;

/** The jobs one program does, in the order a frame uses them. */
const JOB = { bed: 0, shelf: 1, ball: 2, cue: 3, contact: 4, cut: 5, face: 6, still: 7 };

const FRAGMENT = `precision highp float;
varying vec2 q;
uniform int job, me;
uniform vec4 light;            // x, y, height, radius
uniform vec3 bed;              // length, width, ball radius
uniform vec4 mouth[6], cup[6]; // middle and inward direction; half width, slope of the facings, middle of the hole, its radius
uniform vec4 ball[${MOST}];         // centre, and 1 when it is on the table
uniform vec3 one, tip, butt;   // the ball this job is for; the cue
uniform sampler2D kept;        // the cushions' own shade, drawn once
uniform vec2 pixels;           // the canvas's size
uniform float cue, px;         // whether the cue is out; one canvas pixel in metres
const float N = ${NOSE.toFixed(4)};

float behind(vec2 p) { return max(max(-p.x, p.x - bed.x), max(-p.y, p.y - bed.y)); }
// Height of the table at a point: the cloth and the pocket shelves 0, cushions and rails N, nothing there -1.
// "inside" is how far the point is within the cloth's edge, to smooth the jaws' slanting outline.
float inside = 1.;
float ground() {
  vec2 half_ = bed.xy*.5;
  if (length(max(abs(q - half_) - half_, 0.)) > ${B.toFixed(5)}) return -1.;
  float o = behind(q), z = o > 0. ? N : 0.; inside = 1.;
  if (o > -.1) for (int i = 0; i < 6; i++) {
    vec2 d = q - mouth[i].xy; float v = dot(d, mouth[i].zw), w = abs(d.x*mouth[i].w - d.y*mouth[i].z);
    if (length(vec2(w, v - cup[i].z)) < cup[i].w) return -1.;
    if (v > -cup[i].x && w < cup[i].x - cup[i].y*v && v < cup[i].z + cup[i].w) { if (v > cup[i].z) return -1.; z = 0.; if (o > 0.) inside = cup[i].x - cup[i].y*v - w; }
  }
  return z;
}
// Share of the light the cushions hide from p. Light passes over the pocket mouths.
float byCushion(vec3 p) {
  if (p.z >= N) return 0.;
  float rise = N - p.z, soft = light.w*rise/(light.z - N) + .0005;
  vec2 c = p.xy + (light.xy - p.xy)*rise/(light.z - p.z);
  float hid = smoothstep(-soft, soft, behind(c));
  if (hid > 0.) for (int i = 0; i < 6; i++) {
    vec2 d = c - mouth[i].xy; float v = dot(d, mouth[i].zw), w = abs(d.x*mouth[i].w - d.y*mouth[i].z);
    if (v > -cup[i].x) hid *= 1. - smoothstep(-soft, soft, cup[i].x - cup[i].y*v - w);
  }
  return hid;
}
// Share of the light a ball hides: two discs in the sky seen from p, the light's and the ball's, and how they overlap.
float byBall(vec3 p, vec3 c) {
  vec3 l = light.xyz - p, d = c - p; float far = length(l), near = max(length(d), bed.z);
  float a = asin(bed.z/near), b = light.w/far, g = acos(clamp(dot(l, d)/(far*length(d)), -1., 1.));
  return min(1., a*a/(b*b))*(1. - smoothstep(abs(a - b), a + b, g));
}
float side(float x) { return smoothstep(-1., 1., x); }
// Share of the light the cue hides: a bar across the light's disc, faded out past the cue's ends.
float byCue(vec3 p) {
  vec3 l = light.xyz - p, u = butt - tip, w = p - tip; float far = length(l); l /= far;
  float b = dot(l, u), c = dot(u, u), d = dot(l, w), e = dot(u, w), s = (e - b*d)/max(c - b*b, 1e-6), t = s*b - d;
  if (t <= 0.) return 0.;
  float r = mix(${TIP_R}, ${BUTT_R}, clamp(s, 0., 1.)), wide = t*light.w/far, off = length(w + l*t - u*s), end = (wide + r)/sqrt(c);
  return (side((off + r)/wide) - side((off - r)/wide))*smoothstep(-end, end, s)*smoothstep(-end, end, 1. - s);
}
void main() {
  float a = 0.;
  if (job == ${JOB.still}) a = texture2D(kept, gl_FragCoord.xy/pixels).a;
  else if (job >= ${JOB.cut}) {
    // a ball's own face, as large as the view draws it at this height
    vec2 d = (q - one.xy)/(bed.z*${EYE.toFixed(2)}/(${EYE.toFixed(2)} - one.z + bed.z)); float e = dot(d, d);
    a = 1. - smoothstep(.94, 1., e);
    if (job == ${JOB.face}) {
      vec3 p = one + vec3(d, sqrt(max(0., 1. - e)))*bed.z; float seen = 1. - byCushion(p);
      for (int i = 0; i < ${MOST}; i++) if (i != me && ball[i].w > .5) {
        // the light it hides, and its contact shade: how much of the room it fills in front of this point
        vec3 near = ball[i].xyz - p; float n2 = dot(near, near);
        seen *= (1. - byBall(p, ball[i].xyz))*(1. - ${ROOM}*max(0., dot(p - one, near))*bed.z/(n2*sqrt(n2)));
      }
      if (cue > .5) seen *= 1. - byCue(p);
      a *= 1. - seen;
    }
  } else {
    float z = ground(); if (z < 0.) discard;
    vec3 p = vec3(q, z);
    if (job <= ${JOB.shelf}) {
      // the cushions' shade: over the bed in strips, and behind the noses on each pocket's shelf
      float o = behind(q); if (z > 0. || (o > 0.) != (job == ${JOB.shelf})) discard;
      float open = 1.; for (int i = 0; i < 6; i++) open *= smoothstep(.75, 1.35, distance(q, mouth[i].xy)/cup[i].x);
      a = 1. - (1. - byCushion(p)*clamp(inside/px, 0., 1.))*(1. - (o > 0. ? 0. : ${ROOM}*.42*open*exp(o/.022)));
    }
    else if (job == ${JOB.ball}) a = byBall(p, one);
    else if (job == ${JOB.cue}) {
      // a level cue is drawn lying lower than the rail it crosses: keep the rail just under it
      vec3 u = butt - tip; float s = clamp(dot(q - tip.xy, u.xy)/max(dot(u.xy, u.xy), 1e-6), 0., 1.);
      p.z = min(p.z, tip.z + u.z*s - ${BUTT_R} - .002); a = byCue(p);
    } else {
      float h = one.z - z; vec2 d = (q - one.xy)/h; float e = dot(d, d);
      a = ${ROOM}*pow(e + 1., -1.5)*bed.z*bed.z/(h*h)*(1. - smoothstep(2., 9., e));
    }
  }
  gl_FragColor = vec4(0., 0., 0., a);
}`;

/** @param {WebGLRenderingContext} gl */
function compile(gl) {
  const p = /** @type {WebGLProgram} */ (gl.createProgram());
  for (const [type, text] of /** @type {[number, string][]} */ ([[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]])) {
    const s = /** @type {WebGLShader} */ (gl.createShader(type)); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (gl.isContextLost()) return null;
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('light pass: ' + gl.getProgramInfoLog(p) + (gl.getAttachedShaders(p) ?? []).map(s => gl.getShaderInfoLog(s)).join(' '));
  /** @type {Record<string, WebGLUniformLocation | null>} */ const at = {};
  for (const n of ['at', 'u', 'v', 'size', 'job', 'me', 'light', 'bed', 'mouth', 'cup', 'ball', 'one', 'tip', 'butt', 'cue', 'px', 'pixels']) at[n] = gl.getUniformLocation(p, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, 'a');
  gl.useProgram(p); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());   // unit 0, which is what the sampler reads unless told otherwise
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D, k, v);
  return at;
}

/** Where the light throws a point onto the plane at height h. @param {KeyLight} l @param {readonly number[]} p @param {number} [h] @returns {[number, number]} */
export function castAt(l, [x, y, z], h = 0) {
  const f = (l.H - h)/(l.H - z);
  return [l.x + (x - l.x)*f, l.y + (y - l.y)*f];
}
/** Half the side of a square round `castAt` that holds all of a ball's shadow. @param {KeyLight} l @param {readonly number[]} c @param {number} R */
export function reach(l, [x, y, z], R) {
  const n2 = 1 + ((x - l.x)**2 + (y - l.y)**2)/(l.H - z)**2;
  return n2*(R*1.1 + z*l.S/2/(l.H - z)) + NOSE*Math.sqrt(n2 - 1);
}

/**
 * The light pass's canvas, one for the page's life: a browser keeps only a few WebGL contexts, so a rebuilt table takes
 * the same canvas back through `fit`. Null where the browser has no graphics chip to draw it with: working it out on the processor would hold up every
 * frame, so the plain shadows (balls.js, `plainCue`) stand in.
 */
export function createLightPass() {
  const canvas = /** @type {HTMLCanvasElement} */ (el('lightpass', null, 'canvas'));
  const got = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true });
  if (!got) return null;
  // Chromium can grant a context it draws on the processor even when asked not to, so the name is checked as well
  const named = got.getExtension('WEBGL_debug_renderer_info');
  if (named && SOFTWARE.test(String(got.getParameter(named.UNMASKED_RENDERER_WEBGL)))) return null;
  const gl = got;
  let u = compile(gl);
  /** @type {{ P: Params, light: KeyLight, table: Table } | null} */ let scene = null;
  /** What the canvas shows: the balls, then the cue. A frame that would draw the same is not drawn. */
  const now = new Float32Array(MOST*4 + 7), drawn = new Float32Array(now.length);
  let stale = true;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); u = null; });
  canvas.addEventListener('webglcontextrestored', () => { u = compile(gl); setScene(); });

  function setScene() {
    stale = true;
    if (!u || !scene) return;
    const { P, light, table } = scene;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.size, P.L + 2*B, P.W + 2*B);
    gl.uniform1f(u.px, (P.L + 2*B)/canvas.width);
    gl.uniform3f(u.bed, P.L, P.W, P.R);
    gl.uniform4f(u.light, light.x, light.y, light.H, light.S/2);
    gl.uniform4fv(u.mouth, table.pockets.flatMap(p => [p.mx, p.my, p.ax, p.ay]));
    gl.uniform4fv(u.cup, table.pockets.flatMap(p => [p.half, facingSlope(table, p), p.shelf + p.r, p.r]));
    gl.uniform2f(u.pixels, canvas.width, canvas.height);
    // the cushions never move, so their shade is worked out once, kept as a picture and laid down again each frame
    const { L, W } = P, e = EDGE/2;
    wipe();
    for (const y of [e, W - e]) box(JOB.bed, L/2, y, L/2, e);
    for (const x of [e, L - e]) box(JOB.bed, x, W/2, e, W/2 - EDGE);
    for (const p of table.pockets) box(JOB.shelf, p.mx, p.my, p.half*1.5);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, canvas.width, canvas.height, 0);
  }
  /** @param {number} job @param {number} x @param {number} y @param {number} hw @param {number} [hh] */
  const box = (job, x, y, hw, hh = hw) => patch(job, x, y, hw, 0, 0, hh);
  const wipe = () => { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
  /** Draw one job over a box: its middle and two half sides. @param {number} job @param {number} x @param {number} y @param {number} ux @param {number} uy @param {number} vx @param {number} vy */
  function patch(job, x, y, ux, uy, vx, vy) {
    const at = /** @type {Record<string, WebGLUniformLocation | null>} */ (u);
    gl.uniform1i(at.job, job); gl.uniform2f(at.at, x, y); gl.uniform2f(at.u, ux, uy); gl.uniform2f(at.v, vx, vy);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  return {
    canvas,
    /** Take a newly built table: its size, its geometry and the light. @param {Mapping} M @param {Table} table @param {KeyLight} light */
    fit(M, table, light) {
      const s = Math.min(M.k*Math.min(SHARP, globalThis.devicePixelRatio || 1), LONGEST/(M.P.L + 2*B));
      const w = Math.max(1, Math.round((M.P.L + 2*B)*s)), h = Math.max(1, Math.round((M.P.W + 2*B)*s));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      scene = { P: M.P, light, table }; setScene();
    },
    /** Draw the shadows, if anything that casts one moved. @param {Casters} casters @param {boolean} [again] even if nothing did @returns {boolean} whether it drew */
    draw({ balls, cue }, again = false) {
      if (!u || !scene) return false;
      const { P, light } = scene, { L, W, R } = P;
      now.fill(0);
      balls.forEach((b, i) => { if (b.on) now.set([b.x, b.y, b.z + R, 1], i*4); });
      if (cue) now.set([...cue.tip, ...cue.butt, 1], MOST*4);
      if (!stale && !again && now.every((v, i) => v === drawn[i])) return false;
      stale = false; drawn.set(now);
      gl.uniform4fv(u.ball, now.subarray(0, MOST*4));
      gl.uniform1f(u.cue, cue ? 1 : 0);
      if (cue) { gl.uniform3fv(u.tip, cue.tip); gl.uniform3fv(u.butt, cue.butt); }
      const up = balls.flatMap((b, i) => b.on ? [{ i, c: /** @type {P3} */ ([b.x, b.y, b.z + R]) }] : []).sort((a, b) => a.c[2] - b.c[2]);
      wipe();
      // the strips the cushions' shade lies in, shelves included
      const e = (EDGE + CUSH)/2, m = (EDGE - CUSH)/2;
      for (const y of [m, W - m]) box(JOB.still, L/2, y, L/2 + CUSH, e);
      for (const x of [m, L - m]) box(JOB.still, x, W/2, e, W/2 - EDGE);
      for (const { c } of up) {
        const [x, y] = castAt(light, c);
        gl.uniform3fv(u.one, c); box(JOB.ball, x, y, reach(light, c, R)); box(JOB.contact, c[0], c[1], 3*c[2]);
      }
      if (cue) patch(JOB.cue, ...cueBox(light, cue));
      for (const { i, c } of up) {
        const r = R*EYE/(EYE - c[2] + R);
        gl.uniform3fv(u.one, c); gl.uniform1i(u.me, i);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); box(JOB.cut, c[0], c[1], r);
        gl.blendFunc(gl.ONE, gl.ONE); box(JOB.face, c[0], c[1], r);
      }
      return true;
    },
  };
}
/** @typedef {NonNullable<ReturnType<typeof createLightPass>>} LightPass */

/** The cue's plain shadow, one blurred bar, where there is no light pass. Its raised end is cut at `PLAIN_TOP`: a bar has
 *  one softness from end to end, and higher up the real shadow has spread to nothing.
 *  @param {HTMLElement} e @param {Mapping} M @param {KeyLight} l @param {CueLine | null} cue */
export function plainCue(e, M, l, cue) {
  e.style.display = cue ? '' : 'none';
  if (!cue) return;
  const { tip, butt } = cue, part = Math.min(1, (PLAIN_TOP - tip[2])/(butt[2] - tip[2]));
  const [ax, ay] = castAt(l, tip), [bx, by] = castAt(l, tip.map((v, i) => v + (butt[i] - v)*part));
  const sx = M.X(bx) - M.X(ax), sy = M.Y(by) - M.Y(ay);
  e.style.width = Math.hypot(sx, sy) + 'px';
  e.style.transform = `translate3d(${M.X(ax)}px,${M.Y(ay)}px,0) rotate(${Math.atan2(sy, sx)}rad)`;
}

/** The box that holds the cue's shadow, on the cloth and on the rails: its middle and two half sides.
 *  @param {KeyLight} l @param {CueLine} cue @returns {[number, number, number, number, number, number]} */
function cueBox(l, { tip, butt }) {
  const a = castAt(l, tip), b = castAt(l, butt), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1e-6;
  const tilt = Math.hypot(butt[0] - l.x, butt[1] - l.y)/(l.H - butt[2]);
  const wide = (1 + tilt*tilt)*(BUTT_R + butt[2]*l.S/2/(l.H - butt[2])) + NOSE*tilt + 0.01, half = len/2 + wide;
  return [(a[0] + b[0])/2, (a[1] + b[1])/2, dx/len*half, dy/len*half, -dy/len*wide, dx/len*wide];
}

/** How fast a pocket's facings close in behind the mouth: metres of half width per metre. @param {Table} table @param {Table['pockets'][number]} p */
function facingSlope(table, p) {
  const tx = p.ay, ty = -p.ax, f = table.outline.find(s => s.kind && Math.hypot(s.ax - p.mx - tx*p.half, s.ay - p.my - ty*p.half) < 1e-6);
  if (!f) throw new Error('pocket without facing');
  return -(f.tx*tx + f.ty*ty)/(f.tx*p.ax + f.ty*p.ay);
}
