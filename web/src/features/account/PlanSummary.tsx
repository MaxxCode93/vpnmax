import { Panel } from '@/components/ui/Panel'
import { StatusDot } from '@/components/ui/StatusDot'
import type { Me } from '@/lib/api/types'
import { formatDate, formatGb, formatGbValue } from '@/lib/format'
import { deriveAccountState, describeDaysLeft } from './accountState'
import { UsageGauge } from './UsageGauge'

export function PlanSummary({ me }: { me: Me }) {
  const info = deriveAccountState(me)
  const used = me.used_gb ?? 0

  return (
    <Panel className="p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <p className="font-semibold">{me.plan ?? 'Tu plan'}</p>
        <p className="inline-flex items-center gap-2 text-sm text-muted">
          <StatusDot tone={info.tone} />
          {info.label}
        </p>
      </div>

      {info.state === 'none' && (
        <div className="mt-6">
          <p className="text-2xl font-bold tracking-tight">Aún no tienes un plan activo</p>
          <p className="mt-2 max-w-prose text-muted">
            Cuando un administrador apruebe tu compra, aquí verás tus GB y la fecha de vencimiento.
          </p>
        </div>
      )}

      {info.state === 'expired' && (
        <div className="mt-6">
          <p className="text-2xl font-bold tracking-tight">Tu plan venció</p>
          <p className="mt-2 max-w-prose text-muted">
            {me.expired_plan} terminó el {me.expired_at ? formatDate(me.expired_at) : 'la fecha prevista'}.
            Renueva con un plan para volver a conectarte.
          </p>
        </div>
      )}

      {info.state === 'unlimited' && (
        <div className="mt-6">
          <p className="text-4xl font-black tracking-tight sm:text-5xl">Ilimitado</p>
          <p className="mt-2 text-muted">Sin límite de tráfico ni fecha de vencimiento.</p>
          <p className="mt-6 text-sm text-muted">
            Has usado <span className="font-mono text-fg">{formatGb(used)}</span>
          </p>
        </div>
      )}

      {info.state !== 'none' && info.state !== 'expired' && info.state !== 'unlimited' && (
        <>
          <p className="mt-6 flex items-baseline gap-2">
            <span className="font-mono text-4xl font-semibold tabular-nums sm:text-5xl">
              {formatGbValue(me.remaining_gb ?? 0)}
            </span>
            <span className="text-xl text-muted">GB</span>
          </p>
          <p className="mt-1 text-muted">
            disponibles{me.traffic_gb !== null && <> de {formatGb(me.traffic_gb)}</>}
          </p>

          {info.percentUsed !== null && (
            <div className="mt-5">
              <UsageGauge percent={info.percentUsed} />
              <p className="mt-2 flex justify-between font-mono text-xs text-muted">
                <span>Usaste {formatGb(used)}</span>
                <span>{Math.round(info.percentUsed)} %</span>
              </p>
            </div>
          )}

          {me.expires_at && (
            <div className="mt-6 border-t border-line-soft pt-5">
              <p className="font-semibold">Vence el {formatDate(me.expires_at)}</p>
              {info.daysLeft !== null && (
                <p className="mt-1 text-sm text-muted">{describeDaysLeft(info.daysLeft)}</p>
              )}
              {me.started_at && me.days_total !== null && (
                <p className="mt-2 text-xs text-muted">
                  Ciclo iniciado el {formatDate(me.started_at)} · {me.days_total} días comprados en total
                </p>
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  )
}
