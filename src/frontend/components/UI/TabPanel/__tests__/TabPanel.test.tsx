/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import TabPanel from '..'

describe('TabPanel keepMounted', () => {
  it('keeps hidden children mounted when requested', () => {
    const { container } = render(
      <TabPanel value="one" index="two" keepMounted>
        <button>Hidden control</button>
      </TabPanel>
    )

    expect(screen.getByText('Hidden control')).toBeTruthy()
    expect(container.firstElementChild?.hasAttribute('hidden')).toBe(true)
  })

  it('does not mount hidden children by default', () => {
    render(
      <TabPanel value="one" index="two">
        <button>Hidden control</button>
      </TabPanel>
    )

    expect(screen.queryByText('Hidden control')).toBeNull()
  })
})
