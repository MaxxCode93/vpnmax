export const PUBLIC_SERVER_NAME = 'vpnmax.rhasoft.tech'

const IPV4_REGEX = /\b(?:\d{1,3}\.){3}\d{1,3}\b(?::\d{1,5})?/g
const PORT_NOTE_REGEX = /\s*\((?:port|puerto)\s+\d+\)/gi

/** Oculta cualquier IP cruda del servidor en mensajes mostrados en pantalla. */
export function redactServerIp(text: string): string {
  return text.replace(PORT_NOTE_REGEX, '').replace(IPV4_REGEX, PUBLIC_SERVER_NAME)
}

export class ApiError extends Error {
  status: number
  detail: string | null
  isNetwork: boolean

  constructor(status: number, detail: string | null, isNetwork = false) {
    super(detail ?? `Error HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.isNetwork = isNetwork
  }
}

export function extractFastApiDetail(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const record = body as Record<string, unknown>
  if (typeof record.detail === 'string') return record.detail
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const first = record.detail[0]
    if (first && typeof first === 'object' && typeof (first as Record<string, unknown>).msg === 'string') {
      return String((first as Record<string, unknown>).msg)
    }
  }
  return null
}

export function formatApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.isNetwork) {
      return `No se pudo contactar con ${PUBLIC_SERVER_NAME}. Revisa tu conexión o la configuración CORS/VITE_API_URL.`
    }
    const detail = err.detail ? redactServerIp(err.detail) : null
    switch (err.status) {
      case 401:
        return 'Tu sesión caducó. Vuelve a entrar.'
      case 402:
        return detail ?? 'No tienes un plan activo con datos disponibles.'
      case 403:
        return detail ?? 'Acceso denegado.'
      case 404:
        return detail ?? 'No se encontró el recurso solicitado.'
      case 409:
        return detail ?? 'Conflicto con el estado actual de la cuenta.'
      case 422:
        return detail ?? 'Revisa los datos enviados e inténtalo de nuevo.'
      case 429:
        return detail ?? 'Demasiados intentos. Espera unos minutos.'
      case 503:
        return detail ?? 'Este servicio o protocolo no está disponible ahora.'
      default:
        if (err.status >= 500) {
          return `${PUBLIC_SERVER_NAME} tuvo un problema temporal. Inténtalo en unos minutos.`
        }
        return detail ?? 'No se pudo completar la solicitud.'
    }
  }
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.'
}

export function formatAuthError(err: unknown, mode: 'login' | 'register'): string {
  if (err instanceof ApiError && !err.isNetwork) {
    if (mode === 'login') {
      if (err.status === 401) return 'Correo o contraseña incorrectos.'
      if (err.status === 403) return err.detail ? redactServerIp(err.detail) : 'Esa cuenta está suspendida.'
      if (err.status === 422) return 'Revisa el correo y usa 8 caracteres o más.'
    } else {
      if (err.status === 409) return 'Ese correo ya tiene cuenta. Prueba a entrar.'
      if (err.status === 422) return 'Revisa el correo y usa 8 caracteres o más.'
      if (err.status === 429) return 'Demasiados registros desde esta conexión. Espera unos minutos.'
    }
  }
  return formatApiError(err)
}

export function formatPurchaseError(err: unknown): string {
  if (err instanceof ApiError && !err.isNetwork) {
    if (err.status === 404) return 'Ese plan ya no está disponible. Elige otro.'
    if (err.status === 409) return err.detail ? redactServerIp(err.detail) : 'Ya tienes una solicitud pendiente.'
  }
  return formatApiError(err)
}

export function formatConnectionError(err: unknown): string {
  if (err instanceof ApiError && !err.isNetwork) {
    if (err.status === 402) return err.detail ? redactServerIp(err.detail) : 'Necesitas un plan activo con saldo para generar esta configuración.'
    if (err.status === 409) return err.detail ? redactServerIp(err.detail) : 'Alcanzaste el límite de dispositivos de tu plan. Revoca uno en Cuenta.'
    if (err.status === 503) return 'Este protocolo no está habilitado actualmente en el servidor.'
  }
  return formatApiError(err)
}
