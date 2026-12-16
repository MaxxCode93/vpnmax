import {
  ArrowUpRight,
  Clock,
  Laptop,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import type { DeviceOut, Me, UsageDayOut } from '../../lib/api/types'
import { formatDateShort, formatGbValue } from '../../lib/format'
import { StatusDot, type Tone } from '../ui/BrandMark'
import { DataRing } from '../ui/DataRing'
import { LatencySonar, type useHealthSonar } from '../ui/LatencySonar'
import { UsageChart } from '../ui/UsageChart'

export type DashboardTab = 'estado' | 'planes' | 'conectar' | 'cuenta' | 'admin'

function derivePlanState(me: Me): {
  label: string
  tone: Tone
  ringColor: string
  fraction: number
} {
  if (me.unlimited) {
    return {
      label: 'Ilimitado',
      tone: 'ice',
      ringColor: '#8FD3FF',
      fraction: 1,
    }
  }
  if (!me.plan) {
    return {
      label: me.expired_plan ? 'Plan vencido' : 'Sin plan activo',
      tone: me.expired_plan ? 'warn' : 'idle',
      ringColor: '#5D6575',
      fraction: 0,
    }
  }
  const total = me.traffic_gb ?? 0
  const remaining = me.remaining_gb ?? 0
  if (remaining <= 0) {
    return {
      label: 'Sin saldo',
      tone: 'bad',
      ringColor: '#FF6A55',
      fraction: 0,
    }
  }
  const fraction = total > 0 ? Math.min(1, Math.max(0, remaining / total)) : 0
  if ((me.days_left !== null && me.days_left !== undefined && me.days_left <= 3) || fraction <= 0.15) {
    return {
      label: 'Vence pronto',
      tone: 'warn',
      ringColor: '#FFB547',
      fraction,
    }
  }
  return {
    label: 'Plan activo',
    tone: 'ok',
    ringColor: '#B6F23B',
    fraction,
  }
}

export function EstadoView({
  me,
  usage,
  usageLoading,
  devices,
  sonar,
  onNavigate,
}: {
  me: Me
  usage: UsageDayOut[]
  usageLoading: boolean
  devices: DeviceOut[]
  sonar: ReturnType<typeof useHealthSonar>
  onNavigate: (tab: DashboardTab) => void
}) {
  const planState = derivePlanState(me)
  const activeDevices = devices.filter((d) => !d.revoked_at)

  const cyclePercent =
    me.days_total && me.days_total > 0 && me.days_left !== null && me.days_left !== undefined
      ? Math.min(100, Math.max(4, Math.round(((me.days_total - me.days_left) / me.days_total) * 100)))
      : 0

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Left Hero: Interactive Latency Sonar + Node & Cycle Readiness */}
      <section className="lg:col-span-5 flex flex-col justify-between rounded-3xl border border-[#242933] bg-[#101215]/92 p-6 gap-5">
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#9097A6]">Sonar de latencia en vivo</span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4F6F8]">
              <StatusDot
                tone={sonar.ok === true ? 'ok' : sonar.ok === false ? 'bad' : 'ice'}
                live={sonar.ok === true}
              />
              {sonar.ok === true ? 'En línea' : sonar.ok === false ? 'Sin enlace' : 'Midiendo'}
            </span>
          </div>

          <LatencySonar sonar={sonar} size={188} />
        </div>

        {/* Extra creative module: Cycle & Quick Setup Readiness */}
        <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#F4F6F8]">
              {me.plan ? (
                <ShieldCheck className="h-4 w-4 text-[#B6F23B]" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-[#FFB547]" />
              )}
              {me.plan ? 'Listo para generar perfiles' : 'Requiere plan activo'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(me.plan ? 'conectar' : 'planes')}
              className="inline-flex items-center gap-1 font-bold text-[#B6F23B] hover:underline cursor-pointer"
            >
              {me.plan ? 'Ir a Conectar' : 'Ver planes'}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {me.plan && !me.unlimited && me.days_total ? (
            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#9097A6] tabular-nums">
                <span>Inicio {formatDateShort(me.started_at)}</span>
                <span>
                  {me.days_left ?? 0} de {me.days_total} días restantes
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1A1E26]">
                <div
                  className="h-full rounded-full bg-[#8FD3FF] transition-all"
                  style={{ width: `${cyclePercent}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#9097A6]">
              {me.unlimited
                ? 'Tu cuenta tiene acceso ilimitado sin fecha de vencimiento.'
                : me.expired_plan
                  ? `Tu plan anterior (${me.expired_plan}) venció el ${formatDateShort(me.expired_at)}.`
                  : 'Solicita un plan en CUP para obtener tu configuración QR o .conf.'}
            </p>
          )}
        </div>
      </section>

      {/* Right Column: Quota DataRing + Pending Notice + Daily Usage + Devices */}
      <div className="lg:col-span-7 flex flex-col gap-4">
        {/* Pending purchase amber strip if active */}
        {me.pending_purchase && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#242933] border-l-4 border-l-[#FFB547] bg-[#101215] px-5 py-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <Clock className="h-4 w-4 text-[#FFB547] shrink-0" />
              <div className="text-xs">
                <p className="font-bold text-[#F4F6F8]">
                  Solicitud pendiente: {me.pending_purchase.plan}
                </p>
                <p className="text-[#9097A6]">
                  Enviada el {formatDateShort(me.pending_purchase.created_at)} · Esperando aprobación
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('planes')}
              className="text-xs font-bold text-[#FFB547] hover:underline cursor-pointer"
            >
              Gestionar
            </button>
          </div>
        )}

        {/* Quota Ring Card */}
        <div className="flex flex-col sm:flex-row items-center gap-6 rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 sm:p-6">
          <DataRing fraction={planState.fraction} size={122} toneColor={planState.ringColor}>
            {me.unlimited ? (
              <>
                <span className="font-mono text-3xl font-black text-[#8FD3FF]">∞</span>
                <span className="text-[11px] font-semibold text-[#9097A6]">Ilimitado</span>
              </>
            ) : (
              <>
                <span className="font-mono text-2xl font-black tabular-nums text-[#F4F6F8]">
                  {formatGbValue(me.remaining_gb)}
                </span>
                <span className="text-[11px] font-semibold text-[#9097A6]">GB libres</span>
              </>
            )}
          </DataRing>

          <div className="w-full flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2">
                <StatusDot tone={planState.tone} />
                <span className="text-xs font-bold text-[#F4F6F8]">{planState.label}</span>
              </div>
              <span className="font-mono text-xs font-bold text-[#8FD3FF]">
                {me.plan ?? (me.expired_plan ? `Ex: ${me.expired_plan}` : 'Sin plan')}
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-3 border-t border-[#1A1E26] pt-3.5">
              <div>
                <p className="text-[11px] text-[#9097A6]">Usado</p>
                <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                  {me.used_gb !== null && me.used_gb !== undefined ? `${formatGbValue(me.used_gb)} GB` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#9097A6]">Vence</p>
                <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                  {me.unlimited
                    ? 'No vence'
                    : me.days_left !== null && me.days_left !== undefined
                      ? `${me.days_left} días`
                      : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#9097A6]">Dispositivos</p>
                <p className="font-mono text-sm font-bold tabular-nums mt-0.5">
                  {me.devices_used ?? 0} de {me.max_devices ?? '—'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1A1E26] pt-3 text-xs">
              <span className="text-[#9097A6]">
                {me.traffic_gb && !me.unlimited
                  ? `Cuota acumulada: ${me.traffic_gb} GB`
                  : me.unlimited
                    ? 'Uso sin límite de cuota'
                    : 'Elige un plan para empezar'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('planes')}
                className="font-bold text-[#B6F23B] hover:underline cursor-pointer"
              >
                {me.plan ? 'Sumar GB / renovar' : 'Elegir plan'}
              </button>
            </div>
          </div>
        </div>

        {/* Daily Usage Chart + Quick Devices/QR Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
          <UsageChart data={usage} loading={usageLoading} />

          <div className="flex flex-col justify-between rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#9097A6]">Dispositivos y QR</span>
                <span className="font-mono text-xs font-bold text-[#8FD3FF] tabular-nums">
                  {activeDevices.length} activos
                </span>
              </div>

              {activeDevices.length === 0 ? (
                <p className="mt-3 text-xs text-[#9097A6] leading-relaxed">
                  Aún no has generado claves de dispositivo. Crea una configuración para obtener tu QR o archivo <span className="font-mono text-[#F4F6F8]">.conf</span>.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {activeDevices.slice(0, 2).map((dev) => (
                    <div
                      key={dev.name}
                      className="flex items-center justify-between rounded-xl border border-[#1A1E26] bg-[#07080A] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {dev.platform === 'android' ? (
                          <Smartphone className="h-3.5 w-3.5 text-[#B6F23B] shrink-0" />
                        ) : (
                          <Laptop className="h-3.5 w-3.5 text-[#8FD3FF] shrink-0" />
                        )}
                        <span className="font-semibold truncate">{dev.name}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#9097A6] tabular-nums">
                        {dev.wg_ip ?? 'Sin IP'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('conectar')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] py-2.5 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                Generar QR
              </button>
              <button
                type="button"
                onClick={() => onNavigate('cuenta')}
                className="inline-flex items-center justify-center rounded-xl border border-[#242933] bg-[#07080A] py-2.5 text-xs font-semibold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
              >
                Dispositivos
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
