import { randomUUID } from 'node:crypto'
import { Types } from 'mongoose'
import Order, { IOrder } from './db/models/order.model'
import Product, { IProduct } from './db/models/product.model'
import { matchesOption, hasDrainOptions } from './linear-drain'
import { splitStock } from './basin'

type Line = NonNullable<IProduct['allocations']>[number]['lines'][number]
type Phase = 'hold' | 'apply' | 'release' | 'clean'
const minute = 60_000
const durable = { writeConcern: { w: 1, j: true } } as const
const insufficient = () => new Error('موجودی کالا یا مدل انتخابی کافی نیست')
function subtract(value: unknown, n: number) {
  const count = Number(value)
  if (!Number.isSafeInteger(count) || count < n || !Number.isSafeInteger(n) || n < 1)
    throw insufficient()
  return count - n
}

// Work on a private snapshot. A variant may consume both a side and a model.
function consume(p: IProduct, lines: Line[]) {
  const combined = hasDrainOptions(p)
  for (const { quantity, color, size, basinSide } of lines) {
    const variant = p.variants?.find(v => matchesOption(combined, v, color, size))
    if (combined && (!variant || variant.usesProductStock)) throw insufficient()
    if (p.variants?.length && !variant) throw insufficient()
    const own = variant && !variant.usesProductStock
    if (splitStock(p)) {
      if (!basinSide) throw insufficient()
      const key = basinSide === 'left' ? 'leftStock' : 'rightStock'
      p[key] = subtract(p[key], quantity)
      p.countInStock = (p.leftStock ?? 0) + (p.rightStock ?? 0)
    } else if (!own) {
      p.countInStock = subtract(p.countInStock ?? Reflect.get(p, 'stock'), quantity)
    }
    if (variant && own) variant.countInStock = subtract(variant.countInStock ?? Reflect.get(variant, 'stock'), quantity)
  }
  if (combined)
    p.countInStock = p.variants?.reduce((sum, row) => sum + (row.countInStock ?? 0), 0) ?? 0
}

function groups(order: IOrder) {
  const map = new Map<string, Line[]>()
  for (const item of order.items) {
    const id = String(item.product)
    const lines = map.get(id) ?? []
    lines.push({ quantity: item.quantity, color: item.color, ...(item.size ? { size: item.size } : {}), basinSide: item.basinSide })
    map.set(id, lines)
  }
  if (!map.size) throw insufficient()
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b))
}

// Read product BEFORE checking the order fence. Even an empty release advances
// the revision so a paused worker cannot put a stale hold back after cancellation.
async function mutate(order: IOrder, id: string, lines: Line[], phase: Phase) {
  const key = String(order._id)
  for (let attempt = 0; attempt < 30; attempt++) {
    const p = await Product.findById(id).select('+allocations').lean() as unknown as IProduct
    if (!p) {
      if (phase === 'release' || phase === 'clean') return
      throw insufficient()
    }
    const fence = await Order.exists({ _id: order._id, inventoryToken: order.inventoryToken,
      inventoryState: order.inventoryState, isPaid: order.isPaid })
    if (!fence) throw new Error('Inventory operation superseded')
    const records = p.allocations ?? []
    const current = records.find(r => r.order === key)
    const next = records.filter(r => r.order !== key)
    const fields: Record<string, unknown> = { allocations: next }
    if (phase === 'hold') {
      if (current) return
      if (!p.isPublished && !order.isPaid) throw insufficient()
      for (const record of next) if (!record.applied) consume(p, record.lines)
      consume(p, lines)
      next.push({ order: key, applied: false, lines })
    } else if (phase === 'apply') {
      if (current?.applied) return
      if (!current) throw new Error('Missing product reservation')
      consume(p, current.lines)
      next.push({ ...current, applied: true })
      if (p.countInStock != null) fields.countInStock = p.countInStock
      if (splitStock(p)) Object.assign(fields, { leftStock: p.leftStock, rightStock: p.rightStock })
      if (p.variants?.length) fields.variants = p.variants
    } else if (phase === 'clean' && !current) return

    const result = await Product.collection.updateOne({
      _id: new Types.ObjectId(id), inventoryVersion: p.inventoryVersion ?? { $exists: false },
    }, { $inc: { inventoryVersion: 1 }, $set: fields, $currentDate: { updatedAt: true } }, durable)
    if (result.matchedCount) return
  }
  throw new Error('Inventory busy')
}

