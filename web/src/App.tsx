import {
  Activity,
  CreditCard,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { AboutModal } from './components/ui/AboutModal'
import { LogoM, StatusDot } from './components/ui/BrandMark'
import { useHealthSonar } from './components/ui/LatencySonar'
import { LegalModal, type LegalDocType } from './components/ui/LegalModal'
import { SiteFooter } from './components/ui/SiteFooter'
import { AdminView } from './components/views/AdminView'
import { AuthModal } from './components/views/AuthModal'
import { ConectarView } from './components/views/ConectarView'
import { CuentaView } from './components/views/CuentaView'
import { type DashboardTab, EstadoView } from './components/views/EstadoView'
import { LandingView } from './components/views/LandingView'
import { PlanesView } from './components/views/PlanesView'
import {
  fetchDevices,
  fetchMe,
  fetchPlans,
  fetchPurchases,
  fetchUsage,
  getAccessToken,
  refreshSession,
  subscribeAccessToken,
  webLogout,
} from './lib/api/client'
import { formatApiError } from './lib/api/errors'
import type { DeviceOut, Me, PlanOut, PurchaseOut, UsageDayOut } from './lib/api/types'

const BASE_TABS: Array<{ id: DashboardTab; label: string; Icon: typeof Activity }> = [
  { id: 'estado', label: 'Estado', Icon: Activity },
  { id: 'planes', label: 'Planes', Icon: CreditCard },
  { id: 'conectar', label: 'Conectar', Icon: QrCode },
  { id: 'cuenta', label: 'Cuenta', Icon: User },
]

function AuthenticatedWorkspace({
  plans,
  plansLoading,
  preselectedPlanId,
  onClearPreselect,
  onOpenAbout,
  onOpenLegal,
  onLogoutDone,
}: {
  plans: PlanOut[]
  plansLoading: boolean
  preselectedPlanId: number | null
  onClearPreselect: () => void
  onOpenAbout: () => void
  onOpenLegal: (doc: LegalDocType) => void
  onLogoutDone: () => void
}) {
  const [tab, setTab] = useState<DashboardTab>(preselectedPlanId !== null ? 'planes' : 'estado')
  const [me, setMe] = useState<Me | null>(null)
  const [meLoading, setMeLoading] = useState(true)
  const [meError, setMeError] = useState<string | null>(null)
  const [usage, setUsage] = useState<UsageDayOut[]>([])
  const [usageLoading, setUsageLoading] = useState(true)
  const [devices, setDevices] = useState<DeviceOut[]>([])
  const [devicesLoading, setDevicesLoading] = useState(true)
  const [purchases, setPurchases] = useState<PurchaseOut[]>([])
  const [purchasesLoading, setPurchasesLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const sonar = useHealthSonar(5000)

  const loadAccountData = useCallback(async () => {
    setRefreshing(true)
    setMeError(null)
    try {
      const [meRes, usageRes, devRes, purRes] = await Promise.all([
        fetchMe(),
        fetchUsage(30).catch(() => [] as UsageDayOut[]),
        fetchDevices().catch(() => [] as DeviceOut[]),
        fetchPurchases().catch(() => [] as PurchaseOut[]),
      ])
      setMe(meRes)
      setUsage(usageRes)
      setDevices(devRes)
      setPurchases(purRes)
    } catch (err) {
      setMeError(formatApiError(err))
    } finally {
      setMeLoading(false)
      setUsageLoading(false)
      setDevicesLoading(false)
      setPurchasesLoading(false)
      setRefreshing(false)
    }
  }, [])

  const refreshDevicesOnly = useCallback(async () => {
    try {
      const [meRes, devRes] = await Promise.all([fetchMe(), fetchDevices()])
      setMe(meRes)
      setDevices(devRes)
    } catch {
      // Handled silently if view refreshes next
    }
  }, [])

  useEffect(() => {
    void loadAccountData()
  }, [loadAccountData])

  const handleLogout = async () => {
    await webLogout()
    onLogoutDone()
  }

  const visibleTabs = me?.is_admin
    ? [...BASE_TABS, { id: 'admin' as const, label: 'Admin', Icon: ShieldCheck }]
    : BASE_TABS

  return (
    <div
      className="min-h-dvh flex flex-col bg-[#07080A] text-[#F4F6F8]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 22% 38%, rgba(182, 242, 59, 0.08), transparent 46%), radial-gradient(#1A1E26 1px, transparent 1px)',
        backgroundSize: '100% 100%, 24px 24px',
      }}
    >
      {/* Desktop & Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#1A1E26] bg-[#07080A]/90 px-4 py-3 sm:px-7 backdrop-blur-md">
        <button
          type="button"
          onClick={onOpenAbout}
          title="Acerca de VPN Max"
          className="flex items-center gap-2.5 rounded-xl pr-2 py-0.5 hover:bg-[#101215] transition-colors cursor-pointer shrink-0"
        >
          <LogoM size={28} />
          <span className="text-sm sm:text-base font-black tracking-tight whitespace-nowrap">
            VPN Max
          </span>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
          {visibleTabs.map(({ id, label, Icon }) => {
            const active = tab === id
            const isAdminTab = id === 'admin'
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap pb-1 transition-colors cursor-pointer ${
                  active
                    ? isAdminTab
                      ? 'border-b-2 border-[#FFB547] text-[#FFB547]'
                      : 'border-b-2 border-[#B6F23B] text-[#B6F23B]'
                    : isAdminTab
                      ? 'border-b-2 border-transparent text-[#FFB547]/80 hover:text-[#FFB547]'
                      : 'border-b-2 border-transparent text-[#9097A6] hover:text-[#F4F6F8]'
                }`}
              >
                {isAdminTab && <Icon className="h-3.5 w-3.5" />}
                {label}
              </button>
            )
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAccountData()}
            aria-label="Actualizar datos"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#242933] bg-[#101215] text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'motion-safe:animate-spin text-[#B6F23B]' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setTab('cuenta')}
            className="hidden sm:flex items-center gap-2 rounded-xl border border-[#242933] bg-[#101215] px-3.5 py-2 text-xs font-semibold hover:border-[#3A4152] cursor-pointer"
          >
            <StatusDot tone={me?.plan ? 'ok' : 'idle'} live={Boolean(me?.plan)} />
            <span className="font-mono text-[#F4F6F8] max-w-[180px] truncate">
              {me?.email ?? 'Cargando…'}
            </span>
            {me?.is_admin && (
              <span className="rounded-md bg-[#FFB547]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#FFB547]">
                Admin
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#242933] bg-[#101215] text-[#9097A6] hover:border-[#FF6A55]/45 hover:text-[#FF6A55] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-5 sm:px-7 md:pb-8">
        {meLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 h-96 animate-pulse rounded-3xl border border-[#242933] bg-[#101215]" />
            <div className="lg:col-span-7 space-y-4">
              <div className="h-44 animate-pulse rounded-3xl border border-[#242933] bg-[#101215]" />
              <div className="h-48 animate-pulse rounded-3xl border border-[#242933] bg-[#101215]" />
            </div>
          </div>
        ) : meError || !me ? (
          <div className="mx-auto max-w-md rounded-3xl border border-[#FF6A55]/45 bg-[#101215] p-6 text-center space-y-3">
            <p className="text-base font-extrabold text-[#FF6A55]">
              No se pudo cargar tu cuenta
            </p>
            <p className="text-xs text-[#9097A6] leading-relaxed">
              {meError ?? 'Error de conexión con el servidor.'}
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => void loadAccountData()}
                className="rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] cursor-pointer"
              >
                Reintentar
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="rounded-xl border border-[#242933] bg-[#07080A] px-4 py-2 text-xs font-semibold text-[#F4F6F8] cursor-pointer"
              >
                Salir
              </button>
            </div>
          </div>
        ) : (
          <>
            {tab === 'estado' && (
              <EstadoView
                me={me}
                usage={usage}
                usageLoading={usageLoading}
                devices={devices}
                sonar={sonar}
                onNavigate={setTab}
              />
            )}

            {tab === 'planes' && (
              <PlanesView
                me={me}
                plans={plans}
                plansLoading={plansLoading}
                purchases={purchases}
                purchasesLoading={purchasesLoading}
                preselectedPlanId={preselectedPlanId}
                onClearPreselect={onClearPreselect}
                onRefreshAll={loadAccountData}
              />
            )}

            {tab === 'conectar' && (
              <ConectarView
                me={me}
                devices={devices}
                onNavigate={setTab}
                onRefreshDevices={refreshDevicesOnly}
              />
            )}

            {tab === 'cuenta' && (
              <CuentaView
                me={me}
                devices={devices}
                devicesLoading={devicesLoading}
                onRefreshAll={loadAccountData}
                onLogout={handleLogout}
                onOpenAbout={onOpenAbout}
                onOpenAdmin={me.is_admin ? () => setTab('admin') : undefined}
              />
            )}

            {tab === 'admin' && me.is_admin && (
              <AdminView me={me} onSyncParent={loadAccountData} />
            )}
          </>
        )}
      </main>

      {/* Pie del sitio (mismo componente que la portada); en móvil deja hueco a la nav inferior */}
      <div className="pb-16 md:pb-0">
        <SiteFooter onOpenAbout={onOpenAbout} onOpenLegal={onOpenLegal} />
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación principal"
        className={`fixed bottom-0 inset-x-0 z-30 grid border-t border-[#1A1E26] bg-[#07080A]/95 backdrop-blur-md md:hidden ${
          visibleTabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        {visibleTabs.map(({ id, label, Icon }) => {
          const active = tab === id
          const isAdminTab = id === 'admin'
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-semibold cursor-pointer ${
                active
                  ? isAdminTab
                    ? 'text-[#FFB547]'
                    : 'text-[#B6F23B]'
                  : isAdminTab
                    ? 'text-[#FFB547]/75'
                    : 'text-[#9097A6]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}

export function App() {
  const [token, setToken] = useState<string | null>(() => getAccessToken())
  const [booting, setBooting] = useState(true)

  const [plans, setPlans] = useState<PlanOut[]>([])
  const [plansLoading, setPlansLoading] = useState(true)

  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [queuedPlanId, setQueuedPlanId] = useState<number | null>(null)

  const [aboutOpen, setAboutOpen] = useState(false)
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null)

  const loadPlans = useCallback(async () => {
    setPlansLoading(true)
    try {
      setPlans(await fetchPlans())
    } catch {
      // La portada ya no muestra planes: el catálogo se ve dentro de la cuenta (pestaña Planes).
    } finally {
      setPlansLoading(false)
    }
  }, [])

  useEffect(() => {
    const unsub = subscribeAccessToken(setToken)
    refreshSession()
      .catch(() => null)
      .finally(() => setBooting(false))
    return unsub
  }, [])

  // Los planes solo hacen falta con sesión iniciada (portada anónima: sin /plans).
  useEffect(() => {
    if (token) void loadPlans()
  }, [token, loadPlans])

  const openAuth = (mode: 'login' | 'register', preselectPlanId?: number) => {
    setAuthMode(mode)
    if (preselectPlanId !== undefined) {
      setQueuedPlanId(preselectPlanId)
    }
    setAuthModalOpen(true)
  }

  return (
    <>
      {booting ? (
        <div className="min-h-dvh flex flex-col items-center justify-center bg-[#07080A] text-[#9097A6] gap-3">
          <LogoM size={40} />
          <p className="font-mono text-xs">Conectando con VPN Max…</p>
        </div>
      ) : token ? (
        <AuthenticatedWorkspace
          plans={plans}
          plansLoading={plansLoading}
          preselectedPlanId={queuedPlanId}
          onClearPreselect={() => setQueuedPlanId(null)}
          onOpenAbout={() => setAboutOpen(true)}
          onOpenLegal={setLegalDoc}
          onLogoutDone={() => {
            setQueuedPlanId(null)
          }}
        />
      ) : (
        <LandingView
          onOpenAuth={openAuth}
          onOpenAbout={() => setAboutOpen(true)}
          onOpenLegal={setLegalDoc}
        />
      )}

      <AuthModal
        open={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => setAuthModalOpen(false)}
      />

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </>
  )
}

export default App
