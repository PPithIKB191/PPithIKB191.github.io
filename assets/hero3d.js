/* PPith TERMINAL · 3D 首屏。原生 WebGL2，无依赖。
   一台终端机，每个作品一个抽屉：点开 → 滑出 → 翻起屏幕。
   文案直接读页面里的档案（标题、VALUE、STACK、链接），改档案这里自动跟着变。
   浏览器不支持 WebGL2 时什么都不做，页面保留原来的人员卡。 */
(() => {
"use strict";
const hero = document.querySelector(".hero"), stage = document.getElementById("stage"), canvas = document.getElementById("gl");
const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
if (!gl) return;

const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;
const INK = "#151515", DARK = "#1c1c1c", PAPER = "#EDEAE3", CREAM = "#f0ede6", GREEN = "#A8E61D", ORANGE = "#E2551B";
const DISPLAY = getComputedStyle(document.documentElement).getPropertyValue("--display");
const BODY = getComputedStyle(document.documentElement).getPropertyValue("--body");

/* ============================================================ 抽屉（加作品只改这里和页面里的 .slot 按钮，机身高度会跟着变） */
const WORKS = [
  { id: "trge", kind: "TOOL", cn: "工单分诊", shot: "assets/triage-stress.jpg", big: "44%", small: "真实工单自动处理" },
  { id: "eval", kind: "TOOL", cn: "制度问答评测", shot: "assets/rag-hard.png", big: "87→100%", small: "80 题准确率，基线到最终" },
  { id: "rviw", kind: "TOOL", cn: "评价归因", shot: "assets/review-overview.png", big: "0.92", small: "留出集召回，规则 + AI" },
  { id: "boxc", kind: "TOOL", cn: "外箱验货", shot: "assets/boxc-screens.png", big: "6 项", small: "拍外箱 · 对订单 · 验数量" },
  { id: "stcl", kind: "TOOL", cn: "尚拙彩绘", shot: "assets/stcl-workflow.png", big: "3 端", small: "客户改稿 · 店员核款 · 制版审核" },
  { id: "mods", kind: "MOD", cn: "圣宣", shot: null, big: "C#", small: "《雨中冒险 2》人物 mod" },
  { id: "pxsr", kind: "LAB", cn: "像素排序", shot: "assets/pixelsort.png", big: "1 HTML", small: "浏览器里直接用" },
  { id: "game", kind: "GAME", cn: "楔", shot: "assets/wedge-battle.jpg", big: "15 波", small: "一刀切成两半，手机也能玩" },
];
const N = WORKS.length, NN = String(N).padStart(2, "0");

/* ============================================================ 矩阵（列主序） */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const T = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const RX = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
const RY = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function look(eye, at) {
  const z = norm(sub(eye, at)), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1]), x, y, z };
}

/* ============================================================ 几何 */
function upload(pos, nor, uv, idx) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  [[pos, 3], [nor, 3], [uv, 2]].forEach(([d, n], i) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: idx.length };
}
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
// 圆角盒：每面一张网格，角上按角度均分，再贴到圆角球面
const box = (w, h, d, r = .03, s = 4) => memo(["b", w, h, d, r, s].join(), () => {
  const half = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [], idx = [];
  r = Math.min(r, ...half);
  const steps = H => { const a = []; for (let i = 0; i <= s; i++) a.push(-H + r - r * Math.tan((s - i) / s * Math.PI / 4)); for (let i = 0; i <= s; i++) a.push(H - r + r * Math.tan(i / s * Math.PI / 4)); return a; };
  // [法线轴, u 轴, v 轴, 法线符号, u 符号]，v 从上往下
  for (const [n, u, v, sn, su] of [[2, 0, 1, 1, 1], [2, 0, 1, -1, -1], [0, 2, 1, 1, -1], [0, 2, 1, -1, 1], [1, 0, 2, 1, 1], [1, 0, 2, -1, 1]]) {
    const us = steps(half[u]), vs = steps(half[v]), base = pos.length / 3, N = us.length;
    const vf = n === 1 ? -sn : 1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const p = [0, 0, 0]; p[n] = sn * half[n]; p[u] = su * us[i]; p[v] = -vf * vs[j];
      const inner = p.map((c, k) => Math.max(-half[k] + r, Math.min(half[k] - r, c))), q = norm(sub(p, inner));
      pos.push(...inner.map((c, k) => c + q[k] * r)); nor.push(...q);
      uv.push((us[i] + half[u]) / (2 * half[u]), (vs[j] + half[v]) / (2 * half[v]));
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = base + j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  }
  return upload(pos, nor, uv, idx);
});
// 朝 +z 的平面，v 从上往下
const plane = (w, h) => memo(["p", w, h].join(), () => upload(
  [-w / 2, h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, -h / 2, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 0, 1, 0, 0, 1, 1, 1], [0, 2, 1, 1, 2, 3]));
