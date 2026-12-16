import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import { DevicesSection } from '@/features/account/DevicesSection'
import { PendingPurchase } from '@/features/account/PendingPurchase'
import { PlanSummary } from '@/features/account/PlanSummary'
import { logout } from '@/features/auth/session'
import { api } from '@/lib/api/endpoints'

export function Account() {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: ({ signal }) => api.me(signal),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })

  return (
    <section className="max-w-2xl space-y-10">
      <header>
        <h1 className="text-4xl font-black tracking-tight">Tu cuenta</h1>
        {me.data && <p className="mt-2 font-mono text-sm break-all text-muted">{me.data.email}</p>}
      </header>

      {me.isPending && (
        <p role="status" className="text-muted">
          Cargando tu cuenta…
        </p>
      )}

      {me.isError && (
        <Panel role="alert">
          <p className="font-semibold">No pudimos cargar tu cuenta</p>
          <p className="mt-1 text-sm text-muted">Revisa tu conexión e inténtalo de nuevo.</p>
          <Button variant="ghost" className="mt-4" onClick={() => void me.refetch()}>
            Reintentar
          </Button>
        </Panel>
      )}

      {me.data && (
        <>
          <PlanSummary me={me.data} />
          <Link to="/planes" className={buttonClasses('primary', 'lg')}>
            {me.data.pending_purchase ? 'Ver mi solicitud' : 'Ver planes'}
          </Link>
          {me.data.pending_purchase && <PendingPurchase purchase={me.data.pending_purchase} />}
          <Link to="/conectar" className={buttonClasses('ghost', 'lg')}>
            Conectar un dispositivo
          </Link>
          <DevicesSection max={me.data.max_devices} />
        </>
      )}

      <Button variant="ghost" onClick={() => void logout()}>
        Cerrar sesión
      </Button>
    </section>
  )
}
