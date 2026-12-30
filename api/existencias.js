// Público: qué perfumes y presentaciones hay en existencia, para el catálogo. No dice cuántas unidades quedan, solo si son pocas.
//  GET → { "disponibles": { "Yara": { "Botella Completa (Original)": "pocas" | "hay" } } }
import { dbConfigured } from './_db.js'
import { allStock } from './_inventario.js'

const POCAS = 2 // con esta cantidad o menos se avisa "Últimas unidades"

export async function GET() {
  const disponibles = {}
  if (dbConfigured()) {
    for (const { name, size, qty } of await allStock()) if (qty > 0) (disponibles[name] ||= {})[size] = qty <= POCAS ? 'pocas' : 'hay'
  }
  // 30 s en la CDN: aguanta muchas visitas sin consultar la base cada vez
  return Response.json({ disponibles }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=60' } })
}
