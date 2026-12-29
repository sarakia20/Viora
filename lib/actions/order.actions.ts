'use server'
import { matchesOption, hasDrainOptions } from '../linear-drain'
import { basinStock, sides, splitStock } from '../basin'
import { reserve, release, settle, paidFields } from '../inventory'
import { verifyPayment } from '../verify-payment'

import { Cart, IOrderList, OrderItem, ShippingAddress } from '@/types'
import { formatError, round2 } from '../utils'
import { connectToDatabase } from '../db'
import { auth } from '@/auth'
import { OrderInputSchema } from '../validator'
import Order, { IOrder } from '../db/models/order.model'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { sendAskReviewOrderItems, sendPurchaseReceipt } from '@/emails'
import { paypal } from '../paypal'
import { DateRange } from 'react-day-picker'
import Product from '../db/models/product.model'
import User from '../db/models/user.model'

import { getSetting } from './setting.actions'
import { requireAdmin, requireUser } from '../auth-guard'
import { SITE_URL } from '../site-url'
import { calculateTipaxTotals, TIPAX_SHIPPING_METHOD } from '../shipping'
import { createHash } from 'node:crypto'
import { isZarinPalPaymentMethod } from '../payment-methods'
import { getProductStock, hasProductPrice, normalizeProduct } from '../product-display'
import { getVariantImage } from '../product-variant'
import { PRODUCT_IMAGE_PLACEHOLDER } from '../store-images'

async function getOrderAccessFilter(orderId: string) {
  const session = await requireUser()
  await connectToDatabase()
  const currentUser = await User.findById(session.user.id).select('role').lean()

  return {
    _id: orderId,
    ...(currentUser?.role === 'Admin' ? {} : { user: session.user.id }),
  }
}

// CREATE
class CheckoutInputError extends Error {}

