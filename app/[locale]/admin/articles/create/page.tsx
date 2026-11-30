import { requireAdmin } from '@/lib/auth-guard'
import ArticleEditor from '../article-editor'

export default async function Page() {
  await requireAdmin()
  return <ArticleEditor />
}

