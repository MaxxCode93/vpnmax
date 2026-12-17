import { Mail, ShieldCheck } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { APK_DOWNLOAD_URL, probeHealth } from '../../lib/api/client'
import { PUBLIC_SERVER_NAME } from '../../lib/api/errors'
import { AndroidEmblem, LogoM, StatusDot, type Tone } from './BrandMark'
import type { LegalDocType } from './LegalModal'

/** Contacto público de soporte (se muestra como mailto, nunca la IP del servidor). */
export const SUPPORT_EMAIL = 'soporte@rhasoft.tech'

/** Estado del servicio sin latencia: solo dice si `/health` responde. */
type ServiceState = 'checking' | 'ok' | 'down'

const SERVICE_TEXT: Record<ServiceState, string> = {
  checking: 'Comprobando servicio…',
  ok: 'Servicio en línea',
  down: 'Servicio sin respuesta',
}

const SERVICE_TONE: Record<ServiceState, Tone> = {
  checking: 'idle',
  ok: 'ok',
  down: 'bad',
}

function FooterLink({
  children,
  onClick,
}: {
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left text-[#9097A6] hover:text-[#F4F6F8] transition-colors cursor-pointer"
    >
      {children}
    </button>
  )
}

/**
 * Pie de página único del sitio: se usa en la portada y dentro del panel.
 * Cuatro columnas en escritorio, apilado en móvil; sin ping ni IP del servidor.
 */
export function SiteFooter({
  onOpenAuth,
  onOpenAbout,
  onOpenLegal,
}: {
  /** En el panel (sesión iniciada) no se pasa: oculta «Crear cuenta» y «Entrar». */
  onOpenAuth?: (mode: 'login' | 'register') => void
  onOpenAbout: () => void
  onOpenLegal: (doc: LegalDocType) => void
}) {
  const [service, setService] = useState<ServiceState>('checking')

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    probeHealth(controller.signal)
      .then((res) => {
        if (!cancelled) setService(res.ok ? 'ok' : 'down')
      })
      .catch(() => {
        if (!cancelled) setService('down')
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [])

  if (!onOpenAuth) {
    return (
      <footer className="mt-auto shrink-0 border-t border-[#1A1E26] bg-[#07080A]/95">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[11px] text-[#9097A6] sm:px-7">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <StatusDot tone={SERVICE_TONE[service]} live={service === 'ok'} />
              {SERVICE_TEXT[service]}
            </span>
            <span className="text-[#242933]">·</span>
            <span className="font-mono text-[#5D6575]">{PUBLIC_SERVER_NAME}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <FooterLink onClick={() => onOpenLegal('privacy')}>Privacidad</FooterLink>
            <FooterLink onClick={() => onOpenLegal('terms')}>Términos</FooterLink>
            <FooterLink onClick={onOpenAbout}>Acerca de</FooterLink>
            <a
              href={`mailto:${SUPPORT_EMAIL}`}
              className="font-mono text-[#8FD3FF] hover:text-[#B6F23B] transition-colors"
            >
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>
      </footer>
    )
  }

  return (
    <footer className="mt-auto shrink-0 border-t border-[#1A1E26] bg-[#07080A]/95">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-6 gap-y-4 px-4 py-4 text-xs sm:px-7 md:grid-cols-12 [@media(max-height:820px)]:py-3">
        {/* Marca */}
        <div className="col-span-2 md:col-span-4 space-y-2">
          <div className="flex items-center gap-2.5">
            <LogoM size={26} />
            <div>
              <span className="block text-sm font-black tracking-tight leading-none">VPN Max</span>
              <span className="block font-mono text-[10px] text-[#9097A6] mt-0.5">
                {PUBLIC_SERVER_NAME}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-[#9097A6] leading-snug max-w-[230px] [@media(max-height:700px)]:hidden">
            Tu conexión sin fronteras. Túnel privado multiprotocolo de baja latencia.
          </p>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#9097A6]">
            <StatusDot tone={SERVICE_TONE[service]} live={service === 'ok'} />
            {SERVICE_TEXT[service]}
          </p>
        </div>

        {/* Producto */}
        <div className="md:col-span-3 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#5D6575]">Producto</p>
          <a
            href={APK_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[#9097A6] hover:text-[#F4F6F8] transition-colors"
          >
            <AndroidEmblem size={13} />
            Descargar APK
          </a>
          {onOpenAuth && (
            <>
              <div>
                <FooterLink onClick={() => onOpenAuth('register')}>Crear cuenta</FooterLink>
              </div>
              <div>
                <FooterLink onClick={() => onOpenAuth('login')}>Entrar</FooterLink>
              </div>
            </>
          )}
        </div>

        {/* Legal */}
        <div className="md:col-span-2 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#5D6575]">Legal</p>
          <div>
            <FooterLink onClick={() => onOpenLegal('privacy')}>Privacidad</FooterLink>
          </div>
          <div>
            <FooterLink onClick={() => onOpenLegal('terms')}>Términos</FooterLink>
          </div>
          <div>
            <FooterLink onClick={onOpenAbout}>Acerca de</FooterLink>
          </div>
        </div>

        {/* Soporte */}
        <div className="md:col-span-3 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#5D6575]">Soporte</p>
          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="inline-flex items-center gap-1.5 font-mono text-[#8FD3FF] hover:text-[#B6F23B] transition-colors"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" />
            {SUPPORT_EMAIL}
          </a>
          <p className="flex items-start gap-1.5 text-[11px] text-[#5D6575] leading-snug [@media(max-height:700px)]:hidden">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5D6575]" />
            Sin registro de navegación. Pago y alta manual.
          </p>
        </div>
      </div>

      <div className="border-t border-[#1A1E26]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-2 font-mono text-[11px] text-[#5D6575] sm:px-7">
          <span>© 2026 RhaSoft · VPN Max</span>
          <a
            href="mailto:carlosmaxwell93@gmail.com"
            className="hover:text-[#F4F6F8] transition-colors"
          >
            Crafted by Maxwell
          </a>
        </div>
      </div>
    </footer>
  )
}
