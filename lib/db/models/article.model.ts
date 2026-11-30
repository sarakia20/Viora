import { model, models, Schema, type Model } from 'mongoose'
import type { ArticleInput } from '@/lib/blog'

export interface Article extends ArticleInput {
  _id: import('mongoose').Types.ObjectId
  publishedAt?: Date
  publicUpdatedAt?: Date
  updatedAt: Date
}

const articleSchema = new Schema<Article>({
  title: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  summary: String,
  body: String,
  image: String,
  imageAlt: String,
  category: { type: String, required: true },
  metaTitle: String,
  metaDescription: String,
  productIds: [String],
  categoryPaths: [String],
  brandPaths: [String],
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  publishedAt: Date,
  publicUpdatedAt: Date,
}, { timestamps: true, optimisticConcurrency: true })

articleSchema.index({ status: 1, publishedAt: -1, _id: -1 })
articleSchema.index({ status: 1, category: 1, publishedAt: -1, _id: -1 })

const ArticleModel: Model<Article> = models.Article ?? model<Article>('Article', articleSchema)
export default ArticleModel