async function run(order: IOrder, phase: Phase) {
  for (const [id, lines] of groups(order)) await mutate(order, id, lines, phase)
}

export async function release(id: string, token: string, expired = false) {
  const order = await Order.findOneAndUpdate({
    _id: id, isPaid: false, inventoryToken: token,
    verificationDue: null,
    $or: [
      { inventoryState: 'releasing' },
      { inventoryState: { $in: ['reserving', 'held'] }, paymentAuthority: null,
        'paymentResult.id': null },
    ],
    ...(expired ? { inventoryExpires: { $lte: new Date() } } : {}),
  }, { $set: { inventoryState: 'releasing', inventoryRetry: new Date() } }, { new: true, ...durable })
  if (!order) return
  await run(order, 'release')
  await Order.updateOne({ _id: id, isPaid: false, inventoryState: 'releasing', inventoryToken: token },
    { $set: { inventoryState: 'released' }, $unset: { inventoryRetry: 1, inventoryExpires: 1 } }, durable)
}

export async function reserve(id: string) {
  const initial = await Order.findById(id)
  if (!initial || initial.isPaid || initial.verificationDue) throw new Error('Payment requires reconciliation')
  if (initial.inventoryState === 'held' && Number(initial.inventoryExpires) > Date.now() + minute)
    return initial.inventoryToken!
  if (initial.inventoryToken && Number(initial.inventoryExpires) <= Date.now())
    await release(id, initial.inventoryToken, true)
  const token = randomUUID()
  const order = await Order.findOneAndUpdate({
    _id: id, isPaid: false, verificationDue: null, inventoryState: { $in: [null, 'released'] },
  }, { $set: { inventoryState: 'reserving', inventoryToken: token,
    inventoryExpires: new Date(Date.now() + 2 * minute) } }, { new: true, ...durable })
  if (!order) throw new Error('Reservation already in progress')
  try {
    await run(order, 'hold')
    const result = await Order.updateOne({ _id: id, isPaid: false, inventoryToken: token,
      inventoryState: 'reserving', inventoryExpires: { $gt: new Date() } },
    { $set: { inventoryState: 'held', inventoryExpires: new Date(Date.now() + 30 * minute) } }, durable)
    if (!result.matchedCount) throw new Error('Reservation expired')
    return token
  } catch (error) {
    await release(id, token)
    throw error
  }
}

export async function settle(id: string) {
  let order = await Order.findById(id)
  if (!order?.isPaid) return
  if (order.inventoryState === 'settling') {
    // Includes legacy and late callbacks. Acquire every hold before debiting any.
    await run(order, 'hold')
    await run(order, 'apply')
    order = await Order.findOneAndUpdate({ _id: id, isPaid: true, inventoryState: 'settling' },
      { $set: { inventoryState: 'done', inventoryCleanup: true }, $unset: { inventoryExpires: 1 } },
      { new: true, ...durable })
  }
  if (order?.inventoryState === 'done' && order.inventoryCleanup) {
    await run(order, 'clean')
    await Order.updateOne({ _id: id, inventoryState: 'done' },
      { $unset: { inventoryCleanup: 1, inventoryRetry: 1 } }, durable)
  }
}

export function paidFields() {
  return { isPaid: true, paidAt: new Date(), inventoryState: 'settling',
    inventoryToken: randomUUID(), inventoryRetry: new Date() }
}

export async function recoverInventory() {
  const now = new Date()
  const batch = await Order.find({ $or: [
    { isPaid: false, inventoryState: { $in: ['held', 'reserving'] },
      paymentAuthority: null, 'paymentResult.id': null, verificationDue: null, inventoryExpires: { $lte: now } },
    { inventoryRetry: { $lte: now } },
  ] }).sort({ inventoryRetry: 1, inventoryExpires: 1 }).limit(50)
  for (const order of batch) {
    const id = String(order._id)
    try {
      if (order.isPaid) await settle(id)
      else await release(id, order.inventoryToken!, order.inventoryState !== 'releasing')
    } catch {
      await Order.updateOne({ _id: id, inventoryState: order.inventoryState, inventoryToken: order.inventoryToken },
        { $set: { inventoryRetry: new Date(Date.now() + minute) } })
      console.error('[inventory] retry required', { id })
    }
  }
}
