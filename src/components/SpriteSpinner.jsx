import { useEffect, useRef } from 'react'

// Reproduce un perfume girando a partir de una tira de cuadros con fondo transparente
// (generada con scripts/video_to_sprite.cjs).
// - Fundido entre cuadros vecinos para un giro continuo.
// - Arrastrar con el dedo o el mouse controla el giro, con inercia al soltar.
// - mode 'loop': vuelta completa infinita. mode 'pingpong': va y regresa frenando suave en los extremos.
export default function SpriteSpinner({ src, meta, mode = 'loop', onInteract, className = '' }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const img = new Image()
    img.decoding = 'async'
    img.src = src
    const { frames, cols, frameWidth: fw, frameHeight: fh, fps } = meta
    const last = frames - 1
    const pingpong = mode === 'pingpong'

    let pos = 0 // posición continua en cuadros
    let vel = fps // cuadros por segundo (modo loop)
    let phase = 0 // modo pingpong: 0..2π
    const period = (2 * last) / fps // segundos de ida y vuelta
    let dragging = false
    let dragX = 0
    let dragVel = 0
    let lastMove = 0
    let resumeAt = 0
    let ready = false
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
      ctx.drawImage(img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, x, y, w, h)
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
          const target = t > resumeAt ? fps : 0
          vel += (target - vel) * (1 - Math.exp(-dt * 2.2))
          pos += vel * dt
        }
      }
      draw()
      raf = requestAnimationFrame(tick)
    }

    img.onload = () => { ready = true }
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
      const df = dx / 6 // 6 px de arrastre = 1 cuadro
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
