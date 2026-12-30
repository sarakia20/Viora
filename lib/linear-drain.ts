import type { IProductInput } from '@/types'

type Options = { subCategory?: string; variants?: { size?: string }[] }

export const isLinearDrain = (subCategory?: string) =>
  subCategory?.replace(/[\s‌]/g, '') === 'کفشورخطی'

export function drainDiscount(price: number, listPrice: number) {
  if (!(price > 0 && listPrice >= price)) return undefined
  return Math.round((listPrice - price) * 100 / listPrice)
}

// Color-only drains keep their original price and inventory rules until converted.
export function hasDrainOptions(product: Options) {
  return isLinearDrain(product.subCategory) && !!product.variants?.some(row => row.size?.trim())
}

export function matchesOption(combined: boolean, row: { size?: string; color: string }, color?: string, size?: string) {
  return row.color === color && (!combined || (!!size && row.size === size))
}

export function prepareDrain(product: IProductInput) {
  const rows = product.variants ?? []
  if (!rows.some(row => row.size !== undefined)) return
  if (!isLinearDrain(product.subCategory))
    throw new Error('ترکیب سایز و رنگ فقط برای کفشور خطی مجاز است')
  const keys = new Set<string>()
  for (const row of rows) {
    row.size = row.size?.trim()
    row.color = row.color.trim()
    row.image = row.image.trim()
    const key = JSON.stringify([row.size, row.color])
    if (!row.size || !row.color || !row.image || row.usesProductStock ||
        !Number.isSafeInteger(row.countInStock) || (row.countInStock ?? -1) < 0 ||
        !Number.isSafeInteger(row.price) || row.price <= 0 ||
        !Number.isSafeInteger(row.listPrice) || row.listPrice < row.price)
      throw new Error('سایز، رنگ، تصویر، موجودی و قیمت‌های هر ترکیب را بررسی کنید')
    if (keys.has(key)) throw new Error('ترکیب سایز و رنگ تکراری است')
    keys.add(key)
    delete row.discountPercent
  }
  product.sizes = [...new Set(rows.map(row => row.size!))]
  product.colors = [...new Set(rows.map(row => row.color))]
  product.countInStock = rows.reduce((sum, row) => sum + (row.countInStock ?? 0), 0)
  const first = rows.find(row => row.countInStock) ?? rows[0]
  product.price = first.price
  product.listPrice = first.listPrice
}

export function drainColor(color: string) {
  const name = color.trim()
  return /^نقره[\s‌]*ای$/.test(name) ? 'سیلور' : name
}

// Cart lines carry the slug but no subcategory. Keep the original color for checkout.
export function cartColor(item: { slug?: string; color?: string }) {
  return item.slug === 'renzo-linear-drain-70-30' && item.color
    ? drainColor(item.color)
    : item.color
}

export function visibleDrainRows<T extends { size?: string; color: string }>(rows: T[]) {
  const seen = new Set<string>()
  const finishes = ['سیلور', 'توسی مات', 'سفید', 'مشکی', 'طلایی براق']
  return rows.filter(({ size, color }) => {
    if (!size) return false
    const length = size.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .match(/\d+/g)?.pop()
    const label = drainColor(color)
    const multiple = length === '30' || length === '60'
    if (multiple ? !finishes.includes(label) : label !== 'سیلور') return false
    const key = JSON.stringify([size, label])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
