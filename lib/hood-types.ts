import { cache } from 'react'
import { connectToDatabase } from '@/lib/db'
import Product from '@/lib/db/models/product.model'

export const getHoodTypes = cache(async (): Promise<string[]> => {
  const defaults = ['هود مخفی', 'هود مورب']
  if (process.env.SKIP_DB === 'true') return defaults
  try {
    await connectToDatabase()
    const values = await Product.distinct('subCategory', {
      category: 'هود',
      isPublished: true,
    })
    const types = values.filter((value): value is string =>
      typeof value === 'string' && !!value.trim() && value !== 'all'
    )
    const rank = (value: string) => value.includes('مخفی') ? 0 : value.includes('مورب') ? 1 : 2
    return types.length
      ? types.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'fa'))
      : defaults
  } catch {
    console.error('[catalog] Could not load hood types')
    return defaults
  }
})
