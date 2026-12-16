export type AuthMode = 'login' | 'register'

/** Devuelve el mensaje de error, o null si el correo es válido. */
export function validateEmail(value: string): string | null {
  const email = value.trim()
  if (!email) return 'Escribe tu correo'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Revisa el correo: parece incompleto'
  return null
}

/** Mismos límites que el backend (Credentials: 8 a 128 caracteres). */
export function validatePassword(value: string, mode: AuthMode): string | null {
  if (!value) return 'Escribe tu contraseña'
  if (value.length < 8) {
    return mode === 'register'
      ? 'Usa al menos 8 caracteres'
      : 'Tu contraseña tiene al menos 8 caracteres'
  }
  if (value.length > 128) return 'Usa 128 caracteres como máximo'
  return null
}

/** Evita redirecciones a otros sitios: solo se aceptan rutas internas que no sean de acceso. */
export function safeRedirect(target: unknown, fallback = '/cuenta'): string {
  if (typeof target !== 'string') return fallback
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return fallback
  if (target.startsWith('/entrar') || target.startsWith('/registro')) return fallback
  return target
}
