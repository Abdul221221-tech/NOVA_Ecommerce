import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
export default async function Page(){
const supabase=await createClient()
const {data:{user}}=await supabase.auth.getUser()
if(!user) redirect('/admin/login')
const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single()
if(profile?.role!=='platform_admin') redirect('/admin/login')
const {data,error}=await supabase.from('orders').select('id,store_id,status,seller_payout,platform_fee').order('created_at',{ascending:false}).limit(100)
const money=(v:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v)
return <section className="space-y-5"><h1 className="text-3xl font-bold">Seller payout ledger</h1><p>Calculated amounts for the latest 100 orders. These are not verified transfers or payable balances.</p>{error?<p role="alert">Unable to load ledger.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Order','Store','Order status','Calculated payout','Platform fee'].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{(data??[]).map(o=><tr key={o.id} className="border-t border-white/10"><td className="p-3">{o.id}</td><td className="p-3">{o.store_id}</td><td className="p-3">{o.status}</td><td className="p-3">{money(Number(o.seller_payout))}</td><td className="p-3">{money(Number(o.platform_fee))}</td></tr>)}</tbody></table>{!data?.length&&<p>No order records.</p>}</div>}</section>
}
