import { useEffect, useRef } from 'react'

// Muestra un perfume que el cliente gira con el dedo, a partir de vistas con fondo transparente
// generadas con scripts/video_to_sprite.cjs:
// - meta.views: cada vista en alta resolución, color en JPEG (src + '00.jpg') y silueta en una
//   máscara aparte (src + '00-m.png'); se juntan una sola vez al cargar.
// - si no: una sola tira de cuadros (src es la imagen).
// - Fundido entre cuadros vecinos para un giro continuo.
// - Arrastrar con el dedo o el mouse controla el giro, con inercia al soltar.
// - mode 'loop': vuelta completa infinita. mode 'pingpong': va y regresa frenando suave en los extremos.
export default function SpriteSpinner({ src, meta, mode = 'loop', onInteract, className = '' }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const { frames, cols, frameWidth: fw, frameHeight: fh, fps, views } = meta
    const last = frames - 1
    const pingpong = mode === 'pingpong'
    let ready = false
    let alive = true
    const load = (url) => new Promise((res, rej) => {
      const im = new Image()
      im.decoding = 'async'
      im.onload = () => res(im)
      im.onerror = rej
      im.src = url
    })
    // color + máscara → lienzo con transparencia (la máscara en gris pasa a ser el canal alfa)
    const compose = (color, mask) => {
      const c = document.createElement('canvas')
      c.width = fw; c.height = fh
      const g = c.getContext('2d', { willReadFrequently: true })
      g.drawImage(mask, 0, 0, fw, fh)
      const m = g.getImageData(0, 0, fw, fh).data
      g.drawImage(color, 0, 0, fw, fh)
      const px = g.getImageData(0, 0, fw, fh)
      for (let k = 3; k < px.data.length; k += 4) px.data[k] = m[k - 3]
      g.putImageData(px, 0, 0)
      return c
    }
    const imgs = []
    if (views) {
      // primero la vista del frente y luego el resto en orden, de a una para no saturar la conexión
      ;(async () => {
        for (let i = 0; i < frames && alive; i++) {
          const n = `${src}${String(i).padStart(2, '0')}`
          try {
            const [color, mask] = await Promise.all([load(n + '.jpg'), load(n + '-m.png')])
            if (!alive) return
            imgs[i] = compose(color, mask)
            if (i === 0) ready = true
          } catch { /* si una vista falla se usa la más cercana */ }
        }
      })()
    } else {
      load(src).then((im) => { imgs[0] = im; ready = true })
    }
    // con vistas el giro solo va más pausado, para que se aprecie el frasco
    const speed = views ? fps * 0.75 : fps
    const pxPerFrame = views ? 11 : 6 // arrastre necesario para pasar a la vista siguiente

    let pos = 0 // posición continua en cuadros
    let vel = speed // cuadros por segundo (modo loop)
    let phase = 0 // modo pingpong: 0..2π
    const period = (2 * last) / speed // segundos de ida y vuelta
    let dragging = false
    let dragX = 0
    let dragVel = 0
    let lastMove = 0
    let resumeAt = 0
    let entrance = 0
    let raf = 0
    let prevT = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const r = canvas.getBoundingClientRect()
      canvas.width = Math.max(1, Math.round(r.width * dpr))
      canvas.height = Math.max(1, Math.round(r.height * dpr))
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const wrap = (i) => ((i % frames) + frames) % frames
    const drawFrame = (i, alpha, x, y, w, h) => {
      ctx.globalAlpha = alpha
      if (!views) return ctx.drawImage(imgs[0], (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, x, y, w, h)
      // si esa vista aún no termina de cargar, se usa la más cercana que ya esté lista
      for (let d = 0; d < frames; d++) {
        const im = imgs[wrap(i - d)] || imgs[wrap(i + d)]
        if (im) return ctx.drawImage(im, x, y, w, h)
      }
    }

    const draw = () => {
      if (!ready) return
      const cw = canvas.width, ch = canvas.height
      const e = 1 - Math.pow(1 - entrance, 3)
      const scale = Math.min((ch * 0.9) / fh, (cw * 0.9) / fw) * (0.7 + 0.3 * e)
      const w = fw * scale, h = fh * scale
      const x = (cw - w) / 2, y = (ch - h) / 2 + (1 - e) * 20
      ctx.clearRect(0, 0, cw, ch)
      // fundido: cuadro actual + el siguiente con la fracción restante
      const i0 = Math.floor(pos)
      const f = pos - i0
      const a = pingpong ? Math.max(0, Math.min(last, i0)) : wrap(i0)
      const b = pingpong ? Math.min(last, a + 1) : wrap(i0 + 1)
      drawFrame(a, e, x, y, w, h)
      if (f > 0.02 && b !== a) drawFrame(b, e * f, x, y, w, h)
      ctx.globalAlpha = 1
    }

    const tick = (t) => {
      const dt = prevT ? Math.min(0.05, (t - prevT) / 1000) : 0
      prevT = t
      entrance = Math.min(1, entrance + dt * 1.8)
      if (!dragging) {
        if (pingpong) {
          if (t > resumeAt) phase = (phase + ((2 * Math.PI) / period) * dt) % (2 * Math.PI)
          pos = ((1 - Math.cos(phase)) / 2) * last
        } else {
          // la inercia del arrastre se va igualando a la velocidad normal del giro
          const target = t > resumeAt ? speed : 0
          vel += (target - vel) * (1 - Math.exp(-dt * 2.2))
          pos += vel * dt
        }
      }
      draw()
      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)

    const down = (e) => {
      dragging = true
      dragX = e.clientX
      dragVel = 0
      lastMove = performance.now()
      canvas.setPointerCapture?.(e.pointerId)
      onInteract?.(true)
    }
    const move = (e) => {
      if (!dragging) return
      const now = performance.now()
      const dx = e.clientX - dragX
      dragX = e.clientX
      const df = dx / pxPerFrame
      const dtm = Math.max(1, now - lastMove) / 1000
      dragVel = dragVel * 0.6 + (df / dtm) * 0.4
      lastMove = now
      pos += df
      if (pingpong) {
        pos = Math.max(0, Math.min(last, pos))
        // mantener la fase sincronizada con la posición para continuar sin saltos
        const c = 1 - (2 * pos) / last
        const base = Math.acos(Math.max(-1, Math.min(1, c)))
        phase = dx >= 0 ? base : 2 * Math.PI - base
      }
    }
    const up = () => {
      if (!dragging) return
      dragging = false
      if (!pingpong) { vel = Math.max(-60, Math.min(60, dragVel)); resumeAt = performance.now() + 600 }
      else resumeAt = performance.now() + 800
      onInteract?.(false)
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
    }
  }, [src, meta, mode, onInteract])

  return <canvas ref={canvasRef} className={`sprite-spinner ${className}`} aria-hidden="true" />
}
