import { Fragment, type ReactNode } from 'react'

/** Parsed BBCode tree node. */
export type BBNode =
  | { type: 'text'; text: string }
  | { type: 'tag'; name: string; arg?: string; children: BBNode[] }

const TAG = /\[(\/?)([a-z0-9*]+)(?:=([^\]]*))?\]/gi

/** Tags Steam uses. */
const KNOWN = new Set([
  'b',
  'i',
  'u',
  's',
  'strike',
  'h1',
  'h2',
  'h3',
  'url',
  'img',
  'list',
  'olist',
  '*',
  'quote',
  'code',
  'noparse',
  'spoiler',
  'hr',
  'table',
  'tr',
  'th',
  'td',
  'previewyoutube'
])

/** No closing tag. */
const VOID = new Set(['hr'])

/** Content kept verbatim. */
const RAW = new Set(['code', 'noparse'])

export function parseBBCode(input: string): BBNode[] {
  const root: BBNode = { type: 'tag', name: 'root', children: [] }
  const stack: Extract<BBNode, { type: 'tag' }>[] = [root]
  const top = () => stack[stack.length - 1]
  const pushText = (text: string) => {
    if (!text) return
    const children = top().children
    const last = children[children.length - 1]
    if (last?.type === 'text') last.text += text
    else children.push({ type: 'text', text })
  }
  const closeTo = (name: string): boolean => {
    const at = stack.map((n) => n.name).lastIndexOf(name)
    if (at <= 0) return false
    stack.length = at
    return true
  }

  const text = input.replace(/\r\n?/g, '\n')
  let index = 0
  TAG.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = TAG.exec(text))) {
    const [raw, slash, rawName, arg] = match
    const name = rawName.toLowerCase()
    const current = top().name

    // Raw blocks only end on their own tag
    if (RAW.has(current) && !(slash && name === current)) continue

    pushText(text.slice(index, match.index))
    index = match.index + raw.length

    if (!KNOWN.has(name)) {
      pushText(raw)
      continue
    }
    if (slash) {
      // List items end with their list
      if (name === 'list' || name === 'olist') closeTo('*')
      if (!closeTo(name)) pushText(raw)
      continue
    }
    if (name === '*') {
      if (current === '*') stack.pop()
      if (top().name !== 'list' && top().name !== 'olist') {
        pushText(raw)
        continue
      }
    }
    const node: BBNode = { type: 'tag', name, arg, children: [] }
    top().children.push(node)
    if (!VOID.has(name) && name !== 'previewyoutube') stack.push(node)
  }
  pushText(text.slice(index))
  return root.children
}

const SAFE_URL = /^https?:\/\//i

/** Plain text of a subtree. */
function textOf(nodes: BBNode[]): string {
  return nodes
    .map((n) => (n.type === 'text' ? n.text : textOf(n.children)))
    .join('')
}

function withBreaks(text: string, key: string): ReactNode {
  const lines = text.split('\n')
  return lines.map((line, i) => (
    <Fragment key={`${key}-${i}`}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ))
}

export interface BBCodeOptions {
  /** Opens a link; never navigates the app. */
  onLink: (url: string) => void
  /** Spoiler reveal label. */
  spoilerLabel?: string
}

function renderNodes(
  nodes: BBNode[],
  options: BBCodeOptions,
  prefix: string
): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${prefix}.${i}`
    if (node.type === 'text') return withBreaks(node.text, key)
    const kids = () => renderNodes(node.children, options, key)

    switch (node.name) {
      case 'b':
        return <strong key={key}>{kids()}</strong>
      case 'i':
        return <em key={key}>{kids()}</em>
      case 'u':
        return <u key={key}>{kids()}</u>
      case 's':
      case 'strike':
        return <s key={key}>{kids()}</s>
      case 'h1':
        return <h3 key={key}>{kids()}</h3>
      case 'h2':
        return <h4 key={key}>{kids()}</h4>
      case 'h3':
        return <h5 key={key}>{kids()}</h5>
      case 'hr':
        return <hr key={key} />
      case 'quote':
        return (
          <blockquote key={key}>
            {node.arg && <cite>{node.arg.split(';')[0]}</cite>}
            {kids()}
          </blockquote>
        )
      case 'code':
        return <pre key={key}>{textOf(node.children)}</pre>
      case 'noparse':
        return <Fragment key={key}>{textOf(node.children)}</Fragment>
      case 'spoiler':
        return (
          <details key={key} className="bbcode__spoiler">
            <summary>{options.spoilerLabel ?? 'Spoiler'}</summary>
            {kids()}
          </details>
        )
      case 'list':
        return <ul key={key}>{kids()}</ul>
      case 'olist':
        return <ol key={key}>{kids()}</ol>
      case '*':
        return <li key={key}>{kids()}</li>
      case 'table':
        return (
          <table key={key}>
            <tbody>{kids()}</tbody>
          </table>
        )
      case 'tr':
        return <tr key={key}>{kids()}</tr>
      case 'th':
        return <th key={key}>{kids()}</th>
      case 'td':
        return <td key={key}>{kids()}</td>
      case 'img': {
        const src = textOf(node.children).trim()
        if (!SAFE_URL.test(src)) return null
        return (
          <img
            key={key}
            src={src}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        )
      }
      case 'url': {
        const href = (node.arg ?? textOf(node.children)).trim()
        if (!SAFE_URL.test(href)) return <Fragment key={key}>{kids()}</Fragment>
        return (
          <a
            key={key}
            href={href}
            onClick={(event) => {
              event.preventDefault()
              options.onLink(href)
            }}
          >
            {kids()}
          </a>
        )
      }
      case 'previewyoutube': {
        const id = node.arg?.split(';')[0] ?? ''
        if (!/^[\w-]{6,20}$/.test(id)) return null
        return (
          <a
            key={key}
            href={`https://www.youtube.com/watch?v=${id}`}
            onClick={(event) => {
              event.preventDefault()
              options.onLink(`https://www.youtube.com/watch?v=${id}`)
            }}
          >
            <img
              src={`https://img.youtube.com/vi/${id}/hqdefault.jpg`}
              alt=""
              loading="lazy"
            />
          </a>
        )
      }
      default:
        return <Fragment key={key}>{kids()}</Fragment>
    }
  })
}

interface Props extends BBCodeOptions {
  source: string
  className?: string
}

/** Safe BBCode: React elements only. */
export default function BBCode({ source, className, ...options }: Props) {
  return (
    <div className={`bbcode ${className ?? ''}`.trim()}>
      {renderNodes(parseBBCode(source), options, 'bb')}
    </div>
  )
}
