import { cx } from '@/lib/cx'

export type Tone = 'ok' | 'warn' | 'bad' | 'idle'

const toneClass: Record<Tone, string> = {
  ok: 'bg-signal motion-safe:animate-pulse-signal',
  warn: 'bg-amber',
  bad: 'bg-coral',
  idle: 'bg-faint',
}

/** Punto de estado. Solo "ok" late, y no si la persona pidió menos movimiento. */
export function StatusDot({ tone, className }: { tone: Tone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx('inline-block size-2.5 shrink-0 rounded-full', toneClass[tone], className)}
    />
  )
}