// 沿 z 轴的圆柱，前沿带倒角
const cyl = (r, d, b = .02, n = 40) => memo(["c", r, d, b, n].join(), () => {
  const pos = [], nor = [], uv = [], idx = [];
  const prof = [[r, -d / 2, 1, 0], [r, d / 2 - b, 1, 0], [r, d / 2 - b, .8, .6], [r - b, d / 2, .6, .8], [r - b, d / 2, 0, 1], [0, d / 2, 0, 1]];
  prof.forEach(([R, z, nr, nz]) => { for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(c * R, s * R, z); nor.push(c * nr, s * nr, nz); uv.push(.5 + c * R / r / 2, .5 - s * R / r / 2); } });
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * (n + 1) + i, e = a + n + 1; idx.push(a, a + 1, e, a + 1, e + 1, e); }
  return upload(pos, nor, uv, idx);
});

/* ============================================================ 贴图（都用 2D 画布现画） */
const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
function paint(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const t = { tex: gl.createTexture(), c, g: c.getContext("2d") };
  t.redo = f => {
    t.g.setTransform(1, 0, 0, 1, 0, 0); t.g.clearRect(0, 0, w, h); f(t.g, w, h);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  };
  t.redo(draw);
  return t;
}
function text(g, s, x, y, font, color, spacing = 0, align = "left") {
  g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic";
  if ("letterSpacing" in g) g.letterSpacing = spacing + "px";
  g.fillText(s, x, y);
}
const hatch = (g, w, h, a = .035) => { g.save(); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 3; for (let x = -h; x < w + h; x += 14) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * .47, 0); g.stroke(); } g.restore(); };
function mark(g, x, y, R, fg, bg, arc = 1, end = 1) {   // 未闭合的圆：核 + 315° 弧 + 绿点
  const k = R / 11.5; g.save(); g.lineWidth = 2.6 * k; g.strokeStyle = fg;
  g.beginPath(); g.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + arc * Math.PI * 1.75); g.stroke();
  g.fillStyle = fg; g.beginPath(); g.arc(x, y, 3 * k, 0, 7); g.fill();
  if (end) { g.fillStyle = GREEN; g.beginPath(); g.arc(x - 4.4 * k, y - 10.6 * k, 2 * k, 0, 7); g.fill(); }
  g.restore();
}
const image = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const emblem = (id, fg) => image("data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="480" height="480"><style>*{fill:none;stroke:${fg};stroke-width:2.2;stroke-linecap:square}.emb-f{fill:${fg}}.emb-a{fill:${GREEN};stroke:${GREEN}}</style>${document.getElementById("emb-" + id).innerHTML}</svg>`));

/* ============================================================ 着色器 */
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, "#version 300 es\nprecision highp float;\n" + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
const depthP = program(`layout(location=0) in vec3 p; uniform mat4 uVP,uM; void main(){ gl_Position=uVP*uM*vec4(p,1.); }`, `void main(){}`);
const mainP = program(`
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 t;
uniform mat4 uVP,uM; out vec3 W,N; out vec2 U;
void main(){ vec4 w=uM*vec4(p,1.); W=w.xyz; N=mat3(uM)*n; U=t; gl_Position=uVP*w; }`, `
in vec3 W,N; in vec2 U; out vec4 O;
uniform mat4 uL; uniform vec3 uCam,uSun,uCol; uniform float uRough,uMetal,uEmis,uAO,uHi; uniform int uTexed,uFloor;
uniform sampler2D uTex; uniform highp sampler2D uDepth;
const float PI=3.14159265;
vec2 disk(int i,int n,float a){ float r=sqrt((float(i)+.5)/float(n)), t=float(i)*2.39996+a; return r*vec2(cos(t),sin(t)); }
// 离遮挡物越远影子越软
float lit(vec3 w,vec3 n){
  vec4 l=uL*vec4(w+n*.025,1.); vec3 q=l.xyz*.5+.5; if(q.z>1.) return 1.;
  float a=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))), z=q.z-.0012, s=0., c=0.;
  for(int i=0;i<12;i++){ float d=texture(uDepth,q.xy+disk(i,12,a)*.024).r; if(d<z){ s+=d; c+=1.; } }
  if(c<.5) return 1.;
  float r=clamp((z-s/c)*24.*.022,.0009,.03), v=0.;
  for(int i=0;i<20;i++) v+=step(z,texture(uDepth,q.xy+disk(i,20,a)*r).r);
  return v/20.;
}
// 假的摄影棚：上白下暖，左上一块柔光箱，右侧一条灯带
vec3 studio(vec3 r,float k){
  vec3 c=mix(vec3(.36,.34,.31),vec3(.92,.92,.90),smoothstep(-.5-k,.7+k,r.y));
  c+=vec3(1.5)*(1.-k*.8)*smoothstep(.86-k*.5,.95+k*.05,dot(r,normalize(vec3(-.55,.55,.62))));
  c+=vec3(.9)*(1.-k*.8)*smoothstep(.12+k*.4,.02,abs(r.x-.72))*smoothstep(-.3,.2,r.y)*step(0.,r.z+.4);
  return c;
}
vec3 srgb(vec3 c){ c=clamp(c,0.,1.); return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
void main(){
  vec3 n=normalize(N), v=normalize(uCam-W); float sh=lit(W,n);
  if(uFloor==1){
    vec4 d=texture(uTex,U);
    vec2 q=abs(W.xz)-vec2(1.75,1.15); float ao=exp(-length(max(q,0.))*2.6)*.34;
    float fade=1.-smoothstep(4.2,6.2,length(W.xz));
    float s=clamp(((1.-sh)*.22+ao)*fade,0.,.7);
    vec3 c=srgb(d.rgb)*d.a*(1.-s*.6); float a=d.a+s*(1.-d.a);
    c+=vec3(.12,.105,.085)*s*(1.-d.a);
    O=vec4(c,a); return;
  }
  vec4 tx=uTexed==1?texture(uTex,U):vec4(1.); vec3 base=uCol*tx.rgb;
  if(tx.a<.01) discard;
  vec3 h=normalize(v+uSun); float nl=max(dot(n,uSun),0.), nh=max(dot(n,h),0.), nv=max(dot(n,v),.02), vh=max(dot(v,h),0.);
  float a2=pow(uRough,4.)+.0004, dd=nh*nh*(a2-1.)+1., D=a2/(PI*dd*dd), g=uRough*uRough*.5+.04;
  float G=.25/((nl*(1.-g)+g)*(nv*(1.-g)+g)); vec3 f0=mix(vec3(.04),base,uMetal), F=f0+(1.-f0)*pow(1.-vh,5.);
  vec3 amb=mix(vec3(.46,.435,.40),vec3(.68,.685,.69),n.y*.5+.5)*uAO;
  vec3 c=base*(1.-uMetal)*(amb+vec3(1.,.97,.92)*.52*nl*sh)+D*G*F*nl*sh*1.1;
  vec3 Fe=f0+(max(vec3(1.-uRough),f0)-f0)*pow(1.-nv,5.);
  c+=studio(reflect(-v,n),uRough)*Fe*uAO*mix(.6,1.,sh);
  c=mix(c,base*1.02,uEmis)+uHi*vec3(.012,.013,.010);
  O=vec4(srgb(c)*tx.a,tx.a);
}`);

const SM = 2048, depthTex = gl.createTexture(), fbo = gl.createFramebuffer();
gl.bindTexture(gl.TEXTURE_2D, depthTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
const SUN = norm([-.62, 1.05, .8]);
const LVP = (() => { const e = 5.6, v = look(SUN.map((c, i) => c * 12 + [0, 1.8 + (N - 5) * .3, .6][i]), [0, 1.8 + (N - 5) * .3, .6]).m, n = 1, f = 25; return mul(new Float32Array([1 / e, 0, 0, 0, 0, 1 / e, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]), v); })();

/* ============================================================ 搭模型 */
const lin = hex => [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const M = (hex, o = {}) => ({ col: lin(hex), rough: .55, metal: 0, emis: 0, ao: 1, ...o });
const mShell = M("#EFECE5", { rough: .42 }), mShell2 = M("#D8D4CA", { rough: .5 }), mDark = M("#222222", { rough: .45 }), mInside = M("#141414", { rough: .8, ao: .5 }),
  mMetal = M("#B9B6AF", { rough: .28, metal: 1 }), mRubber = M("#1a1a1a", { rough: .85 }), mOrange = M(ORANGE, { rough: .4 }), mGreen = M(GREEN, { emis: .9 }), mLedOff = M("#3b3f30", { rough: .3 });
const root = { m: T(0, 0, 0) }, meshes = [];
const add = (geo, mat, x, y, z, o = {}) => { const e = { geo, mat, m: o.rot ? mul(T(x, y, z), o.rot) : T(x, y, z), g: o.g || root, cast: o.cast !== false && !o.decal, tex: o.tex, decal: o.decal }; meshes.push(e); return e; };
const texMat = (o = {}) => M("#ffffff", o);

const W = 3.7, D = 2.5, FRONT = D / 2, Y0 = .34, PITCH = .61, BH = .55, RACK = PITCH * N + .06, TOP = Y0 + RACK, HEAD = 1.2, EX = (N - 5) * PITCH;   // EX：比五层多出来的高度，镜头按它后退、上抬
// 脚、底座、两侧墙、背板、隔板
for (const x of [-1.5, 1.5]) for (const z of [-.9, .9]) add(box(.42, .14, .42, .05), mRubber, x, .07, z);
add(box(W + .24, .24, D + .24, .07), mShell2, 0, .23, 0);
for (const s of [-1, 1]) add(box(.18, RACK + .06, D, .05), mShell, s * (W / 2 - .09), Y0 + RACK / 2, 0);
add(box(W - .2, RACK, .14, .02), mShell, 0, Y0 + RACK / 2, -FRONT + .08);
add(box(W - .34, RACK, .04, .01), mInside, 0, Y0 + RACK / 2, -FRONT + .18);
for (let i = 0; i <= N; i++) add(box(W - .34, .045, D - .24, .01), mInside, 0, Y0 + .03 + i * PITCH, .02);
// 机头：屏幕、旋钮、按键、提手
const HY = TOP + HEAD / 2 + .03;
add(box(W + .24, HEAD, D + .1, .12, 6), mShell, 0, HY, 0);
add(box(W + .02, .05, D - .1, .02), mDark, 0, TOP + .015, 0);
add(box(2.42, .86, .08, .06), mDark, -.52, HY, FRONT + .04);
const SCR = [2.24, .70];
add(cyl(.27, .12, .04), mDark, 1.22, HY + .13, FRONT + .11);
add(box(.035, .17, .02, .008), mGreen, 1.22, HY + .27, FRONT + .165, { cast: false });
add(cyl(.33, .03, .01), mShell2, 1.22, HY + .13, FRONT + .06);
for (let i = 0; i < 3; i++) add(box(.18, .10, .07, .03), i ? mShell2 : mOrange, .98 + i * .24, HY - .33, FRONT + .07);
for (const s of [-1, 1]) add(box(.16, .34, .20, .05), mShell2, s * 1.15, HY + HEAD / 2 + .10, -.1);
add(box(2.62, .14, .24, .065, 6), mDark, 0, HY + HEAD / 2 + .30, -.1);
// 侧面散热缝和螺丝
for (const s of [-1, 1]) {
  for (let i = 0; i < 9; i++) add(box(.02, .055, 1.05, .009), mInside, s * (W / 2 + .001), Y0 + .34 + i * .13, -.38);
  for (const z of [-1.08, 1.08]) for (const y of [Y0 + .14, TOP - .14]) add(cyl(.055, .03, .01, 20), mMetal, s * (W / 2 + .005), y, z, { rot: RY(s * Math.PI / 2) });
}

const blades = WORKS.map((w, i) => {
  const y = Y0 + .06 + (N - 1 - i) * PITCH + PITCH / 2, g = { m: root.m }, lid = { m: root.m };
  const b = { ...w, i, y, g, lid, out: STILL ? 0 : 1.5, vo: 0, up: 0, vu: 0, hot: 0, wait: .35 + i * .16 };
  const P = { g };
  // 抽屉局部坐标：z=0 是面板正面
  add(box(3.3, BH, .14, .035), mDark, 0, 0, -.07, P);
  b.face = add(plane(3.24, .5), texMat({ rough: .5 }), 0, 0, .002, { g, decal: true });
  add(box(.56, .075, .075, .03), mMetal, 1.18, -.10, .115, P);
  for (const s of [-1, 1]) add(box(.05, .06, .09, .015), mMetal, 1.18 + s * .22, -.10, .05, P);
  b.led = add(box(.15, .045, .03, .012), mLedOff, 1.375, .14, .01, { g, cast: false });
  add(box(3.2, .05, 2.28, .015), mDark, 0, -.23, -1.26, P);
  for (const s of [-1, 1]) { add(box(.05, .34, 2.28, .015), mDark, s * 1.575, -.08, -1.26, P); add(box(.03, .05, 2.2, .01), mMetal, s * 1.62, -.10, -1.26, P); }
  add(box(3.1, .34, .05, .015), mDark, 0, -.08, -2.38, P);
  b.card = add(plane(1.86, 1.2), texMat({ rough: .8 }), -.42, -.195, -1.15, { g, decal: true, rot: RX(-Math.PI / 2) });
  add(box(1.92, .012, 1.26, .005), M("#EDEAE3", { rough: .8 }), -.42, -.202, -1.15, P);
  [[.98, -.72, .5, .36], [1.0, -1.34, .42, .5], [.98, -1.86, .56, .2]].forEach(([x, z, a, c], k) => add(box(a, .1, c, .02), k === 1 ? mMetal : mRubber, x, -.16, z, P));
  add(box(.12, .05, .12, .015), mGreen, .62, -.18, -1.86, { g, cast: false });
  // 屏幕盖：铰链在后沿，合上时屏幕朝下，像笔记本
  add(box(3.06, .05, 1.9, .02), mDark, 0, .0, .95, { g: lid });
  b.screen = add(plane(2.94, 1.76), texMat({ emis: .92, rough: .3 }), 0, -.028, .95, { g: lid, decal: true, rot: RX(Math.PI / 2) });
  return b;
});

/* ---------- 贴图内容 */
const ringTex = paint(2048, 2048, (g, w) => {
  const c = w / 2, u = w / 12;   // 地面 12 × 12 单位
  g.strokeStyle = "rgba(21,21,21,.78)"; g.lineWidth = .045 * u; g.beginPath(); g.arc(c, c, 3.75 * u, -Math.PI / 2, Math.PI * 1.25); g.stroke();
  g.lineWidth = .014 * u; g.strokeStyle = "rgba(21,21,21,.4)"; g.beginPath(); g.arc(c, c, 4.12 * u, 0, 7); g.stroke();
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2, L = i % 10 ? .08 : .2; g.beginPath(); g.moveTo(c + Math.cos(a) * 4.12 * u, c + Math.sin(a) * 4.12 * u); g.lineTo(c + Math.cos(a) * (4.12 + L) * u, c + Math.sin(a) * (4.12 + L) * u); g.stroke(); }
  g.fillStyle = GREEN; const a = Math.PI * 1.375; g.beginPath(); g.arc(c + Math.cos(a) * 3.75 * u, c + Math.sin(a) * 3.75 * u, .15 * u, 0, 7); g.fill();
});
const floor = { geo: plane(12, 12), m: mul(T(0, .001, 0), RX(-Math.PI / 2)) };

let term = { line: "ARCHIVE OS READY", sub: NN + " WORKS ON FILE", arc: STILL ? 1 : 0 };
const drawTerm = (g, w, h) => {
  g.fillStyle = "#101110"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = 2; for (let y = 5; y < h; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  mark(g, 160, h / 2, 92, CREAM, INK, term.arc, term.arc >= 1);
  text(g, SITE.en.toUpperCase() + " TERMINAL", 310, 130, `700 68px ${DISPLAY}`, CREAM, 3);
  text(g, term.line, 312, 196, `400 36px ${DISPLAY}`, GREEN, 5);
  text(g, term.sub, 312, 252, `400 30px ${BODY}`, "#9d978c", 2);
};
const termTex = paint(1024, 320, drawTerm);
add(plane(...SCR), texMat({ emis: .95 }), -.52, HY, FRONT + .083, { decal: true, tex: termTex });
add(plane(1.5, .5), texMat({ rough: .5 }), W / 2 + .122, HY - .02, .25, { decal: true, rot: RY(Math.PI / 2), tex: paint(900, 300, (g, w, h) => {
  mark(g, 130, h / 2, 82, INK, PAPER); text(g, SITE.en.toUpperCase(), 268, 150, `700 104px ${DISPLAY}`, INK, 5); text(g, "PERSONAL ARCHIVE OS", 272, 206, `400 34px ${DISPLAY}`, "#6d685e", 7); }) });
add(plane(.5, .62), texMat({ rough: .5 }), W / 2 + .003, TOP - .62, .72, { decal: true, rot: RY(Math.PI / 2), tex: paint(400, 496, (g, w, h) => {
  g.fillStyle = INK; g.fillRect(0, 0, w, h); g.save(); g.beginPath(); g.rect(0, h - 90, w, 90); g.clip(); g.fillStyle = ORANGE; for (let x = -100; x < w + 100; x += 92) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 46, h); g.lineTo(x + 136, h - 90); g.lineTo(x + 90, h - 90); g.fill(); } g.restore();
  text(g, NN, 34, 200, `700 210px ${DISPLAY}`, CREAM); text(g, "WORKS", 40, 278, `700 58px ${DISPLAY}`, CREAM, 8); text(g, "REV. 2027.01", 42, 344, `400 36px ${DISPLAY}`, "#9d978c", 4); }) });

blades.forEach(b => {
  const code = b.id.toUpperCase(), no = String(b.i + 1).padStart(2, "0");
  const face = emb => (g, w, h) => {
    g.fillStyle = DARK; g.fillRect(0, 0, w, h); hatch(g, w, h);
    g.fillStyle = ORANGE; g.fillRect(34, 34, 18, 18); text(g, no, 34, h - 34, `400 34px ${DISPLAY}`, "#8f8a80", 3);
    if (emb) g.drawImage(emb, 128, 40, h - 80, h - 80);
    text(g, code, 350, 172, `700 150px ${DISPLAY}`, CREAM, 6);
    const x = 350 + g.measureText(code).width + 34;
    text(g, b.cn, x, 118, `400 46px ${BODY}`, "#d2cdc2", 3); text(g, b.kind, x + 2, 172, `400 32px ${DISPLAY}`, "#8f8a80", 8);
  };
  b.face.tex = paint(1620, 250, face(null));
  b.card.tex = paint(1116, 720, (g, w, h) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.fillRect(0, 0, 300, 74); text(g, "FILE " + code, 26, 52, `700 38px ${DISPLAY}`, PAPER, 5);
    text(g, no + " / " + NN, w - 40, 54, `400 34px ${DISPLAY}`, "#8a857b", 4, "right");
    g.font = `700 270px ${DISPLAY}`; const k = Math.min(1, (w - 90) / g.measureText(b.big).width);
    text(g, b.big, 40, 420, `700 ${270 * k | 0}px ${DISPLAY}`, INK); g.fillStyle = INK; g.fillRect(44, 492, w - 88, 4);
    text(g, b.small, 44, 584, `400 62px ${BODY}`, "#4a4741"); g.fillStyle = GREEN; g.fillRect(44, 636, 30, 30);
  });
  const blank = (g, w, h) => { g.fillStyle = "#101110"; g.fillRect(0, 0, w, h); hatch(g, w, h, .03); };
  b.screen.tex = paint(1470, 880, blank);
  emblem(b.id, CREAM).then(e => {
    b.face.tex.redo(face(e));
    if (!b.shot) b.screen.tex.redo((g, w, h) => {
      blank(g, w, h); if (e) g.drawImage(e, 90, 170, 540, 540);
      text(g, "SOLEMN", 710, 330, `700 130px ${DISPLAY}`, CREAM, 4); text(g, "LAMENT", 710, 460, `700 130px ${DISPLAY}`, CREAM, 4);
      g.fillStyle = GREEN; g.fillRect(714, 510, 120, 10); text(g, "黑白双枪 · 四个技能 · 联机可用", 712, 600, `400 42px ${BODY}`, "#b5afa4");
    });
    wake();
  });
});
const loadShot = b => {   // 截图等要看了再下
  if (!b.shot || b.loading) return; b.loading = true;
  image(b.shot).then(im => { if (im) b.screen.tex.redo((g, w, h) => { const k = Math.max(w / im.width, h / im.height); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, im.width * k, im.height * k); }); wake(); });
};

