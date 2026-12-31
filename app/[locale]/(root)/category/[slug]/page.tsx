import { getHoodTypes } from '@/lib/hood-types'
import { getSubCategoryHref, hoodLabel } from '@/lib/store-category-menu'
import type { Metadata } from 'next'
import { BookOpen } from 'lucide-react'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'

import CategoryDiscovery from '@/components/shared/category-discovery'
import Pagination from '@/components/shared/pagination'
import ProductCard from '@/components/shared/product/product-card'
import { sanitaryParent, washbasinCategory, washbasins } from '@/lib/washbasins'
import { getCategoryConfig } from '@/lib/category-config'
import { getAllProducts } from '@/lib/actions/product.actions'
import { catalogSort } from '@/lib/catalog-order'
import { IProduct } from '@/lib/db/models/product.model'
import { normalizedPageHref, pageHref, parsePage, publicMetadata, type QueryParams } from '@/lib/public-seo'
import { SITE_URL } from '@/lib/site-url'

import CategoryGuidePreview from './category-guide-preview'

function getCategoryPage(slug: string, page: number, params: QueryParams) {
  const value = (key: string) => {
    const param = params[key]
    return typeof param === 'string' && param ? param : 'all'
  }
  const sort = value('sort')
  return loadCategoryPage(
    slug, page, value('category'), value('q'), value('subCategory'), value('brand'),
    value('tag'), /^\d+-\d+$/.test(value('price')) ? value('price') : 'all',
    /^[0-5]$/.test(value('rating')) ? value('rating') : 'all',
    ['price-low-to-high', 'price-high-to-low', 'newest-arrivals', 'avg-customer-review', 'best-selling'].includes(sort)
      ? sort : catalogSort
  )
}

// Primitive keys let metadata and the page share only identical listings.
const loadCategoryPage = cache(async (
  slug: string, page: number, selectedCategory: string, query: string,
  subCategory: string, brand: string, tag: string, price: string, rating: string, sort: string
) => {
  const category = getCategoryConfig(slug)
  if (!category) notFound()
  const members = category.productCategories
  const data = await getAllProducts({
    query,
    category: members?.includes(selectedCategory) ? selectedCategory : members ?? category.productCategory,
    subCategory, brand, tag, price, rating, sort,
    page,
  })
  if (page > Math.max(1, data.totalPages) ||
    (category.requireProducts && data.totalProducts === 0)) notFound()
  return { category, data }
})

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>
  searchParams: Promise<QueryParams>
}): Promise<Metadata> {
  const [{ slug }, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ])
  const page = parsePage(searchParams.page)
  if (page === null) notFound()
  const { category, data } = await getCategoryPage(slug, page, searchParams)
  const redirect = normalizedPageHref('/category/' + category.slug, page, searchParams)
  if (redirect) permanentRedirect(redirect)
  const title =
    page > 1 ? `${category.title} - صفحه ${page}` : category.title

  return publicMetadata({
    title, description: category.description, path: pageHref('/category/' + category.slug, page),
    index: data.totalProducts > 0,
  })
}

