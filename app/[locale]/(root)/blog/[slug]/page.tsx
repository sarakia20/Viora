import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Markdown, { defaultUrlTransform } from 'react-markdown'
import { articleHref, blogCategories, blogCategoryHref, blogImagePath } from '@/lib/blog'
import { getPublishedArticle, getRelatedArticles } from '@/lib/blog-data'
import { getArticleLinks } from '@/lib/blog-links'
import { publicMetadata } from '@/lib/public-seo'
import { getAbsoluteUrl } from '@/lib/site-url'
import { STORE_NAME } from '@/lib/store-brand'
import { ArticleCards, ArticleDate } from '@/components/shared/blog/article-cards'
import { BlogBreadcrumb, BlogJsonLd } from '@/components/shared/blog/blog-breadcrumb'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getPublishedArticle((await params).slug)
  if (!article?.publishedAt) notFound()
  const metadata = publicMetadata({
    title: article.metaTitle || article.title + ' | مجله ویورا',
    description: article.metaDescription || article.summary,
    path: articleHref(article.slug), images: [article.image],
  })
  return {
    ...metadata,
    openGraph: { ...metadata.openGraph, type: 'article',
      images: [{ url: getAbsoluteUrl(article.image), alt: article.imageAlt }],
      publishedTime: article.publishedAt.toISOString(),
      modifiedTime: article.publicUpdatedAt?.toISOString(),
      section: blogCategories[article.category],
    },
  }
}

export default async function Page({ params }: Props) {
  const article = await getPublishedArticle((await params).slug)
  if (!article?.publishedAt) notFound()
  const [related, links] = await Promise.all([
    getRelatedArticles(article.category, article.slug), getArticleLinks(article),
  ])
  const path = articleHref(article.slug)
  const category = blogCategories[article.category]
  const updated = article.publicUpdatedAt
  const showUpdated = updated && updated.getTime() > article.publishedAt.getTime()
  let hasSection = false

  return (
    <div dir="rtl" className="space-y-10 py-3 sm:py-6">
      <BlogBreadcrumb items={[
        { name: category, path: blogCategoryHref(article.category) }, { name: article.title, path },
      ]} />
      <article className="mx-auto max-w-4xl space-y-6">
        <header className="space-y-4">
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <Link href={blogCategoryHref(article.category)} className="underline">{category}</Link>
            <span>انتشار <ArticleDate date={article.publishedAt} /></span>
            {showUpdated && <span>به‌روزرسانی <ArticleDate date={updated} /></span>}
          </p>
          <h1 className="text-3xl font-bold leading-snug sm:text-4xl">{article.title}</h1>
          <p className="text-lg leading-9 text-muted-foreground">{article.summary}</p>
        </header>
        <figure className="relative aspect-[16/9] overflow-hidden rounded-xl bg-muted">
          <Image src={article.image} alt={article.imageAlt} fill priority
            sizes="(max-width: 920px) 95vw, 896px" className="object-cover" />
        </figure>
        <div className="space-y-5 break-words leading-8 [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:border-s-2 [&_blockquote]:ps-4 [&_h2]:pt-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:text-xl [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:ps-6 [&_ul]:list-disc [&_ul]:ps-6">
          <Markdown skipHtml urlTransform={(url, key) => key === 'src' ? blogImagePath(url) || '' : defaultUrlTransform(url)}
            components={{
              h1: ({ children }) => { hasSection = true; return <h2>{children}</h2> },
              h2: ({ children }) => { hasSection = true; return <h2>{children}</h2> },
              h3: ({ children }) => {
                if (hasSection) return <h3>{children}</h3>
                hasSection = true
                return <h2>{children}</h2>
              },
              h4: ({ children }) => <p><strong>{children}</strong></p>,
              h5: ({ children }) => <p><strong>{children}</strong></p>,
              h6: ({ children }) => <p><strong>{children}</strong></p>,
              img: ({ src, alt }) => typeof src === 'string' && src && alt?.trim() ? (
                <span className="relative my-4 block aspect-[16/9] overflow-hidden rounded-lg">
                  <Image src={src} alt={alt} fill sizes="(max-width: 920px) 95vw, 896px" className="object-contain" />
                </span>
              ) : null,
            }}>{article.body}</Markdown>
        </div>
        {links.length > 0 && <section className="space-y-3 rounded-xl border p-5">
          <h2 className="text-xl font-bold">محصولات، دسته‌بندی‌ها و برندهای مرتبط</h2>
          <ul className="flex flex-wrap gap-2">{links.map(({ href, label }) => (
            <li key={href}><Link href={href} className="block rounded-full border px-4 py-2 text-sm hover:bg-muted">{label}</Link></li>
          ))}</ul>
        </section>}
      </article>
      {related.length > 0 && <section aria-labelledby="related-articles" className="space-y-4">
        <h2 id="related-articles" className="text-2xl font-bold">مقالات مرتبط</h2>
        <ArticleCards articles={related} />
      </section>}
      <BlogJsonLd value={{
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: article.title,
        description: article.summary, image: [getAbsoluteUrl(article.image)],
        datePublished: article.publishedAt.toISOString(), dateModified: updated?.toISOString(),
        author: { '@type': 'Organization', name: STORE_NAME, url: getAbsoluteUrl('/') },
        publisher: { '@type': 'Organization', name: STORE_NAME, url: getAbsoluteUrl('/') },
        mainEntityOfPage: { '@type': 'WebPage', '@id': getAbsoluteUrl(path) },
        url: getAbsoluteUrl(path), inLanguage: 'fa-IR', articleSection: category,
      }} />
    </div>
  )
}

