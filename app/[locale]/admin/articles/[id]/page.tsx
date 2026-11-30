import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/auth-guard'
import { connectToDatabase } from '@/lib/db'
import Article from '@/lib/db/models/article.model'
import ArticleEditor from '../article-editor'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  if (!/^[0-9a-f]{24}$/.test(id)) notFound()
  await connectToDatabase()
  const article = await Article.findById(id).lean()
  if (!article) notFound()
  return <ArticleEditor article={article} />
}

