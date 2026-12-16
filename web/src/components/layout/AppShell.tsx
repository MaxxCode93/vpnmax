import { Link, NavLink, Outlet } from 'react-router'
import { buttonClasses } from '@/components/ui/Button'
import { Wordmark } from '@/components/ui/Wordmark'
import { useAuthStatus } from '@/features/auth/useAuthStatus'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-4 py-2 text-sm font-bold hover:text-signal ${isActive ? 'text-signal' : ''}`

export function AppShell() {
  const status = useAuthStatus()

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <header className="sticky top-0 z-20 px-3 pt-3">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full border border-line bg-panel/85 pr-2 pl-5 backdrop-blur">
          <Link to="/" aria-label="VPN Max, ir al inicio" className="rounded-full">
            <Wordmark className="text-lg" />
          </Link>
          <nav className="flex items-center gap-1">
            <NavLink to="/planes" className={navClass}>
              Planes
            </NavLink>
            {status === 'authed' && (
              <Link to="/cuenta" className={buttonClasses('primary')}>
                Mi cuenta
              </Link>
            )}
            {status === 'anon' && (
              <Link to="/entrar" className={buttonClasses('primary')}>
                Entrar
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-12">
        <Outlet />
      </main>

      <footer className="mt-10 overflow-hidden border-t border-line bg-panel">
        <div className="mx-auto max-w-6xl px-5 pt-10">
          <nav className="flex flex-wrap gap-x-8 gap-y-3 text-muted [&_a:hover]:text-signal">
            <Link to="/planes">Planes</Link>
            <Link to="/conectar">Conectar un dispositivo</Link>
            <Link to="/privacidad">Privacidad</Link>
            <Link to="/terminos">Términos</Link>
            <span className="sm:ml-auto">© 2026 VPN Max</span>
          </nav>
          <p
            aria-hidden="true"
            className="mt-6 -mb-[0.22em] text-center text-[19vw] leading-none font-black tracking-tighter whitespace-nowrap text-line xl:text-[14rem]"
          >
            VPN Max
          </p>
        </div>
      </footer>
    </div>
  )
}
