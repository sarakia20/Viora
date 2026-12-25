const mongoose = require('mongoose')
const load = require('./load-typescript.cjs')

async function main() {
  const [uri,pid,phase,id] = process.argv.slice(2)
  if (!/^mongodb:\/\/127\.0\.0\.1:\d+\/test_[a-f0-9]{32}$/.test(uri)) throw Error('Expected isolated test server')
  const db = await mongoose.createConnection(uri,{directConnection:true}).asPromise()
  if ((await db.db.admin().command({serverStatus:1})).pid !== Number(pid)) throw Error('Wrong server')
  const Order = db.model('Order',load('lib/db/models/order.model.ts').default.schema,'orders')
  const Product = db.model('Product',load('lib/db/models/product.model.ts').default.schema,'products')
  const inventory = load('lib/inventory.ts', {
    './db/models/order.model':Order, './db/models/product.model':Product,
  })
  const original = Product.collection.updateOne.bind(Product.collection)
  Product.collection.updateOne = async (...args) => {
    const result = await original(...args)
    if (result.matchedCount) process.exit(77)
    return result
  }
  await inventory[phase](id, (await Order.findById(id)).inventoryToken)
  throw Error('Expected abrupt termination')
}
main().catch(e=>{ console.error(e);process.exit(1) })
