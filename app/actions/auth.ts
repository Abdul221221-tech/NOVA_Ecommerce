'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { cookies, headers } from 'next/headers'
import { sessionScope } from '@/lib/supabase/session-scope'
import { registerAccount, registrationMessage, type RegistrationResult } from '@/lib/supabase/register-account'
import { mergeGuestCart } from './cart'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { z } from 'zod'

function safeInternalPath(value: string | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback
  return value
}

const LoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
  currentPath: z.string().optional().default('/'),
  redirectTo: z.string().optional()
})

const SignupSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(1, 'Name is required').max(100, 'Name is too long'),
  role: z.enum(['customer', 'seller']).optional().default('customer'),
  currentPath: z.string().optional().default('/'),
  redirectTo: z.string().optional()
})

const PasswordUpdateSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string().min(6, 'Confirm password must be at least 6 characters')
}).refine(data => data.newPassword === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"]
})

export async function login(formData: FormData) {
  const parsed = LoginSchema.safeParse({
    email: formData.get('email')?.toString().trim(),
    password: formData.get('password')?.toString(),
    rememberMe: formData.get('rememberMe') === 'on',
    currentPath: formData.get('currentPath')?.toString(),
    redirectTo: formData.get('redirectTo')?.toString()
  })
  
  if (!parsed.success) {
    const errorMsg = parsed.error.message || 'Invalid input'
    const currentPath = safeInternalPath(formData.get('currentPath')?.toString())
    const separator = currentPath.includes('?') ? '&' : '?'
    return redirect(`${currentPath}${separator}error=${encodeURIComponent(errorMsg)}`)
  }

  const { email, password, rememberMe } = parsed.data
  const currentPath = safeInternalPath(parsed.data.currentPath)
  const redirectTo = safeInternalPath(parsed.data.redirectTo)

  const cookieStore = await cookies()
  const scope = sessionScope((await headers()).get('x-pathname') || '/')
  cookieStore.set(`nova-remember-me-${scope}`, rememberMe ? 'true' : 'false', { path: '/', sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production' })

  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    const separator = currentPath.includes('?') ? '&' : '?'
    // Generic error message for security
    const safeMsg = error.message.includes('credential') ? 'Invalid login credentials' : 'An error occurred during login'
    return redirect(`${currentPath}${separator}error=${encodeURIComponent(safeMsg)}`)
  }

  if (data?.user) {
    try {
      await mergeGuestCart(data.user.id)
    } catch (e) {
      console.error("Failed to merge cart:", e)
    }
    
    // Failsafe: if profile is somehow missing, try to create it silently
    const { data: profile } = await supabase.from('profiles').select('id').eq('id', data.user.id).single()
    if (!profile) {
      const adminClient = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
      await adminClient.from('profiles').insert({
        id: data.user.id,
        email: data.user.email,
        role: 'customer',
        name: data.user.user_metadata?.name || ''
      })
    }

    if (scope === 'admin') {
      const { data: profileCheck } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
      if (profileCheck?.role === 'platform_admin') {
        return redirect('/admin')
      } else {
        await supabase.auth.signOut({ scope: 'local' })
        return redirect(`/admin/login?error=${encodeURIComponent('Access denied. You do not have permission to access the Admin Panel.')}`)
      }
    }

    const { data: finalProfile } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
    if (scope === 'seller') {
      if (finalProfile?.role !== 'seller') {
        await supabase.auth.signOut({ scope: 'local' })
        redirect('/seller/login?error=Seller+account+required')
      }
      const { data: store } = await supabase.from('stores').select('status').eq('owner_id', data.user.id).single()
      redirect(!store ? '/seller/create-store' : store.status === 'approved' ? '/seller' : store.status === 'suspended' ? '/seller/suspended' : '/seller/pending')
    }
    if (scope !== 'customer' || finalProfile?.role !== 'customer') {
      await supabase.auth.signOut({ scope: 'local' })
      redirect('/login?error=Customer+account+required')
    }

  }

  if (redirectTo && redirectTo.startsWith('/')) {
    redirect(redirectTo)
  }
  redirect('/')
}

export async function signup(formData: FormData) {
  const scope = sessionScope((await headers()).get('x-pathname') || '/')
  if (scope === 'admin') redirect('/admin/login')
  const role = scope === 'seller' ? 'seller' : 'customer'
  const signupPath = role === 'seller' ? '/seller/signup' : '/signup'
  const loginPath = role === 'seller' ? '/seller/login' : '/login'

  const parsed = SignupSchema.safeParse({
    email: formData.get('email')?.toString().trim(),
    password: formData.get('password')?.toString(),
    name: formData.get('name')?.toString().trim(),
    role,
    currentPath: signupPath,
    redirectTo: formData.get('redirectTo')?.toString()
  })

  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || 'Invalid input'
    return redirect(`${signupPath}?error=${encodeURIComponent(errorMsg)}`)
  }

  const { email, password, name } = parsed.data
  const redirectTo = safeInternalPath(parsed.data.redirectTo)
  let result: RegistrationResult
  try {
    const adminClient = createAdminClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
    )
    result = await registerAccount(adminClient, createClient, { email, password, name, role })
  } catch {
    result = { ok: false, stage: 'create_user', code: 'auth_configuration_error', accountCreated: false }
  }

  if (!result.ok) {
    const reference = crypto.randomUUID().slice(0, 8)
    // Log only safe diagnostics: never log passwords, emails, keys or raw errors.
    console.error('NOVA registration failed', {
      reference, stage: result.stage, code: result.code, status: result.status, role,
      accountCreated: result.accountCreated
    })
    const duplicate = result.code === 'email_exists' || result.code === 'user_already_exists'
    const destination = duplicate || result.accountCreated ? loginPath : signupPath
    const detail = registrationMessage(result)
    return redirect(`${destination}?error=${encodeURIComponent(`${detail} (Ref: ${reference})`)}`)
  }

  if (role === 'seller') return redirect('/seller/pending')
  try {
    await mergeGuestCart(result.userId)
  } catch {
    console.warn('NOVA customer cart merge failed after signup')
  }
  redirect(redirectTo)
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: 'local' })
  
  const scope = sessionScope((await headers()).get('x-pathname') || '/')
  if (scope === 'seller') redirect('/seller/login')
  if (scope === 'admin') redirect('/admin/login')

  redirect('/')
}

