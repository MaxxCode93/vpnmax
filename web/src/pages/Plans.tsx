import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonClasses } from '@/components/ui/Button'
import { useAuthStatus } from '@/features/auth/useAuthStatus'
import { describePlan, sortPlans } from '@/features/plans/plans'
import { PendingRequest } from '@/features/plans/PendingRequest'
import { PurchaseForm } from '@/features/plans/PurchaseForm'
import { PurchaseHistory } from '@/features/plans/PurchaseHistory'
import { api } from '@/lib/api/endpoints'
import { formatCup } from '@/lib/format'

export function Plans() {
  const status = useAuthStatus()
  const authed = status === 'authed'
  const [selected, setSelected] = useState<number | null>(null)
  const plans = useQuery({ queryKey: ['plans'], queryFn: ({ signal }) => api.plans(signal) })
  const purchases = useQuery({
    queryKey: ['purchases'],
    queryFn: ({ signal }) => api.purchases(signal),
    enabled: authed,
    refetchOnWindowFocus: true,
  })
  const pending = purchases.data?.find((p) => p.status === 'pending')
  // Sin saber si hay una pendiente no se ofrece solicitar.
  const canBuy = authed && purchases.isSuccess && !pending

  return (
    <section className="max-w-2xl space-y-8">
      <header>
        <h1 className="text-4xl font-black tracking-tight">Planes</h1>
        <p className="mt-3 max-w-prose text-muted">
          Si ya tienes un plan activo, los GB y los días del nuevo se suman a los que te quedan. La
          compra se activa cuando un administrador la aprueba.
        </p>
      </header>

      {authed && pending && <PendingRequest purchase={pending} />}

      {authed && purchases.isError && (
        <div role="alert">
          <p className="text-sm text-coral">No pudimos cargar tus solicitudes.</p>
          <Button variant="ghost" className="mt-2" onClick={() => void purchases.refetch()}>
            Reintentar
          </Button>
        </div>
      )}

      {plans.isPending && (
        <p role="status" className="text-muted">
          Cargando planes…
        </p>
      )}

      {plans.isError && (
        <div role="alert">
          <p className="font-semibold">No pudimos cargar los planes</p>
          <Button variant="ghost" className="mt-2" onClick={() => void plans.refetch()}>
            Reintentar
          </Button>
        </div>
      )}

      {plans.data?.length === 0 && <p className="text-muted">Ahora no hay planes a la venta.</p>}

      <ul className="divide-y divide-line border-y border-line">
        {sortPlans(plans.data ?? []).map((plan) => (
          <li key={plan.id} className="py-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-xl font-bold tracking-tight">{plan.name}</h2>
              <p className="font-mono text-lg font-semibold">{formatCup(plan.price_cup)}</p>
            </div>
            <p className="mt-1 text-sm text-muted">{describePlan(plan)}</p>
            {canBuy &&
              (selected === plan.id ? (
                <PurchaseForm planId={plan.id} onClose={() => setSelected(null)} />
              ) : (
                <Button className="mt-3" onClick={() => setSelected(plan.id)}>
                  Comprar plan
                </Button>
              ))}
          </li>
        ))}
      </ul>

      {status === 'anon' && (
        <Link to="/entrar" state={{ from: '/planes' }} className={buttonClasses('primary', 'lg')}>
          Entrar para comprar
        </Link>
      )}

      {authed && purchases.data && purchases.data.length > 0 && (
        <PurchaseHistory purchases={purchases.data} />
      )}
    </section>
  )
}
