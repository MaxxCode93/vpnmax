import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import { StatusDot } from '@/components/ui/StatusDot'
import { useServiceStatus } from '@/features/status/useServiceStatus'

/** Marcador de posición de W0. La portada real llega en W5. */
export function Home() {
  const { tone, label, retry } = useServiceStatus()

  return (
    <section className="max-w-2xl">
      <h1 className="text-5xl leading-[1.05] font-black tracking-tight sm:text-6xl">
        La web de VPN Max está en construcción
      </h1>
      <p className="mt-6 max-w-prose text-lg leading-relaxed text-muted">
        Mientras la terminamos, la app de Android ya funciona. Aquí vas a ver tu plan, tu consumo y
        tus dispositivos.
      </p>

      <Panel className="mt-10 flex items-center justify-between gap-4" role="status">
        <div className="flex items-center gap-3">
          <StatusDot tone={tone} className="size-3" />
          <div>
            <p className="font-semibold">Servicio</p>
            <p className="font-mono text-xs text-muted">{label}</p>
          </div>
        </div>
        {tone === 'bad' && (
          <Button variant="ghost" onClick={retry}>
            Reintentar
          </Button>
        )}
      </Panel>
    </section>
  )
}
