/**
 * Tipos espejo de backend/app/schemas.py (verificados contra el repo el 2026-12-15).
 * Las fechas llegan como texto ISO en UTC: usar parseApiDate() de lib/format.
 */

export interface TokenPair {
  access: string
  refresh: string
}

export type PurchaseStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface PurchaseOut {
  id: number
  plan_id: number
  plan: string
  price_cup: number
  status: PurchaseStatus
  created_at: string
  resolved_at: string | null
  admin_note: string | null
}

export interface PurchaseIn {
  plan_id: number
  contact?: string | null
  note?: string | null
}

export interface Me {
  id: number
  email: string
  plan: string | null
  expires_at: string | null
  traffic_gb: number | null
  used_gb: number | null
  remaining_gb: number | null
  unlimited: boolean
  max_devices: number | null
  devices_used: number | null
  pending_purchase: PurchaseOut | null
  /** Ciclo actual: inicio y días comprados en total (los GB y días de cada compra se SUMAN). */
  started_at: string | null
  days_total: number | null
  days_left: number | null
  /** Sin plan activo: último plan y cuándo terminó. Distingue "se venció" de "nunca tuvo plan". */
  expired_plan: string | null
  expired_at: string | null
}

export interface PlanOut {
  id: number
  name: string
  days: number
  /** 0 = sin límite de tráfico. */
  traffic_gb: number
  max_devices: number
  price_cup: number
}

/** GET /me/devices (backend: routers/devices.py, parche B3). Las claves nunca llegan a la web. */
export interface DeviceOut {
  name: string
  platform: string
  /** IP fija del dispositivo dentro del túnel. */
  wg_ip: string | null
  created_at: string
  /** Con fecha = revocado: ya no cuenta contra el límite de dispositivos. */
  revoked_at: string | null
}
