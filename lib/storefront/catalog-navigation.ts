import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

// Only public, read-only catalog queries use a deadline. Auth, checkout and
// mutations must use their own normal validation and error handling.
export const catalogSignal = () => AbortSignal.timeout(8_000)

// React's server cache deduplicates this work within the current render only.
// The customer's request-scoped Supabase client and RLS are preserved.
export const getCatalogNavigation = cache(async () => {
  const supabase = await createClient()
  const [products, categories] = await Promise.all([
    supabase.from('products').select('category_id, brand, stores!inner(status)')
      .eq('status', 'active').eq('stores.status', 'approved').abortSignal(catalogSignal()),
    supabase.from('categories').select('*').order('name').abortSignal(catalogSignal()),
  ])
  const categoryIds = new Set(products.data?.map(product => product.category_id))
  const activeCategories = (categories.data || []).filter(category => categoryIds.has(category.id))
  const activeBrands = Array.from(new Set(products.data?.map(product => product.brand).filter(Boolean))) as string[]
  return { activeCategories, activeBrands: activeBrands.sort(), unavailable: Boolean(products.error || categories.error) }
})
