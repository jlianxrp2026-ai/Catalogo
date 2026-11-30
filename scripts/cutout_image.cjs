// Quita el fondo claro de estudio de una foto de frascos (vidrio de color / tapa oscura)
// y guarda un WebP con transparencia, recortado al frasco.
//
// Uso: node scripts/cutout_image.cjs <foto> <salida.webp> [alto=900]
// Requiere ffmpeg y ffprobe en el PATH.
const { execFileSync, spawnSync } = require('child_process')

const [, , input, output, heightArg] = process.argv
if (!input || !output) {
  console.error('Uso: node scripts/cutout_image.cjs <foto> <salida.webp> [alto=900]')
  process.exit(1)
}
const OUT_H = Number(heightArg) || 900

const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', input]).toString())
const W = probe.streams[0].width, H = probe.streams[0].height
const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', input, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 })
if (raw.status !== 0) { console.error(raw.stderr.toString()); process.exit(1) }
const px = raw.stdout

// 1) máscara: el fondo (y la sombra en el piso) es gris neutro; el frasco es azul/teñido o muy oscuro
let m = new Uint8Array(W * H)
const marg = Math.round(W * 0.06)
for (let y = 0; y < H; y++) {
  let lr = 0, lg = 0, lb = 0, rr = 0, rg = 0, rb = 0
  for (let x = 0; x < marg; x++) {
    let o = (y * W + x) * 3; lr += px[o]; lg += px[o + 1]; lb += px[o + 2]
    o = (y * W + W - 1 - x) * 3; rr += px[o]; rg += px[o + 1]; rb += px[o + 2]
  }
  for (let x = 0; x < W; x++) {
    const t = x / (W - 1)
    const br = (lr + (rr - lr) * t) / marg, bg = (lg + (rg - lg) * t) / marg, bb = (lb + (rb - lb) * t) / marg
    const o = (y * W + x) * 3
    const r = px[o], g = px[o + 1], b = px[o + 2]
    const darker = (br + bg + bb) / 3 - (r + g + b) / 3
    const tint = (b - (r + g) / 2) - (bb - (br + bg) / 2) // cuánto más azul que el fondo
    m[y * W + x] = tint > 18 || darker > 95 ? 1 : 0
  }
}

function morph(src, r, dilate) {
  const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = dilate ? 0 : 1
    for (let k = -r; k <= r; k++) { const s = src[y * W + Math.min(W - 1, Math.max(0, x + k))]; if (dilate ? s : !s) { v = dilate ? 1 : 0; break } }
    tmp[y * W + x] = v
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = dilate ? 0 : 1
    for (let k = -r; k <= r; k++) { const s = tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x]; if (dilate ? s : !s) { v = dilate ? 1 : 0; break } }
    out[y * W + x] = v
  }
  return out
}
m = morph(morph(m, 3, true), 3, false) // une los bordes finos del vidrio

// 2) se quedan las piezas grandes (uno o varios frascos), cada una sin huecos y rellena por fila
const label = new Int32Array(W * H)
const comps = []
for (let i = 0; i < W * H; i++) {
  if (!m[i] || label[i]) continue
  const id = comps.length + 1, pixels = [i]
  label[i] = id
  for (let k = 0; k < pixels.length; k++) {
    const p = pixels[k], x = p % W, y = (p / W) | 0
    for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
      if (q >= 0 && m[q] && !label[q]) { label[q] = id; pixels.push(q) }
    }
  }
  comps.push(pixels)
}
const biggest = Math.max(...comps.map((c) => c.length))
m = new Uint8Array(W * H)
for (const c of comps) {
  if (c.length < biggest * 0.25) continue
  const piece = new Uint8Array(W * H)
  let top = H, bottom = 0
  for (const p of c) { piece[p] = 1; const y = (p / W) | 0; top = Math.min(top, y); bottom = Math.max(bottom, y) }
  // huecos cerrados dentro del frasco (brillos del vidrio) se rellenan; lo abierto al fondo, no
  const out = new Uint8Array(W * H), st = []
  const push = (p) => { if (!out[p] && !piece[p]) { out[p] = 1; st.push(p) } }
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x) }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1) }
  while (st.length) { const p = st.pop(), x = p % W, y = (p / W) | 0; if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (y > 0) push(p - W); if (y < H - 1) push(p + W) }
  for (let i = 0; i < W * H; i++) if (!out[i]) piece[i] = 1
  // en la base el frasco no se ensancha: lo que sobresale es sombra o reflejo en el piso
  const from = Math.round(top + (bottom - top) * 0.88)
  let L = -1, R = -1
  for (let y = from; y <= bottom; y++) {
    let l = -1, r = -1
    for (let x = 0; x < W; x++) if (piece[y * W + x]) { if (l < 0) l = x; r = x }
    if (l < 0) continue
    if (L >= 0) { l = Math.max(l, L); r = Math.min(r, R) }
    for (let x = 0; x < W; x++) if (x < l || x > r) piece[y * W + x] = 0
    L = l; R = r
  }
  for (let i = 0; i < W * H; i++) if (piece[i]) m[i] = 1
}
m = morph(m, 2, false) // quita el filo gris del borde

// 3) recorte al frasco con margen y alfa suave
let minX = W, minY = H, maxX = 0, maxY = 0
for (let i = 0; i < W * H; i++) if (m[i]) { const x = i % W, y = (i / W) | 0; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
const pad = 8
minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad); maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad)
const cw = maxX - minX + 1, ch = maxY - minY + 1
const rgba = Buffer.alloc(cw * ch * 4)
for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
  let a = 0
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    a += m[Math.min(H - 1, Math.max(0, minY + y + dy)) * W + Math.min(W - 1, Math.max(0, minX + x + dx))]
  }
  const o = ((minY + y) * W + minX + x) * 3, d = (y * cw + x) * 4
  rgba[d] = px[o]; rgba[d + 1] = px[o + 1]; rgba[d + 2] = px[o + 2]; rgba[d + 3] = Math.round((a / 9) * 255)
}

const outH = Math.min(OUT_H, ch)
const enc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${cw}x${ch}`, '-i', '-',
  '-vf', `scale=-2:${outH}:flags=lanczos`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '92', '-pix_fmt', 'yuva420p', output], { input: rgba, maxBuffer: 1 << 28 })
if (enc.status !== 0) { console.error(enc.stderr.toString()); process.exit(1) }
console.log(`${output}: ${cw}x${ch} recortado`)