/* ============================================================ 镜头与状态 */
const rad = Math.PI / 180, FOV = Math.tan(13 * rad);
const cam = { az: STILL ? 30 : 78, el: 15, ty: 2.55 + (WORKS.length - 5) * .3, tz: 0, tx: 0, d: 1, v: {} };
let drag = { az: 0, el: 0, on: false, moved: 0 }, par = { x: 0, y: 0 }, open = null, hover = null, view, tanX, shift = 0, dist = 14, res = 1, intro = STILL ? 9 : 0;
const spring = (o, k, goal, dt, w = 7) => { const v = o.v[k] || 0, x = o[k] - goal, t = (v + w * x) * dt, e = Math.exp(-w * dt); o.v[k] = (v - w * t) * e; o[k] = goal + (x + t) * e; return Math.abs(o[k] - goal) > 1e-3 || Math.abs(o.v[k]) > 1e-3; };
function step(dt) {
  let busy = false; intro += dt;
  const wide = innerWidth > 1100, b = open;
  const az = (b ? 27 : 32) + drag.az + par.x * 5, el = (b ? 29 : 13) + drag.el + par.y * 3;
  busy = spring(cam, "az", Math.max(-62, Math.min(78, az)), dt, drag.on ? 18 : 4.5) | busy;
  busy = spring(cam, "el", Math.max(3, Math.min(52, el)), dt, drag.on ? 18 : 4.5) | busy;
  busy = spring(cam, "ty", b ? 2.4 + EX * .4 + (b.y - 2 - EX / 2) * .2 : 2.45 + EX / 2, dt, 4) | busy;
  busy = spring(cam, "tz", b ? 1.0 : 0, dt, 4) | busy;
  busy = spring(cam, "d", b ? (wide ? .97 : 1.08) : 1, dt, 4) | busy;
  for (const b of blades) {
    b.v = b.v || {};
    const sel = b === open, ready = intro > b.wait;
    if (!ready) { busy = true; continue; }
    busy = spring(b, "out", sel || b.up > .25 ? 2.4 : b === hover ? .16 : 0, dt, 7) | busy;
    busy = spring(b, "up", sel && b.out > 2.0 ? 1 : 0, dt, sel ? 5.5 : 9) | busy;
    busy = spring(b, "hot", sel || b === hover ? 1 : 0, dt, 12) | busy;
    b.led.mat = sel || b === hover ? mGreen : mLedOff;
  }
  if (term.arc < 1) { const t = Math.min(1, Math.max(0, (intro - .5) / 1.2)); term.arc = 1 - (1 - t) ** 3; term.dirty = true; busy = true; }
  return busy;
}

