// Convierte un video de un perfume girando (fondo gris de estudio) en una tira de cuadros
// con fondo transparente para la portada: public/videos/<nombre>/sprite.webp + meta.json
//
// Uso: node scripts/video_to_sprite.cjs <video> <nombre> [cuadros=60] [alto=560] [fondo=gris]
//   fondo: 'gris' (estudio gris neutro), 'solido' (gris, frasco opaco: bordes rectos y sin sombra), 'calido' (fondo beige con frasco rosado/pastel)
//          u 'oscuro' (fondo negro). Con 'calido' y 'oscuro' cada fila del frasco se rellena
//          de borde a borde, porque el vidrio se confunde con el fondo.
// Requiere ffmpeg y ffprobe en el PATH.
const { execFileSync, spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

// Opciones extra: --vistas (una imagen por vista en alta resolución, en vez de una sola tira)
//                 --hasta=<segundos> (usa solo el inicio del video, p. ej. para saltar una parte que no es giro)
const flags = process.argv.filter((a) => a.startsWith('--'))
const [, , input, name, framesArg, heightArg, bgArg = 'gris'] = process.argv.filter((a) => !a.startsWith('--'))
const VISTAS = flags.includes('--vistas')
const HASTA = Number((flags.find((a) => a.startsWith('--hasta=')) || '').split('=')[1]) || 0
if (!input || !name) {
  console.error('Uso: node scripts/video_to_sprite.cjs <video> <nombre> [cuadros=60]')
  process.exit(1)
}
const FRAMES = Number(framesArg) || 60
const OUT_H = Number(heightArg) || 560 // alto final de cada cuadro
const BG = bgArg
const ROW_FILL = BG !== 'gris'
const SOLID = BG === 'solido' // se detecta igual que 'gris'

const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', input]).toString())
const srcW = probe.streams[0].width
const srcH = probe.streams[0].height
const duration = HASTA ? Math.min(HASTA, Number(probe.format.duration)) : Number(probe.format.duration)
// ancho de análisis: con --vistas se recorta a resolución completa para que el borde salga fino
const AW = VISTAS ? Math.min(1080, srcW) : 540
const K = AW / 540 // los radios de abajo están pensados para 540 px de ancho
const rad = (r) => Math.max(1, Math.round(r * K))
const AH = Math.round((AW * srcH) / srcW / 2) * 2
const fps = FRAMES / duration

// 1) cuadros RGB a resolución de análisis
const raw = spawnSync('ffmpeg', ['-v', 'error', '-t', String(duration), '-i', input, '-vf', `fps=${fps},scale=${AW}:${AH}`, '-frames:v', String(FRAMES), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 })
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
      if (BG === 'oscuro') {
        // fondo negro: el frasco se nota por sus brillos y por el color del líquido
        m[y * W + x] = -darker > 28 || chroma - bgChroma > 34 ? 1 : 0
      } else if (BG === 'calido') {
        // fondo beige (azul < verde); un frasco rosado tiene azul >= verde
        const tint = (b - g) - (bb - bg)
        m[y * W + x] = darker > 38 || tint > 7 || -darker > 30 ? 1 : 0
      } else {
        m[y * W + x] = darker > 38 || chroma - bgChroma > 22 ? 1 : 0
      }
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
  if (ROW_FILL) {
    // un frasco no tiene huecos por fila: se rellena del borde izquierdo al derecho
    // los bordes se suavizan con la mediana de las filas vecinas (quita mordidas y sombras)
    const L = new Int32Array(H).fill(-1), R = new Int32Array(H).fill(-1)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out[y * W + x]) { if (L[y] < 0) L[y] = x; R[y] = x }
    const med = (arr, y, k) => {
      const v = []
      for (let j = Math.max(0, y - k); j <= Math.min(H - 1, y + k); j++) if (L[j] >= 0) v.push(arr[j])
      v.sort((p, q) => p - q)
      return v[v.length >> 1]
    }
    const A = new Int32Array(H).fill(-1), B = new Int32Array(H).fill(-1)
    for (let y = 0; y < H; y++) if (L[y] >= 0) { A[y] = med(L, y, rad(6)); B[y] = med(R, y, rad(6)) }
    if (SOLID) {
      // abajo el frasco no se ensancha: lo que sobresale es la sombra en el piso
      const rows = []
      for (let y = 0; y < H; y++) if (A[y] >= 0) rows.push(y)
      const top = rows[0], bottom = rows[rows.length - 1]
      for (let y = Math.round(top + (bottom - top) * 0.8) + 1; y <= bottom; y++) {
        if (A[y] < 0 || A[y - 1] < 0) continue
        A[y] = Math.max(A[y], A[y - 1]); B[y] = Math.min(B[y], B[y - 1])
      }
    }
    if (BG === 'calido') {
      // la parte baja del frasco queda en sombra y se confunde con el fondo: el frasco es un
      // cilindro, así que esa zona se completa en espejo respecto al eje (medido en la tapa)
      // y hacia abajo no puede ensancharse (eso es la sombra en el piso)
      const rows = []
      for (let y = 0; y < H; y++) if (A[y] >= 0) rows.push(y)
      const top = rows[0], bottom = rows[rows.length - 1], hgt = bottom - top
      const centers = rows.filter((y) => y < top + hgt * 0.3).map((y) => (A[y] + B[y]) / 2).sort((p, q) => p - q)
      const c = centers[centers.length >> 1]
      const from = Math.round(top + hgt * 0.72)
      for (let y = Math.round(top + hgt * 0.92) + 1; y <= bottom; y++) {
        if (A[y] < 0 || A[y - 1] < 0) continue
        A[y] = Math.max(A[y], A[y - 1]); B[y] = Math.min(B[y], B[y - 1])
      }
      for (let y = from; y <= bottom; y++) {
        if (A[y] < 0) continue
        const a = Math.min(A[y], Math.round(2 * c - B[y])), b = Math.max(B[y], Math.round(2 * c - A[y]))
        A[y] = Math.max(0, a); B[y] = Math.min(W - 1, b)
      }
    }
    const shrink = rad(BG === 'calido' ? 2 : SOLID ? 1 : 0) * (BG === 'calido' || SOLID ? 1 : 0) // quita el filo beige del fondo
    for (let y = 0; y < H; y++) {
      if (A[y] < 0) continue
      for (let x = 0; x < W; x++) out[y * W + x] = x >= A[y] + shrink && x <= B[y] - shrink ? 1 : 0
    }
  }
  return out
}

