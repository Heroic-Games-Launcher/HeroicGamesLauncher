/**
 * @jest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react'
import BBCode, { parseBBCode } from '../bbcode'

describe('parseBBCode', () => {
  it('nests tags and keeps text', () => {
    expect(parseBBCode('a [b]bold [i]both[/i][/b] c')).toEqual([
      { type: 'text', text: 'a ' },
      {
        type: 'tag',
        name: 'b',
        arg: undefined,
        children: [
          { type: 'text', text: 'bold ' },
          {
            type: 'tag',
            name: 'i',
            arg: undefined,
            children: [{ type: 'text', text: 'both' }]
          }
        ]
      },
      { type: 'text', text: ' c' }
    ])
  })

  it('treats unknown and stray tags as text', () => {
    expect(parseBBCode('[foo]x[/b]')).toEqual([
      { type: 'text', text: '[foo]x[/b]' }
    ])
  })

  it('keeps code blocks verbatim', () => {
    const [code] = parseBBCode('[code][b]not bold[/b][/code]')
    expect(code).toEqual({
      type: 'tag',
      name: 'code',
      arg: undefined,
      children: [{ type: 'text', text: '[b]not bold[/b]' }]
    })
  })
})

describe('BBCode', () => {
  it('renders lists, headings and line breaks', () => {
    const { container } = render(
      <BBCode
        source={'[h1]Title[/h1]line1\nline2[list][*]one[*]two[/list]'}
        onLink={jest.fn()}
      />
    )
    expect(container.querySelector('h3')?.textContent).toBe('Title')
    expect(container.querySelectorAll('li')).toHaveLength(2)
    expect(container.querySelectorAll('br')).toHaveLength(1)
  })

  it('routes links through onLink', () => {
    const onLink = jest.fn()
    render(
      <BBCode source="[url=https://example.com/a]go[/url]" onLink={onLink} />
    )
    fireEvent.click(screen.getByText('go'))
    expect(onLink).toHaveBeenCalledWith('https://example.com/a')
  })

  it('drops unsafe links and images, never injects markup', () => {
    const { container } = render(
      <BBCode
        source={
          '[url=javascript:alert(1)]x[/url][img]file:///etc/passwd[/img]<script>bad()</script>'
        }
        onLink={jest.fn()}
      />
    )
    expect(container.querySelector('a')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<script>bad()</script>')
  })
})
