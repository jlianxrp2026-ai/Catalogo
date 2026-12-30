// Público: precios, fotos y perfumes cambiados desde el panel ("cambios"), y qué perfumes y presentaciones hay en existencia, para el catálogo. No dice cuántas unidades quedan, solo si son pocas.
//  GET → { "disponibles": { "Yara": { "Botella Completa (Original)": "pocas" | "hay" } } }
import { dbConfigured } from './_db.js'
import { allChanges } from './_catalogo.js'
import { allStock } from './_inventario.js'

const POCAS = 2 // con esta cantidad o menos se avisa "Últimas unidades"

export async function GET() {
  const disponibles = {}
  let cambios = []
  if (dbConfigured()) {
    const [stock, saved] = await Promise.all([allStock(), allChanges()])
    cambios = saved
    for (const { name, size, qty } of stock) if (qty > 0) (disponibles[name] ||= {})[size] = qty <= POCAS ? 'pocas' : 'hay'
  }
  // 30 s en la CDN: aguanta muchas visitas sin consultar la base cada vez
  return Response.json({ disponibles, cambios }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=60' } })
}
