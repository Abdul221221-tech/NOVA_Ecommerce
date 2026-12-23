import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function BrandsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'platform_admin') redirect('/admin/login')
  const parsed = Number((await searchParams).page)
  const page = Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100000 ? parsed : 1
  const size = 25
  const { data, error, count } = await supabase.from('products').select('id,title,brand,status', { count: 'exact' }).not('brand','is',null).neq('brand','').order('brand').order('id').range((page-1)*size,page*size-1)
  return <section className="space-y-6 min-w-0">
    <h1 className="text-3xl font-bold text-white">Brands</h1>
    <p className="text-slate-400">Review brand assignments on products. Brands are currently stored as product text fields, not a separate registry.</p>
    {error ? <p role="alert" className="text-red-400">Unable to load brand assignments.</p> : <>
      <p className="text-sm text-slate-400">{count ?? 0} branded products</p>
      <div className="overflow-x-auto rounded-xl border border-white/10"><table className="w-full text-left text-sm">
        <thead className="bg-white/5"><tr><th className="p-4">Brand</th><th className="p-4">Product</th><th className="p-4">Status</th></tr></thead>
        <tbody>{(data ?? []).map(product => <tr key={product.id} className="border-t border-white/10"><td className="p-4">{product.brand}</td><td className="p-4"><Link className="text-fuchsia-400 hover:underline" href={`/admin/products/${product.id}`}>{product.title}</Link></td><td className="p-4">{product.status}</td></tr>)}</tbody>
      </table>{!data?.length && <p className="p-4">No branded products on this page.</p>}</div>
      <nav aria-label="Brand pages" className="flex gap-4">{page > 1 && <Link href={`/admin/brands?page=${page-1}`}>Previous</Link>}<span>Page {page}</span>{page*size < (count ?? 0) && <Link href={`/admin/brands?page=${page+1}`}>Next</Link>}</nav>
    </>}
  </section>
}
