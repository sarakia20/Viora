import Link from 'next/link'
import { Instagram, MapPin, Phone, Send } from 'lucide-react'
import { BlogJsonLd } from '@/components/shared/blog/blog-breadcrumb'
import { publicMetadata } from '@/lib/public-seo'
import { getAbsoluteUrl } from '@/lib/site-url'
import {
  CONTACT_PATH, STORE_ADDRESS, STORE_CITY, STORE_LABEL, STORE_LOGO, STORE_PHONE,
  STORE_PHONE_HREF, STORE_SOCIAL,
} from '@/lib/store-brand'
import { STORE_ENTITY_ID } from '@/lib/store-schema'

const title = `تماس با ${STORE_LABEL} | مراجعه حضوری در ${STORE_CITY}`
const description = `آدرس و شماره تماس ${STORE_LABEL} در ${STORE_CITY} برای خرید تجهیزات ساختمان و آشپزخانه و استعلام بازسازی، اجرا و تأمین متریال.`
export const metadata = publicMetadata({ title, description, path: CONTACT_PATH, images: [STORE_LOGO] })

const catalogLinks = [
  ['شیرآلات', '/category/faucets'],
  ['چینی‌آلات بهداشتی', '/category/sanitary-ware'],
  ['تجهیزات آشپزخانه', '/category/kitchen-equipment'],
]

export default function ContactPage() {
  return (
    <div dir="rtl" className="mx-auto w-full max-w-5xl space-y-6 py-3 sm:py-6">
      <nav aria-label="مسیر صفحه" className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
        <Link href="/" className="hover:underline">خانه</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">تماس با ما</span>
      </nav>
      <header className="rounded-3xl bg-slate-900 p-6 text-white sm:p-10">
        <h1 className="text-3xl font-bold sm:text-4xl">تماس با ویورا</h1>
        <p className="mt-4 max-w-2xl leading-8 text-slate-200">
          برای انتخاب تجهیزات ساختمان، آشپزخانه و سرویس بهداشتی، با فروشگاه ویورا در {STORE_CITY} تماس بگیرید یا حضوری مراجعه کنید.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-xl font-bold">اطلاعات مراجعه حضوری</h2>
          <div className="flex items-start gap-3">
            <MapPin aria-hidden="true" className="mt-1 size-5 shrink-0 text-slate-600" />
            <div>
              <h3 className="font-semibold">آدرس فروشگاه</h3>
              <address className="mt-1 not-italic leading-8 text-slate-700">{STORE_ADDRESS}</address>
            </div>
          </div>
          <a href={STORE_PHONE_HREF} className="inline-flex items-center gap-3 rounded-lg bg-slate-900 px-4 py-3 font-medium text-white hover:bg-slate-700">
            <Phone aria-hidden="true" className="size-4" />
            <span>تماس با فروشگاه</span>
            <bdi dir="ltr">{STORE_PHONE}</bdi>
          </a>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-xl font-bold">بازسازی، اجرا و تأمین متریال</h2>
          <p className="leading-8 text-slate-700">
            اگر برای پروژهٔ بازسازی به دنبال انتخاب متریال هستید یا دربارهٔ امکان اجرا سؤال دارید، جزئیات پروژه و اقلام موردنیاز را با ویورا در میان بگذارید.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={STORE_SOCIAL.instagram} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 hover:bg-slate-50">
              <Instagram aria-hidden="true" className="size-4" /> اینستاگرام ویورا
            </a>
            <a href={STORE_SOCIAL.telegram} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 hover:bg-slate-50">
              <Send aria-hidden="true" className="size-4" /> تلگرام ویورا
            </a>
          </div>
        </section>
      </div>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        <h2 className="text-xl font-bold">پیش از مراجعه</h2>
        <ul className="flex flex-wrap gap-2">
          {[...catalogLinks, ['درباره ویورا', '/page/about-us'], ['مجله ویورا', '/blog']].map(([label, href]) => (
            <li key={href}><Link href={href} className="block rounded-full bg-slate-100 px-4 py-2 text-sm hover:bg-slate-200">{label}</Link></li>
          ))}
        </ul>
      </section>
      <BlogJsonLd value={{
        '@context': 'https://schema.org', '@type': 'ContactPage',
        '@id': getAbsoluteUrl(CONTACT_PATH) + '#webpage', url: getAbsoluteUrl(CONTACT_PATH),
        name: title, description, inLanguage: 'fa-IR', mainEntity: { '@id': STORE_ENTITY_ID },
      }} />
    </div>
  )
}
