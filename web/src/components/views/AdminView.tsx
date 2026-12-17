import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  type AdminAuditItem,
  type AdminEmailTemplatesResponse,
  type AdminOverviewResponse,
  type AdminPaymentConfigResponse,
  type AdminPlanItem,
  type AdminPurchasesResponse,
  type AdminSystemInfo,
  type AdminUserFilter,
  type AdminUsersResponse,
  fetchAdminAudit,
  fetchAdminEmailTemplates,
  fetchAdminOverview,
  fetchAdminPaymentConfig,
  fetchAdminPlans,
  fetchAdminPurchases,
  fetchAdminSystem,
  fetchAdminUsers,
} from '../../lib/api/admin'
import { formatApiError } from '../../lib/api/errors'
import type { Me } from '../../lib/api/types'
import { AdminOverviewSection } from './admin/AdminOverviewSection'
import {
  AdminAuditSection,
  AdminPlansSection,
  AdminSystemSection,
} from './admin/AdminPlansAuditSystem'
import { AdminEmailsSection } from './admin/AdminEmailsSection'
import { AdminPaymentsSection } from './admin/AdminPaymentsSection'
import { AdminPurchasesSection } from './admin/AdminPurchasesSection'
import { AdminUsersSection } from './admin/AdminUsersSection'

type AdminSubTab = 'resumen' | 'solicitudes' | 'pagos' | 'correos' | 'clientes' | 'planes' | 'actividad' | 'sistema'

