import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, type ReactNode } from 'react'
import { initSession } from './session'
import { useAuthStatus } from './useAuthStatus'

/** Arranca la sesión y limpia los datos en caché cuando se cierra, para no dejar rastro de la cuenta. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const status = useAuthStatus()
  const previous = useRef(status)

  useEffect(() => {
    initSession()
  }, [])

  useEffect(() => {
    if (previous.current === 'authed' && status === 'anon') queryClient.clear()
    previous.current = status
  }, [status, queryClient])

  return <>{children}</>
}
