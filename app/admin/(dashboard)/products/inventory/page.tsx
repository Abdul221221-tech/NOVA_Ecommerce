import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const supabase = await createClient()
  const n = Number((await searchParams).page)
  const page = Number.isSafeInteger(n) && n > 0 && n <= 100000 ? n : 1
  const size = 25
  const { data, error, count } = await supabase.from('products')
    .select('id,title,status,product_variants(stock_quantity)', { count: 'exact' })
    .order('id').range((page-1)*size,page*size-1)
  return <section className="space-y-5 min-w-0">
    <h1 className="text-3xl font-bold">Product inventory</h1>
    <p className="text-muted-foreground">Stock totals across all variants of each product.</p>
    {error ? <p role="alert">Unable to load inventory.</p> : <>
      <div className="overflow-x-auto rounded-xl border border-white/10"><table className="w-full text-left text-sm">
      <thead><tr><th className="p-4">Product</th><th className="p-4">Status</th><th className="p-4">Stock</th></tr></thead>
      <tbody>{(data ?? []).map(product => {
        const stock = (product.product_variants ?? []).reduce((sum: number, variant: {stock_quantity: number | null}) => sum + (variant.stock_quantity ?? 0), 0)
        return <tr key={product.id} className="border-t border-white/10"><td className="p-4"><Link href={`/admin/products/${product.id}`}>{product.title}</Link></td><td className="p-4">{product.status}</td><td className="p-4">{stock === 0 ? 'Out of stock' : stock}</td></tr>
      })}</tbody></table>{!data?.length && <p className="p-4">No products on this page.</p>}</div>
      <nav className="flex gap-4" aria-label="Inventory pages">{page > 1 && <Link href={`?page=${page-1}`}>Previous</Link>}<span>Page {page}</span>{page*size < (count ?? 0) && <Link href={`?page=${page+1}`}>Next</Link>}</nav>
    </>}
  </section>
}
