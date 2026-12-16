import { Activity, Pause, Play, RefreshCw, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { probeHealth } from '../../lib/api/client'
import { PUBLIC_SERVER_NAME } from '../../lib/api/errors'

export interface LatencySnapshot {
  latestMs: number | null
  samples: number[]
  ok: boolean | null
  error: string | null
  probing: boolean
  attempts: number
  successes: number
}

export function useHealthSonar(autoIntervalMs = 4500) {
  const [samples, setSamples] = useState<number[]>([])
  const [latestMs, setLatestMs] = useState<number | null>(null)
  const [ok, setOk] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [probing, setProbing] = useState(false)
  const [autoProbe, setAutoProbe] = useState(true)
  const [attempts, setAttempts] = useState(0)
  const [successes, setSuccesses] = useState(0)
  const [pulseSeq, setPulseSeq] = useState(0)
  const abortRef = useRef<AbortController | null>(null)

  const runProbe = useCallback(async () => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setProbing(true)
    setPulseSeq((n) => n + 1)

    try {
      const res = await probeHealth(controller.signal)
      setAttempts((a) => a + 1)
      if (res.ok && res.latencyMs !== null) {
        setOk(true)
        setError(null)
        setLatestMs(res.latencyMs)
        setSuccesses((s) => s + 1)
        setSamples((prev) => [...prev.slice(-19), res.latencyMs as number])
      } else {
        setOk(false)
        setLatestMs(null)
        setError(res.error ?? 'Sin respuesta')
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setOk(false)
        setLatestMs(null)
        setError('Sin respuesta')
      }
    } finally {
      setProbing(false)
    }
  }, [])

  useEffect(() => {
    void runProbe()
    return () => {
      abortRef.current?.abort()
    }
  }, [runProbe])

  useEffect(() => {
    if (!autoProbe) return
    const timer = window.setInterval(() => {
      void runProbe()
    }, autoIntervalMs)
    return () => window.clearInterval(timer)
  }, [autoProbe, autoIntervalMs, runProbe])

  const stats = useMemo(() => {
    if (samples.length === 0) {
      return { min: null, avg: null, jitter: null, lossPct: attempts > 0 ? 100 : null }
    }
    const min = Math.min(...samples)
    const avg = Math.round(samples.reduce((sum, v) => sum + v, 0) / samples.length)
    let diffs = 0
    for (let i = 1; i < samples.length; i += 1) {
      diffs += Math.abs(samples[i] - samples[i - 1])
    }
    const jitter = samples.length > 1 ? +(diffs / (samples.length - 1)).toFixed(1) : 0
    const lossPct = attempts > 0 ? Math.max(0, Math.round(((attempts - successes) / attempts) * 100)) : 0
    return { min, avg, jitter, lossPct }
  }, [samples, attempts, successes])

  return {
    samples,
    latestMs,
    ok,
    error,
    probing,
    autoProbe,
    setAutoProbe,
    attempts,
    successes,
    pulseSeq,
    stats,
    runProbe,
  }
}

function classifyLatency(ok: boolean | null, ms: number | null) {
  if (ok === false) {
    return {
      label: 'Sin enlace',
      color: '#FF6A55',
      textClass: 'text-[#FF6A55]',
      ringClass: 'border-[#FF6A55]/40',
    }
  }
  if (ms === null) {
    return {
      label: 'Midendo…',
      color: '#8FD3FF',
      textClass: 'text-[#8FD3FF]',
      ringClass: 'border-[#8FD3FF]/35',
    }
  }
  if (ms <= 115) {
    return {
      label: 'Excelente',
      color: '#B6F23B',
      textClass: 'text-[#B6F23B]',
      ringClass: 'border-[#B6F23B]/45',
    }
  }
  if (ms <= 240) {
    return {
      label: 'Estable',
      color: '#FFB547',
      textClass: 'text-[#FFB547]',
      ringClass: 'border-[#FFB547]/45',
    }
  }
  return {
    label: 'Latencia alta',
    color: '#FF6A55',
    textClass: 'text-[#FF6A55]',
    ringClass: 'border-[#FF6A55]/45',
  }
}

