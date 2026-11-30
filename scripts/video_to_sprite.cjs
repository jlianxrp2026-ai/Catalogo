// Convierte un video de un perfume girando (fondo gris de estudio) en una tira de cuadros
// con fondo transparente para la portada: public/videos/<nombre>/sprite.webp + meta.json
//
// Uso: node scripts/video_to_sprite.cjs <video> <nombre> [cuadros=60] [alto=560]
// Requiere ffmpeg y ffprobe en el PATH.
const { execFileSync, spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const [, , input, name, framesArg, heightArg] = process.argv
if (!input || !name) {
  console.error('Uso: node scripts/video_to_sprite.cjs <video> <nombre> [cuadros=60]')
  process.exit(1)
}
const FRAMES = Number(framesArg) || 60
const AW = 540 // ancho de análisis
const OUT_H = Number(heightArg) || 560 // alto final de cada cuadro

const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', input]).toString())
const srcW = probe.streams[0].width
const srcH = probe.streams[0].height
const duration = Number(probe.format.duration)
const AH = Math.round((AW * srcH) / srcW / 2) * 2
const fps = FRAMES / duration

// 1) cuadros RGB a resolución de análisis
const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', input, '-vf', `fps=${fps},scale=${AW}:${AH}`, '-frames:v', String(FRAMES), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 })
if (raw.status !== 0) { console.error(raw.stderr.toString()); process.exit(1) }
const frameSize = AW * AH * 3
const count = Math.floor(raw.stdout.length / frameSize)

// 2) máscara por cuadro: diferencia contra el fondo estimado por fila desde los márgenes
function maskFor(px) {
  const W = AW, H = AH
  const m = new Uint8Array(W * H)
  const marg = Math.round(W * 0.1)
  for (let y = 0; y < H; y++) {
    let lr = 0, lg = 0, lb = 0, rr = 0, rg = 0, rb = 0
    for (let x = 0; x < marg; x++) {
      let o = (y * W + x) * 3; lr += px[o]; lg += px[o + 1]; lb += px[o + 2]
      o = (y * W + (W - 1 - x)) * 3; rr += px[o]; rg += px[o + 1]; rb += px[o + 2]
    }
    lr /= marg; lg /= marg; lb /= marg; rr /= marg; rg /= marg; rb /= marg
    for (let x = 0; x < W; x++) {
      const t = x / (W - 1)
      const br = lr + (rr - lr) * t, bg = lg + (rg - lg) * t, bb = lb + (rb - lb) * t
      const o = (y * W + x) * 3
      const r = px[o], g = px[o + 1], b = px[o + 2]
      const darker = (br + bg + bb) / 3 - (r + g + b) / 3
      // color: el fondo es gris neutro; el frasco tiene azules/tintes
      const chroma = Math.max(r, g, b) - Math.min(r, g, b)
      const bgChroma = Math.max(br, bg, bb) - Math.min(br, bg, bb)
      m[y * W + x] = darker > 38 || chroma - bgChroma > 22 ? 1 : 0
    }
  }
  return m
}

function morph(src, W, H, r, dilate) {
  const out = new Uint8Array(W * H)
  // separable: horizontal luego vertical
  const tmp = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = dilate ? 0 : 1
    for (let k = -r; k <= r; k++) {
      const xx = Math.min(W - 1, Math.max(0, x + k))
      const s = src[y * W + xx]
      if (dilate ? s : !s) { v = dilate ? 1 : 0; break }
    }
    tmp[y * W + x] = v
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = dilate ? 0 : 1
    for (let k = -r; k <= r; k++) {
      const yy = Math.min(H - 1, Math.max(0, y + k))
      const s = tmp[yy * W + x]
      if (dilate ? s : !s) { v = dilate ? 1 : 0; break }
    }
    out[y * W + x] = v
  }
  return out
}

// componente más grande + rellenar huecos (vidrio claro dentro del frasco)
function cleanMask(m, W, H) {
  const label = new Int32Array(W * H)
  let best = 0, bestSize = 0, cur = 0
  for (let i = 0; i < W * H; i++) {
    if (!m[i] || label[i]) continue
    cur++
    let size = 0
    const st = [i]; label[i] = cur
    while (st.length) {
      const p = st.pop(); size++
      const x = p % W, y = (p / W) | 0
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
        if (q >= 0 && m[q] && !label[q]) { label[q] = cur; st.push(q) }
      }
    }
    if (size > bestSize) { bestSize = size; best = cur }
  }
  const outside = new Uint8Array(W * H)
  const st = []
  const push = (p) => { if (!outside[p] && label[p] !== best) { outside[p] = 1; st.push(p) } }
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x) }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1) }
  while (st.length) {
    const p = st.pop(); const x = p % W, y = (p / W) | 0
    if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (y > 0) push(p - W); if (y < H - 1) push(p + W)
  }
  const out = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) out[i] = outside[i] ? 0 : 1
  return out
}

