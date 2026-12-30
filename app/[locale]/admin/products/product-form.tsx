'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { sides, sideLabel, exemptSink, splitStock, totalStock } from '@/lib/basin'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { createProduct, updateProduct } from '@/lib/actions/product.actions'
import { IProduct } from '@/lib/db/models/product.model'
import { UploadButton } from '@/lib/uploadthing'
import { ProductInputSchema, ProductUpdateSchema } from '@/lib/validator'
import { Checkbox } from '@/components/ui/checkbox'
import { toSlug } from '@/lib/utils'
import { IProductInput } from '@/types'

import { useState } from 'react'
import { drainDiscount, hasDrainOptions, isLinearDrain } from '@/lib/linear-drain'

const productDefaultValues: IProductInput = {
  name: '',
  slug: '',
  category: '',
  subCategory: '',
  images: [],
  brand: '',
  description: '',
  price: 0,
  listPrice: 0,
  countInStock: 0,
  numReviews: 0,
  avgRating: 0,
  numSales: 0,
  isPublished: true,
  tags: [],
  sizes: [],
  colors: [],
  ratingDistribution: [],
  reviews: [],
}

const ProductForm = ({
  type,
  product,
  productId,
}: {
  type: 'Create' | 'Update'
  product?: IProduct
  productId?: string
}) => {
  const router = useRouter()

  const form = useForm<IProductInput>({
    resolver:
      type === 'Update'
        ? zodResolver(ProductUpdateSchema)
        : zodResolver(ProductInputSchema),
    defaultValues:
      product && type === 'Update'
        ? { ...product, ...(product.category === 'سینک' ? { singleBowlNoDrainer: exemptSink(product) } : {}) }
        : productDefaultValues,
  })

  const values = form.watch()
  const directional = splitStock(values)
  const [convert, setConvert] = useState(false)
  const linear = isLinearDrain(values.subCategory)
  const combined = linear && (convert || type === 'Create' || hasDrainOptions(values))
  const { toast } = useToast()
  async function onSubmit(values: IProductInput) {
    if (combined && !values.variants?.length) {
      toast({ variant: 'destructive', description: 'حداقل یک ترکیب سایز و رنگ لازم است' })
      return
    }
    if (type === 'Create') {
      const res = await createProduct(values)
      if (!res.success) {
        toast({
          variant: 'destructive',
          description: res.message,
        })
      } else {
        toast({
          description: res.message,
        })
        router.push(`/admin/products`)
      }
    }
    if (type === 'Update') {
      if (!productId) {
        router.push(`/admin/products`)
        return
      }
      const { sortOrder, ...fields } = values
      const priorityChanged = (sortOrder ?? null) !== (product?.sortOrder ?? null)
      const res = await updateProduct({
        ...fields,
        _id: productId,
        inventoryVersion: product?.inventoryVersion,
        ...(priorityChanged ? { sortOrder: sortOrder ?? null } : {}),
      })
      if (!res.success) {
        toast({
          variant: 'destructive',
          description: res.message,
        })
      } else {
        router.push(`/admin/products`)
      }
    }
  }
  const images = form.watch('images')

  return (
    <Form {...form}>
      <form
        method='post'
        onSubmit={form.handleSubmit(onSubmit)}
        className='space-y-8'
      >
        <FormField
          control={form.control}
          name='sortOrder'
          render={({ field }) => (
            <FormItem>
              <FormLabel>اولویت نمایش</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  type='number'
                  step={1}
                  value={field.value ?? ''}
                  onChange={(event) => field.onChange(
                    event.currentTarget.value === '' ? null : event.currentTarget.valueAsNumber
                  )}
                />
              </FormControl>
              <FormDescription>عدد کوچک‌تر بالاتر نمایش داده می‌شود. مقدار خالی از ترتیب پایه استفاده می‌کند.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className='flex flex-col gap-5 md:flex-row'>
          <FormField
            control={form.control}
            name='name'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>نام محصول</FormLabel>
                <FormControl>
                  <Input placeholder='نام محصول را وارد کنید' {...field} />
                </FormControl>

                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name='slug'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>آدرس محصول</FormLabel>

                <FormControl>
                  <div className='relative'>
                    <Input
                      placeholder='آدرس محصول را وارد کنید'
                      className='pl-8'
                      {...field}
                    />
                    <button
                      type='button'
                      onClick={() => {
                        form.setValue('slug', toSlug(form.getValues('name')))
                      }}
                      className='absolute right-2 top-2.5'
                    >
                      تولید خودکار
                    </button>
                  </div>
                </FormControl>

                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className='flex flex-col gap-5 md:flex-row'>
          <FormField
            control={form.control}
            name='category'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>دسته‌بندی</FormLabel>
                <FormControl>
                  <Input placeholder='دسته‌بندی محصول' {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name='subCategory'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>زیر دسته‌بندی</FormLabel>
                <FormControl>
                  <Input placeholder='مثلا: گرانیتی' {...field} />
                </FormControl>
                <FormDescription>
                  اگر محصول زیر دسته‌بندی ندارد، خالی بگذارید.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name='brand'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>برند</FormLabel>
                <FormControl>
                  <Input placeholder='برند محصول' {...field} />
                </FormControl>

                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        {linear && !combined && (
          <Button type="button" variant="outline" onClick={() => setConvert(true)}>
            تعریف ترکیب سایز و رنگ
          </Button>
        )}
        {combined ? (
          <fieldset className="space-y-3 rounded-xl border p-4">
            <legend>ترکیب‌های سایز و رنگ</legend>
            <p className="text-sm">قیمت‌ها به تومان است. برای ترکیب ناموجود، موجودی را صفر وارد کنید.</p>
            {values.variants?.map((row, index) => (
              <div key={index} className="grid gap-3 border-b pb-3 sm:grid-cols-2 lg:grid-cols-3">
                {(['size', 'color', 'image', 'price', 'listPrice', 'countInStock'] as const).map((key, i) => (
                  <label key={key} className="text-sm">
                    {['سایز', 'رنگ', 'مسیر تصویر', 'قیمت فروش', 'قیمت مصرف‌کننده', 'موجودی'][i]}
                    <Input required type={i < 3 ? 'text' : 'number'} min={i === 5 ? 0 : 1}
                      {...form.register(`variants.${index}.${key}`, { valueAsNumber: i >= 3 })} />
                  </label>
                ))}
                <p className="text-sm" aria-live="polite">
                  {drainDiscount(row.price, row.listPrice) === undefined
                    ? 'قیمت فروش باید مثبت و حداکثر برابر قیمت مصرف‌کننده باشد.'
                    : 'تخفیف: ' + drainDiscount(row.price, row.listPrice) + '٪'}
                </p>
                <Button type="button" variant="outline" disabled={values.variants?.length === 1} onClick={() =>
                  form.setValue('variants', values.variants?.filter((_, j) => j !== index))}>حذف ترکیب</Button>
              </div>
            ))}
            <Button type="button" onClick={() => form.setValue('variants', [
              ...(values.variants ?? []), { size: '', color: '', image: '', price: 0, listPrice: 0, countInStock: 0 },
            ])}>افزودن ترکیب</Button>
          </fieldset>
        ) : (
        <div className='flex flex-col gap-5 md:flex-row'>
          <FormField
            control={form.control}
            name='listPrice'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>قیمت قبل از تخفیف</FormLabel>
                <FormControl>
                  <Input placeholder='Enter product list price' {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='price'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>قیمت فروش</FormLabel>
                <FormControl>
                  <Input placeholder='Enter product price' {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name='countInStock'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>موجودی انبار</FormLabel>
                <FormControl>
                  <Input
                    type='number'
                    placeholder='تعداد موجودی'
                    {...field}
                    readOnly={!!directional}
                    value={directional ? totalStock(values) : field.value}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        )}
        {values.category === 'سینک' && (
          <fieldset className="space-y-3 rounded-xl border p-4">
            <legend>جهت لگن</legend>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={exemptSink(values)} onChange={event => {
                form.setValue('singleBowlNoDrainer', event.target.checked, { shouldDirty: true })
                if (event.target.checked && directional) {
                  form.setValue('countInStock', totalStock(values))
                  form.setValue('rightStock', null)
                  form.setValue('leftStock', null)
                }
              }} />
              تک‌لگن بدون سینی است (انتخاب جهت غیرفعال شود)
            </label>
            {!exemptSink(values) && <>
              <p className="text-sm text-slate-600">انتخاب جهت حتی برای سینک دولگنه متقارن الزامی است. تا تعیین موجودی مستقل، موجودی قبلی بین هر دو جهت مشترک است.</p>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={directional} onChange={event => {
                  if (!event.target.checked) form.setValue('countInStock', totalStock(values))
                  for (const key of ['rightStock', 'leftStock'] as const)
                    form.setValue(key, event.target.checked ? 0 : null, { shouldDirty: true })
                }} />
                موجودی مستقل برای هر جهت
              </label>
              {directional && sides.map(side => (
                <FormField key={side} control={form.control} name={side === 'right' ? 'rightStock' : 'leftStock'} render={({ field }) => (
                  <FormItem>
                    <FormLabel>موجودی {sideLabel[side]}</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="1" required value={Number.isNaN(field.value) ? '' : field.value ?? 0}
                        onChange={event => field.onChange(event.target.valueAsNumber)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              ))}
            </>}

          </fieldset>
        )}
        {!combined && <div className='flex flex-col gap-5 md:flex-row'>
  <FormField
    control={form.control}
    name='colors'
    render={({ field }) => (
      <FormItem className='w-full'>
        <FormLabel>رنگ‌ها</FormLabel>
        <FormControl>
          <Input
            placeholder='مثلا: سفید, مشکی, طلامات'
            value={field.value?.join(', ') || ''}
            onChange={(e) =>
              field.onChange(
                e.target.value
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean)
              )
            }
          />
        </FormControl>
        <FormDescription>
          رنگ‌ها را با کاما جدا کنید.
        </FormDescription>
        <FormMessage />
      </FormItem>
    )}
  />

  <FormField
    control={form.control}
    name='sizes'
    render={({ field }) => (
      <FormItem className='w-full'>
        <FormLabel>سایزها</FormLabel>
        <FormControl>
          <Input
            placeholder='مثلا: کوچک, متوسط, بزرگ'
            value={field.value?.join(', ') || ''}
            onChange={(e) =>
              field.onChange(
                e.target.value
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean)
              )
            }
          />
        </FormControl>
        <FormDescription>
          اگر محصول سایز ندارد، خالی بگذارید.
        </FormDescription>
        <FormMessage />
      </FormItem>
    )}
  />
</div>}

        <div className='flex flex-col gap-5 md:flex-row'>
          <FormField
            control={form.control}
            name='images'
            render={() => (
              <FormItem className='w-full'>
                <FormLabel>تصاویر محصول</FormLabel>
                <Card>
                  <CardContent className='space-y-2 mt-2 min-h-48'>
                    <div className='flex justify-start items-center space-x-2'>
                      {images.map((image: string) => (
                        <Image
                          key={image}
                          src={image}
                          alt='product image'
                          className='w-20 h-20 object-cover object-center rounded-sm'
                          width={100}
                          height={100}
                        />
                      ))}
                      <FormControl>
                        <UploadButton
                          endpoint='imageUploader'
                          onClientUploadComplete={(res: { url: string }[]) => {
                            form.setValue('images', [...images, res[0].url])
                          }}
                          onUploadError={(error: Error) => {
                            toast({
                              variant: 'destructive',
                              description: `ERROR! ${error.message}`,
                            })
                          }}
                        />
                      </FormControl>
                    </div>
                  </CardContent>
                </Card>

                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div>
          <FormField
            control={form.control}
            name='description'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>توضیحات محصول</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder='توضیحات محصول را وارد کنید'
                    className='resize-none'
                    {...field}
                  />
                </FormControl>
               
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div>
          <FormField
            control={form.control}
            name='isPublished'
            render={({ field }) => (
              <FormItem className='space-x-2 items-center'>
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
                <FormLabel>نمایش در سایت</FormLabel>
              </FormItem>
            )}
          />
        </div>
        <div>
          <Button
            type='submit'
            size='lg'
            disabled={form.formState.isSubmitting}
            className='button col-span-2 w-full'
          >
            {form.formState.isSubmitting
  ? 'در حال ذخیره...'
  : type === 'Create'
  ? 'افزودن محصول'
  : 'بروزرسانی محصول'}
          </Button>
        </div>
      </form>
    </Form>
  )
}

export default ProductForm
