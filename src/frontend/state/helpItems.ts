import { HelpItem } from 'frontend/types'

export type HelpItems = { [key: string]: HelpItem }

export const addHelpItem = (
  items: HelpItems,
  helpItemId: string,
  helpItem: HelpItem
): HelpItems => {
  const current = items[helpItemId]
  if (
    current &&
    current.title === helpItem.title &&
    current.content === helpItem.content
  ) {
    return items
  }

  return { ...items, [helpItemId]: helpItem }
}

export const removeHelpItem = (
  items: HelpItems,
  helpItemId: string
): HelpItems => {
  if (!Object.prototype.hasOwnProperty.call(items, helpItemId)) {
    return items
  }

  const newItems = { ...items }
  delete newItems[helpItemId]
  return newItems
}
