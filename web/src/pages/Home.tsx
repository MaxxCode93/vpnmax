import { useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonClasses } from '@/components/ui/Button'
import { StatusDot } from '@/components/ui/StatusDot'
import { Tunnel } from '@/components/ui/Tunnel'
import { useServiceStatus } from '@/features/status/useServiceStatus'

const APK_URL = 'https://github.com/MaxxCode93/vpnmax/releases/latest'

const faq = [
  ['¿Cómo empiezo?', 'Crea tu cuenta, solicita un plan y, cuando lo aprobemos, conecta tu dispositivo.'],
  ['¿Cuándo se activa mi plan?', 'Cuando un administrador aprueba tu solicitud.'],
  ['¿Pierdo lo que me queda si compro otro plan?', 'No. Los GB y los días se suman.'],
  ['¿Sirve en iPhone o computadora?', 'Sí, con una configuración manual y la aplicación oficial de AmneziaWG.'],
  ['Perdí mi teléfono, ¿qué hago?', 'Entra en tu cuenta y revoca ese dispositivo.'],
] as const

const steps = [
  ['Crea tu cuenta', 'Solo tu correo y una contraseña. Sirve igual en la web y en la app.'],
  ['Elige tu plan', 'Pídelo en la web. Se activa cuando un administrador lo aprueba.'],
  ['Conéctate', 'Con la app de Android, o con un código QR en otros equipos.'],
] as const

/** Demostración: qué ve alguien que observa tu red, sin y con el túnel. */
function Peek() {
  const [on, setOn] = useState(false)
  const rows = on
    ? [['Destino', 'servidor de VPN Max'], ['Contenido', '9f3a c07e 51bd e2a8 ⋯']]
    : [['Destino', 'los sitios que visitas'], ['Contenido', 'expuesto si el sitio no cifra']]

  return (
    <div className="rounded-xl border border-line bg-panel p-6 shadow-[10px_10px_0_var(--color-signal)]">
      <p className="text-lg font-bold">Lo que ve quien mira tu red</p>
      <dl aria-live="polite" className="mt-5 space-y-3">
        {rows.map(([term, value]) => (
          <div key={term} className="rounded-md bg-ink p-4">
            <dt className="text-sm text-muted">{term}</dt>
            <dd className={`mt-1 font-mono text-sm ${on ? 'text-ice' : 'text-coral'}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => setOn(!on)}
        className="mt-5 flex w-full items-center justify-between rounded-full bg-panel-hi p-2 pl-5 font-bold focus-visible:outline-2 focus-visible:outline-ice"
      >
        {on ? 'VPN encendida' : 'Enciende la VPN'}
        <span className={`flex h-10 w-20 rounded-full p-1 transition-colors ${on ? 'bg-ice' : 'bg-line'}`}>
          <span className={`size-8 rounded-full bg-fg transition-transform ${on ? 'translate-x-10 !bg-ink' : ''}`} />
        </span>
      </button>
    </div>
  )
}

export function Home() {
  const { tone, label, retry } = useServiceStatus()

  return (
    <div className="space-y-24">
      <section className="relative grid items-center gap-12 py-10 lg:grid-cols-[1.15fr_1fr]">
        <div className="absolute -inset-x-[20vw] -inset-y-16 -z-10 overflow-hidden opacity-60">
          <Tunnel />
        </div>
        <div>
          <h1 className="text-6xl leading-[0.92] font-black tracking-tighter sm:text-8xl">
            Entra al túnel.
          </h1>
          <p className="mt-6 max-w-md text-xl text-muted">
            VPN Max cifra el camino entre tu dispositivo y nuestro servidor. Planes por GB y días, en CUP.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/planes" className={buttonClasses('primary', 'lg')}>
              Ver planes
            </Link>
            <a href={APK_URL} className={buttonClasses('ghost', 'lg')}>
              Descargar para Android
            </a>
          </div>
          <div role="status" className="mt-6 flex items-center gap-3 text-sm text-muted">
            <StatusDot tone={tone} className="size-3" />
            Servicio: {label}
            {tone === 'bad' && (
              <Button variant="ghost" onClick={retry}>
                Reintentar
              </Button>
            )}
          </div>
        </div>
        <Peek />
      </section>

      <section aria-labelledby="steps-title">
        <h2 id="steps-title" className="text-4xl font-black tracking-tight sm:text-5xl">
          Tres pasos y estás dentro
        </h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3">
          {steps.map(([title, body], i) => (
            <li key={title} className="border-t-4 border-line pt-5 first:border-signal">
              <span aria-hidden="true" className="text-7xl font-black text-signal">{i + 1}</span>
              <h3 className="mt-2 text-2xl font-bold">{title}</h3>
              <p className="mt-2 text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="faq-title" className="grid gap-8 lg:grid-cols-[1fr_1.6fr]">
        <h2 id="faq-title" className="text-4xl font-black tracking-tight sm:text-5xl">
          Antes de entrar
        </h2>
        <div className="space-y-3">
          {faq.map(([question, answer]) => (
            <details key={question} className="group rounded-lg bg-panel px-6 py-5 open:bg-panel-hi">
              <summary className="flex cursor-pointer list-none justify-between gap-4 text-lg font-bold">
                {question}
                <span aria-hidden="true" className="text-signal transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="rounded-xl bg-signal px-6 py-14 text-center text-on-signal">
        <h2 className="text-4xl font-black tracking-tight sm:text-6xl">¿Listo para entrar?</h2>
        <Link
          to="/registro"
          className="mt-8 inline-block rounded-full bg-ink px-8 py-4 font-bold text-fg hover:bg-panel-hi"
        >
          Crear mi cuenta
        </Link>
      </section>
    </div>
  )
}
