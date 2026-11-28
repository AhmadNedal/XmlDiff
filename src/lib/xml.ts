// Core XML helpers: parsing, normalising into a light tree, pretty printing
// with a map from node paths to printed line numbers.

export interface XAttr {
  name: string
  value: string
}

export interface XElement {
  kind: 'element'
  name: string
  attrs: XAttr[]
  children: XNode[]
  path: string
}

export interface XText {
  kind: 'text'
  value: string
  path: string
}

export interface XComment {
  kind: 'comment'
  value: string
  path: string
}

export interface XPi {
  kind: 'pi'
  target: string
  value: string
  path: string
}

export type XNode = XElement | XText | XComment | XPi

export interface CompareOptions {
  ignoreWhitespace: boolean
  ignoreComments: boolean
  ignoreAttrOrder: boolean
  ignoreNamespaces: boolean
}

export const defaultOptions: CompareOptions = {
  ignoreWhitespace: true,
  ignoreComments: false,
  ignoreAttrOrder: true,
  ignoreNamespaces: false,
}

export interface ParseError {
  message: string
  line?: number
  column?: number
}

export type ParseResult =
  | { ok: true; doc: Document }
  | { ok: false; error: ParseError }

export function parseXml(source: string): ParseResult {
  if (!source.trim()) {
    return { ok: false, error: { message: 'empty' } }
  }
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  const err = doc.getElementsByTagName('parsererror')[0]
  if (err) {
    const raw = (err.textContent || '').replace(/\s+/g, ' ').trim()
    // Chromium: "error on line 3 at column 5: Opening and ending tag mismatch"
    // Firefox:  "XML Parsing Error: mismatched tag ... Line Number 3, Column 5:"
    let line: number | undefined
    let column: number | undefined
    let message = raw
    const chrome = raw.match(/line (\d+) at column (\d+):\s*(.*?)(?:Below is a rendering.*)?$/i)
    const firefox = raw.match(/XML Parsing Error:\s*(.*?)\s*Location:.*?Line Number (\d+), Column (\d+)/i)
    if (chrome) {
      line = +chrome[1]
      column = +chrome[2]
      message = chrome[3].trim()
    } else if (firefox) {
      message = firefox[1]
      line = +firefox[2]
      column = +firefox[3]
    }
    return { ok: false, error: { message, line, column } }
  }
  return { ok: true, doc }
}

const XMLNS = 'http://www.w3.org/2000/xmlns/'

function displayName(node: Element | Attr, opts: CompareOptions): string {
  return opts.ignoreNamespaces ? node.localName : node.nodeName
}

function normText(value: string, opts: CompareOptions): string {
  let v = value
  if (opts.ignoreWhitespace) v = v.replace(/\s+/g, ' ').trim()
  return v
}

/** Convert a DOM element into the normalised tree used for diffing/printing. */
export function toTree(root: Element, opts: CompareOptions): XElement {
  const build = (el: Element, path: string): XElement => {
    const attrs: XAttr[] = []
    for (const a of Array.from(el.attributes)) {
      const isNsDecl = a.namespaceURI === XMLNS || a.name === 'xmlns' || a.name.startsWith('xmlns:')
      if (isNsDecl && opts.ignoreNamespaces) continue
      attrs.push({ name: displayName(a, opts), value: a.value })
    }
    if (opts.ignoreAttrOrder) attrs.sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0))

    // First collect raw children (merging adjacent text / CDATA).
    const raw: Array<{ kind: XNode['kind']; el?: Element; value?: string; target?: string }> = []
    for (const c of Array.from(el.childNodes)) {
      if (c.nodeType === Node.ELEMENT_NODE) {
        raw.push({ kind: 'element', el: c as Element })
      } else if (c.nodeType === Node.TEXT_NODE || c.nodeType === Node.CDATA_SECTION_NODE) {
        const last = raw[raw.length - 1]
        if (last && last.kind === 'text') last.value += c.nodeValue || ''
        else raw.push({ kind: 'text', value: c.nodeValue || '' })
      } else if (c.nodeType === Node.COMMENT_NODE) {
        if (!opts.ignoreComments) raw.push({ kind: 'comment', value: c.nodeValue || '' })
      } else if (c.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
        const pi = c as ProcessingInstruction
        raw.push({ kind: 'pi', target: pi.target, value: pi.data })
      }
    }

    for (const r of raw) if (r.kind === 'text') r.value = normText(r.value!, opts)
    const hasElements = raw.some((r) => r.kind === 'element')
    // Drop empty text, and whitespace-only text that is just indentation between elements.
    const final = raw.filter((r) => !(r.kind === 'text' && (r.value === '' || (hasElements && !r.value!.trim()))))

    // Count names so paths only carry [n] when it disambiguates.
    const totals = new Map<string, number>()
    const keyOf = (r: (typeof final)[number]) =>
      r.kind === 'element' ? displayName(r.el!, opts) : r.kind === 'text' ? 'text()' : r.kind === 'comment' ? 'comment()' : `processing-instruction()`
    for (const r of final) totals.set(keyOf(r), (totals.get(keyOf(r)) || 0) + 1)
    const seen = new Map<string, number>()

    const children: XNode[] = final.map((r) => {
      const k = keyOf(r)
      const idx = (seen.get(k) || 0) + 1
      seen.set(k, idx)
      const step = totals.get(k)! > 1 ? `${k}[${idx}]` : k
      const childPath = `${path}/${step}`
      if (r.kind === 'element') return build(r.el!, childPath)
      if (r.kind === 'text') return { kind: 'text', value: r.value!, path: childPath }
      if (r.kind === 'comment') {
        const v = normText(r.value!, opts)
        return { kind: 'comment', value: opts.ignoreWhitespace && v ? ` ${v} ` : v, path: childPath }
      }
      return { kind: 'pi', target: r.target!, value: r.value!, path: childPath }
    })

    return { kind: 'element', name: displayName(el, opts), attrs, children, path }
  }
  return build(root, '/' + displayName(root, opts))
}

