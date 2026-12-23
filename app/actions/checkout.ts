'use server'

import { createClient } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { stripe } from '@/lib/stripe'
import { z } from 'zod'
import { calculateGlobalTotals, type OrderItem } from '@/lib/pricing'

// Hardcoded coupons for conceptual flow
const VALID_COUPONS: Record<string, { type: 'percentage' | 'fixed', value: number, minOrder: number }> = {
  'NOVA10': { type: 'percentage', value: 10, minOrder: 500 },
  'NOVA20': { type: 'percentage', value: 20, minOrder: 1500 },
  'WELCOME200': { type: 'fixed', value: 200, minOrder: 1000 },
}

export async function validateCouponAction(code: string, subtotal: number) {
  if (typeof code !== 'string' || !Number.isFinite(subtotal) || subtotal < 0) return { success: false, error: 'Invalid coupon input' }
  code = code.trim().toUpperCase()
  const coupon = Object.hasOwn(VALID_COUPONS, code) ? VALID_COUPONS[code] : undefined
  if (!coupon) {
    return { success: false, error: 'Invalid coupon code' }
  }
  if (subtotal < coupon.minOrder) {
    return { success: false, error: `Minimum order value of ₹${coupon.minOrder} required` }
  }
  
  let discountAmount = 0
  if (coupon.type === 'percentage') {
    discountAmount = (subtotal * coupon.value) / 100
  } else {
    discountAmount = coupon.value
  }
  
  return { success: true, discountAmount, code: code.toUpperCase() }
}



