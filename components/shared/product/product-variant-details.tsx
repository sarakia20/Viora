'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { drainColor, drainDiscount, visibleDrainRows, hasDrainOptions } from '@/lib/linear-drain'
import { Check } from 'lucide-react'
import { IProduct } from '@/lib/db/models/product.model'
import { generateId, round2 } from '@/lib/utils'
import { DEFAULT_PRODUCT_VARIANT_INDEX, getProductImageAlt, getProductVariant, getVariantImage, getVariantSelection } from '@/lib/product-variant'
import { getProductOptions, updateProductVariantUrl } from '@/lib/product-selection-url'
import { getProductStock, hasProductPrice } from '@/lib/product-display'
import { PRODUCT_IMAGE_PLACEHOLDER } from '@/lib/store-images'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { basinStock } from '@/lib/basin'
import AddToCart from './add-to-cart'
import ProductGallery from './product-gallery'
import ProductPrice from './product-price'
import RatingSummary from './rating-summary'
import ColorSwatch, { colorOptionClassName, colorOptionsClassName } from './color-swatch'

export default function ProductVariantDetails({
  product,
  initialSize,
  brandUrl,
  initialVariantIndex = DEFAULT_PRODUCT_VARIANT_INDEX,
  highlights,
  highlightsUnderTitle = false,
}: {
  product: IProduct
  initialSize: string
  brandUrl?: string
  initialVariantIndex?: number
  highlights?: ReactNode
  highlightsUnderTitle?: boolean
}) {
  const t = useTranslations()
  const variants = product.variants ?? []
  const combined = hasDrainOptions(product)
  const options = combined ? visibleDrainRows(variants) : variants
  const initialIndex = combined && !options.includes(variants[initialVariantIndex])
    ? variants.indexOf(options.find(row => row.size === initialSize) ?? options[0])
    : initialVariantIndex
  const [selectedVariantIndex, setSelectedVariantIndex] = useState(initialIndex)
  const colorLabel = (color: string) => combined ? drainColor(color) : color
  const [legacySize, setSelectedSize] = useState(initialSize)
  const selectedVariant = getProductVariant(product, selectedVariantIndex)

  if (!selectedVariant || (combined && !options.length)) return null

  const selectedSize = combined ? selectedVariant.size : legacySize
  const selections = variants.map(getVariantSelection)
  const sizes = combined ? [...new Set(options.map(row => row.size!))] : getProductOptions(product.sizes)
  const hasQualityGrades = !combined && selections.every(({ key }) => key === 'grade')
  const selectedGrade = selections[selectedVariantIndex]?.label
  const galleryImage = getVariantImage(product.slug, selectedVariant)
  const image = galleryImage || product.images[0] || PRODUCT_IMAGE_PLACEHOLDER
  const galleryImages = galleryImage ? [galleryImage] : product.images

  function selectVariant(index: number) {
    setSelectedVariantIndex(index)
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    const requestedSize = url.searchParams.get('size')
    const size = combined ? variants[index].size
      : requestedSize !== null && sizes.includes(requestedSize) ? selectedSize : undefined
    window.history.replaceState(null, '', updateProductVariantUrl(url, selections[index], size, sizes))
  }

  function selectSize(size: string) {
    if (combined) {
      const rows = options.filter(row => row.size === size)
      const next = rows.find(row => row.color === selectedVariant?.color)
        ?? rows.find(row => row.countInStock) ?? rows[0]
      if (next) selectVariant(variants.indexOf(next))
      return
    }
    setSelectedSize(size)
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    window.history.replaceState(null, '', updateProductVariantUrl(url, selections[selectedVariantIndex], size, sizes))
  }

  const sizeButtons = sizes.length > 0 && (
    <div className='mt-2 space-y-2'>
      <div className='font-medium'>سایز:</div>
      <div className='flex flex-wrap gap-2'>
        {sizes.map((size) => (
          <button
            key={size}
            type='button'
            onClick={() => selectSize(size)}
            aria-pressed={selectedSize === size}
            className={
              selectedSize === size
                ? 'rounded-xl border-2 border-slate-900 bg-slate-50 px-4 py-2 text-sm font-medium'
                : 'rounded-xl border-2 border-slate-200 bg-white px-4 py-2 text-sm font-medium hover:border-slate-400'
            }
          >
            {size}
          </button>
        ))}
      </div>
    </div>
  )

  const stock = getProductStock(product, selectedVariant)
  const isInStock = stock > 0 && (!combined || (!!selectedSize && !selectedVariant.usesProductStock))

  return (
    <div className='grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(260px,0.8fr)] lg:gap-8'>
      <div className='min-w-0'>
        <ProductGallery
          key={galleryImage || image}
          images={galleryImages}
          productName={getProductImageAlt(product, galleryImage || hasQualityGrades ? selectedVariant : undefined)}
        />
      </div>

      <div className='flex min-w-0 w-full flex-col gap-6 lg:py-4'>
        <div className='flex flex-col gap-3'>
          <p className='w-fit rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600'>
            برند: {brandUrl ? <Link href={brandUrl} className='hover:underline'>{product.brand}</Link> : product.brand}
          </p>

          <h1 className='text-xl font-bold leading-relaxed text-slate-900 lg:text-2xl'>{product.name}</h1>
          {highlightsUnderTitle && highlights}

          <RatingSummary
            avgRating={product.avgRating}
            numReviews={product.numReviews}
            asPopover
            ratingDistribution={product.ratingDistribution}
          />

          <Separator />
        </div>

        {combined && !highlightsUnderTitle && highlights}
        {combined && sizeButtons}

        {hasQualityGrades ? (
          <fieldset className='min-w-0'>
            <legend className='mb-2 text-sm font-semibold text-slate-900'>
              درجه کیفیت محصول: <span aria-live='polite'>{selectedGrade}</span>
            </legend>
            <div className='flex flex-wrap gap-2'>
              {selections.map(({ label }, index) => {
                const isSelected = selectedVariantIndex === index

                return (
                  <button
                    key={`${label}-${index}`}
                    type='button'
                    onClick={() => selectVariant(index)}
                    aria-pressed={isSelected}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-sm font-medium text-slate-900 focus-visible:outline-slate-900 ${isSelected ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white hover:border-slate-500'}`}
                  >
                    {label}
                    <Check className={isSelected ? 'size-4' : 'invisible size-4'} aria-hidden='true' />
                  </button>
                )
              })}
            </div>
          </fieldset>
        ) : (
          <div className='space-y-2'>
            <div className='text-sm text-slate-500'>رنگ: <span className='font-semibold text-slate-900' aria-live='polite'>{colorLabel(selectedVariant.color)}</span></div>
            <div className={colorOptionsClassName}>
              {variants.map((variant, index) => (!combined || (variant.size === selectedSize && options.includes(variant))) && (
                <button
                  key={`${variant.color}-${index}`}
                  type='button'
                  onClick={() => selectVariant(index)}
                  aria-pressed={selectedVariantIndex === index}
                  aria-label={colorLabel(variant.color)}
                  title={colorLabel(variant.color)}
                  className={colorOptionClassName(selectedVariantIndex === index)}
                >
                  <ColorSwatch name={variant.color} />
                </button>
              ))}
            </div>
          </div>
        )}

        {!combined && sizeButtons}

        {!combined && !highlightsUnderTitle && highlights}
      </div>

      <div className='lg:sticky lg:top-40 lg:self-start'>
        <Card className='rounded-2xl border-slate-200 bg-slate-50/70 shadow-none'>
          <CardContent className='flex flex-col gap-5 p-5 sm:p-6'>
            <div className='text-sm text-slate-500'>قیمت فروش</div>
            <div aria-live='polite' aria-atomic='true'>
              <ProductPrice
                detail
                price={selectedVariant.price}
                listPrice={selectedVariant.listPrice}
                discountPercent={combined
                  ? drainDiscount(selectedVariant.price, selectedVariant.listPrice)
                  : selectedVariant.discountPercent}
              />
              {combined && !selectedVariant.price && selectedVariant.listPrice > 0 && (
                <p className="text-sm">قیمت مصرف‌کننده: {selectedVariant.listPrice.toLocaleString('fa-IR')} تومان</p>
              )}
            </div>

            {!combined && isInStock && stock <= 3 && (
                <div className='text-destructive font-bold'>
                  {t('Product.Only X left in stock - order soon', {
                    count: stock,
                  })}
                </div>
              )}

            <div
              className={
                isInStock
                  ? 'text-green-700 text-xl'
                  : 'text-destructive text-xl'
              }
            >
              {isInStock ? (combined ? 'موجودی: ' + stock.toLocaleString('fa-IR') + ' عدد' : 'موجود') : 'ناموجود'}
            </div>

            {((isInStock && hasProductPrice(selectedVariant.price)) || basinStock(product)) && (
              <div className='flex justify-center items-center'>
                <AddToCart
                  basin={basinStock(product, stock)}
                  key={`${selectedVariantIndex}-${selectedSize}`}
                  item={{
                    clientId: generateId(),
                    product: product._id.toString(),
                    countInStock: stock,
                    name: product.name,
                    slug: product.slug,
                    category: product.category,
                    price: round2(selectedVariant.price),
                    quantity: 1,
                    image,
                    size: selectedSize,
                    color: selectedVariant.color,
                  }}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
