import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function PendingProductsPage() {
  const supabase = await createClient()
  const { data, error } = await supabase.from('products')
    .select('id,title,approval_status,created_at')
    .eq('approval_status','pending')
    .order('created_at', { ascending: true })
    .limit(100)
  return <section className="space-y-5 min-w-0">
    <h1 className="text-3xl font-bold">Pending product approvals</h1>
    <p className="text-muted-foreground">Review the oldest 100 pending products. Open a product to manage its approval.</p>
    {error ? <p role="alert">Unable to load pending products.</p> : !data?.length ? <p>No pending products.</p> : <div className="divide-y divide-white/10 rounded-xl border border-white/10">
      {data.map(product => <Link key={product.id} href={`/admin/products/${product.id}`} className="flex flex-wrap justify-between gap-3 p-4 hover:bg-white/5"><span>{product.title}</span><span className="text-amber-400">Review product</span></Link>)}
    </div>}
  </section>
}
