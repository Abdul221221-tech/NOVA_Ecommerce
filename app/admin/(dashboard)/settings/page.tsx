import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { PRICING_CONFIG } from '@/lib/pricing'
import { AdminPasswordForm } from './PasswordForm'

export default async function AdminSettingsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')
  const { data: profile } = await supabase.from('profiles').select('role, name').eq('id', user.id).single()
  if (profile?.role !== 'platform_admin') redirect('/admin/login')
  return <section className="space-y-6">
    <h1 className="text-3xl font-bold text-white">Settings &amp; security</h1>
    <div className="rounded-xl border border-white/10 bg-slate-950/50 p-5 space-y-2">
      <h2 className="text-xl font-semibold">Administrator account</h2>
      <p>{profile.name || 'Administrator'}</p>
      <p className="break-all text-slate-400">{user.email}</p>
      <AdminPasswordForm />
    </div>
    <div className="rounded-xl border border-white/10 bg-slate-950/50 p-5 space-y-2">
      <h2 className="text-xl font-semibold">Marketplace rules</h2>
      <p>Platform fee: {PRICING_CONFIG.PLATFORM_FEE_PERCENTAGE * 100}% per store subtotal.</p>
      <p>Shipping: ₹{PRICING_CONFIG.STANDARD_SHIPPING_FEE} below ₹{PRICING_CONFIG.FREE_SHIPPING_THRESHOLD} per store; free at the threshold.</p>
      <p>Seller approval is required before dashboard access.</p>
      <p>Each storefront checkout creates a separate order per store.</p>
    </div>
  </section>
}
