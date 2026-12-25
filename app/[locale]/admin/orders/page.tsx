import { Metadata } from 'next'
import Link from 'next/link'

import { auth } from '@/auth'
import DeleteDialog from '@/components/shared/delete-dialog'
import Pagination from '@/components/shared/pagination'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { deleteOrder, getAllOrders } from '@/lib/actions/order.actions'
import { formatId } from '@/lib/utils'
import { formatAdminDateTime, formatAdminDigits } from '@/lib/admin-display'
import { IOrderList } from '@/types'
import ProductPrice from '@/components/shared/product/product-price'

export const metadata: Metadata = {
  title: 'مدیریت سفارش‌ها',
}

export default async function OrdersPage(props: {
  searchParams: Promise<{ page?: string; userId?: string | string[]; payment?: string | string[] }>
}) {
  const searchParams = await props.searchParams
  const { userId, payment } = searchParams
  const active = payment === 'paid' || payment === 'unpaid' ? payment : 'all'
  const scope = userId === undefined ? {} : { userId: Array.isArray(userId) ? '' : userId }
  const requestedPage = Number(searchParams.page)
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1

  const session = await auth()
  if (session?.user.role !== 'Admin') {
    throw new Error('دسترسی مدیریت لازم است')
  }

  const orders = await getAllOrders({
    page,
    ...scope,
    payment: active,
  })

  return (
    <div dir='rtl' className='space-y-4 text-slate-900'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h1 className='h1-bold'>{userId === undefined ? 'سفارش‌ها' : 'سفارش‌های کاربر'}</h1>
        {userId !== undefined && (
          <Button asChild variant='outline' size='sm'>
            <Link href='/admin/orders'>مشاهده همه سفارش‌ها</Link>
          </Button>
        )}
      </div>

      <div className='overflow-hidden rounded-xl border border-slate-200 bg-white'>
        <nav aria-label='وضعیت پرداخت' className='grid grid-cols-3 border-b border-slate-200 sm:flex sm:gap-3 sm:px-4'>
          {([
            ['all', 'همه سفارش‌ها', 'bg-slate-100 text-slate-700'],
            ['paid', 'پرداخت شده', 'bg-emerald-50 text-emerald-800'],
            ['unpaid', 'پرداخت نشده', 'bg-red-50 text-red-800'],
          ] as const).map(([key, label, color]) => (
            <Link
              key={key}
              href={{ pathname: '/admin/orders', query: key === 'all' ? scope : { ...scope, payment: key } }}
              prefetch={false}
              aria-current={active === key ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 border-b-2 py-3 text-xs font-medium hover:bg-slate-50 sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${
                active === key ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-600'
              }`}
            >
              {label}
              <span className={`min-w-6 rounded-full px-2 py-0.5 text-center text-xs ${color}`}>
                {formatAdminDigits(String(orders.counts[key]))}
              </span>
            </Link>
          ))}
        </nav>
        {orders.data.length > 0 && (
          <p id='orders-scroll' className='border-b border-slate-100 px-4 py-2 text-xs text-slate-600 md:hidden'>
            برای دیدن همه ستون‌ها، جدول را افقی بکشید.
          </p>
        )}
        <Table aria-describedby={orders.data.length ? 'orders-scroll' : undefined} className='[&_td]:px-4 [&_td]:py-3 [&_th]:bg-slate-50 [&_th]:px-4 [&_th]:text-right [&_th]:text-slate-700'>
          <TableHeader>
            <TableRow>
              <TableHead>گیرنده</TableHead>
              <TableHead>خریدار</TableHead>
              <TableHead>شناسه</TableHead>
              <TableHead>تاریخ</TableHead>
              <TableHead>مبلغ کل</TableHead>
              <TableHead>پرداخت</TableHead>
              <TableHead>ارسال</TableHead>
              <TableHead>عملیات</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {!orders.data.length && (
              <TableRow>
                <TableCell colSpan={8} className='h-24 text-center text-slate-600'>
                  سفارشی یافت نشد
                </TableCell>
              </TableRow>
            )}
            {orders.data.map((order: IOrderList) => (
              <TableRow key={order._id}>
                <TableCell>
                  <Link href={`/admin/orders/${order._id}`} className='font-semibold text-slate-900 hover:underline'>
                    {order.shippingAddress?.fullName?.trim() || 'ثبت نشده'}
                  </Link>
                  <div className='mt-1 text-xs text-slate-600'>
                    {order.shippingAddress?.phone?.trim()
                      ? <bdi dir='ltr'>{formatAdminDigits(order.shippingAddress.phone)}</bdi>
                      : 'ثبت نشده'}
                  </div>
                </TableCell>
                <TableCell>
                  {order.user ? order.user.name?.trim() || 'ثبت نشده' : 'کاربر حذف‌شده'}
                </TableCell>
                <TableCell><bdi dir='ltr'>{formatAdminDigits(formatId(order._id))}</bdi></TableCell>

                <TableCell>
                  {order.createdAt ? formatAdminDateTime(order.createdAt) : 'ثبت نشده'}
                </TableCell>

                <TableCell>
                  <ProductPrice price={order.totalPrice} plain />
                </TableCell>

                <TableCell>
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                    order.isPaid ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'
                  }`}>
                    {order.isPaid ? 'پرداخت شده' : 'پرداخت نشده'}
                  </span>
                  {(order.verificationDue || order.inventoryState === 'settling') && (
                    <div className="mt-2 rounded-lg border border-amber-400 bg-amber-50 p-2 text-sm font-bold text-amber-950">
                      {order.isPaid ? 'پرداخت موفق • کسری یا خطای موجودی • ارسال نشود' : 'در انتظار تأیید درگاه'}
                    </div>
                  )}
                  {order.isPaid && order.paidAt && (
                    <div className='mt-1 text-xs text-slate-600'>{formatAdminDateTime(order.paidAt)}</div>
                  )}
                </TableCell>

                <TableCell>
                  {order.isDelivered && order.deliveredAt
                    ? formatAdminDateTime(order.deliveredAt)
                    : 'ارسال نشده'}
                </TableCell>

                <TableCell>
                  <div className='flex gap-2'>
                    <Button asChild variant='outline' size='sm'>
                      <Link href={`/admin/orders/${order._id}`}>جزئیات</Link>
                    </Button>
                    <DeleteDialog id={order._id} action={deleteOrder} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {orders.totalPages > 1 && (
          <div className='p-4'>
            <Pagination page={page} totalPages={orders.totalPages!} />
          </div>
        )}
      </div>
    </div>
  )
}