export const createOrder = async (clientSideCart: Cart, requestId: string) => {
  let stage = 'authenticate'
  let orderId: string | undefined
  let userId: string | undefined
  console.info('[checkout] order request received', { stage })
  try {
    const session = await auth()
    if (!session?.user?.id) throw new CheckoutInputError('نشست شما پایان یافته است. دوباره وارد حساب شوید و سفارش را ثبت کنید.')
    userId = session.user.id
    stage = 'validate_request'
    if (typeof requestId !== 'string' || !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(requestId))
      throw new CheckoutInputError('شناسه درخواست سفارش معتبر نیست. صفحه را تازه‌سازی کنید و دوباره تلاش کنید.')
    if (clientSideCart.shippingMethod !== TIPAX_SHIPPING_METHOD || clientSideCart.deliveryDateIndex !== undefined)
      throw new CheckoutInputError('روش ارسال معتبر نیست؛ ارسال سفارش فقط با تیپاکس انجام می‌شود')
    // MongoDB's existing unique _id index makes retries atomic across instances.
    orderId = createHash('sha256').update(`${userId}:${requestId}`).digest('hex').slice(0, 24)
    stage = 'connect_database'
    await connectToDatabase()
    stage = 'find_existing_order'
    const existing = await Order.findOne({ _id: orderId, user: userId })
    if (existing) return {
      success: true,
      message: 'سفارش شما قبلاً ثبت شده است؛ در حال انتقال به صفحه پرداخت.',
      data: { orderId: existing._id.toString() },
    }
    stage = 'validate_and_save_order'
    // Recalculate online charges from database products and the fixed shipping policy.
    const createdOrder = await createOrderFromCart(
      clientSideCart,
      userId,
      orderId
    )
    console.info('[checkout] order created', { stage: 'order_saved' })
    return {
      success: true,
      message: 'سفارش شما با موفقیت ثبت شد',
      data: { orderId: createdOrder._id.toString() },
    }
  } catch (error) {
    if (orderId && userId && typeof error === 'object' && error && 'code' in error && error.code === 11000) {
      const existing = await Order.findOne({ _id: orderId, user: userId }).catch(() => null)
      if (existing) return { success: true, message: 'سفارش شما ثبت شده است.', data: { orderId: existing._id.toString() } }
    }
    console.error('[checkout] order creation failed', {
      stage,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    })
    const message = error instanceof CheckoutInputError
      ? error.message
      : error instanceof Error && ['ZodError', 'ValidationError'].includes(error.name)
        ? 'اطلاعات آدرس یا سفارش کامل و معتبر نیست. لطفاً اطلاعات آدرس و کالاها را بررسی کنید.'
        : 'ثبت سفارش با خطا روبه‌رو شد. لطفاً دوباره تلاش کنید؛ اگر مشکل ادامه داشت با پشتیبانی تماس بگیرید.'
    return { success: false, message }
  }
}
const createOrderFromCart = async (
  clientSideCart: Cart,
  userId: string,
  orderId: string
) => {
  if (!clientSideCart.items?.length) throw new CheckoutInputError('سبد خرید خالی است. ابتدا کالا به سبد اضافه کنید.')
  if (clientSideCart.shippingMethod !== TIPAX_SHIPPING_METHOD || clientSideCart.deliveryDateIndex !== undefined)
    throw new CheckoutInputError('روش ارسال معتبر نیست؛ ارسال سفارش فقط با تیپاکس انجام می‌شود')
  const settings = await getSetting()
  if (!settings.availablePaymentMethods.some((method) => method.name === clientSideCart.paymentMethod))
    throw new CheckoutInputError('روش پرداخت انتخاب‌شده در فروشگاه فعال نیست. لطفاً روش پرداخت را دوباره انتخاب کنید.')
  const sharedStockQuantities = new Map<string, number>()
  const canonicalItems = await Promise.all(clientSideCart.items.map(async (item) => {
    const rawProduct = await Product.findById(item.product).lean()
    if (!rawProduct?.isPublished) throw new CheckoutInputError('یکی از کالاهای سبد خرید دیگر قابل سفارش نیست. سبد خرید را بررسی کنید.')
    const product = normalizeProduct(rawProduct)
    // Legacy products use colors with the base price/stock; newer products use variants.
    // Never fall back to base pricing when a product has variants.
    const combined = hasDrainOptions(product)
    const hasVariants = Boolean(product.variants?.length)
    const variant = hasVariants && item.color
      ? product.variants?.find((candidate) => matchesOption(combined, candidate, item.color, item.size))
      : undefined
    if (
      (combined && (!variant || variant.usesProductStock || variant.price <= 0)) ||
      (hasVariants && !variant) ||
      (!hasVariants && (item.color ? !product.colors?.includes(item.color) : Boolean(product.colors?.length))) ||
      (item.size ? !product.sizes?.includes(item.size) : Boolean(product.sizes?.length))
    ) throw new CheckoutInputError(`گزینه انتخاب‌شده برای «${product.name}» دیگر معتبر نیست. این کالا را از سبد حذف کنید و گزینه موجود را از صفحه محصول دوباره اضافه کنید.`)
    const price = (variant ?? product).price
    if (!hasProductPrice(price))
      throw new CheckoutInputError(`قیمت «${product.name}» نیاز به استعلام دارد. لطفاً با فروشگاه تماس بگیرید.`)
    const stock = getProductStock(product, variant)
    const basin = basinStock(product, stock)
    const side = item.basinSide
    if (basin ? (!side || !sides.includes(side) || basin[side] == null) : side !== undefined)
      throw new CheckoutInputError('جهت لگن معتبر نیست. سینک را با جهت دلخواه دوباره به سبد اضافه کنید.')
    const countInStock = basin && side ? Math.min(stock, basin[side] ?? 0) : stock
    const productId = product._id.toString()
    if (basin && side) {
      const key = splitStock(product) ? productId + ':' + side
        : variant && !variant.usesProductStock ? JSON.stringify([productId, variant.color]) : productId
      const requested = (sharedStockQuantities.get(key) ?? 0) + item.quantity
      if (requested > (basin[side] ?? 0)) throw new CheckoutInputError('موجودی جهت انتخابی لگن کافی نیست.')
      sharedStockQuantities.set(key, requested)
      if (splitStock(product) && variant && !variant.usesProductStock) {
        const variantKey = JSON.stringify([productId, variant.color])
        const total = (sharedStockQuantities.get(variantKey) ?? 0) + item.quantity
        if (total > stock) throw new CheckoutInputError('موجودی مدل انتخابی کافی نیست.')
        sharedStockQuantities.set(variantKey, total)
      }
    }
    if (combined) {
      const key = JSON.stringify([productId, item.size, item.color])
      const total = (sharedStockQuantities.get(key) ?? 0) + item.quantity
      if (total > stock) throw new CheckoutInputError('موجودی سایز و رنگ انتخابی کافی نیست')
      sharedStockQuantities.set(key, total)
    }
    const quantityAgainstStock = (!basin && variant?.usesProductStock ? sharedStockQuantities.get(productId) ?? 0 : 0) + item.quantity
    if (!Number.isFinite(countInStock) || !Number.isInteger(item.quantity) || item.quantity < 1 || countInStock < quantityAgainstStock)
      throw new CheckoutInputError('موجودی یکی از کالاها برای تعداد انتخاب‌شده کافی نیست. تعداد کالاها را بررسی کنید.')
    if (!basin && variant?.usesProductStock) sharedStockQuantities.set(productId, quantityAgainstStock)
    return {
      product: productId,
      clientId: item.clientId,
      name: product.name,
      slug: product.slug,
      image: getVariantImage(product.slug, variant) || product.images[0] || PRODUCT_IMAGE_PLACEHOLDER,
      category: product.category,
      price: round2(price),
      countInStock,
      quantity: item.quantity,
      ...(item.size ? { size: item.size } : {}),
      ...(side ? { basinSide: side } : {}),
      ...(item.color ? { color: item.color } : {}),
    }
  }))
  const cart = {
    ...clientSideCart,
    items: canonicalItems,
    ...(await calcDeliveryDateAndPrice({
      items: canonicalItems,
      shippingAddress: clientSideCart.shippingAddress,
    })),
  }

  const order = OrderInputSchema.parse({
    user: userId,
    items: cart.items,
    shippingAddress: cart.shippingAddress,
    shippingMethod: cart.shippingMethod,
    paymentMethod: cart.paymentMethod,
    itemsPrice: cart.itemsPrice,
    shippingPrice: cart.shippingPrice,
    taxPrice: cart.taxPrice,
    totalPrice: cart.totalPrice,
    expectedDeliveryDate: cart.expectedDeliveryDate,
  })
  return await Order.create({ ...order, _id: orderId })
}

