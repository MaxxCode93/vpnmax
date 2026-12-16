import { Link } from 'react-router'
import { Button, buttonClasses } from '@/components/ui/Button'
import { StatusDot } from '@/components/ui/StatusDot'
import { useServiceStatus } from '@/features/status/useServiceStatus'

const APK_URL = 'https://github.com/MaxxCode93/vpnmax/releases/latest'

const faq = [
  ['¿Cómo empiezo?', 'Crea tu cuenta, solicita un plan y, cuando lo aprobemos, conecta tu dispositivo.'],
  ['¿Cuándo se activa mi plan?', 'Cuando un administrador aprueba tu solicitud.'],
  ['¿Pierdo lo que me queda si compro otro plan?', 'No. Los GB y los días se suman.'],
  ['¿Sirve en iPhone o computadora?', 'Sí, con una configuración manual y la aplicación oficial de AmneziaWG.'],
  ['Perdí mi teléfono, ¿qué hago?', 'Entra en tu cuenta y revoca ese dispositivo.'],
] as const

export function Home() {
  const { tone, label, retry } = useServiceStatus()

  return (
    <div className="max-w-2xl space-y-14">
      <section>
        <h1 className="text-5xl leading-[1.05] font-black tracking-tight sm:text-6xl">
          Tu conexión, por un túnel privado
        </h1>
        <p className="mt-6 max-w-prose text-lg leading-relaxed text-muted">
          VPN Max cifra el tráfico entre tu dispositivo y nuestro servidor. Elige un plan por GB y
          días, con precios en CUP.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/planes" className={buttonClasses('primary', 'lg')}>
            Ver planes
          </Link>
          <a href={APK_URL} className={buttonClasses('ghost', 'lg')}>
            Descargar para Android
          </a>
        </div>
        <div role="status" className="mt-8 flex flex-wrap items-center gap-3">
          <StatusDot tone={tone} className="size-3" />
          <p className="font-mono text-xs text-muted">Servicio: {label}</p>
          {tone === 'bad' && (
            <Button variant="ghost" onClick={retry}>
              Reintentar
            </Button>
          )}
        </div>
      </section>

      <section aria-labelledby="faq-title">
        <h2 id="faq-title" className="text-2xl font-bold tracking-tight">
          Preguntas frecuentes
        </h2>
        <div className="mt-4 divide-y divide-line border-y border-line">
          {faq.map(([question, answer]) => (
            <details key={question} className="py-4">
              <summary className="cursor-pointer rounded-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice">
                {question}
              </summary>
              <p className="mt-2 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  )
}
