import ColorSwatch, { colorOptionClassName, colorOptionsClassName } from './color-swatch'
import { Button } from '@/components/ui/button'
import { IProduct } from '@/lib/db/models/product.model'
import Link from 'next/link'
import { getLegacySelectionHref, getProductOptions } from '@/lib/product-selection-url'

export default function SelectVariant({
  product,
  size,
  color,
}: {
  product: IProduct
  color: string
  size: string
}) {
  const colors = getProductOptions(product.colors)
  const sizes = getProductOptions(product.sizes)
  const selectedColor = colors.includes(color) ? color : colors[0]
  const selectedSize = sizes.includes(size) ? size : sizes[0]

  return (
    <div className='space-y-4'>
      {sizes.length > 0 && (
        <div className='space-y-2'>
          <div className='font-medium'>سایز:</div>

          <div className='flex flex-wrap gap-2'>
            {sizes.map((x: string) => (
              <Button
                asChild
                variant='outline'
                className={
                  selectedSize === x
                    ? 'border-2 border-slate-900 bg-slate-50 rounded-xl'
                    : 'border-2 border-slate-200 rounded-xl'
                }
                key={x}
              >
                <Link
                  replace
                  scroll={false}
                  href={getLegacySelectionHref(selectedColor, x)}
                >
                  {x}
                </Link>
              </Button>
            ))}
          </div>
        </div>
      )}

      {colors.length > 0 && (
        <div className='space-y-2'>
          <div className='text-sm text-slate-500'>رنگ: <span className='font-semibold text-slate-900'>{selectedColor}</span></div>

          <div className={colorOptionsClassName}>
            {colors.map((x: string) => (
              <Button
                key={x}
                asChild
                variant='outline'
                className={colorOptionClassName(selectedColor === x)}
              >
                <Link
                  title={x}
                  aria-label={x}
                  aria-current={selectedColor === x ? 'true' : undefined}
                  replace
                  scroll={false}
                  href={getLegacySelectionHref(x, selectedSize)}
                >
                  <ColorSwatch name={x} />
                </Link>
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
