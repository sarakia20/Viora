const assert = require('node:assert/strict')
const { test } = require('node:test')
const { mkdtemp, writeFile, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { spawnSync } = require('node:child_process')
const { MongoClient } = require('mongodb')
const load = require('./helpers/load-typescript.cjs')
const article = { ...require('../content/articles/toilet-grade-comparison.json'), status: 'draft' }

test('article validation reports every missing publication field by name', () => {
  const { articleInput } = load('lib/blog.ts')
  const { formatArticleIssue } = load('lib/article-validation.ts')
  const { productSlugs, ...fields } = article
  const result = articleInput.safeParse({ ...fields, productIds: [], status: 'published',
    body: '', summary: '', image: '' })
  assert.equal(result.success, false)
  assert.deepEqual(result.error.issues.map(issue => issue.path[0]), ['body', 'summary', 'image'])
  const labels = result.error.issues.map(formatArticleIssue)
  assert.match(labels[0], /متن مقاله/)
  assert.match(labels[1], /خلاصه/)
  assert.match(labels[2], /تصویر شاخص/)
})

const port = process.env.CATALOG_TEST_MONGO_PORT
test('JSON import preflights a batch, never rewrites an existing slug, and requires explicit publication', { skip: !port }, async () => {
  assert.match(port, /^\d{1,5}$/)
  const uri = 'mongodb://127.0.0.1:' + port + '/viora_article_test_' + process.pid + '_' + Date.now()
  const directory = await mkdtemp(join(tmpdir(), 'viora-articles-'))
  const mongo = new MongoClient(uri, { serverSelectionTimeoutMS: 3000 })
  try {
    await mongo.connect()
    const db = mongo.db()
    await db.collection('products').insertMany(article.productSlugs.map(slug =>
      ({ slug, name: slug, isPublished: true, category: 'توالت فرنگی', brand: 'مروارید' })))
    const importJson = async (json, ...flags) => {
      const file = join(directory, 'articles.json')
      await writeFile(file, JSON.stringify(json))
      const run = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/import-articles.ts', file, ...flags], {
        encoding: 'utf8', env: { ...process.env, ARTICLE_IMPORT_MONGODB_URI: uri },
      })
      return { status: run.status, output: run.stdout + run.stderr }
    }
    const dryRun = await importJson(article)
    assert.equal(dryRun.status, 0, dryRun.output)
    assert.match(dryRun.output, /would-create toilet-grade-comparison/)
    assert.equal(await db.listCollections({ name: 'articles' }).hasNext(), false)

    const duplicate = await importJson([article, article], '--apply')
    assert.equal(duplicate.status, 1)
    assert.match(duplicate.output, /نامک تکراری/)
    const unknown = await importJson([article, { ...article, slug: 'missing-reference', productSlugs: ['not-found'] }], '--apply')
    assert.equal(unknown.status, 1)
    assert.match(unknown.output, /not-found/)
    assert.equal(await db.collection('articles').countDocuments(), 0)

    const published = { ...article, slug: 'publication-test', status: 'published' }
    const gated = await importJson([article, published], '--apply')
    assert.equal(gated.status, 1)
    assert.match(gated.output, /--allow-publish/)
    assert.equal(await db.collection('articles').countDocuments(), 0)
    const created = await importJson([article, published], '--apply', '--allow-publish')
    assert.equal(created.status, 0, created.output)

    const initial = await db.collection('articles').findOne({ slug: article.slug })
    const live = await db.collection('articles').findOne({ slug: published.slug })
    assert.equal(initial.status, 'draft')
    assert.equal(initial.publishedAt, undefined)
    assert.equal(initial.productIds.length, article.productSlugs.length)
    assert.equal(live.status, 'published')
    assert.ok(live.publishedAt instanceof Date)
    assert.equal(live.publicUpdatedAt.getTime(), live.publishedAt.getTime())

    const retry = await importJson({ ...article, title: 'نباید ذخیره شود' }, '--apply')
    assert.equal(retry.status, 0, retry.output)
    assert.match(retry.output, /skip-existing/)
    assert.deepEqual(await db.collection('articles').findOne({ slug: article.slug }), initial)
  } finally {
    try { await mongo.db().dropDatabase() } finally { await mongo.close() }
    await rm(directory, { recursive: true, force: true })
  }
})
