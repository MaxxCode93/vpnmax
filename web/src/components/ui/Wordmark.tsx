import { cx } from '@/lib/cx'

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-black tracking-tight', className)}>
      <span aria-hidden="true" className="size-3 rounded-full bg-signal" />
      VPN Max
    </span>
  )
}
