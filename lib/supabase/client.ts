import { createBrowserClient } from '@supabase/ssr'
import { sessionCookie } from './session-scope'

function makeClient(name: string) {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookieOptions: { name }, isSingleton: false }
  )
}
const clients = new Map<string, ReturnType<typeof makeClient>>()
export function createClient() {
  const name = sessionCookie(typeof window === 'undefined' ? '/' : window.location.pathname)
  if (typeof window === 'undefined') return makeClient(name)
  const existing = clients.get(name)
  if (existing) return existing
  const client = makeClient(name)
  clients.set(name, client)
  return client
}
