import { useState } from 'react'
import { descuentoOriginales } from '../data/promos'
import { promoCards } from '../lib/catalog'
import { useReveal, useTilt } from '../lib/motion'
import { TIENDA } from '../data/tienda'
import { TEMAS } from '../data/temas'
import { ENTREGA } from '../lib/existencias'
import { saludoRef } from '../lib/referido'
import { SOCIALS } from './Icons'

export function BrandMarquee({ brands }) {
  const row = [...brands, ...brands]
  return (
    <div className="marquee" aria-label="Marcas disponibles">
      <div className="marquee-track">
        {row.map((b, i) => <span key={i}>{b}<i>✦</i></span>)}
      </div>
    </div>
  )
}

function PromoCard({ promo, i, onShop }) {
  const tilt = useTilt(12)
  return (
    <div className="promo-card-wrap" data-reveal style={{ '--i': i }}>
      <button className="promo-card" ref={tilt} onClick={() => onShop(promo)}>
        <span className="promo-card-glare" aria-hidden="true" />
        <span className="promo-ticket-tag">{promo.tag}</span>
        <span className="promo-card-title">{promo.title}</span>
        <span className="promo-card-price">{promo.priceText}{promo.regularText && <s>{promo.regularText}</s>}</span>
        <span className="promo-card-detail">{promo.detail}</span>
        <span className="promo-ticket-cta">{promo.cta} →</span>
      </button>
    </div>
  )
}

export function OffersSection({ onShop }) {
  const banner = descuentoOriginales()
  const ref = useReveal()
  return (
    <section id="ofertas" className="section" ref={ref}>
      <header className="section-head" data-reveal>
        <span className="eyebrow">Promociones</span>
        <h2 className="section-title">Ofertas que se sienten</h2>
        <p className="section-sub">El descuento se aplica solo en tu carrito al completar el combo.</p>
      </header>
      <div className="promo-cards">
        {promoCards().map((p, i) => <PromoCard key={p.id} promo={p} i={i} onShop={onShop} />)}
      </div>
      <p className="rail-hint">Desliza para ver más →</p>
      {banner?.banner && <button
        type="button"
        className="promo-banner"
        data-reveal
        onClick={() => onShop(banner)}
        aria-label={`${banner.title}: ver perfumes originales con ${banner.percent}% de descuento al llevar ${banner.minQty}`}
      >
        <img
          src={banner.banner.image}
          alt={banner.banner.alt}
          width="1620"
          height="1620"
          loading="lazy"
        />
        <span className="promo-banner-cta">Elige {banner.minQty} originales y ahorra {banner.percent}% →</span>
      </button>}
    </section>
  )
}

export function CollectionsSection({ counts, onPick }) {
  const ref = useReveal()
  const items = [
    { key: 'Árabes', title: 'Perfumería Árabe', text: 'Oud, ámbar, azafrán y dulzor intenso de Lattafa, Armaf, Afnan, Rasasi y más.', img: '/images/arabes/khamrah.jpg' },
    { key: 'Diseñador', title: 'Diseñador', text: 'Los clásicos y lanzamientos de Dior, Chanel, YSL, Armani, Versace, Carolina Herrera…', img: '/images/disenador/elixir_sauvage.jpg' },
    { key: 'Nicho', title: 'Nicho', text: 'Creed, Parfums de Marly y Xerjoff para quienes buscan algo único.', img: '/images/nicho/CREED_AVENTUS.jpg' },
  ]
  return (
    <section id="colecciones" className="section" ref={ref}>
      <header className="section-head" data-reveal>
        <span className="eyebrow">Colecciones</span>
        <h2 className="section-title">Encuentra tu firma</h2>
      </header>
      <div className="collections">
        {items.map((c, i) => (
          <button key={c.key} className="collection" data-reveal style={{ '--i': i }} onClick={() => onPick(c.key)}>
            <img src={c.img} alt="" loading="lazy" />
            <span className="collection-count">{counts[c.key] || 0} fragancias</span>
            <span className="collection-title">{c.title}</span>
            <span className="collection-text">{c.text}</span>
            <span className="collection-cta">Explorar →</span>
          </button>
        ))}
      </div>
      <div className="collections-all">
        <button className="link-btn" onClick={() => onPick('Todas')}>o busca en todo el catálogo →</button>
      </div>
    </section>
  )
}

