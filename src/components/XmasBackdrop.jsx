// Fondo navideño de la portada: degradado rojo vino, esferas colgantes y destellos dorados.
// Es solo decoración (detrás del contenido y sin clics). Se activa con XMAS_THEME en data/promos.js.

const ORNAMENTS = [
  // left: posición horizontal (%), len: largo del hilo (px), r: radio de la esfera, color, delay de balanceo (s)
  { left: 38, len: 120, r: 17, color: 'gold', delay: 0 },
  { left: 52, len: 60, r: 9, color: 'red', delay: 1.2 },
  { left: 71, len: 150, r: 13, color: 'green', delay: 0.6 },
  { left: 86, len: 90, r: 19, color: 'gold', delay: 1.8 },
  { left: 94, len: 170, r: 11, color: 'red', delay: 0.3 },
]

const SPARKLES = [
  { left: 8, top: 22, s: 14 }, { left: 30, top: 14, s: 10 }, { left: 47, top: 30, s: 18 },
  { left: 63, top: 18, s: 12 }, { left: 79, top: 40, s: 22 }, { left: 92, top: 58, s: 14 },
  { left: 56, top: 72, s: 12 }, { left: 14, top: 78, s: 16 }, { left: 40, top: 88, s: 10 },
  { left: 73, top: 84, s: 16 }, { left: 24, top: 50, s: 8 }, { left: 88, top: 20, s: 9 },
]

const GRADIENTS = {
  gold: ['#f7dc9a', '#c9963e', '#7a5418'],
  red: ['#ff8a8a', '#c81e3a', '#6e0c1c'],
  green: ['#a8e0bd', '#3f8f63', '#173f2a'],
}

function Ornament({ left, len, r, color, delay }) {
  const [hi, mid, lo] = GRADIENTS[color]
  const id = `orn-${color}-${left}`
  const w = r * 2 + 8
  return (
    <span className="xmas-ornament" style={{ left: `${left}%`, '--d': `${delay}s` }}>
      <svg width={w} height={len + r * 2 + 10} viewBox={`0 0 ${w} ${len + r * 2 + 10}`}>
        <defs>
          <radialGradient id={id} cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={hi} />
            <stop offset="55%" stopColor={mid} />
            <stop offset="100%" stopColor={lo} />
          </radialGradient>
        </defs>
        <line x1={w / 2} y1="0" x2={w / 2} y2={len} stroke="rgba(247,220,154,0.55)" strokeWidth="1" />
        <rect x={w / 2 - 4} y={len - 1} width="8" height="6" rx="1.5" fill="#d9b25f" />
        <circle cx={w / 2} cy={len + 5 + r} r={r} fill={`url(#${id})`} />
        <ellipse cx={w / 2 - r * 0.35} cy={len + 5 + r * 0.6} rx={r * 0.28} ry={r * 0.18} fill="rgba(255,255,255,0.55)" />
      </svg>
    </span>
  )
}

export default function XmasBackdrop() {
  return (
    <div className="xmas-backdrop" aria-hidden="true">
      <div className="xmas-glow" />
      {ORNAMENTS.map((o) => <Ornament key={o.left} {...o} />)}
      {SPARKLES.map((p, i) => (
        <svg key={i} className="xmas-sparkle" style={{ left: `${p.left}%`, top: `${p.top}%`, width: p.s, height: p.s, '--d': `${(i % 5) * 0.7}s` }} viewBox="0 0 24 24">
          <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z" fill="currentColor" />
        </svg>
      ))}
      <div className="xmas-snow" />
    </div>
  )
}