// Next redirects throw internally; keep them outside the initiation catch.
export async function startZarinPalPayment(orderId: string) {
  const result = await createZarinPalPayment(orderId)
  if (result.success && result.redirectUrl) redirect(result.redirectUrl)
  redirect(`/checkout/${encodeURIComponent(orderId)}?paymentError=1`)
}

export async function createZarinPalPayment(orderId: string) {
  let requestId: string | undefined
  let token: string | undefined
  let stage = 'authenticate'
  let providerHttpStatus: number | undefined
  let providerCode: unknown
  let providerErrorCodes: string[] = []
  try {
    const session = await requireUser()
    if (!/^[a-f\d]{24}$/i.test(orderId)) throw new Error('Invalid order ID')
    stage = 'connect_database'
    await connectToDatabase()
    stage = 'load_order'
    const order = await Order.findOne({ _id: orderId, user: session.user.id })
    if (!order) throw new Error('سفارش پیدا نشد')
    stage = 'validate_order'
    if (order.isPaid) throw new Error('این سفارش قبلاً پرداخت شده است')
    if (!isZarinPalPaymentMethod(order.paymentMethod)) throw new Error('روش پرداخت این سفارش زرین‌پال نیست')
    if (order.paymentAuthority) {
      if (!/^A[a-z\d]{35}$/i.test(order.paymentAuthority)) throw new Error('Invalid saved authority')
      const existingToken = await reserve(orderId)
      const active = await Order.updateOne({ _id: orderId, isPaid: false, inventoryToken: existingToken,
        inventoryState: 'held', paymentAuthority: order.paymentAuthority, verificationDue: null },
      { $set: { gatewayCheckAt: new Date(Date.now() + 30 * 60_000) } },
      { writeConcern: { w: 1, j: true } })
      if (!active.matchedCount) throw new Error('Payment already in progress')
      return { success: true, redirectUrl: `https://www.zarinpal.com/pg/StartPay/${encodeURIComponent(order.paymentAuthority)}` }
    }
    stage = 'validate_configuration'
    const merchantId = process.env.ZARINPAL_MERCHANT_ID
    if (!merchantId) throw new Error('تنظیم شناسه پذیرنده زرین‌پال روی سرور انجام نشده است')
    stage = 'validate_amount'
    const amount = Math.round(order.totalPrice * 10)
    if (!Number.isSafeInteger(amount) || amount < 1000)
      throw new Error('مبلغ سفارش برای پرداخت زرین‌پال معتبر نیست')

    requestId = crypto.randomUUID()
    const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000)
    stage = 'acquire_payment_lock'
    const lockedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        isPaid: false,
        paymentMethod: order.paymentMethod,
        totalPrice: order.totalPrice,
        paymentAuthority: { $exists: false },
        $or: [
          { paymentRequestAt: { $exists: false } },
          { paymentRequestAt: { $lt: twoMinutesAgo } },
        ],
      },
      { $set: { paymentRequestId: requestId, paymentRequestAt: new Date() } },
      { new: true }
    )
    if (!lockedOrder) {
      throw new Error('درخواست پرداخت در حال پردازش است؛ چند لحظه دیگر دوباره تلاش کنید')
    }

    stage = 'reserve_inventory'
    token = await reserve(orderId)
    stage = 'create_payment_request'
    const callbackBase = new URL(process.env.ZARINPAL_CALLBACK_BASE_URL || SITE_URL)
    const callbackBaseProtocolAllowed =
      callbackBase.protocol === 'https:' ||
      (process.env.NODE_ENV === 'development' && callbackBase.protocol === 'http:')
    if (
      !callbackBaseProtocolAllowed ||
      !callbackBase.hostname ||
      callbackBase.username ||
      callbackBase.password ||
      callbackBase.pathname !== '/' ||
      callbackBase.search ||
      callbackBase.hash
    ) {
      throw new Error('Invalid ZarinPal callback URL configuration')
    }
    const callbackUrl = new URL('/api/payments/zarinpal/callback', callbackBase.origin)
    callbackUrl.searchParams.set('orderId', order._id.toString())
    const response = await fetch('https://api.zarinpal.com/pg/v4/payment/request.json', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        merchant_id: merchantId,
        amount,
        callback_url: callbackUrl.toString(),
        description: `پرداخت سفارش ${order._id}`,
        metadata: { order_id: order._id.toString() },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    })
    providerHttpStatus = response.status
    const result = await response.json()
    providerCode = result?.data?.code
    providerErrorCodes = Array.isArray(result?.errors)
      ? result.errors.map((item: { code?: unknown }) => String(item?.code ?? 'unknown')).slice(0, 5)
      : []
    const authority = result?.data?.authority
    console.info('[zarinpal] payment request response', {
      stage,
      httpStatus: providerHttpStatus,
      providerCode,
      hasAuthority: typeof authority === 'string' && authority.length > 0,
      providerErrorCodes,
    })
    if (!response.ok || providerCode !== 100 || typeof authority !== 'string' || !/^A[a-z\d]{35}$/i.test(authority)) {
      console.error('[zarinpal] payment request rejected', {
        stage,
        httpStatus: providerHttpStatus,
        providerCode,
        providerErrorCodes,
      })
      throw new Error('ساخت درخواست پرداخت در زرین‌پال ناموفق بود')
    }
    stage = 'save_payment_authority'
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, isPaid: false, paymentMethod: order.paymentMethod, totalPrice: order.totalPrice, paymentRequestId: requestId, inventoryState: 'held', inventoryToken: token, inventoryExpires: { $gt: new Date() } },
      { $set: { gatewayCheckAt: new Date(Date.now() + 30 * 60_000), paymentAuthority: authority, paymentResult: { id: authority, status: 'PENDING', email_address: '' } }, $unset: { paymentRequestId: 1, paymentRequestAt: 1 } },
      { new: true, writeConcern: { w: 1, j: true } }
    )
    if (!updated) {
      throw new Error('درخواست پرداخت سفارش هم‌زمان تغییر کرد؛ دوباره تلاش کنید')
    }
    token = undefined
    stage = 'redirect_ready'
    return { success: true, redirectUrl: `https://www.zarinpal.com/pg/StartPay/${encodeURIComponent(authority)}` }
  } catch (error) {
    console.error('[zarinpal] payment initiation failed', {
      stage,
      errorName: error instanceof Error ? error.name : 'UnknownError',
      httpStatus: providerHttpStatus,
      providerCode,
      providerErrorCodes,
    })
    if (token && stage !== 'save_payment_authority') await release(orderId, token).catch(() => undefined)
    if (requestId) {
      await Order.updateOne(
        { _id: orderId, paymentRequestId: requestId },
        { $unset: { paymentRequestId: 1, paymentRequestAt: 1 } }
      ).catch(() => undefined)
    }
    return { success: false, message: 'شروع پرداخت ناموفق بود. لطفاً دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.' }
  }
}

