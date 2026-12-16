import { useQuery } from '@tanstack/react-query'
import type { Tone } from '@/components/ui/StatusDot'
import { api } from '@/lib/api/endpoints'

export interface ServiceStatus {
  tone: Tone
  label: string
  retry: () => void
}

/** Estado del servicio según GET /health, que se vuelve a consultar cada 30 s. */
export function useServiceStatus(): ServiceStatus {
  const query = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api.health(signal),
    refetchInterval: 30_000,
    retry: false,
  })
  const retry = () => void query.refetch()

  if (query.isPending) return { tone: 'idle', label: 'Comprobando…', retry }
  if (query.isError || query.data?.status !== 'ok') {
    return { tone: 'bad', label: 'Sin respuesta del servidor', retry }
  }
  return { tone: 'ok', label: 'Servicio en línea', retry }
}
