'use client'

import Image from 'next/image'
import { resolveProductImage } from '@/lib/store-images'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { IOrder } from '@/lib/db/models/order.model'
import { cn, formatDateTime } from '@/lib/utils'
import { formatAdminDateTime } from '@/lib/admin-display'
import { buttonVariants } from '@/components/ui/button'
import ProductPrice from '../product/product-price'
import ActionButton from '../action-button'
import { deliverOrder, updateOrderToPaid } from '@/lib/actions/order.actions'
import { isTipaxShipping, SHIPPING_PAY_ON_DELIVERY } from '@/lib/shipping'

export default function OrderDetailsForm({
  order,
  isAdmin,
  shippingDetails,
}: {
  order: IOrder
  isAdmin: boolean
  shippingDetails?: ReactNode
}) {
  const {
    shippingAddress,
    items,
    itemsPrice,
    shippingPrice,
    totalPrice,
    paymentMethod,
    isPaid,
    paidAt,
    isDelivered,
    deliveredAt,
    expectedDeliveryDate,
  } = order
  const displayDate = (date: Date) =>
    shippingDetails ? formatAdminDateTime(date) : formatDateTime(date).dateTime

  return (
    <div className='grid md:grid-cols-3 md:gap-5'>
      <div className='overflow-x-auto md:col-span-2 space-y-4'>
        <Card>
          <CardContent className='p-4 gap-4'>
            <h2 className='text-xl pb-4'>اطلاعات ارسال</h2>
            {isTipaxShipping(order) && <p>روش ارسال: {order.shippingMethod} — {SHIPPING_PAY_ON_DELIVERY}</p>}
            {shippingDetails ?? (
              <>
                <p>
                  {shippingAddress.fullName} {shippingAddress.phone}
                </p>
                <p>
                  {shippingAddress.street}, {shippingAddress.city},{' '}
                  {shippingAddress.province}, {shippingAddress.postalCode},{' '}
                  {shippingAddress.country}{' '}
                </p>
              </>
            )}

            {isDelivered ? (
              <Badge>
                 تحویل شده در {displayDate(deliveredAt!)}
              </Badge>
            ) : (
              <div>
                {' '}
                <Badge variant='destructive'>تحویل نشده</Badge>
                {expectedDeliveryDate && <div>
                  زمان تقریبی تحویل:{' '}
                  {displayDate(expectedDeliveryDate)}
                </div>}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className='p-4 gap-4'>
            <h2 className='text-xl pb-4'>روش پرداخت</h2>
            <p>{paymentMethod}</p>
            {isPaid ? (
              <Badge> پرداخت شده در {displayDate(paidAt!)}</Badge>
            ) : (
              <Badge variant='destructive'>پرداخت نشده</Badge>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className='p-4   gap-4'>
            <h2 className='text-xl pb-4'>محصولات سفارش</h2>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>محصول</TableHead>
                  <TableHead>تعداد</TableHead>
                  <TableHead>قیمت</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={JSON.stringify([item.clientId, item.slug, item.color, item.size, item.basinSide])}>
                    <TableCell>
                      <Link
                        href={`/product/${item.slug}`}
                        className='flex items-center'
                      >
                        <Image
                          src={resolveProductImage(item.image)}
                          alt={item.name}
                          width={50}
                          height={50}
                        ></Image>
                        <span className='px-2'>
                          {item.name}
                          {item.basinSide && (
                            <span className="mt-2 block w-fit whitespace-nowrap rounded-lg border border-sky-300 bg-sky-50 px-3 py-1 text-sm font-bold text-sky-950">
                              جهت لگن: {item.basinSide === 'right' ? 'لگن راست' : 'لگن چپ'}
                            </span>
                          )}
                          {item.size && <span className='block text-sm'>سایز: <bdi>{item.size}</bdi></span>}
                          {item.color?.trim() && (
                            <span className='mt-1 block text-sm text-muted-foreground'>
                              رنگ: <bdi>{item.color}</bdi>
                            </span>
                          )}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <span className='px-2'>{shippingDetails ? item.quantity.toLocaleString('fa-IR') : item.quantity}</span>
                    </TableCell>
                   <TableCell className='text-right'>
  {item.price.toLocaleString('fa-IR')} تومان
</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
      <div>
        <Card>
          <CardContent className='p-4  space-y-4 gap-4'>
            <h2 className='text-xl pb-4'>خلاصه سفارش</h2>
            {isTipaxShipping(order) && <div className='flex justify-between'><div>روش ارسال</div><div>{order.shippingMethod}</div></div>}
            <div className='flex justify-between'>
              <div>جمع کالاها</div>
              <div>
                {' '}
                <ProductPrice price={itemsPrice} plain />
              </div>
            </div>
            <div className='flex justify-between'>
              <div>هزینه ارسال</div>
              <div>
                {' '}
                {isTipaxShipping(order) ? SHIPPING_PAY_ON_DELIVERY : shippingPrice === 0 ? (
                  'ارسال رایگان'
                ) : (
                  <ProductPrice price={shippingPrice} plain />
                )}
              </div>
            </div>
            <div className='flex justify-between'>
              <div>مبلغ نهایی</div>
              <div>
                {' '}
                <ProductPrice price={totalPrice} plain />
              </div>
            </div>

            {!isPaid && ['Stripe', 'PayPal'].includes(paymentMethod) && (
              <Link
                className={cn(buttonVariants(), 'w-full')}
                href={`/checkout/${order._id}`}
              >
                پرداخت سفارش
              </Link>
            )}

            {isAdmin && !isPaid && paymentMethod === 'Cash On Delivery' && (
              <ActionButton
                caption='ثبت پرداخت'
                action={() => updateOrderToPaid(order._id.toString())}
              />
            )}
            {isAdmin && isPaid && !isDelivered && (!order.inventoryState || order.inventoryState === 'done') && (
              <ActionButton
                caption='ثبت تحویل سفارش'
                action={() => deliverOrder(order._id.toString())}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
