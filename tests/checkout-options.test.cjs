// Real checkout action and schemas; no production database, secrets or gateway.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const load = require('./helpers/load-typescript.cjs')

function setup(overrides = {}) {
  const product = {
    _id: '0123456789abcdef01234567', name: 'محصول آزمایشی', slug: 'test',
    category: 'test', images: ['/test.png'], isPublished: true,
    price: 1200, countInStock: 5, colors: [], sizes: [], variants: [], ...overrides,
  }
  const saved = []
  const actions = load('lib/actions/order.actions.ts', {
    '../db': { connectToDatabase: async () => {} },
    '@/auth': { auth: async () => ({ user: { id: '1123456789abcdef01234567' } }) },
    '../db/models/order.model': {
      findOne: async () => null,
      create: async order => { saved.push(order); return order },
    },
    '../db/models/product.model': { findById: () => ({ lean: async () => product }) },
    '../db/models/user.model': {}, '@/emails': {}, '../paypal': {},
    './setting.actions': { getSetting: async () => ({ availablePaymentMethods: [{ name: 'ZarinPal' }] }) },
    '../auth-guard': {}, 'next/cache': {}, 'next/navigation': {},
    '../site-url': { SITE_URL: 'https://viora-store.ir' },
  })
  return {
    saved,
    submit: (...items) => actions.createOrder({
      items: items.map((item, index) => ({
        product: product._id, clientId: 'line-' + index, quantity: 2, price: 1, countInStock: 999, ...item,
      })),
      shippingAddress: { fullName: 'آزمایشی', street: 'آدرس', city: 'شیراز', province: 'فارس', phone: '09123456789', postalCode: '1234567890', country: 'Iran' },
      shippingMethod: 'تیپاکس', paymentMethod: 'ZarinPal',
      itemsPrice: 1, shippingPrice: 1, taxPrice: 1, totalPrice: 1,
    }, randomUUID()),
  }
}

const variant = { color: 'مشکی', price: 2500, countInStock: 3, image: '/black.png' }

test('variant checkout uses current server price, stock and image and returns payment page ID', async () => {
  const { submit, saved } = setup({ variants: [variant] })
  const result = await submit({ color: 'مشکی' })
  assert.equal(result.success, true, result.message)
  assert.match(result.data.orderId, /^[a-f\d]{24}$/)
  assert.equal(saved[0].items[0].price, 2500)
  assert.equal(saved[0].items[0].countInStock, 3)
  assert.equal(saved[0].items[0].image, '/black.png')
  assert.equal(saved[0].totalPrice, 5000)
})

test('product without options uses current base price', async () => {
  const { submit, saved } = setup()
  assert.equal((await submit({})).success, true)
  assert.equal(saved[0].totalPrice, 2400)
})

test('legacy colors and sizes remain valid without variants', async () => {
  const { submit, saved } = setup({ colors: ['مشکی'], sizes: ['بزرگ'] })
  assert.equal((await submit({ color: 'مشکی', size: 'بزرگ', price: 10 })).success, true)
  assert.equal(saved[0].items[0].color, 'مشکی')
  assert.equal(saved[0].totalPrice, 2400)
})

test('deleted, missing and stale options never save an order and explain recovery in Persian', async () => {
  for (const [product, item] of [
    [{ variants: [variant] }, { color: 'حذف‌شده' }],
    [{ variants: [variant] }, {}],
    [{ colors: ['جدید'] }, { color: 'قدیمی' }],
    [{ colors: ['مشکی'] }, {}],
    [{}, { color: 'حذف‌شده' }],
    [{ sizes: ['جدید'] }, { size: 'قدیمی' }],
    [{ sizes: ['جدید'] }, {}],
  ]) {
    const { submit, saved } = setup(product)
    const result = await submit(item)
    assert.equal(result.success, false)
    assert.match(result.message, /از سبد حذف کنید/)
    assert.equal(saved.length, 0)
  }
})

test('out of stock and incomplete variants cannot fall back to base stock or price', async () => {
  for (const option of [
    { ...variant, countInStock: 0 }, { ...variant, countInStock: undefined },
    { ...variant, price: undefined }, { ...variant, price: -1 },
  ]) {
    const { submit, saved } = setup({ variants: [option] })
    assert.equal((await submit({ color: 'مشکی' })).success, false)
    assert.equal(saved.length, 0)
  }
})

