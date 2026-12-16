import { useSyncExternalStore } from 'react'
import { getStatus, subscribe, type AuthStatus } from './session'

export function useAuthStatus(): AuthStatus {
  return useSyncExternalStore(subscribe, getStatus)
}