function PingSparkline({
  samples,
  color,
  height = 38,
}: {
  samples: number[]
  color: string
  height?: number
}) {
  if (samples.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-dashed border-[#1A1E26] text-[11px] font-mono text-[#5D6575]"
        style={{ height }}
      >
        Esperando muestras /health…
      </div>
    )
  }
  const safeSamples = samples.length === 1 ? [samples[0], samples[0]] : samples
  const max = Math.max(80, ...safeSamples) * 1.18
  const w = 240
  const pts = safeSamples.map((v, i) => {
    const x = (i / (safeSamples.length - 1)) * w
    const y = height - 4 - (v / max) * (height - 8)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const area = `0,${height} ${pts.join(' ')} ${w},${height}`
  const last = pts[pts.length - 1].split(',')

  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="w-full overflow-visible" style={{ height }}>
      <defs>
        <linearGradient id="sonar-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1="0"
        y1={height * 0.5}
        x2={w}
        y2={height * 0.5}
        stroke="#242933"
        strokeDasharray="3 5"
        strokeWidth="1"
      />
      <polygon points={area} fill="url(#sonar-spark-fill)" />
      <polyline
        points={pts.join(' ')}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last[0]} cy={last[1]} r="5" fill={color} fillOpacity="0.24" />
      <circle cx={last[0]} cy={last[1]} r="2.5" fill={color} />
    </svg>
  )
}

