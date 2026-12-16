import { cx } from '@/lib/cx'

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-black tracking-tight', className)}>
      <span aria-hidden="true" className="size-4 rounded-[32%] border-4 border-signal" />
      VPN Max
    </span>
  )
}
