'use server'

import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'

export async function updateOrderFulfillment(orderId: string, status: string, trackingNumber?: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  // Verify seller owns the order's store
  const { data: order } = await supabase
    .from('orders')
    .select('store_id, customer_id, status, stripe_payment_intent_id')
    .eq('id', orderId)
    .single()

  if (!order) throw new Error('Order not found')

  const { data: store } = await supabase
    .from('stores')
    .select('id')
    .eq('owner_id', user.id).eq('status', 'approved')
    .single()

  const isSeller = store && store.id === order.store_id
  const isCustomer = user.id === order.customer_id
  
  if (!isSeller && !isCustomer) throw new Error('Unauthorized')

  if (isCustomer && status !== 'disputed') throw new Error('Customers cannot set fulfillment status')
  if (isSeller && !['confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'].includes(status)) throw new Error('Invalid fulfillment status')
  if (order.status === 'pending' && order.stripe_payment_intent_id !== 'COD') throw new Error('Awaiting payment confirmation')
  if (['cancelled', 'returned', 'exchanged'].includes(order.status)) throw new Error('Order is closed')
  // Only customers can dispute, only sellers can update tracking/shipping
  if (status === 'disputed' && !isCustomer) throw new Error('Only customers can dispute')
  if (['shipped', 'delivered'].includes(status) && !isSeller) throw new Error('Only sellers can fulfill')

  const updateData: { status: string, tracking_number?: string } = { status }
  if (trackingNumber !== undefined && isSeller) {
    updateData.tracking_number = trackingNumber
  }

  const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: updated, error } = await admin.from('orders').update(updateData).eq('id', orderId).eq('status', order.status).select('id')
  if (error || !updated?.length) throw new Error('Unable to update order')
  if (status !== order.status) {
    const history = await admin.from('order_status_history').insert({ order_id: orderId, status, created_by: user.id, note: 'Fulfillment status updated' })
    if (history.error) console.error('Unable to record fulfillment history', history.error.code)
  }
  
  // Notify the other party
  try {
    const { createNotification } = await import('@/lib/notifications');
    const recipientId = isSeller ? order.customer_id : user.id; // Customer receives fulfillment updates, Admin/Seller receives dispute
    const verb = status === 'shipped' ? 'shipped' : status === 'delivered' ? 'delivered' : status;
    
    // Do not notify self
    if (recipientId !== user.id) {
       await createNotification(recipientId, {
         title: `Order ${verb.charAt(0).toUpperCase() + verb.slice(1)}`,
         message: `Your order status has been updated to: ${verb}. ${trackingNumber ? `Tracking: ${trackingNumber}` : ''}`,
         type: 'order',
         related_id: orderId,
         icon: 'Package',
         href: `/account/orders/${orderId}` // Link specifically for customer
       });
    }
  } catch (err) {
    console.error('Failed to notify order status change', err);
  }

  revalidatePath(`/account/orders/${orderId}`)
  revalidatePath(`/seller/orders/${orderId}`)
  revalidatePath('/account')
  revalidatePath('/seller/orders')
  return true
}

export async function sendMessage(orderId: string, body: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Unauthorized')

  const { error } = await supabase.from('messages').insert({
    order_id: orderId,
    sender_id: user.id,
    body
  })

  if (error) throw new Error(error.message)
  return true
}
