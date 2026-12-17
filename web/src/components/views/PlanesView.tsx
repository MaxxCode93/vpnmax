import {
  AlertCircle,
  Check,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageCircle,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  cancelPurchase,
  createWebPurchaseWithProof,
  fetchPaymentOptions,
  fetchPurchaseProofBlobUrl,
} from '../../lib/api/client'
import { formatApiError, formatPurchaseError } from '../../lib/api/errors'
import type {
  AdminWhatsappOut,
  Me,
  PaymentAccountOut,
  PaymentMethodId,
  PlanOut,
  PurchaseOut,
  PurchaseStatus,
} from '../../lib/api/types'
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

const METHOD_META: Record<PaymentMethodId, { title: string; short: string; refLabel: string; refPlaceholder: string }> = {
  bandec: {
    title: 'Transferencia BANDEC',
    short: 'BANDEC',
    refLabel: 'Referencia / No. operación o últimos 4 dígitos',
    refPlaceholder: 'Ej. TM2412... o *4321',
  },
  bpa: {
    title: 'Transferencia BPA',
    short: 'BPA',
    refLabel: 'Referencia / No. operación o últimos 4 dígitos',
    refPlaceholder: 'Ej. TM2412... o *9876',
  },
  saldo_movil: {
    title: 'Saldo móvil (ETECSA)',
    short: 'Saldo móvil',
    refLabel: 'Número desde el que enviaste el saldo',
    refPlaceholder: 'Ej. +53 5XXXXXXX',
  },
}

