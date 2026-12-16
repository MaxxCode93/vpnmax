import { describe, expect, it } from 'vitest'
import { daysLeft, formatCup, formatGb, formatGbValue, parseApiDate, usagePercent } from './format'

describe('formatGb y formatCup', () => {
  it('usa coma decimal y la unidad', () => {
    expect(formatGb(1.5)).toBe('1,5 GB')
    expect(formatGb(20)).toBe('20 GB')
    expect(formatCup(500)).toBe('500 CUP')
    expect(formatGbValue(7.4)).toBe('7,4')
  })
})

describe('parseApiDate', () => {
  it('trata las fechas sin zona como UTC', () => {
    expect(parseApiDate('2026-12-15T10:00:00').getTime()).toBe(Date.UTC(2026, 11, 15, 10))
  })
  it('respeta la zona cuando viene', () => {
    expect(parseApiDate('2026-12-15T10:00:00Z').getTime()).toBe(Date.UTC(2026, 11, 15, 10))
    expect(parseApiDate('2026-12-15T10:00:00+02:00').getTime()).toBe(Date.UTC(2026, 11, 15, 8))
  })
})

describe('daysLeft', () => {
  const now = new Date(Date.UTC(2026, 11, 15))
  it('cuenta días completos', () => {
    expect(daysLeft('2026-12-20T00:00:00', now)).toBe(5)
  })
  it('redondea hacia arriba', () => {
    expect(daysLeft('2026-12-16T12:00:00', now)).toBe(2)
  })
  it('no baja de cero', () => {
    expect(daysLeft('2026-12-01T00:00:00', now)).toBe(0)
  })
})

describe('usagePercent', () => {
  it('calcula y limita el porcentaje', () => {
    expect(usagePercent(5, 20)).toBe(25)
    expect(usagePercent(30, 20)).toBe(100)
  })
  it('devuelve null sin cuota', () => {
    expect(usagePercent(5, null)).toBeNull()
    expect(usagePercent(5, 0)).toBeNull()
  })
})