export async function updateOrderToPaid(orderId: string) {
  try {
    await requireAdmin()
    await connectToDatabase()
    const order = await Order.findById(orderId).populate<{
      user: { email: string; name: string }
    }>('user', 'name email')
    if (!order) throw new Error('Order not found')
    if (order.isPaid) throw new Error('Order is already paid')
    if (isZarinPalPaymentMethod(order.paymentMethod) || order.paymentAuthority || order.verificationDue)
      throw new Error('پرداخت زرین‌پال فقط با تأیید درگاه ثبت می‌شود')
    const token = await reserve(orderId)
    const paid = await Order.findOneAndUpdate({ _id: orderId, isPaid: false, inventoryToken: token,
      inventoryState: 'held', paymentMethod: order.paymentMethod, paymentAuthority: null,
      verificationDue: null, inventoryExpires: { $gt: new Date() } },
      { $set: paidFields() }, { new: true, writeConcern: { w: 1, j: true } })
    if (!paid) throw new Error('Reservation expired')
    await settle(orderId)
    order.isPaid = true
    order.paidAt = paid.paidAt
    if (order.user.email) await sendPurchaseReceipt({ order })
    revalidatePath(`/account/orders/${orderId}`)
    return { success: true, message: 'Order paid successfully' }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}
export async function reconcilePayment(id: string) {
  await requireAdmin()
  await connectToDatabase()
  const order = await Order.findById(id)
  if (!order) throw new Error('Order not found')
  try {
    if (order.isPaid) await settle(id)
    else if (order.paymentAuthority && isZarinPalPaymentMethod(order.paymentMethod))
      await verifyPayment(order, order.paymentAuthority)
  } catch {
    console.error('[recovery] admin reconciliation pending', { id })
  }
  revalidatePath('/admin/orders/' + id)
}

export async function deliverOrder(orderId: string) {
  try {
    await requireAdmin()
    await connectToDatabase()
    const order = await Order.findById(orderId).populate<{
      user: { email: string; name: string }
    }>('user', 'name email')
    if (!order) throw new Error('Order not found')
    if (!order.isPaid) throw new Error('Order is not paid')
    if (order.inventoryState && order.inventoryState !== 'done') throw new Error('تسویه موجودی سفارش کامل نشده است')
    order.isDelivered = true
    order.deliveredAt = new Date()
    await order.save()
    if (order.user.email) await sendAskReviewOrderItems({ order })
    revalidatePath(`/account/orders/${orderId}`)
    return { success: true, message: 'Order delivered successfully' }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}

// DELETE
export async function deleteOrder(id: string) {
  try {
    await requireAdmin()
    await connectToDatabase()
    const res = await Order.findOneAndDelete({ _id: id, inventoryState: null, paymentAuthority: null, paymentRequestId: null })
    if (!res) throw new Error('Order not found')
    revalidatePath('/admin/orders')
    return {
      success: true,
      message: 'Order deleted successfully',
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// GET ALL ORDERS

export async function getAllOrders({
  limit,
  page,
  userId,
  payment,
}: {
  limit?: number
  page: number
  userId?: string
  payment?: 'all' | 'paid' | 'unpaid'
}) {
  await requireAdmin()
  if (userId !== undefined && (typeof userId !== 'string' || !/^[a-f\d]{24}$/i.test(userId))) {
    return { data: [], totalPages: 0, counts: { all: 0, paid: 0, unpaid: 0 } }
  }
  const {
    common: { pageSize },
  } = await getSetting()
  limit = limit || pageSize
  await connectToDatabase()
  const skipAmount = (Number(page) - 1) * limit
  const scope = userId === undefined ? {} : { user: userId }
  const status = payment === 'paid' || payment === 'unpaid' ? payment : 'all'
  const filter = status === 'all' ? scope : { ...scope, isPaid: status === 'paid' }
  const query = Order.find(filter)
    .populate('user', 'name')
    .sort({ createdAt: 'desc' })
    .skip(skipAmount)
    .limit(limit)
  const [orders, paid, unpaid] = await Promise.all([
    query,
    Order.countDocuments({ ...scope, isPaid: true }),
    Order.countDocuments({ ...scope, isPaid: false }),
  ])
  const counts = { all: paid + unpaid, paid, unpaid }
  return {
    data: JSON.parse(JSON.stringify(orders)) as IOrderList[],
    counts,
    totalPages: Math.ceil(counts[status] / limit),
  }
}
export async function getMyOrders({
  limit,
  page,
}: {
  limit?: number
  page: number
}) {
  const {
    common: { pageSize },
  } = await getSetting()
  limit = limit || pageSize
  await connectToDatabase()
  const session = await auth()
  if (!session) {
    throw new Error('User is not authenticated')
  }
  const skipAmount = (Number(page) - 1) * limit
  const orders = await Order.find({
    user: session?.user?.id,
  })
    .sort({ createdAt: 'desc' })
    .skip(skipAmount)
    .limit(limit)
  const ordersCount = await Order.countDocuments({ user: session?.user?.id })

  return {
    data: JSON.parse(JSON.stringify(orders)),
    totalPages: Math.ceil(ordersCount / limit),
  }
}
export async function getOrderById(orderId: string): Promise<IOrder> {
  await connectToDatabase()
  const order = await Order.findOne(await getOrderAccessFilter(orderId))
  return JSON.parse(JSON.stringify(order))
}

export async function createPayPalOrder(orderId: string) {
  await connectToDatabase()
  try {
    const order = await Order.findOne(await getOrderAccessFilter(orderId))
    if (order) {
      if (order.paymentMethod !== 'PayPal') throw new Error('Invalid payment method')
      if (order.isPaid) throw new Error('Already paid')
      const token = await reserve(orderId)
      const paypalOrder = await paypal.createOrder(order.totalPrice).catch(async error => {
        await release(orderId, token)
        throw error
      })
      order.paymentResult = {
        id: paypalOrder.id,
        email_address: '',
        status: '',
        pricePaid: '0',
      }
      await order.save()
      return {
        success: true,
        message: 'PayPal order created successfully',
        data: paypalOrder.id,
      }
    } else {
      throw new Error('Order not found')
    }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}

export async function approvePayPalOrder(
  orderId: string,
  data: { orderID: string }
) {
  await connectToDatabase()
  try {
    const order = await Order.findOne(
      await getOrderAccessFilter(orderId)
    ).populate('user', 'email')
    if (!order) throw new Error('Order not found')

    if (order.paymentMethod !== 'PayPal') throw new Error('Invalid payment method')
    if (order.isPaid || data.orderID !== order.paymentResult?.id) throw new Error('Invalid payment')
    await reserve(orderId)
    const captureData = await paypal.capturePayment(data.orderID)
    if (
      !captureData ||
      captureData.id !== order.paymentResult?.id ||
      captureData.status !== 'COMPLETED'
    ) {
      throw new Error('Error in paypal payment')
    }

    const capturedAmount = Number(
      captureData.purchase_units[0]?.payments?.captures[0]?.amount?.value
    )
    if (
      !Number.isFinite(capturedAmount) ||
      Math.abs(capturedAmount - order.totalPrice) > 0.01
    ) {
      throw new Error('Error in paypal payment')
    }
    order.isPaid = true
    order.paidAt = new Date()
    order.paymentResult = {
      id: captureData.id,
      status: captureData.status,
      email_address: captureData.payer.email_address,
      pricePaid:
        captureData.purchase_units[0]?.payments?.captures[0]?.amount?.value,
    }
    const paid = await Order.findOneAndUpdate({ _id: orderId, isPaid: false, 'paymentResult.id': data.orderID },
      { $set: { ...paidFields(), paymentResult: order.paymentResult } },
      { new: true, writeConcern: { w: 1, j: true } })
    if (!paid) throw new Error('Already paid')
    await settle(orderId)
    await sendPurchaseReceipt({ order })
    revalidatePath(`/account/orders/${orderId}`)
    return {
      success: true,
      message: 'Your order has been successfully paid by PayPal',
    }
  } catch (err) {
    return { success: false, message: formatError(err) }
  }
}

export const calcDeliveryDateAndPrice = async ({
  items,
}: {
  deliveryDateIndex?: number
  items: OrderItem[]
  shippingAddress?: ShippingAddress
}) => {
  return calculateTipaxTotals(items)
}

// GET ORDERS BY USER
function paidSalesMatch(date: DateRange) {
  return {
    isPaid: true,
    paidAt: { $gte: date.from, $lte: date.to },
  }
}

export async function getOrderSummary(date: DateRange) {
  await requireAdmin()
  await connectToDatabase()

  const ordersCount = await Order.countDocuments({
    createdAt: {
      $gte: date.from,
      $lte: date.to,
    },
  })
  const productsCount = await Product.countDocuments({})
  const usersCount = await User.countDocuments({
    createdAt: {
      $gte: date.from,
      $lte: date.to,
    },
  })

  const totalSalesResult = await Order.aggregate([
    { $match: paidSalesMatch(date) },
    {
      $group: {
        _id: null,
        sales: { $sum: '$totalPrice' },
      },
    },
    { $project: { totalSales: { $ifNull: ['$sales', 0] } } },
  ])
  const totalSales = totalSalesResult[0] ? totalSalesResult[0].totalSales : 0

  const today = new Date()
  const sixMonthEarlierDate = new Date(
    today.getFullYear(),
    today.getMonth() - 5,
    1
  )
  const monthlySales = await Order.aggregate([
    { $match: paidSalesMatch({ from: sixMonthEarlierDate, to: today }) },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$paidAt', timezone: 'Asia/Tehran' } },
        totalSales: { $sum: '$totalPrice' },
      },
    },
    {
      $project: {
        _id: 0,
        label: '$_id',
        value: '$totalSales',
      },
    },

    { $sort: { label: -1 } },
  ])
  const topSalesCategories = await getTopSalesCategories(date)
  const topSalesProducts = await getTopSalesProducts(date)

  const {
    common: { pageSize },
  } = await getSetting()
  const limit = pageSize
  const latestOrders = await Order.find()
    .populate('user', 'name')
    .sort({ createdAt: 'desc' })
    .limit(limit)
  return {
    ordersCount,
    productsCount,
    usersCount,
    totalSales,
    monthlySales: JSON.parse(JSON.stringify(monthlySales)),
    salesChartData: JSON.parse(JSON.stringify(await getSalesChartData(date))),
    topSalesCategories: JSON.parse(JSON.stringify(topSalesCategories)),
    topSalesProducts: JSON.parse(JSON.stringify(topSalesProducts)),
    latestOrders: JSON.parse(JSON.stringify(latestOrders)) as IOrderList[],
  }
}

async function getSalesChartData(date: DateRange) {
  const result = await Order.aggregate([
    { $match: paidSalesMatch(date) },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$paidAt',
            timezone: 'Asia/Tehran',
          },
        },
        totalSales: { $sum: '$totalPrice' },
      },
    },
    {
      $project: {
        _id: 0,
        date: '$_id',
        totalSales: 1,
      },
    },
    { $sort: { date: 1 } },
  ])

  return result
}

