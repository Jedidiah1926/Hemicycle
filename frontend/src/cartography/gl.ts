// WebGL2로 지도를 그린다. 도형은 한 번만 올리고, 색과 소속은 작은 텍스처 한 줄만 고쳐 쓴다.
import { pickLevel, visible, type Mesh } from './mesh'
import { PATTERNS, TILE, tiles } from './patterns'
import { RISE, slopes, sun, tint, type Height } from './relief'
import { FACETS, LINES, linesAt, PAINT, type Style } from './style'

/** 카메라: 지도 좌표(원점 기준) 가운데, 지도 단위 하나의 기기 픽셀 수, 그림판의 기기 픽셀 크기 */
export interface Camera { x: number; y: number; scale: number; width: number; height: number; ratio: number }
export interface GlStats { buffers: number; textures: number; bytes: number; triangles: number; segments: number; calls: number }

const HEAD = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp usampler2D;\n'
const PAINT_W = 2048
// 지도 좌표 → 화면. view = 배율 x · y, 가운데 x · y / size = 그림판 크기
const VIEW = 'uniform vec4 view; uniform vec2 size; vec4 place(vec2 p, float z) { vec2 s = (p - view.zw) * view.xy / size * 2.0; return vec4(s.x, -s.y, z, 1.0); }\n'
const FILL_V = HEAD + VIEW + `
layout(location=0) in vec2 pos; layout(location=1) in uint prov;
uniform sampler2D paint; uniform float count; uniform float ink;
flat out vec4 color; flat out vec4 mark; out vec2 at;
void main() {
  int i = int(prov) * 2;
  color = texelFetch(paint, ivec2(i % ${PAINT_W}, i / ${PAINT_W}), 0); i++;
  mark = texelFetch(paint, ivec2(i % ${PAINT_W}, i / ${PAINT_W}), 0);
  at = pos * view.xy / ink;
  gl_Position = place(pos, 1.0 - 2.0 * (float(prov) + 1.0) / (count + 2.0));
}`
const FILL_F = HEAD + `
flat in vec4 color; flat in vec4 mark; in vec2 at; uniform sampler2DArray stamps; out vec4 o;
void main() {
  if (color.a <= 0.0) discard;
  float k = mark.a > 0.0 ? texture(stamps, vec3(at, floor(mark.a * 255.0 + 0.5))).r : 0.0;
  vec3 c = mix(color.rgb, mark.rgb, k);
  float a = max(color.a, k);
  o = vec4(c * a, a);
}`
const LINE_V = HEAD + VIEW + `
layout(location=0) in vec2 corner; layout(location=1) in vec4 ends; layout(location=2) in float from; layout(location=3) in uvec2 pair;
uniform usampler2D facets; uniform vec4 style[6]; uniform vec4 tint[6]; uniform vec2 band; uniform float ratio;
flat out vec4 color; flat out vec3 dash; out vec2 local; flat out float len; flat out float half_;
uvec4 facet(uint i) { return texelFetch(facets, ivec2(int(i) % 1024, int(i) / 1024), 0); }
void main() {
  int c = 5;
  if (pair.y == 0xffffffffu) c = 0;
  else { uvec4 a = facet(pair.x), b = facet(pair.y);
    if (a.x != b.x && style[1].x > 0.0) c = 1; else if (a.y != b.y && style[2].x > 0.0) c = 2; else if (a.z != b.z && style[3].x > 0.0) c = 3; else if (a.w != b.w && style[4].x > 0.0) c = 4; }
  float w = style[c].x * ratio;
  if (w <= 0.0 || float(c) < band.x || float(c) > band.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 a = ends.xy * view.xy, b = ends.zw * view.xy, d = b - a; len = length(d);
  vec2 u = len > 0.0 ? d / len : vec2(1.0, 0.0), n = vec2(-u.y, u.x);
  half_ = w * 0.5; float r = half_ + 1.0;
  float along = mix(-r, len + r, corner.x), side = corner.y * r;
  local = vec2(along, side);
  color = tint[c]; dash = vec3(style[c].y * ratio, style[c].z * ratio, from * view.x);
  gl_Position = place((a + u * along + n * side) / view.xy, 0.0);
}`
const LINE_F = HEAD + `
flat in vec4 color; flat in vec3 dash; in vec2 local; flat in float len; flat in float half_; out vec4 o;
void main() {
  float along = dash.x > 0.0 ? local.x : clamp(local.x, 0.0, len);
  float d = length(vec2(local.x - clamp(along, 0.0, len), local.y));
  float a = clamp(half_ + 0.5 - d, 0.0, 1.0) * color.a;
  if (dash.x > 0.0) { if (local.x < 0.0 || local.x > len) discard; if (mod(dash.z + local.x, dash.x + dash.y) > dash.x) discard; }
  if (a <= 0.003) discard;
  o = vec4(color.rgb * a, a);
}`
// 네모 하나 (box = 지도 좌표). uv는 그림 좌표
const QUAD_V = HEAD + VIEW + `layout(location=0) in vec2 corner; uniform vec4 box; out vec2 uv; void main() { uv = vec2(corner.x, corner.y * 0.5 + 0.5); gl_Position = place(box.xy + uv * box.zw, 0.0); }`
const IMAGE_F = HEAD + `in vec2 uv; uniform sampler2D image; uniform float opacity; out vec4 o; void main() { o = texture(image, uv) * opacity; }`
const HEIGHT = `
uniform sampler2D ground; uniform sampler2D slope;
float high(vec2 uv) { vec2 s = vec2(textureSize(ground, 0)), p = uv * s - 0.5, f = fract(p); ivec2 i = ivec2(floor(p)), m = ivec2(s) - 1;
  float a = texelFetch(ground, clamp(i, ivec2(0), m), 0).r, b = texelFetch(ground, clamp(i + ivec2(1, 0), ivec2(0), m), 0).r, c = texelFetch(ground, clamp(i + ivec2(0, 1), ivec2(0), m), 0).r, d = texelFetch(ground, clamp(i + ivec2(1, 1), ivec2(0), m), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
`
const RELIEF_F = HEAD + HEIGHT + `
in vec2 uv; uniform float opacity; uniform vec3 light; uniform vec4 box; uniform float rise; uniform float shadows; out vec4 o;
void main() {
  vec4 g = texture(slope, uv);
  if (g.b < 0.01) discard;
  float d = (dot(vec2(-g.r, -g.g), light.xy) + light.z) / sqrt(dot(g.rg, g.rg) + 1.0) - light.z;
  float a = min(1.0, abs(d) * (d > 0.0 ? 0.9 : 1.3)), v = d > 0.0 ? 1.0 : 0.0;
  if (shadows > 0.0) {
    float z = max(0.0, high(uv)) * rise, l = length(light.xy), t = light.z / max(l, 0.001), far = min(5000.0 * rise / t, box.z * 0.25), dark = 0.0;
    vec2 way = light.xy / max(l, 0.001);
    for (int i = 1; i <= 40; i++) {
      float s = far * pow(float(i) / 40.0, 1.5); vec2 p = uv + way * s / box.zw;
      if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) break;
      dark = max(dark, smoothstep(0.0, 400.0 * rise, max(0.0, high(p)) * rise - z - t * s - 25.0 * rise));
    }
    float k = dark * 0.55; v = v * a * (1.0 - k); a = a + k - a * k; v = a > 0.0 ? v / a : 0.0;
  }
  a *= opacity * g.b; o = vec4(vec3(v) * a, a);
}`
const CONTOUR_F = HEAD + HEIGHT + `
in vec2 uv; uniform float opacity; uniform float interval; uniform vec3 color; uniform float ratio; out vec4 o;
void main() {
  float m = texture(slope, uv).b; if (m < 0.5) discard;
  float v = high(uv) / interval, g = fwidth(v); if (g < 1e-5) discard; // 평평한 곳이 통째로 선이 되지 않게
  float w = g, k = floor(v + 0.5), d = abs(v - k) / w;
  float thick = mod(k, 5.0) == 0.0 ? 0.9 : 0.35;
  float a = clamp(thick * ratio + 0.5 - d, 0.0, 1.0) * opacity * (1.0 - smoothstep(0.25, 0.6, w));
  if (a < 0.004) discard; o = vec4(color * a, a);
}`
// 3D: 평면으로 그린 그림을 격자에 입히고 높이만큼 위로 올린다
const DRAPE_V = HEAD + HEIGHT + `
layout(location=0) in vec2 cell; uniform vec4 view; uniform vec2 size; uniform vec4 box; uniform float extra; uniform float lift; out vec2 uv;
void main() {
  vec2 full = vec2(size.x, size.y + extra), px = cell * full; uv = vec2(cell.x, 1.0 - cell.y);
  vec2 p = (px - size * 0.5) / view.xy + view.zw, q = (p - box.xy) / box.zw;
  float z = q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ? 0.0 : max(0.0, high(q)) * lift;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - (px.y - z) / size.y * 2.0, 1.0 - 2.0 * cell.y, 1.0);
}`
const DRAPE_F = HEAD + 'in vec2 uv; uniform sampler2D image; out vec4 o; void main() { o = texture(image, uv); }'

