// Ilustración monocromática de frasco para perfumes sin foto propia.
// La silueta varía según el nombre para que no se vean todos iguales.
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

const SHAPES = [
  // [ancho cuerpo, alto cuerpo, radio, ancho tapa, alto tapa]
  [96, 120, 14, 50, 42],
  [110, 104, 52, 46, 50],
  [84, 132, 8, 60, 34],
  [120, 96, 22, 40, 56],
  [100, 116, 30, 70, 30],
]

export default function BottleArt({ name, brand, className = '' }) {
  const h = hash(name)
  const [bw, bh, r, cw, ch] = SHAPES[h % SHAPES.length]
  const dark = h % 2 === 0
  const cx = 110
  const bodyY = 230 - bh
  const neckY = bodyY - 16
  const capY = neckY - ch
  const glass = dark ? '#151517' : '#f4f4f5'
  const ink = dark ? '#f4f4f5' : '#0a0a0a'
  const gid = `g${h}`

  return (
    <svg className={`bottle-art ${className}`} viewBox="0 0 220 260" role="img" aria-label={`Ilustración de ${name}`}>
      <defs>
        <linearGradient id={gid} x1="0" x2="1">
          <stop offset="0" stopColor={glass} stopOpacity="0.85" />
          <stop offset="0.45" stopColor={glass} />
          <stop offset="1" stopColor={dark ? '#000' : '#d4d4d8'} />
        </linearGradient>
      </defs>
      <ellipse cx={cx} cy="236" rx={bw * 0.62} ry="7" fill="#000" opacity="0.35" />
      <rect x={cx - cw / 2} y={capY} width={cw} height={ch} rx="6" fill={dark ? '#e4e4e7' : '#0a0a0a'} />
      <rect x={cx - 14} y={neckY} width="28" height="16" fill="#a1a1aa" />
      <rect x={cx - bw / 2} y={bodyY} width={bw} height={bh} rx={r} fill={`url(#${gid})`} stroke={dark ? '#3f3f46' : '#a1a1aa'} strokeWidth="1.2" />
      <rect x={cx - bw / 2 + 8} y={bodyY + 8} width="7" height={bh - 24} rx="3.5" fill="#fff" opacity="0.22" />
      <rect x={cx - bw * 0.36} y={bodyY + bh * 0.38} width={bw * 0.72} height="40" rx="3" fill="none" stroke={ink} strokeOpacity="0.55" />
      <text x={cx} y={bodyY + bh * 0.38 + 17} textAnchor="middle" fill={ink} fontSize="9" letterSpacing="2" fontFamily="Plus Jakarta Sans, sans-serif">
        {(brand || '').toUpperCase().slice(0, 18)}
      </text>
      <text x={cx} y={bodyY + bh * 0.38 + 31} textAnchor="middle" fill={ink} fontSize="11" fontFamily="Playfair Display, serif" fontStyle="italic">
        {name.length > 16 ? name.slice(0, 15) + '…' : name}
      </text>
    </svg>
  )
}
