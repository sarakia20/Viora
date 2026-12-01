import type { HydratedDocument } from 'mongoose'
import type { Article } from '@/lib/db/models/article.model'
import type { ArticleInput } from '@/lib/blog'

export function applyArticleData(article: HydratedDocument<Article>, data: ArticleInput, now = new Date()) {
  article.set(data)
  if (data.status === 'published') {
    article.publishedAt ??= now
    if (article.isModified()) article.publicUpdatedAt = now
  }
}