test('grade checkout stores both selected grades and validates shared product stock', async () => {
  const first = '\u062f\u0631\u062c\u0647 \u06f1'
  const second = '\u062f\u0631\u062c\u0647 \u06f2'
  const { submit, saved } = setup({ countInStock: 4, variants: [
    { color: first, price: 2500, usesProductStock: true },
    { color: second, price: 1800, usesProductStock: true },
  ] })
  assert.equal((await submit({ color: first }, { color: second })).success, true)
  assert.deepEqual(saved[0].items.map(({ color, price, countInStock }) => [color, price, countInStock]),
    [[first, 2500, 4], [second, 1800, 4]])
  assert.equal((await submit({ color: first, quantity: 3 }, { color: second })).success, false)
  assert.equal(saved.length, 1)
})

test('checkout accepts legacy stock and rejects zero prices and explicit zero stock', async () => {
  const legacy = setup({ countInStock: undefined, stock: 6 })
  assert.equal((await legacy.submit({})).success, true)
  assert.equal(legacy.saved[0].items[0].countInStock, 6)

  const unavailable = setup({ countInStock: 0, stock: 6 })
  const inquiry = setup({ price: 0 })
  assert.equal((await unavailable.submit({})).success, false)
  assert.equal((await inquiry.submit({})).success, false)
  assert.equal(inquiry.saved.length, 0)
})

test('basin sides are mandatory, validated, aggregated and copied into the order', async () => {
  const sink = { category: 'سینک', rightStock: 2, leftStock: 3 }
  const { submit, saved } = setup(sink)
  const right = { basinSide: 'right' }, left = { basinSide: 'left' }
  for (const lines of [[{}], [{ basinSide: 'invalid' }], [right, right]])
    assert.equal((await submit(...lines)).success, false)
  assert.equal((await setup().submit(left)).success, false)
  assert.equal((await setup({ ...sink, leftStock: null }).submit(left)).success, false)
  assert.equal((await setup({ ...sink, leftStock: 0 }).submit(left)).success, false)
  assert.equal((await submit(right, left)).success, true)
  assert.deepEqual(saved[0].items.map(i => [i.basinSide, i.countInStock]), [['right', 2], ['left', 3]])
  assert.equal(saved[0].totalPrice, 4800)
  const model = setup({ ...sink, variants: [variant] })
  assert.equal((await model.submit({ ...left, color: variant.color }, { ...right, color: variant.color })).success, false)
  assert.equal((await model.submit({ ...left, color: variant.color })).success, true)
  assert.equal(model.saved[0].items[0].price, variant.price)
})

test('cart keeps opposite sides separate through quantity edits and removal', async () => {
  const cart = load('hooks/use-cart-store.ts', {
    '@/lib/actions/order.actions': { calcDeliveryDateAndPrice: async () => ({}) },
    'zustand/middleware': { persist: fn => fn },
  }).default
  const right = { product: 'sink', price: 100, countInStock: 5, basinSide: 'right', clientId: 'r' }
  const left = { ...right, basinSide: 'left', clientId: 'l' }
  const actions = cart.getState()
  await actions.addItem(right, 1)
  await actions.addItem(left, 1)
  await actions.addItem(right, 1)
  await actions.updateItem(left, 3)
  assert.deepEqual(cart.getState().cart.items.map(i => i.quantity), [2, 3])
  await actions.removeItem(right)
  assert.deepEqual(cart.getState().cart.items.map(i => i.clientId), ['l'])
})

test('paid side decrements only its own stock and model once', async () => {
  const product = { category: 'سینک', rightStock: 5, leftStock: 2, countInStock: 7,
    variants: [{ ...variant }], save: async () => {} }
  const { withBasinPayment } = load('lib/basin-payment.ts', {
    mongoose: { connection: { transaction: fn => fn({}) } },
    './db/models/product.model': { findById: () => ({ session: async () => product }) },
  })
  const items = [{ basinSide: 'right', quantity: 2, color: variant.color }]
  await withBasinPayment(items, async () => true)
  await withBasinPayment(items, async () => null)
  assert.deepEqual([product.rightStock, product.leftStock, product.countInStock, product.variants[0].countInStock], [3,2,5,1])
  await assert.rejects(withBasinPayment([{ basinSide: 'left', quantity: 3 }], async () => true))
})

test('direction is required by default, including symmetrical sinks with shared stock', async () => {
  const sink = { category: 'سینک', name: 'سینک دو لگنه متقارن', countInStock: 3 }
  const { submit, saved } = setup(sink)
  assert.equal((await submit({})).success, false)
  assert.equal((await submit({ basinSide: 'right' }, { basinSide: 'left' })).success, false)
  assert.equal((await submit({ basinSide: 'right', quantity: 1 }, { basinSide: 'left' })).success, true)
  assert.deepEqual(saved[0].items.map(i => i.basinSide), ['right','left'])
  const model = setup({ ...sink, countInStock: 0, variants: [variant] })
  assert.equal((await model.submit({ color: variant.color, basinSide: 'left' })).success, true)
})

