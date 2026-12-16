import { cx } from '@/lib/cx'
import { gaugeClass } from './accountState'

/** Barra de consumo. Estática: informa, no decora. */
export function UsageGauge({ percent }: { percent: number }) {
  const rounded = Math.round(percent)
  return (
    <div
      role="meter"
      aria-label="Consumo del plan"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={rounded}
      className="h-2 w-full overflow-hidden rounded-full bg-line"
    >
      <div className={cx('h-full rounded-full', gaugeClass(percent))} style={{ width: `${percent}%` }} />
    </div>
  )
}
