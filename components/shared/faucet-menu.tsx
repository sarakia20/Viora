'use client'

import { ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { useId, useState } from 'react'
import { faucetCategory, faucetGroups, type getVisibleFaucetGroups } from '@/lib/faucet-catalog'
import { getSubCategoryHref } from '@/lib/store-category-menu'

const styles = {
  card: {
    group: '',
    toggle: 'min-h-9 rounded-md px-2 py-1 text-xs font-semibold hover:bg-white sm:text-sm',
    list: 'ms-2 border-s border-slate-200',
    link: 'min-h-9 rounded-md px-2 py-1 text-xs text-slate-700 hover:bg-white sm:text-sm',
  },
  mobile: {
    group: 'overflow-hidden rounded-xl bg-slate-50',
    toggle: 'min-h-11 px-3 py-3 text-sm font-medium text-slate-800',
    list: 'border-t border-slate-200 bg-white px-3 py-2',
    link: 'border-b border-slate-100 py-3 ps-3 text-sm text-slate-600 hover:text-slate-900',
  },
  desktop: {
    group: 'self-start',
    toggle: 'rounded-lg border-s-2 border-slate-900 px-3 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50',
    list: 'ms-5 mt-1 space-y-1 border-s border-slate-200 ps-4',
    link: 'rounded-md px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-slate-900',
  },
}

type FaucetMenuProps = { variant: 'card' } | {
  variant: 'mobile' | 'desktop'
  groups: ReturnType<typeof getVisibleFaucetGroups>
  onNavigate?: () => void
}

export default function FaucetMenu(props: FaucetMenuProps) {
  const { variant } = props
  const groups = props.variant === 'card' ? faucetGroups : props.groups
  const onNavigate = props.variant === 'card' ? undefined : props.onNavigate
  const id = useId()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const style = styles[variant]

  return (
    <ul className={variant === 'desktop' ? 'grid grid-cols-2 gap-x-12 gap-y-3' : variant === 'mobile' ? 'space-y-2 pb-4' : ''}>
      {groups.map(({ title, all, children }, index) => {
        const isOpen = Boolean(expanded[title])
        const panelId = `${id}-${index}`

        return (
          <li key={title} className={style.group}>
            <button
              type='button'
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setExpanded((previous) => ({ ...previous, [title]: !previous[title] }))}
              className={`flex w-full items-center justify-between gap-1 text-start ${style.toggle}`}
            >
              {title}
              <ChevronDown aria-hidden='true' className={`h-4 w-4 shrink-0 text-slate-600 motion-safe:transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            <ul id={panelId} hidden={!isOpen} className={style.list}>
              {(variant === 'card' ? children : [all, ...children]).map((label) => (
                <li key={label} className='last:[&>a]:border-b-0'>
                  <Link href={getSubCategoryHref(faucetCategory, label)} onClick={onNavigate} className={`flex items-center ${style.link}`}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        )
      })}
    </ul>
  )
}
