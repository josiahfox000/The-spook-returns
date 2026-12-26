// WebGL2 renderer. Pass 1 lays down color plus "where on the floor does this stand"; pass 2 lights it; pass 3 adds see-through things.
import atlas from './atlas.json';
export const VH = 222,
  PAD = 80; // room pictures have this much spare wall on each side
const MAXB = 8,
  MAXG = 14,
  MAXO = 18;
const QUAD_VS = `#version 300 es
in vec2 p; in vec2 uv; in vec4 q; out vec2 vuv; out vec4 vq; out float vy; uniform float vw;
void main(){ vuv=uv; vq=q; vy=p.y; gl_Position=vec4(p.x/vw*2.-1., 1.-p.y/${VH}.*2., 0., 1.); }`;
const G_FS = `#version 300 es
precision highp float; in vec2 vuv; in vec4 vq; in float vy; uniform sampler2D tex; uniform bool room;
layout(location=0) out vec4 c; layout(location=1) out vec4 d;
void main(){ vec4 t=texture(tex,vuv); if(!room&&t.a<.5) discard; float g=room?max(vy,86.):vq.x; c=vec4(t.rgb,1.); d=vec4(g/255., clamp((g-vy)/255.,0.,1.), vq.y, vq.z); }`;
const FULL_VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;
const LIGHT_FS = `#version 300 es
precision highp float; uniform sampler2D tc, td; out vec4 o; uniform float ox;
uniform int nb, ng, no; uniform vec4 beam[${MAXB}]; uniform vec4 glow[${MAXG}]; uniform vec4 gcol[${MAXG}]; uniform vec4 occ[${MAXO}];
uniform vec3 amb; uniform vec4 moon[4]; uniform int nm; uniform vec3 mooncol;
float hash(vec2 v){ return fract(sin(dot(floor(v),vec2(127.1,311.7)))*43758.5453); }
float streak(vec2 v){ vec2 a=v/vec2(9.,2.); vec2 f=fract(a); return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),f.x),f.y); }
float vis(vec2 l, vec2 t){ vec2 d=t-l; for(int i=0;i<no;i++){ vec4 b=occ[i]; vec2 a=(b.xy-l)/d, c=(b.zw-l)/d; vec2 mn=min(a,c), mx=max(a,c); float n=max(max(mn.x,mn.y),0.), f=min(min(mx.x,mx.y),.985); if(n<f) return 0.; } return 1.; }
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy); vec3 a=texelFetch(tc,px,0).rgb; vec4 d=texelFetch(td,px,0);
  float x=gl_FragCoord.x-ox, y=${VH}.-gl_FragCoord.y, g=floor(d.x*255.+.5), h=d.y*255.;
  if(d.z>.5){ o=vec4(a*d.w,1.); return; }
  vec2 t=vec2(x, g-.6); vec3 L=amb*(1.-.35*clamp(h/110.,0.,1.));
  for(int i=0;i<nb;i++){ vec4 b=beam[i]; vec2 v=vec2(x-b.x,(g-b.y)*1.39); float r=length(v)+1.; float an=abs(mod(atan(v.y,v.x)-b.z+9.42477796,6.28318531)-3.14159265);
    float c=clamp((.42-an)/.1,0.,1.)*clamp(1.25-r/285.,0.,1.)*1.75; if(c<=0.) continue; c*=.55+.45*clamp(1.4-an/.42,0.,1.); c*=clamp(1.-(h-30.-r*.42)/28.,.12,1.); L+=c*b.w*vis(b.xy+vec2(.013,.017),t)*vec3(1.,.86,.62); }
  for(int i=0;i<ng;i++){ vec4 b=glow[i]; vec3 v=vec3(x-b.x,(g-b.y)*1.5,(h-b.z)*.8); float k=clamp(1.-length(v)/b.w,0.,1.); L+=k*k*gcol[i].w*gcol[i].rgb; }
  if(h<.5) for(int i=0;i<nm;i++){ float f=(y-88.)/64.; float cx=moon[i].x-f*f*0.-f*44.; if(f>0.&&f<1.&&abs(x-cx)<20.+f*8.) L+=mooncol*(1.-f*.65); }
  if(h>.5) L+=mooncol*.12;
  float m=max(L.r,max(L.g,L.b))+1e-5; float j=(streak(vec2(x,y))-.5)*.16; float q=floor(clamp(m+j*min(m*2.,1.),0.,1.7)*9.+.5)/9.; L*=max(q,min(m,.07))/m;
  vec3 c=a*L; o=vec4(floor(c*42.+.5)/42.,1.);
}`;
const OVER_FS = `#version 300 es
precision highp float; in vec2 vuv; in vec4 vq; in float vy; uniform sampler2D tex; out vec4 o;
void main(){ vec4 t=texture(tex,vuv); if(t.a<.5) discard; float l=dot(t.rgb,vec3(.35,.5,.15)); vec3 c=vq.w>.5?mix(vec3(.18,.34,.42),vec3(.78,.98,1.),l):t.rgb; o=vec4(c*vq.z,vq.z); }`;
const load = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('picture ' + src));
    i.src = src;
  });
