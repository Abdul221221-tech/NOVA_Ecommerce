/** Shared invoice pricing in INR; all arithmetic is rounded to paise. */
export const PRICING_CONFIG = {
  FREE_SHIPPING_THRESHOLD: 500,
  STANDARD_SHIPPING_FEE: 40,
  PLATFORM_FEE_PERCENTAGE: 0.05,
  DEFAULT_GST_RATE: 18,
}
export interface OrderItem {
  price: number
  quantity: number
  gst_rate?: number | null
  title?: string
}
export interface StoreTotals {
  storeId: string
  storeName?: string
  merchandiseSubtotal: number
  shipping: number
  gst: number
  platformFee: number
  sellerPayout: number
  total: number
  discount: number
}
export interface GlobalTotals {
  globalSubtotal: number
  globalShipping: number
  globalGst: number
  globalDiscount: number
  globalTotal: number
  storeTotals: StoreTotals[]
}
const paise = (amount: number) => Math.round(amount * 100)
const rupees = (amount: number) => amount / 100
function subtotal(items: OrderItem[]) {
  return items.reduce((sum, item) => sum + paise(item.price) * item.quantity, 0)
}
export function calculateStoreTotals(storeId: string, items: OrderItem[], storeDiscountAmount = 0, storeName?: string): StoreTotals {
  const merchandise = subtotal(items)
  const tax = items.reduce((sum, item) => {
    // Display fallback only; server checkout rejects missing configured rates.
    const rate = item.gst_rate ?? PRICING_CONFIG.DEFAULT_GST_RATE
    return sum + Math.round(paise(item.price) * item.quantity * rate / 100)
  }, 0)
  const shipping = merchandise >= paise(PRICING_CONFIG.FREE_SHIPPING_THRESHOLD) ? 0 : paise(PRICING_CONFIG.STANDARD_SHIPPING_FEE)
  const fee = Math.round(merchandise * PRICING_CONFIG.PLATFORM_FEE_PERCENTAGE)
  const discount = Math.max(0, Math.min(merchandise, paise(storeDiscountAmount)))
  const total = merchandise + tax + shipping - discount
  return { storeId, storeName, merchandiseSubtotal: rupees(merchandise), shipping: rupees(shipping),
    gst: rupees(tax), platformFee: rupees(fee), sellerPayout: rupees(total - fee),
    total: rupees(total), discount: rupees(discount) }
}
export function calculateGlobalTotals(itemsByStore: Record<string, { storeName: string, items: OrderItem[] }>, globalDiscountAmount = 0): GlobalTotals {
  const entries = Object.entries(itemsByStore)
  const sum = entries.reduce((total, [, store]) => total + subtotal(store.items), 0)
  const discount = Math.max(0, Math.min(sum, paise(globalDiscountAmount)))
  // Cumulative allocation preserves exactly the requested discount across stores.
  let cumulativeSubtotal = 0
  let allocated = 0
  const storeTotals = entries.map(([id, store]) => {
    cumulativeSubtotal += subtotal(store.items)
    const target = sum ? Math.round(discount * cumulativeSubtotal / sum) : 0
    const share = target - allocated
    allocated = target
    return calculateStoreTotals(id, store.items, rupees(share), store.storeName)
  })
  const total = (key: 'shipping' | 'gst' | 'total' | 'discount') => rupees(storeTotals.reduce((n, t) => n + paise(t[key]), 0))
  return { globalSubtotal: rupees(sum), globalShipping: total('shipping'), globalGst: total('gst'),
    globalDiscount: total('discount'), globalTotal: total('total'), storeTotals }
}
