export function parseApiDate(value?: string | null): Date | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)
  const normalized = hasZone ? trimmed : `${trimmed}Z`
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDateShort(value?: string | null): string {
  const d = parseApiDate(value)
  if (!d) return '—'
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
  }).format(d)
}

export function formatDateTime(value?: string | null): string {
  const d = parseApiDate(value)
  if (!d) return '—'
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

export function formatGbValue(gb?: number | null): string {
  if (gb === null || gb === undefined || Number.isNaN(gb)) return '—'
  if (gb >= 100) return gb.toFixed(0)
  if (gb >= 10) return gb.toFixed(1)
  return gb.toFixed(2)
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let val = bytes
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx += 1
  }
  const decimals = idx >= 3 ? 2 : idx >= 2 ? 1 : 0
  return `${val.toFixed(decimals)} ${units[idx]}`
}

export function formatCup(cup: number): string {
  return `${new Intl.NumberFormat('es').format(cup)} CUP`
}

export function formatDayLabel(dayIso: string): string {
  const parts = dayIso.split('-')
  if (parts.length !== 3) return dayIso
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])))
  if (Number.isNaN(d.getTime())) return dayIso
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(d)
}
