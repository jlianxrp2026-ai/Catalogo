// Lee el texto de una captura de chat en este mismo dispositivo: la foto no se sube a ningún lado.
// (La primera vez se descarga el lector en español.)
const HORA = /\s*\b\d{1,2}[:.]\d{2}\s*(?:[ap]\s*\.?\s*m\b\.?)?\s*[^\p{L}\d]*(?:[vV/WwJj4]{1,3})?\s*$/iu
const TELEFONO = /\+?\d(?:[\s().-]*\d){7,}/g
const INTERFAZ = /^(en l[ií]nea|escribiendo.*|mensaje|escribe un mensaje|hoy|ayer|reenviado|editado|responder|enviar mensaje|visto|activo.*|[uú]lt\.? vez.*|(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)|\d{1,2} de \p{L}+( de \d{4})?|\d{1,2}\/\d{1,2}\/\d{2,4})$/iu

// Quita horas, teléfonos y textos de la app; deja solo renglones que pueden ser el comentario
export const renglones = (texto) => String(texto).split('\n')
  .map((l) => l.replace(TELEFONO, '').replace(HORA, '').replace(/\s+/g, ' ').trim())
  .filter((l) => (l.match(/\p{L}/gu) || []).length >= 3 && !INTERFAZ.test(l))

// Más grande, en grises y con letra oscura sobre fondo claro: se lee mucho mejor
async function preparar(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(2.5, Math.max(1, 1500 / img.naturalWidth), 5000 / img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * k)
    canvas.height = Math.round(img.naturalHeight * k)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let suma = 0
    for (let i = 0; i < d.data.length; i += 4) {
      const g = d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11
      d.data[i] = g
      suma += g
    }
    const oscura = suma / (d.data.length / 4) < 115
    for (let i = 0; i < d.data.length; i += 4) {
      const g = oscura ? 255 - d.data[i] : d.data[i]
      d.data[i] = d.data[i + 1] = d.data[i + 2] = g
    }
    ctx.putImageData(d, 0, 0)
    return canvas
  } finally { URL.revokeObjectURL(url) }
}

export async function leerCaptura(file, onProgress) {
  const canvas = await preparar(file)
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('spa', 1, { logger: (m) => { if (m.status === 'recognizing text') onProgress?.(Math.round(m.progress * 100)) } })
  try { return renglones((await worker.recognize(canvas)).data.text) } finally { worker.terminate() }
}
