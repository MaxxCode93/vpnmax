import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode,
  KeyRound,
  Loader2,
  QrCode,
  Shield,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  APK_DOWNLOAD_URL,
  fetchIkev2Config,
  fetchProtocols,
  fetchTunnelConf,
} from '../../lib/api/client'
import { formatConnectionError } from '../../lib/api/errors'
import type {
  DeviceOut,
  Ikev2Config,
  Me,
  ProtocolId,
  ProtocolOption,
} from '../../lib/api/types'
import { AndroidEmblem } from '../ui/BrandMark'
import { RealQrCode } from '../ui/RealQrCode'
import type { DashboardTab } from './EstadoView'

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function maskPrivateKeys(conf: string): string {
  return conf.replace(/(PrivateKey\s*=\s*)([^\r\n]+)/gi, '$1••••••••••••••••••••••••••••••••••••••••••••')
}

export function ConectarView({
  me,
  devices,
  onNavigate,
  onRefreshDevices,
}: {
  me: Me
  devices: DeviceOut[]
  onNavigate: (tab: DashboardTab) => void
  onRefreshDevices: () => Promise<void>
}) {
  const [protocols, setProtocols] = useState<ProtocolOption[]>([
    { id: 'amneziawg', name: 'AmneziaWG' },
    { id: 'wireguard', name: 'WireGuard' },
    { id: 'ikev2', name: 'IKEv2' },
  ])
  const [selectedProto, setSelectedProto] = useState<ProtocolId>('amneziawg')
  const [deviceName, setDeviceName] = useState('portatil')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)

  const [confText, setConfText] = useState<string | null>(null)
  const [confProto, setConfProto] = useState<'amneziawg' | 'wireguard' | null>(null)
  const [confDevice, setConfDevice] = useState<string>('')
  const [showRawConf, setShowRawConf] = useState(false)
  const [revealKey, setRevealKey] = useState(false)

  const [ikev2Data, setIkev2Data] = useState<Ikev2Config | null>(null)
  const [showIkev2Pass, setShowIkev2Pass] = useState(false)
  const [copiedField, setCopiedField] = useState<string | null>(null)

  const activeDevices = devices.filter((d) => !d.revoked_at)

  useEffect(() => {
    let active = true
    fetchProtocols()
      .then((list) => {
        if (!active || list.length === 0) return
        setProtocols(list)
        if (!list.some((p) => p.id === selectedProto)) {
          setSelectedProto(list[0].id)
        }
      })
      .catch(() => {
        // Keep all 3 tabs visible; actual fetch handles 503 clearly if disabled
      })
    return () => {
      active = false
    }
  }, [selectedProto])

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(label)
      window.setTimeout(() => setCopiedField(null), 2000)
    } catch {
      // Clipboard blocked in restricted iframe
    }
  }

  const handleGenerate = async () => {
    const cleanName = deviceName.trim() || 'web'
    setLoading(true)
    setErrorMsg(null)
    setErrorStatus(null)

    try {
      if (selectedProto === 'ikev2') {
        const cfg = await fetchIkev2Config(cleanName)
        setIkev2Data(cfg)
        setConfText(null)
        setConfDevice(cleanName)
      } else {
        const txt = await fetchTunnelConf(selectedProto, cleanName)
        setConfText(txt)
        setConfProto(selectedProto)
        setConfDevice(cleanName)
        setIkev2Data(null)
      }
      await onRefreshDevices()
    } catch (err) {
      setErrorMsg(formatConnectionError(err))
      if (err && typeof err === 'object' && 'status' in err) {
        setErrorStatus(Number((err as { status: number }).status))
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Controls + APK Android Card */}
      <section className="lg:col-span-6 space-y-4">
        <div className="rounded-3xl border border-[#242933] bg-[#101215]/95 p-6 space-y-5">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Configuración de conexión</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#9097A6]">
              Genera perfiles para <span className="text-[#F4F6F8] font-semibold">AmneziaWG</span>,{' '}
              <span className="text-[#F4F6F8] font-semibold">WireGuard</span> o credenciales{' '}
              <span className="text-[#F4F6F8] font-semibold">IKEv2</span>.
            </p>
          </div>

          {/* Protocol Segmented Switcher */}
          <div>
            <span className="block text-xs font-semibold text-[#9097A6] mb-2">Protocolo</span>
            <div className="grid grid-cols-3 rounded-2xl border border-[#242933] bg-[#07080A] p-1 gap-1">
              {protocols.map((proto) => {
                const active = selectedProto === proto.id
                return (
                  <button
                    key={proto.id}
                    type="button"
                    onClick={() => {
                      setSelectedProto(proto.id)
                      setErrorMsg(null)
                    }}
                    className={`rounded-xl py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B6F23B]/15 text-[#B6F23B]'
                        : 'text-[#9097A6] hover:text-[#F4F6F8]'
                    }`}
                  >
                    {proto.name}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Device Name */}
          <div>
            <label htmlFor="connect-device" className="block text-xs font-semibold text-[#9097A6]">
              Nombre del dispositivo
            </label>
            <input
              id="connect-device"
              type="text"
              maxLength={40}
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="ej. portatil, iphone, router"
              className="mt-1.5 w-full rounded-xl border border-[#242933] bg-[#07080A] px-4 py-2.5 font-mono text-sm text-[#F4F6F8] placeholder:text-[#5D6575] focus:border-[#8FD3FF] focus:outline-none"
            />
            {activeDevices.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#5D6575]">Reutilizar activo:</span>
                {activeDevices.map((d) => (
                  <button
                    key={d.name}
                    type="button"
                    onClick={() => setDeviceName(d.name)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] cursor-pointer transition-colors ${
                      deviceName === d.name
                        ? 'border-[#8FD3FF]/50 bg-[#8FD3FF]/10 text-[#8FD3FF]'
                        : 'border-[#242933] bg-[#07080A] text-[#9097A6] hover:text-[#F4F6F8]'
                    }`}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl border border-[#FF6A55]/50 bg-[#FF6A55]/10 p-4 text-xs text-[#F4F6F8] space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-[#FF6A55] shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {errorStatus === 402 && (
                <button
                  type="button"
                  onClick={() => onNavigate('planes')}
                  className="font-bold text-[#B6F23B] hover:underline cursor-pointer"
                >
                  Ir a Planes para activar saldo
                </button>
              )}
              {errorStatus === 409 && (
                <button
                  type="button"
                  onClick={() => onNavigate('cuenta')}
                  className="font-bold text-[#8FD3FF] hover:underline cursor-pointer"
                >
                  Ir a Cuenta para revocar un dispositivo
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGenerate()}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#B6F23B] py-3.5 text-sm font-extrabold text-[#0B1203] hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
            ) : selectedProto === 'ikev2' ? (
              <KeyRound className="h-4 w-4" />
            ) : (
              <QrCode className="h-4 w-4" />
            )}
            {loading
              ? 'Generando configuración…'
              : selectedProto === 'ikev2'
                ? 'Obtener credenciales IKEv2'
                : `Generar QR y .conf (${selectedProto === 'amneziawg' ? 'AmneziaWG' : 'WireGuard'})`}
          </button>

          {!me.plan && (
            <p className="text-[11px] text-[#FFB547]">
              Necesitas un plan activo con cuota disponible para emitir configuraciones nuevas.
            </p>
          )}
        </div>

        {/* APK Android Card */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-[#242933] bg-[#101215]/95 p-5">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#B6F23B]/30 bg-[#B6F23B]/10 text-[#B6F23B]">
              <AndroidEmblem size={22} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#F4F6F8]">App oficial para Android (APK)</h3>
              <p className="mt-0.5 text-xs text-[#9097A6]">
                Conexión con un toque, selector AmneziaWG / WireGuard / IKEv2 y ping sin VPN.
              </p>
            </div>
          </div>

          <a
            href={APK_DOWNLOAD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl border border-[#242933] bg-[#07080A] px-4 py-2.5 text-xs font-bold text-[#F4F6F8] hover:border-[#B6F23B]/60 hover:text-[#B6F23B] transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar APK
          </a>
        </div>
      </section>

      {/* Right Result Panel: Real Scannable QR + .conf OR IKEv2 Credentials */}
      <section className="lg:col-span-6 rounded-3xl border border-[#242933] bg-[#101215]/95 p-6">
        {confText && confProto ? (
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-full flex items-center justify-between text-xs">
              <span className="font-bold text-[#B6F23B]">
                {confProto === 'amneziawg' ? 'AmneziaWG' : 'WireGuard'} listo
              </span>
              <span className="font-mono text-[#8FD3FF]">vpnmax-{confDevice}.conf</span>
            </div>

            <RealQrCode
              value={confText}
              size={190}
              alt={`Código QR ${confProto} para ${confDevice}`}
            />

            <p className="text-xs text-[#9097A6] max-w-sm">
              Escanea este QR desde la app {confProto === 'amneziawg' ? 'AmneziaWG' : 'WireGuard'} o
              descarga el archivo <span className="font-mono text-[#F4F6F8]">.conf</span> para importarlo.
            </p>

            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => downloadTextFile(`vpnmax-${confDevice}.conf`, confText)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23B] py-2.5 text-xs font-extrabold text-[#0B1203] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar .conf
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('conf', confText)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#242933] bg-[#07080A] py-2.5 text-xs font-bold text-[#F4F6F8] hover:border-[#3A4152] cursor-pointer"
              >
                {copiedField === 'conf' ? (
                  <Check className="h-3.5 w-3.5 text-[#B6F23B]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedField === 'conf' ? 'Copiado' : 'Copiar configuración'}
              </button>
            </div>

            <div className="w-full pt-2 border-t border-[#1A1E26] text-left">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowRawConf((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8FD3FF] hover:underline cursor-pointer"
                >
                  <FileCode className="h-3.5 w-3.5" />
                  {showRawConf ? 'Ocultar vista previa' : 'Ver contenido .conf'}
                </button>
                {showRawConf && (
                  <button
                    type="button"
                    onClick={() => setRevealKey((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
                  >
                    {revealKey ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    {revealKey ? 'Ocultar PrivateKey' : 'Mostrar PrivateKey'}
                  </button>
                )}
              </div>

              {showRawConf && (
                <pre className="mt-2.5 max-h-56 overflow-auto rounded-2xl border border-[#242933] bg-[#07080A] p-3.5 font-mono text-[11px] leading-relaxed text-[#9097A6]">
                  {revealKey ? confText : maskPrivateKeys(confText)}
                </pre>
              )}
            </div>
          </div>
        ) : ikev2Data ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#B6F23B]">
                <Shield className="h-4 w-4" />
                <span className="text-xs font-bold">Credenciales IKEv2 · {confDevice}</span>
              </div>
              <span className="font-mono text-[11px] text-[#9097A6]">EAP-MSCHAPv2</span>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  ['Servidor', 'server', ikev2Data.server],
                  ['Identidad remota', 'identity', ikev2Data.identity],
                  ['Usuario EAP', 'username', ikev2Data.username],
                ] as const
              ).map(([label, key, val]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] text-[#5D6575]">{label}</span>
                    <span className="block font-mono text-xs font-bold text-[#F4F6F8] truncate">
                      {val}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(key, val)}
                    className="shrink-0 text-[#9097A6] hover:text-[#B6F23B] cursor-pointer"
                    aria-label={`Copiar ${label}`}
                  >
                    {copiedField === key ? (
                      <Check className="h-4 w-4 text-[#B6F23B]" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              ))}

              {/* Password row */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#242933] bg-[#07080A] px-3.5 py-2.5">
                <div className="min-w-0">
                  <span className="block text-[10px] text-[#5D6575]">Contraseña EAP</span>
                  <span className="block font-mono text-xs font-bold text-[#F4F6F8] truncate">
                    {showIkev2Pass ? ikev2Data.password : '••••••••••••••••••••••••'}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowIkev2Pass((v) => !v)}
                    aria-label={showIkev2Pass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
                  >
                    {showIkev2Pass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy('password', ikev2Data.password)}
                    aria-label="Copiar contraseña"
                    className="text-[#9097A6] hover:text-[#B6F23B] cursor-pointer"
                  >
                    {copiedField === 'password' ? (
                      <Check className="h-4 w-4 text-[#B6F23B]" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => downloadTextFile('vpnmax-ca.pem', ikev2Data.ca_pem)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B6F23B] py-2.5 text-xs font-extrabold text-[#0B1203] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Descargar CA (.pem)
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('ca', ikev2Data.ca_pem)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#242933] bg-[#07080A] py-2.5 text-xs font-bold text-[#F4F6F8] cursor-pointer"
              >
                {copiedField === 'ca' ? (
                  <Check className="h-3.5 w-3.5 text-[#B6F23B]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedField === 'ca' ? 'CA copiado' : 'Copiar CA PEM'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[320px] flex-col items-center justify-center text-center px-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#242933] bg-[#07080A] text-[#8FD3FF]">
              <QrCode className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-extrabold">Tu configuración aparecerá aquí</h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#9097A6]">
              Elige un protocolo (<span className="text-[#F4F6F8]">AmneziaWG</span>,{' '}
              <span className="text-[#F4F6F8]">WireGuard</span> o{' '}
              <span className="text-[#F4F6F8]">IKEv2</span>), escribe el nombre del equipo y pulsa el botón para generar tus credenciales reales.
            </p>
          </div>
        )}
      </section>
    </div>
  )
}
