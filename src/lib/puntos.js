// Puntos y premios de los revendedores. Cada mes empieza de cero.
//  - 5 puntos por cada perfume de 60 ML que da comisión, en el mes en que se pagó.
//  - 1 punto por publicación compartida: máximo 3 por semana (lunes a domingo) y 12 al mes.
//  - Al cerrar el mes se entrega solo el premio más alto que alcanzó.
import { deBaja, diaGT, pagadoEl, unidades60 } from './comisiones.js'

export const PUNTOS_VENTA = 5
export const MAX_SEMANA = 3
export const MAX_MES = 12
export const PREMIOS = [
  { nivel: 'Bronce', icono: '🥉', puntos: 30, premio: '1 decant de 10 ML a elegir' },
  { nivel: 'Plata', icono: '🥈', puntos: 60, premio: '1 perfume de 60 ML a elegir' },
  { nivel: 'Oro', icono: '🥇', puntos: 110, premio: '1 perfume de 60 ML a elegir y Q100 en efectivo' },
]

// Lunes de la semana de un día
export const semanaDe = (dia) => {
  const t = Date.parse(dia)
  return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10)
}
export const enSemana = (s, dia) => (s.compartio || []).filter((d) => semanaDe(d) === semanaDe(dia)).length
const premioDe = (puntos) => PREMIOS.findLast((p) => puntos >= p.puntos) || null

// `entregados`: [{ codigo, mes, nivel, premio }]
export function puntosDe(s, orders, entregados = [], hoy = diaGT(Date.now())) {
  const mesActual = hoy.slice(0, 7)
  const meses = new Map([[mesActual, { ventas: 0, compartio: 0 }]])
  const de = (mes) => { if (!meses.has(mes)) meses.set(mes, { ventas: 0, compartio: 0 }); return meses.get(mes) }
  for (const o of s.codigo ? orders : []) {
    if (o.ref !== s.codigo || o.status === 'cancelado' || !o.paid || deBaja(s, o)) continue
    const n = unidades60(o)
    if (n) de(pagadoEl(o).slice(0, 7)).ventas += n
  }
  for (const d of s.compartio || []) de(d.slice(0, 7)).compartio++
  const lista = [...meses].map(([mes, m]) => {
    const puntos = m.ventas * PUNTOS_VENTA + Math.min(m.compartio, MAX_MES)
    return { mes, ...m, puntos, premio: premioDe(puntos) }
  })
  const actual = lista.find((m) => m.mes === mesActual)
  return {
    ...actual,
    siguiente: PREMIOS.find((p) => p.puntos > actual.puntos) || null,
    semana: enSemana(s, hoy),
    // Meses ya cerrados con premio sin entregar
    porEntregar: lista.filter((m) => m.mes < mesActual && m.premio && !entregados.some((e) => e.codigo === s.codigo && e.mes === m.mes)).sort((a, b) => a.mes.localeCompare(b.mes)),
  }
}