// 'solido': el reflejo del frasco en el piso es más pálido que el frasco; esas filas de abajo se quitan
function cutReflection(m, px) {
  // por fila: promedio del canal más bajo (un frasco rojo/naranja siempre tiene uno muy bajo;
  // el piso blanco, aunque refleje el color del frasco, es claro en los tres)
  // low[y] = fracción de la fila que es clara en los tres canales (piso)
  const low = new Float32Array(AH).fill(-1)
  for (let y = 0; y < AH; y++) {
    let s = 0, n = 0
    for (let x = 0; x < AW; x++) if (m[y * AW + x]) {
      const o = (y * AW + x) * 3
      if (Math.min(px[o], px[o + 1], px[o + 2]) > 150) s++
      n++
    }
    if (n) low[y] = s / n
  }
  const rows = []
  for (let y = 0; y < AH; y++) if (low[y] >= 0) rows.push(y)
  if (rows.length < 20) return
  const top = rows[0], bottom = rows[rows.length - 1], hgt = bottom - top
  for (let y = bottom; y > top + hgt * 0.8; y--) {
    if (low[y] >= 0 && low[y] < 0.2) break
    for (let x = 0; x < AW; x++) m[y * AW + x] = 0
  }
  // la última franja de la base siempre mezcla frasco y piso: se quitan unas filas más
  let b = -1
  for (let y = AH - 1; y >= 0 && b < 0; y--) for (let x = 0; x < AW; x++) if (m[y * AW + x]) { b = y; break }
  for (let y = Math.max(0, b - rad(3)); y <= b; y++) for (let x = 0; x < AW; x++) m[y * AW + x] = 0
}

