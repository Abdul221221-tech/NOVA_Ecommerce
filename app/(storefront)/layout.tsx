import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getCatalogNavigation } from '@/lib/storefront/catalog-navigation'
import { StorefrontProvider } from '@/components/storefront/StorefrontProvider'
import { Header } from '@/components/storefront/Header'
import { WorkingSetDock } from '@/components/storefront/WorkingSetDock'
import { TheThread } from '@/components/storefront/TheThread'
import { PageTransition } from '@/components/shared/PageTransition'
import { SearchChips } from '@/components/storefront/SearchChips'
import { TrustStrip } from '@/components/storefront/TrustStrip'
import { Footer } from '@/components/storefront/Footer'
import { MobileBottomNav } from '@/components/storefront/MobileBottomNav'
import { fetchNotifications } from '@/app/actions/notifications'

import { NotificationData } from '@/app/actions/notifications'
import StorefrontLoading from './loading'

export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<StorefrontLoading />}><StorefrontContent>{children}</StorefrontContent></Suspense>
}

async function StorefrontContent({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const [{ data: { user } }, { activeCategories, activeBrands }] = await Promise.all([
    supabase.auth.getUser(),
    getCatalogNavigation(),
  ])
  
  let role = 'customer'
  let profile = null
  let notificationsData: { notifications: NotificationData[], unreadCount: number } = { notifications: [], unreadCount: 0 }

  if (user) {
    const [{ data }, notifications] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).single(),
      fetchNotifications(),
    ])
    profile = data
    role = profile?.role || 'customer'
    notificationsData = notifications
  }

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
          <Suspense fallback={null}><SearchChips /></Suspense>
        </div>

        <TrustStrip />

        <Footer />
        <MobileBottomNav />
      </StorefrontProvider>
    </div>
  )
}
