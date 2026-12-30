// Adivina qué perfume y presentación de la página es cada producto del sistema de la tienda.
// Solo propone: los enlaces los confirma una persona en Panel → Sistema.
const DECANT = 'DECANTS 10ML', P60 = '60 ML (Genérico)', P100 = '100 ML (Genérico)', ORIGINAL = 'Botella Completa (Original)'

// Formas distintas de escribir lo mismo en el sistema
const IGUALES = [[/od+[iy]s+e[yt]/g, 'odyssey'], [/\bacqua\b/g, 'aqua'], [/hallowen/g, 'halloween'], [/lataf+a/g, 'lattafa'], [/khamrah?\b/g, 'khamrah'], [/qawha|waha/g, 'qahwa'],
  [/madeimoselle/g, 'mademoiselle'], [/intensly/g, 'intensely'], [/club the/g, 'club de'], [/9 ?pm/g, '9pm'], [/9 ?am/g, '9am'], [/\bch\b/g, 'carolina herrera'], [/\bjpg\b/g, 'jean paul gaultier'], [/\bblsuh\b/g, 'blush']]
const SOBRAN = new Set('ml 10 60 100 200 10ml 60ml 100ml 200ml edp edt men man woman lady for him her original de the la le el y and mujer hombre'.split(' '))
const limpiar = (s) => IGUALES.reduce((t, [a, b]) => t.replace(a, b), String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ')).trim()
const palabras = (s) => new Set(limpiar(s).split(/\s+/).filter((x) => x && !SOBRAN.has(x)))

export function presentacionDe({ nombre, precio }) {
  if (/\b10 ?ml/i.test(nombre)) return DECANT
  if (/\b60 ?(ml)?\b/i.test(nombre)) return P60
  if (precio >= 300) return ORIGINAL
  if (/\b100 ?ml/i.test(nombre) || precio >= 180) return P100
  return precio >= 100 ? P60 : DECANT
}

const MUJER = /\b(mujer|woman|lady)\b/i
const HOMBRE = /\b(man|men|hombre|him)\b/i
const NO_VAN = /body spray|^set\b|relleno|anticipo/i

// → { opciones: [ids más parecidos], size, seguro, noVa }
export function sugerir(producto, perfumes) {
  const size = presentacionDe(producto)
  if (NO_VAN.test(producto.nombre)) return { opciones: [], size, seguro: false, noVa: true }
  const a = palabras(producto.nombre)
  const notas = perfumes.map((p) => {
    const n = palabras(p.name)
    const marca = palabras(p.brand)
    const comunes = [...n].filter((t) => a.has(t)).length
    const explicadas = [...a].filter((t) => n.has(t) || marca.has(t)).length
    return { id: p.id, comunes, s: (n.size ? comunes / n.size : 0) + (a.size ? explicadas / a.size : 0) }
  }).filter((x) => x.comunes && x.s >= 0.7).sort((x, y) => y.s - x.s)
  // Seguro: coinciden todas las palabras, ningún otro perfume coincide igual, es para el mismo público y el tamaño existe en la página
  const mejor = perfumes.find((p) => p.id === notas[0]?.id)
  const otroPublico = (MUJER.test(producto.nombre) && mejor?.subcategory === 'Caballeros') || (HOMBRE.test(producto.nombre) && mejor?.subcategory === 'Damas')
  const dudoso = otroPublico || /\b200 ?ml/i.test(producto.nombre)
  return { opciones: notas.slice(0, 5).map((x) => x.id), size, seguro: !dudoso && notas[0]?.s > 1.99 && !(notas[1]?.s > 1.99), noVa: false }
}
