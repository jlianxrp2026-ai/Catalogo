// Imagen vertical (1080×1920) de un perfume para estados de WhatsApp e historias de Instagram, Facebook y TikTok.
// Arriba y abajo queda libre: ahí esas apps ponen su propia barra y el texto.
import { brandLabel, genderLabel } from './catalog'

const W = 1080
const H = 1920
const SERIF = '"Playfair Display", Georgia, serif'
const SANS = '"Plus Jakarta Sans", Arial, sans-serif'

const cargar = (src) => new Promise((ok, mal) => {
  const img = new Image()
  img.onload = () => ok(img)
  img.onerror = () => mal(new Error('imagen'))
  img.src = src
})

const caja = (ctx, x, y, w, h, r) => {
  ctx.beginPath()
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

function dentro(ctx, img, x, y, w, h) {
  const k = Math.min(w / img.width, h / img.height)
  ctx.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k)
}

// Parte el nombre en una o dos líneas y baja la letra hasta que quepa
function lineas(ctx, texto, ancho) {
  for (let size = 88; ; size -= 4) {
    ctx.font = `700 ${size}px ${SERIF}`
    const cabe = (t) => ctx.measureText(t).width <= ancho
    if (cabe(texto)) return { size, filas: [texto] }
    const p = texto.split(' ')
    for (let i = p.length - 1; i > 0 && size <= 72; i--) {
      const filas = [p.slice(0, i).join(' '), p.slice(i).join(' ')]
      if (filas.every(cabe)) return { size, filas }
    }
    if (size <= 36) return { size, filas: [texto] }
  }
}

async function dibujarQR(ctx, url, x, y, lado) {
  const { default: qrcode } = await import('qrcode-generator')
  const qr = qrcode(0, 'M')
  qr.addData(url)
  qr.make()
  const n = qr.getModuleCount()
  const celda = Math.floor(lado / (n + 6))
  const borde = (lado - celda * n) / 2
  ctx.fillStyle = '#fff'
  caja(ctx, x, y, lado, lado, 20)
  ctx.fill()
  ctx.fillStyle = '#000'
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (qr.isDark(f, c)) ctx.fillRect(x + borde + c * celda, y + borde + f * celda, celda, celda)
}

// `dibujo`: el <svg> de BottleArt, para los perfumes sin foto. `precio`: { size, texto } o null.
export async function crearHistoria({ product, dibujo, precio, url }) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const svg = dibujo && new XMLSerializer().serializeToString(dibujo).replace('<svg', '<svg width="880" height="1040"')
  const [foto, logo] = await Promise.all([
    cargar(product.image || `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`),
    cargar('/logo-wf.png').catch(() => null),
    ...[`700 88px ${SERIF}`, `600 30px ${SANS}`, `800 80px ${SANS}`].map((f) => document.fonts?.load(f).catch(() => null)),
  ])

  ctx.fillStyle = '#050506'
  ctx.fillRect(0, 0, W, H)
  const luz = ctx.createRadialGradient(W / 2, 640, 80, W / 2, 640, 900)
  luz.addColorStop(0, 'rgba(255,255,255,0.16)')
  luz.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = luz
  ctx.fillRect(0, 0, W, H)
  if (logo) dentro(ctx, logo, W / 2 - 60, 150, 120, 110)

  // Foto
  ctx.save()
  caja(ctx, 180, 290, 720, 720, 44)
  ctx.fillStyle = product.image ? '#fff' : '#26262b'
  ctx.fill()
  ctx.clip()
  dentro(ctx, foto, 210, 320, 660, 660)
  ctx.restore()
  ctx.textAlign = 'center'
  if (!product.image) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.font = `600 24px ${SANS}`
    ctx.fillText('Imagen referencial', W / 2, 988)
  }

  // Marca, nombre y precio
  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.font = `600 30px ${SANS}`
  ctx.fillText(`${brandLabel(product)} · ${genderLabel(product)}`.toUpperCase(), W / 2, 1074, 920)
  const { size, filas } = lineas(ctx, product.name, 920)
  ctx.fillStyle = '#fff'
  let y = 1090 + size
  for (const t of filas) {
    ctx.fillText(t, W / 2, y, 920)
    y += size * 1.08
  }
  if (precio) {
    ctx.font = `800 72px ${SANS}`
    const a = ctx.measureText(precio.texto).width
    ctx.font = `600 32px ${SANS}`
    const b = Math.min(ctx.measureText(precio.size).width, 620)
    const x = (W - a - 24 - b) / 2
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    ctx.fillText(precio.size, x + a + 24, y + 16, 620)
    ctx.fillStyle = '#fff'
    ctx.font = `800 72px ${SANS}`
    ctx.fillText(precio.texto, x, y + 16)
  }

  // Cómo entrar: código y dirección escrita
  const base = 1400
  await dibujarQR(ctx, url, 140, base, 220)
  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.font = `600 32px ${SANS}`
  ctx.fillText('Escanea el código o entra a', 396, base + 72, 560)
  ctx.fillStyle = '#fff'
  ctx.font = `800 52px ${SANS}`
  ctx.fillText(new URL(url).host, 396, base + 136, 560)
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.font = `600 28px ${SANS}`
  ctx.fillText('Envíos a toda Guatemala', 396, base + 188, 560)

  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.92))
  if (!blob) throw new Error('imagen')
  return new File([blob], `${new URL(url).pathname.split('/').pop()}.jpg`, { type: 'image/jpeg' })
}
