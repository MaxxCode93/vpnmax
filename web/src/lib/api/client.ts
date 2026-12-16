import { API_URL } from '@/lib/env'

/** Error de la API. status 0 = no se pudo conectar. */
export class ApiError extends Error {
  readonly status: number
  readonly detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

type TokenGetter = () => string | null
type Refresher = () => Promise<string | null>

let getAccessToken: TokenGetter = () => null
let refresher: Refresher | null = null

/** La sesión registra aquí cómo leer el access token, que vive solo en memoria. */
export function setAccessTokenGetter(getter: TokenGetter): void {
  getAccessToken = getter
}

/** La sesión registra aquí cómo renovar el token cuando una petición recibe 401. */
export function setAuthRefresher(fn: Refresher): void {
  refresher = fn
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Envía el Bearer si hay token y reintenta una vez tras renovarlo. Falso para rutas públicas. */
  auth?: boolean
  /** Envía cookies (solo los endpoints /auth/web lo necesitan). */
  withCookies?: boolean
  signal?: AbortSignal
  /** La respuesta es texto plano (p. ej. un .conf), no JSON. */
  text?: boolean
}

async function readDetail(res: Response): Promise<string> {
  try {
    const data: unknown = await res.json()
    if (data && typeof data === 'object' && 'detail' in data) {
      const detail = (data as { detail: unknown }).detail
      if (typeof detail === 'string') return detail
      if (Array.isArray(detail)) {
        const first: unknown = detail[0]
        if (first && typeof first === 'object' && 'msg' in first) {
          return String((first as { msg: unknown }).msg)
        }
      }
    }
  } catch {
    // El cuerpo no era JSON: se usa el texto por defecto.
  }
  return res.status === 429 ? 'Demasiados intentos. Espera un momento.' : `Error ${res.status}`
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const { method = 'GET', body, auth = true, withCookies = false, signal } = options

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = auth ? getAccessToken() : null
  if (token) headers.Authorization = `Bearer ${token}`

  try {
    return await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: withCookies ? 'include' : 'omit',
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(0, 'No se pudo conectar con el servidor')
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let res = await send(path, options)

  // Un 401 con token caducado se arregla renovando la sesión; se reintenta una sola vez.
  if (res.status === 401 && options.auth !== false && refresher) {
    const token = await refresher()
    if (token) res = await send(path, options)
  }

  if (!res.ok) throw new ApiError(res.status, await readDetail(res))
  if (res.status === 204) return undefined as T
  return (options.text ? await res.text() : await res.json()) as T
}
