import { Link, Outlet } from 'react-router'
import { buttonClasses } from '@/components/ui/Button'
import { Wordmark } from '@/components/ui/Wordmark'
import { useAuthStatus } from '@/features/auth/useAuthStatus'

export function AppShell() {
  const status = useAuthStatus()

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line-soft">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-5">
          <Link
            to="/"
            aria-label="VPN Max, ir al inicio"
            className="rounded-xs focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ice"
          >
            <Wordmark className="text-lg" />
          </Link>

          <div className="flex items-center gap-2">
            <Link to="/planes" className={buttonClasses('ghost')}>
              Planes
            </Link>
            {status === 'authed' && (
              <Link to="/cuenta" className={buttonClasses('ghost')}>
                Mi cuenta
              </Link>
            )}
            {status === 'anon' && (
              <Link to="/entrar" className={buttonClasses('ghost')}>
                Entrar
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-14">
        <Outlet />
      </main>

      <footer className="border-t border-line-soft">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap gap-x-6 gap-y-2 px-5 py-6 text-sm text-muted">
          <span>© 2026 VPN Max</span>
          <Link to="/privacidad">Privacidad</Link>
          <Link to="/terminos">Términos</Link>
        </div>
      </footer>
    </div>
  )
}