export function supportsGl(): { ok: boolean; software: boolean; name: string } {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2')
    if (!gl) return { ok: false, software: false, name: '' }
    const e = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { ok: true, software: /swiftshader|llvmpipe|softpipe|basic render|software/i.test(name), name }
  } catch { return { ok: false, software: false, name: '' } }
}
export function createGl(canvas: HTMLCanvasElement, lost: () => void, smooth: boolean) {
  const found = canvas.getContext('webgl2', { alpha: true, antialias: smooth, depth: true, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' })
  if (!found) throw new Error('webgl2')
  const gl: WebGL2RenderingContext = found
  let gone = false
  const onLost = (e: Event) => { e.preventDefault(); if (!gone) { gone = true; lost() } }
  canvas.addEventListener('webglcontextlost', onLost)
  // ----- 프로그램 -----
  const programs: WebGLProgram[] = []
  const program = (v: string, f: string) => {
    const p = gl.createProgram()!, parts = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const
    const made = parts.map(([t, s]) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x })
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(made.map((x) => gl.getShaderInfoLog(x)).join('\n') + gl.getProgramInfoLog(p))
    made.forEach((x) => gl.deleteShader(x))
    programs.push(p)
    const at = new Map<string, WebGLUniformLocation | null>()
    return { use: () => gl.useProgram(p), u: (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n)! } }
  }
  const fill = program(FILL_V, FILL_F), line = program(LINE_V, LINE_F), image = program(QUAD_V, IMAGE_F)
  let relief: ReturnType<typeof program> | null = null, contour: ReturnType<typeof program> | null = null, drape: ReturnType<typeof program> | null = null
  // ----- 자원 -----
  const held = { buffers: new Map<WebGLBuffer, number>(), textures: new Map<WebGLTexture, number>() }
  const buffer = (data: ArrayBufferView<ArrayBuffer>, target: number = gl.ARRAY_BUFFER) => { const b = gl.createBuffer()!; gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); held.buffers.set(b, data.byteLength); return b }
  const texture = (bytes: number, filter: number, wrap: number, target: number = gl.TEXTURE_2D) => { const t = gl.createTexture()!; gl.bindTexture(target, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(target, k, v); held.textures.set(t, bytes); return t }
  const dropT = (t: WebGLTexture | null) => { if (t) { gl.deleteTexture(t); held.textures.delete(t) } }
  const corner = buffer(new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]))
  interface Part { fill: WebGLVertexArrayObject; line: WebGLVertexArrayObject; seg: WebGLBuffer; pair: WebGLBuffer; buffers: WebGLBuffer[] }
  let mesh: Mesh | null = null, parts: Part[] = [], facets: WebGLTexture | null = null, paints = new Map<string, { t: WebGLTexture; revision: number; data: Uint8Array }>(), stamps: WebGLTexture | null = null
  let ground: { of: Height; t: WebGLTexture } | null = null, slope: { of: Height; k: number; t: WebGLTexture } | null = null, backdrop: { t: WebGLTexture; box: number[] } | null = null, land: { of: Height; stops: string; t: WebGLTexture } | null = null, streams: { of: unknown; list: { v: WebGLVertexArrayObject; b: WebGLBuffer[]; n: number; width: number }[] } | null = null
  let sheet: { f: WebGLFramebuffer; t: WebGLTexture; d: WebGLRenderbuffer; w: number; h: number } | null = null, grid: { v: WebGLVertexArrayObject; b: WebGLBuffer[]; n: number; w: number; h: number } | null = null
  const quad = gl.createVertexArray()!
  gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null)
  const stats = { triangles: 0, segments: 0, calls: 0 }
  const dropStreams = () => { streams?.list.forEach((s) => { gl.deleteVertexArray(s.v); s.b.forEach((b) => { gl.deleteBuffer(b); held.buffers.delete(b) }) }); streams = null }
  const clearMap = () => {
    for (const p of parts) { gl.deleteVertexArray(p.fill); gl.deleteVertexArray(p.line); for (const b of p.buffers) { gl.deleteBuffer(b); held.buffers.delete(b) } }
    parts = []; dropT(facets); facets = null
    for (const p of paints.values()) dropT(p.t)
    paints.clear(); dropT(ground?.t ?? null); dropT(slope?.t ?? null); dropT(land?.t ?? null); ground = slope = land = null; dropStreams(); mesh = null
  }
  const dropGrid = () => { if (grid) { gl.deleteVertexArray(grid.v); grid.b.forEach((b) => { gl.deleteBuffer(b); held.buffers.delete(b) }); grid = null } }
  const dropSheet = () => { if (sheet) { gl.deleteFramebuffer(sheet.f); gl.deleteRenderbuffer(sheet.d); dropT(sheet.t); sheet = null } }

  return {
    get mesh() { return mesh },
    setMesh(m: Mesh | null) {
      clearMap(); mesh = m
      if (!m) return
      parts = m.levels.map((l) => {
        const f = gl.createVertexArray()!, n = gl.createVertexArray()!
        gl.bindVertexArray(f)
        const pos = buffer(l.pos as Float32Array<ArrayBuffer>); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
        const prov = buffer(l.prov as Uint32Array<ArrayBuffer>); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 0, 0)
        const index = buffer(l.index as Uint32Array<ArrayBuffer>, gl.ELEMENT_ARRAY_BUFFER)
        gl.bindVertexArray(n)
        gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
        const seg = buffer(l.seg as Float32Array<ArrayBuffer>), pair = buffer(l.pair as Uint32Array<ArrayBuffer>)
        for (const k of [1, 2, 3]) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1) }
        gl.bindVertexArray(null)
        return { fill: f, line: n, seg, pair, buffers: [pos, prov, index, seg, pair] }
      })
    },
    setFacets(f: Uint16Array) {
      const rows = Math.max(1, Math.ceil(f.length / FACETS / 1024)), full = new Uint16Array(rows * 1024 * FACETS)
      full.set(f); dropT(facets); facets = texture(full.byteLength, gl.NEAREST, gl.CLAMP_TO_EDGE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16UI, 1024, rows, 0, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, full)
    },
    setImage(bitmap: ImageBitmap | null, box: number[]) {
      dropT(backdrop?.t ?? null); backdrop = null
      if (!bitmap) return
      const t = texture(bitmap.width * bitmap.height * 4, gl.LINEAR, gl.CLAMP_TO_EDGE)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      backdrop = { t, box }
    },
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    draw(s: Style, height: Height | null, cam: Camera) {
      if (gone || !mesh || !facets) return
      const m = mesh, tilt = height && s.tilt > 0 ? (s.tilt * Math.PI) / 180 : 0, span = Math.max(...m.size), rise = (s.light.exaggerate * RISE * span) / 5000
      const view: [number, number, number, number] = [cam.scale, cam.scale * Math.cos(tilt), cam.x, cam.y], extra = tilt ? Math.ceil(maxRise(height!) * rise * Math.sin(tilt) * cam.scale) : 0
      stats.triangles = stats.segments = stats.calls = 0
      if (canvas.width !== cam.width || canvas.height !== cam.height) { canvas.width = cam.width; canvas.height = cam.height }
      const H = cam.height + Math.min(extra, cam.height)
      if (tilt) {
        if (sheet?.w !== cam.width || sheet.h !== H) {
          dropSheet()
          const t = texture(cam.width * H * 4, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cam.width, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
          const f = gl.createFramebuffer()!, d = gl.createRenderbuffer()!
          gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
          gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, cam.width, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d)
          sheet = { f, t, d, w: cam.width, h: H }
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.f)
      } else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); dropSheet(); dropGrid() }
      // 아래로 늘어난 그림판에서도 가운데는 같은 곳이다
      const fh = tilt ? H : cam.height, flat: typeof view = tilt ? [view[0], view[1], cam.x, cam.y + (fh - cam.height) / 2 / view[1]] : view
      gl.viewport(0, 0, cam.width, fh); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      const hw = cam.width / 2 / flat[0] + 6 / flat[0], hh = fh / 2 / flat[1] + 6 / flat[1], box: [number, number, number, number] = [flat[2] - hw, flat[3] - hh, flat[2] + hw, flat[3] + hh], at = pickLevel(m, 1 / cam.scale), part = parts[at]
      const setView = (p: ReturnType<typeof program>) => { p.use(); gl.uniform4f(p.u('view'), ...flat); gl.uniform2f(p.u('size'), cam.width, fh) }
      const bind = (unit: number, t: WebGLTexture, loc: WebGLUniformLocation, target: number = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); gl.uniform1i(loc, unit) }
      const withLand = (p: ReturnType<typeof program>, h: Height) => { bind(0, groundOf(h), p.u('ground')); bind(1, slopeOf(h, span, s.light.exaggerate), p.u('slope')); gl.uniform4f(p.u('box'), ...h.box) }
      const used = new Set<string>()
      for (const sh of s.sheets) {
        if (sh.kind === 'fill') {
          used.add(sh.id)
          setView(fill)
          if (!stamps) {
            const list = tiles(), all = new Uint8Array(TILE * TILE * list.length); list.forEach((t, i) => all.set(t, i * TILE * TILE))
            stamps = texture(all.length, gl.LINEAR, gl.REPEAT, gl.TEXTURE_2D_ARRAY); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
            gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, TILE, TILE, PATTERNS.length, 0, gl.RED, gl.UNSIGNED_BYTE, all)
          }
          gl.activeTexture(gl.TEXTURE0)
          bind(0, paintOf(sh.id, sh.paint, sh.revision), fill.u('paint')); bind(1, stamps, fill.u('stamps'), gl.TEXTURE_2D_ARRAY)
          gl.uniform1f(fill.u('count'), m.count); gl.uniform1f(fill.u('ink'), (TILE * cam.ratio) / 2)
          gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.DEPTH_BUFFER_BIT)
          gl.bindVertexArray(part.fill)
          for (const [a, b] of visible(m, at, box, 0)) { gl.drawElements(gl.TRIANGLES, b - a, gl.UNSIGNED_INT, a * 4); stats.calls++; stats.triangles += (b - a) / 3 }
          gl.disable(gl.DEPTH_TEST)
        } else if (sh.kind === 'image' && backdrop) {
          setView(image); bind(0, backdrop.t, image.u('image')); gl.uniform4f(image.u('box'), ...(backdrop.box as [number, number, number, number])); gl.uniform1f(image.u('opacity'), sh.opacity)
          gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); stats.calls++
        } else if (sh.kind === 'ground' && height) {
          setView(image); bind(0, landOf(height, sh.stops), image.u('image')); gl.uniform4f(image.u('box'), ...height.box); gl.uniform1f(image.u('opacity'), sh.opacity)
          gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); stats.calls++
        } else if (sh.kind === 'rivers') {
          setView(line); bind(0, facets, line.u('facets')); gl.uniform1f(line.u('ratio'), cam.ratio); gl.uniform2f(line.u('band'), 0, 0)
          const c = [...sh.color.map((v) => v / 255), sh.opacity]
          gl.uniform4fv(line.u('tint'), LINES.flatMap(() => c))
          for (const r of riversOf(sh.groups)) { gl.uniform4fv(line.u('style'), LINES.flatMap(() => [r.width, 0, 0, 0])); gl.bindVertexArray(r.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, r.n); stats.calls++ }
        } else if (sh.kind === 'relief' && height) {
          const p = (relief ??= program(QUAD_V, RELIEF_F))
          setView(p); withLand(p, height); gl.uniform1f(p.u('opacity'), sh.opacity); gl.uniform3f(p.u('light'), ...sun(s.light)); gl.uniform1f(p.u('rise'), rise); gl.uniform1f(p.u('shadows'), s.shadows ? 1 : 0)
          gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); stats.calls++
        } else if (sh.kind === 'contour' && height) {
          const p = (contour ??= program(QUAD_V, CONTOUR_F))
          setView(p); withLand(p, height); gl.uniform1f(p.u('opacity'), sh.opacity); gl.uniform1f(p.u('interval'), sh.interval); gl.uniform1f(p.u('ratio'), cam.ratio); gl.uniform3f(p.u('color'), sh.color[0] / 255, sh.color[1] / 255, sh.color[2] / 255)
          gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); stats.calls++
        }
      }
      if (streams && !s.sheets.some((x) => x.kind === 'rivers')) dropStreams()
      if (land && !s.sheets.some((x) => x.kind === 'ground')) { dropT(land.t); land = null }
      for (const [id, p] of paints) if (!used.has(id)) { dropT(p.t); paints.delete(id) }
      // ----- 경계선: 낮은 것, 그 위에 해안과 나라 -----
      const styles = linesAt(s, (m.step * cam.scale) / cam.ratio)
      if (styles.some((l) => l.width > 0)) {
        setView(line); bind(0, facets, line.u('facets')); gl.uniform1f(line.u('ratio'), cam.ratio)
        gl.uniform4fv(line.u('style'), styles.flatMap((l) => [l.width, l.dash[0], l.dash[1], 0])); gl.uniform4fv(line.u('tint'), styles.flatMap((l) => l.color.map((v) => v / 255)))
        gl.bindVertexArray(part.line)
        const spans = visible(m, at, box, 1)
        for (const band of [[2, 5], [0, 1]]) {
          if (!styles.some((l, i) => l.width > 0 && i >= band[0] && i <= band[1])) continue
          gl.uniform2f(line.u('band'), band[0], band[1])
          for (const [a, b] of spans) {
            gl.bindBuffer(gl.ARRAY_BUFFER, part.seg); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 20, a * 20); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, a * 20 + 16)
            gl.bindBuffer(gl.ARRAY_BUFFER, part.pair); gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_INT, 8, a * 8)
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b - a); stats.calls++; stats.segments += b - a
          }
        }
      }
      if (tilt) {
        const nx = Math.ceil(cam.width / 6), ny = Math.ceil(H / 6)
        if (grid?.w !== nx || grid.h !== ny) {
          dropGrid()
          const v = new Float32Array((nx + 1) * (ny + 1) * 2), idx = new Uint32Array(nx * ny * 6)
          for (let y = 0, k = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { v[k++] = x / nx; v[k++] = y / ny }
          for (let y = 0, k = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = y * (nx + 1) + x; for (const i of [a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1]) idx[k++] = i }
          const vao = gl.createVertexArray()!; gl.bindVertexArray(vao)
          const b = buffer(v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
          grid = { v: vao, b: [b, buffer(idx, gl.ELEMENT_ARRAY_BUFFER)], n: idx.length, w: nx, h: ny }
        }
        const p = (drape ??= program(DRAPE_V, DRAPE_F))
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cam.width, cam.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        p.use(); gl.uniform4f(p.u('view'), ...view); gl.uniform2f(p.u('size'), cam.width, cam.height); gl.uniform1f(p.u('extra'), H - cam.height); gl.uniform1f(p.u('lift'), rise * Math.sin(tilt) * cam.scale)
        bind(0, groundOf(height!), p.u('ground')); gl.uniform4f(p.u('box'), ...height!.box); bind(2, sheet!.t, p.u('image'))
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(grid.v); gl.drawElements(gl.TRIANGLES, grid.n, gl.UNSIGNED_INT, 0); gl.disable(gl.DEPTH_TEST); stats.calls++
      }
      gl.bindVertexArray(null)
    },
    /** 화면 밖에서 시간을 잴 때: 지금까지의 그리기가 끝나기를 기다린다 */
    finish() { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) },
    stats: (): GlStats => ({ buffers: held.buffers.size, textures: held.textures.size, bytes: [...held.buffers.values(), ...held.textures.values()].reduce((a, b) => a + b, 0), ...stats }),
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost)
      if (!gone) {
        clearMap(); dropSheet(); dropGrid(); dropT(stamps); dropT(backdrop?.t ?? null); gl.deleteBuffer(corner); gl.deleteVertexArray(quad); programs.forEach((p) => gl.deleteProgram(p))
        gone = true
        gl.getExtension('WEBGL_lose_context')?.loseContext()
      }
      held.buffers.clear(); held.textures.clear(); stamps = backdrop = null; mesh = null
    },
  }
  function paintOf(id: string, data: Uint8Array, revision: number) {
    const was = paints.get(id), rows = Math.max(1, Math.ceil(data.length / 4 / PAINT_W))
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    const row = (y: number) => { const r = new Uint8Array(PAINT_W * 4); r.set(data.subarray(y * PAINT_W * 4, (y + 1) * PAINT_W * 4)); return r }
    if (was && was.data.length === data.length) {
      if (was.revision !== revision) {
        gl.bindTexture(gl.TEXTURE_2D, was.t)
        // 바뀐 줄만 올린다
        for (let y = 0; y < rows; y++) { const a = y * PAINT_W * 4, b = Math.min(data.length, a + PAINT_W * 4); let same = true; for (let i = a; i < b; i++) if (data[i] !== was.data[i]) { same = false; break } if (!same) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, PAINT_W, 1, gl.RGBA, gl.UNSIGNED_BYTE, row(y)) }
        was.data = data; was.revision = revision
      }
      return was.t
    }
    if (was) dropT(was.t)
    const full = new Uint8Array(rows * PAINT_W * 4); full.set(data)
    const t = texture(full.length, gl.NEAREST, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PAINT_W, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, full)
    paints.set(id, { t, revision, data })
    return t
  }
  function riversOf(groups: { width: number; seg: Float32Array }[]) {
    if (streams?.of === groups) return streams.list
    dropStreams()
    const list = groups.filter((g) => g.seg.length).map((g) => {
      const n = g.seg.length / 4, v = gl.createVertexArray()!; gl.bindVertexArray(v)
      gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      const seg = buffer(g.seg as Float32Array<ArrayBuffer>); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1)
      const pair = buffer(new Uint32Array(n * 2).fill(0xffffffff)); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 2, gl.UNSIGNED_INT, 0, 0); gl.vertexAttribDivisor(3, 1)
      gl.bindVertexArray(null)
      return { v, b: [seg, pair], n, width: g.width }
    })
    streams = { of: groups, list }
    return list
  }
  function landOf(h: Height, stops: [number, number, number, number][]) {
    const id = stops.join()
    if (land?.of === h && land.stops === id) return land.t
    dropT(land?.t ?? null)
    const data = tint(h, stops), t = texture(data.length, gl.LINEAR, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, h.width, h.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer))
    land = { of: h, stops: id, t }
    return t
  }
  function groundOf(h: Height) {
    if (ground?.of === h) return ground.t
    dropT(ground?.t ?? null)
    const t = texture(h.data.length * 4, gl.NEAREST, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, h.width, h.height, 0, gl.RED, gl.FLOAT, h.data.map((v) => (v === v ? v : 0)))
    ground = { of: h, t }
    return t
  }
  function slopeOf(h: Height, span: number, k: number) {
    if (slope?.of === h && slope.k === k) return slope.t
    dropT(slope?.t ?? null)
    const g = slopes(h, span, k), all = new Float32Array(h.data.length * 4)
    for (let i = 0; i < h.data.length; i++) { all[i * 4] = g[i * 2]; all[i * 4 + 1] = g[i * 2 + 1]; all[i * 4 + 2] = h.data[i] === h.data[i] ? 1 : 0; all[i * 4 + 3] = 1 }
    const t = texture(h.data.length * 8, gl.LINEAR, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, h.width, h.height, 0, gl.RGBA, gl.FLOAT, all)
    slope = { of: h, k, t }
    return t
  }
}
const highest = new WeakMap<Height, number>()
export function maxRise(h: Height) { let v = highest.get(h); if (v === undefined) { v = 0; for (const z of h.data) if (z > v) v = z; highest.set(h, v) } return v }
