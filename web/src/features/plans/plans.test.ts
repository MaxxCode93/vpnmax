import { describe, expect, it } from 'vitest'
import { describePlan, sortPlans } from './plans'

const plan = { id: 1, name: 'Mes', days: 30, traffic_gb: 50, max_devices: 2, price_cup: 500 }

describe('planes', () => {
  it('ordena por precio sin modificar el original', () => {
    const list = [plan, { ...plan, id: 2, price_cup: 100 }]
    expect(sortPlans(list).map((p) => p.id)).toEqual([2, 1])
    expect(list[0]?.id).toBe(1)
  })

  it('describe cuota, días y dispositivos', () => {
    expect(describePlan(plan)).toBe('50 GB · 30 días · 2 dispositivos')
    expect(describePlan({ ...plan, traffic_gb: 0, days: 1, max_devices: 1 })).toBe(
      'Tráfico sin límite · 1 día · 1 dispositivo',
    )
  })
})
