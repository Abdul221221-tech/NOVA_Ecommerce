import type { SupabaseClient } from '@supabase/supabase-js'

export type RegistrationStage = 'create_user' | 'profile' | 'store' | 'sign_in'
type RegistrationRole = 'customer' | 'seller'
type RegistrationInput = { email: string; password: string; name: string; role: RegistrationRole }

export type RegistrationFailure = {
  ok: false
  stage: RegistrationStage
  code: string
  status?: number
  accountCreated: boolean
}

export type RegistrationResult = RegistrationFailure | { ok: true; userId: string }

function failure(stage: RegistrationStage, error: unknown, accountCreated: boolean): RegistrationFailure {
  const value = error as { code?: unknown; status?: unknown; message?: unknown } | null
  let code = typeof value?.code === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value.code) ? value.code : 'unknown'
  // Some older Auth deployments return a duplicate without an API error code.
  if (code === 'unknown' && typeof value?.message === 'string' && /already (?:been )?registered/i.test(value.message)) code = 'email_exists'
  return { ok: false, stage, code, status: typeof value?.status === 'number' ? value.status : undefined, accountCreated }
}

export function registrationMessage(result: RegistrationFailure) {
  if (result.accountCreated) {
    return 'Your account was created, but setup or automatic sign-in could not finish. Try signing in, or contact support if the problem continues.'
  }
  if (result.code === 'email_exists' || result.code === 'user_already_exists') {
    return 'If you already have an account, please sign in or reset your password.'
  }
  if (result.code === 'weak_password') return 'Choose a stronger password and try again.'
  if (['email_address_invalid', 'invalid_email', 'email_address_not_authorized'].includes(result.code)) return 'Please check your email address and try again.'
  if (result.status === 429 || ['over_request_rate_limit', 'over_email_send_rate_limit', 'over_sms_send_rate_limit'].includes(result.code)) return 'Too many registration attempts. Please wait a moment before trying again.'
  return 'Registration is temporarily unavailable. Please try again later or contact support.'
}

// Server-only workflow. All privileges come from the server-selected role and
// verified profile, never from a role submitted by a browser form.
export async function registerAccount(
  admin: SupabaseClient,
  sessionClient: () => Promise<SupabaseClient>,
  input: RegistrationInput,
): Promise<RegistrationResult> {
  let stage: RegistrationStage = 'create_user'
  let accountCreated = false
  try {
    const { data, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: input.password,
      email_confirm: true,
      app_metadata: { nova_role: input.role },
      user_metadata: { role: input.role, name: input.name },
    })
    if (error || !data?.user?.id) return failure(stage, error, false)
    const userId = data.user.id
    accountCreated = true

    stage = 'profile'
    const existing = await admin.from('profiles').select('role').eq('id', userId).maybeSingle()
    if (existing.error) return failure(stage, existing.error, true)
    const profile = existing.data ? existing : await admin.from('profiles').insert({
      id: userId, email: data.user.email, role: input.role, name: input.name,
    }).select('role').single()
    if (profile.error || profile.data?.role !== input.role) {
      return failure(stage, profile.error ?? { code: 'profile_role_mismatch' }, true)
    }

    if (input.role === 'seller') {
      stage = 'store'
      const existingStore = await admin.from('stores').select('id, status').eq('owner_id', userId).maybeSingle()
      if (existingStore.error) return failure(stage, existingStore.error, true)
      if (!existingStore.data) {
        const baseSlug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '').slice(0, 65) || 'store'
        const store = await admin.from('stores').insert({
          owner_id: userId, name: input.name, slug: `${baseSlug}-${crypto.randomUUID().slice(0, 12)}`,
          description: 'A premium store on NOVA.', status: 'pending',
        }).select('id, status').single()
        if (store.error || store.data?.status !== 'pending') return failure(stage, store.error ?? { code: 'store_not_pending' }, true)
      } else if (existingStore.data.status !== 'pending') {
        return failure(stage, { code: 'store_not_pending' }, true)
      }
    }

    stage = 'sign_in'
    const supabase = await sessionClient()
    const signedIn = await supabase.auth.signInWithPassword({ email: input.email, password: input.password })
    if (signedIn.error || !signedIn.data?.session || signedIn.data.user?.id !== userId) {
      if (signedIn.data?.session) await supabase.auth.signOut({ scope: 'local' })
      return failure(stage, signedIn.error ?? { code: 'session_not_created' }, true)
    }
    return { ok: true, userId }
  } catch (error) {
    return failure(stage, error, accountCreated)
  }
}
