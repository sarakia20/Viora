import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { getSubCategoryHref, hoodLabel } from '@/lib/store-category-menu'

export function HoodMenu({ types, open, toggle, close }: {
  types: string[]
  open: boolean
  toggle: () => void
  close?: () => void
}) {
  return (
    <div className='self-start rounded-lg bg-slate-50 text-sm text-slate-800'>
      <button type='button' aria-expanded={open} onClick={toggle}
        className='flex w-full items-center justify-between px-3 py-3 font-bold'>
        هود
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className='mr-3 border-r border-slate-200 bg-white'>
          <Link className='block p-2 hover:underline' onClick={close}
            href={`/search?category=${encodeURIComponent('هود')}`}>همه هودها</Link>
          {types.map(type => (
            <Link key={type} className='block p-2 hover:underline' onClick={close}
              href={getSubCategoryHref('هود', type)}>{hoodLabel(type)}</Link>
          ))}
        </div>
      )}
    </div>
  )
}
