import { washbasinCategory, washbasins } from '@/lib/washbasins'
import { faucetCategory, faucetGroups } from './faucet-catalog'
import { getCategoryLandingPath } from '@/lib/category-config'
import { collectionHref, getExactCollection } from '@/lib/catalog-landings'
import { flushTankCategory, flushTankSubCategories } from '@/lib/flush-tank-catalog'

type CategoryItem = {
  title: string
  children?: string[]
}

export const sinkSubCategories = [
  'گرانیتی',
  'استیل توکار',
  'استیل روکار',
  'استیل زیرکار',
  'سینک های دست ساز',
]

export const categoryGroups: Record<string, CategoryItem[]> = {
  'چینی آلات بهداشتی': [
    {
      title: 'توالت فرنگی',
      children: [
        'توالت فرنگی یک تکه',
        'توالت فرنگی وال هنگ',
      ],
    },
    { title: 'توالت ایرانی' },
    { title: washbasinCategory, children: washbasins.map(item => item.label) },
  ],

  'تجهیزات آشپزخانه': [
    { title: 'هود' },
    {
      title: 'سینک',
      children: sinkSubCategories,
    },
    {
      title: 'اجاق گاز',
      children: [
        'اجاق گاز استیل',
        'اجاق گاز شیشه‌ای',
        'اجاق گاز برقی',
        'اجاق گاز فردار',
      ],
    },
    { title: 'فر' },
    { title: 'ماکروویو' },
  ],

  [faucetCategory]: faucetGroups.map(({ title, all, children }) => ({ title, children: [all, ...children] })),

  'کاشی و سرامیک': [
    { title: 'کاشی' },
    { title: 'سرامیک' },
    { title: 'کاشی دیوار' },
    { title: 'سرامیک کف' },
  ],

  اکسسوری: [
    { title: 'جامایع' },
    { title: 'جا دستمال کاغذی' },
  ],

  'کف شور': [
    { title: 'کف شور خطی' },
    { title: 'کف شور مربعی' },
  ],

  [flushTankCategory]: flushTankSubCategories.map((title) => ({ title })),
}

export const usesSubCategoryLinks = (category: string) =>
  ['اکسسوری', 'شیرآلات', 'کف شور', 'چینی آلات بهداشتی', flushTankCategory].includes(category)

export const getCategoryHref = (category: string) =>
  getCategoryLandingPath(category) ??
  `/search?category=${encodeURIComponent(category)}`

export const getSubCategoryHref = (category: string, subCategory: string) => {
  const collection = getExactCollection(category, subCategory)
  if (collection?.showWhenEmpty) return collectionHref(collection.slug)
  return getCategoryLandingPath(subCategory) ??
    `/search?category=${encodeURIComponent(category)}&subCategory=${encodeURIComponent(subCategory)}`
}

export function hoodLabel(type: string) {
  if (type === 'هود مخفی' || type === 'مخفی') return 'هود مخفی (توکار)'
  if (type === 'هود مورب' || type === 'مورب') return 'هود مورب (دیواری)'
  return type
}
