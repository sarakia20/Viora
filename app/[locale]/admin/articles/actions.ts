'use server'

import { Error as MongooseError } from 'mongoose'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth-guard'
import { articleHref, articleInput, blogCategoryHref, type BlogCategory } from '@/lib/blog'
import { getArticleOptions } from '@/lib/blog-links'
import { connectToDatabase } from '@/lib/db'
import Article from '@/lib/db/models/article.model'

type State = { error?: string }
const idPattern = /^[0-9a-f]{24}$/
const listPath = '/admin/articles'

function refresh(slug: string, categories: BlogCategory[]) {
  for (const path of ['/', '/blog', articleHref(slug), listPath, '/sitemap.xml', ...categories.map(blogCategoryHref)]) {
    revalidatePath(path)
  }
}

export async function saveArticle(id: string | null, _state: State, form: FormData): Promise<State> {
  await requireAdmin()
  if (id && !idPattern.test(id)) return { error: 'شناسه مقاله معتبر نیست.' }
  const keys = ['title', 'slug', 'summary', 'body', 'image', 'imageAlt', 'category',
    'metaTitle', 'metaDescription', 'status'] as const
  const parsed = articleInput.safeParse({
    ...Object.fromEntries(keys.map((key) => [key, form.get(key)])),
    productIds: [...new Set(form.getAll('productIds'))],
    categoryPaths: [...new Set(form.getAll('categoryPaths'))],
    brandPaths: [...new Set(form.getAll('brandPaths'))],
  })
  if (!parsed.success) {
    const issue = parsed.error.issues.find(({ code }) => code === 'custom')
    return { error: issue?.message === 'Invalid input' || !issue
      ? 'عنوان، نامک، موضوع و طول فیلدها را بررسی کنید. برای هر گروه حداکثر ۲۰ پیوند انتخاب کنید.'
      : issue.message }
  }

  await connectToDatabase()
  let previousCategory: BlogCategory | undefined
  try {
    const article = id ? await Article.findById(id) : new Article()
    if (!article) return { error: 'مقاله پیدا نشد.' }
    const data = parsed.data
    if (article.publishedAt && article.slug !== data.slug) {
      return { error: 'نامک مقاله پس از اولین انتشار ثابت می‌ماند.' }
    }
    if (data.productIds.length || data.categoryPaths.length || data.brandPaths.length) {
      const options = await getArticleOptions()
      const products = new Set(options.products.map(({ id }) => id))
      const categories = new Set(options.categories.map(({ href }) => href))
      const brands = new Set(options.brands.map(({ href }) => href))
      if (data.productIds.some((key) => !products.has(key))
        || data.categoryPaths.some((key) => !categories.has(key))
        || data.brandPaths.some((key) => !brands.has(key))) {
        return { error: 'یکی از پیوندهای انتخاب‌شده در فروشگاه در دسترس نیست.' }
      }
    }
    previousCategory = article.category
    const previousStatus = article.status
    const now = new Date()
    article.set(data)
    if (data.status === 'published') {
      article.publishedAt ??= now
      if (article.isModified() || previousStatus !== 'published') article.publicUpdatedAt = now
    }
    await Article.init()
    await article.save()
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000) {
      return { error: 'این نامک قبلاً استفاده شده است.' }
    }
    if (error instanceof MongooseError.VersionError || error instanceof MongooseError.DocumentNotFoundError) {
      return { error: 'مقاله هم‌زمان تغییر کرده است. صفحه را دوباره باز کنید.' }
    }
    throw error
  }
  refresh(parsed.data.slug, [...new Set([parsed.data.category, previousCategory ?? parsed.data.category])])
  redirect(listPath)
}

export async function deleteArticle(id: string, _state: State, form: FormData): Promise<State> {
  await requireAdmin()
  if (!idPattern.test(id) || form.get('confirm') !== 'yes') return { error: 'حذف مقاله را تأیید کنید.' }
  await connectToDatabase()
  const article = await Article.findByIdAndDelete(id).select('slug category').lean()
  if (article) refresh(article.slug, [article.category])
  redirect(listPath)
}

