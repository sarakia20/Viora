import Order, { IOrder } from './db/models/order.model'
import { paidFields, release, settle } from './inventory'
import { isZarinPalPaymentMethod } from './payment-methods'
import { sendPurchaseReceipt } from '@/emails'

const durable = { writeConcern: { w: 1, j: true } } as const

// Before requesting verification, persist the exact authority/amount and retry
// deadline. Code 101 recovers a successful verify whose DB write was interrupted.
export async function verifyPayment(order: IOrder, authority: string) {
  const id = String(order._id)
  const amount = Math.round(order.totalPrice * 10)
  const merchant = process.env.ZARINPAL_MERCHANT_ID
  if (!merchant || !isZarinPalPaymentMethod(order.paymentMethod) ||
    !/^A[a-z\d]{35}$/i.test(authority) || !Number.isSafeInteger(amount) || amount < 1000)
    throw new Error('Invalid verification parameters')
  const match = { _id: order._id, isPaid: false, paymentMethod: order.paymentMethod,
    paymentAuthority: authority, totalPrice: order.totalPrice }
  const due = new Date(Date.now() + 120_000)
  const pending = await Order.updateOne({ ...match,
    $or: [{ verificationDue: null }, { verificationDue: { $lte: new Date() } }],
  }, { $set: {
    verificationDue: due,
  }, $unset: { gatewayCheckAt: 1 } }, durable)
  if (!pending.matchedCount) {
    if ((await Order.findById(id))?.isPaid) return true
    throw new Error('Verification already pending')
  }

  const response = await fetch('https://api.zarinpal.com/pg/v4/payment/verify.json', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ merchant_id: merchant, amount, authority }),
    cache: 'no-store', signal: AbortSignal.timeout(30_000),
  })
  const result = await response.json()
  const ref = result?.data?.ref_id
  if (!response.ok || ![100, 101].includes(result?.data?.code) ||
      !Number.isSafeInteger(ref) || ref <= 0) {
    // Only a definitive decline ends the verification journal. Transport and
    // malformed responses leave it available for reconciliation.
    const declined = result?.errors?.code === -51 || result?.data?.code === -51
    if (declined && ![100, 101].includes(result?.data?.code) && (response.ok || response.status === 400)) {
      // Only the owner of the current verification may initiate compensation.
      const releasing = order.inventoryToken && (order.inventoryState === 'held' || order.inventoryState === 'reserving')
      const resultWrite = await Order.updateOne({ ...match, verificationDue: due,
        inventoryToken: order.inventoryToken ?? null, inventoryState: order.inventoryState ?? null },
        { $unset: { verificationDue: 1 }, ...(releasing ? {
          $set: { inventoryState: 'releasing', inventoryRetry: new Date() },
        } : {}) }, durable)
      if (!resultWrite.matchedCount) throw new Error('Verification superseded')
      if (releasing) await release(id, order.inventoryToken!)
      return false
    }
    throw new Error('Verification inconclusive')
  }
  let paid
  try {
    paid = await Order.findOneAndUpdate(match, {
      $set: { ...paidFields(), paymentRefId: String(ref),
        paymentResult: { id: String(ref), status: 'COMPLETED', email_address: '', pricePaid: String(amount) } },
      $unset: { verificationDue: 1, gatewayCheckAt: 1 },
    }, { new: true, ...durable })
  } catch (error) {
    console.error('[payment] verified, reconciliation required', { id, ref })
    throw error
  }
  if (!paid) return !!(await Order.findById(id))?.isPaid

  // From here on payment is durable, even if a product or email is unavailable.
  try { await settle(id) } catch { console.error('[inventory] paid order awaiting settlement', { id }) }
  try {
    const receipt = await paid.populate<{ user: { email?: string } }>('user', 'email')
    if (receipt.user?.email) await sendPurchaseReceipt({ order: receipt as never })
  } catch { console.error('[payment] receipt unavailable', { id }) }
  return true
}

export async function recoverPayments() {
  const now = new Date()
  const orders = await Order.find({ isPaid: false, $or: [
    { verificationDue: { $lte: now } }, { gatewayCheckAt: { $lte: now }, verificationDue: null },
    { inventoryState: { $in: ['held', 'reserving'] }, paymentAuthority: { $type: 'string' }, inventoryExpires: { $lte: now }, verificationDue: null },
  ] }).sort({ verificationDue: 1, gatewayCheckAt: 1 }).limit(15)
  await Promise.all(orders.map(async order => {
    try { await verifyPayment(order, order.paymentAuthority ?? '') }
    catch { console.error('[payment] pending verification', { id: String(order._id) }) }
  }))
}
