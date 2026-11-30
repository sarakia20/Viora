import { cache } from 'react'
import { notFound, redirect } from 'next/navigation'
import { BlogIndex, blogIndexMetadata } from '@/components/shared/blog/blog-index'
import { getBlogPage } from '@/lib/blog-data'
import { normalizedPageHref, parsePage, type QueryParams } from '@/lib/public-seo'

type Props = { searchParams: Promise<QueryParams> }
const readPage = cache(getBlogPage)

export async function generateMetadata(props: Props) {
  const category = undefined
  const page = parsePage((await props.searchParams).page)
  if (!page) notFound()
  const { pages, articles } = await readPage(category, page)
  if (page > pages) notFound()
  return blogIndexMetadata(category, page, !category || articles.length > 0)
}

export default async function Page(props: Props) {
  const category = undefined
  const query = await props.searchParams
  const page = parsePage(query.page)
  if (!page) notFound()
  const normalized = normalizedPageHref('/blog', page, query)
  if (normalized) redirect(normalized)
  const { pages, articles } = await readPage(category, page)
  if (page > pages) notFound()
  return <BlogIndex category={category} page={page} pages={pages} articles={articles} />
}
