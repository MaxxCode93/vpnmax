import { Link } from 'react-router'
import { buttonClasses } from '@/components/ui/Button'
import { PingMeter } from '@/features/status/PingMeter'

const APK_URL = 'https://github.com/MaxxCode93/vpnmax/releases/latest'

const faq = [
  ['¿Me va a bajar el ping?', 'Depende de tu proveedor y de dónde esté el servidor del juego. Si tu proveedor enruta mal, pasar por nuestro servidor puede ayudar. Si tu ruta ya es buena, puede subirlo.'],
  ['¿Cómo sé si me sirve?', 'Mide el ping en tu juego sin VPN y con ella, a la misma hora y en la misma red.'],
  ['¿Pierdo lo que me queda si compro otro plan?', 'No. Los GB y los días se suman.'],
  ['¿Cuándo se activa mi plan?', 'Cuando un administrador aprueba tu solicitud.'],
  ['¿Sirve en iPhone o computadora?', 'Sí, con una configuración manual y la aplicación oficial de AmneziaWG.'],
] as const

const levels = [
  ['Crea tu cuenta', 'Tu correo y una contraseña. La misma en la web y en la app.'],
  ['Elige tu plan', 'Por GB y días, en CUP. Se activa cuando lo aprobamos.'],
  ['Entra a la partida', 'Enciende la app, o escanea tu código QR, y compara tu ping.'],
] as const

const title = 'text-4xl font-black tracking-tight uppercase italic sm:text-5xl'

export function Home() {
  return (
    <div className="space-y-24">
      <section className="relative grid items-center gap-12 py-8 lg:grid-cols-[1.2fr_1fr]">
        <div aria-hidden="true" className="arena" />
        <div>
          <h1 className="text-6xl leading-[0.9] font-black tracking-tighter uppercase italic sm:text-8xl">
            Juega con mejor ruta
          </h1>
          <p className="mt-6 max-w-md text-xl text-muted">
            VPN Max es la VPN pensada para jugar: tu conexión pasa por nuestro servidor con
            AmneziaWG, un protocolo ligero sobre UDP.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={APK_URL} className={buttonClasses('primary', 'lg')}>
              Descargar para Android
            </a>
            <Link to="/planes" className={buttonClasses('ghost', 'lg')}>
              Ver planes
            </Link>
          </div>
        </div>
        <PingMeter />
      </section>

      <section aria-labelledby="levels-title">
        <h2 id="levels-title" className={title}>
          Tres niveles y a jugar
        </h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {levels.map(([name, body], i) => (
            <li key={name} className="hud bg-panel p-6">
              <p className="font-mono text-sm font-bold text-signal">Nivel {i + 1}</p>
              <h3 className="mt-3 text-2xl font-black uppercase italic">{name}</h3>
              <p className="mt-2 text-muted">{body}</p>
              <div aria-hidden="true" className="mt-6 flex gap-1">
                {levels.map((_, n) => (
                  <span key={n} className={`h-2 flex-1 -skew-x-24 ${n <= i ? 'bg-signal' : 'bg-line'}`} />
                ))}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="faq-title" className="grid gap-8 lg:grid-cols-[1fr_1.6fr]">
        <h2 id="faq-title" className={title}>
          Antes de la partida
        </h2>
        <div className="space-y-3">
          {faq.map(([question, answer]) => (
            <details key={question} className="border-l-4 border-line bg-panel px-6 py-5 open:border-signal">
              <summary className="cursor-pointer text-lg font-bold">{question}</summary>
              <p className="mt-3 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="hud bg-signal px-6 py-14 text-center text-on-signal">
        <h2 className={title}>¿Listo para la partida?</h2>
        <Link to="/registro" className="mt-8 inline-block rounded-full bg-ink px-8 py-4 font-bold text-fg">
          Crear mi cuenta
        </Link>
      </section>
    </div>
  )
}
