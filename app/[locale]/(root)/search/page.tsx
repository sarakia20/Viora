import { getHoodTypes } from '@/lib/hood-types'
import { STORE_NAME, STORE_LABEL } from '@/lib/store-brand'

import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { isTrackingParam, normalizedPageHref, pageHref, parsePage, publicMetadata, type QueryParams } from '@/lib/public-seo'
import { faucetCategory, faucetGroups } from '@/lib/faucet-catalog'
import { categoryGroups } from '@/lib/store-category-menu'

import Pagination from '@/components/shared/pagination'
import ProductCard from '@/components/shared/product/product-card'
import { Button } from '@/components/ui/button'
import {
  getAllCategories,
  getAllProducts,
  getAllTags,
  getBrandsByCategory,
  hasPublishedCategorySelection,
} from '@/lib/actions/product.actions'
import { IProduct } from '@/lib/db/models/product.model'
import { getCatalogLandings, getFaucetMenuGroups } from '@/lib/catalog-data'
import { brandHref, collectionHref, getBrandSlug, getExactCollection } from '@/lib/catalog-landings'
import { getCategoryConfig, getCategoryLandingPath } from '@/lib/category-config'
import { flushTankCategory } from '@/lib/flush-tank-catalog'
import ProductSortSelector from '@/components/shared/product/product-sort-selector'
import { catalogSort } from '@/lib/catalog-order'
import { getFilterUrl, toSlug } from '@/lib/utils'
import Rating from '@/components/shared/product/rating'
import { getTranslations } from 'next-intl/server'
import { ChevronLeft } from 'lucide-react'

import SearchSidebar from '@/components/shared/search-sidebar'
import MobileSearchControls from '@/components/shared/mobile-search-controls'
import { SITE_URL } from '@/lib/site-url'

const sortOrders = [
  { value: catalogSort, name: 'ترتیب پیش‌فرض دسته‌بندی' },
  { value: 'price-low-to-high', name: 'قیمت: کم به زیاد' },
  { value: 'price-high-to-low', name: 'قیمت: زیاد به کم' },
  { value: 'newest-arrivals', name: 'جدیدترین' },
  { value: 'avg-customer-review', name: 'بیشترین امتیاز' },
  { value: 'best-selling', name: 'پرفروش‌ترین' },
]

const prices = [
  { name: '۱ تا ۲۰ تومان', value: '1-20' },
  { name: '۲۱ تا ۵۰ تومان', value: '21-50' },
  { name: '۵۱ تا ۱۰۰۰ تومان', value: '51-1000' },
]

const kitchenSubCategories = [
  'هود',
  'سینک',
  'گاز',
]

const faucetSubCategories = [
  'شیر آشپزخانه',
  'شیر روشویی',
  'ست شیرآلات',
  'شیرآلات توکار',
]
const bathroomAccessoriesSubCategories = [
  'جا مایع',
  'جا دستمال',
]


const isFaucet = (c: string) =>
  c === 'شیرآلات'

const isKitchen = (c: string) =>
  c === 'تجهیزات آشپزخانه'

const isBathroomAccessories = (c: string) =>
  c === 'اکسسوری'

