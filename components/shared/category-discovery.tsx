import { getCatalogLandings } from '@/lib/catalog-data'
import { brandHref, collectionHref, getBrandSlug, type CatalogProduct } from '@/lib/catalog-landings'

type DiscoveryLink = { label: string; href: string }

export function brandLinks(products: CatalogProduct[], catalog: Awaited<ReturnType<typeof getCatalogLandings>>) {
  const slugs = new Set(products.map(product => getBrandSlug(product.brand)))
  return [...catalog.brands].filter(([slug]) => slugs.has(slug))
    .map(([slug, brand]) => ({ label: brand.label, href: brandHref(slug) }))
}

export function subcategoryLinks(
  catalog: Awaited<ReturnType<typeof getCatalogLandings>>,
  categories: readonly string[],
  currentSlug?: string,
) {
  const allowed = new Set(categories)
  return [...catalog.subcategories.values()]
    .filter(({ definition, products }) => products.length && allowed.has(definition.category) && definition.slug !== currentSlug)
    .map(({ definition }) => ({ label: definition.label, href: collectionHref(definition.slug) }))
}

function DiscoveryRow({ title, links }: {
  title: string
  links: DiscoveryLink[]
}) {
  if (!links.length) return null

  return (
    <nav aria-label={title} className='min-w-0 space-y-1'>
      <h2 className='text-sm font-bold sm:text-base'>{title}</h2>
      <ul className='flex max-w-full gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap'>
        {links.map(({ label, href }) => (
          <li key={href} className='shrink-0'>
            <a href={href} className='inline-flex min-h-8 items-center whitespace-nowrap rounded-md border border-border bg-background px-2.5 text-sm transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2'>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function DiscoveryRows({ titles, links, brands }: {
  titles: { types: string; brands: string }
  links: DiscoveryLink[]
  brands: DiscoveryLink[]
}) {
  if (!links.length && !brands.length) return null

  return (
    <div className='min-w-0 space-y-2'>
      <DiscoveryRow title={titles.types} links={links} />
      <DiscoveryRow title={titles.brands} links={brands} />
    </div>
  )
}

export default async function CategoryDiscovery({ categories, titles }: {
  categories: readonly string[]
  titles: { types: string; brands: string }
}) {
  const catalog = await getCatalogLandings()
  const allowed = new Set(categories)
  const products = [...catalog.brands.values()].flatMap(brand => brand.products)
    .filter(product => allowed.has(product.category))

  return <DiscoveryRows titles={titles} links={subcategoryLinks(catalog, categories)} brands={brandLinks(products, catalog)} />
}
