import * as THREE from 'three'

// Convierte la foto de un perfume (fondo blanco) en un frasco 3D con volumen:
// 1) detecta la silueta, 2) calcula la distancia de cada punto al borde,
// 3) "infla" la forma por delante y por detrás con bordes redondeados (como un frasco de vidrio),
// 4) genera un mapa de relieve con los detalles de la foto (tachas, etiquetas, grabados).

const GRID = 220 // resolución de la malla (lado más largo)

function readPixels(img, w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h).data
}

// Máscara del frasco: componente más grande, con huecos rellenos y bordes cerrados
function buildMask(img) {
  const scale = GRID / Math.max(img.width, img.height)
  const w = Math.round(img.width * scale)
  const h = Math.round(img.height * scale)
  const data = readPixels(img, w, h)
  const raw = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) raw[i] = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) < 236 ? 1 : 0

  // cierre morfológico (radio 2): une partes separadas por brillos blancos
  const morph = (src, dilate) => {
    const out = new Uint8Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = dilate ? 0 : 1
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy
        const s = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[yy * w + xx]
        if (dilate && s) v = 1
        if (!dilate && !s) v = 0
      }
      out[y * w + x] = v
    }
    return out
  }
  const closed = morph(morph(raw, true), false)

  // componente conectado más grande
  const label = new Int32Array(w * h)
  let best = 0, bestSize = 0, cur = 0
  for (let i = 0; i < w * h; i++) {
    if (!closed[i] || label[i]) continue
    cur++
    let size = 0
    const stack = [i]
    label[i] = cur
    while (stack.length) {
      const p = stack.pop(); size++
      const x = p % w, y = (p / w) | 0
      if (x > 0 && closed[p - 1] && !label[p - 1]) { label[p - 1] = cur; stack.push(p - 1) }
      if (x < w - 1 && closed[p + 1] && !label[p + 1]) { label[p + 1] = cur; stack.push(p + 1) }
      if (y > 0 && closed[p - w] && !label[p - w]) { label[p - w] = cur; stack.push(p - w) }
      if (y < h - 1 && closed[p + w] && !label[p + w]) { label[p + w] = cur; stack.push(p + w) }
    }
    if (size > bestSize) { bestSize = size; best = cur }
  }

  // rellenar huecos: todo lo que no sea fondo alcanzable desde el borde es frasco
  const outside = new Uint8Array(w * h)
  const stack = []
  const pushBg = (p) => { if (!outside[p] && label[p] !== best) { outside[p] = 1; stack.push(p) } }
  for (let x = 0; x < w; x++) { pushBg(x); pushBg((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { pushBg(y * w); pushBg(y * w + w - 1) }
  while (stack.length) {
    const p = stack.pop()
    const x = p % w, y = (p / w) | 0
    if (x > 0) pushBg(p - 1)
    if (x < w - 1) pushBg(p + 1)
    if (y > 0) pushBg(p - w)
    if (y < h - 1) pushBg(p + w)
  }
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) mask[i] = outside[i] ? 0 : 1
  return { mask, w, h }
}

// Distancia (en píxeles) de cada punto del frasco a su borde — chamfer 3-4
function distanceField({ mask, w, h }) {
  const INF = 1e9
  const d = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? INF : 0
  const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x])
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (!d[i]) continue
    d[i] = Math.min(d[i], get(x - 1, y) + 3, get(x, y - 1) + 3, get(x - 1, y - 1) + 4, get(x + 1, y - 1) + 4)
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x
    if (!d[i]) continue
    d[i] = Math.min(d[i], get(x + 1, y) + 3, get(x, y + 1) + 3, get(x + 1, y + 1) + 4, get(x - 1, y + 1) + 4)
  }
  for (let i = 0; i < w * h; i++) d[i] /= 3
  return d
}

