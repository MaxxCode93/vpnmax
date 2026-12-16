import type { Tone } from '@/components/ui/StatusDot'
import type { Me } from '@/lib/api/types'
import { daysLeft, usagePercent } from '@/lib/format'

export type PlanState = 'none' | 'expired' | 'unlimited' | 'exhausted' | 'expiring' | 'active'

export interface AccountState {
  state: PlanState
  tone: Tone
  label: string
  /** Días hasta el vencimiento; null si no aplica (sin plan o ilimitado). */
  daysLeft: number | null
  /** Porcentaje de la cuota usado; null si no hay cuota. */
  percentUsed: number | null
}

/** Con este margen o menos se avisa de que el plan vence pronto. */
export const EXPIRING_DAYS = 3

/**
 * Resume el estado de la cuenta a partir de /me.
 * La API solo devuelve la suscripción activa y sin vencer; cuando no hay plan pero hubo uno,
 * /me trae `expired_plan` y `expired_at`, así que "se venció" se distingue de "nunca tuvo plan".
 */
export function deriveAccountState(me: Me, now: Date = new Date()): AccountState {
  if (me.unlimited) {
    return { state: 'unlimited', tone: 'ok', label: 'Ilimitado', daysLeft: null, percentUsed: null }
  }
  if (me.plan === null) {
    if (me.expired_plan !== null) {
      return { state: 'expired', tone: 'warn', label: 'Plan vencido', daysLeft: null, percentUsed: null }
    }
    return { state: 'none', tone: 'idle', label: 'Sin plan activo', daysLeft: null, percentUsed: null }
  }

  const days = me.expires_at ? daysLeft(me.expires_at, now) : null
  const percentUsed = me.used_gb === null ? null : usagePercent(me.used_gb, me.traffic_gb)

  if (me.remaining_gb !== null && me.remaining_gb <= 0) {
    return { state: 'exhausted', tone: 'bad', label: 'Sin saldo', daysLeft: days, percentUsed }
  }
  if (days !== null && days <= EXPIRING_DAYS) {
    return { state: 'expiring', tone: 'warn', label: 'Vence pronto', daysLeft: days, percentUsed }
  }
  return { state: 'active', tone: 'ok', label: 'Plan activo', daysLeft: days, percentUsed }
}

export function describeDaysLeft(days: number): string {
  if (days <= 1) return 'Vence en 24 horas o menos'
  return `Faltan ${days} días`
}

/** Color de la barra de consumo: lima = bien, ámbar = cerca del límite, coral = agotado. */
export function gaugeClass(percent: number): string {
  if (percent >= 100) return 'bg-coral'
  if (percent >= 85) return 'bg-amber'
  return 'bg-signal'
}

export function platformLabel(platform: string): string {
  const known: Record<string, string> = { android: 'Android', ios: 'iOS', windows: 'Windows', macos: 'macOS', linux: 'Linux' }
  const key = platform.toLowerCase()
  return known[key] ?? platform.charAt(0).toUpperCase() + platform.slice(1)
}
