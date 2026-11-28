import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronsUpDown, Crosshair, Search } from 'lucide-react'
import type { Change, ChangeKind, Row, Segment } from '../lib/diff'
import { spans } from '../lib/highlight'
import { useT } from '../lib/i18n'

const CONTEXT = 3

export interface JumpTarget {
  row: number
  nonce: number
}

function Code({ text, segs }: { text?: string; segs?: Segment[] }) {
  if (text == null) return null
  const parts = spans(text, segs)
  return (
    <>
      {parts.map((p, i) => (
        <span key={i} className={`tk-${p.cls}${p.mark ? ' mk' : ''}`}>
          {p.text}
        </span>
      ))}
    </>
  )
}

type Block = { kind: 'rows'; from: number; to: number } | { kind: 'fold'; from: number; to: number }

/** Split rows into visible ranges and foldable runs of unchanged lines. */
function useBlocks(rows: Row[], expanded: Set<number>) {
  return useMemo(() => {
    const blocks: Block[] = []
    let i = 0
    const n = rows.length
    while (i < n) {
      if (rows[i].type !== 'same') {
        let j = i
        while (j < n && rows[j].type !== 'same') j++
        blocks.push({ kind: 'rows', from: i, to: j })
        i = j
        continue
      }
      let j = i
      while (j < n && rows[j].type === 'same') j++
      const lead = i === 0 ? 0 : CONTEXT
      const tail = j === n ? 0 : CONTEXT
      const foldFrom = i + lead
      const foldTo = j - tail
      if (foldTo - foldFrom >= 4 && !expanded.has(foldFrom)) {
        if (foldFrom > i) blocks.push({ kind: 'rows', from: i, to: foldFrom })
        blocks.push({ kind: 'fold', from: foldFrom, to: foldTo })
        if (j > foldTo) blocks.push({ kind: 'rows', from: foldTo, to: j })
      } else blocks.push({ kind: 'rows', from: i, to: j })
      i = j
    }
    return blocks
  }, [rows, expanded])
}

function useJump(rows: Row[], target: JumpTarget | null | undefined, blocks: Block[], setExpanded: (fn: (s: Set<number>) => Set<number>) => void) {
  const container = useRef<HTMLDivElement>(null)
  const pending = useRef<number | null>(null)

  useEffect(() => {
    if (!target) return
    const fold = blocks.find((b) => b.kind === 'fold' && target.row >= b.from && target.row < b.to)
    pending.current = target.row
    if (fold) setExpanded((s) => new Set(s).add(fold.from))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target])

  useEffect(() => {
    if (pending.current == null) return
    const el = container.current?.querySelector<HTMLElement>(`[data-row="${pending.current}"]`)
    if (!el) return
    pending.current = null
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el.classList.remove('flash')
    void el.offsetWidth
    el.classList.add('flash')
  })

  return { container, rowsLen: rows.length }
}

function FoldRow({ count, onOpen, colSpan }: { count: number; onOpen: () => void; colSpan: number }) {
  const T = useT()
  return (
    <tr className="fold">
      <td colSpan={colSpan}>
        <button type="button" onClick={onOpen}>
          <ChevronsUpDown size={14} />
          {T.showLines(count)}
        </button>
      </td>
    </tr>
  )
}

function Minimap({ rows, onPick }: { rows: Row[]; onPick: (row: number) => void }) {
  const marks = useMemo(() => {
    const out: Array<{ top: number; type: Row['type']; row: number }> = []
    rows.forEach((r, i) => {
      if (r.type !== 'same') out.push({ top: (i / Math.max(rows.length, 1)) * 100, type: r.type, row: i })
    })
    return out
  }, [rows])
  return (
    <div className="minimap" aria-hidden="true">
      {marks.map((m) => (
        <button key={m.row} type="button" tabIndex={-1} className={`minimap__mark m-${m.type}`} style={{ top: `${m.top}%` }} onClick={() => onPick(m.row)} />
      ))}
    </div>
  )
}

export function SideBySide({ rows, target, onPick }: { rows: Row[]; target?: JumpTarget | null; onPick: (row: number) => void }) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  useEffect(() => setExpanded(new Set()), [rows])
  const blocks = useBlocks(rows, expanded)
  const { container } = useJump(rows, target, blocks, setExpanded)

  return (
    <div className="diff-wrap">
      <div className="diff-scroll" ref={container} dir="ltr">
        <table className="diff diff--split">
          <colgroup>
            <col className="c-no" />
            <col className="c-code" />
            <col className="c-no" />
            <col className="c-code" />
          </colgroup>
          <tbody>
            {blocks.map((b) =>
              b.kind === 'fold' ? (
                <FoldRow key={`f${b.from}`} colSpan={4} count={b.to - b.from} onOpen={() => setExpanded((s) => new Set(s).add(b.from))} />
              ) : (
                <Fragment key={`r${b.from}`}>
                  {rows.slice(b.from, b.to).map((r, k) => {
                    const idx = b.from + k
                    const left = r.type === 'add' ? 'empty' : r.type === 'same' ? 'same' : 'del'
                    const right = r.type === 'del' ? 'empty' : r.type === 'same' ? 'same' : 'add'
                    return (
                      <tr key={idx} data-row={idx} className={`r-${r.type}`}>
                        <td className={`no s-${left}`}>{r.aNo ?? ''}</td>
                        <td className={`code s-${left}`}>
                          <Code text={r.a} segs={r.type === 'mod' ? r.aSegs : undefined} />
                        </td>
                        <td className={`no s-${right}`}>{r.bNo ?? ''}</td>
                        <td className={`code s-${right}`}>
                          <Code text={r.b} segs={r.type === 'mod' ? r.bSegs : undefined} />
                        </td>
                      </tr>
                    )
                  })}
                </Fragment>
              ),
            )}
          </tbody>
        </table>
      </div>
      <Minimap rows={rows} onPick={onPick} />
    </div>
  )
}

