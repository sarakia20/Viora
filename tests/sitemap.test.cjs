const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { test } = require('node:test')
const { resolveSitemap } = require('next/dist/build/webpack/loaders/metadata/resolve-route-data')
const load = require('./helpers/load-typescript.cjs')

function parseSitemap(xml) {
  const command = process.platform === 'win32'
    ? ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', [
      '$ErrorActionPreference = "Stop"',
      '$doc = [System.Xml.XmlDocument]::new()',
      '$doc.LoadXml([Console]::In.ReadToEnd())',
      '$ns = [System.Xml.XmlNamespaceManager]::new($doc.NameTable)',
      '$ns.AddNamespace("s", "http://www.sitemaps.org/schemas/sitemap/0.9")',
      'ConvertTo-Json -Compress -InputObject @($doc.SelectNodes("/s:urlset/s:url/s:loc", $ns) | ForEach-Object InnerText)',
    ].join('; ')]
    : ['python3', '-c', [
      'import json, sys, xml.etree.ElementTree as ET',
      'root = ET.fromstring(sys.stdin.buffer.read())',
      'ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}',
      'print(json.dumps([loc.text for loc in root.findall("s:url/s:loc", ns)]))',
    ].join('\n')]
  const [executable, ...args] = command
  const result = spawnSync(executable, args, { input: xml, encoding: 'utf8' })
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}

test('the full sitemap preserves product URLs and escapes query separators exactly once', async () => {
  const { getAbsoluteUrl } = load('lib/site-url.ts')
  const brokenBrands = ['داتیس', 'اخوان', 'گلسار فارس', 'شودر', 'آوان']
  const brokenBrandSlugs = ['داتیس', 'اخوان', 'گلسار-فارس', 'شودر', 'آوان']
  const products = brokenBrands.map((brand, index) => ({
    slug: 'fixture-' + index, name: brand, brand,
    category: 'fixture-category', subCategory: 'fixture-subcategory',
  }))
  const color = "مشکی & طلایی < > \" '"
  const grade = 'درجه ۲'
  let includeVariants = false
  const sitemap = load('app/sitemap.ts', {
    '@/lib/catalog-data': { readPublishedCatalog: async () => products },
    '@/lib/blog-data': { getBlogSitemapEntries: async () => [] },
    '@/lib/site-url': { getAbsoluteUrl(path) {
      const url = new URL(getAbsoluteUrl(path))
      if (includeVariants && url.pathname === '/product/fixture-0') {
        url.searchParams.set('variant', color)
        url.searchParams.set('size', '2')
      }
      if (includeVariants && url.pathname === '/product/fixture-1') {
        url.searchParams.set('variant', grade)
        url.searchParams.set('size', '3')
      }
      return url.href
    } },
  }).default

  const first = parseSitemap(resolveSitemap(await sitemap()))
  const sinkPath = '/subcategory/undermount-steel-sinks'
  assert.ok(!first.some(url => new URL(url).pathname === sinkPath))
  assert.equal(first.filter((url) => new URL(url).pathname.startsWith('/product/')).length, products.length)
  for (const brand of brokenBrandSlugs) {
    assert.ok(!first.includes(getAbsoluteUrl('/brand/' + encodeURIComponent(brand))))
  }

  products.push({ slug: 'new-&product', name: 'New product', brand: 'Alvand', category: 'fixture-category' })
  products.push({ slug: 'under', name: 'نمونه', category: 'سینک', subCategory: 'استیل زیرکار' })
  includeVariants = true
  const xml = resolveSitemap(await sitemap())
  assert.match(xml, /&amp;subCategory=fixture-subcategory/)
  assert.doesNotMatch(xml, /&amp;amp;/)
  const urls = parseSitemap(xml).map((url) => new URL(url))
  assert.equal(urls.filter(url => url.pathname === sinkPath).length, 1)
  assert.ok(!urls.some(url => url.searchParams.get('subCategory') === 'استیل زیرکار'))
  assert.equal(urls.length, new Set(urls.map((url) => url.href)).size)
  assert.ok(urls.some((url) => url.pathname === '/brand/alvand'))
  assert.ok(urls.some((url) => url.searchParams.get('category') === 'fixture-category'
    && url.searchParams.get('subCategory') === 'fixture-subcategory'))
  assert.deepEqual(urls.filter((url) => url.pathname.startsWith('/product/')).map((url) => url.pathname),
    products.map(({ slug }) => '/product/' + encodeURIComponent(slug)))
  assert.deepEqual(
    urls.filter((url) => url.searchParams.has('variant')).map((url) => [
      url.pathname, url.searchParams.get('variant'), url.searchParams.get('size'),
    ]),
    [['/product/fixture-0', color, '2'], ['/product/fixture-1', grade, '3']]
  )
})
