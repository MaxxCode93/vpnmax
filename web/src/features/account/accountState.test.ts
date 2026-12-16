import { describe, expect, it } from 'vitest'
import type { Me } from '@/lib/api/types'
import { deriveAccountState, describeDaysLeft, gaugeClass, platformLabel } from './accountState'

const now = new Date(Date.UTC(2026, 11, 15))

const base: Me = {
  id: 1,
  email: 'ana@correo.cu',
  plan: 'Plan 20 GB',
  expires_at: '2027-01-14T00:00:00Z',
  traffic_gb: 20,
  used_gb: 5,
  remaining_gb: 15,
  unlimited: false,
  max_devices: 2,
  devices_used: 1,
  pending_purchase: null,
  started_at: '2026-12-15T00:00:00Z',
  days_total: 30,
  days_left: 30,
  expired_plan: null,
  expired_at: null,
}

describe('deriveAccountState', () => {
  it('sin plan', () => {
    const s = deriveAccountState({ ...base, plan: null, expires_at: null, traffic_gb: null }, now)
    expect(s.state).toBe('none')
    expect(s.tone).toBe('idle')
  })

  it('plan vencido se distingue de nunca tuvo plan', () => {
    const s = deriveAccountState(
      {
        ...base,
        plan: null,
        expires_at: null,
        traffic_gb: null,
        remaining_gb: null,
        used_gb: null,
        max_devices: null,
        devices_used: 0,
        started_at: null,
        days_total: null,
        days_left: null,
        expired_plan: 'Plan 20 GB',
        expired_at: '2026-12-01T00:00:00Z',
      },
      now,
    )
    expect(s.state).toBe('expired')
    expect(s.tone).toBe('warn')
    expect(s.label).toBe('Plan vencido')
  })

  it('plan activo con consumo y días', () => {
    const s = deriveAccountState(base, now)
    expect(s.state).toBe('active')
    expect(s.tone).toBe('ok')
    expect(s.percentUsed).toBe(25)
    expect(s.daysLeft).toBe(30)
  })

  it('ilimitado, sin cuota ni vencimiento', () => {
    const s = deriveAccountState(
      { ...base, unlimited: true, traffic_gb: null, remaining_gb: null, expires_at: null },
      now,
    )
    expect(s.state).toBe('unlimited')
    expect(s.percentUsed).toBeNull()
    expect(s.daysLeft).toBeNull()
  })

  it('sin saldo gana sobre vence pronto', () => {
    const s = deriveAccountState(
      { ...base, used_gb: 20, remaining_gb: 0, expires_at: '2026-12-16T00:00:00Z' },
      now,
    )
    expect(s.state).toBe('exhausted')
    expect(s.tone).toBe('bad')
    expect(s.percentUsed).toBe(100)
  })

  it('vence pronto con 3 días o menos', () => {
    expect(deriveAccountState({ ...base, expires_at: '2026-12-18T00:00:00Z' }, now).state).toBe('expiring')
    expect(deriveAccountState({ ...base, expires_at: '2026-12-19T00:00:00Z' }, now).state).toBe('active')
  })
})

describe('textos y colores', () => {
  it('describeDaysLeft', () => {
    expect(describeDaysLeft(0)).toBe('Vence en 24 horas o menos')
    expect(describeDaysLeft(1)).toBe('Vence en 24 horas o menos')
    expect(describeDaysLeft(5)).toBe('Faltan 5 días')
  })
  it('gaugeClass cambia en 85 % y 100 %', () => {
    expect(gaugeClass(10)).toBe('bg-signal')
    expect(gaugeClass(85)).toBe('bg-amber')
    expect(gaugeClass(100)).toBe('bg-coral')
  })
  it('platformLabel', () => {
    expect(platformLabel('android')).toBe('Android')
    expect(platformLabel('ios')).toBe('iOS')
    expect(platformLabel('otro')).toBe('Otro')
  })
})
