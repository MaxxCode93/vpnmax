import {
  ArrowUpRight,
  Clock,
  Download,
  Infinity as InfinityIcon,
  Laptop,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { APK_DOWNLOAD_URL, fetchProtocols } from '../../lib/api/client'
import type { DeviceOut, Me, ProtocolId, ProtocolOption, UsageDayOut } from '../../lib/api/types'
import { formatDateShort, formatGbValue } from '../../lib/format'
import { AndroidEmblem, StatusDot, type Tone } from '../ui/BrandMark'
import { DataRing } from '../ui/DataRing'
import { UsageChart } from '../ui/UsageChart'

export type DashboardTab = 'estado' | 'planes' | 'cuenta' | 'admin'

const PROTOCOL_META: Record<ProtocolId, { badge: string; hint: string }> = {
  amneziawg: { badge: 'Anti-DPI', hint: 'Ofuscado · Recomendado' },
  wireguard: { badge: 'Rápido', hint: 'Túnel estándar' },
  ikev2: { badge: 'Nativo', hint: 'iOS / macOS / móvil' },
}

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
  onNavigate,
}: {
  me: Me
  usage: UsageDayOut[]
  usageLoading: boolean
  devices: DeviceOut[]
  onNavigate: (tab: DashboardTab) => void
}) {
  const [protocols, setProtocols] = useState<ProtocolOption[]>([])
  const [protocolsLoading, setProtocolsLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetchProtocols()
      .then((list) => {
        if (active) setProtocols(list)
      })
      .catch(() => {
        if (active) setProtocols([{ id: 'amneziawg', name: 'AmneziaWG' }])
      })
      .finally(() => {
        if (active) setProtocolsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const planState = derivePlanState(me)
  const activeDevices = devices.filter((d) => !d.revoked_at)
  const maxDevices = me.max_devices ?? null
  const deviceSlotRatio =
    maxDevices && maxDevices > 0
      ? Math.min(100, Math.round((activeDevices.length / maxDevices) * 100))
      : 0

  const cyclePercent =
    me.days_total && me.days_total > 0 && me.days_left !== null && me.days_left !== undefined
      ? Math.min(100, Math.max(4, Math.round(((me.days_total - me.days_left) / me.days_total) * 100)))
      : 0

  const planLabel = me.unlimited
    ? 'Acceso ilimitado'
    : me.plan ?? (me.expired_plan ? `Ex: ${me.expired_plan}` : 'Sin plan')

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Left Hero: Companion App + Server Protocols + Access Cycle */}
      <section className="lg:col-span-5 flex flex-col justify-between rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 gap-4">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#9097A6]">
              <Radio className="h-3.5 w-3.5 text-[#B6F23B]" />
              Contraparte web · VPN Max
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#242933] bg-[#07080A] px-2.5 py-1 text-[11px] font-semibold text-[#F4F6F8]">
              <StatusDot tone={me.plan || me.unlimited ? 'ok' : 'idle'} live={Boolean(me.plan || me.unlimited)} />
              {me.unlimited ? 'Acceso libre' : me.plan ? 'Cuenta habilitada' : 'Sin suscripción'}
            </span>
          </div>

          {/* Android App Companion Block */}
          <div className="relative overflow-hidden rounded-2xl border border-[#242933] bg-gradient-to-br from-[#13171D] via-[#0C0E12] to-[#07080A] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B6F23B]/25 bg-[#B6F23B]/10 text-[#B6F23B]">
                  <AndroidEmblem size={22} />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#F4F6F8]">
                    App VPN Max para Android
                  </h2>
                  <p className="text-[11px] text-[#9097A6] mt-0.5">
                    Usa esta misma cuenta para conectarte en un toque
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs text-[#9097A6] leading-relaxed">
              La app gestiona automáticamente tu túnel, la selección de protocolo y el registro del dispositivo sin configuraciones manuales.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href={APK_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23B] px-4 py-2.5 text-xs font-extrabold text-[#0B1203] hover:brightness-105 transition-all"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar APK
              </a>
              <span className="font-mono text-[11px] text-[#5D6575] px-2 truncate max-w-[200px]">
                {me.email}
              </span>
            </div>
          </div>

          {/* Active Server Protocols */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#9097A6]">
                <Wifi className="h-3.5 w-3.5 text-[#8FD3FF]" />
                Protocolos disponibles en el nodo
              </span>
              <span className="font-mono text-[11px] text-[#5D6575] tabular-nums">
                {protocolsLoading ? '…' : `${protocols.length} activos`}
              </span>
            </div>

            {protocolsLoading ? (
              <div className="space-y-2">
                <div className="h-10 animate-pulse rounded-xl bg-[#171A20]" />
                <div className="h-10 animate-pulse rounded-xl bg-[#171A20]" />
              </div>
            ) : (
              <div className="space-y-2">
                {protocols.map((proto) => {
                  const meta = PROTOCOL_META[proto.id] ?? {
                    badge: 'Activo',
                    hint: 'Disponible en la app',
                  }
                  return (
                    <div
                      key={proto.id}
                      className="flex items-center justify-between rounded-xl border border-[#1A1E26] bg-[#07080A]/85 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StatusDot tone="ok" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F4F6F8] truncate">
                            {proto.name}
                          </p>
                          <p className="text-[11px] text-[#9097A6] truncate">
                            {meta.hint}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg border border-[#242933] bg-[#101215] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#8FD3FF]">
                        {meta.badge}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Cycle / Access Readiness Footer */}
        <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#F4F6F8]">
              {me.unlimited ? (
                <InfinityIcon className="h-4 w-4 text-[#8FD3FF]" />
              ) : me.plan ? (
                <ShieldCheck className="h-4 w-4 text-[#B6F23B]" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-[#FFB547]" />
              )}
              {me.unlimited
                ? 'Suscripción ilimitada'
                : me.plan
                  ? 'Ciclo de suscripción'
                  : 'Requiere plan activo'}
            </span>
            {!me.unlimited && (
              <button
                type="button"
                onClick={() => onNavigate('planes')}
                className="inline-flex items-center gap-1 font-bold text-[#B6F23B] hover:underline cursor-pointer"
              >
                {me.plan ? 'Renovar' : 'Ver planes'}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {me.unlimited ? (
            <p className="text-xs text-[#9097A6] leading-relaxed">
              Tu cuenta cuenta con tráfico sin tope mensual y sin fecha de vencimiento.
            </p>
          ) : me.plan && me.days_total ? (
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
            <p className="text-xs text-[#9097A6] leading-relaxed">
              {me.expired_plan
                ? `Tu plan anterior (${me.expired_plan}) venció el ${formatDateShort(me.expired_at)}.`
                : 'Solicita un plan en CUP para habilitar el acceso desde la app VPN Max.'}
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
              <span className="rounded-lg border border-[#242933] bg-[#07080A] px-2.5 py-1 font-mono text-xs font-bold text-[#8FD3FF]">
                {planLabel}
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-3 border-t border-[#1A1E26] pt-3.5">
              <div>
                <p className="text-[11px] text-[#9097A6]">Consumido</p>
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
                {me.unlimited
                  ? 'Uso sin límite de cuota ni vencimiento'
                  : me.traffic_gb
                    ? `Cuota acumulada: ${me.traffic_gb} GB`
                    : 'Elige un plan para empezar'}
              </span>
              {me.unlimited ? (
                <button
                  type="button"
                  onClick={() => onNavigate('cuenta')}
                  className="font-bold text-[#8FD3FF] hover:underline cursor-pointer"
                >
                  Ver cuenta
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('planes')}
                  className="font-bold text-[#B6F23B] hover:underline cursor-pointer"
                >
                  {me.plan ? 'Sumar GB / renovar' : 'Elegir plan'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Daily Usage Chart + Devices Row (No QR / No manual config generation) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
          <UsageChart data={usage} loading={usageLoading} />

          <div className="flex flex-col justify-between rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#9097A6]">Dispositivos</span>
                <span className="font-mono text-xs font-bold text-[#8FD3FF] tabular-nums">
                  {maxDevices
                    ? `${activeDevices.length} / ${maxDevices} en uso`
                    : `${activeDevices.length} activos`}
                </span>
              </div>

              {maxDevices && maxDevices > 0 && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1A1E26]">
                  <div
                    className="h-full rounded-full bg-[#B6F23B] transition-all"
                    style={{ width: `${deviceSlotRatio}%` }}
                  />
                </div>
              )}

              {activeDevices.length === 0 ? (
                <p className="mt-3.5 text-xs text-[#9097A6] leading-relaxed">
                  Aún no hay dispositivos vinculados. Inicia sesión en la app VPN Max para registrar tu equipo automáticamente.
                </p>
              ) : (
                <div className="mt-3.5 space-y-2">
                  {activeDevices.slice(0, 3).map((dev) => (
                    <div
                      key={dev.name}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#1A1E26] bg-[#07080A] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {dev.platform === 'android' ? (
                          <Smartphone className="h-3.5 w-3.5 text-[#B6F23B] shrink-0" />
                        ) : (
                          <Laptop className="h-3.5 w-3.5 text-[#8FD3FF] shrink-0" />
                        )}
                        <span className="font-semibold truncate">{dev.name}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#9097A6] tabular-nums shrink-0">
                        {dev.wg_ip ?? formatDateShort(dev.created_at)}
                      </span>
                    </div>
                  ))}
                  {activeDevices.length > 3 && (
                    <p className="text-[11px] font-mono text-[#5D6575] text-right">
                      +{activeDevices.length - 3} más en Cuenta
                    </p>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('cuenta')}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#242933] bg-[#07080A] py-2.5 text-xs font-semibold text-[#F4F6F8] hover:border-[#3A4152] hover:text-[#B6F23B] transition-colors cursor-pointer"
            >
              Administrar dispositivos
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
