import {
  ArrowRight,
  Check,
  Cpu,
  Download,
  Lock,
  RefreshCw,
  Shield,
  Smartphone,
  Sparkles,
  Wifi,
} from 'lucide-react'
import { useState } from 'react'
import { APK_DOWNLOAD_URL } from '../../lib/api/client'
import { PUBLIC_SERVER_NAME } from '../../lib/api/errors'
import type { PlanOut, ProtocolId } from '../../lib/api/types'
import { formatCup } from '../../lib/format'
import { AndroidEmblem, LogoM, StatusDot } from '../ui/BrandMark'
import { LatencySonar, useHealthSonar } from '../ui/LatencySonar'
import type { LegalDocType } from '../ui/LegalModal'

const PROTOCOL_SPECS: Record<
  ProtocolId,
  {
    name: string
    badge: string
    cipher: string
    detail: string
    bestFor: string
  }
> = {
  amneziawg: {
    name: 'AmneziaWG',
    badge: 'Anti-DPI',
    cipher: 'ChaCha20-Poly1305 + relleno',
    detail: 'Ofusca la huella del handshake para pasar redes restrictivas manteniendo velocidad nativa.',
    bestFor: 'Recomendado en Cuba y redes móviles',
  },
  wireguard: {
    name: 'WireGuard',
    badge: 'Núcleo rápido',
    cipher: 'Curve25519 · Noise IK',
    detail: 'Túnel ligero con reconexión instantánea al cambiar de Wi-Fi a datos móviles.',
    bestFor: 'Baja latencia y mínimo consumo de batería',
  },
  ikev2: {
    name: 'IKEv2 / IPsec',
    badge: 'Nativo sin app',
    cipher: 'EAP-MSCHAPv2 + CA propia',
    detail: 'Se configura directamente en ajustes de Android 11+, iOS, macOS o Windows.',
    bestFor: 'Respaldo universal sin instalar clientes',
  },
}

