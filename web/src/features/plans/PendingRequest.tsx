import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { PendingPurchase } from '@/features/account/PendingPurchase'
import { ApiError } from '@/lib/api/client'
import { api } from '@/lib/api/endpoints'
import type { PurchaseOut } from '@/lib/api/types'

/** Solicitud en espera, con cancelación en dos pasos. */
export function PendingRequest({ purchase }: { purchase: PurchaseOut }) {
  const queryClient = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const cancel = useMutation({
    mutationFn: api.cancelPurchase,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['purchases'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
      ]),
  })

  return (
    <div className="space-y-3">
      <PendingPurchase purchase={purchase} />
      {cancel.isError && (
        <p role="alert" className="text-sm text-coral">
          {cancel.error instanceof ApiError
            ? cancel.error.detail
            : 'No se pudo cancelar. Inténtalo de nuevo.'}
        </p>
      )}
      {confirming ? (
        <div className="flex flex-wrap gap-3">
          <Button
            variant="danger"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(purchase.id)}
          >
            {cancel.isPending ? 'Cancelando…' : 'Sí, cancelar solicitud'}
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Conservar
          </Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setConfirming(true)}>
          Cancelar solicitud
        </Button>
      )}
    </div>
  )
}
