import { brandHref, getBrandSlug } from '@/lib/catalog-landings'
import { categoryConfig, type CategoryConfig } from '@/lib/category-config'
import { connectToDatabase } from '@/lib/db'
import Product from '@/lib/db/models/product.model'
import type { ArticleInput } from '@/lib/blog'

type Link = { href: string; label: string }
type Selections = Pick<ArticleInput, 'productIds' | 'categoryPaths' | 'brandPaths'>

const published = { isPublished: true }

async function getProducts(ids?: string[]) {
  await connectToDatabase()
  const products = await Product.find({ ...published, ...(ids ? { _id: { $in: ids } } : {}) })
    .select('_id name slug').sort({ name: 1 }).lean()
  return products.filter(({ slug }) => slug?.trim() && slug !== '.' && slug !== '..')
}

async function getCategoryLinks(): Promise<Link[]> {
  await connectToDatabase()
  const available = new Set(await Product.distinct('category', published))
  const categories: CategoryConfig[] = Object.values(categoryConfig)
  return categories
    .filter((entry) => (entry.productCategories ?? [entry.productCategory]).some((name) => available.has(name)))
    .map((entry) => ({ href: '/category/' + entry.slug, label: entry.productCategory }))
}

async function getBrandLinks(): Promise<Link[]> {
  await connectToDatabase()
  const brands: string[] = await Product.distinct('brand', published)
  const choices = new Map<string, Link>()
  for (const brand of brands) {
    const slug = getBrandSlug(brand)
    if (!slug) continue
    const href = brandHref(slug)
    choices.set(href, { href, label: brand.trim() })
  }
  return [...choices.values()].sort((a, b) => a.label.localeCompare(b.label, 'fa'))
}

export async function getArticleOptions() {
  const [products, categories, brands] = await Promise.all([getProducts(), getCategoryLinks(), getBrandLinks()])
  return { products: products.map(({ _id, name, slug }) => ({ id: String(_id), name, slug })), categories, brands }
}

export async function getArticleLinks(article: Selections): Promise<Link[]> {
  const [products, categories, brands] = await Promise.all([
    article.productIds.length ? getProducts(article.productIds) : [],
    article.categoryPaths.length ? getCategoryLinks() : [],
    article.brandPaths.length ? getBrandLinks() : [],
  ])
  const byId = new Map(products.map(({ _id, name, slug }) => [
    String(_id), { href: '/product/' + encodeURIComponent(slug), label: name },
  ]))
  const byPath = new Map([...categories, ...brands].map((link) => [link.href, link]))
  return [
    ...article.productIds.map((id) => byId.get(id)),
    ...[...article.categoryPaths, ...article.brandPaths].map((path) => byPath.get(path)),
  ].filter((link): link is Link => Boolean(link))
}

