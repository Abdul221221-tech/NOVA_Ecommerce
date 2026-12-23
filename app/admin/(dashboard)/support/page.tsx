import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { updateSupportStatus } from '@/app/actions/admin'

export default async function Page() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/admin/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'platform_admin') redirect('/admin/login')
  const { data, error } = await supabase.from('contact_messages').select('id,name,email,subject,message,status,created_at').order('created_at', { ascending: false }).limit(100)
  return <section className="space-y-5">
    <h1 className="text-3xl font-bold">Customer support inbox</h1>
    <p>Latest 100 contact submissions.</p>
    {error ? <p role="alert">Unable to load messages.</p> : !data?.length ? <p>No messages.</p> : data.map(m =>
      <article key={m.id} className="rounded-xl border border-white/10 p-4 space-y-2">
        <h2 className="font-bold">{m.subject}</h2>
        <p className="text-sm text-slate-400 break-all">{m.name} · {m.email}</p>
        <p className="whitespace-pre-wrap break-words">{m.message}</p>
        <p className="text-xs">{m.created_at}</p>
        <div className="flex flex-wrap gap-3 items-center">
          <form action={updateSupportStatus.bind(null, m.id)} className="flex flex-wrap gap-2 items-center">
            <select name="status" aria-label="Support message status" defaultValue={m.status} className="rounded bg-slate-800 p-2">
              <option value="unread">Unread</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option>
            </select>
            <button className="rounded bg-fuchsia-700 px-3 py-2 text-sm">Save status</button>
          </form>
          <a href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re: ' + m.subject)}`} className="text-fuchsia-300 underline">Reply by email</a>
        </div>
      </article>)}
  </section>
}
