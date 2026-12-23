export function sessionScope(path: string): 'customer' | 'seller' | 'admin' {
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin'
  if (path === '/seller' || path.startsWith('/seller/')) return 'seller'
  return 'customer'
}
export function sessionCookie(path: string) {
  return `sb-nova-${sessionScope(path)}-auth-token`
}
