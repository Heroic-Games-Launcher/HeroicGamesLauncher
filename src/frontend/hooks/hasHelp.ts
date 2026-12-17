import ContextProvider from 'frontend/state/ContextProvider'
import { HelpItem } from 'frontend/types'
import { useEffect, useContext, useRef } from 'react'

export const hasHelp = (
  helpItemId: string,
  title: string,
  content: JSX.Element
) => {
  const { help } = useContext(ContextProvider)
  const { addHelpItem, removeHelpItem } = help
  const registeredRef = useRef<{ id: string; item: HelpItem } | null>(null)

  // Keep one item per id for the lifetime of the mount instead of creating a
  // new object/JSX registration on every render of the caller.
  if (!registeredRef.current || registeredRef.current.id !== helpItemId) {
    registeredRef.current = {
      id: helpItemId,
      item: { title, content }
    }
  }

  useEffect(() => {
    const registered = registeredRef.current
    if (!registered) return

    addHelpItem(registered.id, registered.item)

    return () => {
      removeHelpItem(registered.id)
    }
  }, [helpItemId, addHelpItem, removeHelpItem])
}
