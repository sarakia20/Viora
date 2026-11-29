export const faucetCategory = 'شیرآلات'

export const faucetGroups = [
  {
    title: 'شیرآلات روکار',
    all: 'همه شیرآلات روکار',
    children: ['شیر آشپزخانه', 'شیر روشویی', 'شیر توالت', 'شیر حمام', 'ست شیرآلات', 'علم دوش'],
  },
  {
    title: 'شیرآلات توکار',
    all: 'همه شیرآلات توکار',
    children: ['شیر روشویی توکار', 'شیر توالت توکار', 'شیر حمام توکار', 'ست شیرآلات توکار', 'ست دوش توکار'],
    legacy: 'شیرآلات توکار',
  },
] satisfies readonly { title: string; all: string; children: readonly string[]; legacy?: string }[]

export function faucetGroupSubcategories(selection: string) {
  const group = faucetGroups.find(({ all }) => all === selection)
  return group && [...group.children, ...(group.legacy ? [group.legacy] : [])]
}

export function getVisibleFaucetGroups(available: readonly string[]) {
  return faucetGroups
    .filter(({ all }) => faucetGroupSubcategories(all)?.some((label) => available.includes(label)))
    .map((group) => ({
      ...group,
      children: group.children.filter((label) => available.includes(label)),
    }))
}
