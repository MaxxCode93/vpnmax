import { ApiError, extractFastApiDetail } from './errors'
import type {
  AuthStatus,
  Credentials,
  DeviceOut,
  HealthProbeResult,
  Me,
  PasswordChangeConfirmIn,
  PasswordChangeRequestOut,
  PaymentOptionsOut,
  PlanOut,
  ProtocolOption,
  PurchaseIn,
  PurchaseOut,
  UsageDayOut,
  WebSession,
} from './types'

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim() ?? ''
export const API_BASE_URL = (rawApiUrl || 'https://api.rhasoft.tech').replace(/\/+$/, '')
export const HAS_EXPLICIT_API_URL = rawApiUrl.length > 0

const rawApkUrl = (import.meta.env.VITE_APK_URL as string | undefined)?.trim() ?? ''
export const APK_DOWNLOAD_URL =
  rawApkUrl || 'https://github.com/MaxxCode93/vpnmax/releases/latest'

let accessToken: string | null = null
let refreshTimer: number | null = null
let inflightRefresh: Promise<string | null> | null = null
const authListeners = new Set<(token: string | null) => void>()

function notifyAuthListeners() {
  for (const listener of authListeners) {
    listener(accessToken)
  }
}

export function subscribeAccessToken(listener: (token: string | null) => void): () => void {
  authListeners.add(listener)
  return () => {
    authListeners.delete(listener)
  }
}

export function getAccessToken(): string | null {
  return accessToken
}

function clearRefreshTimer() {
  if (refreshTimer !== null) {
    window.clearTimeout(refreshTimer)
    refreshTimer = null
  }
}

function setSession(session: WebSession | null) {
  clearRefreshTimer()
  accessToken = session?.access ?? null
  notifyAuthListeners()
  if (session && session.expires_in > 0) {
    const refreshInMs = Math.max(15_000, (session.expires_in - 60) * 1000)
    refreshTimer = window.setTimeout(() => {
      void refreshSession().catch(() => {
        // If background refresh fails, next authorized call will redirect cleanly
      })
    }, refreshInMs)
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let detail: string | null = null
  const contentType = res.headers.get('content-type') ?? ''
  try {
    if (contentType.includes('application/json')) {
      const json: unknown = await res.json()
      detail = extractFastApiDetail(json)
    } else {
      const txt = await res.text()
      detail = txt.trim() ? txt.trim().slice(0, 220) : null
    }
  } catch {
    detail = null
  }
  return new ApiError(res.status, detail, false)
}

export async function rawFetch(
  path: string,
  init: RequestInit = {},
  options: { withCredentials?: boolean; withAuth?: boolean } = {},
): Promise<Response> {
  const headers = new Headers(init.headers)
  if (options.withAuth && accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }

  let res: Response
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: options.withCredentials ? 'include' : 'omit',
    })
  } catch {
    throw new ApiError(0, null, true)
  }

  return res
}

export async function apiJson<T>(
  path: string,
  init: RequestInit = {},
  options: { auth?: boolean; credentials?: boolean; retryOn401?: boolean } = {},
): Promise<T> {
  const { auth = true, credentials = false, retryOn401 = true } = options
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let res = await rawFetch(
    path,
    { ...init, headers },
    { withAuth: auth, withCredentials: credentials },
  )

  if (res.status === 401 && auth && retryOn401) {
    const renewed = await refreshSession()
    if (renewed) {
      res = await rawFetch(
        path,
        { ...init, headers },
        { withAuth: true, withCredentials: credentials },
      )
    }
  }

  if (!res.ok) {
    throw await parseError(res)
  }

  if (res.status === 204) {
    return undefined as T
  }

  return (await res.json()) as T
}

export async function apiText(path: string, retryOn401 = true): Promise<string> {
  let res = await rawFetch(path, { method: 'GET' }, { withAuth: true })

  if (res.status === 401 && retryOn401) {
    const renewed = await refreshSession()
    if (renewed) {
      res = await rawFetch(path, { method: 'GET' }, { withAuth: true })
    }
  }

  if (!res.ok) {
    throw await parseError(res)
  }

  return res.text()
}

