import { splitStock } from './basin'
import mongoose, { ClientSession } from 'mongoose'
import Product from './db/models/product.model'
import type { OrderItem } from '@/types'

// Only orders with directional inventory need a transaction on gateway callbacks.
export async function withBasinPayment<T>(
  items: OrderItem[], markPaid: (session?: ClientSession) => Promise<T>
): Promise<T> {
  const directional = items?.filter(item => item.basinSide)
  if (!directional?.length) return markPaid()
  return mongoose.connection.transaction(async session => {
    const paid = await markPaid(session)
    if (!paid) return paid
    for (const item of directional) {
      const product = await Product.findById(item.product).session(session)
      const key = item.basinSide === 'right' ? 'rightStock' : 'leftStock'
      if (!product || product.category !== 'سینک') throw new Error('Sink unavailable')
      const variant = product.variants?.find(entry => entry.color === item.color)
      if (splitStock(product)) {
        const available = product[key] ?? 0
        if (available < item.quantity) throw new Error('Insufficient basin stock')
        product[key] = available - item.quantity
        product.countInStock = (product.rightStock ?? 0) + (product.leftStock ?? 0)
      } else if (!variant || variant.usesProductStock) {
        if (product.countInStock < item.quantity) throw new Error('Insufficient shared stock')
        product.countInStock -= item.quantity
      }
      if (variant && !variant.usesProductStock) {
        if (variant.countInStock == null || variant.countInStock < item.quantity)
          throw new Error('Insufficient variant stock')
        variant.countInStock -= item.quantity
      }
      await product.save({ session, validateModifiedOnly: true })
    }
    return paid
  })
}
