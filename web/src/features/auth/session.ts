import { authApi, type WebSession } from '@/lib/api/auth'
import { ApiError, setAccessTokenGetter, setAuthRefresher } from '@/lib/api/client'

/**
 * Sesión de la web: un almacén pequeño fuera de React.
 *
 * - El access token vive solo en memoria (variable del módulo). Nunca se guarda en el navegador.
 * - El refresh token va en una cookie HttpOnly que pone la API; este código no puede leerla.
 * - En localStorage solo queda una marca ("hubo sesión") para no llamar a /refresh en cada visita
 *   de alguien que nunca entró. No es un secreto ni un token.
 */
export type AuthStatus = 'loading' | 'anon' | 'authed'

const HINT_KEY = 'vpnmax.session'
const RETRY_MS = 30_000

function readHint(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return false
  }
}

function writeHint(on: boolean): void {
  try {
    if (on) localStorage.setItem(HINT_KEY, '1')
    else localStorage.removeItem(HINT_KEY)
  } catch {
    // Sin almacenamiento disponible: la sesión funciona igual, solo se pierde la marca.
  }
}

let status: AuthStatus = readHint() ? 'loading' : 'anon'
let accessToken: string | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let inflight: Promise<string | null> | null = null
let started = false
const listeners = new Set<() => void>()

function setStatus(next: AuthStatus): void {
  if (next === status) return
  status = next
  listeners.forEach((listener) => listener())
}

function schedule(ms: number): void {
  clearTimeout(timer)
  timer = setTimeout(() => {
    void refreshSession()
  }, ms)
}

function apply(session: WebSession): string {
  accessToken = session.access
  writeHint(true)
  // Se renueva un minuto antes de que caduque (mínimo 5 s, por si el servidor da una vida muy corta).
  schedule(Math.max(5_000, (session.expires_in - 60) * 1000))
  setStatus('authed')
  return session.access
}

function clear(): void {
  accessToken = null
  clearTimeout(timer)
  writeHint(false)
  setStatus('anon')
}

/** Renueva el access token con la cookie. Varias llamadas a la vez comparten una sola petición. */
export function refreshSession(): Promise<string | null> {
  if (!inflight) {
    inflight = authApi
      .refresh()
      .then(apply)
      .catch((err: unknown) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          clear()
          return null
        }
        // Sin conexión u otro fallo pasajero: se conserva lo que haya y se reintenta.
        if (accessToken) schedule(RETRY_MS)
        else setStatus('anon')
        return null
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

export async function login(email: string, password: string): Promise<void> {
  apply(await authApi.login(email, password))
}

export async function register(email: string, password: string): Promise<void> {
  apply(await authApi.register(email, password))
}

export async function logout(): Promise<void> {
  try {
    await authApi.logout()
  } catch {
    // Si no hay red, igualmente se cierra la sesión en este navegador.
  }
  clear()
}

/** Arranca la sesión una sola vez: si hubo sesión antes, intenta recuperarla con la cookie. */
export function initSession(): void {
  if (started) return
  started = true
  if (status === 'loading') void refreshSession()
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getStatus(): AuthStatus {
  return status
}

setAccessTokenGetter(() => accessToken)
setAuthRefresher(refreshSession)

// Varias pestañas: si en otra se cierra la sesión (o se abre), esta se entera.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== HINT_KEY) return
    if (event.newValue === '1') {
      if (status === 'anon') void refreshSession()
    } else {
      clear()
    }
  })
}
