import { Panel } from '@/components/ui/Panel'
import type { PurchaseOut } from '@/lib/api/types'
import { formatCup, formatDate } from '@/lib/format'

export function PendingPurchase({ purchase }: { purchase: PurchaseOut }) {
  return (
    <Panel className="border-l-4 border-l-amber" role="status">
      <p className="font-semibold">Compra pendiente de aprobación</p>
      <p className="mt-1 text-sm text-muted">
        Pediste {purchase.plan} por {formatCup(purchase.price_cup)} el{' '}
        {formatDate(purchase.created_at)}. Cuando un administrador la resuelva, verás el cambio aquí.
      </p>
    </Panel>
  )
}