export function HowToBuy() {
  const ref = useReveal()
  const steps = [
    ['01', 'Elige', 'Explora por familia olfativa, marca o género y abre cada perfume para ver su pirámide.'],
    ['02', 'Agrega', 'Decant 10 ML para probar, 60 o 100 ML genérico, o botella original a cotizar.'],
    ['03', 'Confirma', 'Completa tus datos y entrega; tu pedido llega armado a nuestro WhatsApp.'],
    ['04', 'Recibe', `Enviamos a todo el país: ${ENTREGA} si el perfume está en existencia. También puedes recoger en tienda.`],
  ]
  return (
    <section id="como-comprar" className="section" ref={ref}>
      <header className="section-head" data-reveal>
        <span className="eyebrow">Cómo comprar</span>
        <h2 className="section-title">Simple, rápido y seguro</h2>
      </header>
      <ol className="steps">
        {steps.map(([n, t, d], i) => (
          <li key={n} data-reveal style={{ '--i': i }}><span className="step-n">{n}</span><strong>{t}</strong><p>{d}</p></li>
        ))}
      </ol>
    </section>
  )
}

const FAQS = [
  ['¿Qué es un decant?', 'Es una porción de 10 ML del perfume en un atomizador, ideal para probar una fragancia antes de comprar la botella completa.'],
  ['¿Qué significa “Genérico”?', 'Son versiones inspiradas en la fragancia original con excelente fijación. La botella original se cotiza aparte.'],
  ['¿Hacen envíos?', 'Sí, a todo el país. También puedes recoger tu pedido en tienda. El costo de envío te lo confirmamos por WhatsApp.'],
  ['¿Puedo recoger en tienda?', `Sí, en ${TIENDA.direccion}. ${TIENDA.horario.join('. ')}. Para apartarte el producto, haz la transferencia al pedir.`],
  ['¿Cuánto tarda en llegar?', `De ${ENTREGA} cuando el perfume está en existencia. Si hay que pedirlo, te decimos el tiempo por WhatsApp antes de que pagues.`],
  ['¿Aceptan cambios y devoluciones?', 'Sí. Escríbenos por WhatsApp con tu pedido a la mano y te ayudamos con el cambio o la devolución.'],
  ['¿Cómo se aplican las promociones?', 'Agrega al carrito los productos del combo (por ejemplo 3 decants) y el descuento se calcula automáticamente.'],
  ['¿Las imágenes referenciales son el producto real?', 'Algunas fragancias muestran una ilustración mientras actualizamos la foto. Puedes pedirnos foto real por WhatsApp.'],
]

export function FAQ() {
  const [open, setOpen] = useState(0)
  const ref = useReveal()
  return (
    <section id="faq" className="section section-narrow" ref={ref}>
      <header className="section-head" data-reveal>
        <span className="eyebrow">Preguntas frecuentes</span>
        <h2 className="section-title">Antes de comprar</h2>
      </header>
      <div className="faq">
        {FAQS.map(([q, a], i) => (
          <div key={q} className={`faq-item ${open === i ? 'open' : ''}`} data-reveal>
            <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>{q}<span>+</span></button>
            <div className="faq-a"><p>{a}</p></div>
          </div>
        ))}
      </div>
    </section>
  )
}

// Invitación al programa: la información y la solicitud están en /revendedoras
export function RevendedorasBand() {
  const ref = useReveal()
  return (
    <section id="revendedoras" className="section section-narrow" ref={ref}>
      <header className="section-head" data-reveal>
        <h2 className="section-title">Quiero ser revendedora</h2>
        <p className="rev-band-text">Recomienda nuestros perfumes y gana Q25 por cada uno de 60 ML que se venda con tu código. Sin inscripción y sin comprar nada.</p>
        <a className="btn btn-solid" href="/revendedoras">Ver cómo funciona</a>
      </header>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-brand-block">
          <img src="/logo.jpg" alt="World Fragance" />
          <div><strong>World Fragance</strong><span>World of MIA · Lujo que se lleva en la piel</span></div>
        </div>
        <nav className="footer-socials">
          {SOCIALS.map(({ name, href, Icon }) => (
            <a key={name} href={href} target="_blank" rel="noopener noreferrer"><Icon width="15" height="15" /> {name}</a>
          ))}
        </nav>
        <nav className="footer-socials" aria-label="Explorar perfumes">
          {TEMAS.map((t) => <a key={t.ruta} href={`/${t.ruta}`}>{t.nombre}</a>)}
          <a href="/revendedoras">Quiero ser revendedora</a>
        </nav>
        <a className="btn btn-ghost" href={`https://wa.me/50231158711?text=${encodeURIComponent(`${saludoRef()}quiero información de un perfume.`)}`} target="_blank" rel="noopener noreferrer">WhatsApp: +502 3115-8711</a>
        <p className="fine"><a href={TIENDA.mapa} target="_blank" rel="noopener noreferrer">📍 {TIENDA.direccion}</a><br />{TIENDA.horario.join(' · ')}</p>
        <p className="fine">© {new Date().getFullYear()} World Fragance • World of MIA. Todos los derechos reservados.</p>
      </div>
    </footer>
  )
}
