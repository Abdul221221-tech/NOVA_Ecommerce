import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { disablePromotion } from '@/app/actions/admin'
export default async function Page(){
const supabase=await createClient()
const {data:{user}}=await supabase.auth.getUser()
if(!user) redirect('/admin/login')
const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single()
if(profile?.role!=='platform_admin') redirect('/admin/login')
const {data,error}=await supabase.from('promotions').select('id,code,discount_type,value,starts_at,expires_at,is_active,store_id').order('starts_at',{ascending:false}).limit(100)
return <section className="space-y-5"><h1 className="text-3xl font-bold">Seller promotions</h1><p>Latest 100 promotion records. Active flags do not guarantee checkout eligibility.</p>{error ? <p role="alert">Unable to load promotions.</p> : !data?.length ? <p>No promotions.</p> : data.map(p=><article key={p.id} className="rounded-xl border border-white/10 p-4"><h2 className="font-bold">{p.code}</h2><p>{p.discount_type}: {p.value} · {p.is_active?'Enabled':'Disabled'}</p><p className="text-sm break-all">Store: {p.store_id}</p><p className="text-sm">Expires: {p.expires_at || 'No expiry recorded'}</p>{p.is_active && <form action={disablePromotion.bind(null,p.id)}><button className="mt-3 rounded bg-red-900 px-3 py-2 text-sm">Disable promotion</button></form>}</article>)}</section>
}
