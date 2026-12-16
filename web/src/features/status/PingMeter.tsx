import { useEffect, useState } from 'react'
import { api } from '@/lib/api/endpoints'

const SAMPLES = 30

/** Latencia real navegador → servidor (GET /health). No es el ping dentro de un juego. */
export function PingMeter() {
  const [samples, setSamples] = useState<number[]>([])
  const [failed, setFailed] = useState(false)
  const [run, setRun] = useState(0)

  useEffect(() => {
    let alive = true
    let timer: number
    let count = -1 // la primera medida incluye abrir la conexión y se descarta

    async function measure() {
      try {
        const start = performance.now()
        await api.health()
        const ms = Math.round(performance.now() - start)
        if (!alive) return
        if (count >= 0) setSamples((prev) => [...prev, ms])
        setFailed(false)
        count += 1
      } catch {
        if (alive) setFailed(true)
        return
      }
      if (alive && count < SAMPLES) timer = window.setTimeout(measure, 1000)
    }

    void measure()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [run])

  const last = samples.at(-1)
  const sorted = [...samples].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  const jitter =
    samples.length > 1
      ? Math.round(
          samples.slice(1).reduce((sum, v, i) => sum + Math.abs(v - (samples[i] ?? v)), 0) /
            (samples.length - 1),
        )
      : undefined
  const max = Math.max(100, ...samples)

  return (
    <div className="hud bg-panel p-6">
      <p className="font-bold">Tu latencia hasta nuestro servidor</p>
      <p className="mt-4 font-mono text-7xl font-bold text-ice tabular-nums">
        {last ?? '--'}
        <span className="ml-2 text-2xl text-muted">ms</span>
      </p>
      <div aria-hidden="true" className="mt-5 flex h-24 items-end gap-1 border-b-2 border-line">
        {Array.from({ length: SAMPLES }, (_, i) => (
          <span
            key={i}
            className="flex-1 bg-signal"
            style={{ height: `${((samples[i] ?? 0) / max) * 100}%` }}
          />
        ))}
      </div>
      <dl className="mt-4 flex gap-8 font-mono text-sm">
        <div>
          <dt className="text-muted">Mediana</dt>
          <dd>{median ?? '--'} ms</dd>
        </div>
        <div>
          <dt className="text-muted">Variación</dt>
          <dd>{jitter ?? '--'} ms</dd>
        </div>
      </dl>
      {failed && (
        <p role="alert" className="mt-3 text-sm text-coral">
          El servidor no respondió.
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          setSamples([])
          setFailed(false)
          setRun(run + 1)
        }}
        className="mt-4 text-sm font-bold text-signal underline underline-offset-4"
      >
        Medir de nuevo
      </button>
      <p className="mt-3 text-xs text-muted">
        Medida desde tu navegador por HTTPS. El ping dentro de un juego será distinto.
      </p>
    </div>
  )
}
