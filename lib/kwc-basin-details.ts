import type { IProduct } from './db/models/product.model'

// Only the audited MongoDB documents, including unpublished models.
const ids = new Set([
  '6b2bf4cfd91934a1d20b21b6', // kwc-zeus-pull-down
  '6b2bf580d91934a1d20b21b8', // kwc-lino-purification
  '6b2bf977d91934a1d20b21ba', // kwc-zeus-topline
  '6b2bf9ffd91934a1d20b21bc', // kwc-sol-purification
  '6b2bffacd91934a1d20b21be', // kwc-sol-boiler
  '6b2c0178d91934a1d20b21c0', // kwc-zoe-pull-down
  '6b2c01b6d91934a1d20b21c2', // kwc-zoe-purification
  '6b2c030ad91934a1d20b21c4', // kwc-eve-pull-down
  '6b2c12f2d91934a1d20b21c8', // kwc-curve-pull-out
  '6b2c1351d91934a1d20b21ca', // kwc-rita-topline
  '6b2c1390d91934a1d20b21cc', // kwc-rita-pull-out
  '6b2c13e0d91934a1d20b21ce', // kwc-ava-pull-out
  '6b2c1414d91934a1d20b21d0', // kwc-ava-topline
  '6b2c14a4d91934a1d20b21d2', // kwc-verona-topline
  '6b2c14fed91934a1d20b21d4', // kwc-verona-pull-down
  '6b2c152ad91934a1d20b21d6', // kwc-seen-pull-down
  '6b2c1569d91934a1d20b21d8', // kwc-inox-pull-down
  '6b2c1666d91934a1d20b21da', // kwc-verona-toilet
  '6b2c1b15d91934a1d20b21df', // kwc-ava-tall-basin
  '6b2c1f90d91934a1d20b21e1', // kwc-verona-bath
  '6b2cbdc3d91934a1d20b21e3', // kwc-rita-bath
  '6b2cc0c3d91934a1d20b21e7', // kwc-rita-cold-water-toilet
  '6b2ccb5fd91934a1d20b21e9', // kwc-classic-basin
  '6b2ccbfcd91934a1d20b21eb', // kwc-classic-bath
  '6b2ccff1d91934a1d20b21ed', // kwc-domo-2-toilet
  '6b2cd48cd91934a1d20b21f1', // kwc-classic-toilet
  '6b2cd6a6d91934a1d20b21f7', // kwc-metis-tall-basin
  '6b2ce322d91934a1d20b2203', // kwc-metis-basin
  '6b2ce72ed91934a1d20b2209', // kwc-metis-bath
  '6b2ce939d91934a1d20b220e', // kwc-metis-toilet
  '6b2cea8cd91934a1d20b2210', // kwc-quatro-basin
  '6b2d3212d91934a1d20b2220', // kwc-quatro-bath
  '6b2d3a39d91934a1d20b222e', // kwc-quatro-toilet
  '6b2d3c99d91934a1d20b2230', // kwc-erato-basin
  '6b2d3d3fd91934a1d20b2232', // kwc-erato-tall-basin
  '6b2d3de8d91934a1d20b2234', // kwc-erato-bath
  '6b2d3e72d91934a1d20b2236', // kwc-erato-toilet
  '6b2d3f15d91934a1d20b2238', // kwc-maya-basin
  '6b2d40d2d91934a1d20b2240', // kwc-maya-bath
  '6b2d4957d91934a1d20b2242', // kwc-maya-toilet
  '6b30cb4bed7117a2f496c61f', // chini-kord-arian-wall-hung-basin
  '6b30cbd9ed7117a2f496c620', // chini-kord-alpen-wall-hung-basin
  '6b30cc6bed7117a2f496c621', // chini-kord-avina-wall-hung-basin
  '6b30cf9fed7117a2f496c622', // chini-kord-veronia-wall-hung-basin
  '6b30d02eed7117a2f496c623', // chini-kord-victoria-wall-hung-basin
  '6b30d111ed7117a2f496c624', // chini-kord-adonis-80-inset-washbasin
  '6b312b18ed7117a2f496c625', // chini-kord-azalia-countertop-basin
  '6b312daeed7117a2f496c626', // chini-kord-alpen-countertop-basin
  '6b312e8bed7117a2f496c627', // kwc-zeus-basin
  '6b312f80ed7117a2f496c628', // kwc-zeus-bath
  '6b312fc0ed7117a2f496c629', // chini-kord-orchid-countertop-basin
  '6b31307bed7117a2f496c62a', // kwc-zeus-toilet
  '6b31323bed7117a2f496c62b', // kwc-zoe-bath
  '6b31326aed7117a2f496c62c', // chini-kord-papital-countertop-basin
  '6b313367ed7117a2f496c62d', // chini-kord-tulip-countertop-basin
  '6b3133c2ed7117a2f496c62e', // chini-kord-cactus-countertop-basin
  '6b3133f6ed7117a2f496c62f', // chini-kord-concept-countertop-basin
  '6b31345ced7117a2f496c630', // chini-kord-veronia-countertop-basin
  '6b313495ed7117a2f496c631', // kwc-zoe-toilet
  '6b31355aed7117a2f496c632', // chini-kord-victoria-countertop-basin
  '6b31359aed7117a2f496c633', // chini-kord-violet-countertop-basin
  '6b313689ed7117a2f496c634', // chini-kord-valeria-undermount-basin
  '6b3136a5ed7117a2f496c635', // kwc-ava-basin
  '6b313799ed7117a2f496c636', // chini-kord-magnolia-60-countertop-basin
  '6b3138caed7117a2f496c637', // kwc-verona-basin
  '6b31390bed7117a2f496c638', // kwc-rita-basin
  '6b31398eed7117a2f496c639', // kwc-verona-tall-basin
  '6b3139caed7117a2f496c63a', // kwc-ava-bath
  '6b313acbed7117a2f496c63b', // kwc-ava-shower
  '6b3141f6ed7117a2f496c63c', // kwc-rita-tall-basin
  '6b3142b5ed7117a2f496c63d', // kwc-rita-toilet
  '6b3142e3ed7117a2f496c63e', // kwc-domo-2-basin
  '6b31438aed7117a2f496c63f', // kwc-exmart-basin
  '6b3143abed7117a2f496c640', // kwc-domo-2-tall-basin
  '6b314427ed7117a2f496c641', // kwc-domo-2-bath
  '6b314485ed7117a2f496c642', // kwc-exmart-bath
  '6b3144caed7117a2f496c643', // kwc-exmart-toilet
  '6b314514ed7117a2f496c644', // kwc-classic-tall-basin
])

