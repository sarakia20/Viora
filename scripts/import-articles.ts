import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import mongoose from 'mongoose'
import { z } from 'zod'
import { articleFields, articleInput, type ArticleInput } from '@/lib/blog'
import { getArticleOptions } from '@/lib/blog-links'
import { applyArticleData } from '@/lib/article-publication'
import { formatArticleIssue, getUnavailableArticleLinks } from '@/lib/article-validation'
import { connectToDatabase } from '@/lib/db'
import Article from '@/lib/db/models/article.model'

const row = articleFields.omit({ productIds: true }).extend({
  productSlugs: z.array(z.string().trim().min(1).max(500)).max(20),
}).strict()

function argumentsFor(args: string[]) {
  const [file, ...flags] = args
  const allowed = new Set(['--dry-run', '--apply', '--allow-publish'])
  if (!file || file.startsWith('--') || flags.some(flag => !allowed.has(flag))
    || new Set(flags).size !== flags.length
    || (flags.includes('--dry-run') && flags.includes('--apply'))
    || (flags.includes('--allow-publish') && !flags.includes('--apply'))) {
    throw Error('Usage: npm run articles:import -- file.json [--dry-run | --apply [--allow-publish]]')
  }
  return { file, apply: flags.includes('--apply'), publish: flags.includes('--allow-publish') }
}

async function run() {
  const { file, apply, publish } = argumentsFor(process.argv.slice(2))
  const uri = process.env.ARTICLE_IMPORT_MONGODB_URI
  if (!uri) throw Error('Set ARTICLE_IMPORT_MONGODB_URI explicitly for the target database.')

  const payload: unknown = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
  const entries = Array.isArray(payload) ? payload : [payload]
  if (!entries.length) throw Error('The JSON array must contain at least one article.')

  const errors: string[] = []
  const candidates: { number: number; slug: string; productSlugs: string[]; data: ArticleInput }[] = []
  const seen = new Set<string>()
  for (const [index, raw] of entries.entries()) {
    const number = index + 1
    const input = row.safeParse(raw)
    if (!input.success) {
      errors.push(...input.error.issues.map(issue => `#${number} ${formatArticleIssue(issue)}`))
      continue
    }
    const { productSlugs, ...fields } = input.data
    const parsed = articleInput.safeParse({ ...fields, productIds: [] })
    if (!parsed.success) {
      errors.push(...parsed.error.issues.map(issue => `#${number} ${formatArticleIssue(issue)}`))
      continue
    }
    const data = parsed.data
    if (seen.has(data.slug)) errors.push(`#${number} نامک تکراری در فایل: ${data.slug}`)
    seen.add(data.slug)
    if (data.image.startsWith('/images/')) {
      const file = await stat(resolve('public', '.' + data.image)).catch(() => undefined)
      if (!file?.isFile()) errors.push(`#${number} تصویر شاخص: فایل محلی موجود نیست (${data.image})`)
    }
    candidates.push({ number, slug: data.slug, data, productSlugs })
  }
  if (errors.length) throw Error(errors.join('\n'))

  mongoose.set('autoCreate', false)
  mongoose.set('autoIndex', false)
  await connectToDatabase(uri)
  const existing = new Set((await Article.find({ slug: { $in: [...seen] } })
    .select('slug -_id').lean()).map(({ slug }) => slug))
  const pending = candidates.filter(({ slug }) => !existing.has(slug))
  const options = pending.some(({ data, productSlugs }) =>
    productSlugs.length || data.categoryPaths.length || data.brandPaths.length)
    ? await getArticleOptions() : { products: [], categories: [], brands: [] }
  const products = new Map<string, string[]>()
  for (const { slug, id } of options.products) products.set(slug, [...(products.get(slug) ?? []), id])
  for (const { number, data, productSlugs } of pending) {
    for (const slug of new Set(productSlugs)) {
      const matches = products.get(slug)
      if (matches?.length === 1) data.productIds.push(matches[0])
      else errors.push(`#${number} نامک محصول مرتبط «${slug}»: ${matches ? 'بیش از یک محصول منتشرشده دارد.' : 'محصول منتشرشده پیدا نشد.'}`)
    }
    errors.push(...getUnavailableArticleLinks(data, options).map(message => `#${number} ${message}`))
    if (apply && data.status === 'published' && !publish) {
      errors.push(`#${number} وضعیت انتشار: برای ورود مقالهٔ منتشرشده --allow-publish لازم است.`)
    }
  }
  if (errors.length) throw Error(errors.join('\n'))

  for (const { slug } of candidates) {
    console.log(existing.has(slug) ? `skip-existing ${slug}`
      : `${apply ? 'ready' : 'would-create'} ${slug}`)
  }
  if (!apply || !pending.length) return

  // Keep the unique slug index active even with Mongoose auto-indexing disabled.
  await Article.createIndexes()
  for (const { slug, data } of pending) {
    const article = new Article()
    applyArticleData(article, data)
    try {
      await article.save()
      console.log(`created ${slug} (${data.status})`)
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 11000
        && await Article.exists({ slug })) {
        console.log(`skip-existing ${slug}`)
        continue
      }
      throw error
    }
  }
}

run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Article import failed.')
  process.exitCode = 1
}).finally(() => mongoose.disconnect())
