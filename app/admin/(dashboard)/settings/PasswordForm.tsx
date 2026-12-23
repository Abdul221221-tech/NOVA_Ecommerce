'use client'
import { useActionState } from 'react'
import { updatePassword } from '@/app/actions/auth'

export function AdminPasswordForm() {
  const [result, action, pending] = useActionState(async (_: { error: string | null, success: boolean }, form: FormData) => updatePassword(form), { error: null, success: false })
  return <form action={action} className="mt-4 max-w-md space-y-3">
    <h3 className="font-semibold">Change password</h3>
    {[['currentPassword', 'Current password'], ['newPassword', 'New password'], ['confirmPassword', 'Confirm new password']].map(([name, label]) =>
      <label key={name} className="block text-sm">{label}
        <input className="mt-1 block w-full rounded-lg border border-white/15 bg-slate-900 p-2" name={name} type="password" autoComplete={name === 'currentPassword' ? 'current-password' : 'new-password'} required minLength={name === 'currentPassword' ? 1 : 6} />
      </label>
    )}
    <button disabled={pending} className="rounded-lg bg-fuchsia-600 px-4 py-2 text-white disabled:opacity-50">{pending ? 'Saving…' : 'Update password'}</button>
    {result.error && <p role="alert" className="text-red-300">{result.error}</p>}
    {result.success && <p role="status" className="text-green-300">Password updated successfully.</p>}
  </form>
}
