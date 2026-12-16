import type { PlanOut, PurchaseStatus } from '@/lib/api/types'
import { formatGb } from '@/lib/format'

export const statusLabels: Record<PurchaseStatus, string> = {
  pending: 'Pendiente',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  cancelled: 'Cancelada',
}

/** Del más barato al más caro, sin modificar la lista original. */
export function sortPlans(plans: PlanOut[]): PlanOut[] {
  return [...plans].sort((a, b) => a.price_cup - b.price_cup || a.days - b.days)
}

/** "50 GB · 30 días · 2 dispositivos". traffic_gb = 0 significa sin límite de tráfico. */
export function describePlan(plan: PlanOut): string {
  return [
    plan.traffic_gb === 0 ? 'Tráfico sin límite' : formatGb(plan.traffic_gb),
    plan.days === 1 ? '1 día' : `${plan.days} días`,
    plan.max_devices === 1 ? '1 dispositivo' : `${plan.max_devices} dispositivos`,
  ].join(' · ')
}
