import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

export function RealQrCode({
  value,
  size = 176,
  alt = 'Código QR de configuración VPN',
}: {
  value: string
  size?: number
  alt?: string
}) {
  const [dataUrl, setDataUrl] = useState<string>('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!value) {
      setDataUrl('')
      return
    }
    QRCode.toDataURL(value, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: size * 2,
      color: {
        dark: '#07080A',
        light: '#F4F6F8',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setDataUrl(url)
          setFailed(false)
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [value, size])

  if (failed) {
    return (
      <div
        className="flex items-center justify-center rounded-2xl border border-[#242933] bg-[#171A20] p-4 text-center text-xs text-[#9097A6]"
        style={{ width: size, height: size }}
      >
        No se pudo generar el QR. Usa la descarga .conf.
      </div>
    )
  }

  if (!dataUrl) {
    return (
      <div
        className="animate-pulse rounded-2xl bg-[#171A20]"
        style={{ width: size, height: size }}
      />
    )
  }

  return (
    <div className="rounded-2xl bg-[#F4F6F8] p-2.5 shadow-inner">
      <img
        src={dataUrl}
        alt={alt}
        width={size}
        height={size}
        className="block rounded-lg"
        style={{ width: size, height: size }}
      />
    </div>
  )
}