export const sprite = (n) => atlas.s[n];
export async function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('webgl');
  const pics = await Promise.all(['art/atlas.png', ...Array.from({ length: 9 }, (_, i) => `art/room${i}.png`)].map(load));
  let R;
  function setup() {
    const prog = (v, f) => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const o = gl.createShader(t);
        gl.shaderSource(o, s);
        gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o));
        gl.attachShader(p, o);
      }
      ['p', 'uv', 'q'].forEach((a, i) => gl.bindAttribLocation(p, i, a));
      gl.linkProgram(p);
      const u = {};
      return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
    };
    const tex = (img, w, h) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      img ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      return t;
    };
    R = { g: prog(QUAD_VS, G_FS), l: prog(FULL_VS, LIGHT_FS), o: prog(QUAD_VS, OVER_FS), pics: pics.map((i) => tex(i)), buf: gl.createBuffer(), full: gl.createBuffer(), fb: gl.createFramebuffer(), vw: 0, tex };
    gl.bindBuffer(gl.ARRAY_BUFFER, R.full);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  }
  setup();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => (setup(), size(canvas.width)));
  function size(vw) {
    if (R.vw === vw && canvas.width === vw) return;
    canvas.width = R.vw = vw;
    canvas.height = VH;
    if (R.c) gl.deleteTexture(R.c), gl.deleteTexture(R.d);
    R.c = R.tex(null, vw, VH);
    R.d = R.tex(null, vw, VH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.c, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, R.d, 0);
  }
  const arr = [];
  const quad = (x0, y0, x1, y1, u0, v0, u1, v1, a, b, c, d) => {
    for (const [x, y, u, v] of [[x0, y0, u0, v0], [x1, y0, u1, v0], [x0, y1, u0, v1], [x1, y0, u1, v0], [x1, y1, u1, v1], [x0, y1, u0, v1]]) arr.push(x, y, u, v, a, b, c, d);
  };
  // s: {n, x, y, g?, flip?, glow?, a?, ghost?}  y is where the feet are drawn, g where they stand (defaults to y)
  const put = (s, ox) => {
    const [ax, ay, w, h, cx, cy] = atlas.s[s.n];
    const x = Math.round(s.x + ox) - (s.flip ? w - cx : cx),
      y = Math.round(s.y) - cy,
      u0 = ax / atlas.w,
      u1 = (ax + w) / atlas.w;
    quad(x, y, x + w, y + h, s.flip ? u1 : u0, ay / atlas.h, s.flip ? u0 : u1, (ay + h) / atlas.h, Math.round(s.g ?? s.y), s.glow ? 1 : 0, s.a ?? 1, s.ghost ? 1 : 0);
  };
  const flush = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, R.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
    for (const [i, n, o] of [[0, 2, 0], [1, 2, 8], [2, 4, 16]]) gl.enableVertexAttribArray(i), gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o);
    gl.drawArrays(gl.TRIANGLES, 0, arr.length / 8);
    arr.length = 0;
  };
  const vec = (P, n, list, max) => {
    const f = new Float32Array(max * 4);
    list.slice(0, max).forEach((v, i) => f.set(v, i * 4));
    gl.uniform4fv(P.u(n), f);
    return Math.min(max, list.length);
  };
  return {
    size,
    draw(f) {
      if (gl.isContextLost() || !R.vw) return;
      const vw = R.vw,
        ox = Math.floor((vw - 480) / 2);
      gl.viewport(0, 0, vw, VH);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, R.fb);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.useProgram(R.g.p);
      gl.uniform1f(R.g.u('vw'), vw);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(R.g.u('tex'), 0);
      gl.bindTexture(gl.TEXTURE_2D, R.pics[1 + f.room]);
      gl.uniform1i(R.g.u('room'), 1);
      quad(ox - PAD, 0, ox - PAD + 640, VH, 0, 0, 1, 1, 0, 0, 1, 0);
      flush();
      gl.bindTexture(gl.TEXTURE_2D, R.pics[0]);
      gl.uniform1i(R.g.u('room'), 0);
      for (const s of f.sprites) put(s, ox);
      if (arr.length) flush();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(R.l.p);
      gl.disableVertexAttribArray(1);
      gl.disableVertexAttribArray(2);
      gl.bindBuffer(gl.ARRAY_BUFFER, R.full);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, R.c);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, R.d);
      gl.activeTexture(gl.TEXTURE0);
      const P = R.l;
      gl.uniform1i(P.u('tc'), 0);
      gl.uniform1i(P.u('td'), 1);
      gl.uniform1f(P.u('ox'), ox);
      gl.uniform1i(P.u('nb'), vec(P, 'beam', f.beams, MAXB));
      gl.uniform1i(P.u('no'), vec(P, 'occ', f.blocks, MAXO));
      vec(P, 'gcol', f.glows.map((g) => g.slice(4)), MAXG);
      gl.uniform1i(P.u('ng'), vec(P, 'glow', f.glows.map((g) => g.slice(0, 4)), MAXG));
      gl.uniform1i(P.u('nm'), vec(P, 'moon', f.moons.map((x) => [x, 0, 0, 0]), 4));
      gl.uniform3fv(P.u('amb'), f.amb);
      gl.uniform3fv(P.u('mooncol'), f.moon);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!f.over.length) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(R.o.p);
      gl.uniform1f(R.o.u('vw'), vw);
      gl.uniform1i(R.o.u('tex'), 0);
      gl.bindTexture(gl.TEXTURE_2D, R.pics[0]);
      for (const s of f.over) put(s, ox);
      flush();
    },
  };
}
