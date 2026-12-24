import { Loader2, Mail, Plus, Save, Server } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  type AdminAuditItem,
  type AdminPlanItem,
  type AdminSystemInfo,
  createAdminPlan,
  sendAdminTestMail,
  updateAdminPlan,
  updateAdminSystemSettings,
} from '../../../lib/api/admin'
import { formatApiError } from '../../../lib/api/errors'
import type { AuthStatus } from '../../../lib/api/types'
import { formatDateTime } from '../../../lib/format'
import { StatusDot } from '../../ui/BrandMark'

function EditablePlanRow({
  plan,
  onReload,
  onNotify,
}: {
  plan: AdminPlanItem
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [name, setName] = useState(plan.name)
  const [days, setDays] = useState(String(plan.days))
  const [trafficGb, setTrafficGb] = useState(String(plan.traffic_gb))
  const [maxDevices, setMaxDevices] = useState(String(plan.max_devices))
  const [priceCup, setPriceCup] = useState(String(plan.price_cup))
  const [isActive, setIsActive] = useState(plan.is_active)
  const [saving, setSaving] = useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await updateAdminPlan(plan.id, {
        name: name.trim(),
        days: Number(days) || 30,
        traffic_gb: Math.max(0, Number(trafficGb) || 0),
        max_devices: Math.max(1, Number(maxDevices) || 1),
        price_cup: Math.max(0, Number(priceCup) || 0),
        is_active: isActive,
      })
      onNotify(`Plan "${name.trim()}" guardado.`)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end rounded-2xl border border-[#242933] bg-[#07080A]/90 p-3.5 text-xs"
    >
      <div className="col-span-2 sm:col-span-3">
        <label className="block text-[10px] text-[#5D6575]">Nombre</label>
        <input
          type="text"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#242933] bg-[#101215] px-2.5 py-1.5 text-xs text-[#F4F6F8]"
        />
      </div>
      <div className="sm:col-span-1">
        <label className="block text-[10px] text-[#5D6575]">Días</label>
        <input
          type="number"
          min={1}
          max={3650}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#242933] bg-[#101215] px-2 py-1.5 font-mono text-xs text-[#F4F6F8]"
        />
      </div>
      <div className="sm:col-span-1">
        <label className="block text-[10px] text-[#5D6575]">GB (0=∞)</label>
        <input
          type="number"
          min={0}
          value={trafficGb}
          onChange={(e) => setTrafficGb(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#242933] bg-[#101215] px-2 py-1.5 font-mono text-xs text-[#F4F6F8]"
        />
      </div>
      <div className="sm:col-span-1">
        <label className="block text-[10px] text-[#5D6575]">Dispos.</label>
        <input
          type="number"
          min={1}
          max={20}
          value={maxDevices}
          onChange={(e) => setMaxDevices(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#242933] bg-[#101215] px-2 py-1.5 font-mono text-xs text-[#F4F6F8]"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="block text-[10px] text-[#5D6575]">Precio CUP</label>
        <input
          type="number"
          min={0}
          value={priceCup}
          onChange={(e) => setPriceCup(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[#242933] bg-[#101215] px-2.5 py-1.5 font-mono text-xs text-[#F4F6F8]"
        />
      </div>
      <div className="sm:col-span-2">
        <label className="block text-[10px] text-[#5D6575]">
          Estado ({plan.sales_count} ventas)
        </label>
        <select
          value={isActive ? '1' : '0'}
          onChange={(e) => setIsActive(e.target.value === '1')}
          className="mt-1 w-full rounded-xl border border-[#242933] bg-[#101215] px-2.5 py-1.5 text-xs text-[#F4F6F8]"
        >
          <option value="1">Visible</option>
          <option value="0">Oculto</option>
        </select>
      </div>
      <div className="col-span-2 sm:col-span-2">
        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] py-2 text-xs font-extrabold text-[#0B1203] cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Guardar
        </button>
      </div>
    </form>
  )
}

export function AdminPlansSection({
  plans,
  onReload,
  onNotify,
}: {
  plans: AdminPlanItem[]
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [name, setName] = useState('')
  const [days, setDays] = useState('30')
  const [trafficGb, setTrafficGb] = useState('10')
  const [maxDevices, setMaxDevices] = useState('1')
  const [priceCup, setPriceCup] = useState('0')
  const [creating, setCreating] = useState(false)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      await createAdminPlan({
        name: name.trim(),
        days: Number(days) || 30,
        traffic_gb: Math.max(0, Number(trafficGb) || 0),
        max_devices: Math.max(1, Number(maxDevices) || 1),
        price_cup: Math.max(0, Number(priceCup) || 0),
        is_active: true,
      })
      setName('')
      onNotify('Plan creado correctamente.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-3">
        <div>
          <h2 className="text-base font-extrabold">Catálogo de planes</h2>
          <p className="text-xs text-[#9097A6]">
            «0 GB» equivale a sin límite de tráfico. Ocultar un plan no afecta a quien ya lo tiene.
          </p>
        </div>

        <div className="space-y-2.5">
          {plans.map((p) => (
            <EditablePlanRow key={p.id} plan={p} onReload={onReload} onNotify={onNotify} />
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
        <h3 className="text-sm font-extrabold mb-3">Crear nuevo plan</h3>
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end text-xs"
        >
          <div className="col-span-2 sm:col-span-4">
            <label className="block text-[10px] text-[#5D6575]">Nombre</label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. 10 GB mensual"
              className="mt-1 w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] text-[#5D6575]">Días</label>
            <input
              type="number"
              min={1}
              max={3650}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 font-mono text-xs text-[#F4F6F8]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[10px] text-[#5D6575]">GB (0 = ilim.)</label>
            <input
              type="number"
              min={0}
              value={trafficGb}
              onChange={(e) => setTrafficGb(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 font-mono text-xs text-[#F4F6F8]"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[10px] text-[#5D6575]">Dispos.</label>
            <input
              type="number"
              min={1}
              max={20}
              value={maxDevices}
              onChange={(e) => setMaxDevices(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#242933] bg-[#07080A] px-2.5 py-2 font-mono text-xs text-[#F4F6F8]"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-[10px] text-[#5D6575]">CUP</label>
            <input
              type="number"
              min={0}
              value={priceCup}
              onChange={(e) => setPriceCup(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#242933] bg-[#07080A] px-2.5 py-2 font-mono text-xs text-[#F4F6F8]"
            />
          </div>
          <div className="col-span-2 sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] py-2 text-xs font-extrabold text-[#0B1203] cursor-pointer"
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Crear plan
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export function AdminAuditSection({ logs }: { logs: AdminAuditItem[] }) {
  const [filter, setFilter] = useState('')
  const needle = filter.trim().toLowerCase()
  const filtered = needle
    ? logs.filter(
        (l) =>
          l.actor.toLowerCase().includes(needle) ||
          l.action.toLowerCase().includes(needle) ||
          l.target.toLowerCase().includes(needle) ||
          l.detail.toLowerCase().includes(needle),
      )
    : logs

  return (
    <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1A1E26]">
        <div>
          <h2 className="text-base font-extrabold">Registro de actividad</h2>
          <p className="text-xs text-[#9097A6]">Últimas 200 acciones administrativas y de clientes</p>
        </div>
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filtrar acción o usuario…"
          className="rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575]"
        />
      </div>

      {filtered.length === 0 ? (
        <p className="text-xs text-[#9097A6]">Sin registros que coincidan.</p>
      ) : (
        <div className="divide-y divide-[#1A1E26] max-h-[540px] overflow-y-auto pr-1">
          {filtered.map((l) => (
            <div
              key={l.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 text-xs"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-[#242933] bg-[#07080A] px-2 py-0.5 font-bold text-[#F4F6F8]">
                    {l.action}
                  </span>
                  <span className="font-mono text-[#8FD3FF]">{l.target || '—'}</span>
                  {l.detail && <span className="text-[#9097A6]">{l.detail}</span>}
                </div>
                <p className="mt-1 font-mono text-[11px] text-[#5D6575]">Por {l.actor}</p>
              </div>
              <span className="font-mono text-[11px] text-[#5D6575] shrink-0">
                {formatDateTime(l.at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function AdminSystemSection({
  system,
  onReload,
  onNotify,
}: {
  system: AdminSystemInfo
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [testTo, setTestTo] = useState(system.admin_notify_email || '')
  const [sending, setSending] = useState(false)
  const [sysCfg, setSysCfg] = useState<AuthStatus>({
    login_enabled: system.settings?.login_enabled ?? true,
    register_enabled: system.settings?.register_enabled ?? true,
    maintenance_mode: system.settings?.maintenance_mode ?? false,
    turnstile_login_enabled: system.settings?.turnstile_login_enabled ?? true,
    turnstile_register_enabled: system.settings?.turnstile_register_enabled ?? true,
    maintenance_message:
      system.settings?.maintenance_message ??
      'Estamos realizando mejoras en la plataforma. Volvemos pronto.',
    latest_version_code: system.settings?.latest_version_code ?? 1,
    latest_version_name: system.settings?.latest_version_name ?? '0.1.0',
    min_supported_version_code: system.settings?.min_supported_version_code ?? 1,
    apk_download_url:
      system.settings?.apk_download_url ??
      'https://github.com/MaxxCode93/vpnmax/releases/latest/download/vpnmax-release.apk',
    release_notes: system.settings?.release_notes ?? '',
  })
  const [savingSys, setSavingSys] = useState(false)

  useEffect(() => {
    if (system.settings) setSysCfg(system.settings)
  }, [system.settings])

  const handleSaveSystemSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSys(true)
    try {
      await updateAdminSystemSettings(sysCfg)
      onNotify('Ajustes de acceso y mantenimiento guardados.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setSavingSys(false)
    }
  }

  const handleTestMail = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!testTo.trim()) return
    setSending(true)
    try {
      const res = await sendAdminTestMail(testTo.trim())
      onNotify(`Correo de prueba enviado a ${res.to}.`)
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <section className="lg:col-span-2 rounded-3xl border border-[#242933] bg-[#101215]/95 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold">Control de acceso y mantenimiento</h2>
            <p className="text-xs text-[#9097A6] mt-0.5">
              Controla el inicio de sesión, el registro de nuevas cuentas y el modo mantenimiento (solo admins).
            </p>
          </div>
          {sysCfg.maintenance_mode && (
            <span className="rounded-full border border-[#FFB547]/45 bg-[#FFB547]/15 px-3 py-1 text-[11px] font-bold text-[#FFB547]">
              Mantenimiento activo · Solo admins
            </span>
          )}
        </div>

        <form onSubmit={handleSaveSystemSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setSysCfg((p) => ({ ...p, login_enabled: !p.login_enabled }))}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold cursor-pointer ${
                sysCfg.login_enabled
                  ? 'border-[#B6F23B]/45 bg-[#B6F23B]/10 text-[#B6F23B]'
                  : 'border-[#FF6A55]/45 bg-[#FF6A55]/10 text-[#FF6A55]'
              }`}
            >
              <span>Inicio de sesión</span>
              <span>{sysCfg.login_enabled ? 'Activo' : 'Deshabilitado'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSysCfg((p) => ({ ...p, register_enabled: !p.register_enabled }))}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold cursor-pointer ${
                sysCfg.register_enabled
                  ? 'border-[#B6F23B]/45 bg-[#B6F23B]/10 text-[#B6F23B]'
                  : 'border-[#FF6A55]/45 bg-[#FF6A55]/10 text-[#FF6A55]'
              }`}
            >
              <span>Registro de cuentas</span>
              <span>{sysCfg.register_enabled ? 'Activo' : 'Deshabilitado'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSysCfg((p) => ({ ...p, maintenance_mode: !p.maintenance_mode }))}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold cursor-pointer ${
                sysCfg.maintenance_mode
                  ? 'border-[#FFB547]/50 bg-[#FFB547]/15 text-[#FFB547]'
                  : 'border-[#242933] bg-[#07080A] text-[#9097A6]'
              }`}
            >
              <span>Modo mantenimiento</span>
              <span>{sysCfg.maintenance_mode ? 'Activo' : 'Desactivado'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSysCfg((p) => ({ ...p, turnstile_login_enabled: !(p.turnstile_login_enabled ?? true) }))}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold cursor-pointer ${
                (sysCfg.turnstile_login_enabled ?? true)
                  ? 'border-[#8FD3FF]/45 bg-[#8FD3FF]/10 text-[#8FD3FF]'
                  : 'border-[#242933] bg-[#07080A] text-[#9097A6]'
              }`}
            >
              <span>CAPTCHA en Login</span>
              <span>{(sysCfg.turnstile_login_enabled ?? true) ? 'Activo' : 'Deshabilitado'}</span>
            </button>

            <button
              type="button"
              onClick={() => setSysCfg((p) => ({ ...p, turnstile_register_enabled: !(p.turnstile_register_enabled ?? true) }))}
              className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-bold cursor-pointer ${
                (sysCfg.turnstile_register_enabled ?? true)
                  ? 'border-[#8FD3FF]/45 bg-[#8FD3FF]/10 text-[#8FD3FF]'
                  : 'border-[#242933] bg-[#07080A] text-[#9097A6]'
              }`}
            >
              <span>CAPTCHA en Registro</span>
              <span>{(sysCfg.turnstile_register_enabled ?? true) ? 'Activo' : 'Deshabilitado'}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-[#242933] bg-[#07080A]/70 p-4 space-y-3">
            <div>
              <h3 className="text-xs font-extrabold text-[#8FD3FF]">Actualizaciones de la App Android (APK)</h3>
              <p className="text-[11px] text-[#9097A6] mt-0.5">
                La app consulta <code>GET /app/version</code> al abrir. Si <code>latest_version_code</code> supera su versión, muestra aviso de descarga.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-[#9097A6]">Último versionCode</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={sysCfg.latest_version_code ?? 1}
                  onChange={(e) => setSysCfg((p) => ({ ...p, latest_version_code: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-mono text-[#F4F6F8]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#9097A6]">Nombre versión (ej. 0.2.0)</span>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={sysCfg.latest_version_name ?? '0.1.0'}
                  onChange={(e) => setSysCfg((p) => ({ ...p, latest_version_name: e.target.value }))}
                  className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-mono text-[#F4F6F8]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#9097A6]">Mínimo obligatorio</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={sysCfg.min_supported_version_code ?? 1}
                  onChange={(e) => setSysCfg((p) => ({ ...p, min_supported_version_code: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-mono text-[#F4F6F8]"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-[#9097A6]">URL directa del APK</span>
                <input
                  type="url"
                  required
                  maxLength={500}
                  value={sysCfg.apk_download_url ?? ''}
                  onChange={(e) => setSysCfg((p) => ({ ...p, apk_download_url: e.target.value }))}
                  placeholder="https://github.com/MaxxCode93/vpnmax/releases/latest/download/vpnmax-release.apk"
                  className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-mono text-[#F4F6F8]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[#9097A6]">Notas de la versión (opcional)</span>
                <input
                  type="text"
                  maxLength={500}
                  value={sysCfg.release_notes ?? ''}
                  onChange={(e) => setSysCfg((p) => ({ ...p, release_notes: e.target.value }))}
                  placeholder="Nuevo icono, mejoras de conexión..."
                  className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8]"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              required
              minLength={4}
              maxLength={280}
              value={sysCfg.maintenance_message}
              onChange={(e) => setSysCfg((p) => ({ ...p, maintenance_message: e.target.value }))}
              placeholder="Mensaje mostrado durante el modo mantenimiento"
              className="flex-1 rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2 text-xs text-[#F4F6F8]"
            />
            <button
              type="submit"
              disabled={savingSys}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] px-5 py-2 text-xs font-extrabold text-[#0B1203] disabled:opacity-50 cursor-pointer"
            >
              {savingSys && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />}
              Guardar ajustes
            </button>
          </div>
        </form>
      </section>
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-[#8FD3FF]" />
          <h2 className="text-base font-extrabold">Correo saliente (SMTP)</h2>
        </div>

        <div className="divide-y divide-[#1A1E26] text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">Estado</span>
            <span className="inline-flex items-center gap-1.5 font-bold">
              <StatusDot tone={system.mail_enabled ? 'ok' : 'warn'} />
              {system.mail_enabled ? 'Configurado' : 'Sin configurar'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">Puerto / seguridad</span>
            <span className="font-mono text-[#F4F6F8]">
              {system.smtp_port} · {system.smtp_security}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">Remitente</span>
            <span className="font-mono text-[#F4F6F8]">{system.mail_from}</span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">Avisos de compras a</span>
            <span className="font-mono text-[#8FD3FF]">
              {system.admin_notify_email || 'Sin definir'}
            </span>
          </div>
        </div>

        <form onSubmit={handleTestMail} className="flex gap-2 pt-2">
          <input
            type="email"
            required
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            placeholder="correo@destino.com"
            className="flex-1 rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2 text-xs text-[#F4F6F8]"
          />
          <button
            type="submit"
            disabled={sending || !system.mail_enabled}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] disabled:opacity-50 cursor-pointer"
          >
            {sending && <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />}
            Probar SMTP
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-[#B6F23B]" />
          <h2 className="text-base font-extrabold">Protocolos y reloj del servidor</h2>
        </div>

        <div className="divide-y divide-[#1A1E26] text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">AmneziaWG</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#B6F23B]">
              <StatusDot tone={system.protocols.amneziawg ? 'ok' : 'bad'} />
              {system.protocols.amneziawg ? 'Activo' : 'Inactivo'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">WireGuard estándar</span>
            <span className="inline-flex items-center gap-1.5 font-bold">
              <StatusDot tone={system.protocols.wireguard ? 'ok' : 'idle'} />
              {system.protocols.wireguard ? 'Activo' : 'Deshabilitado'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">IKEv2 / strongSwan</span>
            <span className="inline-flex items-center gap-1.5 font-bold">
              <StatusDot tone={system.protocols.ikev2 ? 'ok' : 'idle'} />
              {system.protocols.ikev2 ? 'Activo' : 'Deshabilitado'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#9097A6]">Hora UTC del servidor</span>
            <span className="font-mono text-[#F4F6F8]">{formatDateTime(system.server_utc)}</span>
          </div>
        </div>
      </section>
    </div>
  )
}
