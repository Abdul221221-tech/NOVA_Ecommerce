import { createClient } from '@/lib/supabase/server'
import RefundsClient from '@/app/seller/(dashboard)/refunds/RefundsClient'
import { redirect } from 'next/navigation'
import RefundsExchangesClient from './RefundsExchangesClient'

export default async function AdminRefundsExchangesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id',user.id).single()
  if (profile?.role !== 'platform_admin') redirect('/admin/login')
  const { data: refunds, error: refundError } = await supabase.from('refunds').select('*, orders(id, order_group_id), profiles(name)').order('requested_at', {ascending:false}).limit(100)
  
  const { data: returns } = await supabase
    .from('return_requests')
    .select(`
      *,
      orders ( id, order_group_id, total, stores(name) ),
      order_items ( quantity, price_at_purchase, product_variants ( products ( title ) ) ),
      profiles ( name, email )
    `)
    .order('created_at', { ascending: false })
    .limit(100)

  const { data: exchanges } = await supabase
    .from('exchange_requests')
    .select(`
      *,
      orders ( id, order_group_id, total, stores(name) ),
      order_items ( quantity, price_at_purchase, product_variants ( products ( title ) ) ),
      profiles ( name, email )
    `)
    .order('created_at', { ascending: false })
    .limit(100)

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <div>
        <h1 className="font-heading text-3xl font-bold">Refunds & Exchanges</h1>
        <p className="text-muted-foreground">Manage customer return and exchange requests across all sellers.</p>
      </div>

      <h2 className="text-xl font-semibold">Financial refund requests</h2>
      {refundError ? <p role="alert">Unable to load refunds.</p> : <RefundsClient refunds={refunds ?? []} isAdmin />}
      <h2 className="text-xl font-semibold">Returns and exchanges</h2>
      <RefundsExchangesClient returns={(returns as any) || []} exchanges={(exchanges as any) || []} />
    </div>
  )
}
