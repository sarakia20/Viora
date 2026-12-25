import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getOrderById } from '@/lib/actions/order.actions'
import { isZarinPalPaymentMethod } from '@/lib/payment-methods'

export default async function ZarinPalResultPage({ params, searchParams }: {
  searchParams: Promise<{ result?: string }>
  params: Promise<{ locale: string; id: string }>
}) {
  const { id } = await params
  const order = await getOrderById(id)
  if (!order || !isZarinPalPaymentMethod(order.paymentMethod)) notFound()

  if (!order.isPaid && (order.verificationDue || (await searchParams).result === 'pending'))
    return <main dir="rtl" className="mx-auto max-w-2xl p-8 text-center">
      وضعیت پرداخت سفارش {id} در حال بررسی است. دوباره پرداخت نکنید.
      <Link className="block underline" href={`/account/orders/${id}`}>پیگیری سفارش</Link>
    </main>
  const paid = Boolean(order.isPaid)
  return (
    <main dir='rtl' className='mx-auto max-w-2xl p-8 text-center'>
      <h1 className='mb-4 text-2xl font-bold'>
        {paid ? 'پرداخت با موفقیت انجام شد' : 'پرداخت انجام نشد یا توسط شما لغو شد'}
      </h1>
      <p className='mb-6'>
        {paid
          ? `سفارش ${order._id} پرداخت شده است. شناسه پیگیری: ${order.paymentRefId || order.paymentResult?.id}`
          : 'وضعیت سفارش پرداخت‌نشده است. برای تلاش دوباره، وارد صفحه سفارش شوید و پرداخت با زرین‌پال را انتخاب کنید.'}
      </p>
      <Link className='underline' href={`/account/orders/${order._id}`}>مشاهده سفارش</Link>
    </main>
  )
}
