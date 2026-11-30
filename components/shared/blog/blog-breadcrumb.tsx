import Link from 'next/link'
import { getAbsoluteUrl } from '@/lib/site-url'

type Crumb = { name: string; path: string }

export function BlogJsonLd({ value }: { value: Record<string, unknown> }) {
  return <script type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify(value).replace(/</g, '\\u003c') }} />
}

export function BlogBreadcrumb({ items }: { items: Crumb[] }) {
  const crumbs = [{ name: 'خانه', path: '/' }, { name: 'مجله ویورا', path: '/blog' }, ...items]
  return (
    <nav aria-label="مسیر صفحه" className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-2">
        {crumbs.map(({ name, path }, index) => (
          <li key={path} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden="true">/</span>}
            {index === crumbs.length - 1 ? <span aria-current="page">{name}</span>
              : <Link className="hover:underline" href={path}>{name}</Link>}
          </li>
        ))}
      </ol>
      <BlogJsonLd value={{
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: crumbs.map(({ name, path }, index) => ({
          '@type': 'ListItem', position: index + 1, name, item: getAbsoluteUrl(path),
        })),
      }} />
    </nav>
  )
}

