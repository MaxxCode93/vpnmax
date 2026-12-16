import { request } from './client'

/** Respuesta de /auth/web/*: el refresh token va en una cookie HttpOnly, no aquí. */
export interface WebSession {
  access: string
  /** Segundos de vida del access token. */
  expires_in: number
}

const cookies = { auth: false, withCookies: true } as const

export const authApi = {
  login: (email: string, password: string) =>
    request<WebSession>('/auth/web/login', { method: 'POST', body: { email, password }, ...cookies }),
  register: (email: string, password: string) =>
    request<WebSession>('/auth/web/register', {
      method: 'POST',
      body: { email, password },
      ...cookies,
    }),
  refresh: () => request<WebSession>('/auth/web/refresh', { method: 'POST', ...cookies }),
  logout: () => request<void>('/auth/web/logout', { method: 'POST', ...cookies }),
}
