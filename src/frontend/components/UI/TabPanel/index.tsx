import React, { HTMLProps } from 'react'

type TabPanelProps = HTMLProps<HTMLDivElement> & {
  children?: React.ReactNode
  index: string
  value: string
  // Must match the idPrefix passed to the Tabs that controls this panel.
  idPrefix?: string
}

function TabPanel(props: Readonly<TabPanelProps>) {
  const { children, value, index, idPrefix = 'tab', ...other } = props

  return (
    <div
      role="tabpanel"
      id={`${idPrefix}panel-${index}`}
      aria-labelledby={`${idPrefix}-${index}`}
      hidden={value !== index}
      {...other}
    >
      {value === index && <div>{children}</div>}
    </div>
  )
}

export default TabPanel