export async function updatePassword(formData: FormData) {
  const parsed = PasswordUpdateSchema.safeParse({
    currentPassword: formData.get('currentPassword')?.toString(),
    newPassword: formData.get('newPassword')?.toString(),
    confirmPassword: formData.get('confirmPassword')?.toString()
  })

  if (!parsed.success) {
    return { error: parsed.error.message || 'Invalid input', success: false }
  }

  const { currentPassword, newPassword } = parsed.data
  const supabase = await createClient()
  
  // Verify current user
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user || !user.email) {
    return { error: 'Unauthorized. Please log in again.', success: false }
  }

  // Verify current password by attempting to sign in
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: currentPassword
  })
  if (signInError) {
    return { error: 'Incorrect current password', success: false }
  }

  // Update password securely
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword
  })
  
  if (updateError) {
    return { error: 'Failed to update password', success: false }
  }

  return { error: null, success: true }
}

export async function requestPasswordReset(formData: FormData) {
  const email = formData.get('email')?.toString()
  const emailSchema = z.string().email()
  
  if (!email || !emailSchema.safeParse(email).success) {
    return { error: 'Valid email is required', success: false }
  }

  const supabase = await createClient()
  const origin = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  const scope = sessionScope((await headers()).get('x-pathname') || '/')
  const target = scope === 'seller' ? '/seller/update-password' : '/update-password'
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin.replace(/\/$/, "")}${target}`,
  })

  if (error) {
    return { error: 'Failed to request password reset', success: false }
  }

  return { error: null, success: true }
}

export async function resetPassword(formData: FormData) {
  const newPassword = formData.get('newPassword')?.toString() || ''
  const confirmPassword = formData.get('confirmPassword')?.toString() || ''

  if (newPassword !== confirmPassword) {
    return { error: 'Passwords do not match', success: false }
  }
  if (newPassword.length < 6) {
    return { error: 'Password must be at least 6 characters', success: false }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Open a valid password reset link first', success: false }
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  const scope = sessionScope((await headers()).get('x-pathname') || '/')
  if (profile?.role !== scope) return { error: 'Account type does not match this reset page', success: false }
  const { error } = await supabase.auth.updateUser({
    password: newPassword
  })

  if (error) {
    return { error: 'Failed to reset password', success: false }
  }

  return { error: null, success: true }
}