const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;')

export interface Printed {
  text: string
  /** path -> 1-based line number where that node starts */
  lines: Map<string, number>
}

/** Pretty print a normalised tree, recording the line of every node. */
export function printTree(root: XElement, indent = '  '): Printed {
  const out: string[] = []
  const lines = new Map<string, number>()
  const push = (s: string) => out.push(s)

  const openTag = (el: XElement) =>
    '<' + el.name + el.attrs.map((a) => ` ${a.name}="${escAttr(a.value)}"`).join('')

  const walk = (node: XNode, depth: number) => {
    const pad = indent.repeat(depth)
    lines.set(node.path, out.length + 1)
    if (node.kind === 'text') {
      const parts = escText(node.value).split('\n')
      parts.forEach((p) => push(pad + p))
      return
    }
    if (node.kind === 'comment') {
      push(`${pad}<!--${node.value}-->`)
      return
    }
    if (node.kind === 'pi') {
      push(`${pad}<?${node.target}${node.value ? ' ' + node.value : ''}?>`)
      return
    }
    for (const a of node.attrs) lines.set(`${node.path}/@${a.name}`, out.length + 1)
    if (node.children.length === 0) {
      push(`${pad}${openTag(node)}/>`)
      return
    }
    const only = node.children[0]
    if (node.children.length === 1 && only.kind === 'text' && !only.value.includes('\n')) {
      lines.set(only.path, out.length + 1)
      push(`${pad}${openTag(node)}>${escText(only.value)}</${node.name}>`)
      return
    }
    push(`${pad}${openTag(node)}>`)
    for (const c of node.children) walk(c, depth + 1)
    push(`${pad}</${node.name}>`)
  }
  walk(root, 0)
  return { text: out.join('\n'), lines }
}

/** Re-indent arbitrary XML source while keeping all content (used by the Format button). */
export function formatXml(source: string): string | null {
  const parsed = parseXml(source)
  if (!parsed.ok) return null
  const opts: CompareOptions = {
    ignoreWhitespace: false,
    ignoreComments: false,
    ignoreAttrOrder: false,
    ignoreNamespaces: false,
    }
  const tree = toTree(parsed.doc.documentElement, opts)
  trimIndentation(tree)
  const decl = source.trimStart().match(/^<\?xml[^?]*\?>/)
  const body = printTree(tree).text
  return decl ? `${decl[0]}\n${body}` : body
}

function trimIndentation(el: XElement) {
  el.children = el.children.filter((c) => !(c.kind === 'text' && !c.value.trim()))
  for (const c of el.children) {
    if (c.kind === 'text') c.value = c.value.trim()
    if (c.kind === 'element') trimIndentation(c)
  }
}

export function countElements(el: XElement): number {
  let n = 1
  for (const c of el.children) if (c.kind === 'element') n += countElements(c)
  return n
}