function buildWhatsappUrl(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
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
  const [payMode, setPayMode] = useState<'proof' | 'whatsapp'>('proof')
  const [method, setMethod] = useState<PaymentMethodId>('bandec')
  const [paymentRef, setPaymentRef] = useState('')
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const [proofFile, setProofFile] = useState<File | null>(null)
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null)

  const [proofEnabled, setProofEnabled] = useState(true)
  const [whatsappEnabled, setWhatsappEnabled] = useState(true)
  const [accounts, setAccounts] = useState<PaymentAccountOut[]>([])
  const [whatsappAdmins, setWhatsappAdmins] = useState<AdminWhatsappOut[]>([])
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [cancellingId, setCancellingId] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [viewingProofUrl, setViewingProofUrl] = useState<string | null>(null)
  const [loadingProofId, setLoadingProofId] = useState<number | null>(null)

  useEffect(() => {
    if (preselectedPlanId !== null) {
      setSelectedId(preselectedPlanId)
      onClearPreselect()
    }
  }, [preselectedPlanId, onClearPreselect])

  useEffect(() => {
    let active = true
    fetchPaymentOptions()
      .then((res) => {
        if (!active) return
        setProofEnabled(res.proof_method_enabled)
        setWhatsappEnabled(res.whatsapp_method_enabled)
        setAccounts(res.accounts)
        setWhatsappAdmins(res.whatsapp_admins)
        if (!res.proof_method_enabled && res.whatsapp_method_enabled) {
          setPayMode('whatsapp')
        } else if (res.proof_method_enabled) {
          setPayMode('proof')
        }
        if (res.accounts.length > 0) {
          const firstMethod = res.accounts[0].method
          if (firstMethod === 'bandec' || firstMethod === 'bpa' || firstMethod === 'saldo_movil') {
            setMethod(firstMethod)
          }
        }
      })
      .catch(() => {
        // fallback gracefully
      })
      .finally(() => {
        if (active) setOptionsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl)
    }
  }, [proofPreviewUrl])

  useEffect(() => {
    return () => {
      if (viewingProofUrl) URL.revokeObjectURL(viewingProofUrl)
    }
  }, [viewingProofUrl])

  const effectiveId =
    selectedId !== null && plans.some((p) => p.id === selectedId)
      ? selectedId
      : plans[0]?.id ?? null

  const activePlanObj = plans.find((p) => p.id === effectiveId) ?? null
  const pending = me.pending_purchase ?? purchases.find((p) => p.status === 'pending') ?? null
  const methodAccounts = accounts.filter((a) => a.method === method)

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800)
    } catch {
      // ignore clipboard restrictions
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null)
    const file = e.target.files?.[0] ?? null
    if (!file) {
      setProofFile(null)
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl)
      setProofPreviewUrl(null)
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Formato no válido. Sube una imagen JPG, PNG o WEBP de la captura del SMS.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('La captura supera el límite de 5 MB.')
      return
    }
    if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl)
    setProofFile(file)
    setProofPreviewUrl(URL.createObjectURL(file))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activePlanObj) return
    setErrorMsg(null)
    setSuccessMsg(null)

    if (paymentRef.trim().length < 3) {
      setErrorMsg('Introduce la referencia de la operación o el número desde el que enviaste el saldo.')
      return
    }
    if (!proofFile) {
      setErrorMsg('La captura del SMS de confirmación es obligatoria.')
      return
    }

    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('plan_id', String(activePlanObj.id))
      fd.append('payment_method', method)
      fd.append('payment_ref', paymentRef.trim())
      if (contact.trim()) fd.append('contact', contact.trim())
      if (note.trim()) fd.append('note', note.trim())
      fd.append('proof', proofFile)

      await createWebPurchaseWithProof(fd)
      setPaymentRef('')
      setContact('')
      setNote('')
      setProofFile(null)
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl)
      setProofPreviewUrl(null)
      setSuccessMsg('Solicitud y captura enviadas. Un administrador verificará tu pago pronto.')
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

  const handleViewProof = async (requestId: number) => {
    setLoadingProofId(requestId)
    try {
      const url = await fetchPurchaseProofBlobUrl(requestId)
      if (viewingProofUrl) URL.revokeObjectURL(viewingProofUrl)
      setViewingProofUrl(url)
    } catch (err) {
      setErrorMsg(formatApiError(err))
    } finally {
      setLoadingProofId(null)
    }
  }

  const buildPendingWaText = (p: PurchaseOut) => {
    const m = p.payment_method ? (METHOD_META[p.payment_method as PaymentMethodId]?.short ?? p.payment_method) : 'Manual'
    return `Hola, soy ${me.email}. Envié solicitud #${p.id} para el plan "${p.plan}" (${formatCup(p.price_cup)}) por ${m}. Ref: ${p.payment_ref ?? '—'}.`
  }

  const buildWhatsappOnlyText = () => {
    const planText = activePlanObj ? `«${activePlanObj.name}» (${formatCup(activePlanObj.price_cup)})` : 'un plan'
    return `Hola, soy ${me.email}. Quiero activar el plan ${planText} vía WhatsApp. Enseguida envío mi comprobante de pago.`
  }

  const effectiveMode =
    !proofEnabled && !whatsappEnabled
      ? 'none'
      : proofEnabled && whatsappEnabled
        ? payMode
        : proofEnabled
          ? 'proof'
          : 'whatsapp'

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Plan Selector */}
        <section className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold">1. Elige un plan en CUP</h2>
              <p className="text-xs text-[#9097A6]">
                {me.plan && !me.unlimited
                  ? 'Los GB y días se suman a tu plan activo.'
                  : 'Selecciona el plan que deseas activar.'}
              </p>
            </div>
            {me.plan && !me.unlimited && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#8FD3FF]/35 bg-[#8FD3FF]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#8FD3FF]">
                <Layers className="h-3 w-3" />
                Acumulable
              </span>
            )}
          </div>

          {plansLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="h-28 animate-pulse rounded-2xl border border-[#242933] bg-[#101215]" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {plans.map((plan) => {
                const selected = plan.id === effectiveId
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedId(plan.id)}
                    className={`relative text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                      selected
                        ? 'border-[#B6F23B] bg-[#101215] shadow-[0_0_24px_rgba(182,242,59,0.09)]'
                        : 'border-[#242933] bg-[#101215]/75 hover:border-[#3A4152]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-2xl font-black text-[#F4F6F8]">
                          {plan.traffic_gb === 0 ? '∞' : `${plan.traffic_gb} GB`}
                        </p>
                        <p className="text-xs font-semibold text-[#9097A6] mt-0.5">{plan.name}</p>
                      </div>
                      {selected && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#B6F23B] text-[#0B1203]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[#1A1E26] pt-2.5 text-xs">
                      <span className="font-mono text-[#9097A6]">
                        {plan.days} días · {plan.max_devices} disp.
                      </span>
                      <span className="font-mono font-extrabold text-[#B6F23B]">
                        {formatCup(plan.price_cup)}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* Right: Payment Flow */}
        <section className="lg:col-span-6 rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#FF6A55]/50 bg-[#FF6A55]/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
            >
              <AlertCircle className="h-4 w-4 text-[#FF6A55] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-[#B6F23B]/45 bg-[#B6F23B]/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
            >
              <Check className="h-4 w-4 text-[#B6F23B] shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {pending ? (
            <div className="space-y-3.5">
              <div className="flex items-start gap-3 rounded-2xl border border-[#FFB547]/40 bg-[#FFB547]/10 p-4">
                <Clock className="h-5 w-5 text-[#FFB547] shrink-0 mt-0.5" />
                <div className="text-xs space-y-1 flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold text-[#F4F6F8]">
                      Solicitud #{pending.id} en revisión
                    </p>
                    {pending.payment_method && (
                      <span className="rounded-md border border-[#FFB547]/40 bg-[#07080A] px-2 py-0.5 font-mono text-[10px] font-bold text-[#FFB547]">
                        {METHOD_META[pending.payment_method as PaymentMethodId]?.short ?? pending.payment_method}
                      </span>
                    )}
                  </div>
                  <p className="text-[#9097A6]">
                    Plan <span className="text-[#F4F6F8] font-semibold">{pending.plan}</span> ·{' '}
                    <span className="font-mono text-[#B6F23B]">{formatCup(pending.price_cup)}</span>
                  </p>
                  {pending.payment_ref && (
                    <p className="font-mono text-[11px] text-[#8FD3FF]">
                      Ref: {pending.payment_ref}
                    </p>
                  )}
                  <p className="text-[11px] text-[#5D6575]">
                    Enviada el {formatDateTime(pending.created_at)}
                  </p>
                </div>
              </div>

              {whatsappEnabled && whatsappAdmins.length > 0 && (
                <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/80 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-[#F4F6F8]">
                    ¿Quieres agilizar por WhatsApp?
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {whatsappAdmins.map((wa) => (
                      <a
                        key={wa.id}
                        href={buildWhatsappUrl(wa.phone, buildPendingWaText(pending))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#B6F23B]/40 bg-[#B6F23B]/12 px-3 py-2 text-xs font-bold text-[#B6F23B] hover:bg-[#B6F23B]/20 transition-colors"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp {wa.name}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {pending.has_proof && (
                  <button
                    type="button"
                    disabled={loadingProofId === pending.id}
                    onClick={() => void handleViewProof(pending.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2 text-xs font-semibold text-[#8FD3FF] hover:border-[#8FD3FF]/50 cursor-pointer"
                  >
                    {loadingProofId === pending.id ? (
                      <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5" />
                    )}
                    Ver mi captura
                  </button>
                )}

                <button
                  type="button"
                  disabled={cancellingId === pending.id}
                  onClick={() => void handleCancel(pending.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF6A55]/45 bg-[#FF6A55]/10 px-3.5 py-2 text-xs font-bold text-[#FF6A55] hover:bg-[#FF6A55]/18 cursor-pointer disabled:opacity-60"
                >
                  {cancellingId === pending.id ? (
                    <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Cancelar solicitud
                </button>
              </div>
            </div>
          ) : effectiveMode === 'none' ? (
            <div className="rounded-2xl border border-[#FFB547]/40 bg-[#FFB547]/10 p-4 text-xs text-[#F4F6F8]">
              Los métodos de pago están pausados temporalmente. Vuelve a intentarlo más tarde.
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Top Mode Switcher when both methods are enabled */}
              {proofEnabled && whatsappEnabled && (
                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#1A1E26] bg-[#07080A] p-1">
                  <button
                    type="button"
                    onClick={() => setPayMode('proof')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
                      effectiveMode === 'proof'
                        ? 'bg-[#B6F23B] text-[#0B1203]'
                        : 'text-[#9097A6] hover:text-[#F4F6F8]'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Enviar comprobante
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMode('whatsapp')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
                      effectiveMode === 'whatsapp'
                        ? 'bg-[#B6F23B] text-[#0B1203]'
                        : 'text-[#9097A6] hover:text-[#F4F6F8]'
                    }`}
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Vía WhatsApp
                  </button>
                </div>
              )}

              {effectiveMode === 'proof' ? (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold">2. Pagar y enviar comprobante</h3>
                    {activePlanObj && (
                      <span className="font-mono text-xs font-extrabold text-[#B6F23B]">
                        {formatCup(activePlanObj.price_cup)}
                      </span>
                    )}
                  </div>

                  {/* Payment Method Tabs */}
                  <div className="grid grid-cols-3 gap-2">
                    {(['bandec', 'bpa', 'saldo_movil'] as PaymentMethodId[]).map((m) => {
                      const active = method === m
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMethod(m)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 px-2 text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-[#B6F23B] bg-[#B6F23B]/15 text-[#B6F23B]'
                              : 'border-[#242933] bg-[#07080A] text-[#9097A6] hover:text-[#F4F6F8]'
                          }`}
                        >
                          {m === 'saldo_movil' ? (
                            <Smartphone className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <CreditCard className="h-3.5 w-3.5 shrink-0" />
                          )}
                          {METHOD_META[m].short}
                        </button>
                      )
                    })}
                  </div>

                  {/* Active Receiver Accounts */}
                  <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-[#9097A6]">
                      {METHOD_META[method].title} · Datos para transferir
                    </p>
                    {optionsLoading ? (
                      <div className="h-10 animate-pulse rounded-xl bg-[#171A20]" />
                    ) : methodAccounts.length === 0 ? (
                      <p className="text-xs text-[#FFB547]">
                        No hay cuentas de {METHOD_META[method].short} configuradas aún.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {methodAccounts.map((acc) => {
                          const copyId = `acc-${acc.id}`
                          return (
                            <div
                              key={acc.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#242933] bg-[#101215] px-3 py-2"
                            >
                              <div className="min-w-0">
                                <p className="font-mono text-xs font-bold text-[#F4F6F8] truncate">
                                  {acc.account_number}
                                </p>
                                <p className="text-[11px] text-[#9097A6] truncate">
                                  {acc.label}
                                  {acc.holder_name ? ` · ${acc.holder_name}` : ''}
                                  {acc.instructions ? ` · ${acc.instructions}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopy(copyId, acc.account_number)}
                                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#242933] bg-[#07080A] px-2.5 py-1 text-[11px] font-semibold text-[#8FD3FF] hover:border-[#8FD3FF]/50 cursor-pointer"
                              >
                                {copiedKey === copyId ? (
                                  <>
                                    <Check className="h-3 w-3 text-[#B6F23B]" />
                                    Copiado
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copiar
                                  </>
                                )}
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {/* Reference + Contact */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="plan-ref" className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                        {METHOD_META[method].refLabel} *
                      </label>
                      <input
                        id="plan-ref"
                        type="text"
                        required
                        maxLength={120}
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        placeholder={METHOD_META[method].refPlaceholder}
                        className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 font-mono text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="plan-contact" className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                        Tu WhatsApp / Telegram (opcional)
                      </label>
                      <input
                        id="plan-contact"
                        type="text"
                        maxLength={120}
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="Ej. +53 5XXXXXXX o @usuario"
                        className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Required SMS Screenshot Upload */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                      Captura del SMS de confirmación (obligatoria, máx. 5 MB) *
                    </label>
                    <div className="flex items-center gap-3">
                      <label className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#3A4152] bg-[#07080A] px-3 py-2.5 text-xs font-semibold text-[#F4F6F8] hover:border-[#B6F23B] cursor-pointer transition-colors">
                        <Upload className="h-4 w-4 text-[#B6F23B] shrink-0" />
                        <span className="truncate">
                          {proofFile ? proofFile.name : 'Subir captura del SMS (JPG, PNG, WEBP)'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                      {proofPreviewUrl && (
                        <img
                          src={proofPreviewUrl}
                          alt="Vista previa de captura"
                          className="h-11 w-11 rounded-lg object-cover border border-[#242933] shrink-0"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="plan-note" className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                      Nota adicional (opcional)
                    </label>
                    <input
                      id="plan-note"
                      type="text"
                      maxLength={300}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Cualquier aclaración sobre tu transferencia"
                      className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !activePlanObj}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23B] py-2.5 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" />}
                    {submitting ? 'Subiendo comprobante…' : 'Enviar solicitud con comprobante'}
                  </button>
                </form>
              ) : (
                /* Method 2: WhatsApp direct chat (Option 2) */
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold">2. Pagar vía WhatsApp</h3>
                    {activePlanObj && (
                      <span className="font-mono text-xs font-extrabold text-[#B6F23B]">
                        {formatCup(activePlanObj.price_cup)}
                      </span>
                    )}
                  </div>

                  {activePlanObj && (
                    <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 p-3.5 space-y-1 text-xs">
                      <p className="font-bold text-[#F4F6F8]">
                        Plan seleccionado: {activePlanObj.name}
                      </p>
                      <p className="text-[#9097A6]">
                        {activePlanObj.traffic_gb === 0 ? 'Ilimitado' : `${activePlanObj.traffic_gb} GB`} ·{' '}
                        {activePlanObj.days} días · Cuenta:{' '}
                        <span className="font-mono text-[#8FD3FF]">{me.email}</span>
                      </p>
                    </div>
                  )}

                  <ol className="space-y-1.5 text-xs text-[#9097A6] list-decimal list-inside">
                    <li>Elige un administrador de WhatsApp abajo para coordinar el pago.</li>
                    <li>Envía tu captura del SMS (BANDEC, BPA o Saldo móvil) junto con tu correo.</li>
                    <li>El administrador activará el plan directamente en tu cuenta.</li>
                  </ol>

                  {whatsappAdmins.length === 0 ? (
                    <p className="text-xs text-[#FFB547]">
                      No hay números de WhatsApp de administradores configurados en este momento.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {whatsappAdmins.map((wa) => (
                        <a
                          key={wa.id}
                          href={buildWhatsappUrl(wa.phone, buildWhatsappOnlyText())}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 rounded-2xl border border-[#B6F23B]/45 bg-[#B6F23B]/10 px-4 py-3 text-xs font-bold text-[#B6F23B] hover:bg-[#B6F23B]/18 transition-colors"
                        >
                          <span className="inline-flex items-center gap-2">
                            <MessageCircle className="h-4 w-4" />
                            <span>Pagar con {wa.name}</span>
                          </span>
                          <span className="font-mono text-[11px] text-[#F4F6F8]">{wa.phone}</span>
                        </a>
                      ))}
                    </div>
                  )}

                  {accounts.length > 0 && (
                    <details className="border-t border-[#1A1E26] pt-3">
                      <summary className="flex items-center justify-between text-xs font-semibold text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer list-none">
                        <span>Ver tarjetas / números disponibles ({accounts.length})</span>
                        <ChevronDown className="h-4 w-4" />
                      </summary>
                      <div className="mt-2.5 space-y-2">
                        {accounts.map((acc) => {
                          const copyId = `wa-acc-${acc.id}`
                          return (
                            <div
                              key={acc.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[#1A1E26] bg-[#07080A] px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-mono font-bold text-[#F4F6F8] truncate">
                                  [{METHOD_META[acc.method]?.short ?? acc.method}] {acc.account_number}
                                </p>
                                <p className="text-[11px] text-[#9097A6] truncate">
                                  {acc.label}
                                  {acc.holder_name ? ` · ${acc.holder_name}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopy(copyId, acc.account_number)}
                                className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[#242933] bg-[#101215] px-2 py-1 text-[11px] font-semibold text-[#8FD3FF] cursor-pointer"
                              >
                                {copiedKey === copyId ? (
                                  <>
                                    <Check className="h-3 w-3 text-[#B6F23B]" />
                                    Copiado
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copiar
                                  </>
                                )}
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    </details>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Purchase History */}
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
        <h3 className="text-sm font-extrabold mb-2.5">Historial de solicitudes</h3>
        {purchasesLoading ? (
          <div className="h-14 animate-pulse rounded-xl bg-[#171A20]" />
        ) : purchases.length === 0 ? (
          <p className="text-xs text-[#9097A6]">Todavía no has enviado solicitudes de compra.</p>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {purchases.map((item) => {
              const badge = STATUS_BADGE[item.status]
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#F4F6F8]">
                      #{item.id} · {item.plan}{' '}
                      <span className="font-mono text-[#8FD3FF]">· {formatCup(item.price_cup)}</span>
                      {item.payment_method && (
                        <span className="ml-2 rounded border border-[#242933] bg-[#07080A] px-1.5 py-0.5 font-mono text-[10px] text-[#9097A6]">
                          {METHOD_META[item.payment_method as PaymentMethodId]?.short ?? item.payment_method}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#9097A6]">
                      {formatDateTime(item.created_at)}
                      {item.payment_ref ? ` · Ref: ${item.payment_ref}` : ''}
                      {item.admin_note ? ` · ${item.admin_note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.has_proof && (
                      <button
                        type="button"
                        disabled={loadingProofId === item.id}
                        onClick={() => void handleViewProof(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#242933] bg-[#07080A] px-2 py-1 text-[11px] font-semibold text-[#8FD3FF] hover:border-[#8FD3FF]/50 cursor-pointer"
                      >
                        <ImageIcon className="h-3 w-3" />
                        Captura
                      </button>
                    )}
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}>
                      {badge.label}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Lightbox Modal for Proof Image */}
      {viewingProofUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => {
            URL.revokeObjectURL(viewingProofUrl)
            setViewingProofUrl(null)
          }}
        >
          <div
            className="relative max-w-lg w-full rounded-3xl border border-[#242933] bg-[#101215] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(viewingProofUrl)
                setViewingProofUrl(null)
              }}
              aria-label="Cerrar captura"
              className="absolute right-4 top-4 rounded-full bg-[#07080A]/90 p-1.5 text-[#F4F6F8] hover:text-[#B6F23B] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={viewingProofUrl}
              alt="Comprobante de pago"
              className="max-h-[75vh] w-full rounded-2xl object-contain bg-[#07080A]"
            />
          </div>
        </div>
      )}
    </div>
  )
}
