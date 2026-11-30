import Link from 'next/link'
import { blogCategories } from '@/lib/blog'
import { getArticleOptions } from '@/lib/blog-links'
import type { Article } from '@/lib/db/models/article.model'
import { ArticleForm, FeaturedImageField, RelatedProducts } from './editor-controls'
import { deleteArticle, saveArticle } from './actions'

const inputClass = 'w-full rounded-lg border px-3 py-2'
const panelClass = 'min-w-0 space-y-4 rounded-xl border bg-white p-4 sm:p-6'

export default async function ArticleEditor({ article }: { article?: Article }) {
  const options = await getArticleOptions()
  const id = article ? String(article._id) : null
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{article ? 'ویرایش مقاله' : 'مقاله جدید'}</h1>
        <Link className="text-sm underline" href="/admin/articles">بازگشت به مقالات</Link>
      </header>
      <ArticleForm action={saveArticle.bind(null, id)}>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section className={panelClass}>
            <h2 className="text-lg font-bold">محتوای مقاله</h2>
            <label className="block space-y-2">
              <span>عنوان</span>
              <input name="title" required maxLength={160} defaultValue={article?.title} className={inputClass} />
            </label>
            <label className="block space-y-2">
              <span>خلاصه</span>
              <textarea name="summary" rows={3} maxLength={320} defaultValue={article?.summary} className={inputClass} />
            </label>
            <label className="block space-y-2">
              <span>متن مقاله</span>
              <textarea name="body" rows={15} maxLength={100000} defaultValue={article?.body}
                aria-describedby="body-help" className={inputClass + ' leading-7'} />
            </label>
            <p id="body-help" className="text-sm leading-7 text-slate-600">
              برای تیتر بخش از <bdi dir="ltr">##</bdi> و برای زیرتیتر از <bdi dir="ltr">###</bdi> استفاده کنید.
              قالب پیوند <bdi dir="ltr">[عنوان](/blog/slug)</bdi> و قالب تصویر
              <bdi dir="ltr"> ![متن جایگزین](/images/file.webp)</bdi> است.
            </p>
            <FeaturedImageField initial={article?.image ?? ''} />
            <label className="block space-y-2">
              <span>متن جایگزین تصویر شاخص</span>
              <input name="imageAlt" maxLength={200} defaultValue={article?.imageAlt} className={inputClass} />
            </label>
          </section>
          <div className="min-w-0 space-y-4">
            <section className={panelClass}>
              <h2 className="text-lg font-bold">تنظیمات انتشار</h2>
              <label className="block space-y-2">
                <span>موضوع</span>
                <select name="category" defaultValue={article?.category} className={inputClass}>
                  {Object.entries(blogCategories).map(([slug, label]) => <option key={slug} value={slug}>{label}</option>)}
                </select>
              </label>
              <label className="block space-y-2">
                <span>نامک (Slug)</span>
                <input name="slug" required dir="ltr" maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  readOnly={Boolean(article?.publishedAt)} defaultValue={article?.slug} className={inputClass} />
              </label>
              <p className="text-sm text-slate-600">حروف کوچک لاتین، عدد و خط تیره. نامک پس از اولین انتشار ثابت است.</p>
              <label className="block space-y-2">
                <span>وضعیت</span>
                <select name="status" defaultValue={article?.status ?? 'draft'} className={inputClass}>
                  <option value="draft">پیش‌نویس</option>
                  <option value="published">منتشرشده</option>
                </select>
              </label>
            </section>
            <section className={panelClass}>
              <h2 className="text-lg font-bold">سئوی مقاله</h2>
              <label className="block space-y-2">
                <span>عنوان متا</span>
                <input name="metaTitle" maxLength={100} defaultValue={article?.metaTitle} className={inputClass} />
              </label>
              <label className="block space-y-2">
                <span>توضیحات متا</span>
                <textarea name="metaDescription" rows={3} maxLength={320}
                  defaultValue={article?.metaDescription} className={inputClass} />
              </label>
            </section>
          </div>
        </div>
        <section className={panelClass}>
          <h2 className="text-lg font-bold">پیوندهای مرتبط</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <details className="space-y-3 rounded-lg border p-3">
              <summary className="cursor-pointer font-medium">محصولات</summary>
              <RelatedProducts choices={options.products} selected={article?.productIds ?? []} />
            </details>
            {[
              { name: 'categoryPaths', label: 'دسته‌بندی‌های فروشگاه', choices: options.categories, selected: article?.categoryPaths },
              { name: 'brandPaths', label: 'برندها', choices: options.brands, selected: article?.brandPaths },
            ].map(({ name, label, choices, selected }) => (
              <details key={name} className="space-y-3 rounded-lg border p-3">
                <summary className="cursor-pointer font-medium">{label}</summary>
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {choices.map(({ href, label }) => <label key={href} className="flex items-start gap-2">
                    <input className="mt-1" type="checkbox" name={name} value={href} defaultChecked={selected?.includes(href)} />
                    <span>{label}</span>
                  </label>)}
                </div>
              </details>
            ))}
          </div>
        </section>
        <button className="rounded-lg bg-slate-900 px-5 py-3 text-white" type="submit">ذخیره مقاله</button>
      </ArticleForm>
      {id && <details className="space-y-3 rounded-xl border border-red-200 bg-white p-4">
        <summary className="cursor-pointer font-medium text-red-800">حذف مقاله</summary>
        <ArticleForm action={deleteArticle.bind(null, id)}>
          <label className="flex items-center gap-2">
            <input required type="checkbox" name="confirm" value="yes" /> حذف دائمی مقاله را تأیید می‌کنم.
          </label>
          <button type="submit" className="rounded-lg bg-red-700 px-4 py-2 text-white">حذف دائمی</button>
        </ArticleForm>
      </details>}
    </div>
  )
}