export async function placeOrder(shippingAddress: unknown, couponCode: string | null, paymentMethod: string) {
  const address = z.object({
    name: z.string().trim().min(1).max(100), mobile_number: z.string().trim().regex(/^\+?[0-9 -]{10,16}$/),
    address: z.string().trim().min(1).max(500), city: z.string().trim().min(1).max(100),
    state: z.string().trim().min(1).max(100), pincode: z.string().regex(/^\d{6}$/)
  }).safeParse(shippingAddress)
  if (!address.success || !['COD', 'UPI', 'Card', 'NetBanking'].includes(paymentMethod)) {
    return { success: false, error: 'Invalid shipping address or payment method' }
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    return { success: false, error: "Authentication required" }
  }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'customer') return { success: false, error: 'Customer account required' }

  // Admin client to bypass RLS on orders/order_items (since customers lack INSERT policies)
  const adminClient = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // Removed invalid profiles table update (columns don't exist in schema)

  // 1. Get user's cart
  const { data: cart } = await supabase
    .from('carts')
    .select('id')
    .eq('customer_id', user.id)
    .single()

  if (!cart) {
    return { success: false, error: "No active cart found" }
  }

  const { data: cartItems, error: itemsError } = await supabase.from('cart_items').select(`
    id, quantity, product_variant_id,
    product_variants (id, price_override, stock_quantity,
      products (id, title, price, store_id, gst_rate, status, stores(status)))
  `).eq('cart_id', cart.id)
  if (itemsError) return { success: false, error: 'Unable to load cart pricing' }
  if (!cartItems?.length) return { success: false, error: 'Your cart is empty' }

  const inputItemsByStore: Record<string, { storeName: string, items: (OrderItem & { product_variant_id: string })[] }> = {}
  for (const item of cartItems) {
    const variant = Array.isArray(item.product_variants) ? item.product_variants[0] : item.product_variants
    const product = Array.isArray(variant?.products) ? variant.products[0] : variant?.products
    const store = Array.isArray(product?.stores) ? product.stores[0] : product?.stores
    if (!variant || !product || !store || product.status !== 'active' || store.status !== 'approved'
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > variant.stock_quantity
      || !Number.isFinite(Number(product.gst_rate)) || product.gst_rate == null) {
      return { success: false, error: 'An item is unavailable, out of stock, or missing tax configuration. Please review your cart.' }
    }
    const price = Number(variant.price_override ?? product.price)
    if (!Number.isFinite(price) || price < 0) return { success: false, error: 'Invalid product price' }
    const storeId = product.store_id
    inputItemsByStore[storeId] ??= { storeName: storeId, items: [] }
    inputItemsByStore[storeId].items.push({ price, quantity: item.quantity, gst_rate: Number(product.gst_rate), title: product.title, product_variant_id: item.product_variant_id })
  }

  // 4. Generate shared order group ID
  const orderGroupId = crypto.randomUUID ? crypto.randomUUID() : 'ord_' + Date.now() + Math.random().toString(36).substring(2, 9)

  // Calculate global subtotal first for accurate coupon validation
  let rawGlobalSubtotal = 0;
  for (const store of Object.values(inputItemsByStore)) {
    for (const item of store.items) {
      rawGlobalSubtotal += item.price * item.quantity
    }
  }

  // Validate coupon globally
  let globalDiscountAmount = 0;
  if (couponCode) {
    const valid = await validateCouponAction(couponCode, rawGlobalSubtotal)
    if (!valid.success) return { success: false, error: valid.error }
    if (valid.discountAmount) {
      globalDiscountAmount = valid.discountAmount
    }
  }

  // Calculate pricing through centralized engine
  const pricingConfig = calculateGlobalTotals(inputItemsByStore, globalDiscountAmount)

  let clientSecret: string | null = null
  let paymentId = 'COD'
  if (paymentMethod !== 'COD') {
    try {
      const intent = await stripe.paymentIntents.create({
        amount: Math.round(pricingConfig.globalTotal * 100), currency: 'inr',
        metadata: { orderGroupId, customerId: user.id }, transfer_group: orderGroupId
      }, { idempotencyKey: `nova-checkout-${orderGroupId}` })
      paymentId = intent.id
      clientSecret = intent.client_secret
      if (!clientSecret) throw new Error('Payment intent missing secret')
    } catch {
      return { success: false, error: 'Unable to initialize payment. Please try again.' }
    }
  }

  const orders = pricingConfig.storeTotals.map(t => ({
    store_id: t.storeId, subtotal: t.merchandiseSubtotal, shipping: t.shipping,
    platform_fee: t.platformFee, seller_payout: t.sellerPayout, total: t.total,
    shipping_address: { ...address.data, paymentMethod, gst: t.gst, discount: t.discount, shipping: t.shipping },
    items: inputItemsByStore[t.storeId].items
  }))
  const { error: orderError } = await adminClient.rpc('create_checkout_orders', {
    p_customer: user.id, p_cart: cart.id, p_group: orderGroupId, p_payment: paymentId, p_orders: orders
  })
  if (orderError) {
    if (paymentId !== 'COD') await stripe.paymentIntents.cancel(paymentId).catch(() => undefined)
    console.error('Checkout transaction failed', orderError.code)
    return { success: false, error: 'Unable to create order. Your cart has been retained; please review and retry.' }
  }

  // Prepaid order notifications are sent by the verified payment webhook.
  try {
    if (paymentMethod !== 'COD') return { success: true, orderGroupId, clientSecret }
    const { createNotification } = await import('@/lib/notifications')
    await createNotification(user.id, {
      title: 'Order Placed Successfully',
      message: `Your order #${orderGroupId.split('-')[0]} has been confirmed! We'll notify you when it ships.`,
      type: 'order',
      related_id: orderGroupId,
      icon: 'Package'
    })

    // Send notifications to Sellers
    for (const storeTotals of pricingConfig.storeTotals) {
      const storeId = storeTotals.storeId;
      const { data: store } = await adminClient.from('stores').select('owner_id').eq('id', storeId).single()
      if (store?.owner_id) {
        // Find the specific order for this store to link to it directly
        const { data: order } = await adminClient.from('orders').select('id').eq('order_group_id', orderGroupId).eq('store_id', storeId).single()
        
        await createNotification(store.owner_id, {
          title: 'New Order Received!',
          message: `You have received a new order. Please review and process it.`,
          type: 'order',
          related_id: order?.id || orderGroupId,
          icon: 'Package',
          href: order?.id ? `/seller/orders/${order.id}` : '/seller/orders'
        })
      }
    }
  } catch (err) {
    console.error('Failed to send order notifications', err)
  }

  return { success: true, orderGroupId, clientSecret }
}
