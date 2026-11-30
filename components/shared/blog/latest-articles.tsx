import Link from 'next/link'
import { getLatestArticles } from '@/lib/blog-data'
import { ArticleCards } from './article-cards'

export default async function LatestArticles() {
  const articles = await getLatestArticles().catch((error) => {
    console.error('Unable to load the magazine on the home page', error)
    return []
  })
  if (!articles.length) return null

  return (
    <section dir="rtl" aria-labelledby="latest-articles" className="mt-10 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="latest-articles" className="text-2xl font-bold">مجله ویورا</h2>
        <Link href="/blog" className="text-sm underline underline-offset-4">همه مقالات</Link>
      </div>
      <ArticleCards articles={articles} />
    </section>
  )
}

