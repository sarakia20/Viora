import { BasinSide, sideLabel, sides } from '@/lib/basin'

export type BasinOptions = Record<BasinSide, number | null | undefined>

export default function BasinPicker({ stock, selected, onSelect }: {
  stock: BasinOptions
  selected?: BasinSide
  onSelect: (side: BasinSide) => void
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-slate-900">جهت لگن</legend>
      <div className="grid grid-cols-2 gap-2">
        {sides.map(side => stock[side] != null && (
          <button key={side} type="button" disabled={!stock[side]}
            aria-pressed={selected === side} onClick={() => onSelect(side)}
            className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 border-slate-200 bg-white py-2 text-sm font-medium text-slate-900 enabled:hover:border-slate-500 focus-visible:outline-slate-900 disabled:opacity-50 aria-pressed:border-slate-900 aria-pressed:bg-slate-50">
            <svg aria-hidden="true" width="56" height="32" viewBox="0 0 56 32" fill="none" stroke="currentColor" strokeWidth="1.5">
              <g transform={side === 'left' ? 'translate(56 0) scale(-1 1)' : undefined}>
                <rect x="1" y="2" width="54" height="28" rx="5"/>
                <rect x="25" y="6" width="26" height="20" rx="4" fill="currentColor" fillOpacity=".08"/>
                <circle cx="38" cy="12" r="2"/>
                <path d="M7 9h12M7 14h12M7 19h12M7 24h12" strokeLinecap="round" opacity=".55"/>
              </g>
            </svg>
            {sideLabel[side]}{!stock[side] && ' (ناموجود)'}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
