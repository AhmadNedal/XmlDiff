import { diffArrays, diffLines, diffWordsWithSpace } from 'diff'
import {
  type CompareOptions,
  type ParseError,
  type XElement,
  type XNode,
  countElements,
  parseXml,
  printTree,
  toTree,
} from './xml'

export type ChangeKind = 'added' | 'removed' | 'changed'
export type ChangeTarget = 'element' | 'attribute' | 'text' | 'comment' | 'pi' | 'name'

export interface Change {
  id: number
  kind: ChangeKind
  target: ChangeTarget
  /** Path shown to the user (B side when it exists, else A). */
  path: string
  aPath?: string
  bPath?: string
  label: string
  oldValue?: string
  newValue?: string
}

export interface Segment {
  text: string
  mark?: boolean
}

export type RowType = 'same' | 'add' | 'del' | 'mod'

export interface Row {
  type: RowType
  aNo?: number
  bNo?: number
  a?: string
  b?: string
  aSegs?: Segment[]
  bSegs?: Segment[]
}

export interface DiffResult {
  changes: Change[]
  rows: Row[]
  counts: Record<ChangeKind, number>
  linesA: Map<string, number>
  linesB: Map<string, number>
  elementsA: number
  elementsB: number
}

export type CompareOutcome =
  | { ok: true; result: DiffResult }
  | { ok: false; side: 'a' | 'b'; error: ParseError }

const KEY_ATTRS = ['id', 'key', 'code', 'uid', 'guid', 'ref', 'name']

function nodeKey(n: XNode): string {
  if (n.kind === 'element') {
    for (const k of KEY_ATTRS) {
      const a = n.attrs.find((x) => x.name === k || x.name.endsWith(':' + k))
      if (a) return `e:${n.name}#${k}=${a.value}`
    }
    return `e:${n.name}`
  }
  if (n.kind === 'pi') return `p:${n.target}`
  return n.kind === 'text' ? 't' : 'c'
}

function sameSlot(a: XNode, b: XNode): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'element') {
    if (a.name !== (b as XElement).name) return false
    // Elements identified by a key attribute (id, key, …) only pair with the same key.
    const ka = nodeKey(a)
    const kb = nodeKey(b)
    return ka.includes('#') || kb.includes('#') ? ka === kb : true
  }
  if (a.kind === 'pi') return a.target === (b as typeof a).target
  return true
}

