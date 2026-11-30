import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/auth-guard'
import { blogCategories, articleHref } from '@/lib/blog'
import { connectToDatabase } from '@/lib/db'
import Article from '@/lib/db/models/article.model'
import { pageHref, parsePage, type QueryParams } from '@/lib/public-seo'
import { ArticleDate } from '@/components/shared/blog/article-cards'

const path = '/admin/articles'

export default async function Page({ searchParams }: { searchParams: Promise<QueryParams> }) {
  await requireAdmin()
  const page = parsePage((await searchParams).page)
  if (!page) notFound()
  await connectToDatabase()
  const pages = Math.max(1, Math.ceil(await Article.countDocuments() / 25))
  if (page > pages) notFound()
  const articles = await Article.find().select('title slug status category updatedAt')
    .sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * 25).limit(25).lean()

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">مدیریت مقالات مجله ویورا</h1>
        <Link className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white" href={path + '/create'}>مقاله جدید</Link>
      </header>
      <div className="divide-y overflow-hidden rounded-xl border bg-white">
        {articles.map(({ _id, title, status, category, slug, updatedAt }) => (
          <article key={String(_id)} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0 space-y-2">
              <h2 className="break-words font-bold"><Link href={path + '/' + _id}>{title}</Link></h2>
              <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-600">
                <span>{status === 'published' ? 'منتشرشده' : 'پیش‌نویس'}</span>
                <span>{blogCategories[category]}</span>
                <ArticleDate date={updatedAt} />
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <Link className="rounded-lg border px-3 py-2" href={path + '/' + _id}>ویرایش</Link>
              {status === 'published' && <Link className="rounded-lg border px-3 py-2" href={articleHref(slug)}>مشاهده</Link>}
            </div>
          </article>
        ))}
        {!articles.length && <p className="p-5 text-slate-600">هنوز مقاله‌ای ثبت نشده است.</p>}
      </div>
      {pages > 1 && <nav aria-label="صفحه‌های مدیریت مقالات" className="flex justify-center gap-5">
        {page > 1 && <Link className="underline" href={pageHref(path, page - 1)}>صفحه قبل</Link>}
        <span>{page.toLocaleString('fa-IR')} از {pages.toLocaleString('fa-IR')}</span>
        {page < pages && <Link className="underline" href={pageHref(path, page + 1)}>صفحه بعد</Link>}
      </nav>}
    </section>
  )
}