export function AdminView({
  me,
  onSyncParent,
}: {
  me: Me
  onSyncParent: () => Promise<void>
}) {
  const [subTab, setSubTab] = useState<AdminSubTab>('resumen')
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null)

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null)
  const [purchases, setPurchases] = useState<AdminPurchasesResponse | null>(null)
  const [usersData, setUsersData] = useState<AdminUsersResponse>({
    total: 0,
    page: 1,
    pages: 1,
    items: [],
  })
  const [usersLoading, setUsersLoading] = useState(false)
  const [userFilter, setUserFilter] = useState<AdminUserFilter>('todos')
  const [userQuery, setUserQuery] = useState('')
  const [userPage, setUserPage] = useState(1)

  const [plans, setPlans] = useState<AdminPlanItem[]>([])
  const [auditLogs, setAuditLogs] = useState<AdminAuditItem[]>([])
  const [systemInfo, setSystemInfo] = useState<AdminSystemInfo | null>(null)
  const [paymentConfig, setPaymentConfig] = useState<AdminPaymentConfigResponse>({ proof_method_enabled: true, whatsapp_method_enabled: true, accounts: [], whatsapp_admins: [] })
  const [emailTemplates, setEmailTemplates] = useState<AdminEmailTemplatesResponse>({ smtp_configured: false, items: [] })

  const notify = useCallback((text: string, isError = false) => {
    setToast({ text, isError })
    window.setTimeout(() => {
      setToast((cur) => (cur?.text === text ? null : cur))
    }, 4500)
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const [ov, pur, usr, pl, aud, sys, payCfg, mailCfg] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminPurchases(),
        fetchAdminUsers({ filter: userFilter, query: userQuery, page: userPage }),
        fetchAdminPlans(),
        fetchAdminAudit(),
        fetchAdminSystem(),
        fetchAdminPaymentConfig(),
        fetchAdminEmailTemplates(),
      ])
      setOverview(ov)
      setPurchases(pur)
      setUsersData(usr)
      setPlans(pl)
      setAuditLogs(aud)
      setSystemInfo(sys)
      setPaymentConfig(payCfg)
      setEmailTemplates(mailCfg)
    } catch (err) {
      setErrorMsg(formatApiError(err))
    } finally {
      setLoading(false)
    }
  }, [userFilter, userQuery, userPage])

  const loadUsersOnly = useCallback(async () => {
    setUsersLoading(true)
    try {
      const res = await fetchAdminUsers({ filter: userFilter, query: userQuery, page: userPage })
      setUsersData(res)
    } catch (err) {
      notify(formatApiError(err), true)
    } finally {
      setUsersLoading(false)
    }
  }, [userFilter, userQuery, userPage, notify])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const pendingCount = overview?.stats.pending ?? purchases?.pending.length ?? 0

  const handleFullSync = async () => {
    await Promise.all([loadAll(), onSyncParent()])
  }

  return (
    <div className="space-y-5">
      {/* Admin Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-3xl border border-[#242933] bg-[#101215]/95 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#FFB547]/40 bg-[#FFB547]/12 text-[#FFB547]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight">
              Panel de administración
            </h1>
            <p className="text-xs text-[#9097A6]">
              Sesión admin: <span className="font-mono text-[#F4F6F8]">{me.email}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleFullSync()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#242933] bg-[#07080A] px-4 py-2 text-xs font-bold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'motion-safe:animate-spin text-[#B6F23B]' : ''}`} />
          Actualizar panel
        </button>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role={toast.isError ? 'alert' : 'status'}
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            toast.isError
              ? 'border-[#FF6A55]/50 bg-[#FF6A55]/12 text-[#FF6A55]'
              : 'border-[#B6F23B]/45 bg-[#B6F23B]/10 text-[#B6F23B]'
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#242933] bg-[#101215] p-1.5">
        {(
          [
            ['resumen', 'Resumen', LayoutDashboard],
            ['solicitudes', 'Solicitudes', ClipboardList],
            ['pagos', 'Pagos y WhatsApp', Wallet],
            ['correos', 'Correos', Mail],
            ['clientes', 'Clientes', Users],
            ['planes', 'Planes', CreditCard],
            ['actividad', 'Actividad', Activity],
            ['sistema', 'Sistema', Server],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = subTab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#B6F23B]/15 text-[#B6F23B]'
                  : 'text-[#9097A6] hover:text-[#F4F6F8]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {id === 'solicitudes' && pendingCount > 0 && (
                <span className="rounded-full bg-[#FFB547] px-1.5 py-0.2 font-mono text-[10px] font-black text-[#07080A]">
                  {pendingCount}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Body */}
      {errorMsg ? (
        <div className="rounded-3xl border border-[#FF6A55]/45 bg-[#101215] p-6 text-center space-y-3">
          <p className="text-sm font-bold text-[#FF6A55]">Error cargando el panel admin</p>
          <p className="text-xs text-[#9097A6]">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-xl bg-[#B6F23B] px-4 py-2 text-xs font-extrabold text-[#0B1203] cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      ) : loading && !overview ? (
        <div className="h-64 animate-pulse rounded-3xl border border-[#242933] bg-[#101215]" />
      ) : (
        <>
          {subTab === 'resumen' && overview && (
            <AdminOverviewSection
              data={overview}
              onGoSolicitudes={() => setSubTab('solicitudes')}
              onGoClientes={() => setSubTab('clientes')}
            />
          )}

          {subTab === 'solicitudes' && purchases && (
            <AdminPurchasesSection
              adminEmail={me.email}
              data={purchases}
              onReload={handleFullSync}
              onNotify={notify}
            />
          )}

          {subTab === 'pagos' && (
            <AdminPaymentsSection
              config={paymentConfig}
              onReload={handleFullSync}
              onNotify={notify}
            />
          )}

          {subTab === 'correos' && (
            <AdminEmailsSection
              data={emailTemplates}
              onReload={handleFullSync}
              onNotify={notify}
            />
          )}

          {subTab === 'clientes' && (
            <AdminUsersSection
              data={usersData}
              currentAdminId={me.id}
              plans={plans}
              filter={userFilter}
              query={userQuery}
              loading={usersLoading}
              onChangeFilter={(f) => {
                setUserFilter(f)
                setUserPage(1)
              }}
              onChangeQuery={(q) => {
                setUserQuery(q)
                setUserPage(1)
              }}
              onChangePage={(p) => setUserPage(p)}
              onReload={async () => {
                await Promise.all([loadUsersOnly(), loadAll()])
              }}
              onNotify={notify}
            />
          )}

          {subTab === 'planes' && (
            <AdminPlansSection
              plans={plans}
              onReload={handleFullSync}
              onNotify={notify}
            />
          )}

          {subTab === 'actividad' && <AdminAuditSection logs={auditLogs} />}

          {subTab === 'sistema' && systemInfo && (
            <AdminSystemSection system={systemInfo} onReload={handleFullSync} onNotify={notify} />
          )}
        </>
      )}
    </div>
  )
}
