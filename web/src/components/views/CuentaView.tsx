import {
  AlertCircle,
  ChevronDown,
  Laptop,
  Loader2,
  LogOut,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import { revokeDevice } from '../../lib/api/client'
import { formatApiError, PUBLIC_SERVER_NAME } from '../../lib/api/errors'
import type { DeviceOut, Me } from '../../lib/api/types'
import { formatDateShort, formatDateTime, formatGbValue } from '../../lib/format'

export function CuentaView({
  me,
  devices,
  devicesLoading,
  onRefreshAll,
  onLogout,
  onOpenAbout,
  onOpenAdmin,
}: {
  me: Me
  devices: DeviceOut[]
  devicesLoading: boolean
  onRefreshAll: () => Promise<void>
  onLogout: () => Promise<void>
  onOpenAbout: () => void
  onOpenAdmin?: () => void
}) {
  const [confirmDevice, setConfirmDevice] = useState<string | null>(null)
  const [revokingName, setRevokingName] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  const activeDevices = devices.filter((d) => !d.revoked_at)
  const revokedDevices = devices.filter((d) => Boolean(d.revoked_at))

  const handleRevoke = async (name: string) => {
    setErrorMsg(null)
    setRevokingName(name)
    try {
      await revokeDevice(name)
      setConfirmDevice(null)
      await onRefreshAll()
    } catch (err) {
      setErrorMsg(formatApiError(err))
    } finally {
      setRevokingName(null)
    }
  }

  const handleLogoutClick = async () => {
    setLoggingOut(true)
    await onLogout()
    setLoggingOut(false)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Account & Subscription Details */}
      <section className="lg:col-span-5 space-y-4">
        <div className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#9097A6]">Cuenta autenticada</p>
              <p className="mt-1 font-mono text-base font-bold text-[#F4F6F8] truncate">
                {me.email}
              </p>
            </div>
            <span className="rounded-lg border border-[#242933] bg-[#07080A] px-2.5 py-1 font-mono text-[11px] text-[#8FD3FF]">
              #{me.id}
            </span>
          </div>

          <div className="divide-y divide-[#1A1E26] border-t border-[#1A1E26] text-xs">
            <div className="flex items-center justify-between py-3">
              <span className="text-[#9097A6]">Plan actual</span>
              <span className="font-bold text-[#F4F6F8]">
                {me.plan ?? (me.unlimited ? 'Ilimitado' : me.expired_plan ? `Vencido (${me.expired_plan})` : 'Sin plan')}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-[#9097A6]">Consumo del ciclo</span>
              <span className="font-mono font-bold tabular-nums text-[#F4F6F8]">
                {me.unlimited
                  ? `${formatGbValue(me.used_gb)} GB / ∞`
                  : me.traffic_gb
                    ? `${formatGbValue(me.used_gb)} / ${me.traffic_gb} GB`
                    : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-[#9097A6]">Vencimiento</span>
              <span className="font-mono font-bold tabular-nums text-[#F4F6F8]">
                {me.unlimited ? 'No vence' : formatDateShort(me.expires_at ?? me.expired_at)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-[#9097A6]">Servidor</span>
              <span className="font-mono text-[#8FD3FF]">{PUBLIC_SERVER_NAME}</span>
            </div>
          </div>

          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#FFB547]/45 bg-[#FFB547]/10 py-2.5 text-xs font-bold text-[#FFB547] hover:bg-[#FFB547]/18 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              Abrir panel de administración
            </button>
          )}

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogoutClick()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#FF6A55]/40 bg-[#FF6A55]/10 py-2.5 text-xs font-bold text-[#FF6A55] hover:bg-[#FF6A55]/18 cursor-pointer"
            >
              {loggingOut ? (
                <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Cerrar sesión
            </button>
            <button
              type="button"
              onClick={onOpenAbout}
              className="rounded-xl border border-[#242933] bg-[#07080A] px-4 py-2.5 text-xs font-semibold text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
            >
              Acerca de
            </button>
          </div>
        </div>
      </section>

      {/* Right: Devices Management (GET /me/devices & POST /connection/revoke) */}
      <section className="lg:col-span-7 rounded-3xl border border-[#242933] bg-[#101215]/95 p-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#1A1E26]">
          <div>
            <h2 className="text-base font-extrabold">Dispositivos registrados</h2>
            <p className="text-xs text-[#9097A6] mt-0.5">
              Activos: {activeDevices.length}
              {me.max_devices ? ` de ${me.max_devices}` : ''} · Revocar libera el cupo al instante
            </p>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FF6A55]/50 bg-[#FF6A55]/10 px-3.5 py-3 text-xs text-[#F4F6F8]"
          >
            <AlertCircle className="h-4 w-4 text-[#FF6A55] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {devicesLoading ? (
          <div className="mt-4 space-y-2.5">
            <div className="h-14 animate-pulse rounded-xl bg-[#171A20]" />
            <div className="h-14 animate-pulse rounded-xl bg-[#171A20]" />
          </div>
        ) : activeDevices.length === 0 ? (
          <p className="mt-4 text-xs text-[#9097A6]">
            No tienes dispositivos activos. Ve a la pestaña <span className="text-[#F4F6F8] font-semibold">Conectar</span> para crear tu primera configuración.
          </p>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {activeDevices.map((dev) => {
              const confirming = confirmDevice === dev.name
              const busy = revokingName === dev.name
              return (
                <div
                  key={dev.name}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#242933] bg-[#07080A] text-[#8FD3FF]">
                      {dev.platform === 'android' ? (
                        <Smartphone className="h-4 w-4 text-[#B6F23B]" />
                      ) : (
                        <Laptop className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#F4F6F8] truncate">{dev.name}</p>
                      <p className="font-mono text-[11px] text-[#5D6575] tabular-nums">
                        {dev.wg_ip ?? 'Sin IP asignada'} · Creado {formatDateShort(dev.created_at)}
                      </p>
                    </div>
                  </div>

                  {confirming ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRevoke(dev.name)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#FF6A55] px-3 py-1.5 text-xs font-bold text-[#07080A] cursor-pointer disabled:opacity-60"
                      >
                        {busy && <Loader2 className="h-3 w-3 motion-safe:animate-spin" />}
                        Confirmar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDevice(null)}
                        className="rounded-xl border border-[#242933] bg-[#07080A] px-3 py-1.5 text-xs font-semibold text-[#9097A6] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDevice(dev.name)}
                      className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-xl border border-[#FF6A55]/40 px-3 py-1.5 text-xs font-semibold text-[#FF6A55] hover:bg-[#FF6A55]/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Revocar
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {revokedDevices.length > 0 && (
          <details className="mt-4 border-t border-[#1A1E26] pt-3">
            <summary className="flex items-center justify-between text-xs font-semibold text-[#5D6575] hover:text-[#9097A6] cursor-pointer list-none">
              <span>Dispositivos revocados ({revokedDevices.length})</span>
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="mt-2 divide-y divide-[#1A1E26]">
              {revokedDevices.map((dev) => (
                <div
                  key={`${dev.name}-${dev.revoked_at}`}
                  className="flex items-center justify-between py-2.5 text-xs text-[#5D6575]"
                >
                  <span>{dev.name}</span>
                  <span className="font-mono text-[11px]">
                    Revocado {formatDateTime(dev.revoked_at)}
                  </span>
                </div>
              ))}
            </div>
          </details>
        )}
      </section>
    </div>
  )
}
