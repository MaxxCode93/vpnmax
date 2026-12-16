import { ArrowUpRight, Clock, Flame, History, Users } from 'lucide-react'
import type { AdminOverviewResponse } from '../../../lib/api/admin'
import { formatCup, formatDateShort, formatDateTime, formatGbValue } from '../../../lib/format'

export function AdminOverviewSection({
  data,
  onGoSolicitudes,
  onGoClientes,
}: {
  data: AdminOverviewResponse
  onGoSolicitudes: () => void
  onGoClientes: () => void
}) {
  const s = data.stats

  const kpis = [
    {
      label: 'Solicitudes pendientes',
      value: String(s.pending),
      tone: s.pending > 0 ? 'text-[#FFB547] border-[#FFB547]/40' : 'text-[#F4F6F8] border-[#242933]',
    },
    { label: 'Cuentas totales', value: String(s.total_users), tone: 'text-[#F4F6F8] border-[#242933]' },
    { label: 'Nuevas (7 días)', value: String(s.new_7d), tone: 'text-[#8FD3FF] border-[#242933]' },
    { label: 'Con plan activo', value: String(s.with_plan), tone: 'text-[#B6F23B] border-[#242933]' },
    { label: 'Sin plan', value: String(s.without_plan), tone: 'text-[#9097A6] border-[#242933]' },
    {
      label: 'Vencen en 3 días',
      value: String(s.expiring_soon),
      tone: s.expiring_soon > 0 ? 'text-[#FFB547] border-[#242933]' : 'text-[#F4F6F8] border-[#242933]',
    },
    { label: 'Ilimitados', value: String(s.unlimited), tone: 'text-[#8FD3FF] border-[#242933]' },
    {
      label: 'Suspendidas',
      value: String(s.suspended),
      tone: s.suspended > 0 ? 'text-[#FF6A55] border-[#242933]' : 'text-[#9097A6] border-[#242933]',
    },
    { label: 'Dispositivos activos', value: String(s.active_devices), tone: 'text-[#8FD3FF] border-[#242933]' },
    { label: 'Tráfico usado', value: `${formatGbValue(s.used_gb_active)} GB`, tone: 'text-[#F4F6F8] border-[#242933]' },
    { label: 'Ingresos del mes', value: formatCup(s.rev_month_cup), tone: 'text-[#B6F23B] border-[#242933]' },
    { label: 'Ingresos totales', value: formatCup(s.rev_total_cup), tone: 'text-[#F4F6F8] border-[#242933]' },
  ]

  return (
    <div className="space-y-5">
      {/* 12 KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        {kpis.map((item) => (
          <div
            key={item.label}
            className={`rounded-2xl border bg-[#101215]/95 p-4 ${item.tone.split(' ')[1]}`}
          >
            <p className="text-[11px] font-medium text-[#9097A6] truncate">{item.label}</p>
            <p
              className={`mt-1.5 font-mono text-xl font-black tabular-nums ${item.tone.split(' ')[0]}`}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* 4 Operational Blocks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Pending Queue Preview */}
        <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#1A1E26]">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#FFB547]" />
              <h3 className="text-sm font-extrabold">Solicitudes pendientes</h3>
            </div>
            <button
              type="button"
              onClick={onGoSolicitudes}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#B6F23B] hover:underline cursor-pointer"
            >
              Gestionar
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.pending_preview.length === 0 ? (
            <p className="mt-4 text-xs text-[#9097A6]">No hay solicitudes pendientes ahora.</p>
          ) : (
            <div className="divide-y divide-[#1A1E26]">
              {data.pending_preview.map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-mono font-bold text-[#F4F6F8] truncate">{row.user_email}</p>
                    <p className="text-[#9097A6]">
                      {row.plan} · {formatDateTime(row.created_at)}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-[#FFB547] tabular-nums shrink-0">
                    {formatCup(row.price_cup)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Expiring Soon */}
        <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
          <div className="flex items-center justify-between pb-3 border-b border-[#1A1E26]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#8FD3FF]" />
              <h3 className="text-sm font-extrabold">Vencen pronto (3 días)</h3>
            </div>
            <button
              type="button"
              onClick={onGoClientes}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#8FD3FF] hover:underline cursor-pointer"
            >
              Ver clientes
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.expiring_soon_list.length === 0 ? (
            <p className="mt-4 text-xs text-[#9097A6]">Ningún cliente vence en los próximos 3 días.</p>
          ) : (
            <div className="divide-y divide-[#1A1E26]">
              {data.expiring_soon_list.map((row) => (
                <div
                  key={row.user_id}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <span className="font-mono font-semibold text-[#F4F6F8] truncate">
                    {row.email}
                  </span>
                  <span className="font-mono text-[#FFB547] tabular-nums shrink-0">
                    {formatDateShort(row.expires_at)} · {formatGbValue(row.remaining_gb)} GB
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Top Consumers */}
        <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1A1E26]">
            <Flame className="h-4 w-4 text-[#B6F23B]" />
            <h3 className="text-sm font-extrabold">Mayor consumo del ciclo</h3>
          </div>

          {data.top_consumers.length === 0 ? (
            <p className="mt-4 text-xs text-[#9097A6]">Aún no hay consumo registrado.</p>
          ) : (
            <div className="divide-y divide-[#1A1E26]">
              {data.top_consumers.map((row) => {
                const pct =
                  row.traffic_gb > 0
                    ? Math.min(100, Math.round((row.used_gb / row.traffic_gb) * 100))
                    : 0
                return (
                  <div key={row.user_id} className="py-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#F4F6F8] truncate">
                        {row.email}
                      </span>
                      <span className="font-mono text-[#9097A6] tabular-nums shrink-0">
                        {formatGbValue(row.used_gb)} / {row.traffic_gb} GB
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1A1E26]">
                      <div
                        className={`h-full rounded-full ${pct >= 85 ? 'bg-[#FFB547]' : 'bg-[#B6F23B]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Recent Audit */}
        <section className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[#1A1E26]">
            <History className="h-4 w-4 text-[#9097A6]" />
            <h3 className="text-sm font-extrabold">Última actividad</h3>
          </div>

          {data.recent_logs.length === 0 ? (
            <p className="mt-4 text-xs text-[#9097A6]">Sin acciones registradas todavía.</p>
          ) : (
            <div className="divide-y divide-[#1A1E26]">
              {data.recent_logs.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-[#F4F6F8]">{log.action}</span>{' '}
                    <span className="font-mono text-[#8FD3FF]">{log.target}</span>
                    {log.detail && (
                      <span className="text-[#9097A6]"> · {log.detail}</span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-[#5D6575] shrink-0">
                    {formatDateTime(log.at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
