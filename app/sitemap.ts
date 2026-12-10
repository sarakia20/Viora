import type { MetadataRoute } from 'next'
import { articleHref, blogCategoryHref, isBlogCategory } from '@/lib/blog'
import { getBlogSitemapEntries } from '@/lib/blog-data'

import { readPublishedCatalog } from '@/lib/catalog-data'
import { brandHref, buildCatalogLandings, collectionHref, getExactCollection } from '@/lib/catalog-landings'
import { categoryConfig, getCategoryLandingPath, type CategoryConfig } from '@/lib/category-config'
import { pageHref } from '@/lib/public-seo'
import { CONTACT_PATH } from '@/lib/store-brand'
import { getAbsoluteUrl } from '@/lib/site-url'

export const dynamic = 'force-dynamic'

const xmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
}

// These legacy brand URLs return 404 on the storefront.
const unavailableBrandSlugs = new Set(['داتیس', 'اخوان', 'گلسار-فارس', 'شودر', 'آوان'])

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, articles] = await Promise.all([readPublishedCatalog(), getBlogSitemapEntries()])
  const { brands, subcategories, selected } = buildCatalogLandings(products)
  const categories = new Set(products.map((product) => product.category))
  const paths = new Set(['/', '/page/about-us', CONTACT_PATH, '/blog'])
  for (const { category } of articles) {
    if (isBlogCategory(category)) paths.add(blogCategoryHref(category))
  }
  const landings: CategoryConfig[] = Object.values(categoryConfig)
  for (const category of landings) {
    if ((category.productCategories ?? [category.productCategory]).some((name) => categories.has(name))) {
      paths.add('/category/' + category.slug)
    }
  }
  for (const slug of brands.keys()) {
    if (!unavailableBrandSlugs.has(slug)) paths.add(brandHref(slug))
  }
  for (const slug of subcategories.keys()) paths.add(collectionHref(slug))
  for (const { configuration } of selected) {
    if (!unavailableBrandSlugs.has(configuration.brand)) {
      paths.add(brandHref(configuration.brand) + '/' + configuration.collection)
    }
  }
  for (const { slug, category, subCategory } of products) {
    // updatedAt includes operational mutations such as stock and sales counters.
    if (slug?.trim() && slug !== '.' && slug !== '..') paths.add('/product/' + encodeURIComponent(slug))
    if (!category?.trim() || category === 'all') continue
    const selection = new URLSearchParams({ category })
    if (!getCategoryLandingPath(category)) paths.add(pageHref('/search', 1, selection))
    if (subCategory?.trim() && subCategory !== 'all' && !getExactCollection(category, subCategory)) {
      selection.set('subCategory', subCategory)
      paths.add(pageHref('/search', 1, selection))
    }
  }
  return [
    ...[...paths].map((path) => ({ url: getAbsoluteUrl(path) })),
    ...articles.map(({ slug, publicUpdatedAt, publishedAt }) => ({
      url: getAbsoluteUrl(articleHref(slug)), lastModified: publicUpdatedAt ?? publishedAt,
    })),
  ].map((entry) => ({
    ...entry,
    // Next.js interpolates each URL directly into its <loc> element.
    url: entry.url.replace(/[&<>"']/g, (character) => xmlEntities[character]),
  }))
}
