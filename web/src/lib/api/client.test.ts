import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, request, setAccessTokenGetter, setAuthRefresher } from './client'

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const fetchMock = vi.fn<typeof fetch>()

function bearerOf(call: number): string | undefined {
  const init = fetchMock.mock.calls[call]?.[1]
  return (init?.headers as Record<string, string> | undefined)?.Authorization
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  setAccessTokenGetter(() => 'tok-1')
  setAuthRefresher(async () => null)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request', () => {
  it('envía el Bearer cuando hay token', async () => {
    fetchMock.mockResolvedValueOnce(json({ ok: true }))
    await request('/me')
    expect(bearerOf(0)).toBe('Bearer tok-1')
  })

  it('no envía Bearer en rutas públicas', async () => {
    fetchMock.mockResolvedValueOnce(json({ status: 'ok' }))
    await request('/health', { auth: false })
    expect(bearerOf(0)).toBeUndefined()
  })

  it('convierte el detail de la API en ApiError', async () => {
    fetchMock.mockResolvedValueOnce(json({ detail: 'Credenciales incorrectas' }, 401))
    await expect(request('/x', { auth: false })).rejects.toMatchObject({
      status: 401,
      detail: 'Credenciales incorrectas',
    })
  })

  it('lee el primer mensaje de un error de validación', async () => {
    fetchMock.mockResolvedValueOnce(json({ detail: [{ msg: 'campo inválido' }] }, 422))
    await expect(request('/x', { auth: false })).rejects.toMatchObject({ detail: 'campo inválido' })
  })

  it('usa status 0 cuando no hay conexión', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fallo de red'))
    const error = await request('/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })

  it('renueva la sesión tras un 401 y reintenta con el token nuevo', async () => {
    let token = 'viejo'
    setAccessTokenGetter(() => token)
    setAuthRefresher(async () => {
      token = 'nuevo'
      return token
    })
    fetchMock
      .mockResolvedValueOnce(json({ detail: 'Token inválido' }, 401))
      .mockResolvedValueOnce(json({ id: 1 }))

    await expect(request('/me')).resolves.toEqual({ id: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(bearerOf(0)).toBe('Bearer viejo')
    expect(bearerOf(1)).toBe('Bearer nuevo')
  })

  it('no reintenta más de una vez', async () => {
    const refresh = vi.fn(async () => 'otro')
    setAuthRefresher(refresh)
    fetchMock
      .mockResolvedValueOnce(json({ detail: 'Token inválido' }, 401))
      .mockResolvedValueOnce(json({ detail: 'Token inválido' }, 401))

    await expect(request('/me')).rejects.toMatchObject({ status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('no intenta renovar en rutas públicas', async () => {
    const refresh = vi.fn(async () => 'otro')
    setAuthRefresher(refresh)
    fetchMock.mockResolvedValueOnce(json({ detail: 'Credenciales incorrectas' }, 401))

    await expect(request('/auth/web/login', { auth: false })).rejects.toMatchObject({ status: 401 })
    expect(refresh).not.toHaveBeenCalled()
  })
})
