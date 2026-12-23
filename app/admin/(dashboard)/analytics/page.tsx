import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
export default async function Page(){
const supabase=await createClient()
const {data:{user}}=await supabase.auth.getUser()
if(!user) redirect('/admin/login')
const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single()
if(profile?.role!=='platform_admin') redirect('/admin/login')
const results=await Promise.all([supabase.from('orders').select('id',{count:'exact',head:true}),supabase.from('products').select('id',{count:'exact',head:true}),supabase.from('stores').select('id',{count:'exact',head:true}).eq('status','approved'),supabase.from('profiles').select('id',{count:'exact',head:true}).eq('role','customer')])
return <section className="space-y-5"><h1 className="text-3xl font-bold">Platform analytics</h1><p>Current database counts across the platform.</p><div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{['Orders','Products','Approved stores','Customers'].map((label,i)=><article key={label} className="rounded-xl border border-white/10 p-5"><h2>{label}</h2><p className="text-3xl font-bold">{results[i].error?'Unavailable':results[i].count??0}</p></article>)}</div></section>
}