export function InlineDiff({ rows, target, onPick }: { rows: Row[]; target?: JumpTarget | null; onPick: (row: number) => void }) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  useEffect(() => setExpanded(new Set()), [rows])
  const blocks = useBlocks(rows, expanded)
  const { container } = useJump(rows, target, blocks, setExpanded)

  const line = (key: string, idx: number | undefined, kind: 'same' | 'del' | 'add', aNo?: number, bNo?: number, text?: string, segs?: Segment[]) => (
    <tr key={key} data-row={idx} className={`r-${kind}`}>
      <td className={`no s-${kind}`}>{aNo ?? ''}</td>
      <td className={`no s-${kind}`}>{bNo ?? ''}</td>
      <td className={`sign s-${kind}`}>{kind === 'add' ? '+' : kind === 'del' ? '−' : ''}</td>
      <td className={`code s-${kind}`}>
        <Code text={text} segs={segs} />
      </td>
    </tr>
  )

  return (
    <div className="diff-wrap">
      <div className="diff-scroll" ref={container} dir="ltr">
        <table className="diff diff--inline">
          <colgroup>
            <col className="c-no" />
            <col className="c-no" />
            <col className="c-sign" />
            <col />
          </colgroup>
          <tbody>
            {blocks.map((b) =>
              b.kind === 'fold' ? (
                <FoldRow key={`f${b.from}`} colSpan={4} count={b.to - b.from} onOpen={() => setExpanded((s) => new Set(s).add(b.from))} />
              ) : (
                <Fragment key={`r${b.from}`}>
                  {rows.slice(b.from, b.to).flatMap((r, k) => {
                    const idx = b.from + k
                    if (r.type === 'same') return [line(`s${idx}`, idx, 'same', r.aNo, r.bNo, r.a)]
                    if (r.type === 'del') return [line(`d${idx}`, idx, 'del', r.aNo, undefined, r.a)]
                    if (r.type === 'add') return [line(`a${idx}`, idx, 'add', undefined, r.bNo, r.b)]
                    return [line(`m${idx}a`, idx, 'del', r.aNo, undefined, r.a, r.aSegs), line(`m${idx}b`, undefined, 'add', undefined, r.bNo, r.b, r.bSegs)]
                  })}
                </Fragment>
              ),
            )}
          </tbody>
        </table>
      </div>
      <Minimap rows={rows} onPick={onPick} />
    </div>
  )
}

function PathCrumbs({ path }: { path: string }) {
  const parts = path.split('/').filter(Boolean)
  return (
    <code className="crumbs" dir="ltr">
      {parts.map((p, i) => (
        <Fragment key={i}>
          <span className="crumbs__sep">/</span>
          <span className={i === parts.length - 1 ? 'crumbs__leaf' : 'crumbs__step'}>{p}</span>
        </Fragment>
      ))}
    </code>
  )
}

export function ChangeList({ changes, onJump }: { changes: Change[]; onJump: (c: Change) => void }) {
  const T = useT()
  const [filter, setFilter] = useState<ChangeKind | 'all'>('all')
  const [query, setQuery] = useState('')
  const counts = useMemo(() => {
    const c = { all: changes.length, added: 0, removed: 0, changed: 0 }
    for (const x of changes) c[x.kind]++
    return c
  }, [changes])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return changes.filter(
      (c) =>
        (filter === 'all' || c.kind === filter) &&
        (!q || c.path.toLowerCase().includes(q) || (c.oldValue ?? '').toLowerCase().includes(q) || (c.newValue ?? '').toLowerCase().includes(q)),
    )
  }, [changes, filter, query])

  const kinds: Array<ChangeKind | 'all'> = ['all', 'added', 'removed', 'changed']
  const label = (k: ChangeKind | 'all') => (k === 'all' ? T.all : T[k])

  return (
    <div className="clist">
      <div className="clist__bar">
        <div className="chips" role="tablist">
          {kinds.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={`chip chip--${k} ${filter === k ? 'is-on' : ''}`} onClick={() => setFilter(k)}>
              {label(k)}
              <span className="chip__n">{counts[k]}</span>
            </button>
          ))}
        </div>
        <label className="search">
          <Search size={15} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={T.filterPaths} />
        </label>
      </div>
      {visible.length === 0 ? (
        <p className="clist__empty">{T.noMatches}</p>
      ) : (
        <ol className="clist__items">
          {visible.map((c) => (
            <li key={c.id} className={`citem citem--${c.kind}`}>
              <div className="citem__head">
                <span className={`kind kind--${c.kind}`}>{T[c.kind]}</span>
                <span className="citem__label" dir="ltr">{c.label}</span>
                <button type="button" className="citem__jump" onClick={() => onJump(c)} title={T.jump}>
                  <Crosshair size={14} />
                  <span>{T.jump}</span>
                </button>
              </div>
              <PathCrumbs path={c.path} />
              <div className="citem__vals" dir="ltr">
                {c.kind === 'changed' ? (
                  <>
                    <code className="val val--old">{c.oldValue || '∅'}</code>
                    <span className="val__arrow" aria-hidden="true">⟶</span>
                    <code className="val val--new">{c.newValue || '∅'}</code>
                  </>
                ) : c.kind === 'added' ? (
                  <code className="val val--new">{c.newValue}</code>
                ) : (
                  <code className="val val--old">{c.oldValue}</code>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
