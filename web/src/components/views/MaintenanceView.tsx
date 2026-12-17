import { Lock, Mail, Wrench } from 'lucide-react'
import { PUBLIC_SERVER_NAME } from '../../lib/api/errors'
import { LogoM, StatusDot } from '../ui/BrandMark'
import type { LegalDocType } from '../ui/LegalModal'
import { SiteFooter, SUPPORT_EMAIL } from '../ui/SiteFooter'

export function MaintenanceView({
  message,
  onAdminLogin,
  onOpenAbout,
  onOpenLegal,
}: {
  message: string
  onAdminLogin: () => void
  onOpenAbout: () => void
  onOpenLegal: (doc: LegalDocType) => void
}) {
  return (
    <div
      className="min-h-dvh flex flex-col bg-[#07080A] text-[#F4F6F8]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 25%, rgba(255, 181, 71, 0.08), transparent 48%), radial-gradient(#1A1E26 1px, transparent 1px)',
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      <header className="flex items-center justify-between border-b border-[#1A1E26] bg-[#07080A]/90 px-4 py-3 sm:px-7 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <LogoM size={28} />
          <span className="text-base font-black tracking-tight">VPN Max</span>
          <span className="hidden sm:inline font-mono text-xs text-[#5D6575]">
            · {PUBLIC_SERVER_NAME}
          </span>
        </div>

        <button
          type="button"
          onClick={onAdminLogin}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#242933] bg-[#101215] px-3.5 py-2 text-xs font-semibold text-[#9097A6] hover:border-[#FFB547]/50 hover:text-[#FFB547] transition-colors cursor-pointer"
        >
          <Lock className="h-3.5 w-3.5" />
          Acceso administradores
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg rounded-3xl border border-[#242933] bg-[#101215]/95 p-7 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#FFB547]/35 bg-[#FFB547]/12 text-[#FFB547]">
            <Wrench className="h-7 w-7" />
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#FFB547]/35 bg-[#FFB547]/10 px-3 py-1 text-xs font-bold text-[#FFB547]">
            <StatusDot tone="warn" />
            Modo mantenimiento activo
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-black tracking-tight text-[#F4F6F8]">
              Volvemos enseguida
            </h1>
            <p className="text-sm text-[#9097A6] leading-relaxed">
              {message || 'Estamos realizando mejoras en la plataforma. Volvemos pronto.'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/85 px-4 py-3 text-xs text-[#9097A6] space-y-1">
            <p>Mientras tanto, tu túnel VPN activo sigue operando con normalidad.</p>
            <p className="pt-1">
              Soporte:{' '}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-1 font-mono text-[#8FD3FF] hover:text-[#B6F23B]"
              >
                <Mail className="h-3 w-3" />
                {SUPPORT_EMAIL}
              </a>
            </p>
          </div>
        </div>
      </main>

      <SiteFooter onOpenAbout={onOpenAbout} onOpenLegal={onOpenLegal} />
    </div>
  )
}
