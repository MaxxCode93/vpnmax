import { Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { LogoM } from './BrandMark'

const TAGLINE = 'Tu conexión, sin fronteras.'
const EASTER_TAPS = 7

export function AboutModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [taps, setTaps] = useState(0)
  const [typedCount, setTypedCount] = useState(0)
  const [burstTick, setBurstTick] = useState(0)
  const showEaster = taps > 0 && taps % EASTER_TAPS === 0

  useEffect(() => {
    if (!open) {
      setTypedCount(0)
      return
    }
    let count = 0
    const timer = window.setInterval(() => {
      count += 1
      setTypedCount(count)
      if (count >= TAGLINE.length) {
        window.clearInterval(timer)
      }
    }, 38)
    return () => window.clearInterval(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const nodes = Array.from({ length: 30 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      vx: ((i % 2 === 0 ? 1 : -1) * (0.00018 + (i % 5) * 0.00004)),
      vy: ((i % 3 === 0 ? 1 : -1) * (0.00014 + (i % 4) * 0.00004)),
      phase: i * 0.7,
    }))

    let raf = 0
    const start = performance.now()

    const render = (now: number) => {
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr)
        canvas.height = Math.floor(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)

      const t = reducedMotion ? 0 : (now - start) / 1000
      const pts = nodes.map((n) => {
        const px = (((n.x + n.vx * t * 60) % 1) + 1) % 1
        const py = (((n.y + n.vy * t * 60) % 1) + 1) % 1
        return {
          x: px * w + Math.sin(t + n.phase) * 6,
          y: py * h + Math.cos(t * 0.9 + n.phase) * 6,
        }
      })

      const reach = Math.min(w, h) * 0.24
      for (let i = 0; i < pts.length; i += 1) {
        for (let j = i + 1; j < pts.length; j += 1) {
          const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)
          if (d < reach) {
            ctx.strokeStyle = `rgba(182, 242, 59, ${(1 - d / reach) * 0.22})`
            ctx.lineWidth = 1
            ctx.beginPath()
            ctx.moveTo(pts[i].x, pts[i].y)
            ctx.lineTo(pts[j].x, pts[j].y)
            ctx.stroke()
          }
        }
      }
      pts.forEach((p, idx) => {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2 + idx)
        ctx.fillStyle = `rgba(182, 242, 59, ${0.12 + pulse * 0.14})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, 5, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = `rgba(244, 246, 248, ${0.4 + pulse * 0.45})`
        ctx.beginPath()
        ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2)
        ctx.fill()
      })

      if (!reducedMotion) {
        raf = window.requestAnimationFrame(render)
      }
    }

    raf = window.requestAnimationFrame(render)
    return () => window.cancelAnimationFrame(raf)
  }, [open])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Acerca de VPN Max"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#07080A] px-5 py-6 overflow-y-auto"
    >
      {/* Background Auroras & Network Canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 28% 24%, rgba(182, 242, 59, 0.14), transparent 46%), radial-gradient(circle at 75% 58%, rgba(143, 211, 255, 0.10), transparent 44%), radial-gradient(circle at 40% 88%, rgba(255, 181, 71, 0.06), transparent 42%)',
        }}
      />
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 h-full w-full" />

      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar"
        className="fixed right-5 top-5 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-[#242933] bg-[#101215]/90 text-[#F4F6F8] hover:border-[#8FD3FF] cursor-pointer"
      >
        <X className="h-5 w-5" />
      </button>

      <div className="relative z-10 flex w-full max-w-md flex-col items-center text-center">
        {/* Interactive Logo with Sonar Shockwave */}
        <button
          type="button"
          onClick={() => {
            setTaps((n) => n + 1)
            setBurstTick((n) => n + 1)
          }}
          aria-label="Lanzar onda del sonar"
          className="relative flex h-36 w-36 items-center justify-center rounded-full cursor-pointer transition-transform active:scale-90 focus-visible:outline-2 focus-visible:outline-[#8FD3FF]"
        >
          {burstTick > 0 && (
            <span
              key={burstTick}
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#B6F23B] sonar-ripple"
            />
          )}
          <span className="absolute inset-4 rounded-full border border-[#B6F23B]/25" />
          <LogoM size={76} />
        </button>

        <h2 className="mt-4 text-3xl font-black tracking-[0.22em] shimmer-text">VPN MAX</h2>

        <p className="mt-2 min-h-[1.5rem] text-sm font-medium text-[#9097A6]">
          {showEaster ? (
            <span className="inline-flex items-center gap-1.5 font-bold text-[#B6F23B]">
              <Sparkles className="h-4 w-4" />
              Gracias por usar VPN Max
            </span>
          ) : (
            <>
              {TAGLINE.slice(0, typedCount)}
              <span className="ml-0.5 inline-block h-3.5 w-0.5 bg-[#B6F23B] align-middle" />
            </>
          )}
        </p>

        {/* Capability Tags */}
        <div className="mt-5 flex flex-wrap justify-center gap-2 text-[11px] font-bold tracking-wide text-[#B6F23B]">
          <span className="rounded-lg border border-[#B6F23B]/30 bg-[#B6F23B]/10 px-2.5 py-1">
            Cifrado fuerte
          </span>
          <span className="rounded-lg border border-[#B6F23B]/30 bg-[#B6F23B]/10 px-2.5 py-1">
            AmneziaWG · WireGuard · IKEv2
          </span>
          <span className="rounded-lg border border-[#B6F23B]/30 bg-[#B6F23B]/10 px-2.5 py-1">
            Sin fronteras
          </span>
        </div>

        {/* Credits Panel */}
        <div className="mt-6 w-full rounded-2xl border border-[#242933] bg-[#101215]/90 px-5 py-2 text-sm backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-[#1A1E26] py-3">
            <span className="text-[#9097A6]">Plataforma</span>
            <span className="font-mono font-semibold text-[#F4F6F8]">Web & Android</span>
          </div>
          <div className="flex items-center justify-between border-b border-[#1A1E26] py-3">
            <span className="text-[#9097A6]">Creado por</span>
            <span className="font-semibold text-[#F4F6F8]">Maxwell</span>
          </div>
          <div className="flex items-center justify-between py-3">
            <span className="text-[#9097A6]">Equipo</span>
            <span className="font-semibold text-[#F4F6F8]">RhaSoft Team 2026</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 rounded-xl border border-[#242933] bg-[#101215] px-6 py-2.5 text-sm font-semibold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
        >
          Cerrar
        </button>
      </div>
    </div>
  )
}