// Mapa de normales a partir del brillo de la foto: da relieve a tachas, grabados y etiquetas
export function buildReliefMap(img, strength = 2.4) {
  const size = 512
  const w = Math.round(size * Math.min(1, img.width / img.height))
  const h = Math.round(size * Math.min(1, img.height / img.width))
  const data = readPixels(img, w, h)
  const L = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) L[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const out = ctx.createImageData(w, h)
  const at = (x, y) => L[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength
    let nx = -dx, ny = dy, nz = 1
    const len = Math.hypot(nx, ny, nz)
    nx /= len; ny /= len; nz /= len
    const o = (y * w + x) * 4
    out.data[o] = (nx * 0.5 + 0.5) * 255
    out.data[o + 1] = (ny * 0.5 + 0.5) * 255
    out.data[o + 2] = (nz * 0.5 + 0.5) * 255
    out.data[o + 3] = 255
  }
  ctx.putImageData(out, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  tex.anisotropy = 8
  return tex
}

/**
 * Malla del frasco con volumen: cara frontal y trasera abombadas que se unen en un borde redondeado.
 * @returns {{ geometry: THREE.BufferGeometry, width: number, height: number }}
 */
export function buildBottleGeometry(img, { height = 3, depth = 0.8, center = true } = {}) {
  const grid = buildMask(img)
  const { mask, w, h } = grid
  const dist = distanceField(grid)
  const width = height * (img.width / img.height)

  // radio del redondeo del borde (en píxeles) y grosor mínimo en el canto
  const R = Math.max(6, Math.min(w, h) * 0.11)
  const z0 = depth * 0.04
  const zMax = depth / 2
  const profile = (dd) => {
    const t = Math.min(dd / R, 1)
    return z0 + (zMax - z0) * Math.sqrt(1 - (1 - t) * (1 - t))
  }

  // vértices por píxel interior (posición xy suavizable)
  const vid = new Int32Array(w * h).fill(-1)
  const xs = [], ys = [], zs = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (!mask[i]) continue
    vid[i] = xs.length
    xs.push(((x + 0.5) / w - 0.5) * width)
    ys.push((0.5 - (y + 0.5) / h) * height)
    zs.push(profile(dist[i]))
  }
  const n = xs.length

  // quads cuyas 4 esquinas están dentro
  const quads = []
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = vid[y * w + x], b = vid[y * w + x + 1], c = vid[(y + 1) * w + x + 1], d = vid[(y + 1) * w + x]
    if (a >= 0 && b >= 0 && c >= 0 && d >= 0) quads.push([a, b, c, d])
  }

  // aristas de borde (usadas por un solo quad) para el canto y para suavizar la silueta
  const edgeKey = (p, q) => (p < q ? p * n + q : q * n + p)
  const edgeCount = new Map()
  const edgeOwner = new Map()
  for (const qd of quads) for (let k = 0; k < 4; k++) {
    const p = qd[k], q = qd[(k + 1) % 4]
    const key = edgeKey(p, q)
    edgeCount.set(key, (edgeCount.get(key) || 0) + 1)
    edgeOwner.set(key, qd)
  }
  const boundary = []
  const nbr = new Map()
  for (const [key, count] of edgeCount) {
    if (count !== 1) continue
    const p = Math.floor(key / n), q = key % n
    boundary.push([p, q, edgeOwner.get(key)])
    if (!nbr.has(p)) nbr.set(p, [])
    if (!nbr.has(q)) nbr.set(q, [])
    nbr.get(p).push(q)
    nbr.get(q).push(p)
  }
  // suavizado de la silueta escalonada
  for (let it = 0; it < 6; it++) {
    const nx = new Map()
    for (const [p, list] of nbr) {
      if (list.length !== 2) continue
      nx.set(p, [
        xs[p] * 0.5 + (xs[list[0]] + xs[list[1]]) * 0.25,
        ys[p] * 0.5 + (ys[list[0]] + ys[list[1]]) * 0.25,
      ])
    }
    for (const [p, [x, y]] of nx) { xs[p] = x; ys[p] = y }
  }

  // buffers: [0..n) frente, [n..2n) atrás
  const pos = new Float32Array(n * 2 * 3)
  const uv = new Float32Array(n * 2 * 2)
  for (let i = 0; i < n; i++) {
    const u = xs[i] / width + 0.5, v = ys[i] / height + 0.5
    pos.set([xs[i], ys[i], zs[i]], i * 3)
    pos.set([xs[i], ys[i], -zs[i]], (n + i) * 3)
    uv.set([u, v], i * 2)
    uv.set([u, v], (n + i) * 2)
  }

  const index = []
  const cz = (a, b, c) => {
    const ax = xs[a % n], ay = ys[a % n], bx = xs[b % n], by = ys[b % n], cx = xs[c % n], cy = ys[c % n]
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
  }
  for (const [a, b, c, d] of quads) {
    // frente: normal hacia +z
    const front = cz(a, b, c) > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]
    index.push(...front)
    // atrás: orden inverso (normal hacia -z)
    index.push(n + front[0], n + front[2], n + front[1], n + front[3], n + front[5], n + front[4])
  }
  // canto: une frente y atrás a lo largo del borde, con la normal hacia afuera
  for (const [p, q, qd] of boundary) {
    const qcx = (xs[qd[0]] + xs[qd[1]] + xs[qd[2]] + xs[qd[3]]) / 4
    const qcy = (ys[qd[0]] + ys[qd[1]] + ys[qd[2]] + ys[qd[3]]) / 4
    const mx = (xs[p] + xs[q]) / 2 - qcx, my = (ys[p] + ys[q]) / 2 - qcy
    // el triángulo (p, q, q_atrás) tiene normal ∝ (-ey, ex); debe apuntar hacia afuera del frasco
    const ex = xs[q] - xs[p], ey = ys[q] - ys[p]
    const outward = (-ey * mx + ex * my) > 0
    if (outward) index.push(p, q, n + q, p, n + q, n + p)
    else index.push(q, p, n + p, q, n + p, n + q)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  // center=false conserva las coordenadas relativas al centro de la imagen (para armar piezas, p. ej. tapa y cuerpo)
  if (center) {
    const bb = geometry.boundingBox
    geometry.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0)
    geometry.computeBoundingBox()
  }
  return { geometry, width, height }
}