export async function probeHealth(signal?: AbortSignal): Promise<HealthProbeResult> {
  const start = performance.now()
  try {
    const res = await fetch(`${API_BASE_URL}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal,
    })
    const latencyMs = Math.max(1, Math.round(performance.now() - start))
    if (!res.ok) {
      return {
        ok: false,
        latencyMs: null,
        timestamp: Date.now(),
        error: `HTTP ${res.status}`,
      }
    }
    return {
      ok: true,
      latencyMs,
      timestamp: Date.now(),
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    return {
      ok: false,
      latencyMs: null,
      timestamp: Date.now(),
      error: 'Sin respuesta del servidor',
    }
  }
}

export async function refreshSession(): Promise<string | null> {
  if (inflightRefresh) return inflightRefresh
  inflightRefresh = (async () => {
    try {
      const res = await rawFetch('/auth/web/refresh', { method: 'POST' }, { withCredentials: true })
      if (!res.ok) {
        setSession(null)
        return null
      }
      const session = (await res.json()) as WebSession
      setSession(session)
      return session.access
    } catch {
      return null
    } finally {
      inflightRefresh = null
    }
  })()
  return inflightRefresh
}

export async function webLogin(payload: Credentials): Promise<WebSession> {
  const session = await apiJson<WebSession>(
    '/auth/web/login',
    {
      method: 'POST',
      body: JSON.stringify({
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        ...(payload.turnstile_token ? { turnstile_token: payload.turnstile_token } : {}),
      }),
    },
    { auth: false, credentials: true, retryOn401: false },
  )
  setSession(session)
  return session
}

export async function webRegister(payload: Credentials): Promise<WebSession> {
  const session = await apiJson<WebSession>(
    '/auth/web/register',
    {
      method: 'POST',
      body: JSON.stringify({
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        ...(payload.turnstile_token ? { turnstile_token: payload.turnstile_token } : {}),
      }),
    },
    { auth: false, credentials: true, retryOn401: false },
  )
  setSession(session)
  return session
}

export async function webLogout(): Promise<void> {
  try {
    await rawFetch('/auth/web/logout', { method: 'POST' }, { withCredentials: true })
  } finally {
    setSession(null)
  }
}

export function fetchPlans(): Promise<PlanOut[]> {
  return apiJson<PlanOut[]>('/plans', { method: 'GET' }, { auth: false, retryOn401: false })
}

export function fetchMe(): Promise<Me> {
  return apiJson<Me>('/me', { method: 'GET' })
}

export function fetchUsage(days = 30): Promise<UsageDayOut[]> {
  return apiJson<UsageDayOut[]>(`/me/usage?days=${days}`, { method: 'GET' })
}

export function fetchDevices(): Promise<DeviceOut[]> {
  return apiJson<DeviceOut[]>('/me/devices', { method: 'GET' })
}

export function fetchPurchases(): Promise<PurchaseOut[]> {
  return apiJson<PurchaseOut[]>('/purchases', { method: 'GET' })
}

export function createPurchase(payload: PurchaseIn): Promise<PurchaseOut> {
  return apiJson<PurchaseOut>('/purchases', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function cancelPurchase(requestId: number): Promise<PurchaseOut> {
  return apiJson<PurchaseOut>(`/purchases/${requestId}`, {
    method: 'DELETE',
  })
}

export function fetchProtocols(): Promise<ProtocolOption[]> {
  return apiJson<ProtocolOption[]>('/connection/protocols', { method: 'GET' })
}

export function revokeDevice(device: string): Promise<{ device: string; revoked: boolean }> {
  const safeDevice = encodeURIComponent(device)
  return apiJson<{ device: string; revoked: boolean }>(
    `/connection/revoke?device=${safeDevice}`,
    { method: 'POST' },
  )
}

export function requestPasswordChangeCode(): Promise<PasswordChangeRequestOut> {
  return apiJson<PasswordChangeRequestOut>('/me/password/request-code', {
    method: 'POST',
  })
}

export function confirmPasswordChange(payload: PasswordChangeConfirmIn): Promise<{ ok: boolean }> {
  return apiJson<{ ok: boolean }>('/me/password/confirm', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchPaymentOptions(): Promise<PaymentOptionsOut> {
  return apiJson<PaymentOptionsOut>('/purchases/payment-options', { method: 'GET' })
}

export async function createWebPurchaseWithProof(formData: FormData): Promise<PurchaseOut> {
  let res = await rawFetch(
    '/purchases/web',
    { method: 'POST', body: formData },
    { withAuth: true },
  )
  if (res.status === 401) {
    const renewed = await refreshSession()
    if (renewed) {
      res = await rawFetch(
        '/purchases/web',
        { method: 'POST', body: formData },
        { withAuth: true },
      )
    }
  }
  if (!res.ok) {
    throw await parseError(res)
  }
  return (await res.json()) as PurchaseOut
}

export async function fetchPurchaseProofBlobUrl(requestId: number): Promise<string> {
  let res = await rawFetch(
    `/purchases/${requestId}/proof`,
    { method: 'GET' },
    { withAuth: true },
  )
  if (res.status === 401) {
    const renewed = await refreshSession()
    if (renewed) {
      res = await rawFetch(
        `/purchases/${requestId}/proof`,
        { method: 'GET' },
        { withAuth: true },
      )
    }
  }
  if (!res.ok) {
    throw await parseError(res)
  }
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}

export function fetchAuthStatus(): Promise<AuthStatus> {
  return apiJson<AuthStatus>('/auth/status', { method: 'GET' }, { auth: false, retryOn401: false })
}