export function LandingView({
  plans,
  plansLoading,
  plansError,
  onRetryPlans,
  onOpenAuth,
  onOpenAbout,
  onOpenLegal,
}: {
  plans: PlanOut[]
  plansLoading: boolean
  plansError: string | null
  onRetryPlans: () => void
  onOpenAuth: (mode: 'login' | 'register', preselectPlanId?: number) => void
  onOpenAbout: () => void
  onOpenLegal: (doc: LegalDocType) => void
}) {
  const sonar = useHealthSonar(5000)
  const [activeProto, setActiveProto] = useState<ProtocolId>('amneziawg')
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null)

  const effectiveSelectedId =
    selectedPlanId !== null && plans.some((p) => p.id === selectedPlanId)
      ? selectedPlanId
      : plans[0]?.id ?? null

  const activeSpec = PROTOCOL_SPECS[activeProto]
  const nodeTone = sonar.ok === true ? 'ok' : sonar.ok === false ? 'bad' : 'ice'

  return (
    <div
      className="min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col bg-[#07080A] text-[#F4F6F8]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 18% 35%, rgba(182, 242, 59, 0.08), transparent 44%), radial-gradient(circle at 82% 20%, rgba(143, 211, 255, 0.06), transparent 42%), radial-gradient(#1A1E26 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 26px 26px',
      }}
    >
      {/* Top Bar — 3 clean zones */}
      <header className="shrink-0 flex items-center justify-between gap-4 border-b border-[#1A1E26] bg-[#07080A]/90 px-4 py-3 sm:px-7 backdrop-blur-md">
        <div className="flex items-center gap-3">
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
        </div>

        <div className="hidden md:flex items-center gap-2 rounded-full border border-[#242933] bg-[#101215] px-3.5 py-1.5 text-xs">
          <StatusDot tone={nodeTone} live={sonar.ok === true} />
          <span className="text-[#9097A6]">Servidor</span>
          <span className="font-mono font-bold text-[#F4F6F8] tabular-nums">
            {sonar.ok === true && sonar.latestMs !== null
              ? `${sonar.latestMs} ms`
              : sonar.ok === false
                ? 'Sin respuesta'
                : 'Midiendo…'}
          </span>
        </div>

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
      </header>

      {/* Main Content — Fits 100dvh cleanly on Desktop, Scrolls naturally on Mobile */}
      <main className="flex-1 min-h-0 mx-auto w-full max-w-7xl px-4 py-4 sm:px-7 lg:py-4 flex flex-col justify-between gap-4">
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          {/* Left Column (7 cols): Identity + Interactive Protocol Strip + Live Latency Sonar + APK */}
          <section className="lg:col-span-7 flex flex-col justify-between gap-3.5 min-h-0">
            {/* Editorial Headline & Interactive Protocol Inspector */}
            <div className="rounded-3xl border border-[#242933] bg-[#101215]/92 p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-xl">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#242933] bg-[#07080A] px-3 py-1 text-[11px] font-semibold text-[#8FD3FF]">
                    <Shield className="h-3.5 w-3.5" />
                    Túnel privado multiprotocolo
                  </div>
                  <h1 className="mt-2.5 text-2xl sm:text-3xl xl:text-[34px] font-black tracking-tight leading-[1.08]">
                    Tu conexión, sin fronteras.
                  </h1>
                  <p className="mt-1.5 text-xs sm:text-sm text-[#9097A6] max-w-lg leading-relaxed">
                    Gestiona tu cuota en CUP, genera perfiles <span className="text-[#F4F6F8] font-semibold">.conf</span> y códigos QR al instante o descarga la app oficial para Android.
                  </p>
                </div>

                {/* Desktop/Mobile Primary APK & Auth Buttons */}
                <div className="flex flex-wrap items-center gap-2 sm:pt-1">
                  <a
                    href={APK_DOWNLOAD_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#B6F23B] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-[#0B1203] hover:brightness-105 transition-all"
                  >
                    <Download className="h-4 w-4" />
                    Descargar APK
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-[#242933] bg-[#07080A] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#F4F6F8] hover:border-[#8FD3FF]/50 transition-colors cursor-pointer"
                  >
                    Mi panel
                  </button>
                </div>
              </div>

              {/* Interactive Protocol Selector Preview */}
              <div className="rounded-2xl border border-[#1A1E26] bg-[#07080A]/90 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-[#242933] bg-[#101215] p-0.5">
                    {(['amneziawg', 'wireguard', 'ikev2'] as const).map((id) => {
                      const active = activeProto === id
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setActiveProto(id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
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
                  <span className="font-mono text-[11px] text-[#8FD3FF]">
                    {activeSpec.cipher}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <p className="text-[#9097A6] leading-snug">{activeSpec.detail}</p>
                  <span className="shrink-0 inline-flex items-center gap-1.5 font-semibold text-[#B6F23B]">
                    <Cpu className="h-3.5 w-3.5" />
                    {activeSpec.bestFor}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Split: Live Health Sonar + Signal Route Visual */}
            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3.5">
              {/* Live Sonar Card */}
              <div className="md:col-span-7 rounded-3xl border border-[#242933] bg-[#101215]/95 p-4 flex flex-col justify-center">
                <LatencySonar sonar={sonar} size={146} compact />
              </div>

              {/* Creative Architecture & Quick Benefits Card */}
              <div className="md:col-span-5 rounded-3xl border border-[#242933] bg-[#101215]/95 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#9097A6]">Ruta cifrada</span>
                    <Sparkles className="h-3.5 w-3.5 text-[#B6F23B]" />
                  </div>
                  <div className="mt-3 space-y-2.5 text-xs">
                    <div className="flex items-center gap-2.5 rounded-xl border border-[#1A1E26] bg-[#07080A] px-3 py-2">
                      <Smartphone className="h-4 w-4 text-[#8FD3FF] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F4F6F8]">1. Crea tu cuenta</p>
                        <p className="text-[11px] text-[#5D6575] truncate">Correo y clave de 8+ caracteres</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-xl border border-[#1A1E26] bg-[#07080A] px-3 py-2">
                      <Lock className="h-4 w-4 text-[#B6F23B] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F4F6F8]">2. Activa tu plan CUP</p>
                        <p className="text-[11px] text-[#5D6575] truncate">Los GB y días se suman</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 rounded-xl border border-[#1A1E26] bg-[#07080A] px-3 py-2">
                      <Wifi className="h-4 w-4 text-[#FFB547] shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F4F6F8]">3. Escanea QR o APK</p>
                        <p className="text-[11px] text-[#5D6575] truncate">AmneziaWG, WireGuard o IKEv2</p>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="w-full rounded-xl border border-[#B6F23B]/40 bg-[#B6F23B]/10 py-2.5 text-xs font-bold text-[#B6F23B] hover:bg-[#B6F23B]/18 transition-colors cursor-pointer"
                >
                  Empezar ahora
                </button>
              </div>
            </div>
          </section>

          {/* Right Column (5 cols): Real Plans in CUP from GET /plans */}
          <aside className="lg:col-span-5 flex flex-col justify-between rounded-3xl border border-[#242933] bg-[#101215]/95 p-4 sm:p-5 min-h-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1A1E26]">
              <div>
                <h2 className="text-base font-extrabold tracking-tight">Planes disponibles</h2>
                <p className="text-xs text-[#9097A6]">
                  Precios reales en CUP · Aprobación manual directa
                </p>
              </div>
              <button
                type="button"
                onClick={onRetryPlans}
                title="Actualizar planes"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#242933] bg-[#07080A] text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${plansLoading ? 'motion-safe:animate-spin text-[#B6F23B]' : ''}`} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto py-3 space-y-2.5">
              {plansLoading ? (
                Array.from({ length: 3 }, (_, idx) => (
                  <div
                    key={idx}
                    className="h-[76px] animate-pulse rounded-2xl border border-[#1A1E26] bg-[#171A20]"
                  />
                ))
              ) : plansError ? (
                <div className="rounded-2xl border border-[#FF6A55]/40 bg-[#FF6A55]/8 p-4 text-xs">
                  <p className="font-bold text-[#FF6A55]">No se pudieron cargar los planes</p>
                  <p className="mt-1 text-[#9097A6] leading-relaxed">{plansError}</p>
                  <button
                    type="button"
                    onClick={onRetryPlans}
                    className="mt-3 rounded-xl border border-[#242933] bg-[#07080A] px-3 py-1.5 font-semibold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
                  >
                    Reintentar conexión
                  </button>
                </div>
              ) : plans.length === 0 ? (
                <div className="rounded-2xl border border-[#242933] bg-[#07080A] p-4 text-xs text-[#9097A6]">
                  No hay planes activos publicados en este momento.
                </div>
              ) : (
                plans.map((plan) => {
                  const isSelected = effectiveSelectedId === plan.id
                  const quotaText = plan.traffic_gb === 0 ? 'Ilimitado' : `${plan.traffic_gb} GB`
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#B6F23B] bg-[#B6F23B]/8'
                          : 'border-[#242933] bg-[#07080A]/80 hover:border-[#3A4152]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            isSelected
                              ? 'border-[#B6F23B] bg-[#B6F23B] text-[#0B1203]'
                              : 'border-[#242933] bg-[#101215]'
                          }`}
                        >
                          {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#F4F6F8] truncate">{plan.name}</p>
                          <p className="mt-0.5 text-xs text-[#9097A6] font-mono tabular-nums">
                            {quotaText} · {plan.days} días · {plan.max_devices}{' '}
                            {plan.max_devices === 1 ? 'disp.' : 'disps.'}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-base font-black text-[#B6F23B] tabular-nums">
                        {formatCup(plan.price_cup)}
                      </span>
                    </button>
                  )
                })
              )}
            </div>

            <div className="pt-3 border-t border-[#1A1E26] space-y-2.5">
              <button
                type="button"
                onClick={() =>
                  onOpenAuth('register', effectiveSelectedId ?? undefined)
                }
                className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#B6F23B] py-3 text-sm font-extrabold text-[#0B1203] hover:brightness-105 transition-all cursor-pointer"
              >
                {effectiveSelectedId
                  ? `Solicitar ${plans.find((p) => p.id === effectiveSelectedId)?.name ?? 'plan'}`
                  : 'Crear cuenta para solicitar'}
                <ArrowRight className="h-4 w-4" />
              </button>

              <div className="flex items-center justify-between text-[11px] text-[#5D6575]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="hover:text-[#F4F6F8] cursor-pointer"
                  >
                    Privacidad
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="hover:text-[#F4F6F8] cursor-pointer"
                  >
                    Términos
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAbout}
                    className="hover:text-[#F4F6F8] cursor-pointer"
                  >
                    Acerca de
                  </button>
                </div>
                <span className="font-mono">RhaSoft · 2026</span>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
