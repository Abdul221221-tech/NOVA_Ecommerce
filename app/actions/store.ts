'use server'

import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { redirect } from 'next/navigation'

export async function checkSlugAvailability(slug: string) {
  const supabase = await createClient()
  const { data } = await supabase.from('stores').select('id').eq('slug', slug).single()
  return !data // true if available, false if taken
}

export async function createStore(formData: FormData) {
  const name = formData.get('name') as string
  const slug = formData.get('slug') as string
  const description = formData.get('description') as string
  const logoUrl = formData.get('logoUrl') as string

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return redirect('/seller/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'seller') throw new Error('Seller account required')
  const validated = z.object({
    name: z.string().trim().min(1).max(100),
    slug: z.string().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    description: z.string().max(2000).nullable(),
    logoUrl: z.string().max(2048).nullable()
  }).parse({ name, slug, description, logoUrl })

  const { error } = await supabase.from('stores').insert({
    owner_id: user.id, name: validated.name, slug: validated.slug,
    description: validated.description, logo_url: validated.logoUrl || null, status: 'pending'
  })
  if (error) throw new Error('Unable to create store')
  redirect('/seller/pending')
}
