'use client'

import { cartColor } from '@/lib/linear-drain'
import {
  PayPalButtons,
  PayPalScriptProvider,
  usePayPalScriptReducer,
} from '@paypal/react-paypal-js'
import { Card, CardContent } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import {
  approvePayPalOrder,
  createPayPalOrder,
} from '@/lib/actions/order.actions'
import { IOrder } from '@/lib/db/models/order.model'
import { formatDateTime } from '@/lib/utils'

import CheckoutFooter from '../checkout-footer'
import { redirect, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import ProductPrice from '@/components/shared/product/product-price'
import StripeForm from './stripe-form'
import { Elements } from '@stripe/react-stripe-js'
import { loadStripe } from '@stripe/stripe-js/pure'
import { ReactNode } from 'react'
import { isTipaxShipping, SHIPPING_PAY_ON_DELIVERY } from '@/lib/shipping'
import { isZarinPalPaymentMethod } from '@/lib/payment-methods'

// Initialize Stripe only when its payment method is rendered.
let stripePromise: ReturnType<typeof loadStripe> | undefined
function getStripePromise() {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  if (!key) return null
  return stripePromise ??= loadStripe(key)
}
export default function OrderDetailsForm({
  order,
  paypalClientId,
  clientSecret,
  zarinpalPayment,
}: {
  zarinpalPayment?: ReactNode
  order: IOrder
  paypalClientId: string
  isAdmin: boolean
  clientSecret: string | null
}) {
  const router = useRouter()
  const {
    shippingAddress,
    items,
    itemsPrice,
    shippingPrice,
    totalPrice,
    paymentMethod,
    expectedDeliveryDate,
    isPaid,
  } = order
  const { toast } = useToast()

  if (isPaid) {
    redirect(`/account/orders/${order._id}`)
  }
  function PrintLoadingState() {
    const [{ isPending, isRejected }] = usePayPalScriptReducer()
    let status = ''
    if (isPending) {
      status = 'در حال بارگذاری پی‌پال...'
    } else if (isRejected) {
      status = 'خطا در بارگذاری پی‌پال.'
    }
    return status
  }
  const handleCreatePayPalOrder = async () => {
    const res = await createPayPalOrder(order._id.toString())
    if (!res.success)
      return toast({
        description: res.message,
        variant: 'destructive',
      })
    return res.data
  }
  const handleApprovePayPalOrder = async (data: { orderID: string }) => {
    const res = await approvePayPalOrder(order._id.toString(), data)
    toast({
      description: res.message,
      variant: res.success ? 'default' : 'destructive',
    })
  }

  const CheckoutSummary = () => (
    <Card>
      <CardContent className='p-4'>
        <div>
          <div className='text-lg font-bold'>خلاصه سفارش</div>
          <div className='space-y-2'>
            {isTipaxShipping(order) && <div className='flex justify-between'><span>روش ارسال:</span><span>{order.shippingMethod}</span></div>}
            <div className='flex justify-between'>
              <span>جمع کالاها:</span>
              <span>
                {' '}
                <ProductPrice price={itemsPrice} plain />
              </span>
            </div>
            <div className='flex justify-between'>
              <span>هزینه ارسال:</span>
              <span>
                {isTipaxShipping(order) ? SHIPPING_PAY_ON_DELIVERY : shippingPrice === undefined ? (
                  '--'
                ) : shippingPrice === 0 ? (
                  'ارسال رایگان'
                ) : (
                  <ProductPrice price={shippingPrice} plain />
                )}
              </span>
            </div>
            <div className='flex justify-between  pt-1 font-bold text-lg'>
              <span> مبلغ نهایی:</span>
              <span>
                {' '}
                <ProductPrice price={totalPrice} plain />
              </span>
            </div>

            {!isPaid && paymentMethod === 'PayPal' && (
              <div>
                <PayPalScriptProvider options={{ clientId: paypalClientId }}>
                  <PrintLoadingState />
                  <PayPalButtons
                    createOrder={handleCreatePayPalOrder}
                    onApprove={handleApprovePayPalOrder}
                  />
                </PayPalScriptProvider>
              </div>
            )}
            {!isPaid && paymentMethod === 'Stripe' && clientSecret && (
              <Elements
                options={{
                  clientSecret,
                }}
                stripe={getStripePromise()}
              >
                <StripeForm
                  priceInCents={Math.round(order.totalPrice * 100)}
                  orderId={order._id.toString()}
                />
              </Elements>
            )}

            {!isPaid && paymentMethod === 'Cash On Delivery' && (
              <Button
                className='w-full rounded-full'
                onClick={() => router.push(`/account/orders/${order._id.toString()}`)}
              >
                مشاهده سفارش
              </Button>
            )}
            {!isPaid && isZarinPalPaymentMethod(paymentMethod) && zarinpalPayment}
          </div>
        </div>
      </CardContent>
    </Card>
  )

  return (
    <main className='mx-auto w-full max-w-6xl'>
      <div className='grid min-w-0 gap-4 md:grid-cols-4 md:gap-6'>
        <div className='md:col-span-3'>
          {/* Shipping Address */}
          <div>
            <div className='grid md:grid-cols-3 my-3 pb-3'>
              <div className='text-lg font-bold'>
                <span>آدرس ارسال</span>
              </div>
              <div className='col-span-2'>
                <p>
                  {shippingAddress.fullName} <br />
                  {shippingAddress.street} <br />
                  {`${shippingAddress.city}, ${shippingAddress.province}, ${shippingAddress.postalCode}, ${shippingAddress.country}`}
                </p>
              </div>
            </div>
          </div>

          {/* payment method */}
          <div className='border-y'>
            <div className='grid md:grid-cols-3 my-3 pb-3'>
              <div className='text-lg font-bold'>
                <span>روش پرداخت</span>
              </div>
              <div className='col-span-2'>
                <p>{paymentMethod}</p>
              </div>
            </div>
          </div>

          <div className='grid md:grid-cols-3 my-3 pb-3'>
            <div className='flex text-lg font-bold'>
              <span>محصولات و ارسال</span>
            </div>
            <div className='col-span-2'>
              {isTipaxShipping(order) && <p>روش ارسال: {order.shippingMethod} — {SHIPPING_PAY_ON_DELIVERY}</p>}
              {expectedDeliveryDate && <p>
                زمان تحویل:
                {formatDateTime(expectedDeliveryDate).dateOnly}
              </p>}
              <ul>
                {items.map((item) => (
                  <li key={item.clientId}>
                    {item.name}{item.size && '، سایز: ' + item.size}{item.color && '، رنگ: ' + cartColor(item)}{item.basinSide && (item.basinSide === 'right' ? '، لگن راست' : '، لگن چپ')} × {item.quantity} = {item.price.toLocaleString('fa-IR')} تومان
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className='block md:hidden'>
            <CheckoutSummary />
          </div>

          <CheckoutFooter />
        </div>
        <div className='hidden md:block'>
          <CheckoutSummary />
        </div>
      </div>
    </main>
  )
}