export function LatencySonar({
  sonar,
  size = 196,
  compact = false,
}: {
  sonar: ReturnType<typeof useHealthSonar>
  size?: number
  compact?: boolean
}) {
  const { samples, latestMs, ok, probing, autoProbe, setAutoProbe, pulseSeq, stats, runProbe } = sonar
  const grade = classifyLatency(ok, latestMs)
  const ticks = 60
  const c = size / 2
  const outer = size * 0.48
  const minor = size * 0.43
  const major = size * 0.395
  const coreR = size * 0.31

  return (
    <div className="w-full flex flex-col items-center">
      {/* Interactive Radar Dial */}
      <button
        type="button"
        onClick={() => void runProbe()}
        title="Toca para medir latencia ahora (GET /health)"
        aria-label="Medir latencia al servidor"
        className="group relative flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#8FD3FF] focus-visible:outline-offset-4 transition-transform active:scale-[0.97]"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible">
          <defs>
            <radialGradient id="sonar-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={grade.color} stopOpacity={ok === false ? 0.16 : 0.24} />
              <stop offset="100%" stopColor="#07080A" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sonar-beam" x1="50%" y1="50%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={grade.color} stopOpacity="0.28" />
              <stop offset="100%" stopColor={grade.color} stopOpacity="0" />
            </linearGradient>
          </defs>

          <circle cx={c} cy={c} r={c} fill="url(#sonar-glow)" />

          {/* Ripple on every ping */}
          {pulseSeq > 0 && (
            <circle
              key={pulseSeq}
              cx={c}
              cy={c}
              r={coreR}
              fill="none"
              stroke={grade.color}
              strokeWidth="1.8"
              className="sonar-ripple"
            />
          )}

          {/* Concentric tactical rings */}
          <circle cx={c} cy={c} r={size * 0.38} fill="none" stroke="#1A1E26" strokeWidth="1" />
          <circle cx={c} cy={c} r={size * 0.24} fill="none" stroke="#1A1E26" strokeWidth="1" />

          {/* Rotating sweep sector when auto-probing */}
          {autoProbe && ok !== false && (
            <g className="sonar-sweep">
              <path
                d={`M ${c} ${c} L ${c} ${c - size * 0.38} A ${size * 0.38} ${size * 0.38} 0 0 1 ${
                  c + size * 0.27
                } ${c - size * 0.27} Z`}
                fill="url(#sonar-beam)"
              />
            </g>
          )}

          {/* 60 perimeter calibration ticks */}
          {Array.from({ length: ticks }, (_, i) => {
            const deg = (i * 360) / ticks
            const rad = (deg * Math.PI) / 180
            const isMajor = i % 5 === 0
            const r1 = isMajor ? major : minor
            const litTicks =
              latestMs === null ? 0 : Math.max(8, Math.min(ticks, Math.round((1 - latestMs / 450) * ticks)))
            const lit = ok !== false && i < litTicks
            return (
              <line
                key={i}
                x1={c + Math.cos(rad) * r1}
                y1={c + Math.sin(rad) * r1}
                x2={c + Math.cos(rad) * outer}
                y2={c + Math.sin(rad) * outer}
                stroke={lit ? grade.color : '#242933'}
                strokeOpacity={lit ? 0.92 : 0.75}
                strokeWidth={isMajor ? 2 : 1.3}
                strokeLinecap="round"
              />
            )
          })}

          {/* Inner Core Disc */}
          <circle
            cx={c}
            cy={c}
            r={coreR}
            fill="#101215"
            stroke={grade.color}
            strokeOpacity={ok === null ? 0.35 : 0.65}
            strokeWidth="1.8"
          />
        </svg>

        {/* Center Readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
          {ok === false ? (
            <>
              <WifiOff className="h-5 w-5 text-[#FF6A55] mb-1" />
              <span className="font-mono text-sm font-bold text-[#FF6A55]">Offline</span>
              <span className="text-[10px] text-[#9097A6] mt-0.5">Reintentar</span>
            </>
          ) : (
            <>
              <span className="font-mono text-3xl font-black tabular-nums tracking-tight text-[#F4F6F8]">
                {latestMs ?? '—'}
                <span className="text-xs font-semibold text-[#9097A6] ml-0.5">ms</span>
              </span>
              <span className={`text-[11px] font-bold mt-0.5 ${grade.textClass}`}>{grade.label}</span>
              <span className="text-[10px] font-mono text-[#5D6575] mt-0.5 group-hover:text-[#8FD3FF] transition-colors">
                {probing ? 'Midendo…' : 'Tocar sonar'}
              </span>
            </>
          )}
        </div>
      </button>

      {/* Controls & Sparkline */}
      <div className={`w-full ${compact ? 'mt-2.5 space-y-2' : 'mt-4 space-y-3'}`}>
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-mono text-[#9097A6]">
            <Activity className="h-3.5 w-3.5 text-[#8FD3FF]" />
            <span>{PUBLIC_SERVER_NAME}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void runProbe()}
              className="inline-flex items-center gap-1 rounded-lg border border-[#242933] bg-[#07080A] px-2.5 py-1 text-[11px] font-semibold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${probing ? 'motion-safe:animate-spin text-[#B6F23B]' : ''}`} />
              Medir
            </button>
            <button
              type="button"
              onClick={() => setAutoProbe((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                autoProbe
                  ? 'border-[#B6F23B]/40 bg-[#B6F23B]/10 text-[#B6F23B]'
                  : 'border-[#242933] bg-[#07080A] text-[#9097A6]'
              }`}
            >
              {autoProbe ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {autoProbe ? 'Auto' : 'Pausa'}
            </button>
          </div>
        </div>

        <PingSparkline samples={samples} color={grade.color} height={compact ? 28 : 38} />

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1A1E26] bg-[#07080A]/70 px-3 py-2 font-mono text-[11px] tabular-nums">
          <div>
            <span className="block font-sans text-[10px] text-[#5D6575]">Mínimo</span>
            <span className="font-bold text-[#F4F6F8]">{stats.min !== null ? `${stats.min} ms` : '—'}</span>
          </div>
          <div>
            <span className="block font-sans text-[10px] text-[#5D6575]">Jitter</span>
            <span className="font-bold text-[#8FD3FF]">
              {stats.jitter !== null ? `${stats.jitter} ms` : '—'}
            </span>
          </div>
          <div>
            <span className="block font-sans text-[10px] text-[#5D6575]">Pérdida</span>
            <span className="font-bold text-[#F4F6F8]">
              {stats.lossPct !== null ? `${stats.lossPct}%` : '—'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