async function getTopSalesProducts(date: DateRange) {
  const result = await Order.aggregate([
    { $match: paidSalesMatch(date) },
    // Step 1: Unwind orderItems array
    { $unwind: '$items' },

    // Step 2: Group by productId to calculate total sales per product
    {
      $group: {
        _id: {
          name: '$items.name',
          image: '$items.image',
          _id: '$items.product',
        },
        totalSales: {
          $sum: { $multiply: ['$items.quantity', '$items.price'] },
        }, // Assume quantity field in orderItems represents units sold
      },
    },
    {
      $sort: {
        totalSales: -1,
      },
    },
    { $limit: 6 },

    // Step 3: Replace productInfo array with product name and format the output
    {
      $project: {
        _id: 0,
        id: '$_id._id',
        label: '$_id.name',
        image: '$_id.image',
        value: '$totalSales',
      },
    },

    // Step 4: Sort by totalSales in descending order
    { $sort: { _id: 1 } },
  ])

  return result
}

async function getTopSalesCategories(date: DateRange, limit = 5) {
  const result = await Order.aggregate([
    { $match: paidSalesMatch(date) },
    // Step 1: Unwind orderItems array
    { $unwind: '$items' },
    // Step 2: Group by productId to calculate total sales per product
    {
      $group: {
        _id: '$items.category',
        totalSales: { $sum: '$items.quantity' }, // Assume quantity field in orderItems represents units sold
      },
    },
    // Step 3: Sort by totalSales in descending order
    { $sort: { totalSales: -1 } },
    // Step 4: Limit to top N products
    { $limit: limit },
  ])

  return result
}
