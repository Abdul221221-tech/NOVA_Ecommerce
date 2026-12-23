import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

const money = (value: number | string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value))

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'platform_admin') redirect('/admin/login')
  const parsed = Number((await searchParams).page)
  const page = Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100000 ? parsed : 1
  const size = 25
  const { data, error, count } = await supabase.from('orders').select('id, status, total, platform_fee, seller_payout, stripe_payment_intent_id, created_at', { count: 'exact' }).order('created_at', { ascending: false }).order('id').range((page-1)*size,page*size-1)
  return <section className="space-y-6 min-w-0">
    <h1 className="text-3xl font-bold text-white">Payments</h1>
    <p className="text-slate-400">Order financial records. Order status and payment intent references do not independently confirm settlement or refunds.</p>
    {error ? <p role="alert" className="text-red-400">Unable to load payment records.</p> : <>
      <p className="text-sm text-slate-400">{count ?? 0} orders</p>
      <div className="overflow-x-auto rounded-xl border border-white/10"><table className="w-full text-left text-sm">
        <thead className="bg-white/5"><tr>{['Order','Order status','Total','Platform fee','Calculated seller payout','Payment intent'].map(label => <th key={label} className="p-4 whitespace-nowrap">{label}</th>)}</tr></thead>
        <tbody>{(data ?? []).map(order => <tr key={order.id} className="border-t border-white/10"><td className="p-4 font-mono text-xs">{order.id}</td><td className="p-4">{order.status}</td><td className="p-4">{money(order.total)}</td><td className="p-4">{money(order.platform_fee)}</td><td className="p-4">{money(order.seller_payout)}</td><td className="p-4 font-mono text-xs">{order.stripe_payment_intent_id || 'Not recorded'}</td></tr>)}</tbody>
      </table>{!data?.length && <p className="p-4">No orders on this page.</p>}</div>
      <nav aria-label="Payment pages" className="flex gap-4">{page > 1 && <Link href={`/admin/payments?page=${page-1}`}>Previous</Link>}<span>Page {page}</span>{page*size < (count ?? 0) && <Link href={`/admin/payments?page=${page+1}`}>Next</Link>}</nav>
    </>}
  </section>
}
