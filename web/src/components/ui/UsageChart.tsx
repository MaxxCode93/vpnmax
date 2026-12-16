import { useMemo, useState } from 'react'
import type { UsageDayOut } from '../../lib/api/types'
import { formatBytes, formatDayLabel } from '../../lib/format'

export function UsageChart({
  data,
  loading,
}: {
  data: UsageDayOut[]
  loading: boolean
}) {
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(30)
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const slice = useMemo(() => {
    if (data.length <= windowDays) return data
    return data.slice(data.length - windowDays)
  }, [data, windowDays])

  const maxBytes = useMemo(() => Math.max(1, ...slice.map((d) => d.bytes)), [slice])
  const totalBytes = useMemo(() => slice.reduce((acc, d) => acc + d.bytes, 0), [slice])
  const peakDay = useMemo(() => {
    if (slice.length === 0) return null
    return slice.reduce((best, cur) => (cur.bytes > best.bytes ? cur : best), slice[0])
  }, [slice])

  const activePoint = hoveredIdx !== null ? slice[hoveredIdx] ?? null : null

  return (
    <div className="flex flex-col justify-between rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold text-[#9097A6]">Consumo diario (UTC)</span>
          <p className="font-mono text-lg font-black tabular-nums text-[#F4F6F8] mt-0.5">
            {loading ? 'Cargando…' : formatBytes(totalBytes)}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#242933] bg-[#07080A] p-0.5 text-[11px] font-semibold">
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => {
                setWindowDays(days)
                setHoveredIdx(null)
              }}
              className={`rounded-lg px-2.5 py-1 cursor-pointer transition-colors ${
                windowDays === days
                  ? 'bg-[#B6F23B]/15 text-[#B6F23B]'
                  : 'text-[#9097A6] hover:text-[#F4F6F8]'
              }`}
            >
              {days}d
            </button>
          ))}
        </div>
      </div>

      {/* Bar Plot */}
      <div className="mt-4">
        {loading ? (
          <div className="h-24 w-full animate-pulse rounded-xl bg-[#171A20]" />
        ) : slice.length === 0 ? (
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-[#242933] text-xs text-[#9097A6]">
            Sin historial registrado todavía
          </div>
        ) : (
          <div className="flex h-24 items-end gap-1 pt-2" onMouseLeave={() => setHoveredIdx(null)}>
            {slice.map((item, idx) => {
              const ratio = item.bytes > 0 ? Math.max(0.08, item.bytes / maxBytes) : 0.03
              const isSelected = hoveredIdx === idx
              return (
                <button
                  key={item.day}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onClick={() => setHoveredIdx(idx)}
                  aria-label={`${item.day}: ${formatBytes(item.bytes)}`}
                  className="group relative flex h-full flex-1 items-end cursor-pointer focus:outline-none"
                >
                  <div
                    className={`w-full rounded-t-sm transition-all ${
                      item.bytes === 0
                        ? 'bg-[#1A1E26]'
                        : isSelected
                          ? 'bg-[#8FD3FF]'
                          : 'bg-[#B6F23B]/85 group-hover:bg-[#B6F23B]'
                    }`}
                    style={{ height: `${Math.round(ratio * 100)}%` }}
                  />
                </button>
              )
            })}
          </div>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-[#5D6575] tabular-nums">
        {activePoint ? (
          <span className="text-[#8FD3FF]">
            {formatDayLabel(activePoint.day)} · {formatBytes(activePoint.bytes)}
          </span>
        ) : (
          <span>
            {peakDay && peakDay.bytes > 0
              ? `Pico: ${formatDayLabel(peakDay.day)} (${formatBytes(peakDay.bytes)})`
              : `Últimos ${windowDays} días`}
          </span>
        )}
        <span>{slice.length > 0 ? `${formatDayLabel(slice[0].day)} – Hoy` : ''}</span>
      </div>
    </div>
  )
}
