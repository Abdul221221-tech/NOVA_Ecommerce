import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { fetchNotifications, markAllAsRead } from '@/app/actions/notifications'
import { revalidatePath } from 'next/cache'
export default async function Page(){
const supabase=await createClient()
const {data:{user}}=await supabase.auth.getUser()
if(!user) redirect('/admin/login')
const {data:profile}=await supabase.from('profiles').select('role').eq('id',user.id).single()
if(profile?.role!=='platform_admin') redirect('/admin/login')
const {notifications,unreadCount}=await fetchNotifications()
return <section className="space-y-5"><h1 className="text-3xl font-bold">Notifications</h1><p>{unreadCount} unread in latest notifications</p><form action={async()=>{'use server';await markAllAsRead();revalidatePath('/admin/notifications')}}><button className="rounded-lg border border-white/20 px-4 py-2">Mark all as read</button></form>{!notifications.length ? <p>No notifications.</p> : notifications.map(n=><article key={n.id} className="rounded-xl border border-white/10 p-4"><h2 className="font-bold">{n.title} {!n.is_read && ' · Unread'}</h2><p className="break-words">{n.message}</p><p className="text-xs">{n.created_at}</p></article>)}</section>
}
