type SelectionKey = 'color' | 'grade' | 'size'

export function isProductOption(value: unknown): value is string {
  return typeof value === 'string' && !/^(?:null|undefined)?$/i.test(value.trim())
}

export function getProductOptions(options: readonly string[]) {
  return options.filter(isProductOption)
}

function isSelectionKey(key: string): key is SelectionKey {
  return key === 'color' || key === 'grade' || key === 'size'
}

// Keep the order and repeated values of unrelated parameters. Leave nonempty
// selections to the product page so existing invalid-selector noindex is preserved.
export function cleanProductSelectionParams(params: URLSearchParams) {
  const entries = [...params]
  const cleaned = entries.filter(([key, value]) => !isSelectionKey(key) || isProductOption(value))
  return cleaned.length < entries.length ? new URLSearchParams(cleaned) : undefined
}

export function getLegacySelectionHref(color?: string, size?: string) {
  const params = new URLSearchParams()
  if (isProductOption(color)) params.set('color', color)
  if (isProductOption(size)) params.set('size', size)
  const query = params.toString()
  return query ? '?' + query : '?'
}

export function updateProductVariantUrl(
  url: URL,
  selection: { key: 'color' | 'grade'; value: string } | undefined,
  size: string | undefined,
  sizes: readonly string[],
) {
  const params = cleanProductSelectionParams(url.searchParams) ?? url.searchParams
  params.delete('color')
  params.delete('grade')
  if (selection && isProductOption(selection.value)) params.set(selection.key, selection.value)
  if (isProductOption(size) && sizes.includes(size)) params.set('size', size)
  else params.delete('size')
  url.search = params.toString()
  return url
}
