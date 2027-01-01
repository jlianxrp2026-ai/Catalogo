import { useEffect, useRef, useState } from 'react'
import { ProductMedia } from './ProductCard'
import { TIENDA } from '../data/tienda'
import { fraseRef, leerRef } from '../lib/referido'
import { CARGO_CONTRA_ENTREGA, computeTotals, formatQ, isQuote, nextPromoHint, priceLabel } from '../lib/catalog'

const PHONE = '50231158711'
// Imagen con las cuentas bancarias para transferencia (reemplázala en /public)
const BANK_IMAGE = '/images/pagos/cuentas.png'
const MAX_RECEIPT_MB = 10
// Cuentas para transferencia (mismas que en la imagen): se pueden copiar con un toque
const BANK_ACCOUNTS = [
  { bank: 'Banco Industrial', number: '1262103', type: 'Ahorro', holder: 'Fernandez Barillas de Rodriguez Lourdes' },
  { bank: 'BAC Credomatic', number: '973799570', type: 'Ahorro', holder: 'Lourde Mishel Fernandez Barillas' },
  { bank: 'Banrural', number: '4614100479', type: 'Ahorro', holder: 'Lourde Mishel Fernandez Barillas' },
]
const STEPS = ['Carrito', 'Tus datos', 'Entrega', 'Confirmar']
// Formas de pago según la entrega: las cuentas bancarias solo salen con transferencia.
// `fee` es el % de cargo de logística que se suma al total de productos
const PAYMENTS_BY_DELIVERY = { envio: ['transferencia', 'contraentrega'], tienda: ['transferencia', 'efectivo'] }
const PAYMENTS = {
  transferencia: { label: 'Transferencia / depósito', short: 'Transferencia', badge: 'Más recomendado', desc: 'Solo pagas el producto y el monto del envío.', descTienda: 'Pagas ahora y te apartamos tu pedido para que pases por él.', fee: 0 },
  contraentrega: { label: 'Contra entrega', short: 'Contra entrega', desc: 'Pagas al recibir: envío + producto + 5% de cargos de logística.', fee: CARGO_CONTRA_ENTREGA },
  efectivo: { label: 'Efectivo en tienda', short: 'Efectivo en tienda', desc: 'Pagas al llegar. El producto no queda apartado: se puede vender antes.', fee: 0 },
}

// Código del pedido: va en el WhatsApp y en el panel, para saber que son el mismo
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('')

