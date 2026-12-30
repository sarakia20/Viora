const assert = require('node:assert/strict')
const test = require('node:test')
const load = require('./helpers/load-typescript.cjs')
const { faucetCategory, faucetGroups } = load('lib/faucet-catalog.ts')
const { catalogSubcategoryFilter, matchesCatalogSubcategory } = load('lib/catalog-landings.ts')

test('faucet groups cover their stored subcategories without overlapping', () => {
  const [surface, concealed] = faucetGroups
  for (const group of faucetGroups) {
    const other = group === surface ? concealed : surface
    for (const subCategory of [...group.children, ...(group.legacy ? [group.legacy] : [])]) {
      const product = { category: faucetCategory, subCategory }
      assert.equal(matchesCatalogSubcategory(product, group.all), true)
      assert.equal(matchesCatalogSubcategory(product, other.all), false)
      assert.equal(matchesCatalogSubcategory({ ...product, category: 'فلاش تانک' }, group.all), false)
    }
  }
  assert.equal(matchesCatalogSubcategory({ category: faucetCategory }, surface.all), false)
  assert.deepEqual(catalogSubcategoryFilter(concealed.all), {
    $and: [{ category: faucetCategory, subCategory: { $in: [...concealed.children, concealed.legacy] } }],
  })
  assert.deepEqual(catalogSubcategoryFilter(concealed.legacy), { subCategory: concealed.legacy })
  assert.deepEqual(catalogSubcategoryFilter(surface.children[0]), { subCategory: surface.children[0] })
})

const mongoose = require('mongoose')
const port = process.env.CATALOG_TEST_MONGO_PORT