function resize() {
  const r = stage.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2) * res, w = Math.round(r.width * k), h = Math.round(r.height * k);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const asp = r.width / Math.max(1, r.height), wide = innerWidth > 1100;
  shift = wide ? .43 : 0; tanX = FOV * asp;
  // 竖向放得下整台机器，横向放得下转起来的宽度
  dist = Math.max(((wide ? 3.95 : 3.3) + EX * .55) / FOV, (wide ? 5.0 : 3.35) / tanX);
}
function render() {
  const d = dist * cam.d, a = cam.az * rad, e = cam.el * rad, at = [cam.tx, cam.ty, cam.tz];
  const eye = [at[0] + Math.sin(a) * Math.cos(e) * d, at[1] + Math.sin(e) * d, at[2] + Math.cos(a) * Math.cos(e) * d];
  view = look(eye, at); view.eye = eye;
  const n = d - 9, f = d + 12, P = new Float32Array([1 / tanX, 0, 0, 0, 0, 1 / FOV, 0, 0, -shift, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]), VP = mul(P, view.m);
  for (const b of blades) { b.g.m = T(0, b.y, FRONT + .03 + b.out); b.lid.m = mul(mul(b.g.m, T(0, .17, -2.08)), RX(-b.up * 94 * rad)); }
  for (const m of meshes) m.w = mul(m.g.m, m.m);

  gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(depthP.p); gl.uniformMatrix4fv(depthP.u.uVP, false, LVP);
  for (const m of meshes) if (m.cast) { gl.uniformMatrix4fv(depthP.u.uM, false, m.w); gl.bindVertexArray(m.geo.vao); gl.drawElements(gl.TRIANGLES, m.geo.n, gl.UNSIGNED_SHORT, 0); }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const u = mainP.u; gl.useProgram(mainP.p);
  gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uL, false, LVP); gl.uniform3fv(u.uCam, eye); gl.uniform3fv(u.uSun, SUN);
  gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uDepth, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex); gl.activeTexture(gl.TEXTURE0);
  const draw = m => {
    const t = m.mat; gl.uniform3fv(u.uCol, t.col); gl.uniform1f(u.uRough, t.rough); gl.uniform1f(u.uMetal, t.metal); gl.uniform1f(u.uEmis, t.emis); gl.uniform1f(u.uAO, t.ao); gl.uniform1f(u.uHi, m.hi ? m.hi() : 0);
    gl.uniform1i(u.uTexed, m.tex ? 1 : 0); gl.bindTexture(gl.TEXTURE_2D, m.tex ? m.tex.tex : ringTex.tex);
    gl.uniformMatrix4fv(u.uM, false, m.w); gl.bindVertexArray(m.geo.vao); gl.drawElements(gl.TRIANGLES, m.geo.n, gl.UNSIGNED_SHORT, 0);
  };
  gl.uniform1i(u.uFloor, 0); for (const m of meshes) if (!m.decal) draw(m);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.uniform1i(u.uFloor, 1); gl.bindTexture(gl.TEXTURE_2D, ringTex.tex); gl.uniformMatrix4fv(u.uM, false, floor.m); gl.bindVertexArray(floor.geo.vao); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  gl.uniform1i(u.uFloor, 0); for (const m of meshes) if (m.decal) draw(m);
  gl.depthMask(true);
}
blades.forEach(b => b.face.hi = () => b.hot);

