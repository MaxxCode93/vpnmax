import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Mail,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  User as UserIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  confirmPasswordChange,
  requestPasswordChangeCode,
  revokeDevice,
} from '../../lib/api/client'
import { formatApiError, PUBLIC_SERVER_NAME } from '../../lib/api/errors'
import type { DeviceOut, Me, PurchaseOut } from '../../lib/api/types'
import { formatDateShort, formatDateTime, formatGbValue } from '../../lib/format'
import { StatusDot } from '../ui/BrandMark'

export function CuentaView({
  me,
  devices,
  devicesLoading,
  purchases,
  onRefreshAll,
  onLogout,
  onOpenAbout,
  onOpenAdmin,
}: {
  me: Me
  devices: DeviceOut[]
  devicesLoading: boolean
  purchases: PurchaseOut[]
  onRefreshAll: () => Promise<void>
  onLogout: () => Promise<void>
  onOpenAbout: () => void
  onOpenAdmin?: () => void
}) {
  const [confirmDevice, setConfirmDevice] = useState<string | null>(null)
  const [revokingName, setRevokingName] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  // Password change with email verification (persisted across F5 in sessionStorage)
  const pwStorageKey = `vpnmax_pw_otp_${me.id}`
  const [pwStep, setPwStep] = useState<'idle' | 'verify'>(() => {
    try {
      const raw = sessionStorage.getItem(`vpnmax_pw_otp_${me.id}`)
      if (!raw) return 'idle'
      const parsed = JSON.parse(raw) as { expiresAt?: number }
      if (parsed.expiresAt && parsed.expiresAt > Date.now()) return 'verify'
      sessionStorage.removeItem(`vpnmax_pw_otp_${me.id}`)
    } catch {
      // ignore storage errors
    }
    return 'idle'
  })
  const [sendingCode, setSendingCode] = useState(false)
  const [cooldown, setCooldown] = useState(() => {
    try {
      const raw = sessionStorage.getItem(`vpnmax_pw_otp_${me.id}`)
      if (!raw) return 0
      const parsed = JSON.parse(raw) as { cooldownUntil?: number }
      if (parsed.cooldownUntil && parsed.cooldownUntil > Date.now()) {
        return Math.ceil((parsed.cooldownUntil - Date.now()) / 1000)
      }
    } catch {
      // ignore
    }
    return 0
  })
  const [code, setCode] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [savingPw, setSavingPw] = useState(false)
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwSuccess, setPwSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const activeDevices = devices.filter((d) => !d.revoked_at)
  const revokedDevices = devices.filter((d) => Boolean(d.revoked_at))
  const approvedPurchases = purchases.filter((p) => p.status === 'approved').length
  const pendingPurchases = purchases.filter((p) => p.status === 'pending').length

  const maxDevices = me.max_devices ?? null
  const deviceSlotRatio =
    maxDevices && maxDevices > 0
      ? Math.min(100, Math.round((activeDevices.length / maxDevices) * 100))
      : 0

  const planLabel = me.unlimited
    ? 'Acceso ilimitado'
    : me.plan ?? (me.expired_plan ? `Vencido (${me.expired_plan})` : 'Sin plan')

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

  const handleRequestCode = async () => {
    setPwError(null)
    setPwSuccess(null)
    setSendingCode(true)
    try {
      await requestPasswordChangeCode()
      setPwStep('verify')
      setCooldown(60)
      try {
        sessionStorage.setItem(
          pwStorageKey,
          JSON.stringify({
            expiresAt: Date.now() + 15 * 60 * 1000,
            cooldownUntil: Date.now() + 60 * 1000,
          }),
        )
      } catch {
        // ignore
      }
    } catch (err) {
      setPwError(formatApiError(err))
    } finally {
      setSendingCode(false)
    }
  }

  const handleConfirmPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwError(null)
    setPwSuccess(null)

    if (code.trim().length < 6) {
      setPwError('Introduce el código de 6 dígitos enviado a tu correo.')
      return
    }
    if (newPassword.length < 8) {
      setPwError('La nueva contraseña debe tener al menos 8 caracteres.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPwError('Las contraseñas nuevas no coinciden.')
      return
    }

    setSavingPw(true)
    try {
      await confirmPasswordChange({
        current_password: currentPassword,
        code: code.trim(),
        new_password: newPassword,
      })
      setPwSuccess('Contraseña actualizada. Te enviamos un correo de confirmación.')
      try {
        sessionStorage.removeItem(pwStorageKey)
      } catch {
        // ignore
      }
      setPwStep('idle')
      setCode('')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setPwError(formatApiError(err))
    } finally {
      setSavingPw(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Column: Account Identity, Summary & Security */}
      <section className="lg:col-span-5 space-y-4">
        {/* Identity & Meaningful Summary */}
        <div className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#242933] bg-[#07080A] text-[#B6F23B]">
                <UserIcon className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <StatusDot tone={me.unlimited ? 'ice' : me.plan ? 'ok' : 'idle'} live={Boolean(me.plan || me.unlimited)} />
                  <p className="text-[11px] font-semibold text-[#9097A6]">Cuenta autenticada</p>
                </div>
                <p className="font-mono text-sm font-bold text-[#F4F6F8] truncate mt-0.5">
                  {me.email}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-lg border border-[#242933] bg-[#07080A] px-2.5 py-1 font-mono text-[11px] text-[#8FD3FF]">
              #{me.id}
            </span>
          </div>

          {/* 2x2 Key Account Stats */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 px-3.5 py-2.5">
              <p className="text-[11px] text-[#9097A6]">Suscripción</p>
              <p className="mt-0.5 text-xs font-bold text-[#F4F6F8] truncate">{planLabel}</p>
            </div>
            <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 px-3.5 py-2.5">
              <p className="text-[11px] text-[#9097A6]">Consumo</p>
              <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[#F4F6F8]">
                {me.unlimited
                  ? `${formatGbValue(me.used_gb)} GB / ∞`
                  : me.traffic_gb
                    ? `${formatGbValue(me.used_gb)} / ${me.traffic_gb} GB`
                    : '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 px-3.5 py-2.5">
              <p className="text-[11px] text-[#9097A6]">Miembro desde</p>
              <p className="mt-0.5 font-mono text-xs font-bold text-[#F4F6F8]">
                {formatDateShort(me.created_at)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 px-3.5 py-2.5">
              <p className="text-[11px] text-[#9097A6]">Último acceso</p>
              <p className="mt-0.5 font-mono text-xs font-bold text-[#F4F6F8] truncate">
                {me.last_login ? formatDateTime(me.last_login) : 'Sesión actual'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1A1E26] pt-3 text-[11px] text-[#9097A6]">
            <span>
              Nodo: <span className="font-mono text-[#8FD3FF]">{PUBLIC_SERVER_NAME}</span>
            </span>
            <span className="font-mono tabular-nums">
              {approvedPurchases} {approvedPurchases === 1 ? 'compra aprobada' : 'compras aprobadas'}
              {pendingPurchases > 0 ? ` · ${pendingPurchases} pendiente` : ''}
            </span>
          </div>

          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#FFB547]/45 bg-[#FFB547]/10 py-2 text-xs font-bold text-[#FFB547] hover:bg-[#FFB547]/18 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
              Abrir panel de administración
            </button>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogoutClick()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#FF6A55]/40 bg-[#FF6A55]/10 py-2 text-xs font-bold text-[#FF6A55] hover:bg-[#FF6A55]/18 cursor-pointer"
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
              className="rounded-xl border border-[#242933] bg-[#07080A] px-4 py-2 text-xs font-semibold text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
            >
              Acerca de
            </button>
          </div>
        </div>

        {/* Security Card: Password Change with Email Verification */}
        <div className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#B6F23B]" />
              <h2 className="text-sm font-extrabold text-[#F4F6F8]">Seguridad y contraseña</h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#242933] bg-[#07080A] px-2 py-0.5 font-mono text-[10px] text-[#8FD3FF]">
              <Mail className="h-3 w-3" />
              Verificación OTP
            </span>
          </div>

          {pwError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FF6A55]/50 bg-[#FF6A55]/10 px-3 py-2 text-xs text-[#F4F6F8]"
            >
              <AlertCircle className="h-4 w-4 text-[#FF6A55] shrink-0 mt-0.5" />
              <span>{pwError}</span>
            </div>
          )}

          {pwSuccess && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-[#B6F23B]/45 bg-[#B6F23B]/10 px-3 py-2 text-xs text-[#F4F6F8]"
            >
              <CheckCircle2 className="h-4 w-4 text-[#B6F23B] shrink-0 mt-0.5" />
              <span>{pwSuccess}</span>
            </div>
          )}

          {pwStep === 'idle' ? (
            <div className="space-y-3">
              <p className="text-xs text-[#9097A6] leading-relaxed">
                Para cambiar tu clave enviaremos un código de 6 dígitos a{' '}
                <span className="font-mono text-[#F4F6F8]">{me.email}</span>.
              </p>
              <button
                type="button"
                disabled={sendingCode}
                onClick={() => void handleRequestCode()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#B6F23B] py-2.5 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-60"
              >
                {sendingCode ? (
                  <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {sendingCode ? 'Enviando código…' : 'Enviar código de verificación'}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleConfirmPassword(e)} className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] text-[#8FD3FF]">
                <span>Código enviado a {me.email}</span>
                <button
                  type="button"
                  disabled={sendingCode || cooldown > 0}
                  onClick={() => void handleRequestCode()}
                  className="font-mono font-semibold hover:underline disabled:text-[#5D6575] disabled:no-underline cursor-pointer"
                >
                  {cooldown > 0 ? `Reenviar (${cooldown}s)` : 'Reenviar código'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                    Código (6 dígitos)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 font-mono text-xs tracking-widest text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                    Contraseña actual
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Tu clave actual"
                    className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                    Nueva contraseña
                  </label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mín. 8 caracteres"
                    className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                    Confirmar nueva clave
                  </label>
                  <div className="relative">
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite la clave"
                      className="w-full rounded-xl border border-[#242933] bg-[#07080A] pl-3 pr-9 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      aria-label={showPasswords ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5D6575] hover:text-[#F4F6F8] cursor-pointer"
                    >
                      {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingPw}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] py-2 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-60"
                >
                  {savingPw && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />}
                  {savingPw ? 'Actualizando…' : 'Actualizar contraseña'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      sessionStorage.removeItem(pwStorageKey)
                    } catch {
                      // ignore
                    }
                    setPwStep('idle')
                    setPwError(null)
                  }}
                  className="rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-semibold text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Right Column: Devices Management (GET /me/devices & POST /connection/revoke) */}
      <section className="lg:col-span-7 rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-[#1A1E26]">
          <div>
            <h2 className="text-base font-extrabold">Dispositivos registrados</h2>
            <p className="text-xs text-[#9097A6] mt-0.5">
              Activos: {activeDevices.length}
              {maxDevices ? ` de ${maxDevices}` : ''} · Revocar libera el cupo al instante
            </p>
          </div>
          {maxDevices && maxDevices > 0 && (
            <span className="font-mono text-xs font-bold text-[#8FD3FF] tabular-nums">
              {deviceSlotRatio}% usado
            </span>
          )}
        </div>

        {maxDevices && maxDevices > 0 && (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#1A1E26]">
            <div
              className="h-full rounded-full bg-[#B6F23B] transition-all"
              style={{ width: `${deviceSlotRatio}%` }}
            />
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-3.5 flex items-start gap-2.5 rounded-2xl border border-[#FF6A55]/50 bg-[#FF6A55]/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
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
          <div className="mt-4 rounded-2xl border border-dashed border-[#242933] bg-[#07080A]/60 p-5 text-center">
            <p className="text-xs text-[#9097A6] leading-relaxed">
              No tienes dispositivos activos. Inicia sesión desde la app{' '}
              <span className="font-semibold text-[#F4F6F8]">VPN Max</span> en Android para vincular tu equipo automáticamente.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {activeDevices.map((dev) => {
              const confirming = confirmDevice === dev.name
              const busy = revokingName === dev.name
              return (
                <div
                  key={dev.name}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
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
          <details className="mt-3 border-t border-[#1A1E26] pt-3">
            <summary className="flex items-center justify-between text-xs font-semibold text-[#5D6575] hover:text-[#9097A6] cursor-pointer list-none">
              <span>Dispositivos revocados ({revokedDevices.length})</span>
              <ChevronDown className="h-4 w-4" />
            </summary>
            <div className="mt-2 divide-y divide-[#1A1E26]">
              {revokedDevices.map((dev) => (
                <div
                  key={`${dev.name}-${dev.revoked_at}`}
                  className="flex items-center justify-between py-2 text-xs text-[#5D6575]"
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
