import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { sessionCookie, sessionScope } from './session-scope'

export async function updateSession(request: NextRequest) {
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-pathname', request.nextUrl.pathname)

  let supabaseResponse = NextResponse.next({
    request: {
      headers: requestHeaders,
    }
  })

  
  const path = request.nextUrl.pathname;
  const cookieName = sessionCookie(path)
  const scope = sessionScope(path)
  const publicSellerAuth = ['/seller/login', '/seller/signup', '/seller/forgot-password', '/seller/update-password'].includes(path)
  if (path === '/api/webhooks/stripe') return supabaseResponse
  function redirectWithCookies(destination: string) {
    const response = NextResponse.redirect(new URL(destination, request.url))
    for (const cookie of supabaseResponse.cookies.getAll()) response.cookies.set(cookie)
    return response
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        name: cookieName,
      },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          requestHeaders.set('cookie', request.headers.get('cookie') || '')
          supabaseResponse = NextResponse.next({
            request: {
              headers: requestHeaders,
            }
          })
          cookiesToSet.forEach(({ name, value, options }) => {
            const remember = request.cookies.get(`nova-remember-me-${scope}`)?.value !== 'false'
            const cookieOptions = { ...options }
            if (!remember && name.includes('auth-token') && value) {
              delete cookieOptions.maxAge
              delete cookieOptions.expires
            }
            supabaseResponse.cookies.set(name, value, cookieOptions)
          })
        },
      },
    }
  )

  // refreshing the auth token
  const {
    data: { user },
  } = await supabase.auth.getUser()
  


  if (user) {
    // Get role from profile to be completely secure, or fallback to metadata
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    const role = profile?.role || 'customer'
    
    if (scope === 'seller') {
      if (role !== 'seller' && !publicSellerAuth) {
        return redirectWithCookies('/seller/signup')
      }
      
      // Seller flow: check for store
      if (role === 'seller' && path !== '/seller/create-store' && !publicSellerAuth) {
        const { data: store } = await supabase.from('stores').select('id, status').eq('owner_id', user.id).single()
        
        if (!store) {
           return redirectWithCookies('/seller/create-store')
        }

        // If they have a store, check its status. 
        // Allow access to /seller/pending and /seller/suspended explicitly.
        if (store.status === 'pending' && path !== '/seller/pending') {
          return redirectWithCookies('/seller/pending')
        }
        if (store.status === 'suspended' && path !== '/seller/suspended') {
          return redirectWithCookies('/seller/suspended')
        }
        
        // If approved, but they try to access pending/suspended, send them to dashboard
        if (store.status === 'approved' && (path === '/seller/pending' || path === '/seller/suspended')) {
          return redirectWithCookies('/seller')
        }
      }
    }
    
    if (scope === 'admin' && path !== '/admin/login') {
      if (role !== 'platform_admin') {
        return redirectWithCookies('/')
      }
    }
  } else {
    // Redirect before the storefront layout queries catalog data.
    if (scope === 'customer' && ['/account', '/checkout', '/orders', '/wishlist'].some(prefix => path === prefix || path.startsWith(prefix + '/'))) {
      return redirectWithCookies('/login?redirect=' + encodeURIComponent(path + request.nextUrl.search))
    }
    if (scope === 'seller' && !publicSellerAuth) {
      return redirectWithCookies('/seller/login')
    }
    if (scope === 'admin' && !path.startsWith('/admin/login')) {
      return redirectWithCookies('/admin/login')
    }
  }

  return supabaseResponse
}
