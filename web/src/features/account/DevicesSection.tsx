import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api/endpoints'
import type { DeviceOut } from '@/lib/api/types'
import { formatDate } from '@/lib/format'
import { platformLabel } from './accountState'

function DeviceRow({ device }: { device: DeviceOut }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold break-words">{device.name}</p>
        <p className="text-sm text-muted">
          {platformLabel(device.platform)}, añadido el {formatDate(device.created_at)}
        </p>
      </div>
      {device.wg_ip && <span className="shrink-0 font-mono text-xs text-muted">{device.wg_ip}</span>}
    </li>
  )
}

export function DevicesSection({ max }: { max: number | null }) {
  const query = useQuery({
    queryKey: ['devices'],
    queryFn: ({ signal }) => api.devices(signal),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  })

  const active = query.data?.filter((d) => d.revoked_at === null) ?? []
  const revoked = query.data?.filter((d) => d.revoked_at !== null) ?? []

  return (
    <section aria-labelledby="devices-title">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="devices-title" className="text-2xl font-bold tracking-tight">
          Dispositivos
        </h2>
        {query.data && (
          <p className="font-mono text-sm text-muted">
            {active.length}
            {max !== null && ` de ${max}`}
          </p>
        )}
      </div>

      {query.isPending && (
        <p role="status" className="mt-4 text-muted">
          Cargando tus dispositivos…
        </p>
      )}

      {query.isError && (
        <div role="alert" className="mt-4">
          <p className="text-muted">No pudimos cargar tus dispositivos.</p>
          <Button variant="ghost" className="mt-3" onClick={() => void query.refetch()}>
            Reintentar
          </Button>
        </div>
      )}

      {query.data && active.length === 0 && (
        <p className="mt-4 max-w-prose text-muted">
          Aún no has conectado ningún dispositivo. Se añade solo cuando abres la app e inicias sesión con
          este correo.
        </p>
      )}

      {active.length > 0 && (
        <ul className="mt-2 divide-y divide-line-soft">
          {active.map((device) => (
            <DeviceRow key={device.name} device={device} />
          ))}
        </ul>
      )}

      {revoked.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer rounded-xs text-sm text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice">
            Revocados ({revoked.length})
          </summary>
          <ul className="mt-2 divide-y divide-line-soft opacity-70">
            {revoked.map((device) => (
              <DeviceRow key={device.name} device={device} />
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