test('verified single bowl no-drainer or admin confirmation exempts a sink, with explicit override', async () => {
  const sink = { category: 'سینک', slug: 'mix-plus-a-4040-handmade-kitchen-sink' }
  assert.equal((await setup(sink).submit({})).success, true)
  assert.equal((await setup(sink).submit({ basinSide: 'left' })).success, false)
  assert.equal((await setup({ ...sink, singleBowlNoDrainer: false }).submit({})).success, false)
  assert.equal((await setup({ category: 'سینک', singleBowlNoDrainer: true }).submit({})).success, true)
  assert.equal((await setup({ category: 'سینک', name: 'سینک تک لگن با سینی' }).submit({})).success, false)
})

test('shared stock is deducted once, without inventing directional quantities', async () => {
  const product = { category: 'سینک', countInStock: 3, save: async () => {} }
  const { withBasinPayment } = load('lib/basin-payment.ts', {
    mongoose: { connection: { transaction: fn => fn({}) } },
    './db/models/product.model': { findById: () => ({ session: async () => product }) },
  })
  await withBasinPayment([{ basinSide: 'left', quantity: 2 }], async () => true)
  assert.equal(product.countInStock, 1)
  assert.equal(product.leftStock, undefined)
})

test('catalog exceptions use exact identifiers, with both buttons retained at zero stock', () => {
  const { basinStock, totalStock } = load('lib/basin.ts')
  const sink = { category: 'سینک', countInStock: 5 }
  for (const code of [334,410,310,350])
    assert.deepEqual(basinStock({ ...sink, slug: 'akhavan-' + code + '-kitchen-sink' }), { left: 5, right: 5 })
  assert.deepEqual(basinStock({ ...sink, rightStock: 2 }), { right: 2, left: 0 })
  assert.equal(totalStock(sink), 5)
  assert.equal(totalStock({ ...sink, leftStock: 3, rightStock: 4 }), 7)
  assert.equal(basinStock({ ...sink, category: 'هود' }), undefined)
})

test('deployed catalog defaults exempt all 18 verified sinks and require a side for all 22 unresolved sinks', () => {
  const { basinStock } = load('lib/basin.ts')
  const options = slug => basinStock({ category: 'سینک', slug, countInStock: 1 })
  const exempt = [
    'mix-plus-a-4060-handmade-kitchen-sink',
    'mix-plus-a-4050-handmade-kitchen-sink',
    'mix-plus-a-4040-handmade-kitchen-sink',
    'mix-plus-a-4034-handmade-kitchen-sink',
    'mix-plus-d90-r10-handmade-kitchen-sink',
    'akhavan-336-kitchen-sink',
    'akhavan-338-kitchen-sink',
    'akhavan-340-kitchen-sink',
    'akhavan-342-kitchen-sink',
    'akhavan-344-kitchen-sink',
    'akhavan-400-kitchen-sink',
    'akhavan-401-kitchen-sink',
    'akhavan-402-kitchen-sink',
    'akhavan-403-kitchen-sink',
    'akhavan-404-kitchen-sink',
    'akhavan-406-kitchen-sink',
    'akhavan-407-kitchen-sink',
    'akhavan-408-kitchen-sink'
  ]
  const unresolved = [
    'sink-SG101',
    'sink-SG102',
    'sink-D274',
    'sink-8031-S45',
    'sink-8031-P45',
    'sink-8072-P',
    'sink-8062-P',
    'sink-8052-P',
    'sink-8032-P',
    'sink-8041P45',
    'sink-8041S45',
    'sink-8061S45',
    'sink-8061P45',
    'mix-plus-d104-handmade-kitchen-sink',
    'mix-plus-bcn-104-handmade-kitchen-sink',
    'mix-plus-bcn-90-handmade-kitchen-sink',
    'mix-plus-d74-handmade-kitchen-sink',
    'mix-plus-bcn-74-handmade-kitchen-sink',
    'mix-plus-d101-handmade-kitchen-sink',
    'datees-corian703-sink',
    'datees-corian702-sink',
    'akhavan-305-kitchen-sink'
  ]
  for (const slug of exempt) assert.equal(options(slug), undefined, slug)
  for (const slug of unresolved) assert.deepEqual(options(slug), { left: 1, right: 1 }, slug)
})
