import {
  Check,
  Loader2,
  Mail,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  type AdminEmailTemplateItem,
  type AdminEmailTemplatesResponse,
  resetAdminEmailTemplate,
  testAdminEmailTemplate,
  updateAdminEmailTemplate,
} from '../../../lib/api/admin'
import { formatApiError } from '../../../lib/api/errors'

interface DraftState {
  enabled: boolean
  send_html: boolean
  subject: string
  body_text: string
}

export function AdminEmailsSection({
  data,
  onReload,
  onNotify,
}: {
  data: AdminEmailTemplatesResponse
  onReload: () => Promise<void>
  onNotify: (msg: string, isError?: boolean) => void
}) {
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({})
  const [busyKey, setBusyKey] = useState<string | null>(null)

  useEffect(() => {
    const next: Record<string, DraftState> = {}
    for (const item of data.items) {
      next[item.key] = {
        enabled: item.enabled,
        send_html: item.send_html,
        subject: item.subject,
        body_text: item.body_text,
      }
    }
    setDrafts(next)
  }, [data.items])

  const updateDraft = (key: string, patch: Partial<DraftState>) => {
    setDrafts((prev) => {
      const cur = prev[key]
      if (!cur) return prev
      return { ...prev, [key]: { ...cur, ...patch } }
    })
  }

  const handleSave = async (item: AdminEmailTemplateItem) => {
    const d = drafts[item.key]
    if (!d) return
    setBusyKey(`save-${item.key}`)
    try {
      await updateAdminEmailTemplate(item.key, d)
      onNotify(`Plantilla «${item.name}» guardada.`)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  const handleToggleEnabled = async (item: AdminEmailTemplateItem) => {
    const d = drafts[item.key]
    if (!d) return
    const nextEnabled = !d.enabled
    updateDraft(item.key, { enabled: nextEnabled })
    setBusyKey(`toggle-${item.key}`)
    try {
      await updateAdminEmailTemplate(item.key, { ...d, enabled: nextEnabled })
      onNotify(nextEnabled ? `Envío de «${item.name}» habilitado.` : `Envío de «${item.name}» deshabilitado.`)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  const handleReset = async (item: AdminEmailTemplateItem) => {
    setBusyKey(`reset-${item.key}`)
    try {
      await resetAdminEmailTemplate(item.key)
      onNotify(`Plantilla «${item.name}» restaurada por defecto.`)
      await onReload()
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  const handleTest = async (item: AdminEmailTemplateItem) => {
    setBusyKey(`test-${item.key}`)
    try {
      const res = await testAdminEmailTemplate(item.key)
      onNotify(`Correo de prueba enviado a ${res.to}.`)
    } catch (err) {
      onNotify(formatApiError(err), true)
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold">Gestión de correos y plantillas</h2>
          <p className="text-xs text-[#9097A6] mt-0.5">
            Activa o desactiva cada correo automático, elige si se envía en HTML o texto plano y edita su contenido.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-bold ${
            data.smtp_configured
              ? 'border-[#B6F23B]/40 bg-[#B6F23B]/10 text-[#B6F23B]'
              : 'border-[#FFB547]/40 bg-[#FFB547]/10 text-[#FFB547]'
          }`}
        >
          <Mail className="h-3.5 w-3.5" />
          {data.smtp_configured ? 'SMTP activo' : 'SMTP sin configurar'}
        </span>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {data.items.map((item) => {
          const d = drafts[item.key] ?? {
            enabled: item.enabled,
            send_html: item.send_html,
            subject: item.subject,
            body_text: item.body_text,
          }
          const isSaving = busyKey === `save-${item.key}`
          const isToggling = busyKey === `toggle-${item.key}`
          const isResetting = busyKey === `reset-${item.key}`
          const isTesting = busyKey === `test-${item.key}`

          return (
            <section
              key={item.key}
              className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5 space-y-3.5 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-[#F4F6F8]">{item.name}</h3>
                    <p className="text-[11px] text-[#9097A6] mt-0.5">{item.description}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isToggling}
                      onClick={() => void handleToggleEnabled(item)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        d.enabled
                          ? 'border-[#B6F23B]/45 bg-[#B6F23B]/12 text-[#B6F23B]'
                          : 'border-[#FF6A55]/45 bg-[#FF6A55]/10 text-[#FF6A55]'
                      }`}
                    >
                      {d.enabled && <Check className="h-3 w-3" />}
                      {d.enabled ? 'Habilitado' : 'Deshabilitado'}
                    </button>
                  </div>
                </div>

                {/* Format selector */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1A1E26] bg-[#07080A]/80 px-3 py-2 text-xs">
                  <span className="text-[#9097A6]">Formato de envío:</span>
                  <div className="inline-flex rounded-lg border border-[#242933] bg-[#101215] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => updateDraft(item.key, { send_html: true })}
                      className={`rounded-md px-2.5 py-0.5 cursor-pointer ${
                        d.send_html ? 'bg-[#8FD3FF]/15 text-[#8FD3FF]' : 'text-[#9097A6]'
                      }`}
                    >
                      HTML + Texto
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDraft(item.key, { send_html: false })}
                      className={`rounded-md px-2.5 py-0.5 cursor-pointer ${
                        !d.send_html ? 'bg-[#8FD3FF]/15 text-[#8FD3FF]' : 'text-[#9097A6]'
                      }`}
                    >
                      Solo texto
                    </button>
                  </div>
                </div>

                {/* Subject */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">Asunto</label>
                  <input
                    type="text"
                    maxLength={180}
                    value={d.subject}
                    onChange={(e) => updateDraft(item.key, { subject: e.target.value })}
                    className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs text-[#F4F6F8] focus:border-[#B6F23B] focus:outline-none"
                  />
                </div>

                {/* Body */}
                <div>
                  <label className="block text-[11px] font-semibold text-[#9097A6] mb-1">Cuerpo del correo</label>
                  <textarea
                    rows={4}
                    maxLength={4000}
                    value={d.body_text}
                    onChange={(e) => updateDraft(item.key, { body_text: e.target.value })}
                    className="w-full rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 font-mono text-xs text-[#F4F6F8] leading-relaxed focus:border-[#B6F23B] focus:outline-none"
                  />
                </div>

                {item.placeholders && (
                  <p className="text-[11px] text-[#5D6575]">
                    Variables: <span className="font-mono text-[#8FD3FF]">{item.placeholders}</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1A1E26]">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSave(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23B] px-3.5 py-2 text-xs font-extrabold text-[#0B1203] hover:brightness-105 cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Guardar
                </button>
                <button
                  type="button"
                  disabled={isTesting || !data.smtp_configured}
                  onClick={() => void handleTest(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-semibold text-[#8FD3FF] hover:border-[#8FD3FF]/50 cursor-pointer disabled:opacity-50"
                >
                  {isTesting ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Probar
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => void handleReset(item)}
                  className="ml-auto inline-flex items-center gap-1 rounded-xl border border-[#242933] bg-[#07080A] px-3 py-2 text-xs font-semibold text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer disabled:opacity-50"
                >
                  {isResetting ? <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                  Restaurar
                </button>
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
