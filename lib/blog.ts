import { z } from 'zod'

export const blogCategories = {
  'toilets': 'توالت فرنگی',
  'faucets': 'شیرآلات',
  'kitchen-sinks': 'سینک ظرفشویی',
  'flush-tanks': 'فلاش تانک',
  'floor-drains': 'کفشور',
} as const

export type BlogCategory = keyof typeof blogCategories
export const blogSlug = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const articleHref = (slug: string) => '/blog/' + slug
export const blogCategoryHref = (slug: BlogCategory) => '/blog/category/' + slug

export function isBlogCategory(value: string): value is BlogCategory {
  return Object.hasOwn(blogCategories, value)
}

export function blogImagePath(value: string) {
  if (/^\/images\/(?:[\p{L}\p{N}_ .()-]+\/)*[\p{L}\p{N}_ .()-]+\.(?:webp|png|jpe?g|avif)$/iu.test(value)
    && !value.split('/').some((part) => part === '..' || part === '.')) return value
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && /^[a-z0-9-]+\.ufs\.sh$|^utfs\.io$/i.test(url.host)
      && !url.username && !url.password && /^\/f\/[a-zA-Z0-9_-]+$/.test(url.pathname)
      && !url.search && !url.hash) return url.href
  } catch {
    return undefined
  }
}

export const articleFields = z.object({
  title: z.string().trim().min(1).max(160),
  slug: z.string().trim().pipe(blogSlug),
  summary: z.string().trim().max(320),
  body: z.string().trim().max(100_000),
  image: z.string().trim().max(500),
  imageAlt: z.string().trim().max(200),
  category: z.custom<BlogCategory>((value) => typeof value === 'string' && isBlogCategory(value)),
  metaTitle: z.string().trim().max(100),
  metaDescription: z.string().trim().max(320),
  productIds: z.array(z.string().regex(/^[0-9a-f]{24}$/)).max(20),
  categoryPaths: z.array(z.string().regex(/^\/category\/[a-z0-9-]+$/)).max(20),
  brandPaths: z.array(z.string().regex(/^\/brand\/(?:[a-z0-9-]|%[0-9A-F]{2})+$/i).max(500)).max(20),
  status: z.enum(['draft', 'published']),
})

export const articleInput = articleFields.superRefine((article, context) => {
  if (article.image && !blogImagePath(article.image)) {
    context.addIssue({ code: 'custom', path: ['image'], message: 'نشانی تصویر شاخص معتبر نیست.' })
  }
  if (article.image && !article.imageAlt) {
    context.addIssue({ code: 'custom', path: ['imageAlt'], message: 'متن جایگزین تصویر را وارد کنید.' })
  }
  if (article.status === 'published') {
    for (const field of ['body', 'summary', 'image'] as const) {
      if (!article[field]) context.addIssue({ code: 'custom', path: [field], message: 'برای انتشار الزامی است.' })
    }
  }
})

export type ArticleInput = z.infer<typeof articleInput>