/* ---------- 只在有东西动、并且首屏看得见时才画 */
let raf = 0, last = 0, seen = true, prev = 0, slow = 0;
function frame(now) {
  raf = 0; let dt = Math.min(.25, (now - last) / 1000 || .016), busy = false; last = now;
  while (dt > 0) { busy = step(Math.min(dt, 1 / 60)); dt -= 1 / 60; }
  if (term.dirty) { term.dirty = false; termTex.redo(drawTerm); }
  // 连续掉帧就降一档分辨率（后台标签页那种一秒一帧不算）
  const gap = now - prev; prev = now; if (gap > 26 && gap < 150) slow++; else if (gap < 20) slow = Math.max(0, slow - 1);
  if (slow > 14 && res > .6) { res -= .2; slow = 0; resize(); }
  render(); if (busy && seen) raf = requestAnimationFrame(frame);
}
function wake() { if (!raf && seen) { last = performance.now() - 16; raf = requestAnimationFrame(frame); } }
new IntersectionObserver(e => { seen = e[0].isIntersecting; wake(); }).observe(stage);
new ResizeObserver(() => { resize(); wake(); }).observe(stage);

/* ============================================================ 交互 */
function pick(ev) {
  const r = canvas.getBoundingClientRect(), nx = (ev.clientX - r.left) / r.width * 2 - 1 - shift, ny = 1 - (ev.clientY - r.top) / r.height * 2;
  const dir = [0, 1, 2].map(i => -view.z[i] + view.x[i] * nx * tanX + view.y[i] * ny * FOV);
  const hit = (lo, hi) => { let a = 0, b = 1e9; for (let i = 0; i < 3; i++) { const p = (lo[i] - view.eye[i]) / dir[i], q = (hi[i] - view.eye[i]) / dir[i]; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } return a < b ? a : 1e9; };
  let best = null, t = Math.min(hit([-W / 2, 0, -FRONT], [W / 2, TOP, FRONT]), hit([-W / 2 - .1, TOP, -FRONT], [W / 2 + .1, TOP + HEAD, FRONT]));
  for (const b of blades) {
    const z = FRONT + .05 + b.out; let k = hit([-1.65, b.y - BH / 2, FRONT], [1.65, b.y + BH / 2, z]);
    if (b.up > .5) k = Math.min(k, hit([-1.53, b.y, z - 2.25], [1.53, b.y + 2.05, z - 2.1]));
    if (k < t) { t = k; best = b; }
  }
  return best;
}
const panel = document.getElementById("h3panel"), slotBtns = [...document.querySelectorAll(".slot")];
const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; };
function select(b) {
  open = b; hero.classList.toggle("opened", !!b);
  slotBtns.forEach((s, i) => s.setAttribute("aria-pressed", b === blades[i]));
  drag.az = drag.el = 0;
  term.line = b ? "READING " + b.id.toUpperCase() : "ARCHIVE OS READY"; term.sub = b ? b.cn : NN + " WORKS ON FILE"; termTex.redo(drawTerm);
  panel.replaceChildren();
  if (b) {
    loadShot(b);
    const src = document.getElementById(b.id), row = [...src.querySelectorAll("table.info tr")].find(r => r.cells[0].textContent === "STACK");
    const x = el("button", "h3-x", "×"); x.type = "button"; x.setAttribute("aria-label", "合上抽屉"); x.onclick = () => select(null);
    panel.append(x, el("h3", "", src.querySelector("h3").textContent), el("p", "", src.querySelector(".plain").textContent));
    if (row) panel.append(el("p", "h3-stack", row.cells[1].textContent));
    const links = el("div", "h3-links"), go = el("a", "btn", "看完整档案"); go.href = "#" + b.id; links.append(go);
    src.querySelectorAll("a.btn").forEach(a => { const c = el("a", "h3-lab", a.textContent.replace("OPEN LAB · ", "") + " ↗"); c.href = a.href; c.target = "_blank"; c.rel = "noopener"; links.append(c); });
    panel.append(links);
  }
  wake();
}
slotBtns.forEach((s, i) => { s.onclick = () => select(open === blades[i] ? null : blades[i]); s.onpointerenter = () => { hover = blades[i]; wake(); }; s.onpointerleave = () => { hover = null; wake(); }; });
canvas.addEventListener("pointerdown", e => { drag.on = true; drag.moved = 0; drag.x = e.clientX; drag.y = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", e => {
  if (drag.on) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 5) { const a = open ? 27 : 32, l = open ? 29 : 13; drag.az = Math.max(-62 - a, Math.min(78 - a, drag.az - dx * .32)); if (e.pointerType === "mouse") drag.el = Math.max(3 - l, Math.min(52 - l, drag.el + dy * .22)); hover = null; canvas.style.cursor = "grabbing"; }
  } else if (view && e.pointerType === "mouse") { hover = pick(e); canvas.style.cursor = hover ? "pointer" : "grab"; }
  wake();
});
canvas.addEventListener("pointerup", e => { const click = drag.on && drag.moved <= 5; drag.on = false; canvas.style.cursor = "grab"; if (click && view) { const b = pick(e); select(b && b !== open ? b : null); } wake(); });
canvas.addEventListener("pointercancel", () => { drag.on = false; wake(); });
canvas.addEventListener("pointerleave", () => { if (!drag.on) { hover = null; wake(); } });
if (!STILL) hero.addEventListener("pointermove", e => { if (e.pointerType !== "mouse" || drag.on) return; par.x = -(e.clientX / innerWidth - .5); par.y = e.clientY / innerHeight - .5; wake(); });
addEventListener("keydown", e => { if (e.key === "Escape" && open) select(null); });
canvas.addEventListener("webglcontextlost", () => hero.classList.remove("on3d", "opened"));   // 显卡上下文丢了就退回人员卡

hero.classList.add("on3d"); resize(); wake();
})();
