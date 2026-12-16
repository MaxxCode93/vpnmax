import {
  ArrowRight,
  Cpu,
  Download,
  EyeOff,
  Gauge,
  Layers,
  Lock,
  QrCode,
  Shield,
  Smartphone,
  UserPlus,
} from 'lucide-react'
import { useState } from 'react'
import { APK_DOWNLOAD_URL } from '../../lib/api/client'
import { PUBLIC_SERVER_NAME } from '../../lib/api/errors'
import type { ProtocolId } from '../../lib/api/types'
import { AndroidEmblem, LogoM } from '../ui/BrandMark'
import type { LegalDocType } from '../ui/LegalModal'
import { SiteFooter } from '../ui/SiteFooter'

const PROTOCOL_SPECS: Record<
  ProtocolId,
  {
    name: string
    cipher: string
    detail: string
    bestFor: string
  }
> = {
  amneziawg: {
    name: 'AmneziaWG',
    cipher: 'ChaCha20-Poly1305 + relleno',
    detail: 'Ofusca la huella del handshake para pasar redes restrictivas manteniendo velocidad nativa.',
    bestFor: 'Recomendado en Cuba y redes móviles',
  },
  wireguard: {
    name: 'WireGuard',
    cipher: 'Curve25519 · Noise IK',
    detail: 'Túnel ligero con reconexión instantánea al cambiar de Wi-Fi a datos móviles.',
    bestFor: 'Baja latencia y mínimo consumo de batería',
  },
  ikev2: {
    name: 'IKEv2 / IPsec',
    cipher: 'EAP-MSCHAPv2 + CA propia',
    detail: 'Se configura directamente en ajustes de Android 11+, iOS, macOS o Windows.',
    bestFor: 'Respaldo universal sin instalar clientes',
  },
}

const STEPS = [
  {
    Icon: UserPlus,
    title: 'Crea tu cuenta',
    detail: 'Correo y clave de 8+ caracteres.',
    tone: 'text-[#8FD3FF]',
  },
  {
    Icon: Lock,
    title: 'Activa tu plan',
    detail: 'Los GB y los días se suman.',
    tone: 'text-[#B6F23B]',
  },
  {
    Icon: QrCode,
    title: 'Escanea el QR o usa la APK',
    detail: 'AmneziaWG, WireGuard o IKEv2.',
    tone: 'text-[#FFB547]',
  },
] as const

const REASONS = [
  {
    Icon: EyeOff,
    title: 'Pasa redes restrictivas',
    detail: 'Ofuscación anti-DPI pensada para conexiones móviles.',
  },
  {
    Icon: Gauge,
    title: 'Ping de baja latencia',
    detail: 'Conexión estable para juegos y videollamadas.',
  },
  {
    Icon: Layers,
    title: '3 protocolos',
    detail: 'AmneziaWG, WireGuard e IKEv2 en la misma cuenta.',
  },
  {
    Icon: Smartphone,
    title: 'App ligera',
    detail: 'APK de ~5 MB, sin permisos raros ni registro de tráfico.',
  },
] as const