function snippet(n: XNode, max = 140): string {
  let s: string
  if (n.kind === 'element') {
    const attrs = n.attrs.map((a) => ` ${a.name}="${a.value}"`).join('')
    const text = n.children.length === 1 && n.children[0].kind === 'text' ? n.children[0].value : ''
    s = n.children.length === 0 ? `<${n.name}${attrs}/>` : text ? `<${n.name}${attrs}>${text}</${n.name}>` : `<${n.name}${attrs}>…</${n.name}>`
  } else if (n.kind === 'text') s = n.value
  else if (n.kind === 'comment') s = `<!--${n.value}-->`
  else s = `<?${n.target} ${n.value}?>`
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

const targetOf = (n: XNode): ChangeTarget => (n.kind === 'element' ? 'element' : n.kind)
const labelOf = (n: XNode): string =>
  n.kind === 'element' ? `<${n.name}>` : n.kind === 'text' ? `<${parentStep(n.path)}> text` : n.kind === 'comment' ? 'comment' : `<?${n.target}?>`

function parentStep(path: string): string {
  const parts = path.split('/')
  return (parts[parts.length - 2] || '').replace(/\[\d+\]$/, '')
}

export function structuralDiff(a: XElement, b: XElement): Change[] {
  const changes: Change[] = []
  let id = 0
  const add = (c: Omit<Change, 'id'>) => changes.push({ ...c, id: id++ })

  const compareLeaf = (x: XNode, y: XNode) => {
    if (x.kind === 'element' && y.kind === 'element') return compareElement(x, y)
    const xv = x.kind === 'element' ? '' : x.value
    const yv = y.kind === 'element' ? '' : y.value
    if (xv !== yv) {
      add({ kind: 'changed', target: targetOf(y), path: y.path, aPath: x.path, bPath: y.path, label: labelOf(y), oldValue: xv, newValue: yv })
    }
  }

  const compareElement = (x: XElement, y: XElement) => {
    if (x.name !== y.name) {
      add({ kind: 'changed', target: 'name', path: y.path, aPath: x.path, bPath: y.path, label: 'element name', oldValue: x.name, newValue: y.name })
    }
    const ax = new Map(x.attrs.map((t) => [t.name, t.value]))
    const by = new Map(y.attrs.map((t) => [t.name, t.value]))
    for (const [name, value] of ax) {
      if (!by.has(name)) add({ kind: 'removed', target: 'attribute', path: `${x.path}/@${name}`, aPath: `${x.path}/@${name}`, bPath: y.path, label: `@${name}`, oldValue: value })
      else if (by.get(name) !== value)
        add({ kind: 'changed', target: 'attribute', path: `${y.path}/@${name}`, aPath: `${x.path}/@${name}`, bPath: `${y.path}/@${name}`, label: `@${name}`, oldValue: value, newValue: by.get(name) })
    }
    for (const [name, value] of by) {
      if (!ax.has(name)) add({ kind: 'added', target: 'attribute', path: `${y.path}/@${name}`, aPath: x.path, bPath: `${y.path}/@${name}`, label: `@${name}`, newValue: value })
    }
    compareChildren(x, y)
  }

  const compareChildren = (x: XElement, y: XElement) => {
    const ka = x.children.map(nodeKey)
    const kb = y.children.map(nodeKey)
    const chunks = diffArrays(ka, kb)
    let ia = 0
    let ib = 0
    const gaps: Array<{ a: XNode[]; b: XNode[] }> = []
    const common: Array<[XNode, XNode]> = []
    let cur = { a: [] as XNode[], b: [] as XNode[] }

    for (const ch of chunks) {
      const n = ch.count ?? ch.value.length
      if (ch.removed) {
        cur.a.push(...x.children.slice(ia, ia + n))
        ia += n
      } else if (ch.added) {
        cur.b.push(...y.children.slice(ib, ib + n))
        ib += n
      } else {
        if (cur.a.length || cur.b.length) gaps.push(cur)
        cur = { a: [], b: [] }
        for (let k = 0; k < n; k++) common.push([x.children[ia + k], y.children[ib + k]])
        ia += n
        ib += n
      }
    }
    if (cur.a.length || cur.b.length) gaps.push(cur)

    // Keyed elements (id, key, …) that appear in different gaps were moved, not replaced.
    const movedA = new Set<XNode>()
    const movedB = new Set<XNode>()
    const addedByKey = new Map<string, XNode[]>()
    for (const g of gaps)
      for (const nb of g.b) {
        const k = nodeKey(nb)
        if (k.includes('#')) addedByKey.set(k, [...(addedByKey.get(k) || []), nb])
      }
    for (const g of gaps)
      for (const na of g.a) {
        const k = nodeKey(na)
        const list = k.includes('#') ? addedByKey.get(k) : undefined
        const nb = list?.find((c) => !g.b.includes(c))
        if (!nb) continue
        list!.splice(list!.indexOf(nb), 1)
        movedA.add(na)
        movedB.add(nb)
        add({ kind: 'changed', target: 'element', path: nb.path, aPath: na.path, bPath: nb.path, label: `${labelOf(nb)} moved`, oldValue: na.path, newValue: nb.path })
        compareLeaf(na, nb)
      }

    const flush = (gapA: XNode[], gapB: XNode[]) => {
      // Pair nodes of the same kind/name inside a gap as "changed", in order.
      const usedB = new Set<number>()
      const leftovers: XNode[] = []
      for (const na of gapA) {
        const j = gapB.findIndex((nb, k) => !usedB.has(k) && sameSlot(na, nb))
        if (j >= 0) {
          usedB.add(j)
          compareLeaf(na, gapB[j])
        } else leftovers.push(na)
      }
      for (const na of leftovers)
        add({ kind: 'removed', target: targetOf(na), path: na.path, aPath: na.path, bPath: y.path, label: labelOf(na), oldValue: snippet(na) })
      gapB.forEach((nb, k) => {
        if (!usedB.has(k)) add({ kind: 'added', target: targetOf(nb), path: nb.path, aPath: x.path, bPath: nb.path, label: labelOf(nb), newValue: snippet(nb) })
      })
    }

    for (const [na, nb] of common) compareLeaf(na, nb)
    for (const g of gaps)
      flush(
        g.a.filter((n) => !movedA.has(n)),
        g.b.filter((n) => !movedB.has(n)),
      )
  }

  compareElement(a, b)
  return changes
}

function splitLines(text: string): string[] {
  const lines = text.split('\n')
  if (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines
}

function intraLine(a: string, b: string): { aSegs: Segment[]; bSegs: Segment[] } {
  const parts = diffWordsWithSpace(a, b)
  const aSegs: Segment[] = []
  const bSegs: Segment[] = []
  for (const p of parts) {
    if (p.added) bSegs.push({ text: p.value, mark: true })
    else if (p.removed) aSegs.push({ text: p.value, mark: true })
    else {
      aSegs.push({ text: p.value })
      bSegs.push({ text: p.value })
    }
  }
  return { aSegs, bSegs }
}


const tagOf = (line: string) => line.match(/^\s*<\/?([^\s/>]+)/)?.[1] ?? null

/** 0..1 similarity between two printed lines: same tag name dominates. */
function similarity(a: string, b: string): number {
  const ta = tagOf(a)
  const tb = tagOf(b)
  if (ta !== tb) return 0
  const x = a.trim()
  const y = b.trim()
  let p = 0
  while (p < x.length && p < y.length && x[p] === y[p]) p++
  let q = 0
  while (q < x.length - p && q < y.length - p && x[x.length - 1 - q] === y[y.length - 1 - q]) q++
  return 0.5 + 0.5 * ((p + q) / Math.max(x.length, y.length, 1))
}

export function lineRows(textA: string, textB: string): Row[] {
  const rows: Row[] = []
  const chunks = diffLines(textA + '\n', textB + '\n')
  let aNo = 1
  let bNo = 1
  let pendingDel: string[] = []

  // Pair removed/added lines in order, matching each removed line with the most
  // similar added line still ahead of it; the rest become plain del/add rows.
  const alignBlock = (dels: string[], adds: string[]) => {
    let j = 0
    for (const d of dels) {
      let best = -1
      let bestScore = 0.55
      for (let k = j; k < Math.min(adds.length, j + 50); k++) {
        const sc = similarity(d, adds[k])
        if (sc > bestScore) {
          bestScore = sc
          best = k
        }
      }
      if (best < 0) {
        rows.push({ type: 'del', aNo: aNo++, a: d })
        continue
      }
      for (; j < best; j++) rows.push({ type: 'add', bNo: bNo++, b: adds[j] })
      const { aSegs, bSegs } = intraLine(d, adds[best])
      rows.push({ type: 'mod', aNo: aNo++, bNo: bNo++, a: d, b: adds[best], aSegs, bSegs })
      j = best + 1
    }
    for (; j < adds.length; j++) rows.push({ type: 'add', bNo: bNo++, b: adds[j] })
  }

  const flushDel = () => {
    for (const l of pendingDel) rows.push({ type: 'del', aNo: aNo++, a: l })
    pendingDel = []
  }

  for (const ch of chunks) {
    const lines = splitLines(ch.value)
    if (ch.removed) {
      flushDel()
      pendingDel = lines
    } else if (ch.added) {
      alignBlock(pendingDel, lines)
      pendingDel = []
    } else {
      flushDel()
      for (const l of lines) rows.push({ type: 'same', aNo: aNo++, bNo: bNo++, a: l, b: l })
    }
  }
  flushDel()
  return rows
}

export function compareXml(sourceA: string, sourceB: string, opts: CompareOptions): CompareOutcome {
  const pa = parseXml(sourceA)
  if (!pa.ok) return { ok: false, side: 'a', error: pa.error }
  const pb = parseXml(sourceB)
  if (!pb.ok) return { ok: false, side: 'b', error: pb.error }

  const ta = toTree(pa.doc.documentElement, opts)
  const tb = toTree(pb.doc.documentElement, opts)
  const changes = structuralDiff(ta, tb)
  const printedA = printTree(ta)
  const printedB = printTree(tb)
  const rows = lineRows(printedA.text, printedB.text)

  // Present changes in document order, using their row in the aligned view.
  const rowOfA = new Map<number, number>()
  const rowOfB = new Map<number, number>()
  rows.forEach((r, i) => {
    if (r.aNo) rowOfA.set(r.aNo, i)
    if (r.bNo) rowOfB.set(r.bNo, i)
  })
  const pos = (c: Change) => {
    const la = c.aPath ? printedA.lines.get(c.aPath) : undefined
    const lb = c.bPath ? printedB.lines.get(c.bPath) : undefined
    const ra = la ? rowOfA.get(la) : undefined
    const rb = lb ? rowOfB.get(lb) : undefined
    return (c.kind === 'removed' ? (ra ?? rb) : (rb ?? ra)) ?? 0
  }
  changes.sort((p, q) => pos(p) - pos(q) || p.id - q.id)

  const counts: Record<ChangeKind, number> = { added: 0, removed: 0, changed: 0 }
  for (const c of changes) counts[c.kind]++

  return {
    ok: true,
    result: {
      changes,
      rows,
      counts,
      linesA: printedA.lines,
      linesB: printedB.lines,
      elementsA: countElements(ta),
      elementsB: countElements(tb),
    },
  }
}

/** Turn a list of changes into a plain-text report. */
export function reportText(changes: Change[]): string {
  const sign = { added: '+', removed: '-', changed: '~' } as const
  return changes
    .map((c) => {
      const v =
        c.kind === 'changed' ? `  ${c.oldValue ?? ''}  →  ${c.newValue ?? ''}` : c.kind === 'added' ? `  ${c.newValue ?? ''}` : `  ${c.oldValue ?? ''}`
      return `${sign[c.kind]} ${c.path}\n${v}`
    })
    .join('\n\n')
}