const masks = []
let minX = AW, minY = AH, maxX = 0, maxY = 0
for (let f = 0; f < count; f++) {
  const px = raw.stdout.subarray(f * frameSize, (f + 1) * frameSize)
  let m = maskFor(px)
  const close = rad(BG === 'oscuro' ? 7 : 3)
  m = morph(morph(m, AW, AH, close, true), AW, AH, close, false) // cierre: une bordes finos del vidrio
  m = cleanMask(m, AW, AH)
  if (SOLID) cutReflection(m, px)
  m = morph(m, AW, AH, rad(1), false) // quita el halo gris del borde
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
  } else if (area[f] > 1.1 * ((area[p] + area[n]) / 2)) {
    // un pedazo del fondo se pegó al frasco: solo se deja lo que también está en un vecino
    const m = masks[f]
    for (let i = 0; i < m.length; i++) if (!masks[p][i] && !masks[n][i]) m[i] = 0
    console.log(`  cuadro ${f}: limpiado (sobraba ${Math.round((100 * area[f]) / ((area[p] + area[n]) / 2) - 100)}%)`)
  }
}
// 2c) si a un cuadro le falta la base del frasco (se confundió con el piso), se le pone la base
// del cuadro completo más cercano: el frasco mide lo mismo en todas las vistas
if (ROW_FILL) {
  const bottomOf = (m) => { for (let y = AH - 1; y >= 0; y--) for (let x = 0; x < AW; x++) if (m[y * AW + x]) return y; return -1 }
  const bottoms = masks.map(bottomOf)
  const med = [...bottoms].sort((a, b) => a - b)[bottoms.length >> 1]
  const full = (f) => bottoms[f] >= med - AH * 0.01
  for (let f = 0; f < count; f++) {
    if (bottoms[f] < 0 || bottoms[f] >= med - AH * 0.02) continue
    let j = -1
    for (let d = 1; d < count && j < 0; d++) { if (f - d >= 0 && full(f - d)) j = f - d; else if (f + d < count && full(f + d)) j = f + d }
    if (j < 0) continue
    for (let y = bottoms[f] - Math.round(AH * 0.01); y <= bottoms[j]; y++) for (let x = 0; x < AW; x++) masks[f][y * AW + x] = masks[j][y * AW + x]
    console.log(`  cuadro ${f}: base completada con el cuadro ${j}`)
  }
}

// 2d) frascos cilíndricos que giran en su lugar ('calido'; en 'solido' el frasco se desplaza), así que su silueta es la misma en
// todas las vistas. Se usa la silueta que comparten la mayoría de las vistas (sin sombras ni muescas
// sueltas) y solo en la franja del moño se respeta lo que sobresale en cada vista.
if (BG === 'calido') {
  const votes = new Uint16Array(AW * AH)
  for (const m of masks) for (let i = 0; i < m.length; i++) votes[i] += m[i]
  const common = new Uint8Array(AW * AH)
  for (let i = 0; i < votes.length; i++) common[i] = votes[i] * 2 >= count ? 1 : 0
  let top = -1, bottom = -1
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) if (common[y * AW + x]) { if (top < 0) top = y; bottom = y }
  const near = morph(common, AW, AH, rad(10), true)
  const y0 = top + (bottom - top) * 0.3, y1 = top + (bottom - top) * 0.82
  for (const m of masks) for (let i = 0; i < m.length; i++) {
    const y = (i / AW) | 0
    m[i] = common[i] || (y > y0 && y < y1 && m[i] && near[i]) ? 1 : 0
  }
}

// el recorte se mide con las máscaras ya corregidas
minX = AW; minY = AH; maxX = 0; maxY = 0
for (const m of masks) for (let i = 0; i < AW * AH; i++) if (m[i]) {
  const x = i % AW, y = (i / AW) | 0
  if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y
}

// 3) recorte común a todos los cuadros (con margen) y alfa suavizado
const pad = rad(6)
minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad)
maxX = Math.min(AW - 1, maxX + pad); maxY = Math.min(AH - 1, maxY + pad)
const cw = maxX - minX + 1, ch = maxY - minY + 1

// alfa a resolución completa: el video original se recorta y la máscara se escala
const scale = srcW / AW
const fx = Math.round(minX * scale), fy = Math.round(minY * scale)
const fw = Math.round(cw * scale / 2) * 2, fh = Math.round(ch * scale / 2) * 2
const outH = Math.min(OUT_H, fh)
const outW = Math.round((fw * outH) / fh / 2) * 2

const hi = spawnSync('ffmpeg', ['-v', 'error', '-t', String(duration), '-i', input, '-vf', `fps=${fps},crop=${fw}:${fh}:${fx}:${fy},scale=${outW}:${outH}:flags=lanczos`, '-frames:v', String(count), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 30 })
if (hi.status !== 0) { console.error(hi.stderr.toString()); process.exit(1) }

