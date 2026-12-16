import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuthStatus } from './useAuthStatus'

/** Protege rutas: sin sesión lleva a /entrar y recuerda a dónde volver. */
export function RequireAuth() {
  const status = useAuthStatus()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <p role="status" className="text-muted">
        Comprobando tu sesión…
      </p>
    )
  }
  if (status === 'anon') {
    return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}
