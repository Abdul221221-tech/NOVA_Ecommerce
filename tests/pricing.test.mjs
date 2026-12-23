import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateGlobalTotals, calculateStoreTotals } from '../lib/pricing.ts'
import { sessionScope, sessionCookie } from '../lib/supabase/session-scope.ts'

test('shipping threshold and platform fee are evaluated per store', () => {
  const totals = calculateGlobalTotals({
    a: { storeName: 'A', items: [{ price: 499, quantity: 1, gst_rate: 12 }] },
    b: { storeName: 'B', items: [{ price: 500, quantity: 1, gst_rate: 18 }] }
  })
  assert.equal(totals.storeTotals.length, 2)
  assert.equal(totals.storeTotals[0].shipping, 40)
  assert.equal(totals.storeTotals[1].shipping, 0)
  assert.equal(totals.storeTotals[0].platformFee, 24.95)
  assert.equal(totals.storeTotals[1].platformFee, 25)
  assert.equal(totals.globalGst, 149.88)
  assert.equal(totals.globalTotal, 1188.88)
})
test('configured zero GST is not replaced by default rate', () => {
  assert.equal(calculateStoreTotals('a', [{price: 100, quantity: 1, gst_rate: 0}]).gst, 0)
})
test('global discount is allocated exactly despite fractional shares', () => {
  const stores = Object.fromEntries(['a','b','c'].map(id => [id, {storeName: id, items: [{ price: 100, quantity: 1, gst_rate: 0 }]}]))
  const totals = calculateGlobalTotals(stores, 1)
  assert.equal(totals.globalDiscount, 1)
  assert.equal(totals.globalTotal, 419)
})
test('customer, seller and admin have distinct cookie names; prefix lookalikes do not switch sessions', () => {
  assert.equal(sessionScope('/administer'), 'customer')
  assert.equal(sessionScope('/seller-products'), 'customer')
  assert.equal(sessionScope('/admin/settings'), 'admin')
  assert.equal(sessionScope('/seller'), 'seller')
  assert.equal(new Set(['/', '/seller', '/admin'].map(sessionCookie)).size, 3)
})