const masks = []
let minX = AW, minY = AH, maxX = 0, maxY = 0
for (let f = 0; f < count; f++) {
  const px = raw.stdout.subarray(f * frameSize, (f + 1) * frameSize)
  let m = maskFor(px)
  m = morph(morph(m, AW, AH, 3, true), AW, AH, 3, false) // cierre: une bordes finos del vidrio
  m = cleanMask(m, AW, AH)
  m = morph(m, AW, AH, 1, false) // quita el halo gris del borde
  masks.push(m)
  for (let i = 0; i < AW * AH; i++) if (m[i]) {
    const x = i % AW, y = (i / AW) | 0
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y
  }
}

// 2b) si en un cuadro un brillo fuerte se confundió con el fondo (le falta un pedazo),
// se completa con la parte que comparten el cuadro anterior y el siguiente
const area = masks.map((m) => m.reduce((s, v) => s + v, 0))
for (let f = 1; f < count - 1; f++) {
  const p = f - 1, n = f + 1 // sin dar la vuelta: el primer y último cuadro pueden ser vistas distintas
  if (area[f] < 0.9 * ((area[p] + area[n]) / 2)) {
    const m = masks[f]
    for (let i = 0; i < m.length; i++) if (masks[p][i] && masks[n][i]) m[i] = 1
    console.log(`  cuadro ${f}: completado (faltaba ${Math.round(100 - (100 * area[f]) / ((area[p] + area[n]) / 2))}%)`)
  }
}

// 3) recorte común a todos los cuadros (con margen) y alfa suavizado
const pad = 6
minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad)
maxX = Math.min(AW - 1, maxX + pad); maxY = Math.min(AH - 1, maxY + pad)
const cw = maxX - minX + 1, ch = maxY - minY + 1

// alfa a resolución completa: el video original se recorta y la máscara se escala
const scale = srcW / AW
const fx = Math.round(minX * scale), fy = Math.round(minY * scale)
const fw = Math.round(cw * scale / 2) * 2, fh = Math.round(ch * scale / 2) * 2
const outH = Math.min(OUT_H, fh)
const outW = Math.round((fw * outH) / fh / 2) * 2

const hi = spawnSync('ffmpeg', ['-v', 'error', '-i', input, '-vf', `fps=${fps},crop=${fw}:${fh}:${fx}:${fy},scale=${outW}:${outH}`, '-frames:v', String(count), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 })
if (hi.status !== 0) { console.error(hi.stderr.toString()); process.exit(1) }

const rgba = Buffer.alloc(outW * outH * 4 * count)
for (let f = 0; f < count; f++) {
  const m = masks[f]
  const src = hi.stdout.subarray(f * outW * outH * 3, (f + 1) * outW * outH * 3)
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    // muestreo bilineal suave de la máscara (3x3) para bordes limpios
    const mx = minX + (x / outW) * cw, my = minY + (y / outH) * ch
    let a = 0, n = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const sx = Math.min(AW - 1, Math.max(0, Math.round(mx + dx * 0.6)))
      const sy = Math.min(AH - 1, Math.max(0, Math.round(my + dy * 0.6)))
      a += m[sy * AW + sx]; n++
    }
    const o = (f * outW * outH + y * outW + x) * 4
    const i = (y * outW + x) * 3
    rgba[o] = src[i]; rgba[o + 1] = src[i + 1]; rgba[o + 2] = src[i + 2]
    rgba[o + 3] = Math.round((a / n) * 255)
  }
}

// 4) tira de cuadros en una sola imagen WebP con transparencia
const cols = 10
const rows = Math.ceil(count / cols)
const outDir = path.join(__dirname, '..', 'public', 'videos', name)
fs.mkdirSync(outDir, { recursive: true })
const enc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${outW}x${outH}`, '-r', String(fps), '-i', '-',
  '-vf', `tile=${cols}x${rows}:padding=0:color=0x00000000`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', '-pix_fmt', 'yuva420p',
  path.join(outDir, 'sprite.webp')], { input: rgba, maxBuffer: 1 << 30 })
if (enc.status !== 0) { console.error(enc.stderr.toString()); process.exit(1) }

const meta = { frames: count, cols, rows, frameWidth: outW, frameHeight: outH, fps: Math.round(fps * 100) / 100 }
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
const kb = Math.round(fs.statSync(path.join(outDir, 'sprite.webp')).size / 1024)
console.log(`${name}: ${count} cuadros ${outW}x${outH} → public/videos/${name}/sprite.webp (${kb} KB)`)
