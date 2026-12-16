const gb = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const int = new Intl.NumberFormat('es-ES')

/** Solo el número ("7,4"), para mostrarlo grande con la unidad aparte. */
export function formatGbValue(value: number): string {
  return gb.format(value)
}

export function formatGb(value: number): string {
  return `${formatGbValue(value)} GB`
}

export function formatCup(value: number): string {
  return `${int.format(value)} CUP`
}

/**
 * La API guarda fechas en UTC y puede enviarlas sin zona (datetime.utcnow().isoformat()).
 * JavaScript leería esas cadenas como hora local, así que se fuerza UTC cuando falta la zona.
 */
export function parseApiDate(iso: string): Date {
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(iso)
  return new Date(hasZone ? iso : `${iso}Z`)
}

export function formatDate(iso: string): string {
  return parseApiDate(iso).toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/** Días que faltan hasta el vencimiento, redondeando hacia arriba. Nunca negativo. */
export function daysLeft(expiresAt: string, now: Date = new Date()): number {
  const ms = parseApiDate(expiresAt).getTime() - now.getTime()
  return Math.max(0, Math.ceil(ms / 86_400_000))
}

/** Porcentaje usado entre 0 y 100, o null si no hay cuota (ilimitado o sin dato). */
export function usagePercent(used: number, total: number | null): number | null {
  if (total === null || total <= 0) return null
  return Math.min(100, Math.max(0, (used / total) * 100))
}
