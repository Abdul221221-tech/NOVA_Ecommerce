import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'platform_admin') redirect('/admin/login')
  const params = await searchParams
  const parsed = Number(params.page)
  const page = Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 100000 ? parsed : 1
  const size = 25
  const { data, error, count } = await supabase.from('profiles').select('id,name,email', { count: 'exact' }).eq('role','customer').order('id').range((page-1)*size,page*size-1)
  return (
    <section className="space-y-6 min-w-0">
      <h1 className="text-3xl font-bold text-white">Customers</h1>
      <p className="text-slate-400">Registered customer accounts</p>
      {error ? <p role="alert" className="text-red-400">Unable to load customers. Please retry.</p> : <>
        <p className="text-sm text-slate-400">{count ?? 0} customers</p>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/5"><tr><th className="p-4">Name</th><th className="p-4">Email</th><th className="p-4">Customer ID</th></tr></thead>
            <tbody>{(data ?? []).map(customer => <tr key={customer.id} className="border-t border-white/10"><td className="p-4">{customer.name || 'Not provided'}</td><td className="p-4">{customer.email || 'Not provided'}</td><td className="p-4 font-mono text-xs">{customer.id}</td></tr>)}</tbody>
          </table>
          {!data?.length && <p className="p-4 text-slate-400">No customers on this page.</p>}
        </div>
        <nav aria-label="Customer pages" className="flex gap-4 items-center">
          {page > 1 && <Link href={`/admin/users?page=${page-1}`}>Previous</Link>}
          <span>Page {page}</span>
          {page*size < (count ?? 0) && <Link href={`/admin/users?page=${page+1}`}>Next</Link>}
        </nav>
      </>}
    </section>
  )
}
