import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Field'
import { ApiError } from '@/lib/api/client'
import { api } from '@/lib/api/endpoints'

export function PurchaseForm({ planId, onClose }: { planId: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const create = useMutation({
    mutationFn: api.createPurchase,
    onSuccess: onClose,
    // También tras un error: un 409 indica que ya había una solicitud pendiente.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['purchases'] }),
        queryClient.invalidateQueries({ queryKey: ['me'] }),
      ]),
  })

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    create.mutate({ plan_id: planId, contact: contact.trim() || null, note: note.trim() || null })
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4">
      <Field
        label="Cómo contactarte (opcional)"
        hint="Teléfono o Telegram. Si lo dejas vacío, te escribimos a tu correo."
        maxLength={120}
        value={contact}
        onChange={(event) => setContact(event.target.value)}
      />
      <Field
        label="Nota (opcional)"
        maxLength={300}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      {create.isError && (
        <p role="alert" className="text-sm text-coral">
          {create.error instanceof ApiError
            ? create.error.detail
            : 'No se pudo enviar la solicitud. Inténtalo de nuevo.'}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Solicitando…' : 'Solicitar compra'}
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Volver
        </Button>
      </div>
    </form>
  )
}
