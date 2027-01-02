import { useState } from 'react'
import { COMISION, META_MENSUAL, corteDe, cuentaDe, diaDePago, diaGT } from '../lib/comisiones'
import { MAX_SEMANA, PREMIOS, PUNTOS_VENTA, puntosDe } from '../lib/puntos'
import { normalizarRef } from '../lib/referido'
import { dayOf, formatDate, formatQ, waLink } from './orders'

const perfumes = (n) => `${n} ${n === 1 ? 'perfume' : 'perfumes'}`
const contar = (lista) => lista.reduce((n, p) => n + p.unidades, 0)
const numeros = (lista) => lista.map((p) => `#${p.numero}`).join(', ')
const resumen = (s, lista, total, pagado) => `Hola ${s.nombre.split(' ')[0]} 👋, ${pagado ? 'ya te pagamos' : 'este es el resumen de'} tu comisión de World of Mia.\n\nCódigo: *${s.codigo}*\n${perfumes(contar(lista))} de 60 ML × Q${COMISION}\nPedidos: ${numeros(lista)}\n💰 Total: *${formatQ(total)}*\n\n¡Gracias por recomendarnos! ✨`

const nombreMes = (mes) => new Date(`${mes}-15T12:00:00Z`).toLocaleDateString('es-GT', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const hola = (s) => `Hola ${s.nombre.split(' ')[0]}`
const avance = (s, p) => `${hola(s)} 👋, así vas este mes en World of Mia:\n\n⭐ *${p.puntos} puntos*\n• ${perfumes(p.ventas)} de 60 ML vendidos\n• ${p.compartio} ${p.compartio === 1 ? 'publicación compartida' : 'publicaciones compartidas'}\n\n${p.premio ? `${p.premio.icono} Ya alcanzaste ${p.premio.nivel}: ${p.premio.premio}.\n` : ''}${p.siguiente ? `Te faltan ${p.siguiente.puntos - p.puntos} puntos para ${p.siguiente.nivel} ${p.siguiente.icono}: ${p.siguiente.premio}.` : '¡Llegaste al nivel más alto! 🎉'}`
const ganaste = (s, m) => `¡Felicidades, ${s.nombre.split(' ')[0]}! 🎉 En ${nombreMes(m.mes)} juntaste ${m.puntos} puntos y ganaste el premio ${m.premio.nivel} ${m.premio.icono}:\n\n🎁 *${m.premio.premio}*\n\nPasa a la tienda por tu premio. ¡Gracias por recomendarnos! ✨`

export default function Comisiones({ datos, orders, busy, run }) {
  const hoy = diaGT(Date.now())
  const pagos = datos.pagos || []
  const premios = datos.premios || []
  const [dia, setDia] = useState(hoy)
  const conCodigo = datos.solicitudes.filter((s) => s.codigo)
  const cuentas = conCodigo.map((s) => ({ s, c: cuentaDe(s, orders, pagos, hoy), p: puntosDe(s, orders, premios, hoy) }))
    .filter(({ s, c, p }) => s.estado === 'aceptada' || p.porEntregar.length || c.totalPorPagar || c.totalEnCurso)
    .sort((a, b) => b.c.totalPorPagar - a.c.totalPorPagar || b.p.porEntregar.length - a.p.porEntregar.length || b.p.puntos - a.p.puntos || a.s.codigo.localeCompare(b.s.codigo))
  const deNadie = orders.filter((o) => o.ref?.startsWith('REV-') && o.status !== 'cancelado' && !conCodigo.some((s) => s.codigo === normalizarRef(o.ref)) && !pagos.some((p) => p.codigo === o.ref))
  if (!cuentas.length && !pagos.length && !premios.length && !deNadie.length) return null

  const total = cuentas.reduce((n, { c }) => n + c.totalPorPagar, 0)
  const enCurso = cuentas.reduce((n, { c }) => n + c.totalEnCurso, 0)
  const corteActual = corteDe(hoy)
  const fechaPago = cuentas.length ? diaDePago(cuentas[0].c.corte) : ''
  const nombre = (codigo) => conCodigo.find((s) => s.codigo === codigo)?.nombre || codigo

  return (
    <section>
      <h2 className="po-sis-titulo">Comisiones y puntos</h2>
      <div className="po-com-total">
        <p><span>Por pagar</span><strong>{formatQ(total)}</strong><small>{total ? (fechaPago < hoy ? `Atrasado, tocaba: ${formatDate(fechaPago)}` : `Se paga: ${formatDate(fechaPago)}`) : 'Nada pendiente del último corte'}</small></p>
        <p><span>En curso</span><strong>{formatQ(enCurso)}</strong><small>Cierra: {formatDate(corteActual)} · se paga: {formatDate(diaDePago(corteActual))}</small></p>
      </div>
      <details className="po-com-pagos">
        <summary>Cómo se ganan los premios</summary>
        <p className="po-help">{PUNTOS_VENTA} puntos por cada perfume de 60 ML pagado y 1 por publicación compartida (máximo {MAX_SEMANA} por semana). Los puntos empiezan de cero cada mes y se entrega el premio más alto que alcance.</p>
        <ul className="po-com-premios">{PREMIOS.map((x) => <li key={x.nivel}>{x.icono} <strong>{x.nivel}, {x.puntos} puntos:</strong> {x.premio}</li>)}</ul>
      </details>
      {cuentas.some(({ s }) => s.estado === 'aceptada') && <label className="po-rev-codigo po-com-dia">Día en que compartieron<input type="date" value={dia} max={hoy} onChange={(e) => setDia(e.target.value || hoy)} /></label>}
      <ul className="po-res-lista">
        {cuentas.map(({ s, c, p }) => (
          <li key={s.id}>
            <span className="po-res-de"><strong>{s.nombre}</strong><span className="po-chip ch-ref">{s.codigo}</span>{s.estado !== 'aceptada' && <small>De baja: se le paga lo que vendió antes</small>}</span>
            <p>
              {c.totalPorPagar > 0 && <><strong>{formatQ(c.totalPorPagar)} por pagar</strong> · {perfumes(contar(c.porPagar))} ({numeros(c.porPagar)}){'\n'}</>}
              {c.totalEnCurso > 0 && <>{formatQ(c.totalEnCurso)} en curso · {perfumes(contar(c.enCurso))} ({numeros(c.enCurso)}){'\n'}</>}
              {c.sinCobrar.length > 0 && <>Falta marcar como pagados: {numeros(c.sinCobrar)}. Hasta entonces no suman.{'\n'}</>}
              Este mes: {c.mes} de {META_MENSUAL} perfumes de la meta · compartió {p.semana} de {MAX_SEMANA} veces esta semana{'\n'}
              ⭐ <strong>{p.puntos} puntos</strong>{p.premio && ` · ${p.premio.icono} ${p.premio.nivel}`}{p.siguiente ? ` · faltan ${p.siguiente.puntos - p.puntos} para ${p.siguiente.nivel}` : ' · nivel más alto'}
            </p>
            {p.porEntregar.map((m) => (
              <div className="po-com-premio" key={m.mes}>
                <p>🎁 <strong>Premio de {nombreMes(m.mes)}:</strong> {m.premio.premio} ({m.premio.nivel}, {m.puntos} puntos)</p>
                <div className="po-res-botones">
                  <button className="po-btn po-btn-solid" disabled={busy} onClick={() => { if (window.confirm(`¿Ya le entregaste a ${s.nombre} su premio: ${m.premio.premio}?`)) run('PUT', { id: s.id, premio: m.mes }, 'Premio entregado ✓') }}>Marcar entregado</button>
                  <a className="po-btn po-btn-ghost" href={waLink(s.telefono, ganaste(s, m))} target="_blank" rel="noopener noreferrer">Avisarle que ganó</a>
                </div>
              </div>
            ))}
            {s.estado === 'aceptada' && (
              <div className="po-res-botones">
                <button className="po-btn po-btn-ghost" disabled={busy} onClick={() => run('PUT', { id: s.id, compartio: dia }, `Publicación de ${s.nombre} anotada ✓ (${formatDate(dia)})`)}>+ Compartió</button>
                {(s.compartio || []).includes(dia) && <button className="po-link" disabled={busy} onClick={() => run('PUT', { id: s.id, compartio: dia, quitar: true }, `Se quitó una publicación de ${s.nombre}`)}>Quitar una</button>}
                <a className="po-link" href={waLink(s.telefono, avance(s, p))} target="_blank" rel="noopener noreferrer">Mandar sus puntos</a>
              </div>
            )}
            {c.totalPorPagar > 0 && (
              <div className="po-res-botones">
                <button className="po-btn po-btn-solid" disabled={busy} onClick={() => { if (window.confirm(`¿Ya le pagaste ${formatQ(c.totalPorPagar)} a ${s.nombre}?`)) run('PUT', { id: s.id, pagar: c.totalPorPagar }, `Pago de ${formatQ(c.totalPorPagar)} guardado ✓ Mándale su resumen desde "Pagos hechos".`) }}>Marcar pagada</button>
                <a className="po-btn po-btn-ghost" href={waLink(s.telefono, resumen(s, c.porPagar, c.totalPorPagar, false))} target="_blank" rel="noopener noreferrer">Mandar resumen</a>
              </div>
            )}
          </li>
        ))}
      </ul>
      {deNadie.length > 0 && <p className="po-help">Estos pedidos traen un código REV que no es de ningún revendedor: {deNadie.map((o) => `#${o.number} (${o.ref})`).join(', ')}. Revisa el código en el pedido.</p>}
      {pagos.length > 0 && (
        <details className="po-com-pagos">
          <summary>Pagos hechos ({pagos.length})</summary>
          <ul className="po-res-lista">
            {pagos.map((p) => {
              const s = conCodigo.find((x) => x.codigo === p.codigo)
              // Pedidos que se cancelaron, borraron o quedaron sin pagar después de dar la comisión
              const cambiaron = p.pedidos.filter((x) => { const o = orders.find((y) => y.id === x.id); return !o || !o.paid || o.status === 'cancelado' })
              return (
                <li key={p.id}>
                  <span className="po-res-de"><strong>{formatQ(p.total)} · {nombre(p.codigo)}</strong><small>Pagada: {formatDate(dayOf(p.at))} · corte: {formatDate(p.corte)} · {perfumes(contar(p.pedidos))} ({numeros(p.pedidos)})</small></span>
                  {cambiaron.length > 0 && <p>Ojo: {numeros(cambiaron)} ya no {cambiaron.length === 1 ? 'aparece como pagado' : 'aparecen como pagados'}, y su comisión ya se dio.</p>}
                  <div className="po-res-botones">
                    {s && <a className="po-btn po-btn-ghost" href={waLink(s.telefono, resumen(s, p.pedidos, p.total, true))} target="_blank" rel="noopener noreferrer">Mandar resumen</a>}
                    <button className="po-link" disabled={busy} onClick={() => { if (window.confirm(`¿Deshacer el pago de ${formatQ(p.total)} a ${nombre(p.codigo)}? Volverá a quedar por pagar.`)) run('DELETE', { pago: p.id }, 'Pago deshecho') }}>Deshacer</button>
                  </div>
                </li>
              )
            })}
          </ul>
        </details>
      )}
      {premios.length > 0 && (
        <details className="po-com-pagos">
          <summary>Premios entregados ({premios.length})</summary>
          <ul className="po-res-lista">
            {premios.map((e) => (
              <li key={e.id}>
                <span className="po-res-de"><strong>{e.nivel} · {nombre(e.codigo)}</strong><small>{nombreMes(e.mes)} · {e.puntos} puntos · {e.premio} · entregado: {formatDate(dayOf(e.at))}</small></span>
                <div className="po-res-botones"><button className="po-link" disabled={busy} onClick={() => { if (window.confirm(`¿Deshacer la entrega del premio de ${nombre(e.codigo)}?`)) run('DELETE', { premio: e.id }, 'Entrega deshecha') }}>Deshacer</button></div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
