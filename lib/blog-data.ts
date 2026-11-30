import { cache } from 'react'
import { blogSlug, isBlogCategory, type BlogCategory } from '@/lib/blog'
import { connectToDatabase } from '@/lib/db'
import Article from '@/lib/db/models/article.model'

const published = { status: 'published', publishedAt: { $type: 'date' } }
const cardFields = 'title slug summary image imageAlt category publishedAt'
const newest = { publishedAt: -1, _id: -1 } as const

export const getPublishedArticle = cache(async (slug: string) => {
  if (!blogSlug.safeParse(slug).success) return null
  await connectToDatabase()
  return Article.findOne({ ...published, slug }).lean()
})

export async function getBlogPage(category: BlogCategory | undefined, page: number) {
  await connectToDatabase()
  const filter = category ? { ...published, category } : published
  const pageSize = 12
  const total = await Article.countDocuments(filter)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (page > pages) return { articles: [], pages }
  const articles = await Article.find(filter).select(cardFields).sort(newest)
    .skip((page - 1) * pageSize).limit(pageSize).lean()
  return { articles, pages }
}

export async function getLatestArticles() {
  if (process.env.SKIP_DB === 'true') return []
  await connectToDatabase()
  return Article.find(published).select(cardFields).sort(newest).limit(3).lean()
}

export async function getRelatedArticles(category: BlogCategory, slug: string) {
  await connectToDatabase()
  const related = await Article.find({ ...published, category, slug: { $ne: slug } })
    .select(cardFields).sort(newest).limit(3).lean()
  if (related.length === 3) return related
  const other = await Article.find({ ...published, category: { $ne: category }, slug: { $ne: slug } })
    .select(cardFields).sort(newest).limit(3 - related.length).lean()
  return [...related, ...other]
}

export async function getBlogSitemapEntries() {
  if (process.env.SKIP_DB === 'true') return []
  await connectToDatabase()
  const articles = await Article.find(published).select('slug category publishedAt publicUpdatedAt -_id').lean()
  return articles.filter(({ slug, category }) => blogSlug.safeParse(slug).success && isBlogCategory(category))
}

