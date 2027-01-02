// Comisiones de las revendedoras: un solo cálculo para el panel y el servidor (api/revendedoras).
//  - Q25 por cada perfume de 60 ML de un pedido PAGADO con su código y que no esté cancelado.
//  - Cortes el 10 y el 25 (ese día incluido). Lo del 10 se paga el 15; lo del 25, el último día del mes.
//  - Lo que no se pagó en su corte sigue pendiente y entra en el siguiente pago.
export const COMISION = 25
export const META_MENSUAL = 4

// Guatemala está siempre 6 horas detrás de la hora universal (no cambia de horario)
export const diaGT = (iso) => new Date(new Date(iso).getTime() - 6 * 36e5).toISOString().slice(0, 10)
const sumarDias = (dia, n) => new Date(Date.parse(dia) + n * 864e5).toISOString().slice(0, 10)

// Corte al que pertenece un día: el primer 10 o 25 que llega
export function corteDe(dia) {
  const d = Number(dia.slice(8))
  if (d <= 10) return `${dia.slice(0, 8)}10`
  if (d <= 25) return `${dia.slice(0, 8)}25`
  return `${sumarDias(`${dia.slice(0, 8)}28`, 4).slice(0, 8)}10`
}
export const diaDePago = (corte) => (corte.endsWith('10') ? `${corte.slice(0, 8)}15` : sumarDias(`${corteDe(sumarDias(corte, 1)).slice(0, 8)}01`, -1))
// Último corte que ya cerró: el día del corte todavía se puede vender
export const corteCerrado = (hoy) => {
  const d = Number(hoy.slice(8))
  if (d > 25) return `${hoy.slice(0, 8)}25`
  if (d > 10) return `${hoy.slice(0, 8)}10`
  return `${sumarDias(`${hoy.slice(0, 8)}01`, -1).slice(0, 8)}25`
}

export const unidades60 = (o) => o.items.reduce((n, i) => n + (/^\s*60\s*ml\b/i.test(i.variant || '') ? Math.max(1, Number(i.qty) || 1) : 0), 0)
// Pedidos pagados antes de que se guardara la fecha de pago: se usa la de entrega o la del pedido
export const pagadoEl = (o) => diaGT(o.paidAt || o.deliveredAt || o.createdAt)
// Después de una baja su código ya no gana; lo vendido antes sí se paga
export const deBaja = (s, o) => (s.bajas || []).some((b) => o.createdAt > b.desde && (!b.hasta || o.createdAt < b.hasta))

const suma = (lista) => lista.reduce((n, p) => n + p.monto, 0)

// Estado de cuenta de una revendedora. `pagos` son los ya hechos: [{ codigo, pedidos: [{ id, monto }] }]
export function cuentaDe(s, orders, pagos, hoy = diaGT(Date.now())) {
  const cerrado = corteCerrado(hoy)
  const yaPagado = new Map()
  for (const p of pagos) if (p.codigo === s.codigo) for (const x of p.pedidos) yaPagado.set(x.id, (yaPagado.get(x.id) || 0) + x.monto)
  const porPagar = []
  const enCurso = []
  const sinCobrar = []
  let mes = 0
  for (const o of s.codigo ? orders : []) {
    if (o.ref !== s.codigo || o.status === 'cancelado' || deBaja(s, o)) continue
    const unidades = unidades60(o)
    if (!unidades) continue
    if (!o.paid) { sinCobrar.push({ id: o.id, numero: o.number, unidades }); continue }
    const dia = pagadoEl(o)
    if (dia.slice(0, 7) === hoy.slice(0, 7)) mes += unidades
    const monto = unidades * COMISION - (yaPagado.get(o.id) || 0)
    if (monto > 0) (dia <= cerrado ? porPagar : enCurso).push({ id: o.id, numero: o.number, unidades: monto / COMISION, monto })
  }
  return { corte: cerrado, porPagar, enCurso, sinCobrar, mes, totalPorPagar: suma(porPagar), totalEnCurso: suma(enCurso) }
}
