import { Button } from '@/components/ui/Button'
import { Panel } from '@/components/ui/Panel'
import { StatusDot, type Tone } from '@/components/ui/StatusDot'
import { Wordmark } from '@/components/ui/Wordmark'

/** Sistema de diseño en vivo. Solo existe en desarrollo (ruta /diseno). */
const palette: Array<{ token: string; hex: string; use: string }> = [
  { token: 'ink', hex: '#07080A', use: 'Fondo' },
  { token: 'panel', hex: '#101215', use: 'Superficie' },
  { token: 'panel-hi', hex: '#171A20', use: 'Superficie elevada' },
  { token: 'line', hex: '#242933', use: 'Borde' },
  { token: 'line-soft', hex: '#1A1E26', use: 'Borde suave' },
  { token: 'slate', hex: '#2B3550', use: 'Acento frío' },
  { token: 'signal', hex: '#B6F23B', use: 'Protegido, todo bien' },
  { token: 'coral', hex: '#FF6A55', use: 'Peligro o desconexión' },
  { token: 'amber', hex: '#FFB547', use: 'Aviso o en curso' },
  { token: 'ice', hex: '#8FD3FF', use: 'Información' },
  { token: 'fg', hex: '#F4F6F8', use: 'Texto' },
  { token: 'muted', hex: '#9097A6', use: 'Texto secundario' },
  { token: 'faint', hex: '#5D6575', use: 'Texto tenue' },
]

const tones: Array<{ tone: Tone; name: string }> = [
  { tone: 'ok', name: 'En línea' },
  { tone: 'warn', name: 'Aviso' },
  { tone: 'bad', name: 'Sin respuesta' },
  { tone: 'idle', name: 'Comprobando' },
]

export function Design() {
  return (
    <div className="space-y-14">
      <header>
        <Wordmark className="text-3xl" />
        <p className="mt-3 max-w-prose text-muted">
          Tokens y componentes de la web. Vienen de la app Android; si cambian allí, cambian aquí.
        </p>
      </header>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">Color</h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {palette.map(({ token, hex, use }) => (
            <li key={token} className="overflow-hidden rounded-sm border border-line">
              <div className="h-14" style={{ backgroundColor: `var(--color-${token})` }} />
              <div className="bg-panel px-3 py-2">
                <p className="text-sm font-semibold">{token}</p>
                <p className="font-mono text-xs text-muted">{hex}</p>
                <p className="mt-1 text-xs text-muted">{use}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">Tipografía</h2>
        <div className="mt-5 space-y-4">
          <p className="text-6xl leading-none font-black tracking-tight">Schibsted Grotesk</p>
          <p className="text-2xl font-bold tracking-tight">Titulares y texto de interfaz</p>
          <p className="max-w-prose text-base leading-relaxed text-muted">
            Para el cuerpo se usa la misma familia en peso normal. Las líneas se mantienen por debajo
            de 80 caracteres para que se lean bien.
          </p>
          <p className="font-mono text-sm">12,4 GB de 20 GB · 10.66.66.14 · 28 días</p>
          <p className="text-xs text-muted">
            Martian Mono se reserva para cifras y datos técnicos: consumo, direcciones y tiempos.
          </p>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">Botones</h2>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button>Comprar plan</Button>
          <Button variant="ghost">Cancelar</Button>
          <Button variant="danger">Revocar dispositivo</Button>
          <Button size="lg">Descargar la app</Button>
          <Button disabled>Deshabilitado</Button>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold tracking-tight">Estado</h2>
        <Panel className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          {tones.map(({ tone, name }) => (
            <span key={tone} className="inline-flex items-center gap-2 text-sm">
              <StatusDot tone={tone} />
              {name}
            </span>
          ))}
        </Panel>
      </section>
    </div>
  )
}
