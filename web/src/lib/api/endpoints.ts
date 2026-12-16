import { request } from './client'
import type { DeviceOut, Me, PlanOut, PurchaseIn, PurchaseOut } from './types'

/**
 * Solo endpoints verificados contra el backend: /health (main.py), /me (routers/account.py),
 * /me/devices (routers/devices.py, parche B3), /plans (routers/account.py), /purchases (routers/purchases.py). Los demás se añaden al empezar cada fase,
 * después de leer su router (ver docs/WEB_API_CONTRATO.md).
 */
export const api = {
  health: (signal?: AbortSignal) => request<{ status: string }>('/health', { auth: false, signal }),
  me: (signal?: AbortSignal) => request<Me>('/me', { signal }),
  devices: (signal?: AbortSignal) => request<DeviceOut[]>('/me/devices', { signal }),
  protocols: (signal?: AbortSignal) =>
    request<{ id: string; name: string }[]>('/connection/protocols', { signal }),
  config: ({ mode, device }: { mode: string; device: string }) =>
    request<string>(`/connection/${mode}?device=${encodeURIComponent(device)}`, { text: true }),
  revokeDevice: (device: string) =>
    request<{ revoked: boolean }>(`/connection/revoke?device=${encodeURIComponent(device)}`, {
      method: 'POST',
    }),
  plans: (signal?: AbortSignal) => request<PlanOut[]>('/plans', { auth: false, signal }),
  purchases: (signal?: AbortSignal) => request<PurchaseOut[]>('/purchases', { signal }),
  createPurchase: (body: PurchaseIn) =>
    request<PurchaseOut>('/purchases', { method: 'POST', body }),
  cancelPurchase: (id: number) => request<PurchaseOut>(`/purchases/${id}`, { method: 'DELETE' }),
}
