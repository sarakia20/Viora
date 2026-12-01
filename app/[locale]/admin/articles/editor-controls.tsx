'use client'

import { startTransition, useActionState, useState } from 'react'
import { UploadButton } from '@/lib/uploadthing'

type Action = (state: { error?: string }, data: FormData) => Promise<{ error?: string }>

export function ArticleForm({ action, children }: { action: Action; children: React.ReactNode }) {
  const [state, save, pending] = useActionState(action, {})
  return (
    <form action={save} className="space-y-4" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      startTransition(() => save(data))
    }}>
      <fieldset className="min-w-0 space-y-4" disabled={pending}>{children}</fieldset>
      {pending && <p role="status">در حال ذخیره تغییرات…</p>}
      {state.error && <p role="alert" className="whitespace-pre-line rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{state.error}</p>}
    </form>
  )
}

export function FeaturedImageField({ initial }: { initial: string }) {
  const [image, setImage] = useState(initial)
  const [error, setError] = useState('')
  return (
    <div className="space-y-2">
      <label className="block space-y-2">
        <span>نشانی تصویر شاخص</span>
        <input name="image" dir="ltr" value={image} maxLength={500}
          onChange={(event) => setImage(event.target.value)}
          className="w-full rounded-lg border px-3 py-2" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <UploadButton endpoint="articleImageUploader"
          content={{ button: 'بارگذاری تصویر', allowedContent: 'حداکثر ۴ مگابایت' }}
          onUploadBegin={() => setError('')}
          onClientUploadComplete={(files) => {
            if (files[0]) setImage(files[0].ufsUrl)
          }}
          onUploadError={() => setError('بارگذاری تصویر انجام نشد. دوباره تلاش کنید.')} />
        {error && <p className="text-red-800" role="alert">{error}</p>}
      </div>
    </div>
  )
}

export function RelatedProducts({ choices, selected }: {
  choices: { id: string; name: string }[]; selected: string[]
}) {
  const [search, setSearch] = useState('')
  return (
    <div className="space-y-3">
      <label className="block space-y-2">
        <span>جست‌وجوی محصولات</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)}
          className="w-full rounded-lg border px-3 py-2" />
      </label>
      <div className="max-h-56 space-y-2 overflow-y-auto">
        {choices.map(({ id, name }) => (
          <label key={id} hidden={!name.toLowerCase().includes(search.trim().toLowerCase())}
            className="items-start gap-2 [&:not([hidden])]:flex">
            <input className="mt-1" type="checkbox" name="productIds" value={id} defaultChecked={selected.includes(id)} />
            <span>{name}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

