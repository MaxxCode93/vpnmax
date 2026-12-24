export function LogoM({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="vpnmax-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#171A20" />
          <stop offset="100%" stopColor="#07080A" />
        </linearGradient>
        <linearGradient id="vpnmax-lime" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#C8FF4D" />
          <stop offset="100%" stopColor="#9BE01E" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="28" fill="url(#vpnmax-bg)" stroke="#242933" strokeWidth="2" />
      <path
        d="M60 17 L95 30 V59 C95 80 80 95 60 104 C40 95 25 80 25 59 V30 Z"
        fill="#101215"
        stroke="url(#vpnmax-lime)"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path d="M60 20 L92 32 V59 C92 78 78 92 60 100 Z" fill="#171A20" opacity="0.75" />
      <rect x="52" y="27" width="16" height="4" rx="2" fill="#B6F23B" />
      <path
        d="M40 73 V44 L60 63 L80 44 V73"
        fill="none"
        stroke="#F4F6F8"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M51 54.5 L60 63 L69 54.5"
        fill="none"
        stroke="#8FD3FF"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function AndroidEmblem({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
      aria-hidden="true"
    >
      <path
        d="M7.5 8.5L5.6 5.4M16.5 8.5L18.4 5.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M4.5 14.5C4.5 10.35 7.85 7 12 7C16.15 7 19.5 10.35 19.5 14.5V16.5C19.5 17.6 18.6 18.5 17.5 18.5H6.5C5.4 18.5 4.5 17.6 4.5 16.5V14.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="9.2" cy="12.2" r="1.1" fill="currentColor" />
      <circle cx="14.8" cy="12.2" r="1.1" fill="currentColor" />
    </svg>
  )
}

export type Tone = 'ok' | 'warn' | 'bad' | 'ice' | 'idle'

const TONE_DOT: Record<Tone, string> = {
  ok: 'bg-[#B6F23B]',
  warn: 'bg-[#FFB547]',
  bad: 'bg-[#FF6A55]',
  ice: 'bg-[#8FD3FF]',
  idle: 'bg-[#5D6575]',
}

export function StatusDot({
  tone,
  live = false,
}: {
  tone: Tone
  live?: boolean
}) {
  return (
    <span className="relative inline-flex h-2 w-2 shrink-0 items-center justify-center">
      {live && tone === 'ok' && (
        <span className="absolute inline-flex h-full w-full rounded-full bg-[#B6F23B]/60 motion-safe:animate-ping" />
      )}
      <span className={`relative inline-block h-2 w-2 rounded-full ${TONE_DOT[tone]}`} />
    </span>
  )
}
