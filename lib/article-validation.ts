import type { ZodIssue } from 'zod'
import type { ArticleInput } from '@/lib/blog'

const labels: Record<keyof ArticleInput | 'productSlugs', string> = {
  title: 'عنوان', slug: 'نامک', summary: 'خلاصه', body: 'متن مقاله', image: 'تصویر شاخص',
  imageAlt: 'متن جایگزین تصویر', category: 'موضوع', metaTitle: 'عنوان سئو', metaDescription: 'توضیحات متا',
  productIds: 'محصولات مرتبط', productSlugs: 'نامک محصولات مرتبط',
  categoryPaths: 'دسته‌بندی‌های مرتبط', brandPaths: 'برندهای مرتبط', status: 'وضعیت انتشار',
}

export function formatArticleIssue(issue: ZodIssue) {
  const field = String(issue.path[0] ?? '')
  const label = Object.hasOwn(labels, field) ? labels[field as keyof typeof labels] : field || 'مقاله'
  const item = typeof issue.path[1] === 'number' ? '، گزینهٔ ' + (issue.path[1] + 1) : ''
  let reason: string
  switch (issue.code) {
    case 'too_big': reason = issue.type === 'array' ? `حداکثر ${issue.maximum} گزینه مجاز است.` : `حداکثر ${issue.maximum} نویسه مجاز است.`; break
    case 'too_small': reason = 'این فیلد الزامی است.'; break
    case 'custom': reason = issue.message === 'Invalid input' ? 'مقدار معتبر نیست.' : issue.message; break
    case 'unrecognized_keys': reason = 'فیلد ناشناخته: ' + issue.keys.join('، '); break
    default: reason = field === 'slug' ? 'فقط حروف کوچک لاتین، عدد و خط تیرهٔ بین کلمات مجاز است.' : 'مقدار معتبر نیست.'
  }
  return `${label}${item}: ${reason}`
}

export function getUnavailableArticleLinks(
  data: Pick<ArticleInput, 'productIds' | 'categoryPaths' | 'brandPaths'>,
  options: { products: { id: string }[]; categories: { href: string }[]; brands: { href: string }[] },
) {
  const groups = [
    ['productIds', options.products.map(({ id }) => id)],
    ['categoryPaths', options.categories.map(({ href }) => href)],
    ['brandPaths', options.brands.map(({ href }) => href)],
  ] as const
  return groups.flatMap(([field, available]) => {
    const known = new Set(available)
    return data[field].filter((value) => !known.has(value)).map((value) => `${labels[field]}: «${value}» در کاتالوگ منتشرشده یافت نشد.`)
  })
}
