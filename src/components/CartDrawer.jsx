import { useState } from 'react'
import { ProductMedia } from './ProductCard'
import { computeTotals, formatQ, isQuote, nextPromoHint, priceLabel } from '../lib/catalog'

const PHONE = '50231158711'
const STEPS = ['Carrito', 'Tus datos', 'Entrega', 'Confirmar']

// Carrito lateral con checkout por pasos que termina en un pedido por WhatsApp
export default function CartDrawer({ open, onClose, cart, setQty, remove, clear }) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({ name: '', phone: '', delivery: 'envio', address: '', city: '', payment: 'transferencia', notes: '' })
  const [touched, setTouched] = useState(false)
  const totals = computeTotals(cart)
  const hint = nextPromoHint(cart)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const validStep1 = form.name.trim().length > 1 && form.phone.replace(/\D/g, '').length >= 8
  const validStep2 = form.delivery === 'tienda' || (form.address.trim() && form.city.trim())

  const next = () => {
    if ((step === 1 && !validStep1) || (step === 2 && !validStep2)) { setTouched(true); return }
    setTouched(false)
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }
  const back = () => setStep((s) => Math.max(s - 1, 0))
  const close = () => { onClose(); setTimeout(() => setStep(0), 300) }

  const sendOrder = () => {
    const lines = [
      '*Nuevo pedido · World Fragance*', '',
      ...cart.map((i) => `• ${i.quantity}x ${i.name} — ${i.variant} (${isQuote(i.price) ? 'Cotizar' : formatQ(i.price * i.quantity)})`),
      '',
      `Subtotal: ${formatQ(totals.subtotal)}`,
      ...totals.applied.map((a) => `Promo ${a.title}${a.times > 1 ? ` x${a.times}` : ''}: -${formatQ(a.saving)}`),
      `*Total: ${formatQ(totals.total)}*${totals.hasQuote ? ' + productos por cotizar' : ''}`,
      '',
      `Nombre: ${form.name}`,
      `Teléfono: ${form.phone}`,
      form.delivery === 'envio' ? `Envío a: ${form.address}, ${form.city}` : 'Recoger en tienda',
      `Pago: ${form.payment === 'transferencia' ? 'Transferencia / depósito' : form.payment === 'contraentrega' ? 'Contra entrega' : 'Efectivo en tienda'}`,
      form.notes ? `Notas: ${form.notes}` : '',
    ].filter((l) => l !== null)
    window.open(`https://wa.me/${PHONE}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener')
  }

  return (
    <div className={`drawer-overlay ${open ? 'open' : ''}`} onClick={close} aria-hidden={!open}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Tu pedido">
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

        <div className="drawer-body">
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
                  <button key={v} className={`choice ${form.delivery === v ? 'on' : ''}`} onClick={() => setForm((f) => ({ ...f, delivery: v }))}>{l}</button>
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
              <span className="field-title">Método de pago</span>
              <div className="choice-row">
                {[['transferencia', 'Transferencia'], ['contraentrega', 'Contra entrega'], ['efectivo', 'Efectivo en tienda']].map(([v, l]) => (
                  <button key={v} className={`choice ${form.payment === v ? 'on' : ''}`} onClick={() => setForm((f) => ({ ...f, payment: v }))}>{l}</button>
                ))}
              </div>
              <label>Notas (opcional)
                <textarea rows={3} value={form.notes} onChange={set('notes')} placeholder="Horario de entrega, dedicatoria de regalo…" />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="summary">
              <ul>
                {cart.map((i) => (
                  <li key={`${i.id}-${i.variant}`}><span>{i.quantity}× {i.name} <small>{i.variant}</small></span><span>{isQuote(i.price) ? 'Cotizar' : formatQ(i.price * i.quantity)}</span></li>
                ))}
              </ul>
              <dl>
                <div><dt>Cliente</dt><dd>{form.name} · {form.phone}</dd></div>
                <div><dt>Entrega</dt><dd>{form.delivery === 'envio' ? `${form.address}, ${form.city}` : 'Recoger en tienda'}</dd></div>
              </dl>
              <p className="fine">Al enviar se abrirá WhatsApp con tu pedido listo. Confirmamos disponibilidad, envío y pago por ese medio.</p>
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
              <div className="grand"><span>Total</span><span>{formatQ(totals.total)}</span></div>
              {totals.hasQuote && <small>+ productos “Cotizar en tienda”, te confirmamos el precio por WhatsApp.</small>}
            </div>
            <div className="drawer-actions">
              {step > 0 && <button className="btn btn-ghost" onClick={back}>Atrás</button>}
              {step < STEPS.length - 1 ? (
                <button className="btn btn-solid grow" onClick={next}>{step === 0 ? 'Continuar compra' : 'Siguiente'}</button>
              ) : (
                <button className="btn btn-solid grow" onClick={sendOrder}>Enviar pedido por WhatsApp</button>
              )}
            </div>
          </footer>
        )}
      </aside>
    </div>
  )
}
