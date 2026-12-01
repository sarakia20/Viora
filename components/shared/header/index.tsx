import { CONTACT_PATH, STORE_LABEL, STORE_LOGO } from '@/lib/store-brand'
import Image from 'next/image'
import Link from 'next/link'
import Menu from './menu'
import Search from './search'
import data from '@/lib/data'
import Sidebar from './sidebar'
import { getFaucetMenuGroups } from '@/lib/catalog-data'
import { getSetting } from '@/lib/actions/setting.actions'
import { getTranslations } from 'next-intl/server'

export default async function Header() {
  const [{ site }, t, faucetMenuGroups] = await Promise.all([getSetting(), getTranslations(), getFaucetMenuGroups()])
  const magazineLink = { href: '/blog', label: 'مجله ویورا' }
  const navigation = [...data.headerMenus.slice(0, 4).map((menu) => ({ href: menu.href, label: t('Header.' + menu.name) })), magazineLink, { href: CONTACT_PATH, label: 'تماس با ما' }]
  const mobileNavigation = navigation.filter(
    ({ href }) => href !== magazineLink.href && href !== '/search?tag=todays-deal'
  )
  const logoSrc = site.logo === '/icons/logo.svg' ? STORE_LOGO : site.logo

  return (
    <header className='sticky top-0 z-50 bg-white text-slate-700 shadow-sm border-b border-slate-200'>

      <div className='mx-auto max-w-[1440px] px-3 sm:px-4 lg:px-6'>

        {/* Main header */}
        <div className='flex min-h-14 items-center justify-between gap-2 md:min-h-16'>
          <div className='flex min-w-0 items-center gap-1'>
            <Sidebar faucetMenuGroups={faucetMenuGroups} mobileOnly mobileLinks={mobileNavigation} />

          <Link
            href='/'
            aria-label={STORE_LABEL}
            className='flex shrink-0 items-center gap-2 rounded-lg px-1 py-1 text-lg font-extrabold text-slate-900 md:px-2 md:text-2xl'
          >
            <Image
              src={logoSrc}
              width={36}
              height={36}
              alt={STORE_LABEL}
              className='rounded-md'
            />

            <span className='hidden xs:block'>
              {site.name}
            </span>
          </Link>
          </div>


          <div className='hidden flex-1 px-4 md:block'>
            <Search />
          </div>


          <Menu />

        </div>


        {/* Mobile search */}
        <div className='pb-2 md:hidden'>
          <Search />
        </div>

      </div>


      {/* Navigation */}
      <div className='hidden border-t border-slate-100 bg-slate-50 md:block'>

        <div className='mx-auto flex h-11 max-w-[1440px] items-center gap-2 overflow-visible px-3 sm:px-4 lg:px-6'>

          <Sidebar faucetMenuGroups={faucetMenuGroups} />


          <div className='flex flex-1 gap-1 overflow-x-auto whitespace-nowrap scrollbar-hide'>

            {navigation.map((menu) => (

              <Link
                href={menu.href}
                key={menu.href}
                className='shrink-0 rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-white hover:text-slate-900'
              >
                {menu.label}
              </Link>

            ))}

          </div>

        </div>

      </div>

    </header>
  )
}
