// Registro de dispositivos para avisos push (protegido con la clave del panel)
//  GET    → llave pública para suscribirse
//  POST   { subscription, device }        → guarda este dispositivo
//  POST   ?prueba=1 { endpoint }           → manda un aviso de prueba solo a ese dispositivo
//  DELETE { endpoint }                     → deja de enviar avisos a ese dispositivo
import { json, panelGuard } from './_db.js'
import { getVapid, pushToAll, removeSubscription, saveSubscription } from './_push.js'

export async function GET(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  return json({ publicKey: (await getVapid()).publicKey })
}

export async function POST(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  const body = await request.json().catch(() => null)
  if (new URL(request.url).searchParams.has('prueba')) {
    if (!body?.endpoint) return json({ error: 'Falta el dispositivo' }, 400)
    const { sent } = await pushToAll({ title: '🔔 ¡Avisos activados!', body: 'Así te llegarán los pedidos nuevos, aunque la app esté cerrada.', tag: 'prueba' }, { only: body.endpoint })
    return json({ ok: sent > 0, sent })
  }
  try {
    await saveSubscription(body?.subscription, body?.device)
  } catch (err) {
    return json({ error: err.message }, 400)
  }
  return json({ ok: true })
}

export async function DELETE(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  const body = await request.json().catch(() => null)
  if (body?.endpoint) await removeSubscription(body.endpoint)
  return json({ ok: true })
}