const rgba = Buffer.alloc(outW * outH * 4 * count)
for (let f = 0; f < count; f++) {
  const m = masks[f]
  // máscara suavizada (caja 3x3) para que el borde tenga degradado y no escalones
  const soft = new Float32Array(AW * AH)
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
    let a = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      a += m[Math.min(AH - 1, Math.max(0, y + dy)) * AW + Math.min(AW - 1, Math.max(0, x + dx))]
    }
    soft[y * AW + x] = a / 9
  }
  const src = hi.stdout.subarray(f * outW * outH * 3, (f + 1) * outW * outH * 3)
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    // muestreo bilineal de la máscara suavizada: bordes limpios a cualquier escala
    const mx = minX + ((x + 0.5) / outW) * cw - 0.5, my = minY + ((y + 0.5) / outH) * ch - 0.5
    const x0 = Math.min(AW - 1, Math.max(0, Math.floor(mx))), y0 = Math.min(AH - 1, Math.max(0, Math.floor(my)))
    const x1 = Math.min(AW - 1, x0 + 1), y1 = Math.min(AH - 1, y0 + 1)
    const tx = Math.min(1, Math.max(0, mx - x0)), ty = Math.min(1, Math.max(0, my - y0))
    const a = (soft[y0 * AW + x0] * (1 - tx) + soft[y0 * AW + x1] * tx) * (1 - ty) + (soft[y1 * AW + x0] * (1 - tx) + soft[y1 * AW + x1] * tx) * ty
    const o = (f * outW * outH + y * outW + x) * 4
    const i = (y * outW + x) * 3
    rgba[o] = src[i]; rgba[o + 1] = src[i + 1]; rgba[o + 2] = src[i + 2]
    rgba[o + 3] = Math.round(a * 255)
  }
}

const outDir = path.join(__dirname, '..', 'public', 'videos', name)
fs.mkdirSync(outDir, { recursive: true })
for (const old of fs.readdirSync(outDir)) if (old.endsWith('.webp')) fs.unlinkSync(path.join(outDir, old))
const round = (n) => Math.round(n * 100) / 100

if (VISTAS) {
  // 4a) por vista: color en JPEG con el color completo (sin bloques en rojos intensos) y la silueta
  // en una máscara PNG aparte; el visor las junta al dibujar
  for (const old of fs.readdirSync(outDir)) if (/.(jpg|png)$/.test(old)) fs.unlinkSync(path.join(outDir, old))
  const raw = ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${outW}x${outH}`, '-r', String(fps), '-i', '-', '-start_number', '0']
  for (const args of [
    ['-pix_fmt', 'yuvj444p', '-q:v', '3', path.join(outDir, '%02d.jpg')],
    ['-vf', 'alphaextract', '-pix_fmt', 'gray', '-compression_level', '9', path.join(outDir, '%02d-m.png')],
  ]) {
    const enc = spawnSync('ffmpeg', [...raw, ...args], { input: rgba, maxBuffer: 1 << 30 })
    if (enc.status !== 0) { console.error(enc.stderr.toString()); process.exit(1) }
  }
  const meta = { frames: count, views: true, frameWidth: outW, frameHeight: outH, fps: round(fps) }
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
  const kb = Math.round(fs.readdirSync(outDir).filter((n) => /.(jpg|png)$/.test(n)).reduce((t, n) => t + fs.statSync(path.join(outDir, n)).size, 0) / 1024)
  console.log(`${name}: ${count} vistas ${outW}x${outH} → public/videos/${name}/00..${String(count - 1).padStart(2, '0')}.jpg + máscaras (${kb} KB en total)`)
  process.exit(0)
}

// 4b) tira de cuadros en una sola imagen WebP con transparencia
const cols = 10
const rows = Math.ceil(count / cols)
const enc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${outW}x${outH}`, '-r', String(fps), '-i', '-',
  '-vf', `tile=${cols}x${rows}:padding=0:color=0x00000000`, '-frames:v', '1', '-c:v', 'libwebp', '-quality', '88', '-pix_fmt', 'yuva420p',
  path.join(outDir, 'sprite.webp')], { input: rgba, maxBuffer: 1 << 30 })
if (enc.status !== 0) { console.error(enc.stderr.toString()); process.exit(1) }

const meta = { frames: count, cols, rows, frameWidth: outW, frameHeight: outH, fps: round(fps) }
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
const kb = Math.round(fs.statSync(path.join(outDir, 'sprite.webp')).size / 1024)
console.log(`${name}: ${count} cuadros ${outW}x${outH} → public/videos/${name}/sprite.webp (${kb} KB)`)