export function isAuditedProduct(product: Pick<IProduct, '_id'>) {
  return ids.has(String(product._id))
}

const technical = /کارتریج|بدنه|جنس|آلیاژ|زاماک|آبفشان|آب‌?دهی|لیتر|گارانتی|دایورتور|سرریز|ابعاد|طول|ارتفاع|عمق|عرض:|سایز|نصب|پانچ|کاسه|پوشش|لعاب|اهرم|علم|سردوش|شلنگ|شیلنگ|پاشش|دستگیره|خروجی|تصفیه|بویلر|آب جوش|فیلتر|LED|چراغ|آب سرد|سوپاپ|شیرآلات دیواری|پایه بلند|پایه کوتاه|دیواری|زیرسنگی|روکابینتی/

export function technicalFeatures(values?: string[]) {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of Array.isArray(values) ? values : []) {
    if (typeof value !== 'string') continue
    const text = value.replace(/^[\s•✓-]+/, '').replace(/\s+/g, ' ').trim()
    if (text.length > 85 || !technical.test(text) || /خرید|قیمت|هماهنگی|<|>/.test(text)) continue
    const key = text.replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776))
      .replace(/[\s‌:،,.]/g, '').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(text)
    if (result.length === 7) break
  }
  return result
}

type Spec = { key?: string; name?: string; value?: string }

export function technicalRows(product: IProduct & { specs?: Spec[] }): string[][] {
  if (!isAuditedProduct(product) || !Array.isArray(product.specs)) return []
  const rows = new Map<string, string>()
  for (const spec of product.specs) {
    const label = [spec?.key, spec?.name].find(s => typeof s === 'string' && s.trim())?.trim()
    const value = typeof spec?.value === 'string' && spec.value.trim()
    if (label && label !== 'برند' && value) rows.set(label, value)
  }
  return Array.from(rows)
}
