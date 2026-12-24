type Sink = {
  slug?: string
  category?: string
  singleBowlNoDrainer?: boolean
  rightStock?: number | null
  leftStock?: number | null
  countInStock: number
}

export const sides = ['right', 'left'] as const
export type BasinSide = typeof sides[number]
export const sideLabel = { right: 'لگن راست', left: 'لگن چپ' }

// Exact catalog matches only. Explicit admin settings take precedence over the catalog defaults.
const verified = new Set([
  ...[336, 338, 340, 342, 344, 400, 401, 402, 403, 404, 406, 407, 408].map(code => 'akhavan-' + code + '-kitchen-sink'),
  'mix-plus-a-4034-handmade-kitchen-sink',
  'mix-plus-a-4040-handmade-kitchen-sink',
  'mix-plus-a-4050-handmade-kitchen-sink',
  'mix-plus-a-4060-handmade-kitchen-sink',
  'mix-plus-d90-r10-handmade-kitchen-sink',
])

export function exemptSink(product: Sink) {
  return product.category === 'سینک' &&
    (product.singleBowlNoDrainer ?? verified.has(product.slug ?? ''))
}

export function splitStock(product: Sink) {
  return product.category === 'سینک' && !exemptSink(product) &&
    (product.rightStock != null || product.leftStock != null)
}

export function basinStock(product: Sink, available = product.countInStock) {
  if (product.category !== 'سینک' || exemptSink(product)) return
  if (!splitStock(product)) return { right: available, left: available }
  return { right: product.rightStock ?? 0, left: product.leftStock ?? 0 }
}

export function totalStock(product: Sink) {
  return splitStock(product)
    ? (product.rightStock ?? 0) + (product.leftStock ?? 0)
    : product.countInStock
}
