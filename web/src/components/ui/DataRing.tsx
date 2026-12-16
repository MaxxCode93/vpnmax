export function DataRing({
  fraction,
  size = 116,
  toneColor = '#B6F23B',
  children,
}: {
  fraction: number
  size?: number
  toneColor?: string
  children: React.ReactNode
}) {
  const ticks = 45
  const clamped = Math.max(0, Math.min(1, fraction))
  const c = size / 2
  const outer = size * 0.48
  const innerMinor = size * 0.42
  const innerMajor = size * 0.375
  const lit = clamped * ticks

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {Array.from({ length: ticks }, (_, i) => {
          const deg = 135 + (270 * i) / (ticks - 1)
          const rad = (deg * Math.PI) / 180
          const major = i % 9 === 0
          const r1 = major ? innerMajor : innerMinor
          const active = clamped > 0 && i <= lit
          return (
            <line
              key={i}
              x1={c + Math.cos(rad) * r1}
              y1={c + Math.sin(rad) * r1}
              x2={c + Math.cos(rad) * outer}
              y2={c + Math.sin(rad) * outer}
              stroke={active ? toneColor : '#242933'}
              strokeWidth={major ? 2.2 : 1.5}
              strokeLinecap="round"
            />
          )
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  )
}