test('direct MongoDB inserts activate the exact customer-facing faucet selections', { skip: !port }, async () => {
  assert.match(port, /^\d{1,5}$/)
  const database = `viora_faucet_test_${process.pid}_${Date.now()}`
  const mocks = {
    '@/lib/data': { products: [] },
    '@/lib/db': { connectToDatabase: async () => {} },
    'next/cache': { revalidatePath() {} },
    'next-intl/server': { getTranslations: async () => (key) => key },
    '@/components/shared/pagination': () => null,
    '@/components/shared/product/product-card': () => null,
    '@/components/shared/product/product-sort-selector': () => null,
    '@/components/shared/product/rating': () => null,
    '@/components/shared/collapsible-on-mobile': () => null,
    '@/components/shared/search-sidebar': () => null,
    '@/components/shared/mobile-search-controls': () => null,
    '../auth-guard': { requireAdmin: async () => {} },
    './setting.actions': { getSetting: async () => ({ common: { pageSize: 30 } }) },
  }
  const cache = new Map()
  const source = (path) => load(path, mocks, { URLSearchParams }, cache)
  const product = (slug, subCategory, fields = {}) => ({
    slug, name: slug, category: 'شیرآلات', subCategory, isPublished: true,
    brand: 'sample', description: 'sample product', price: 100, listPrice: 100,
    countInStock: 0, images: ['/sample.webp'], avgRating: 0, numReviews: 0, ...fields,
  })
  const surface = ['شیر آشپزخانه', 'شیر روشویی', 'شیر توالت', 'شیر حمام', 'ست شیرآلات', 'علم دوش']
  const concealed = ['شیر روشویی توکار', 'شیر توالت توکار', 'شیر حمام توکار', 'ست شیرآلات توکار', 'ست دوش توکار']

  await mongoose.connect(`mongodb://127.0.0.1:${port}/${database}`, { serverSelectionTimeoutMS: 3000 })
  try {
    const Product = source('lib/db/models/product.model.ts').default
    const { getFaucetMenuGroups } = source('lib/catalog-data.ts')
    const actions = source('lib/actions/product.actions.ts')
    const { catalogSort } = source('lib/catalog-order.ts')
    const sitemap = source('app/sitemap.ts').default
    const search = source('app/[locale]/(root)/search/page.tsx')
    function* elements(node) {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) {
        for (const child of node) yield* elements(child)
      } else if (node.props) {
        yield node
        yield* elements(node.props.children)
      }
    }
    const list = async (subCategory = 'all') => {
      const result = await actions.getAllProducts({
        query: 'all', category: 'شیرآلات', subCategory, tag: 'all', page: 1, limit: 30, sort: catalogSort,
      })
      return result.products.map(({ slug }) => slug)
    }
    const xmlUrl = (url) => url.replaceAll('&', '&amp;')
    const selection = (subCategory) => new URLSearchParams({ category: 'شیرآلات', subCategory }).toString()
    await Product.collection.insertMany([
      product('without-subcategory', undefined),
      product('draft', concealed[0], { isPublished: false }),
      product('other-category', surface[0], { category: 'فلاش تانک' }),
    ])
    assert.deepEqual(await getFaucetMenuGroups(), [])
    assert.deepEqual(await list(), ['without-subcategory'])

    const surfaceSlugs = []
    const concealedSlugs = []
    for (const [index, label] of [...surface, ...concealed].entries()) {
      const isSurface = index < surface.length
      const isNewShower = label === 'علم دوش' || label === 'ست دوش توکار'
      const searchProps = { searchParams: Promise.resolve({ category: 'شیرآلات', subCategory: label }) }
      const slug = `faucet-${index}`
      const before = await getFaucetMenuGroups()
      assert.ok(!before.some(({ children }) => children.includes(label)))
      assert.deepEqual(await list(label), [])
      if (label !== surface[0]) {
        assert.ok(!(await sitemap()).some(({ url }) => url.includes(xmlUrl(selection(label)))))
      }

      if (isNewShower) {
        assert.equal((await search.generateMetadata(searchProps)).robots.index, false)
        const emptyPage = [...elements(await search.default(searchProps))]
        const filters = emptyPage.filter(({ props }) => Array.isArray(props.faucetFilters))
        assert.equal(filters.length, 2)
        assert.ok(filters.every(({ props }) => !props.faucetFilters.includes(label)))
      }

      await Product.collection.insertOne(product(slug, label))
      ;(isSurface ? surfaceSlugs : concealedSlugs).push(slug)
      const after = await getFaucetMenuGroups()
      assert.deepEqual(after.map(({ children }) => children), isSurface
        ? [surface.slice(0, index + 1)]
        : [surface, concealed.slice(0, index - surface.length + 1)])
      assert.deepEqual(await list(label), [slug])
      if (isNewShower) {
        const metadata = await search.generateMetadata(searchProps)
        const canonical = 'https://viora-store.ir/search?' + selection(label)
        assert.equal(metadata.robots.index, true)
        assert.ok(metadata.title.absolute.includes(label))
        assert.ok(metadata.description.includes(label))
        assert.equal(metadata.alternates.canonical, canonical)
        assert.ok((await sitemap()).some(({ url }) => url === xmlUrl(canonical)))
        const page = [...elements(await search.default(searchProps))]
        const script = page.find(({ type, props }) => type === 'script' && props.type === 'application/ld+json')
        const breadcrumb = JSON.parse(script.props.dangerouslySetInnerHTML.__html)
        assert.deepEqual(breadcrumb.itemListElement.map(({ name }) => name), ['خانه', 'شیرآلات', label])
        assert.equal(breadcrumb.itemListElement.at(-1).item, canonical)
        const filters = page.filter(({ props }) => Array.isArray(props.faucetFilters))
        assert.equal(filters.length, 2)
        assert.ok(filters.every(({ props }) => props.faucetFilters.includes(label)))
      }
      assert.deepEqual(await list('همه شیرآلات روکار'), surfaceSlugs)
      assert.deepEqual(await list('همه شیرآلات توکار'), concealedSlugs)
      assert.deepEqual(await list(), ['without-subcategory', ...surfaceSlugs, ...concealedSlugs])
    }

    await Product.collection.insertOne(product('legacy-concealed', 'شیرآلات توکار'))
    assert.deepEqual(await list('شیرآلات توکار'), ['legacy-concealed'])
    assert.deepEqual(await list('همه شیرآلات توکار'), [...concealedSlugs, 'legacy-concealed'])
    assert.deepEqual(await list(), ['without-subcategory', ...surfaceSlugs, ...concealedSlugs, 'legacy-concealed'])
    assert.deepEqual((await getFaucetMenuGroups()).map(({ children }) => children), [surface, concealed])
    const populatedSitemap = (await sitemap()).map(({ url }) => url)
    assert.ok(populatedSitemap.some(url => url.endsWith('/subcategory/kitchen-faucets')))
    assert.ok(populatedSitemap.some(url => url.includes(xmlUrl(selection(concealed[0])))))
    assert.ok(!populatedSitemap.some(url => url.includes(xmlUrl(selection('همه شیرآلات توکار')))))
  } finally {
    await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  }
})
