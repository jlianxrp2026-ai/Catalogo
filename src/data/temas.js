// Páginas por tema para buscadores: cada una abre el catálogo ya filtrado.
// Si se agrega una, ponerla también en "rewrites" de vercel.json.
export const TEMAS = [
  { ruta: 'perfumes-arabes', nombre: 'Perfumes árabes', titulo: 'Perfumes árabes en Guatemala', category: 'Árabes', texto: 'Fragancias árabes en decant de 10 ML, versión genérica o botella original. Mira las notas y los precios de cada una y pide por WhatsApp: enviamos a toda Guatemala o recoges en tienda.' },
  { ruta: 'perfumes-de-disenador', nombre: 'Perfumes de diseñador', titulo: 'Perfumes de diseñador en Guatemala', category: 'Diseñador', texto: 'Las casas de diseñador más buscadas en decant de 10 ML, versión genérica o botella original. Compara notas y precios y pide por WhatsApp: enviamos a toda Guatemala o recoges en tienda.' },
  { ruta: 'perfumes-para-mujer', nombre: 'Perfumes para mujer', titulo: 'Perfumes para mujer en Guatemala', category: 'Todas', gender: 'Damas', texto: 'Perfumes para dama y unisex: dulces, florales, avainillados y más, con sus notas y precios. Enviamos a toda Guatemala o recoges en tienda.' },
  { ruta: 'perfumes-para-hombre', nombre: 'Perfumes para hombre', titulo: 'Perfumes para hombre en Guatemala', category: 'Todas', gender: 'Caballeros', texto: 'Perfumes para caballero y unisex: amaderados, cítricos, especiados y más, con sus notas y precios. Enviamos a toda Guatemala o recoges en tienda.' },
  { ruta: 'decants', nombre: 'Decants', titulo: 'Decants de perfumes en Guatemala', category: 'Todas', size: 'DECANTS 10ML', texto: 'Frascos de 10 ML para probar una fragancia antes de llevar una botella. Elige entre todo el catálogo: enviamos a toda Guatemala o recoges en tienda.' },
]

export const temaFromPath = (path) => TEMAS.find((t) => path.replace(/\/$/, '') === `/${t.ruta}`) || null

// Los unisex (sin subcategoría) salen tanto en dama como en caballero, igual que en los filtros del catálogo
export const enTema = (p, t) => (t.category === 'Todas' || p.category === t.category)
  && (!t.gender || !p.subcategory || p.subcategory === t.gender)
  && (!t.size || p.options.some((o) => o.size === t.size))
