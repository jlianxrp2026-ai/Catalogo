// Cambios hechos desde /pedidos → Inventario (precios, fotos y perfumes nuevos) aplicados sobre productos.json.
// Lo usan el catálogo, el panel y el servidor.
//  cambio = { id, prices?: { presentación: número | null }, foto?: 'código', nuevo?: { name, brand, category, subcategory, description } }
export const SIZES = ['DECANTS 10ML', '60 ML (Genérico)', '100 ML (Genérico)', 'Botella Completa (Original)', 'Relleno (Genérico)']
export const COTIZAR = 'Cotizar en tienda'

const conCambio = (p, c) => ({
  ...p,
  image: c.foto ? `/api/foto?v=${c.foto}` : p.image,
  options: p.options.map((o) => (c.prices && o.size in c.prices ? { ...o, price: c.prices[o.size] ?? COTIZAR } : o)),
})

export function aplicarCambios(productos, cambios = []) {
  if (!cambios.length) return productos
  const byId = new Map(cambios.map((c) => [c.id, c]))
  return [
    ...productos.map((p) => (byId.has(p.id) ? conCambio(p, byId.get(p.id)) : p)),
    ...cambios.filter((c) => c.nuevo).map((c) => conCambio({ id: c.id, ...c.nuevo, options: SIZES.map((size) => ({ size, price: COTIZAR })) }, c)),
  ]
}
