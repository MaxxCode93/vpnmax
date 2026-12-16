import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { Tunnel } from '@/components/ui/Tunnel'
import { ApiError } from '@/lib/api/client'
import { safeRedirect, validateEmail, validatePassword, type AuthMode } from '@/lib/validation'
import { login, register } from './session'
import { useAuthStatus } from './useAuthStatus'

const copy = {
  login: {
    title: 'Entrar',
    lead: 'Usa el correo y la contraseña de tu cuenta de VPN Max.',
    submit: 'Entrar',
    pending: 'Entrando…',
    altText: '¿Aún no tienes cuenta?',
    altLink: 'Crear cuenta',
    altTo: '/registro',
  },
  register: {
    title: 'Crear cuenta',
    lead: 'Es la misma cuenta que usas en la app de Android.',
    submit: 'Crear cuenta',
    pending: 'Creando cuenta…',
    altText: '¿Ya tienes cuenta?',
    altLink: 'Entrar',
    altTo: '/entrar',
  },
} satisfies Record<AuthMode, Record<string, string>>

interface FieldErrors {
  email?: string
  password?: string
}

export function AuthForm({ mode }: { mode: AuthMode }) {
  const status = useAuthStatus()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const text = copy[mode]

  // Si la sesión ya está abierta (o se acaba de abrir), se va al destino recordado.
  if (status === 'authed') {
    const from = (location.state as { from?: unknown } | null)?.from
    return <Navigate to={safeRedirect(from)} replace />
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: FieldErrors = {
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password, mode) ?? undefined,
    }
    setErrors(next)
    setFormError(null)
    if (next.email || next.password) return

    setPending(true)
    try {
      const action = mode === 'login' ? login : register
      await action(email.trim(), password)
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.detail : 'No se pudo completar la acción. Inténtalo de nuevo.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="mx-auto grid max-w-5xl overflow-hidden rounded-xl border border-line bg-panel lg:grid-cols-2">
      <aside className="relative flex min-h-48 items-end overflow-hidden bg-ink p-8">
        <Tunnel />
        <p className="relative text-4xl leading-none font-black tracking-tighter sm:text-6xl">
          {mode === 'login' ? 'Qué bueno verte de vuelta.' : 'Tu túnel empieza aquí.'}
        </p>
      </aside>
      <div className="p-6 sm:p-10">
      <h1 className="text-4xl font-black tracking-tight">{text.title}</h1>
      <p className="mt-3 text-muted">{text.lead}</p>

      <div className="mt-8">
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <Field
            label="Correo"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={errors.email}
          />
          <div className="space-y-3">
            <Field
              label="Contraseña"
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={errors.password}
              hint={mode === 'register' ? 'Mínimo 8 caracteres.' : undefined}
            />
            <label className="flex items-center gap-2 text-sm text-muted">
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(event) => setShowPassword(event.target.checked)}
                className="size-4 accent-signal"
              />
              Mostrar contraseña
            </label>
          </div>

          {formError && (
            <p role="alert" className="rounded-sm border border-coral px-4 py-3 text-sm text-coral">
              {formError}
            </p>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? text.pending : text.submit}
          </Button>
        </form>
      </div>

      <p className="mt-6 text-sm text-muted">
        {text.altText}{' '}
        <Link
          to={text.altTo}
          className="rounded-xs font-semibold text-fg underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice"
        >
          {text.altLink}
        </Link>
      </p>
      </div>
    </section>
  )
}