export default async function CategoryPage(props: {
  params: Promise<{ slug: string }>
  searchParams: Promise<QueryParams>
}) {
  const [{ slug }, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ])
  const page = parsePage(searchParams.page)
  if (page === null) notFound()
  const { category, data } = await getCategoryPage(slug, page, searchParams)
  const redirect = normalizedPageHref('/category/' + category.slug, page, searchParams)
  if (redirect) permanentRedirect(redirect)

  const paginationQuery = new URLSearchParams()
  for (const key of ['category', 'subCategory', 'brand', 'q', 'tag', 'price', 'rating', 'sort']) {
    const value = searchParams[key]
    if (typeof value === 'string' && value) paginationQuery.set(key, value)
  }

  const isWashbasin = category.productCategory === washbasinCategory
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'خانه',
        item: SITE_URL,
      },
      ...(isWashbasin ? [{
        '@type': 'ListItem', position: 2, name: sanitaryParent.label,
        item: new URL(sanitaryParent.href, SITE_URL).toString(),
      }] : []),
      {
        '@type': 'ListItem',
        position: isWashbasin ? 3 : 2,
        name: category.productCategory,
        item: new URL('/category/' + category.slug, SITE_URL).toString(),
      },
    ],
  }

  return (
    <div className='space-y-8'>
      <nav aria-label='مسیر راهنما' className='flex flex-wrap gap-2 text-sm text-muted-foreground'>
        <Link href='/'>خانه</Link>
        <span aria-hidden='true'>/</span>
        {isWashbasin && <>
          <Link href={sanitaryParent.href}>{sanitaryParent.label}</Link>
          <span aria-hidden='true'>/</span>
        </>}
        <Link href={`/category/${category.slug}`} aria-current='page'>{category.productCategory}</Link>
      </nav>
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, '\\u003c'),
        }}
      />

      <header className='rounded-xl border bg-card p-5 sm:p-7'>
        <h1 className='text-2xl font-bold sm:text-3xl'>
          {category.h1}
        </h1>
        <p className='mt-3 max-w-4xl leading-8 text-muted-foreground'>
          {category.intro}
        </p>
      </header>

      <section aria-labelledby='category-products-title' className='space-y-5'>
        <div>
          <h2 id='category-products-title' className='text-xl font-bold'>
            محصولات {category.productCategory}
          </h2>
          <p className='mt-1 text-sm text-muted-foreground'>
            {data.totalProducts} محصول یافت شد
          </p>
        </div>

        {isWashbasin && (
          <nav aria-label='نوع روشویی' className='flex flex-wrap gap-3'>
            {washbasins.map(({ label }) => (
              <Link key={label} className='underline' href={getSubCategoryHref(washbasinCategory, label)}>{label}</Link>
            ))}
          </nav>
        )}

        {category.slug === 'hoods' && (
          <nav aria-label='نوع هود' className='flex flex-wrap gap-3'>
            <strong>نوع هود</strong>
            {(await getHoodTypes()).map(type => (
              <Link key={type} className='underline' href={getSubCategoryHref('هود', type)}>
                {hoodLabel(type)}
              </Link>
            ))}
          </nav>
        )}
        {data.products.length > 0 ? (
          <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
            {data.products.map((product: IProduct) => (
              <ProductCard key={product._id.toString()} product={product} />
            ))}
          </div>
        ) : (
          <div className='rounded-xl border bg-card p-6 text-center text-muted-foreground'>
            محصولی در این دسته‌بندی پیدا نشد.
          </div>
        )}

        {data.totalPages > 1 && (
          <Pagination page={page} totalPages={data.totalPages} path={'/category/' + category.slug} query={paginationQuery.toString()} />
        )}
      </section>

      {page === 1 && <CategoryDiscovery categories={category.productCategories ?? [category.productCategory]}
        titles={{
          types: `خرید بر اساس نوع ${category.productCategory}`,
          brands: `برندهای ${category.h1.replace(/^خرید /, '')}`,
        }} />}

      {page === 1 && (
        <section
          aria-labelledby='category-guide-title'
          className='w-full min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-right sm:p-6 lg:p-8'
          dir='rtl'
        >
          <h2 id='category-guide-title' className='flex items-start gap-2.5 text-xl font-bold text-slate-900 sm:text-2xl'>
            <BookOpen aria-hidden='true' className='mt-1 size-5 shrink-0 text-slate-600' />
            {category.guideTitle}
          </h2>
          <CategoryGuidePreview>
            {category.guideParagraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </CategoryGuidePreview>
          {category.guideLinks && (
            <nav aria-label='دسته‌های مرتبط' className='flex flex-wrap gap-x-5 gap-y-2'>
              {category.guideLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className='font-medium text-slate-800 underline-offset-4 hover:underline'
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          )}
        </section>
      )}
    </div>
  )
}
