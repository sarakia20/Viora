import Image from 'next/image'
import Link from 'next/link'
import { articleHref, blogCategories } from '@/lib/blog'
import type { Article } from '@/lib/db/models/article.model'

const dateFormat = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'long', timeZone: 'Asia/Tehran',
})

export function ArticleDate({ date }: { date: Date }) {
  return <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>
}

export function ArticleCards({ articles }: { articles: Pick<Article,
  '_id' | 'title' | 'slug' | 'image' | 'imageAlt' | 'summary' | 'publishedAt' | 'category'>[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {articles.map((article) => (
        <article key={String(article._id)} className="overflow-hidden rounded-xl border bg-card">
          <Link href={articleHref(article.slug)} className="group block h-full">
            <div className="relative aspect-[16/9] bg-muted">
              <Image src={article.image} alt={article.imageAlt} fill
                sizes="(max-width: 639px) 95vw, (max-width: 1023px) 48vw, 450px"
                className="object-cover" />
            </div>
            <div className="space-y-2 p-4 sm:p-5">
              <p className="text-sm text-muted-foreground">
                {blogCategories[article.category]}
                {article.publishedAt && <> · <ArticleDate date={article.publishedAt} /></>}
              </p>
              <h3 className="text-lg font-bold group-hover:underline">{article.title}</h3>
              <p className="line-clamp-3 leading-7 text-muted-foreground">{article.summary}</p>
            </div>
          </Link>
        </article>
      ))}
    </div>
  )
}

