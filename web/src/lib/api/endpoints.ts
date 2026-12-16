import { request } from './client'
import type { DeviceOut, Me } from './types'

/**
 * Solo endpoints verificados contra el backend: /health (main.py), /me (routers/account.py),
 * /me/devices (routers/devices.py, parche B3). Los demás se añaden al empezar cada fase,
 * después de leer su router (ver docs/WEB_API_CONTRATO.md).
 */
export const api = {
  health: (signal?: AbortSignal) => request<{ status: string }>('/health', { auth: false, signal }),
  me: (signal?: AbortSignal) => request<Me>('/me', { signal }),
  devices: (signal?: AbortSignal) => request<DeviceOut[]>('/me/devices', { signal }),
}
