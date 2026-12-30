// Público: fotos de perfumes subidas desde el panel.  GET ?v=<código>
import { dbConfigured } from './_db.js'
import { getPhoto } from './_catalogo.js'

export async function GET(request) {
  const code = new URL(request.url).searchParams.get('v') || ''
  const b64 = dbConfigured() && /^[a-f0-9]{24}$/.test(code) ? await getPhoto(code) : null
  if (!b64) return new Response('No encontrada', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  // Cada foto nueva tiene su propio código, así que se puede guardar para siempre
  return new Response(Buffer.from(b64, 'base64'), {
    headers: { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
  })
}
