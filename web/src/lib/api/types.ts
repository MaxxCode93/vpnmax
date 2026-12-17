export interface Credentials {
  email: string
  password: string
}

export interface WebSession {
  access: string
  expires_in: number
}

export interface PlanOut {
  id: number
  name: string
  days: number
  /** 0 = ilimitado */
  traffic_gb: number
  max_devices: number
  price_cup: number
}

export interface PurchaseIn {
  plan_id: number
  contact?: string | null
  note?: string | null
}

export type PurchaseStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface PurchaseOut {
  id: number
  plan_id: number
  plan: string
  price_cup: number
  status: PurchaseStatus
  created_at: string
  resolved_at?: string | null
  admin_note?: string | null
}

export interface Me {
  id: number
  email: string
  is_admin?: boolean
  plan?: string | null
  expires_at?: string | null
  traffic_gb?: number | null
  used_gb?: number | null
  remaining_gb?: number | null
  unlimited: boolean
  max_devices?: number | null
  devices_used?: number | null
  pending_purchase?: PurchaseOut | null
  started_at?: string | null
  days_total?: number | null
  days_left?: number | null
  expired_plan?: string | null
  expired_at?: string | null
  created_at?: string | null
  last_login?: string | null
}

export interface UsageDayOut {
  /** YYYY-MM-DD (UTC) */
  day: string
  bytes: number
}

export interface DeviceOut {
  name: string
  platform: string
  wg_ip?: string | null
  created_at: string
  revoked_at?: string | null
}

export type ProtocolId = 'amneziawg' | 'wireguard' | 'ikev2'

export interface ProtocolOption {
  id: ProtocolId
  name: string
}

export interface HealthProbeResult {
  ok: boolean
  latencyMs: number | null
  timestamp: number
  error?: string
}

export interface PasswordChangeRequestOut {
  sent: boolean
  email: string
  expires_in_minutes: number
}

export interface PasswordChangeConfirmIn {
  current_password: string
  code: string
  new_password: string
}
