export type NexoraRole = 'ADMIN' | 'COORDINATOR' | 'COURIER' | 'PARTNER'

export interface NexoraUser {
  id: string
  fullName: string
  email: string
  phone?: string | null
  role: NexoraRole
  agencyId?: string | null
}

export function useNexoraApi() {
  const runtimeConfig = useRuntimeConfig()
  const baseUrl = (runtimeConfig.public.apiBase as string) || 'http://localhost:4000/api'
  const token = useState<string>('nexora_token', () => '')
  const user = useState<NexoraUser | null>('nexora_user', () => null)

  const persistSession = () => {
    if (import.meta.client) {
      localStorage.setItem('nexora_token', token.value)
      if (user.value) {
        localStorage.setItem('nexora_user', JSON.stringify(user.value))
      } else {
        localStorage.removeItem('nexora_user')
      }
    }
  }

  const restoreSession = () => {
    if (!import.meta.client) return

    const savedToken = localStorage.getItem('nexora_token') || ''
    const savedUser = localStorage.getItem('nexora_user')

    if (savedToken) token.value = savedToken
    if (savedUser) {
      try {
        user.value = JSON.parse(savedUser) as NexoraUser
      } catch {
        user.value = null
      }
    }
  }

  const clearSession = () => {
    token.value = ''
    user.value = null
    if (import.meta.client) {
      localStorage.removeItem('nexora_token')
      localStorage.removeItem('nexora_user')
    }
  }

  const request = async (path: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers || {})
    if (token.value) {
      headers.set('Authorization', `Bearer ${token.value}`)
    }

    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    })

    return response
  }

  return {
    baseUrl,
    token,
    user,
    request,
    persistSession,
    restoreSession,
    clearSession,
    isAuthenticated: computed(() => Boolean(token.value)),
  }
}
