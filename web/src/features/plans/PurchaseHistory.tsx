import type { PurchaseOut } from '@/lib/api/types'
import { formatCup, formatDate } from '@/lib/format'
import { statusLabels } from './plans'

export function PurchaseHistory({ purchases }: { purchases: PurchaseOut[] }) {
  return (
    <section>
      <h2 className="text-xl font-bold tracking-tight">Tus solicitudes</h2>
      <ul className="mt-3 divide-y divide-line-soft">
        {purchases.map((p) => (
          <li key={p.id} className="py-3">
            <div className="flex justify-between gap-4">
              <span className="font-semibold">{p.plan}</span>
              <span className="text-sm text-muted">{statusLabels[p.status]}</span>
            </div>
            <p className="mt-1 font-mono text-xs text-muted">
              {formatCup(p.price_cup)} · {formatDate(p.created_at)}
            </p>
            {p.admin_note && <p className="mt-1 text-sm break-words text-muted">{p.admin_note}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