export function LandingView({
  onOpenAuth,
  onOpenAbout,
  onOpenLegal,
}: {
  onOpenAuth: (mode: 'login' | 'register', preselectPlanId?: number) => void
  onOpenAbout: () => void
  onOpenLegal: (doc: LegalDocType) => void
}) {
  const [activeProto, setActiveProto] = useState<ProtocolId>('amneziawg')
  const activeSpec = PROTOCOL_SPECS[activeProto]

  return (
    <div
      className="min-h-dvh flex flex-col bg-[#07080A] text-[#F4F6F8]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 30%, rgba(182, 242, 59, 0.08), transparent 44%), radial-gradient(circle at 82% 15%, rgba(143, 211, 255, 0.06), transparent 42%), radial-gradient(#1A1E26 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 26px 26px',
      }}
    >
      {/* Cabecera: marca + APK / cuenta / entrar (sin ping) */}
      <header className="shrink-0 border-b border-[#1A1E26] bg-[#07080A]/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-7">
          <button
            type="button"
            onClick={onOpenAbout}
            title="Acerca de VPN Max"
            className="flex items-center gap-2.5 rounded-xl pr-2 py-0.5 hover:bg-[#101215] transition-colors cursor-pointer"
          >
            <LogoM size={30} />
            <div className="text-left">
              <span className="block text-sm font-black tracking-tight leading-none">VPN Max</span>
              <span className="block font-mono text-[10px] text-[#9097A6] mt-0.5">
                {PUBLIC_SERVER_NAME}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <a
              href={APK_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#242933] bg-[#101215] px-3 py-2 text-xs font-semibold text-[#F4F6F8] hover:border-[#3A4152] transition-colors"
            >
              <AndroidEmblem size={15} />
              APK
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="hidden sm:inline-flex items-center rounded-xl border border-[#242933] bg-[#101215] px-3.5 py-2 text-xs font-semibold text-[#F4F6F8] hover:border-[#3A4152] transition-colors cursor-pointer"
            >
              Crear cuenta
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] hover:brightness-105 transition-all cursor-pointer"
            >
              Entrar
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 px-4 py-4 sm:px-7 [@media(max-height:700px)]:gap-2 [@media(max-height:700px)]:py-2 [@media(min-height:701px)_and_(max-height:820px)]:gap-3 [@media(min-height:701px)_and_(max-height:820px)]:py-3">
        {/* Hero: mensaje + CTA | inspector de protocolos */}
        <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
          <div className="flex flex-col justify-center gap-3 lg:col-span-7">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#242933] bg-[#101215] px-3 py-1 text-[11px] font-semibold text-[#8FD3FF]">
              <Shield className="h-3.5 w-3.5" />
              Túnel privado multiprotocolo
            </div>
            <h1 className="text-[26px] sm:text-[32px] lg:text-[36px] xl:text-[40px] font-black tracking-tight leading-[1.08]">
              Tu conexión sin fronteras.
            </h1>
            <p className="max-w-lg text-xs leading-relaxed text-[#9097A6] sm:text-sm [@media(max-height:740px)]:hidden">
              Gestiona tu cuota en CUP, genera perfiles{' '}
              <span className="font-semibold text-[#F4F6F8]">.conf</span> y códigos QR al instante, o
              descarga la app oficial para Android.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <a
                href={APK_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#B6F23B] px-4 py-2.5 text-xs font-extrabold text-[#0B1203] hover:brightness-105 transition-all sm:text-sm"
              >
                <Download className="h-4 w-4" />
                Descargar APK
              </a>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[#242933] bg-[#07080A] px-4 py-2.5 text-xs font-semibold text-[#F4F6F8] hover:border-[#8FD3FF]/50 transition-colors cursor-pointer sm:text-sm"
              >
                Ya tengo cuenta
              </button>
            </div>
          </div>

          {/* Inspector de protocolos */}
          <div className="flex flex-col justify-between gap-3 rounded-3xl border border-[#242933] bg-[#101215]/92 p-4 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#9097A6]">Elige tu modo de conexión</span>
              <span className="font-mono text-[10px] text-[#5D6575]">3 protocolos</span>
            </div>

            <div className="inline-flex w-full rounded-xl border border-[#242933] bg-[#07080A] p-0.5">
              {(['amneziawg', 'wireguard', 'ikev2'] as const).map((id) => {
                const active = activeProto === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveProto(id)}
                    aria-pressed={active}
                    className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B6F23B]/15 text-[#B6F23B]'
                        : 'text-[#9097A6] hover:text-[#F4F6F8]'
                    }`}
                  >
                    {PROTOCOL_SPECS[id].name}
                  </button>
                )
              })}
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] text-[#8FD3FF]">{activeSpec.cipher}</p>
              <p className="text-xs leading-snug text-[#9097A6]">{activeSpec.detail}</p>
            </div>

            <p className="inline-flex items-start gap-1.5 text-xs font-semibold text-[#B6F23B]">
              <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {activeSpec.bestFor}
            </p>
          </div>
        </section>

        {/* Cómo funciona (antes «Ruta cifrada») */}
        <section aria-labelledby="como-funciona">
          <div className="flex items-center justify-between gap-3">
            <h2 id="como-funciona" className="text-sm font-extrabold tracking-tight">
              Cómo funciona
            </h2>
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#B6F23B] hover:underline cursor-pointer"
            >
              Empezar ahora
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STEPS.map(({ Icon, title, detail, tone }, idx) => (
              <div
                key={title}
                className="flex items-start gap-3 rounded-2xl border border-[#242933] bg-[#101215]/95 px-4 py-3"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1A1E26] bg-[#07080A]">
                  <Icon className={`h-4 w-4 ${tone}`} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F4F6F8]">
                    <span className="mr-1 font-mono text-[#5D6575]">{idx + 1}.</span>
                    {title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#9097A6] [@media(max-height:660px)]:hidden">
                    {detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Por qué VPN Max */}
        <section aria-labelledby="por-que">
          <h2 id="por-que" className="text-sm font-extrabold tracking-tight">
            ¿Por qué VPN Max?
          </h2>
          <div className="mt-2.5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {REASONS.map(({ Icon, title, detail }) => (
              <div
                key={title}
                className="rounded-2xl border border-[#242933] bg-[#101215]/95 px-3.5 py-3"
              >
                <Icon className="h-4 w-4 text-[#B6F23B]" />
                <p className="mt-2 text-xs font-bold text-[#F4F6F8]">{title}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-[#9097A6] [@media(max-height:790px)]:hidden">{detail}</p>
              </div>
            ))}
          </div>
        </section>

      </main>

      <SiteFooter onOpenAuth={onOpenAuth} onOpenAbout={onOpenAbout} onOpenLegal={onOpenLegal} />
    </div>
  )
}
