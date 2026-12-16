import { Link } from 'react-router'
import { buttonClasses } from '@/components/ui/Button'

export function NotFound() {
  return (
    <section className="max-w-xl">
      <h1 className="text-4xl font-black tracking-tight">No encontramos esa página</h1>
      <p className="mt-4 text-lg text-muted">Revisa la dirección o vuelve al inicio.</p>
      <Link to="/" className={`${buttonClasses('primary', 'lg')} mt-8`}>
        Ir al inicio
      </Link>
    </section>
  )
}