const getTagName = (tag: string) => {
  switch (tag) {
    case 'Best Seller':
    case 'best-seller':
      return 'پرفروش‌ترین'

    case 'Featured':
    case 'featured':
      return ' فروش ویژه'

    case 'New Arrival':
    case 'new-arrival':
      return 'جدیدترین'

    case 'Todays Deal':
    case 'todays-deal':
      return 'پیشنهاد امروز'

    default:
      return tag
  }
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string
  active?: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm transition hover:bg-muted ${
        active
  ? 'bg-slate-100 font-bold text-slate-800'
  : 'text-slate-700'
      }`}
    >
      <span>{children}</span>
      <ChevronLeft className='h-4 w-4 text-muted-foreground' />
    </Link>
  )
}

function FilterSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  return (
    <details
      open={defaultOpen}
      className="group border rounded-xl bg-card shadow-sm"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-bold select-none">
        {title}
        <ChevronLeft className="h-4 w-4 transition group-open:-rotate-90" />
      </summary>

      <div className="border-t px-4 py-3 space-y-1">{children}</div>
    </details>
  )
}

function FilterBox({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className='rounded-xl border bg-card p-4 shadow-sm'>
      <div className='mb-3 text-base font-bold'>{title}</div>
      <div className='space-y-1'>{children}</div>
    </div>
  )
}

const categorySeo: Record<string, { title: string; description: string }> = {
  سینک: {
    title: `خرید سینک ظرفشویی | قیمت و انواع سینک آشپزخانه | ${STORE_NAME}`,
    description:
      `انواع سینک ظرفشویی و آشپزخانه را با بررسی مدل‌ها، مشخصات و قیمت در ${STORE_LABEL} مقایسه و انتخاب کنید.`,
  },
  شیرآلات: {
    title: `خرید شیرآلات ساختمانی | قیمت انواع شیرآلات | ${STORE_NAME}`,
    description:
      `انواع شیرآلات ساختمانی را با مشاهده مدل‌ها، مشخصات و قیمت در ${STORE_LABEL} بررسی و برای فضای مورد نظر خود انتخاب کنید.`,
  },
  'توالت فرنگی': {
    title: `خرید توالت فرنگی | قیمت انواع توالت فرنگی | ${STORE_NAME}`,
    description:
      `مدل‌های مختلف توالت فرنگی را با بررسی مشخصات، طراحی و قیمت در ${STORE_LABEL} مقایسه و انتخاب کنید.`,
  },
  اکسسوری: {
    title: `خرید اکسسوری سرویس بهداشتی | قیمت و مدل‌ها | ${STORE_NAME}`,
    description:
      `انواع اکسسوری سرویس بهداشتی را با مشاهده مدل‌ها، کاربرد و قیمت در ${STORE_LABEL} بررسی و انتخاب کنید.`,
  },
}

const subCategorySeo: Record<string, { title: string; description: string }> = {
  'علم دوش': {
    title: `خرید علم دوش روکار | ${STORE_NAME}`,
    description: `مدل‌های علم دوش روکار را بر اساس نوع سردوش، مشخصات نصب، قیمت و موجودی در ${STORE_LABEL} بررسی کنید.`,
  },
  'ست دوش توکار': {
    title: `خرید ست دوش توکار | ${STORE_NAME}`,
    description: `مدل‌های ست دوش توکار را بر اساس اجزای مجموعه، مشخصات نصب، قیمت و موجودی در ${STORE_LABEL} مقایسه کنید.`,
  },
  'شیر آشپزخانه': {
    title: `خرید شیر آشپزخانه | قیمت انواع شیر ظرفشویی | ${STORE_NAME}`,
    description:
      `انواع شیر آشپزخانه و شیر ظرفشویی را با بررسی طراحی، مشخصات و قیمت در ${STORE_LABEL} مقایسه و انتخاب کنید.`,
  },
  جامایع: {
    title: `خرید جامایع | قیمت انواع جا مایع سرویس بهداشتی | ${STORE_NAME}`,
    description:
      `مدل‌های مختلف جامایع سرویس بهداشتی را با مشاهده طراحی، جنس و قیمت در ${STORE_LABEL} بررسی و انتخاب کنید.`,
  },
  'جا مایع': {
    title: `خرید جامایع | قیمت انواع جا مایع سرویس بهداشتی | ${STORE_NAME}`,
    description:
      `مدل‌های مختلف جامایع سرویس بهداشتی را با مشاهده طراحی، جنس و قیمت در ${STORE_LABEL} بررسی و انتخاب کنید.`,
  },
  'توالت فرنگی یک تکه': {
    title: `خرید توالت فرنگی یک تکه | قیمت و مدل‌ها | ${STORE_NAME}`,
    description:
      `انواع توالت فرنگی یک تکه را با بررسی ابعاد، طراحی، مشخصات و قیمت در ${STORE_LABEL} مقایسه و انتخاب کنید.`,
  },
  'توالت فرنگی وال هنگ': {
    title: `خرید توالت فرنگی وال هنگ | قیمت و مدل‌ها | ${STORE_NAME}`,
    description:
      `انواع توالت فرنگی وال هنگ را با بررسی طراحی، ابعاد، مشخصات و قیمت در ${STORE_LABEL} مقایسه و انتخاب کنید.`,
  },
}

function selectionValue(value: QueryParams[string]) {
  if (Array.isArray(value)) notFound()
  return value?.trim() ? value : 'all'
}

const filterKeys = ['q', 'brand', 'tag', 'price', 'rating', 'sort'] as const
const defaultFilters = { q: 'all', brand: 'all', tag: 'all', price: 'all', rating: 'all', sort: 'best-selling' }

function isConfiguredSelection(category: string, subCategory: string) {
  if (category === faucetCategory && subCategory !== 'all') {
    return faucetGroups.some(({ all, children, legacy }) =>
      subCategory === all || subCategory === legacy || children.includes(subCategory))
  }
  const groups = Object.entries(categoryGroups)
  if (subCategory === 'all') {
    return Boolean(getCategoryLandingPath(category)) || groups.some(([name, items]) =>
      name === category || items.some((item) => item.title === category))
  }
  return groups.some(([name, items]) => items.some((item) =>
    (item.title === category && item.children?.includes(subCategory)) ||
    (name === category && item.title === subCategory)))
}

const getSearchPage = cache(async (queryKey: string) => {
  const searchParams: QueryParams = JSON.parse(queryKey)
  const page = parsePage(searchParams.page)
  if (page === null) notFound()
  const category = selectionValue(searchParams.category)
  const subCategory = selectionValue(searchParams.subCategory)
  const filters = { ...defaultFilters, sort: category !== 'all' || subCategory !== 'all' ? catalogSort : defaultFilters.sort }
  for (const key of filterKeys) {
    const value = searchParams[key]
    if (typeof value === 'string' && value.trim()) filters[key] = value
  }
  // Malformed filter ranges must not become NaN predicates in MongoDB.
  if (filters.price !== 'all' && (!/^\d+(?:\.\d+)?-\d+(?:\.\d+)?$/.test(filters.price) ||
    !filters.price.split('-').map(Number).every(Number.isFinite))) filters.price = 'all'
  if (filters.rating !== 'all' && !/^[1-5]$/.test(filters.rating)) filters.rating = 'all'
  const params = { category, subCategory, ...filters, page: String(page) }
  const data = await getAllProducts({ ...params, query: filters.q, page })
  const hasSelection = category !== 'all' || subCategory !== 'all'
  if (hasSelection && !data.totalProducts && !isConfiguredSelection(category, subCategory) &&
      !await hasPublishedCategorySelection(category, subCategory)) notFound()
  if (page > Math.max(1, data.totalPages)) notFound()
  const redirect = normalizedPageHref('/search', page, searchParams)
  if (redirect) permanentRedirect(redirect)
  return { params, page, data }
})

export async function generateMetadata(props: { searchParams: Promise<QueryParams> }): Promise<Metadata> {
  const searchParams = await props.searchParams
  const { params: { category, subCategory }, page, data } = await getSearchPage(JSON.stringify(searchParams))
  const hasCategory = category !== 'all'
  const hasSubCategory = subCategory !== 'all'
  const term = hasSubCategory ? subCategory : category
  const definition = hasSubCategory ? subCategorySeo : categorySeo
  const seo = term === 'all'
    ? { title: `جستجوی محصولات | ${STORE_NAME}`, description: `محصولات ${STORE_LABEL} را جستجو کنید و مدل‌ها را بر اساس نیاز خود مقایسه کنید.` }
    : Object.hasOwn(definition, term) ? definition[term] : {
      title: `خرید ${term} | مدل‌ها و مشخصات | ${STORE_NAME}`,
      description: `مدل‌های ${term} را در ${STORE_NAME} بررسی کنید و مشخصات محصولات این گروه را با هم مقایسه کنید.`,
    }
  const selection = new URLSearchParams()
  if (hasCategory) selection.set('category', category)
  if (hasSubCategory) selection.set('subCategory', subCategory)
  const filtered = Object.keys(searchParams).some((key) =>
    !['category', 'subCategory', 'page'].includes(key) && !isTrackingParam(key))
  const landing = !hasSubCategory && hasCategory ? getCategoryLandingPath(category) : undefined
  const collection = hasCategory && hasSubCategory && data.totalProducts > 0
    ? getExactCollection(category, subCategory) : undefined
  const rawBrand = searchParams.brand
  const brandOnly = !hasCategory && !hasSubCategory && typeof rawBrand === 'string' && rawBrand !== 'all' &&
    Object.keys(searchParams).every(key => key === 'brand' || key === 'page' || isTrackingParam(key))
  const brandSlug = brandOnly ? getBrandSlug(rawBrand) : undefined
  const brand = brandSlug ? (await getCatalogLandings()).brands.get(brandSlug) : undefined
  const equivalentBrand = brandSlug && brand && brand.products.length === data.totalProducts &&
    brand.products.every(product => product.brand === rawBrand) ? brandHref(brandSlug) : undefined
  const landingConfig = landing && page > 1 && !filtered
    ? getCategoryConfig(landing.slice('/category/'.length)) : undefined
  // An unfiltered search uses the same query, catalog sort and page size as the
  // landing only when both routes select the exact same stored category.
  const landingCategories = landingConfig && (landingConfig.productCategories ?? [landingConfig.productCategory])
  const landingPage = landing && landingCategories?.length === 1 && landingCategories[0] === category
    ? pageHref(landing, page) : landing
  const index = hasCategory && !filtered && !landing && !collection && data.totalProducts > 0
  return publicMetadata({
    title: page > 1 ? `${seo.title} - صفحه ${page}` : seo.title,
    description: seo.description,
    path: (equivalentBrand ? pageHref(equivalentBrand, page) : landingPage) ?? (collection ? pageHref(collectionHref(collection.slug), filtered ? 1 : page)
      : pageHref('/search', filtered ? 1 : page, selection)),
    index,
  })
}

export default async function SearchPage(props: { searchParams: Promise<QueryParams> }) {
  const searchParams = await props.searchParams
  const { params, page, data } = await getSearchPage(JSON.stringify(searchParams))
  const { q, category, subCategory, brand, tag, price, rating, sort } = params
  const hasCategory = category !== 'all'
  const hasSubCategory = subCategory !== 'all'
  const availableSortOrders = hasCategory || hasSubCategory
    ? sortOrders
    : sortOrders.filter((order) => order.value !== catalogSort)
  const paginationQuery = new URLSearchParams()
  for (const [key, value] of Object.entries(searchParams)) {
    if (key !== 'page' && !isTrackingParam(key) && typeof value === 'string') {
      paginationQuery.set(key, value)
    }
  }
  const breadcrumbItems = hasCategory
    ? [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'خانه',
          item: SITE_URL,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: category,
          item: new URL(
            (category === flushTankCategory && getCategoryLandingPath(category)) ||
              `/search?${new URLSearchParams({ category }).toString()}`,
            SITE_URL
          ).toString(),
        },
        ...(hasSubCategory
          ? [
              {
                '@type': 'ListItem',
                position: 3,
                name: subCategory,
                item: new URL(
                  `/search?${new URLSearchParams({
                    category,
                    subCategory,
                  }).toString()}`,
                  SITE_URL
                ).toString(),
              },
            ]
          : []),
      ]
    : null
  const breadcrumbJsonLd = breadcrumbItems
    ? {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      }
    : null

  const [categories, tags, brands, faucetMenuGroups, hoodTypes] = await Promise.all([
    getAllCategories(), getAllTags(), getBrandsByCategory({ category, subCategory }),
    category === faucetCategory ? getFaucetMenuGroups() : [],
    category === 'هود' ? getHoodTypes() : [],
  ])
  const availableFaucetFilters = faucetMenuGroups.flatMap(({ all, children }) => [all, ...children])
  const t = await getTranslations()

const cleanCategories = categories.filter(
  (c: string) =>
    !faucetSubCategories.includes(c) &&
    !kitchenSubCategories.includes(c) &&
    !bathroomAccessoriesSubCategories.includes(c)
)

  return (
    <div className='space-y-4'>
      {breadcrumbJsonLd && (
        <script
          type='application/ld+json'
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, '\\u003c'),
          }}
        />
      )}
      <div className='rounded-xl border bg-card p-4'>
  <div className='flex flex-wrap items-center justify-between gap-3'>
    <div>
      <h1 className='text-lg font-bold'>نتایج جستجو</h1>
      <p className='text-sm text-muted-foreground'>
        {data.totalProducts} محصول یافت شد
      </p>
    </div>

    <div className='hidden md:block'>
      <ProductSortSelector
        sortOrders={availableSortOrders}
        sort={sort}
        params={params}
      />
    </div>
  </div>

  <MobileSearchControls
    hoodTypes={hoodTypes}
    categories={cleanCategories}
    faucetFilters={availableFaucetFilters}
    brands={brands}
    tags={tags}
    params={params}
    rating={rating}
    price={price}
    tag={tag ?? 'all'}
    sortOrders={availableSortOrders}
    sort={sort}
  />

  <div className='mt-4 flex flex-wrap gap-2'>
    {category !== 'all' && category !== '' && (
      <span className='rounded-full border bg-slate-50 px-3 py-1 text-sm'>
        {category}
      </span>
    )}

    {subCategory !== 'all' && subCategory !== '' && (
      <Link
        href={getFilterUrl({ subCategory: 'all', params })}
        className='rounded-full border bg-slate-50 px-3 py-1 text-sm'
      >
        {subCategory} ×
      </Link>
    )}

    {brand !== 'all' && brand !== '' && (
      <Link
        href={getFilterUrl({ brand: 'all', params })}
        className='rounded-full border bg-slate-50 px-3 py-1 text-sm'
      >
        {brand} ×
      </Link>
    )}

    {tag !== 'all' && tag !== '' && (
      <span className='rounded-full border bg-slate-50 px-3 py-1 text-sm'>
        {tag === 'best-seller' ? 'پرفروش‌ترین' : tag}
      </span>
    )}

    {rating !== 'all' && (
      <span className='rounded-full border bg-slate-50 px-3 py-1 text-sm'>
        {rating} ستاره به بالا
      </span>
    )}

    {price !== 'all' && (
      <span className='rounded-full border bg-slate-50 px-3 py-1 text-sm'>
        {price}
      </span>
    )}

    {((q !== 'all' && q !== '') ||
      category !== 'all' ||
      subCategory !== 'all' ||
      brand !== 'all' ||
      tag !== 'all' ||
      rating !== 'all' ||
      price !== 'all') && (
      <Link
        href='/search'
        className='rounded-full bg-red-50 px-3 py-1 text-sm text-red-600 hover:bg-red-100'
      >
        حذف همه فیلترها
      </Link>
    )}
  </div>

      </div>

      <div className='grid gap-5 bg-background md:grid-cols-[280px_1fr]'>
       <aside className='hidden md:order-1 md:block'>
    <div className='sticky top-4 space-y-4'>

      {/* SIDEBAR جدید (دیجی‌کالا استایل) */}
      <SearchSidebar
        hoodTypes={hoodTypes}
        categories={cleanCategories}
        faucetFilters={availableFaucetFilters}
        brands={brands}
        tags={tags}
        params={params}
        rating={rating}
        price={price}
         tag={tag ?? 'all'}
      />

      

    </div>
</aside>

        <main className='order-1 space-y-4 md:order-2'>
          <div className='rounded-xl border bg-card p-4'>
            <div className='text-xl font-bold'>{t('Search.Results')}</div>
            <div className='mt-1 text-sm text-muted-foreground'>
              {t('Search.Check each product page for other buying options')}
            </div>
          </div>

          <div className='grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3'>
            {data.products.length === 0 && (
              <div>{t('Search.No product found')}</div>
            )}

            {data.products.map((product: IProduct) => (
              <ProductCard key={product._id.toString()} product={product} />
            ))}
          </div>

          {data.totalPages > 1 && (
            <Pagination page={page} totalPages={data.totalPages} path='/search' query={paginationQuery.toString()} />
          )}
        </main>
      </div>
    </div>
  )
}
