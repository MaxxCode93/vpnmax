import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { webLogin, webRegister } from '../../lib/api/client'
import { formatAuthError, PUBLIC_SERVER_NAME } from '../../lib/api/errors'
import type { AuthStatus } from '../../lib/api/types'
import { LogoM } from '../ui/BrandMark'

export function AuthModal({
  open,
  initialMode,
  authStatus,
  onClose,
  onSuccess,
}: {
  open: boolean
  initialMode: 'login' | 'register'
  authStatus?: AuthStatus
  onClose: () => void
  onSuccess: () => void
}) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileReady, setTurnstileReady] = useState(false)
  const turnstileRef = useRef<HTMLDivElement | null>(null)
  const turnstileWidgetId = useRef<string | null>(null)
  const siteKey = authStatus?.turnstile_site_key ?? null
  const needTurnstile =
    Boolean(siteKey) &&
    (mode === 'login'
      ? authStatus?.turnstile_login_enabled !== false
      : authStatus?.turnstile_register_enabled !== false)

  useEffect(() => {
    setMode(authStatus?.maintenance_mode || authStatus?.register_enabled === false ? 'login' : initialMode)
    setFieldError(null)
    setServerError(null)
    setTurnstileToken(null)
    setTurnstileReady(false)
  }, [initialMode, open, authStatus?.maintenance_mode, authStatus?.register_enabled])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, submitting, onClose])


  useEffect(() => {
    if (!open || !needTurnstile || !siteKey) return
    setTurnstileReady(false)
    let cancelled = false

    const renderWidget = () => {
      if (cancelled || !turnstileRef.current) return
      const ts = (window as unknown as {
        turnstile?: {
          render: (el: HTMLElement, opts: Record<string, unknown>) => string
          remove: (id: string) => void
        }
      }).turnstile
      if (!ts) return
      if (turnstileWidgetId.current) {
        try { ts.remove(turnstileWidgetId.current) } catch { /* ignore */ }
        turnstileWidgetId.current = null
      }
      setTurnstileReady(true)
      turnstileWidgetId.current = ts.render(turnstileRef.current, {
        sitekey: siteKey,
        theme: 'dark',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(null),
        'error-callback': () => setTurnstileToken(null),
      })
    }

    const existing = document.querySelector('script[data-cf-turnstile="1"]') as HTMLScriptElement | null
    if ((window as unknown as { turnstile?: unknown }).turnstile) {
      renderWidget()
    } else if (existing) {
      existing.addEventListener('load', renderWidget, { once: true })
    } else {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.dataset.cfTurnstile = '1'
      script.addEventListener('load', renderWidget, { once: true })
      document.head.appendChild(script)
    }

    return () => {
      cancelled = true
      const ts = (window as unknown as { turnstile?: { remove: (id: string) => void } }).turnstile
      if (ts && turnstileWidgetId.current) {
        try { ts.remove(turnstileWidgetId.current) } catch { /* ignore */ }
        turnstileWidgetId.current = null
      }
    }
  }, [open, siteKey, needTurnstile, mode])

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFieldError(null)
    setServerError(null)

    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFieldError('Escribe un correo electrónico válido.')
      return
    }
    if (password.length < 8 || password.length > 128) {
      setFieldError('Usa al menos 8 caracteres para la contraseña.')
      return
    }

    if (needTurnstile && !turnstileToken) {
      setFieldError('Completa la verificación de seguridad.')
      return
    }
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await webLogin({ email: cleanEmail, password, turnstile_token: turnstileToken })
      } else {
        await webRegister({ email: cleanEmail, password, turnstile_token: turnstileToken })
      }
      onSuccess()
    } catch (err) {
      setServerError(formatAuthError(err, mode))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!submitting) onClose()
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[#242933] bg-[#101215] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <LogoM size={28} />
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-[#F4F6F8]">
                {mode === 'login' ? 'Entrar a VPN Max' : 'Crear cuenta'}
              </h2>
              <p className="font-mono text-[11px] text-[#5D6575]">{PUBLIC_SERVER_NAME}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#242933] bg-[#07080A] text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Switch Mode */}
        <div className="mt-5 grid grid-cols-2 rounded-2xl border border-[#242933] bg-[#07080A] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              setMode('login')
              setFieldError(null)
              setServerError(null)
            }}
            className={`rounded-xl py-2 cursor-pointer transition-colors ${
              mode === 'login'
                ? 'bg-[#B6F23B]/15 text-[#B6F23B]'
                : 'text-[#9097A6] hover:text-[#F4F6F8]'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            disabled={Boolean(authStatus?.maintenance_mode || authStatus?.register_enabled === false)}
            onClick={() => {
              setMode('register')
              setFieldError(null)
              setServerError(null)
            }}
            className={`rounded-xl py-2 cursor-pointer transition-colors ${
              mode === 'register'
                ? 'bg-[#B6F23B]/15 text-[#B6F23B]'
                : 'text-[#9097A6] hover:text-[#F4F6F8]'
            }`}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#FF6A55]/50 bg-[#FF6A55]/10 px-3.5 py-3 text-xs text-[#F4F6F8]"
            >
              <AlertCircle className="h-4 w-4 text-[#FF6A55] shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-[#9097A6]">
              Correo electrónico
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D6575]" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full rounded-xl border border-[#242933] bg-[#07080A] py-2.5 pl-10 pr-3.5 text-sm text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#8FD3FF] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-pass" className="block text-xs font-semibold text-[#9097A6]">
              Contraseña
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5D6575]" />
              <input
                id="auth-pass"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className="w-full rounded-xl border border-[#242933] bg-[#07080A] py-2.5 pl-10 pr-10 text-sm text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#8FD3FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5D6575] hover:text-[#F4F6F8] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {fieldError && (
              <p className="mt-1.5 text-xs font-medium text-[#FF6A55]">{fieldError}</p>
            )}
          </div>

          {needTurnstile && (
            <div className="pt-1 space-y-2">
              {!turnstileReady && (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-[#242933] bg-[#07080A] py-4 text-xs text-[#9097A6]">
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin text-[#8FD3FF]" />
                  <span>Cargando verificación de seguridad…</span>
                </div>
              )}
              <div className="flex justify-center">
                <div ref={turnstileRef} />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (needTurnstile && !turnstileToken)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#B6F23B] py-3 text-sm font-extrabold text-[#0B1203] hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 motion-safe:animate-spin" />}
            {submitting
              ? mode === 'login'
                ? 'Entrando…'
                : 'Creando cuenta…'
              : mode === 'login'
                ? 'Entrar'
                : 'Crear cuenta'}
          </button>
        </form>
      </div>
    </div>
  )
}
