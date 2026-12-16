import type { HTMLAttributes } from 'react'
import { cx } from '@/lib/cx'

export function Panel({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('rounded-md border border-line bg-panel p-5', className)} {...rest} />
}
