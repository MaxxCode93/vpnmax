import {
  ChevronLeft,
  ChevronRight,
  Laptop,
  Loader2,
  Plus,
  Search,
  Shield,
  Smartphone,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { useState } from 'react'
import {
  type AdminPlanItem,
  type AdminUserFilter,
  type AdminUserItem,
  type AdminUsersResponse,
  createAdminUser,
  cutUserPlan,
  deleteAdminUser,
  extendUserPlan,
  grantUserPlan,
  resetUserPassword,
  revokeAdminDevice,
  toggleUserAdmin,
  toggleUserSuspend,
  toggleUserUnlimited,
} from '../../../lib/api/admin'
import { formatApiError } from '../../../lib/api/errors'
import { formatDateShort, formatGbValue } from '../../../lib/format'

const FILTERS: Array<{ id: AdminUserFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'plan', label: 'Con plan' },
  { id: 'sinplan', label: 'Sin plan' },
  { id: 'vence', label: 'Vencen pronto' },
  { id: 'suspendidos', label: 'Suspendidos' },
]

function UserAdminCard({
  user,
  currentAdminId,
  plans,
  onReload,
  onNotify,
}: {
  user: AdminUserItem
  currentAdminId: number
  plans: AdminPlanItem[]
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [selectedPlanId, setSelectedPlanId] = useState<number>(plans[0]?.id ?? 1)
  const [grantMode, setGrantMode] = useState<'sumar' | 'nuevo'>('sumar')
  const [extendDays, setExtendDays] = useState('30')
  const [newPassword, setNewPassword] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [busy, setBusy] = useState(false)

  const sub = user.subscription
  const usedPct =
    sub && !sub.unlimited && sub.traffic_gb && sub.traffic_gb > 0 && sub.used_gb !== null
      ? Math.min(100, Math.round((sub.used_gb / sub.traffic_gb) * 100))
      : sub?.unlimited
        ? 100
        : 0

  const runAction = async (fn: () => Promise<unknown>, successText: string) => {
    setBusy(true)
    try {
      await fn()
      onNotify(successText)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-[#F4F6F8] truncate">
              {user.email}
            </span>
            {user.is_admin && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#FFB547]/40 bg-[#FFB547]/12 px-2 py-0.5 text-[10px] font-bold text-[#FFB547]">
                <Shield className="h-3 w-3" />
                Admin
              </span>
            )}
            {!user.is_active && (
              <span className="rounded-lg border border-[#FF6A55]/45 bg-[#FF6A55]/12 px-2 py-0.5 text-[10px] font-bold text-[#FF6A55]">
                Suspendida
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] font-mono text-[#5D6575]">
            #{user.id} · Alta {formatDateShort(user.created_at)} · Último acceso{' '}
            {user.last_login ? formatDateShort(user.last_login) : 'nunca'}
          </p>
        </div>

        <span
          className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
            sub?.unlimited
              ? 'border-[#8FD3FF]/40 bg-[#8FD3FF]/10 text-[#8FD3FF]'
              : sub
                ? 'border-[#B6F23B]/40 bg-[#B6F23B]/10 text-[#B6F23B]'
                : 'border-[#242933] bg-[#07080A] text-[#9097A6]'
          }`}
        >
          {sub?.unlimited ? 'Ilimitado' : sub ? sub.plan_name : 'Sin plan'}
        </span>
      </div>

      {/* Quota Bar */}
      <div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1A1E26]">
          <div
            className={`h-full rounded-full ${
              sub?.unlimited
                ? 'bg-[#8FD3FF]'
                : usedPct >= 85
                  ? 'bg-[#FFB547]'
                  : 'bg-[#B6F23B]'
            }`}
            style={{ width: `${usedPct}%` }}
          />
        </div>
        <p className="mt-1.5 font-mono text-[11px] text-[#9097A6] tabular-nums">
          {sub?.unlimited
            ? `Usado ${formatGbValue(sub.used_gb)} GB · Sin vencimiento`
            : sub
              ? `Restante ${formatGbValue(sub.remaining_gb)} de ${sub.traffic_gb} GB · Vence ${formatDateShort(sub.expires_at)}`
              : 'Pendiente de compra o plan vencido'}
        </p>
      </div>

      {/* Devices */}
      <div className="flex flex-wrap gap-1.5">
        {user.devices.length === 0 ? (
          <span className="text-[11px] text-[#5D6575]">Sin dispositivos registrados</span>
        ) : (
          user.devices.map((dev) => (
            <span
              key={dev.id}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-mono text-[11px] ${
                dev.revoked_at
                  ? 'border-[#1A1E26] bg-[#07080A] text-[#5D6575] line-through'
                  : 'border-[#242933] bg-[#07080A] text-[#F4F6F8]'
              }`}
            >
              {dev.platform === 'android' ? (
                <Smartphone className="h-3 w-3 text-[#B6F23B]" />
              ) : (
                <Laptop className="h-3 w-3 text-[#8FD3FF]" />
              )}
              <span>{dev.name}</span>
              <span className="text-[#5D6575]">{dev.wg_ip ?? 'sin IP'}</span>
              {!dev.revoked_at && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () => revokeAdminDevice(dev.id),
                      `Dispositivo ${dev.name} revocado.`,
                    )
                  }
                  className="ml-1 font-sans text-[10px] font-bold text-[#FF6A55] hover:underline cursor-pointer"
                >
                  Revocar
                </button>
              )}
            </span>
          ))
        )}
      </div>

      {/* Primary Actions */}
      <div className="space-y-2.5 border-t border-[#1A1E26] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Seleccionar plan"
            value={selectedPlanId}
            onChange={(e) => setSelectedPlanId(Number(e.target.value))}
            className="flex-1 min-w-[140px] rounded-xl border border-[#242933] bg-[#07080A] px-2.5 py-2 text-xs text-[#F4F6F8]"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.price_cup} CUP)
              </option>
            ))}
          </select>
          <select
            aria-label="Modo"
            value={grantMode}
            onChange={(e) => setGrantMode(e.target.value === 'nuevo' ? 'nuevo' : 'sumar')}
            className="rounded-xl border border-[#242933] bg-[#07080A] px-2.5 py-2 text-xs text-[#F4F6F8]"
          >
            <option value="sumar">Sumar</option>
            <option value="nuevo">Nuevo</option>
          </select>
          <button
            type="button"
            disabled={busy || plans.length === 0}
            onClick={() =>
              void runAction(
                () => grantUserPlan(user.id, selectedPlanId, grantMode),
                `Plan asignado a ${user.email}.`,
              )
            }
            className="rounded-xl bg-[#B6F23B] px-3.5 py-2 text-xs font-extrabold text-[#0B1203] cursor-pointer disabled:opacity-60"
          >
            Dar plan
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={365}
              value={extendDays}
              onChange={(e) => setExtendDays(e.target.value)}
              className="w-16 rounded-xl border border-[#242933] bg-[#07080A] px-2.5 py-1.5 font-mono text-xs text-[#F4F6F8]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  () => extendUserPlan(user.id, Math.max(1, Math.min(365, Number(extendDays) || 30))),
                  `Días sumados a ${user.email}.`,
                )
              }
              className="rounded-xl border border-[#242933] bg-[#07080A] px-3 py-1.5 font-semibold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
            >
              + días
            </button>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(
                () => toggleUserUnlimited(user.id),
                `Ilimitado actualizado para ${user.email}.`,
              )
            }
            className="rounded-xl border border-[#242933] bg-[#07080A] px-3 py-1.5 font-semibold text-[#8FD3FF] hover:border-[#8FD3FF]/50 cursor-pointer"
          >
            {sub?.unlimited ? 'Quitar ilimitado' : 'Ilimitado'}
          </button>

          {sub && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void runAction(
                  () => cutUserPlan(user.id),
                  `Acceso cortado a ${user.email}.`,
                )
              }
              className="rounded-xl border border-[#242933] bg-[#07080A] px-3 py-1.5 font-semibold text-[#FFB547] hover:border-[#FFB547]/50 cursor-pointer"
            >
              Cortar plan
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="ml-auto text-[11px] font-semibold text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
          >
            {showAdvanced ? 'Menos opciones' : 'Más opciones'}
          </button>
        </div>

        {/* Advanced Actions */}
        {showAdvanced && (
          <div className="space-y-3 rounded-2xl border border-[#1A1E26] bg-[#07080A]/90 p-3.5 text-xs">
            <div className="flex flex-wrap gap-2">
              {user.id !== currentAdminId && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () => toggleUserSuspend(user.id),
                        `Estado de cuenta actualizado para ${user.email}.`,
                      )
                    }
                    className="rounded-xl border border-[#242933] bg-[#101215] px-3 py-1.5 font-semibold text-[#F4F6F8] hover:border-[#FF6A55]/45 cursor-pointer"
                  >
                    {user.is_active ? 'Suspender cuenta' : 'Reactivar cuenta'}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () => toggleUserAdmin(user.id),
                        `Rol admin actualizado para ${user.email}.`,
                      )
                    }
                    className="rounded-xl border border-[#242933] bg-[#101215] px-3 py-1.5 font-semibold text-[#FFB547] hover:border-[#FFB547]/50 cursor-pointer"
                  >
                    {user.is_admin ? 'Quitar admin' : 'Hacer admin'}
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nueva contraseña (8+ caracteres)"
                className="flex-1 rounded-xl border border-[#242933] bg-[#101215] px-3 py-1.5 text-xs text-[#F4F6F8]"
              />
              <button
                type="button"
                disabled={busy || newPassword.length < 8}
                onClick={() => {
                  const pw = newPassword
                  setNewPassword('')
                  void runAction(
                    () => resetUserPassword(user.id, pw),
                    `Contraseña actualizada para ${user.email}.`,
                  )
                }}
                className="rounded-xl border border-[#242933] bg-[#101215] px-3 py-1.5 font-semibold text-[#F4F6F8] disabled:opacity-50 cursor-pointer"
              >
                Cambiar clave
              </button>
            </div>

            {user.id !== currentAdminId && (
              <div className="flex items-center gap-2 pt-1 border-t border-[#1A1E26]">
                <input
                  type="text"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  placeholder="Escribe BORRAR"
                  className="w-36 rounded-xl border border-[#FF6A55]/35 bg-[#101215] px-3 py-1.5 font-mono text-xs text-[#F4F6F8]"
                />
                <button
                  type="button"
                  disabled={busy || deleteConfirm.trim().toUpperCase() !== 'BORRAR'}
                  onClick={() =>
                    void runAction(
                      () => deleteAdminUser(user.id, deleteConfirm),
                      `Cuenta ${user.email} eliminada.`,
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-[#FF6A55] px-3 py-1.5 text-xs font-bold text-[#07080A] disabled:opacity-45 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar cuenta
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  )
}

export function AdminUsersSection({
  data,
  currentAdminId,
  plans,
  filter,
  query,
  loading,
  onChangeFilter,
  onChangeQuery,
  onChangePage,
  onReload,
  onNotify,
}: {
  data: AdminUsersResponse
  currentAdminId: number
  plans: AdminPlanItem[]
  filter: AdminUserFilter
  query: string
  loading: boolean
  onChangeFilter: (f: AdminUserFilter) => void
  onChangeQuery: (q: string) => void
  onChangePage: (p: number) => void
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [showCreate, setShowCreate] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [newPass, setNewPass] = useState('')
  const [newAdmin, setNewAdmin] = useState(false)
  const [creating, setCreating] = useState(false)

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      await createAdminUser({
        email: newEmail.trim().toLowerCase(),
        password: newPass,
        is_admin: newAdmin,
      })
      setNewEmail('')
      setNewPass('')
      setNewAdmin(false)
      setShowCreate(false)
      onNotify('Cuenta creada correctamente.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Controls Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D6575]" />
          <input
            type="search"
            value={query}
            onChange={(e) => onChangeQuery(e.target.value)}
            placeholder="Buscar cliente por correo…"
            className="w-full rounded-xl border border-[#242933] bg-[#101215] py-2.5 pl-10 pr-4 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#8FD3FF] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl border border-[#242933] bg-[#101215] p-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onChangeFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  filter === f.id
                    ? 'bg-[#B6F23B]/15 text-[#B6F23B]'
                    : 'text-[#9097A6] hover:text-[#F4F6F8]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23B] px-3.5 py-2 text-xs font-extrabold text-[#0B1203] cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Nueva cuenta
          </button>
        </div>
      </div>

      {/* Create Account Drawer */}
      {showCreate && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-3xl border border-[#B6F23B]/35 bg-[#101215] p-5 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-end gap-3"
        >
          <div className="flex-1 min-w-[200px]">
            <label className="block text-[11px] font-semibold text-[#9097A6]">Correo</label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="cliente@correo.com"
              className="mt-1 w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8]"
            />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[11px] font-semibold text-[#9097A6]">Contraseña (8+)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8]"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#F4F6F8] py-2">
            <input
              type="checkbox"
              checked={newAdmin}
              onChange={(e) => setNewAdmin(e.target.checked)}
              className="accent-[#B6F23B]"
            />
            Admin
          </label>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] cursor-pointer"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Crear
          </button>
        </form>
      )}

      {/* Results Count */}
      <p className="text-xs text-[#9097A6]">
        {loading ? 'Buscando clientes…' : `${data.total} cuenta(s) encontradas`}
      </p>

      {/* Grid */}
      {data.items.length === 0 ? (
        <div className="rounded-3xl border border-[#242933] bg-[#101215] p-6 text-xs text-[#9097A6]">
          Ningún cliente coincide con este filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data.items.map((u) => (
            <UserAdminCard
              key={u.id}
              user={u}
              currentAdminId={currentAdminId}
              plans={plans}
              onReload={onReload}
              onNotify={onNotify}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {data.pages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={data.page <= 1}
            onClick={() => onChangePage(data.page - 1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#242933] bg-[#101215] text-[#F4F6F8] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="font-mono text-xs text-[#9097A6]">
            Página {data.page} de {data.pages}
          </span>
          <button
            type="button"
            disabled={data.page >= data.pages}
            onClick={() => onChangePage(data.page + 1)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#242933] bg-[#101215] text-[#F4F6F8] disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}
