import React, { type ReactElement } from 'react'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import './index.css'
import { CircularProgress, ListItemIcon } from '@mui/material'

export type Item = {
  icon: ReactElement
  label: string
  show: boolean
  tone?: 'default' | 'danger'
} & (
  | { onclick: () => void }
  | { onLinkClick: (signal: AbortSignal, external: boolean) => Promise<void> }
)

interface Props {
  children: React.ReactNode
  items: Item[]
  className?: string
}

function ContextMenu({ children, items, className }: Props) {
  const [contextMenu, setContextMenu] = React.useState<{
    mouseX: number
    mouseY: number
  } | null>(null)
  const [pending, setPending] = React.useState<{
    index: number
    controller: AbortController
  }>()
  const hasVisibleItems = items.some((item) => item.show)

  React.useEffect(() => () => pending?.controller.abort(), [pending])

  const handleContextMenu = (event: React.MouseEvent) => {
    if (!hasVisibleItems) return

    event.preventDefault()
    if (contextMenu) return handleClose()
    setContextMenu({ mouseX: event.clientX, mouseY: event.clientY - 2 })
  }

  const handleClose = () => {
    pending?.controller.abort()
    setPending(undefined)
    setContextMenu(null)
  }

  const handleClick = async (
    event: React.MouseEvent,
    item: Item,
    index: number
  ) => {
    if ('onclick' in item) {
      handleClose()
      item.onclick()
      return
    }
    if (pending || (event.type === 'auxclick' && event.button !== 1)) return
    event.preventDefault()
    const controller = new AbortController()
    setPending({ index, controller })
    try {
      const external = event.button === 1 || event.ctrlKey
      await item.onLinkClick(controller.signal, external)
    } finally {
      if (!controller.signal.aborted) handleClose()
    }
  }

  return (
    <div
      className={className}
      onContextMenu={handleContextMenu}
      style={{ cursor: hasVisibleItems ? 'context-menu' : undefined }}
    >
      {children}
      <Menu
        open={contextMenu !== null}
        onClose={handleClose}
        anchorReference="anchorPosition"
        className="contextMenu"
        anchorPosition={
          contextMenu !== null
            ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
            : { top: 0, left: 0 }
        }
      >
        {items.map((item, i) => {
          if (!item.show) return null
          const loading = pending?.index === i
          const activate = (event: React.MouseEvent) =>
            void handleClick(event, item, i)
          return (
            <MenuItem
              key={i}
              className={
                item.tone === 'danger' ? 'contextMenu__item--danger' : undefined
              }
              disabled={loading}
              aria-busy={loading || undefined}
              onClick={activate}
              onAuxClick={'onLinkClick' in item ? activate : undefined}
            >
              <ListItemIcon>
                {loading ? (
                  <CircularProgress size={20} color="inherit" />
                ) : (
                  item.icon
                )}
              </ListItemIcon>
              {item.label}
            </MenuItem>
          )
        })}
      </Menu>
    </div>
  )
}

export default React.memo(ContextMenu)
