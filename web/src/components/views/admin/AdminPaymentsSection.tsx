import {
  CreditCard,
  Loader2,
  MessageCircle,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import {
  type AdminPaymentConfigResponse,
  createAdminPaymentAccount,
  createAdminWhatsapp,
  deleteAdminPaymentAccount,
  deleteAdminWhatsapp,
  updateAdminPaymentAccount,
  updateAdminPaymentSettings,
  updateAdminWhatsapp,
} from '../../../lib/api/admin'
import { formatApiError } from '../../../lib/api/errors'
import type { PaymentMethodId } from '../../../lib/api/types'

const METHOD_LABEL: Record<PaymentMethodId, string> = {
  bandec: 'BANDEC',
  bpa: 'BPA',
  saldo_movil: 'Saldo móvil',
}

export function AdminPaymentsSection({
  config,
  onReload,
  onNotify,
}: {
  config: AdminPaymentConfigResponse
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [method, setMethod] = useState<PaymentMethodId>('bandec')
  const [label, setLabel] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [holderName, setHolderName] = useState('')
  const [instructions, setInstructions] = useState('')
  const [savingAcc, setSavingAcc] = useState(false)

  const [waName, setWaName] = useState('')
  const [waPhone, setWaPhone] = useState('')
  const [savingWa, setSavingWa] = useState(false)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const handleToggleMode = async (mode: 'proof' | 'whatsapp') => {
    setBusyKey(`mode-${mode}`)
    try {
      const nextProof = mode === 'proof' ? !config.proof_method_enabled : config.proof_method_enabled
      const nextWa = mode === 'whatsapp' ? !config.whatsapp_method_enabled : config.whatsapp_method_enabled
      await updateAdminPaymentSettings({
        proof_method_enabled: nextProof,
        whatsapp_method_enabled: nextWa,
      })
      onNotify('Modos de pago actualizados.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingAcc(true)
    try {
      await createAdminPaymentAccount({
        method,
        label: label.trim() || METHOD_LABEL[method],
        account_number: accountNumber.trim(),
        holder_name: holderName.trim() || null,
        instructions: instructions.trim() || null,
        is_active: true,
      })
      setLabel('')
      setAccountNumber('')
      setHolderName('')
      setInstructions('')
      onNotify('Cuenta de pago agregada.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setSavingAcc(false)
    }
  }

  const handleToggleAccount = async (acc: AdminPaymentConfigResponse['accounts'][number]) => {
    setBusyKey(`acc-${acc.id}`)
    try {
      await updateAdminPaymentAccount(acc.id, {
        method: acc.method,
        label: acc.label,
        account_number: acc.account_number,
        holder_name: acc.holder_name ?? null,
        instructions: acc.instructions ?? null,
        is_active: !acc.is_active,
      })
      onNotify(acc.is_active ? 'Cuenta desactivada.' : 'Cuenta activada.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteAccount = async (id: number) => {
    setBusyKey(`del-acc-${id}`)
    try {
      await deleteAdminPaymentAccount(id)
      onNotify('Cuenta eliminada.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  const handleAddWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingWa(true)
    try {
      await createAdminWhatsapp({
        name: waName.trim(),
        phone: waPhone.trim(),
        is_active: true,
      })
      setWaName('')
      setWaPhone('')
      onNotify('Número de WhatsApp agregado.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setSavingWa(false)
    }
  }

  const handleToggleWa = async (wa: AdminPaymentConfigResponse['whatsapp_admins'][number]) => {
    setBusyKey(`wa-${wa.id}`)
    try {
      await updateAdminWhatsapp(wa.id, {
        name: wa.name,
        phone: wa.phone,
        is_active: !wa.is_active,
      })
      onNotify(wa.is_active ? 'WhatsApp desactivado.' : 'WhatsApp activado.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  const handleDeleteWa = async (id: number) => {
    setBusyKey(`del-wa-${id}`)
    try {
      await deleteAdminWhatsapp(id)
      onNotify('WhatsApp eliminado.')
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Global Payment Modes Toggle */}
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold">Modos de pago habilitados</h2>
          <p className="text-xs text-[#9097A6] mt-0.5">
            Activa o desactiva cada método en la pestaña Planes (Web y App Android).
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busyKey === 'mode-proof'}
            onClick={() => void handleToggleMode('proof')}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
              config.proof_method_enabled
                ? 'border-[#B6F23B]/45 bg-[#B6F23B]/12 text-[#B6F23B]'
                : 'border-[#FF6A55]/40 bg-[#FF6A55]/10 text-[#FF6A55]'
            }`}
          >
            <span>Pagar y enviar comprobante:</span>
            <span>{config.proof_method_enabled ? 'Habilitado' : 'Deshabilitado'}</span>
          </button>
          <button
            type="button"
            disabled={busyKey === 'mode-whatsapp'}
            onClick={() => void handleToggleMode('whatsapp')}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
              config.whatsapp_method_enabled
                ? 'border-[#B6F23B]/45 bg-[#B6F23B]/12 text-[#B6F23B]'
                : 'border-[#FF6A55]/40 bg-[#FF6A55]/10 text-[#FF6A55]'
            }`}
          >
            <span>Pagar vía WhatsApp:</span>
            <span>{config.whatsapp_method_enabled ? 'Habilitado' : 'Deshabilitado'}</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Payment Accounts (BANDEC / BPA / Saldo móvil) */}
      <section className="lg:col-span-7 rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-4">
        <div>
          <h2 className="text-base font-extrabold">Cuentas receptoras de pago</h2>
          <p className="text-xs text-[#9097A6] mt-0.5">
            Agrega varias tarjetas BANDEC, BPA o números de saldo móvil. Solo las activas se muestran en Planes.
          </p>
        </div>

        <form onSubmit={(e) => void handleAddAccount(e)} className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">Vía</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethodId)}
                className="w-full rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 text-xs text-[#F4F6F8] focus:border-[#B6F23B] focus:outline-none"
              >
                <option value="bandec">BANDEC</option>
                <option value="bpa">BPA</option>
                <option value="saldo_movil">Saldo móvil</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">Etiqueta</label>
              <input
                type="text"
                required
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={method === 'saldo_movil' ? 'Ej. Saldo Admin 1' : 'Ej. Tarjeta CUP'}
                className="w-full rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">
                {method === 'saldo_movil' ? 'Teléfono receptor *' : 'Número de tarjeta *'}
              </label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={64}
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder={method === 'saldo_movil' ? '+53 5XXXXXXX' : '9204 XXXX XXXX XXXX'}
                className="w-full rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 font-mono text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              maxLength={120}
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder="Titular / alias (opcional)"
              className="rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
            />
            <input
              type="text"
              maxLength={255}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Nota/instrucción extra (opcional)"
              className="rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingAcc}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-60"
          >
            {savingAcc ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Agregar cuenta
          </button>
        </form>

        {config.accounts.length === 0 ? (
          <p className="text-xs text-[#9097A6]">No hay cuentas configuradas todavía.</p>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {config.accounts.map((acc) => (
              <div key={acc.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#242933] bg-[#07080A] text-[#8FD3FF]">
                    {acc.method === 'saldo_movil' ? (
                      <Smartphone className="h-4 w-4 text-[#B6F23B]" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-[#F4F6F8] truncate">
                      [{METHOD_LABEL[acc.method]}] {acc.account_number}
                    </p>
                    <p className="text-[11px] text-[#9097A6] truncate">
                      {acc.label}
                      {acc.holder_name ? ` · ${acc.holder_name}` : ''}
                      {acc.instructions ? ` · ${acc.instructions}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey === `acc-${acc.id}`}
                    onClick={() => void handleToggleAccount(acc)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      acc.is_active
                        ? 'border-[#B6F23B]/40 bg-[#B6F23B]/10 text-[#B6F23B]'
                        : 'border-[#242933] bg-[#07080A] text-[#9097A6]'
                    }`}
                  >
                    {acc.is_active ? 'Activa' : 'Inactiva'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `del-acc-${acc.id}`}
                    onClick={() => void handleDeleteAccount(acc.id)}
                    aria-label="Eliminar cuenta"
                    className="rounded-lg border border-[#FF6A55]/40 p-1.5 text-[#FF6A55] hover:bg-[#FF6A55]/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Admin WhatsApp Contacts */}
      <section className="lg:col-span-5 rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-4">
        <div>
          <h2 className="text-base font-extrabold">WhatsApp de admins</h2>
          <p className="text-xs text-[#9097A6] mt-0.5">
            Los usuarios podrán enviar sus capturas y detalles directamente a cualquiera de estos números.
          </p>
        </div>

        <form onSubmit={(e) => void handleAddWhatsapp(e)} className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 p-4 space-y-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">Nombre / alias *</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={waName}
              onChange={(e) => setWaName(e.target.value)}
              placeholder="Ej. Admin Maxwell"
              className="w-full rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">Número WhatsApp (con código país) *</label>
            <input
              type="text"
              required
              minLength={6}
              maxLength={32}
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder="+535XXXXXXX"
              className="w-full rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 font-mono text-xs text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#B6F23B] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingWa}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-60"
          >
            {savingWa ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Agregar WhatsApp
          </button>
        </form>

        {config.whatsapp_admins.length === 0 ? (
          <p className="text-xs text-[#9097A6]">No hay números de WhatsApp configurados todavía.</p>
        ) : (
          <div className="divide-y divide-[#1A1E26]">
            {config.whatsapp_admins.map((wa) => (
              <div key={wa.id} className="flex items-center justify-between gap-2 py-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MessageCircle className="h-4 w-4 text-[#B6F23B] shrink-0" />
                  <div className="min-w-0">
                    <p className="font-bold text-[#F4F6F8] truncate">{wa.name}</p>
                    <p className="font-mono text-[11px] text-[#8FD3FF] truncate">{wa.phone}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyKey === `wa-${wa.id}`}
                    onClick={() => void handleToggleWa(wa)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      wa.is_active
                        ? 'border-[#B6F23B]/40 bg-[#B6F23B]/10 text-[#B6F23B]'
                        : 'border-[#242933] bg-[#07080A] text-[#9097A6]'
                    }`}
                  >
                    {wa.is_active ? 'Activo' : 'Inactivo'}
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `del-wa-${wa.id}`}
                    onClick={() => void handleDeleteWa(wa.id)}
                    aria-label="Eliminar WhatsApp"
                    className="rounded-lg border border-[#FF6A55]/40 p-1.5 text-[#FF6A55] hover:bg-[#FF6A55]/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      </div>
    </div>
  )
}