// Carrito lateral con checkout por pasos que termina en un pedido por WhatsApp
export default function CartDrawer({ open, onClose, cart, setQty, remove, clear }) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({ name: '', phone: '', delivery: 'envio', address: '', city: '', payment: 'transferencia', notes: '' })
  const [touched, setTouched] = useState(false)
  // Captura de la transferencia que sube el cliente: { file, url }
  const [receipt, setReceipt] = useState(null)
  const [receiptError, setReceiptError] = useState('')
  const [bankImgOk, setBankImgOk] = useState(true)
  const [sendInfo, setSendInfo] = useState(null)
  const [copied, setCopied] = useState(null)
  const [orderNumber, setOrderNumber] = useState(null)
  const [code, setCode] = useState(newCode)
  const sending = useRef(false)
  const bodyRef = useRef(null)
  // Los avisos de envío salen arriba del resumen
  useEffect(() => { if (sendInfo) bodyRef.current?.scrollTo({ top: 0 }) }, [sendInfo, orderNumber])
  // Carrito vacío = el próximo pedido es otro
  useEffect(() => { if (!cart.length) { setCode(newCode()); setOrderNumber(null) } }, [cart.length])
  // Con el teclado del celular abierto, el carrito ocupa solo la parte visible de la pantalla
  const drawerRef = useRef(null)
  useEffect(() => {
    const vv = window.visualViewport
    if (!open || !vv) return
    const el = drawerRef.current
    const fit = () => {
      const keyboard = window.matchMedia('(pointer: coarse)').matches && vv.scale < 1.05 && /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && vv.height < window.screen.height * 0.72
      el.classList.toggle('has-keyboard', keyboard)
      el.style.height = keyboard ? `${vv.height}px` : ''
      el.style.top = keyboard ? `${vv.offsetTop}px` : ''
    }
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
      el.classList.remove('has-keyboard')
      el.style.height = el.style.top = ''
    }
  }, [open])
  const ref = leerRef()
  const totals = computeTotals(cart)
  const hint = nextPromoHint(cart)
  // Botellas originales sin precio publicado: el 15% se aplica al cotizarlas
  const quotedPromoNote = totals.original.qualifies && totals.original.hasQuoted
    ? `${totals.original.promo.title}: aplicar ${totals.original.promo.percent}% también a las botellas originales por cotizar`
    : null

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  // Al cambiar la entrega, el pago pasa a uno que sí le corresponde
  const setDelivery = (delivery) => setForm((f) => ({
    ...f, delivery, payment: PAYMENTS_BY_DELIVERY[delivery].includes(f.payment) ? f.payment : PAYMENTS_BY_DELIVERY[delivery][0],
  }))
  const validStep1 = form.name.trim().length > 1 && form.phone.replace(/\D/g, '').length >= 8
  const needsReceipt = form.payment === 'transferencia'
  const validStep2 = (form.delivery === 'tienda' || (form.address.trim() && form.city.trim())) && (!needsReceipt || receipt)

  const pickReceipt = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) { setReceiptError('Sube una imagen (foto o captura de pantalla).'); return }
    if (file.size > MAX_RECEIPT_MB * 1024 * 1024) { setReceiptError(`La imagen pesa más de ${MAX_RECEIPT_MB} MB.`); return }
    setReceiptError('')
    setReceipt((old) => { if (old) URL.revokeObjectURL(old.url); return { file, url: URL.createObjectURL(file) } })
  }
  const copyAccount = async (number) => {
    try { await navigator.clipboard.writeText(number); setCopied(number); setTimeout(() => setCopied(null), 1600) } catch { /* sin portapapeles */ }
  }
  const removeReceipt = () => setReceipt((old) => { if (old) URL.revokeObjectURL(old.url); return null })

  const next = () => {
    if ((step === 1 && !validStep1) || (step === 2 && !validStep2)) { setTouched(true); return }
    setTouched(false)
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }
  const back = () => setStep((s) => Math.max(s - 1, 0))
  const close = () => { onClose(); setTimeout(() => { setStep(0); setSendInfo(null) }, 300) }

  // Mensaje que el propio cliente envía desde su WhatsApp, ordenado en listas
  const payment = PAYMENTS[form.payment]
  const paymentLabel = payment.label
  const paymentDesc = (form.delivery === 'tienda' && payment.descTienda) || payment.desc
  const logisticsFee = Math.round(totals.total * payment.fee / 100)
  const grandTotal = totals.total + logisticsFee
  const shippingNote = form.delivery === 'envio' ? ' + envío' : ''
  const message = [
    'Hola, quiero estas fragancias:',
    `Pedido web: WF-${code}`,
    ref ? fraseRef(ref) : null,
    '',
    '*🛍️ Productos*',
    ...cart.map((i, n) => `${n + 1}. ${i.name}${i.brand ? ` (${i.brand})` : ''}\n    - Presentación: ${i.variant}\n    - Cantidad: ${i.quantity}\n    - Precio: ${isQuote(i.price) ? 'Por cotizar' : formatQ(i.price * i.quantity)}`),
    '',
    '*💰 Resumen*',
    `- Subtotal: ${formatQ(totals.subtotal)}`,
    ...totals.applied.map((a) => `- ${a.title}${a.times > 1 ? ` x${a.times}` : ''}: -${formatQ(a.saving)}`),
    quotedPromoNote ? `- ${quotedPromoNote}` : null,
    logisticsFee ? `- Cargos de logística contra entrega (${payment.fee}%): +${formatQ(logisticsFee)}` : null,
    `- *Total: ${formatQ(grandTotal)}*${shippingNote}${totals.hasQuote ? ' + productos por cotizar' : ''}`,
    '',
    '*👤 Mis datos*',
    `- Nombre: ${form.name}`,
    `- Teléfono: ${form.phone}`,
    '',
    '*🚚 Entrega*',
    form.delivery === 'envio' ? '- Tipo: Envío a domicilio' : '- Tipo: Recoger en tienda',
    form.delivery === 'tienda' ? `- Tienda: ${TIENDA.direccion}` : null,
    form.delivery === 'envio' ? `- Dirección: ${form.address}` : null,
    form.delivery === 'envio' ? `- Municipio / Departamento: ${form.city}` : null,
    '',
    '*💳 Pago*',
    `- Método: ${paymentLabel}`,
    `- ${paymentDesc}`,
    needsReceipt ? '- Comprobante: adjunto la captura de mi transferencia 📎' : null,
    ...(form.notes.trim() ? ['', '*📝 Notas*', `- ${form.notes.trim()}`] : []),
    '',
    '¡Gracias! Quedo pendiente de la confirmación.',
  ].filter((l) => l !== null).join('\n')

  // Deja el pedido en el panel del negocio. Si falla, el pedido sigue llegando por WhatsApp.
  // keepalive: termina de enviarse aunque el teléfono salte a WhatsApp
  const registerOrder = async () => {
    if (sending.current) return
    sending.current = true
    try {
      const res = await fetch('/api/pedido-web', {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo: code, cliente: form.name, telefono: form.phone, entrega: form.delivery, direccion: form.address,
          municipio: form.city, pago: form.payment, notas: form.notes, ref,
          productos: cart.map((i) => ({ id: i.id, presentacion: i.variant, cantidad: i.quantity })),
        }),
      })
      const data = await res.json()
      if (data.ok) setOrderNumber(data.numero)
    } catch { /* sin conexión o sin servidor */ } finally { sending.current = false }
  }

  // En celular se comparte la captura + el pedido a WhatsApp con el menú de compartir del teléfono.
  // En computadora (o si el teléfono no lo permite) se abre el chat con el texto y se pide adjuntar la captura.
  const sendOrder = async () => {
    registerOrder()
    const isPhone = window.matchMedia('(pointer: coarse)').matches
    if (needsReceipt && receipt && isPhone && navigator.canShare?.({ files: [receipt.file] })) {
      try { await navigator.clipboard?.writeText(message) } catch { /* sin permiso de portapapeles */ }
      try {
        await navigator.share({ files: [receipt.file], text: message })
        setSendInfo('shared')
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    window.open(`https://wa.me/${PHONE}?text=${encodeURIComponent(message)}`, '_blank', 'noopener')
    setSendInfo(needsReceipt ? 'attach' : 'sent')
  }

  return (
    <div className={`drawer-overlay ${open ? 'open' : ''}`} onClick={close} aria-hidden={!open}>
      <aside className="drawer" ref={drawerRef} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Tu pedido">
        <header className="drawer-head">
          <div>
            <span className="eyebrow">Paso {step + 1} de {STEPS.length}</span>
            <h2 className="drawer-title">{STEPS[step]}</h2>
          </div>
          <button className="icon-btn" onClick={close} aria-label="Cerrar carrito">✕</button>
        </header>
        <div className="stepper" aria-hidden="true">
          {STEPS.map((s, i) => <span key={s} className={i <= step ? 'on' : ''} />)}
        </div>

        <div className="drawer-body" ref={bodyRef}>
          {touched && (step === 1 || step === 2) && (
            <p className="form-error" role="alert">Completa los campos marcados para continuar.</p>
          )}
          {step === 0 && (
            cart.length === 0 ? (
              <div className="drawer-empty">
                <p>Tu carrito está vacío.</p>
                <button className="btn btn-ghost" onClick={close}>Explorar fragancias</button>
              </div>
            ) : (
              <>
                {hint && <div className="promo-hint">✦ {hint}</div>}
                <ul className="cart-list">
                  {cart.map((item) => (
                    <li key={`${item.id}-${item.variant}`} className="cart-row">
                      <div className="cart-thumb"><ProductMedia product={item} /></div>
                      <div className="cart-info">
                        <strong>{item.name}</strong>
                        <span>{item.variant}</span>
                        <span className="cart-price">{priceLabel(item.price)}</span>
                      </div>
                      <div className="qty">
                        <button onClick={() => setQty(item, item.quantity - 1)} aria-label="Restar">−</button>
                        <span>{item.quantity}</span>
                        <button onClick={() => setQty(item, item.quantity + 1)} aria-label="Sumar">+</button>
                      </div>
                      <button className="cart-remove" onClick={() => remove(item)} aria-label={`Quitar ${item.name}`}>✕</button>
                    </li>
                  ))}
                </ul>
                <button className="link-btn" onClick={clear}>Vaciar carrito</button>
              </>
            )
          )}

          {step === 1 && (
            <div className="form-grid">
              <label className={touched && form.name.trim().length < 2 ? 'invalid' : ''}>Nombre completo
                <input value={form.name} onChange={set('name')} autoComplete="name" placeholder="Ej. María López" />
              </label>
              <label className={touched && form.phone.replace(/\D/g, '').length < 8 ? 'invalid' : ''}>Teléfono / WhatsApp
                <input value={form.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="Ej. 5555 1234" />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="form-grid">
              <div className="choice-row">
                {[['envio', 'Envío a domicilio'], ['tienda', 'Recoger en tienda']].map(([v, l]) => (
                  <button key={v} className={`choice ${form.delivery === v ? 'on' : ''}`} type="button" onClick={() => { setDelivery(v); setTouched(false) }}>{l}</button>
                ))}
              </div>
              {form.delivery === 'envio' && (
                <>
                  <label className={touched && !form.address.trim() ? 'invalid' : ''}>Dirección
                    <input value={form.address} onChange={set('address')} autoComplete="street-address" placeholder="Calle, zona, referencia" />
                  </label>
                  <label className={touched && !form.city.trim() ? 'invalid' : ''}>Municipio / Departamento
                    <input value={form.city} onChange={set('city')} placeholder="Ej. Guatemala" />
                  </label>
                </>
              )}
              {form.delivery === 'tienda' && (
                <>
                  <div className="store-box">
                    <strong>📍 {TIENDA.direccion}</strong>
                    {TIENDA.horario.map((h) => <span key={h}>{h}</span>)}
                    <a href={TIENDA.mapa} target="_blank" rel="noopener noreferrer">Ver en el mapa</a>
                  </div>
                  <p className="store-hold">🔒 Para que te <strong>apartemos el producto</strong>, haz la transferencia y sube tu comprobante.</p>
                </>
              )}
              <span className="field-title">Método de pago</span>
              <div className="pay-options" role="radiogroup" aria-label="Método de pago">
                {PAYMENTS_BY_DELIVERY[form.delivery].map((v) => [v, PAYMENTS[v]]).map(([v, o]) => (
                  <button key={v} type="button" role="radio" aria-checked={form.payment === v} className={`pay-option ${form.payment === v ? 'on' : ''}`} onClick={() => setForm((f) => ({ ...f, payment: v }))}>
                    <span className="pay-option-head">
                      <span className="pay-radio" aria-hidden="true" />
                      <strong>{o.short}</strong>
                      {o.badge && <em className="pay-badge">{o.badge}</em>}
                    </span>
                    <span className="pay-option-desc">{(form.delivery === 'tienda' && o.descTienda) || o.desc}</span>
                  </button>
                ))}
              </div>
              {needsReceipt && (
                <div className="bank-box">
                  <span className="field-title">Cuentas para tu transferencia</span>
                  {bankImgOk ? (
                    <a href={BANK_IMAGE} target="_blank" rel="noopener noreferrer" className="bank-img" aria-label="Ver cuentas bancarias en grande">
                      <img src={BANK_IMAGE} alt="Cuentas bancarias de World Fragance para transferencia o depósito" onError={() => setBankImgOk(false)} />
                    </a>
                  ) : (
                    <p className="bank-missing">Pronto verás aquí nuestras cuentas bancarias. Mientras tanto, pídelas por WhatsApp.</p>
                  )}
                  <ul className="bank-list">
                    {BANK_ACCOUNTS.map((a) => (
                      <li key={a.number}>
                        <div>
                          <strong>{a.bank} · {a.type}</strong>
                          <span className="bank-number">{a.number}</span>
                          <span className="bank-holder">{a.holder}</span>
                        </div>
                        <button type="button" className={`bank-copy ${copied === a.number ? 'is-copied' : ''}`} onClick={() => copyAccount(a.number)} aria-label={`Copiar cuenta ${a.bank}`}>
                          {copied === a.number ? '✓ Copiado' : 'Copiar'}
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="bank-amount">Monto a transferir: <strong>{formatQ(grandTotal)}</strong>{shippingNote}{totals.hasQuote ? ' + productos por cotizar' : ''}</p>
                  <span className="field-title">Sube la captura de tu pago</span>
                  {receipt ? (
                    <div className="receipt-preview">
                      <img src={receipt.url} alt="Captura de la transferencia" />
                      <div>
                        <strong>✓ Captura lista</strong>
                        <span>{receipt.file.name}</span>
                        <div className="receipt-actions">
                          <label className="link-btn">Cambiar<input type="file" accept="image/*" onChange={pickReceipt} hidden /></label>
                          <button type="button" className="link-btn" onClick={removeReceipt}>Quitar</button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label className={`receipt-drop ${touched ? 'invalid' : ''}`}>
                      <input type="file" accept="image/*" onChange={pickReceipt} hidden />
                      <span className="receipt-drop-icon" aria-hidden="true">⬆</span>
                      <strong>Toca para subir tu comprobante</strong>
                      <span>Foto o captura de pantalla de la transferencia</span>
                    </label>
                  )}
                  {receiptError && <p className="form-error" role="alert">{receiptError}</p>}
                </div>
              )}
              <label>Notas (opcional)
                <textarea rows={3} value={form.notes} onChange={set('notes')} placeholder="Horario de entrega, dedicatoria de regalo…" />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="summary">
              {orderNumber && <p className="send-info" role="status">✓ Recibimos tu pedido <strong>#{orderNumber}</strong>. Envíanos también el WhatsApp para confirmarlo contigo.</p>}
              {sendInfo === 'attach' && (
                <p className="send-info" role="status">📎 Se abrió WhatsApp con tu pedido. <strong>Adjunta ahí la captura de tu transferencia</strong> (clip o cámara) y envíala junto al mensaje.</p>
              )}
              {sendInfo === 'shared' && (
                <p className="send-info" role="status">✓ ¡Listo! Si en WhatsApp solo apareció la imagen, el mensaje del pedido ya está copiado: mantén presionado el campo de texto y pégalo.</p>
              )}
              <section className="summary-block">
                <h3>🛍️ Productos</h3>
                <ol className="summary-products">
                  {cart.map((i) => (
                    <li key={`${i.id}-${i.variant}`}>
                      <strong>{i.name}</strong>
                      <ul>
                        <li><span>Presentación</span><span>{i.variant}</span></li>
                        <li><span>Cantidad</span><span>{i.quantity}</span></li>
                        <li><span>Precio</span><span>{isQuote(i.price) ? 'Por cotizar' : formatQ(i.price * i.quantity)}</span></li>
                      </ul>
                    </li>
                  ))}
                </ol>
              </section>
              <section className="summary-block">
                <h3>👤 Tus datos</h3>
                <ul>
                  <li><span>Nombre</span><span>{form.name}</span></li>
                  <li><span>Teléfono</span><span>{form.phone}</span></li>
                </ul>
              </section>
              <section className="summary-block">
                <h3>🚚 Entrega</h3>
                <ul>
                  <li><span>Tipo</span><span>{form.delivery === 'envio' ? 'Envío a domicilio' : 'Recoger en tienda'}</span></li>
                  {form.delivery === 'tienda' && <li><span>Tienda</span><span>{TIENDA.direccion}</span></li>}
                  {form.delivery === 'envio' && <li><span>Dirección</span><span>{form.address}</span></li>}
                  {form.delivery === 'envio' && <li><span>Municipio</span><span>{form.city}</span></li>}
                </ul>
              </section>
              <section className="summary-block">
                <h3>💳 Pago</h3>
                <ul>
                  <li><span>Método</span><span>{paymentLabel}</span></li>
                  <li className="summary-note"><span>{paymentDesc}</span></li>
                  {needsReceipt && receipt && <li className="summary-receipt"><span>Comprobante</span><img src={receipt.url} alt="Captura de la transferencia" /></li>}
                  {form.notes.trim() && <li><span>Notas</span><span>{form.notes.trim()}</span></li>}
                </ul>
              </section>
              <details className="wa-preview">
                <summary>Ver el mensaje que vas a enviar</summary>
                <pre>{message}</pre>
              </details>
              <p className="fine">Se abrirá tu WhatsApp con este mensaje listo: solo presiona <strong>Enviar</strong>. {form.delivery === 'envio' ? 'Te confirmamos disponibilidad, envío y pago por ese medio.' : 'Te confirmamos cuándo puedes pasar a recogerlo.'}</p>
            </div>
          )}
        </div>

        {cart.length > 0 && (
          <footer className="drawer-foot">
            <div className="totals">
              <div><span>Subtotal</span><span>{formatQ(totals.subtotal)}</span></div>
              {totals.applied.map((a) => (
                <div key={a.id} className="saving"><span>{a.title}{a.times > 1 ? ` ×${a.times}` : ''}</span><span>−{formatQ(a.saving)}</span></div>
              ))}
              {logisticsFee > 0 && <div><span>Logística contra entrega ({payment.fee}%)</span><span>+{formatQ(logisticsFee)}</span></div>}
              <div className="grand"><span>Total</span><span>{formatQ(grandTotal)}</span></div>
              {form.delivery === 'envio' && step >= 2 && <small>+ costo de envío, te lo confirmamos por WhatsApp.</small>}
              {quotedPromoNote && <small>El {totals.original.promo.percent}% también se aplica a las botellas originales por cotizar.</small>}
              {totals.hasQuote && <small>+ productos “Cotizar en tienda”, te confirmamos el precio por WhatsApp.</small>}
            </div>
            <div className="drawer-actions">
              {step > 0 && <button className="btn btn-ghost" onClick={back}>Atrás</button>}
              {step < STEPS.length - 1 ? (
                <button className="btn btn-solid grow" onClick={next}>{step === 0 ? 'Continuar compra' : 'Siguiente'}</button>
              ) : (
                <button className="btn btn-solid grow" onClick={sendOrder}>Enviar mi pedido por WhatsApp</button>
              )}
            </div>
          </footer>
        )}
      </aside>
    </div>
  )
}
