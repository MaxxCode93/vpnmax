import { X } from 'lucide-react'
import { useEffect } from 'react'

export type LegalDocType = 'privacy' | 'terms' | null

export function LegalModal({
  doc,
  onClose,
}: {
  doc: LegalDocType
  onClose: () => void
}) {
  useEffect(() => {
    if (!doc) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doc, onClose])

  if (!doc) return null

  const isPrivacy = doc === 'privacy'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPrivacy ? 'Política de privacidad' : 'Términos de servicio'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-[#242933] bg-[#101215] p-6 text-left shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1A1E26] pb-4">
          <h3 className="text-lg font-extrabold tracking-tight text-[#F4F6F8]">
            {isPrivacy ? 'Privacidad' : 'Términos de uso'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#242933] bg-[#07080A] text-[#9097A6] hover:text-[#F4F6F8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-[60vh] space-y-3 overflow-y-auto pr-1 text-sm leading-relaxed text-[#9097A6]">
          {isPrivacy ? (
            <>
              <p>
                VPN Max almacena únicamente tu correo, el consumo acumulado del plan en curso, los
                dispositivos registrados y tus solicitudes de compra para poder prestar el servicio y
                controlar tu cuota.
              </p>
              <p>
                La sesión web protege el token de renovación en una cookie <span className="font-mono text-[#F4F6F8]">HttpOnly</span>;
                las claves privadas de tus dispositivos se generan para tu configuración manual o la app oficial.
              </p>
              <p>
                Puedes revocar cualquier dispositivo en la pestaña <span className="text-[#F4F6F8] font-semibold">Cuenta</span>{' '}
                para invalidar sus credenciales de inmediato.
              </p>
            </>
          ) : (
            <>
              <p>
                Cada plan otorga una cuota en GB y un periodo de vigencia en días desde su aprobación.
                Si compras un plan nuevo mientras tienes uno activo, los días y los GB se suman al ciclo actual.
              </p>
              <p>
                Las solicitudes de compra en CUP requieren confirmación manual por un administrador.
                Solo puedes mantener una solicitud pendiente a la vez y puedes cancelarla antes de su aprobación.
              </p>
              <p>
                Respeta el límite de dispositivos simultáneos de tu plan; compartir cuentas de forma abusiva
                puede suspender el acceso.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
