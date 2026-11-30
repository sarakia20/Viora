import { unstable_cache } from 'next/cache'
import { connectToDatabase } from '@/lib/db'
import Setting from '@/lib/db/models/setting.model'
import { getAbsoluteUrl, SITE_URL } from '@/lib/site-url'
import { STORE_ALTERNATE_NAME, STORE_CITY, STORE_LOGO, STORE_NAME, STORE_PHONE_HREF, STORE_REGION, STORE_SOCIAL, STORE_STREET_ADDRESS } from '@/lib/store-brand'

export const STORE_ENTITY_ID = SITE_URL + '/#organization'

type StoreSite = { logo?: string }

// Read only persisted settings: getSetting() can fall back to demonstration data.
const getPersistedSite = unstable_cache(async () => {
  await connectToDatabase()
  const setting = await Setting.findOne().select('site.logo -_id')
    .lean<{ site?: StoreSite }>()
  return setting?.site ?? null
}, ['store-schema-settings-v1'], { revalidate: 3600 })

export function buildStoreJsonLd(site?: StoreSite | null) {
  let logo = getAbsoluteUrl(STORE_LOGO)
  const configuredLogo = site?.logo?.trim()
  if (configuredLogo && configuredLogo !== '/icons/logo.svg') {
    try {
      const candidate = new URL(getAbsoluteUrl(configuredLogo))
      if (['http:', 'https:'].includes(candidate.protocol)) logo = candidate.toString()
    } catch { /* Use the bundled storefront logo when settings are malformed. */ }
  }
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'HomeGoodsStore', '@id': STORE_ENTITY_ID,
        name: STORE_NAME, alternateName: STORE_ALTERNATE_NAME, url: SITE_URL,
        logo,
        telephone: STORE_PHONE_HREF.slice(4),
        address: {
          '@type': 'PostalAddress', streetAddress: STORE_STREET_ADDRESS,
          addressLocality: STORE_CITY, addressRegion: STORE_REGION, addressCountry: 'IR',
        },
        sameAs: Object.values(STORE_SOCIAL),
      },
      {
        '@type': 'WebSite', '@id': `${SITE_URL}/#website`,
        name: STORE_NAME, alternateName: STORE_ALTERNATE_NAME, url: SITE_URL,
        inLanguage: 'fa-IR', publisher: { '@id': STORE_ENTITY_ID },
      },
    ],
  }
}

export async function getStoreJsonLd() {
  if (process.env.SKIP_DB === 'true') return buildStoreJsonLd()
  try {
    return buildStoreJsonLd(await getPersistedSite())
  } catch {
    console.error('Unable to load optional store schema settings')
    return buildStoreJsonLd()
  }
}
