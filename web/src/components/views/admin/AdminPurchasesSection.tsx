import { Check, Download, Loader2, X } from 'lucide-react'
import { useState } from 'react'
import {
  type AdminPurchasesResponse,
  approveAdminPurchase,
  exportAdminPurchasesCsv,
  rejectAdminPurchase,
} from '../../../lib/api/admin'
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

export function AdminPurchasesSection({
  data,
  onReload,
  onNotify,
}: {
  data: AdminPurchasesResponse
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [modes, setModes] = useState<Record<number, 'sumar' | 'nuevo'>>({})
  const [reasons, setReasons] = useState<Record<number, string>>({})
  const [busyId, setBusyId] = useState<number | null>(null)
  const [exporting, setExporting] = useState(false)

  const handleApprove = async (id: number) => {
    setBusyId(id)
    try {
      const mode = modes[id] ?? 'sumar'
      const res = await approveAdminPurchase(id, mode)
      onNotify(
        `Solicitud #${id} aprobada${res.mail_sent ? ' · correo enviado' : ''}.`,
      )
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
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
    } finally {
      setBusyId(null)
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Solicitudes de compra</h2>
          <p className="text-xs text-[#9097A6]">
            {data.pending.length} pendiente(s) por aprobar · Al aprobar se suman o activan días y GB
          </p>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-2 rounded-xl border border-[#242933] bg-[#101215] px-4 py-2 text-xs font-bold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
        >
          {exporting ? (
            <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5 text-[#8FD3FF]" />
          )}
          Exportar CSV
        </button>
      </div>

      {/* Pending Cards */}
      {data.pending.length === 0 ? (
        <div className="rounded-3xl border border-[#242933] bg-[#101215] p-6 text-xs text-[#9097A6]">
          No hay solicitudes pendientes en este momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data.pending.map((req) => {
            const busy = busyId === req.id
            const mode = modes[req.id] ?? 'sumar'
            return (
              <article
                key={req.id}
                className="rounded-3xl border border-[#242933] border-l-4 border-l-[#FFB547] bg-[#101215] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-bold text-[#F4F6F8] truncate">
                      {req.user_email}
                    </p>
                    <p className="text-[11px] text-[#9097A6] mt-0.5">
                      Solicitud #{req.id} · {formatDateTime(req.created_at)}
                    </p>
                  </div>
                  <span className="font-mono text-base font-black text-[#B6F23B] tabular-nums shrink-0">
                    {formatCup(req.price_cup)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#1A1E26] bg-[#07080A] p-3 text-xs">
                  <div>
                    <span className="block text-[10px] text-[#5D6575]">Plan</span>
                    <span className="font-bold text-[#F4F6F8]">{req.plan}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#5D6575]">Cuenta</span>
                    <span className="font-semibold text-[#8FD3FF]">
                      {req.user_has_active_plan ? 'Con plan activo (suma)' : 'Sin plan (nuevo)'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#5D6575]">Contacto</span>
                    <span className="text-[#F4F6F8]">{req.contact || 'Al correo'}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[#5D6575]">Nota</span>
                    <span className="text-[#9097A6]">{req.user_note || '—'}</span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Modo de aprobación"
                      value={mode}
                      disabled={busy}
                      onChange={(e) =>
                        setModes((prev) => ({
                          ...prev,
                          [req.id]: e.target.value === 'nuevo' ? 'nuevo' : 'sumar',
                        }))
                      }
                      className="rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8]"
                    >
                      <option value="sumar">Sumar al plan</option>
                      <option value="nuevo">Plan nuevo</option>
                    </select>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApprove(req.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B6F23B] py-2 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-60"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Aprobar y activar
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={300}
                      disabled={busy}
                      value={reasons[req.id] ?? ''}
                      onChange={(e) =>
                        setReasons((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Motivo si rechazas (opcional)"
                      className="flex-1 rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575]"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReject(req.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#FF6A55]/45 bg-[#FF6A55]/10 px-3.5 py-2 text-xs font-bold text-[#FF6A55] hover:bg-[#FF6A55]/18 cursor-pointer disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" />
                      Rechazar
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* History */}
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
        <h3 className="text-sm font-extrabold pb-3 border-b border-[#1A1E26]">
          Historial reciente ({data.history.length})
        </h3>
        {data.history.length === 0 ? (
          <p className="mt-4 text-xs text-[#9097A6]">Sin solicitudes resueltas todavía.</p>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {data.history.map((req) => {
              const badge = STATUS_BADGE[req.status] ?? STATUS_BADGE.pending
              return (
                <div
                  key={req.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[#5D6575]">#{req.id}</span>
                      <span className="font-mono font-bold text-[#F4F6F8] truncate">
                        {req.user_email}
                      </span>
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-1 text-[#9097A6]">
                      {req.plan} · {formatDateTime(req.resolved_at ?? req.created_at)}
                      {req.resolved_by ? ` · por ${req.resolved_by}` : ''}
                    </p>
                    {req.admin_note && (
                      <p className="mt-0.5 text-[#8FD3FF]">Nota: {req.admin_note}</p>
                    )}
                  </div>
                  <span className="font-mono font-bold text-[#F4F6F8] tabular-nums shrink-0">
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
