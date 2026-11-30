import Link from 'next/link'
import { CONTACT_PATH } from '@/lib/store-brand'
import { blogCategories, blogCategoryHref, type BlogCategory } from '@/lib/blog'
import { ArticleCards } from './article-cards'
import type { getBlogPage } from '@/lib/blog-data'
import { pageHref, publicMetadata } from '@/lib/public-seo'
import { BlogBreadcrumb } from './blog-breadcrumb'

export function blogIndexMetadata(category: BlogCategory | undefined, page: number, index: boolean) {
  const path = category ? blogCategoryHref(category) : '/blog'
  return publicMetadata({
    title: (category ? blogCategories[category] + ' | ' : '') + 'مجله ویورا' + (page > 1 ? ' | صفحه ' + page : ''),
    description: 'راهنمای خرید و مقایسه تجهیزات آشپزخانه، حمام و سرویس بهداشتی در مجله ویورا.',
    path: pageHref(path, page), index,
  })
}

export function BlogIndex({ category, page, articles, pages }: Awaited<ReturnType<typeof getBlogPage>> & { category?: BlogCategory; page: number }) {
  const path = category ? blogCategoryHref(category) : '/blog'
  const name = category ? blogCategories[category] : 'مجله ویورا'
  return (
    <div dir="rtl" className="space-y-8 py-3 sm:py-6">
      <BlogBreadcrumb items={category ? [{ name, path }] : []} />
      <header className="rounded-2xl border bg-muted/40 px-5 py-9 sm:px-9 sm:py-12">
        <h1 className="text-3xl font-bold sm:text-4xl">{name}</h1>
        <p className="mt-4 max-w-xl leading-8 text-muted-foreground">
          راهنمای خرید و مقایسه تجهیزات آشپزخانه، حمام و سرویس بهداشتی
        </p>
      </header>
      <nav aria-label="موضوعات مجله" className="flex flex-wrap gap-2">
        {[{ path: '/blog', title: 'همه موضوعات' }, ...Object.entries(blogCategories).map(([slug, title]) => ({
          path: blogCategoryHref(slug as BlogCategory), title,
        }))].map((item) => (
          <Link key={item.path} href={item.path} aria-current={path === item.path ? 'page' : undefined}
            className={path === item.path ? 'rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground'
              : 'rounded-full border px-4 py-2 text-sm hover:bg-muted'}>{item.title}</Link>
        ))}
      </nav>
      <section aria-labelledby="articles-heading" className="space-y-4">
        <h2 id="articles-heading" className="text-xl font-bold">مقالات</h2>
        {articles.length ? <ArticleCards articles={articles} /> : (
          <p className="rounded-xl border p-6 text-muted-foreground">هنوز مقاله‌ای منتشر نشده است.</p>
        )}
      </section>
      {!category && <Link href={CONTACT_PATH} className="inline-block text-sm underline underline-offset-4">تماس و مراجعه حضوری به ویورا</Link>}
      {pages > 1 && <nav aria-label="صفحه‌های مجله" className="flex items-center justify-center gap-5">
        {page > 1 && <Link className="underline" href={pageHref(path, page - 1)}>صفحه قبل</Link>}
        <span>{page.toLocaleString('fa-IR')} از {pages.toLocaleString('fa-IR')}</span>
        {page < pages && <Link className="underline" href={pageHref(path, page + 1)}>صفحه بعد</Link>}
      </nav>}
    </div>
  )
}

