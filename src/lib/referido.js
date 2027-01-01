// Código de quien recomendó: llega en el link (worldofmiagt.com/?ref=REV-001) y acompaña al cliente hasta su pedido.
// Sirve para revendedoras (REV-001) y para clientes que recomiendan (ANA25).
// La página solo revisa que el código esté bien escrito: que exista y que toque comisión lo confirma la tienda.
const CLAVE = 'wf-ref'
const DIAS = 30 // si el cliente compra en este plazo, la recomendación cuenta

// "rev 1", "REV-001" y "rev001" son el mismo código. Devuelve '' si no es un código.
export function normalizarRef(v) {
  const m = /^([A-ZÑ]{2,15})[\s_-]*(\d{1,4})$/.exec(String(v ?? '').trim().toUpperCase())
  if (!m) return ''
  return m[1] === 'REV' ? `REV-${String(Number(m[2])).padStart(3, '0')}` : `${m[1]}${m[2]}`
}

// Busca "vengo de parte de REV-001" en un mensaje de WhatsApp
export const refDeTexto = (texto) => normalizarRef(/vengo\s+de\s+parte\s+de:?\s+([a-zñ]{2,15}[ _-]?\d{1,4})(?![a-zñ\d])/i.exec(String(texto ?? '').replace(/[*_~]/g, ''))?.[1])

export const fraseRef = (ref) => `Vengo de parte de ${ref}`
export const conRef = (url, ref) => (ref ? `${url}${url.includes('?') ? '&' : '?'}ref=${encodeURIComponent(ref)}` : url)

// Al entrar: el último link con código es el que cuenta
export function guardarRef(search = window.location.search, ahora = Date.now()) {
  const ref = normalizarRef(new URLSearchParams(search).get('ref'))
  if (ref) try { localStorage.setItem(CLAVE, JSON.stringify({ ref, hasta: ahora + DIAS * 864e5 })) } catch { /* sin almacenamiento */ }
}

export function leerRef(ahora = Date.now()) {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE) || 'null')
    if (d?.hasta > ahora) return normalizarRef(d.ref)
  } catch { /* sin almacenamiento */ }
  return normalizarRef(new URLSearchParams(window.location.search).get('ref'))
}

// Chat directo de WhatsApp: el código también va en el saludo
export const saludoRef = (ref = leerRef()) => (ref ? `Hola, vengo de parte de ${ref}. ` : 'Hola, ')
