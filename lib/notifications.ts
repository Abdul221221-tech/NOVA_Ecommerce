import 'server-only'
import { createClient } from '@supabase/supabase-js'
import type { NotificationData } from '@/app/actions/notifications'

function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}
function payload(userId: string, data: Partial<NotificationData>) {
  return { user_id: userId, type: data.type || 'system', title: data.title || '',
    message: data.message || '', related_id: data.related_id, icon: data.icon,
    href: data.href, is_read: false }
}
export async function createNotification(userId: string, data: Partial<NotificationData>) {
  const { error } = await adminClient().from('notifications').insert(payload(userId, data))
  if (error) throw new Error('Unable to create notification')
}
export async function notifyAdmins(data: Partial<NotificationData>) {
  const admin = adminClient()
  const { data: admins, error } = await admin.from('profiles').select('id').eq('role', 'platform_admin')
  if (error) throw new Error('Unable to find administrators')
  if (!admins?.length) return
  const result = await admin.from('notifications').insert(admins.map(a => payload(a.id, data)))
  if (result.error) throw new Error('Unable to notify administrators')
}
