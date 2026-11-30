const assert = require('node:assert/strict')
const test = require('node:test')
const load = require('./helpers/load-typescript.cjs')

const { cleanProductSelectionParams, getLegacySelectionHref, getProductOptions, updateProductVariantUrl } =
  load('lib/product-selection-url.ts')

test('legacy color and size links preserve the other selection and omit empty or sentinel options', () => {
  assert.equal(getLegacySelectionHref('smoked steel'), '?color=smoked+steel')
  assert.equal(getLegacySelectionHref(undefined, '60'), '?size=60')
  assert.equal(getLegacySelectionHref('white', '60'), '?color=white&size=60')
  assert.equal(getLegacySelectionHref('white', 'undefined'), '?color=white')
  assert.equal(getLegacySelectionHref('undefined', '60'), '?size=60')
  assert.deepEqual(getProductOptions(['', '   ', 'undefined', 'NULL', '60', 'white']), ['60', 'white'])
})

test('removes only inert selectors and preserves order, repeated values, and valid selections', () => {
  const input = new URLSearchParams('grade=2&size=undefined&utm_source=a&color=&size=60&utm_source=b&other=undefined')
  const clean = cleanProductSelectionParams(input)
  assert.equal(clean.toString(), 'grade=2&utm_source=a&size=60&utm_source=b&other=undefined')
  assert.equal(cleanProductSelectionParams(clean), undefined)
  assert.equal(cleanProductSelectionParams(new URLSearchParams('color=white&grade=invalid')), undefined)
})

test('changing a variant removes stale selectors and keeps a valid size and unrelated query', () => {
  const url = new URL('https://viora-store.ir/product/example?color=white&grade=undefined&size=bad&ref=campaign#details')
  updateProductVariantUrl(url, { key: 'grade', value: '2' }, 'bad', ['60', '80'])
  assert.equal(url.search, '?ref=campaign&grade=2')
  assert.equal(url.hash, '#details')
  updateProductVariantUrl(url, { key: 'color', value: 'black' }, '60', ['60', '80'])
  assert.equal(url.searchParams.get('color'), 'black')
  assert.equal(url.searchParams.get('size'), '60')
  assert.equal(url.searchParams.get('grade'), null)
})

test('product middleware combines locale and empty selector normalization into one 308', () => {
  const middleware = load('middleware.ts', {
    'next-intl/middleware': () => () => ({ type: 'public' }),
    'next-auth': () => ({ auth: () => () => ({ type: 'private' }) }),
    'next/server': { NextResponse: { redirect: (url, status) => ({ url, status }) } },
    './i18n/routing': { routing: {} },
  }).default
  const call = path => {
    const nextUrl = new URL(path, 'https://viora-store.ir')
    nextUrl.clone = () => new URL(nextUrl)
    return middleware({ nextUrl }, {})
  }
  const normalized = call('/fa/product/6507?color=&size=undefined&ref=a&ref=b')
  assert.equal(normalized.status, 308)
  assert.equal(normalized.url.pathname + normalized.url.search, '/product/6507?ref=a&ref=b')
  assert.deepEqual(call(normalized.url), { type: 'public' })
  assert.deepEqual(call('/sign-in?callbackUrl=%2Fcheckout'), { type: 'public' })
})
