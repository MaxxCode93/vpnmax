import {
  AlertCircle,
  Check,
  Clock,
  Layers,
  Loader2,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { cancelPurchase, createPurchase } from '../../lib/api/client'
import { formatApiError, formatPurchaseError } from '../../lib/api/errors'
import type { Me, PlanOut, PurchaseOut, PurchaseStatus } from '../../lib/api/types'
import { formatCup, formatDateTime } from '../../lib/format'

const STATUS_BADGE: Record<PurchaseStatus, { label: string; classes: string }> = {
  pending: {
    label: 'Pendiente',
    classes: 'border-[#FFB547]/40 bg-[#FFB547]/12 text-[#FFB547]',
  },
  approved: {
    label: 'Aprobada',
    classes: 'border-[#B6F23B]/40 bg-[#B6F23B]/12 text-[#B6F23B]',
  },
  rejected: {
    label: 'Rechazada',
    classes: 'border-[#FF6A55]/40 bg-[#FF6A55]/12 text-[#FF6A55]',
  },
  cancelled: {
    label: 'Cancelada',
    classes: 'border-[#242933] bg-[#171A20] text-[#9097A6]',
  },
}

export function PlanesView({
  me,
  plans,
  plansLoading,
  purchases,
  purchasesLoading,
  preselectedPlanId,
  onClearPreselect,
  onRefreshAll,
}: {
  me: Me
  plans: PlanOut[]
  plansLoading: boolean
  purchases: PurchaseOut[]
  purchasesLoading: boolean
  preselectedPlanId: number | null
  onClearPreselect: () => void
  onRefreshAll: () => Promise<void>
}) {
  const [selectedId, setSelectedId] = useState<number | null>(preselectedPlanId)
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cancellingId, setCancellingId] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    if (preselectedPlanId !== null) {
      setSelectedId(preselectedPlanId)
      onClearPreselect()
    }
  }, [preselectedPlanId, onClearPreselect])

  const effectiveId =
    selectedId !== null && plans.some((p) => p.id === selectedId)
      ? selectedId
      : plans[0]?.id ?? null

  const activePlanObj = plans.find((p) => p.id === effectiveId) ?? null
  const pending = me.pending_purchase ?? purchases.find((p) => p.status === 'pending') ?? null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePlanObj) return
    setErrorMsg(null)
    setSuccessMsg(null)
    setSubmitting(true)
    try {
      await createPurchase({
        plan_id: activePlanObj.id,
        contact: contact.trim() || null,
        note: note.trim() || null,
      })
      setContact('')
      setNote('')
      setSuccessMsg(`Solicitud enviada para ${activePlanObj.name}.`)
      await onRefreshAll()
    } catch (err) {
      setErrorMsg(formatPurchaseError(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleCancel = async (id: number) => {
    setErrorMsg(null)
    setSuccessMsg(null)
    setCancellingId(id)
    try {
      await cancelPurchase(id)
      setSuccessMsg('Solicitud cancelada.')
      await onRefreshAll()
    } catch (err) {
      setErrorMsg(formatApiError(err))
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Catalog */}
        <section className="lg:col-span-7 space-y-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Planes en CUP</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#9097A6]">
              Si ya tienes un plan activo, los GB y días aprobados se suman automáticamente a tu ciclo.
            </p>
          </div>

          {plansLoading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 3 }, (_, idx) => (
                <div
                  key={idx}
                  className="h-20 animate-pulse rounded-2xl border border-[#242933] bg-[#101215]"
                />
              ))}
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-2xl border border-[#242933] bg-[#101215] p-5 text-sm text-[#9097A6]">
              No hay planes activos disponibles en este momento.
            </div>
          ) : (
            <div className="space-y-2.5">
              {plans.map((plan) => {
                const selected = effectiveId === plan.id
                const quotaText =
                  plan.traffic_gb === 0 ? 'Datos ilimitados' : `${plan.traffic_gb} GB`
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedId(plan.id)}
                    className={`w-full flex items-center justify-between gap-4 rounded-2xl border px-5 py-4 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#B6F23B] bg-[#B6F23B]/8'
                        : 'border-[#242933] bg-[#101215] hover:border-[#3A4152]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-[#B6F23B] bg-[#B6F23B] text-[#0B1203]'
                            : 'border-[#242933] bg-[#07080A]'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <div>
                        <p className="font-bold text-base text-[#F4F6F8]">{plan.name}</p>
                        <p className="mt-0.5 font-mono text-xs text-[#9097A6] tabular-nums">
                          {quotaText} · {plan.days} días · {plan.max_devices}{' '}
                          {plan.max_devices === 1 ? 'dispositivo' : 'dispositivos'}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-lg font-black text-[#B6F23B] tabular-nums shrink-0">
                      {formatCup(plan.price_cup)}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* Request Form or Pending Card */}
        <section className="lg:col-span-5 rounded-3xl border border-[#242933] bg-[#101215] p-6">
          {errorMsg && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-2xl border border-[#FF6A55]/50 bg-[#FF6A55]/10 px-3.5 py-3 text-xs text-[#F4F6F8]"
            >
              <AlertCircle className="h-4 w-4 text-[#FF6A55] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 rounded-2xl border border-[#B6F23B]/40 bg-[#B6F23B]/10 px-3.5 py-3 text-xs font-semibold text-[#B6F23B]">
              {successMsg}
            </div>
          )}

          {pending ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#FFB547]">
                <Clock className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Solicitud en espera
                </span>
              </div>

              <div className="rounded-2xl border border-[#242933] border-l-4 border-l-[#FFB547] bg-[#07080A] p-4">
                <p className="text-lg font-extrabold text-[#F4F6F8]">{pending.plan}</p>
                <p className="font-mono text-sm font-bold text-[#FFB547] mt-1 tabular-nums">
                  {formatCup(pending.price_cup)}
                </p>
                <p className="text-xs text-[#9097A6] mt-2">
                  Enviada el {formatDateTime(pending.created_at)}
                </p>
              </div>

              <p className="text-xs text-[#9097A6] leading-relaxed">
                Un administrador confirmará el pago y acreditará tu plan. Solo puedes mantener una solicitud pendiente a la vez.
              </p>

              <button
                type="button"
                disabled={cancellingId === pending.id}
                onClick={() => void handleCancel(pending.id)}
                className="w-full flex items-center justify-center gap-2 rounded-2xl border border-[#FF6A55]/45 bg-[#FF6A55]/10 py-3 text-xs font-bold text-[#FF6A55] hover:bg-[#FF6A55]/18 disabled:opacity-60 cursor-pointer"
              >
                {cancellingId === pending.id ? (
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Cancelar solicitud
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#9097A6]">Resumen de solicitud</p>
                <p className="mt-1 text-xl font-extrabold text-[#F4F6F8]">
                  {activePlanObj?.name ?? 'Selecciona un plan'}
                </p>
                {activePlanObj && (
                  <p className="mt-0.5 font-mono text-xs text-[#8FD3FF] tabular-nums">
                    {activePlanObj.traffic_gb === 0 ? 'Ilimitado' : `${activePlanObj.traffic_gb} GB`} ·{' '}
                    {activePlanObj.days} días
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="purchase-contact" className="block text-xs font-semibold text-[#9097A6]">
                  Contacto para coordinar (opcional)
                </label>
                <input
                  id="purchase-contact"
                  type="text"
                  maxLength={120}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Telegram (@usuario) o teléfono"
                  className="mt-1.5 w-full rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2.5 text-sm text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#8FD3FF] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="purchase-note" className="block text-xs font-semibold text-[#9097A6]">
                  Nota (opcional)
                </label>
                <textarea
                  id="purchase-note"
                  rows={2}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Horario preferido o referencia de pago"
                  className="mt-1.5 w-full resize-none rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2.5 text-sm text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#8FD3FF] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={!activePlanObj || submitting}
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#B6F23B] py-3.5 text-sm font-extrabold text-[#0B1203] hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" />}
                {submitting
                  ? 'Enviando solicitud…'
                  : activePlanObj
                    ? `Solicitar · ${formatCup(activePlanObj.price_cup)}`
                    : 'Elige un plan'}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Purchase History (GET /purchases) */}
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1A1E26]">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#8FD3FF]" />
            <h3 className="text-sm font-extrabold">Historial de solicitudes</h3>
          </div>
          <span className="font-mono text-xs text-[#5D6575]">Últimas 20</span>
        </div>

        {purchasesLoading ? (
          <div className="mt-4 h-16 animate-pulse rounded-xl bg-[#171A20]" />
        ) : purchases.length === 0 ? (
          <p className="mt-4 text-xs text-[#9097A6]">
            Todavía no has realizado solicitudes de compra.
          </p>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {purchases.map((req) => {
              const badge = STATUS_BADGE[req.status] ?? STATUS_BADGE.pending
              return (
                <div
                  key={req.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-sm text-[#F4F6F8]">{req.plan}</span>
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-[#9097A6]">
                      Solicitada: {formatDateTime(req.created_at)}
                      {req.resolved_at ? ` · Resuelta: ${formatDateTime(req.resolved_at)}` : ''}
                    </p>
                    {req.admin_note && (
                      <p className="mt-1 text-[#8FD3FF]">Nota admin: {req.admin_note}</p>
                    )}
                  </div>
                  <span className="font-mono font-bold text-sm text-[#F4F6F8] tabular-nums shrink-0">
                    {formatCup(req.price_cup)}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
