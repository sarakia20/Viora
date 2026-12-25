import { settle } from '@/lib/inventory'
import { verifyPayment } from '@/lib/verify-payment'
import { NextRequest, NextResponse } from 'next/server'
import { connectToDatabase } from '@/lib/db'
import Order from '@/lib/db/models/order.model'

import { SITE_URL } from '@/lib/site-url'
import { isZarinPalPaymentMethod } from '@/lib/payment-methods'

export const runtime = 'nodejs'

function getCallbackOrigin() {
  const configuredUrl = process.env.ZARINPAL_CALLBACK_BASE_URL || SITE_URL
  let parsedUrl: URL

  try {
    parsedUrl = new URL(configuredUrl)
  } catch {
    throw new Error('Invalid ZarinPal callback URL configuration')
  }

  const isAllowedProtocol =
    parsedUrl.protocol === 'https:' ||
    (process.env.NODE_ENV === 'development' && parsedUrl.protocol === 'http:')

  if (
    !isAllowedProtocol ||
    !parsedUrl.hostname ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.pathname !== '/' ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new Error('Invalid ZarinPal callback URL configuration')
  }

  return parsedUrl.origin
}

function resultUrl(orderId: string, result: 'success' | 'failed' | 'pending', origin: string) {
  return new URL(`/checkout/${encodeURIComponent(orderId)}/zarinpal-result?result=${result}`, origin)
}

export async function GET(request: NextRequest) {
  const orderId = request.nextUrl.searchParams.get('orderId') || ''
  const authority = request.nextUrl.searchParams.get('Authority') || ''
  const status = request.nextUrl.searchParams.get('Status') || ''
  if (!/^[a-f\d]{24}$/i.test(orderId) || !/^A[a-z\d]{35}$/i.test(authority)) {
    return NextResponse.redirect(new URL('/checkout?payment=invalid', SITE_URL))
  }

  let callbackOrigin: string
  try {
    callbackOrigin = getCallbackOrigin()
  } catch {
    console.error('[zarinpal] invalid callback URL configuration', { stage: 'validate_callback_url' })
    return NextResponse.redirect(new URL('/checkout?payment=failed', SITE_URL))
  }

  let stage = 'connect_database'
  try {
    await connectToDatabase()
    stage = 'match_order'
    const order = await Order.findById(orderId)
    if (!order || !isZarinPalPaymentMethod(order.paymentMethod) || order.paymentAuthority !== authority) {
      console.error('[zarinpal] callback did not match a pending order', {
        stage: 'match_callback',
        orderFound: Boolean(order),
        paymentMethodMatched: isZarinPalPaymentMethod(order?.paymentMethod),
        authorityMatched: order?.paymentAuthority === authority,
      })
      return NextResponse.redirect(resultUrl(orderId, 'failed', callbackOrigin))
    }
    if (order.isPaid) {
      if (order.inventoryState === 'settling') await settle(orderId).catch(() => undefined)
      return NextResponse.redirect(resultUrl(orderId, 'success', callbackOrigin))
    }
    // Browser parameters cannot certify that funds have not been captured.
    if (status !== 'OK' && status !== 'NOK')
      return NextResponse.redirect(resultUrl(orderId, 'pending', callbackOrigin))
    stage = 'verify_payment'
    const ok = await verifyPayment(order, authority)
    return NextResponse.redirect(resultUrl(orderId, ok ? 'success' : 'failed', callbackOrigin))
  } catch (error) {
    console.error('[zarinpal] callback processing failed', {
      stage,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    })
    return NextResponse.redirect(resultUrl(orderId, 'pending', callbackOrigin))
  }
}
