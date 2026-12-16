import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import qrcode from 'qrcode-generator'
import { useState, type FormEvent } from 'react'
import { Button, buttonClasses } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { ApiError } from '@/lib/api/client'
import { api } from '@/lib/api/endpoints'

const APK_URL = 'https://github.com/MaxxCode93/vpnmax/releases/latest'
// IKEv2 devuelve datos de perfil, no un archivo .conf: la web aún no lo ofrece.
const WEB_MODES = ['amneziawg', 'wireguard']

function qrDataUrl(text: string): string {
  const qr = qrcode(0, 'L')
  qr.addData(text)
  qr.make()
  return qr.createDataURL(4, 16)
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `vpnmax-${name}.conf`
  link.click()
  URL.revokeObjectURL(url)
}

export function Connect() {
  const queryClient = useQueryClient()
  const [device, setDevice] = useState('')
  const [chosen, setChosen] = useState('amneziawg')
  const protocols = useQuery({
    queryKey: ['protocols'],
    queryFn: ({ signal }) => api.protocols(signal),
  })
  const modes = protocols.data?.filter((p) => WEB_MODES.includes(p.id)) ?? []
  // gcTime 0: el .conf lleva la clave privada y no debe quedarse en caché.
  const config = useMutation({
    mutationFn: api.config,
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['devices'] }),
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    config.mutate({ mode: chosen, device })
  }

  return (
    <section className="max-w-2xl space-y-8">
      <header>
        <h1 className="text-4xl font-black tracking-tight">Conectar</h1>
        <p className="mt-3 max-w-prose text-muted">
          En Android, lo más fácil es instalar la app e iniciar sesión con tu correo. Para otros
          equipos, genera una configuración.
        </p>
        <a href={APK_URL} className={`${buttonClasses('primary', 'lg')} mt-4`}>
          Descargar la app para Android
        </a>
      </header>

      <form onSubmit={onSubmit} className="space-y-4">
        <h2 className="text-2xl font-bold tracking-tight">Configuración manual</h2>
        <Field
          label="Nombre del dispositivo"
          hint="Letras, números, guion o guion bajo. Por ejemplo: portatil"
          required
          maxLength={32}
          pattern="[A-Za-z0-9_\-]+"
          value={device}
          onChange={(event) => {
            setDevice(event.target.value)
            config.reset()
          }}
        />
        {modes.length > 1 && (
          <fieldset className="flex flex-wrap gap-4">
            <legend className="mb-2 text-sm text-muted">Modo de conexión</legend>
            {modes.map((mode) => (
              <label key={mode.id} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  checked={chosen === mode.id}
                  onChange={() => {
                    setChosen(mode.id)
                    config.reset()
                  }}
                />
                {mode.name}
              </label>
            ))}
          </fieldset>
        )}
        {config.isError && (
          <p role="alert" className="text-sm text-coral">
            {config.error instanceof ApiError
              ? config.error.detail
              : 'No se pudo generar. Inténtalo de nuevo.'}
          </p>
        )}
        <Button type="submit" disabled={config.isPending}>
          {config.isPending ? 'Generando…' : 'Generar configuración'}
        </Button>
      </form>

      {config.data && (
        <div className="space-y-4">
          <img
            src={qrDataUrl(config.data)}
            alt="Código QR de la configuración"
            className="w-full max-w-xs rounded-xs bg-white [image-rendering:pixelated]"
          />
          <Button onClick={() => download(device, config.data)}>Descargar archivo .conf</Button>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>
              Instala la aplicación oficial de {chosen === 'wireguard' ? 'WireGuard' : 'AmneziaWG'}.
            </li>
            <li>Escanea el código desde el móvil o importa el archivo.</li>
            <li>Activa la conexión.</li>
          </ol>
          <p className="text-sm text-muted">No compartas el código ni el archivo: dan acceso a tu plan.</p>
        </div>
      )}
    </section>
  )
}
