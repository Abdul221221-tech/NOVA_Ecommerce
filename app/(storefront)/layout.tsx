import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Button } from '@/components/ui/button'
import { StorefrontProvider } from '@/components/storefront/StorefrontProvider'
import { Header } from '@/components/storefront/Header'
import { WorkingSetDock } from '@/components/storefront/WorkingSetDock'
import { TheThread } from '@/components/storefront/TheThread'
import { PageTransition } from '@/components/shared/PageTransition'
import { NewsletterForm } from '@/components/storefront/NewsletterForm'
import { SearchChips } from '@/components/storefront/SearchChips'
import { TrustStrip } from '@/components/storefront/TrustStrip'
import { Footer } from '@/components/storefront/Footer'
import { MobileBottomNav } from '@/components/storefront/MobileBottomNav'
import { fetchNotifications } from '@/app/actions/notifications'

import { NotificationData } from '@/app/actions/notifications'

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  let role = 'customer'
  let profile = null
  let notificationsData: { notifications: NotificationData[], unreadCount: number } = { notifications: [], unreadCount: 0 }

  if (user) {
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single()
    profile = data
    role = profile?.role || user.user_metadata?.role || 'customer'
    try {
      notificationsData = await fetchNotifications()
    } catch (error) {
      console.error('Storefront notifications unavailable', error)
    }
  }

  // Load navigation data concurrently; a failed catalog request must not crash the layout.
  const [productsResult, categoriesResult] = await Promise.allSettled([
    supabase.from('products').select('category_id, brand').eq('status', 'active'),
    supabase.from('categories').select('*').order('name'),
  ])
  const products = productsResult.status === 'fulfilled' ? productsResult.value.data || [] : []
  const categories = categoriesResult.status === 'fulfilled' ? categoriesResult.value.data || [] : []
  const activeCatIds = new Set(products.map(p => p.category_id))
  const activeCategories = categories.filter(c => activeCatIds.has(c.id))
  const activeBrands = (Array.from(new Set(products.map(p => p.brand).filter(Boolean))) as string[]).sort()

  return (
    <div className="flex min-h-[100dvh] flex-col pb-24 md:pb-0">
      <StorefrontProvider>
        <Header 
          user={user} 
          profile={profile} 
          role={role} 
          categories={activeCategories} 
          brands={activeBrands}
          initialNotifications={notificationsData.notifications}
          initialUnreadCount={notificationsData.unreadCount}
        />
        <PageTransition>
          <main className="flex-1">{children}</main>
        </PageTransition>
        <TheThread />
        <WorkingSetDock />

        {/* Popular Searches Chip Row */}
        <div className="mt-auto">
          <SearchChips />
        </div>

        <TrustStrip />

        <Footer />
        <MobileBottomNav />
      </StorefrontProvider>
    </div>
  )
}
