import {
  Check,
  Download,
  Hand,
  Image as ImageIcon,
  Loader2,
  Lock,
  Unlock,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  type AdminPurchasesResponse,
  approveAdminPurchase,
  claimAdminPurchase,
  exportAdminPurchasesCsv,
  rejectAdminPurchase,
  releaseAdminPurchase,
} from '../../../lib/api/admin'
import { fetchPurchaseProofBlobUrl } from '../../../lib/api/client'
import { formatApiError } from '../../../lib/api/errors'
import type { PurchaseStatus } from '../../../lib/api/types'
import { formatCup, formatDateTime } from '../../../lib/format'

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

const METHOD_LABEL: Record<string, string> = {
  bandec: 'BANDEC',
  bpa: 'BPA',
  saldo_movil: 'Saldo móvil',
}

export function AdminPurchasesSection({
  adminEmail,
  data,
  onReload,
  onNotify,
}: {
  adminEmail: string
  data: AdminPurchasesResponse
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [modes, setModes] = useState<Record<number, 'sumar' | 'nuevo'>>({})
  const [reasons, setReasons] = useState<Record<number, string>>({})
  const [busyId, setBusyId] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)
  const [viewingProofUrl, setViewingProofUrl] = useState<string | null>(null)
  const [loadingProofId, setLoadingProofId] = useState<number | null>(null)

  useEffect(() => {
    return () => {
      if (viewingProofUrl) URL.revokeObjectURL(viewingProofUrl)
    }
  }, [viewingProofUrl])

  const handleClaim = async (id: number) => {
    setBusyId(id)
    try {
      await claimAdminPurchase(id)
      onNotify(`Solicitud #${id} tomada para revisión.`)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
      await onReload()
    } finally {
      setBusyId(null)
    }
  }

  const handleRelease = async (id: number) => {
    setBusyId(id)
    try {
      await releaseAdminPurchase(id)
      onNotify(`Solicitud #${id} liberada.`)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyId(null)
    }
  }

  const handleApprove = async (id: number) => {
    setBusyId(id)
    try {
      const mode = modes[id] ?? 'sumar'
      const res = await approveAdminPurchase(id, mode)
      onNotify(
        res.mail_sent
          ? `Solicitud #${id} aprobada y notificada por correo.`
          : `Solicitud #${id} aprobada.`,
      )
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
      await onReload()
    } finally {
      setBusyId(null)
    }
  }

  const handleReject = async (id: number) => {
    setBusyId(id)
    try {
      await rejectAdminPurchase(id, reasons[id] ?? '')
      onNotify(`Solicitud #${id} rechazada.`)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
      await onReload()
    } finally {
      setBusyId(null)
    }
  }

  const handleViewProof = async (requestId: number) => {
    setLoadingProofId(requestId)
    try {
      const url = await fetchPurchaseProofBlobUrl(requestId)
      if (viewingProofUrl) URL.revokeObjectURL(viewingProofUrl)
      setViewingProofUrl(url)
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setLoadingProofId(null)
    }
  }

  const handleExportCsv = async () => {
    setExporting(true)
    try {
      const csv = await exportAdminPurchasesCsv()
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'solicitudes.csv'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Pending Queue */}
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold">Solicitudes pendientes</h2>
            <p className="text-xs text-[#9097A6]">
              {data.pending.length === 0
                ? 'No hay solicitudes esperando aprobación.'
                : `${data.pending.length} esperando verificación manual. Toma la solicitud antes de aprobar para evitar choques entre admins.`}
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-semibold text-[#8FD3FF] hover:border-[#8FD3FF]/50 cursor-pointer"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Exportar CSV
          </button>
        </div>

        {data.pending.length > 0 && (
          <div className="space-y-3">
            {data.pending.map((item) => {
              const busy = busyId === item.id
              const mode = modes[item.id] ?? 'sumar'
              const claimedByOther = Boolean(item.claimed_by && item.claimed_by !== adminEmail)
              const claimedByMe = item.claimed_by === adminEmail

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    claimedByOther
                      ? 'border-[#FFB547]/45 bg-[#07080A]/90'
                      : claimedByMe
                        ? 'border-[#B6F23B]/45 bg-[#07080A]/90'
                        : 'border-[#242933] bg-[#07080A]/90'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-[#F4F6F8] truncate">
                          #{item.id} · {item.user_email}
                        </p>
                        {item.payment_method && (
                          <span className="rounded-md border border-[#8FD3FF]/40 bg-[#8FD3FF]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#8FD3FF]">
                            {METHOD_LABEL[item.payment_method] ?? item.payment_method}
                          </span>
                        )}
                        {claimedByMe && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#B6F23B]/40 bg-[#B6F23B]/10 px-2 py-0.5 text-[10px] font-bold text-[#B6F23B]">
                            <Lock className="h-2.5 w-2.5" />
                            En tu revisión
                          </span>
                        )}
                        {claimedByOther && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#FFB547]/40 bg-[#FFB547]/10 px-2 py-0.5 text-[10px] font-bold text-[#FFB547]">
                            <Lock className="h-2.5 w-2.5" />
                            Atendida por {item.claimed_by}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#9097A6] mt-0.5">
                        Plan <span className="text-[#F4F6F8] font-semibold">{item.plan}</span> ·{' '}
                        <span className="font-mono text-[#B6F23B]">{formatCup(item.price_cup)}</span> ·{' '}
                        {formatDateTime(item.created_at)}
                      </p>
                      {(item.payment_ref || item.contact || item.user_note) && (
                        <p className="mt-1 text-xs text-[#8FD3FF]">
                          {item.payment_ref ? `Ref: ${item.payment_ref}` : ''}
                          {item.payment_ref && (item.contact || item.user_note) ? ' · ' : ''}
                          {item.contact ? `Contacto: ${item.contact}` : ''}
                          {item.contact && item.user_note ? ' · ' : ''}
                          {item.user_note ? `Nota: ${item.user_note}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.has_proof && (
                        <button
                          type="button"
                          disabled={loadingProofId === item.id}
                          onClick={() => void handleViewProof(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#242933] bg-[#101215] px-3 py-1.5 text-xs font-semibold text-[#8FD3FF] hover:border-[#8FD3FF]/50 cursor-pointer"
                        >
                          {loadingProofId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
                          ) : (
                            <ImageIcon className="h-3.5 w-3.5" />
                          )}
                          Ver captura
                        </button>
                      )}

                      {!item.claimed_by ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleClaim(item.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#B6F23B]/45 bg-[#B6F23B]/10 px-3 py-1.5 text-xs font-bold text-[#B6F23B] hover:bg-[#B6F23B]/20 cursor-pointer disabled:opacity-50"
                        >
                          <Hand className="h-3.5 w-3.5" />
                          Tomar
                        </button>
                      ) : claimedByMe ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRelease(item.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#242933] bg-[#101215] px-3 py-1.5 text-xs font-semibold text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer disabled:opacity-50"
                        >
                          <Unlock className="h-3.5 w-3.5" />
                          Liberar
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {item.user_has_active_plan && (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[#9097A6]">Tiene plan activo:</span>
                      <button
                        type="button"
                        onClick={() => setModes((p) => ({ ...p, [item.id]: 'sumar' }))}
                        className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                          mode === 'sumar'
                            ? 'bg-[#B6F23B]/15 text-[#B6F23B] border border-[#B6F23B]/40'
                            : 'bg-[#101215] text-[#9097A6] border border-[#242933]'
                        }`}
                      >
                        Sumar al plan actual
                      </button>
                      <button
                        type="button"
                        onClick={() => setModes((p) => ({ ...p, [item.id]: 'nuevo' }))}
                        className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                          mode === 'nuevo'
                            ? 'bg-[#8FD3FF]/15 text-[#8FD3FF] border border-[#8FD3FF]/40'
                            : 'bg-[#101215] text-[#9097A6] border border-[#242933]'
                        }`}
                      >
                        Sustituir por nuevo
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={300}
                      disabled={claimedByOther}
                      value={reasons[item.id] ?? ''}
                      onChange={(e) => setReasons((p) => ({ ...p, [item.id]: e.target.value }))}
                      placeholder="Motivo si se rechaza (opcional)"
                      className="flex-1 rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#FF6A55] focus:outline-none disabled:opacity-50"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy || claimedByOther}
                        onClick={() => void handleApprove(item.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-45"
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Aprobar
                      </button>
                      <button
                        type="button"
                        disabled={busy || claimedByOther}
                        onClick={() => void handleReject(item.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#FF6A55]/45 bg-[#FF6A55]/10 px-4 py-2 text-xs font-bold text-[#FF6A55] hover:bg-[#FF6A55]/18 cursor-pointer disabled:opacity-45"
                      >
                        <X className="h-3.5 w-3.5" />
                        Rechazar
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* History */}
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-3">
        <h3 className="text-sm font-extrabold">Historial reciente</h3>
        {data.history.length === 0 ? (
          <p className="text-xs text-[#9097A6]">Sin historial todavía.</p>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {data.history.map((item) => {
              const badge = STATUS_BADGE[item.status]
              return (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#F4F6F8] truncate">
                      #{item.id} · {item.user_email} ·{' '}
                      <span className="text-[#8FD3FF]">{item.plan}</span> ({formatCup(item.price_cup)})
                    </p>
                    <p className="text-[11px] text-[#9097A6]">
                      {formatDateTime(item.resolved_at ?? item.created_at)}
                      {item.payment_method ? ` · ${METHOD_LABEL[item.payment_method] ?? item.payment_method}` : ''}
                      {item.payment_ref ? ` · Ref: ${item.payment_ref}` : ''}
                      {item.resolved_by ? ` · por ${item.resolved_by}` : ''}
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
