export function LogoM({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="18" fill="#B6F23B" />
      <path
        d="M17.3 44.8 L17.3 20.5 L32 35.8 L46.7 20.5 L46.7 44.8"
        fill="none"
        stroke="#0B1203"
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
