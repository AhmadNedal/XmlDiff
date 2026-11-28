import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeftRight, Check, ClipboardCopy, Download, FlaskConical, GitCompareArrows, TriangleAlert, Equal } from 'lucide-react'
import { XmlEditor } from './XmlEditor'
import { ChangeList, InlineDiff, SideBySide, type JumpTarget } from './DiffViews'
import { compareXml, reportText, type Change, type CompareOutcome } from '../lib/diff'
import type { CompareOptions } from '../lib/xml'
import { useT } from '../lib/i18n'
import { sampleA, sampleB } from '../lib/samples'

type View = 'side' | 'inline' | 'list'

interface Props {
  a: string
  b: string
  setA: (v: string) => void
  setB: (v: string) => void
  opts: CompareOptions
  setOpts: (o: CompareOptions) => void
  autoRun: number
}

export function ComparePage({ a, b, setA, setB, opts, setOpts, autoRun }: Props) {
  const T = useT()
  const [outcome, setOutcome] = useState<CompareOutcome | null>(null)
  const [emptySide, setEmptySide] = useState<'a' | 'b' | null>(null)
  const [view, setView] = useState<View>('side')
  const [target, setTarget] = useState<JumpTarget | null>(null)
  const [copied, setCopied] = useState(false)

  const run = useCallback(
    (sa = a, sb = b, o = opts) => {
      setEmptySide(!sa.trim() ? 'a' : !sb.trim() ? 'b' : null)
      if (!sa.trim() || !sb.trim()) {
        setOutcome(null)
        return
      }
      setOutcome(compareXml(sa, sb, o))
      setTarget(null)
    },
    [a, b, opts],
  )

  // Re-run when options change, if a result is already showing.
  useEffect(() => {
    if (outcome) run(a, b, opts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts])

  // External trigger (e.g. "compare output with input" from the lab).
  useEffect(() => {
    if (autoRun && a.trim() && b.trim()) run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun])

  // Ctrl/Cmd + Enter runs the comparison.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        run()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [run])

  const result = outcome?.ok ? outcome.result : null
  const errA = outcome && !outcome.ok && outcome.side === 'a' ? outcome.error : null
  const errB = outcome && !outcome.ok && outcome.side === 'b' ? outcome.error : null

  const jumpTo = (c: Change) => {
    if (!result) return
    const la = c.aPath ? result.linesA.get(c.aPath) : undefined
    const lb = c.bPath ? result.linesB.get(c.bPath) : undefined
    const preferA = c.kind === 'removed'
    let idx = -1
    if (preferA && la) idx = result.rows.findIndex((r) => r.aNo === la)
    if (idx < 0 && lb) idx = result.rows.findIndex((r) => r.bNo === lb)
    if (idx < 0 && la) idx = result.rows.findIndex((r) => r.aNo === la)
    if (idx < 0) return
    if (view === 'list') setView('side')
    setTarget({ row: idx, nonce: Date.now() })
  }

  const pickRow = (row: number) => setTarget({ row, nonce: Date.now() })

  const total = result ? result.changes.length : 0
  const share = useMemo(() => {
    if (!result || !total) return null
    const { added, removed, changed } = result.counts
    return { added: (added / total) * 100, removed: (removed / total) * 100, changed: (changed / total) * 100 }
  }, [result, total])

  const copyReport = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(reportText(result.changes))
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* clipboard can be blocked; ignore */
    }
  }

  const downloadReport = () => {
    if (!result) return
    const blob = new Blob([reportText(result.changes) + '\n'], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'xml-diff-report.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  const optionList: Array<[keyof CompareOptions, string]> = [
    ['ignoreWhitespace', T.optWhitespace],
    ['ignoreAttrOrder', T.optAttrOrder],
    ['ignoreComments', T.optComments],
    ['ignoreNamespaces', T.optNamespaces],
  ]

  return (
    <div className="page">
      <section className="intro">
        <h1 className="intro__title">{T.tagline}</h1>
        <p className="intro__sub">{T.taglineSub}</p>
      </section>

      <div className="pair">
        <div className="pair__col">
          <XmlEditor title={T.original} badge={<span className="side-badge side-badge--a">A</span>} accent="a" value={a} onChange={setA} errorLine={errA?.line ?? null} />
          {(errA || emptySide === 'a') && <ErrorNote side={T.original} error={errA} empty={emptySide === 'a'} />}
        </div>
        <button
          type="button"
          className="swap"
          title={T.swap}
          aria-label={T.swap}
          onClick={() => {
            setA(b)
            setB(a)
            if (outcome) run(b, a)
          }}
        >
          <ArrowLeftRight size={16} />
        </button>
        <div className="pair__col">
          <XmlEditor title={T.modified} badge={<span className="side-badge side-badge--b">B</span>} accent="b" value={b} onChange={setB} errorLine={errB?.line ?? null} />
          {(errB || emptySide === 'b') && <ErrorNote side={T.modified} error={errB} empty={emptySide === 'b'} />}
        </div>
      </div>

      <div className="controls">
        <div className="toggles">
          {optionList.map(([k, label]) => (
            <label key={k} className="toggle">
              <input type="checkbox" checked={opts[k]} onChange={(e) => setOpts({ ...opts, [k]: e.target.checked })} />
              <span className="toggle__track" aria-hidden="true">
                <span className="toggle__thumb" />
              </span>
              <span>{label}</span>
            </label>
          ))}
        </div>
        <div className="controls__actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setA(sampleA)
              setB(sampleB)
              run(sampleA, sampleB)
            }}
          >
            <FlaskConical size={16} />
            {T.sample}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => run()}>
            <GitCompareArrows size={17} />
            {T.compare}
            <kbd>Ctrl ↵</kbd>
          </button>
        </div>
      </div>

      <section className="result" aria-live="polite">
        {!result && !outcome && (
          <div className="empty">
            <div className="empty__glyph" aria-hidden="true">
              <span>&lt;a/&gt;</span>
              <span className="empty__vs">≠</span>
              <span>&lt;b/&gt;</span>
            </div>
            <h2>{T.emptyTitle}</h2>
            <p>{T.emptySub}</p>
          </div>
        )}

        {result && total === 0 && (
          <div className="same">
            <span className="same__icon">
              <Equal size={22} />
            </span>
            <div>
              <h2>{T.identical}</h2>
              <p>{T.identicalSub}</p>
            </div>
          </div>
        )}

        {result && total > 0 && (
          <>
            <div className="summary">
              <div className="summary__count">
                <strong>{total}</strong>
                <span>{T.changes}</span>
              </div>
              <div className="summary__body">
                {share && (
                  <div className="ribbon" role="img" aria-label={`${result.counts.added} ${T.added}, ${result.counts.removed} ${T.removed}, ${result.counts.changed} ${T.changed}`}>
                    <span className="ribbon__seg ribbon__seg--added" style={{ width: `${share.added}%` }} />
                    <span className="ribbon__seg ribbon__seg--removed" style={{ width: `${share.removed}%` }} />
                    <span className="ribbon__seg ribbon__seg--changed" style={{ width: `${share.changed}%` }} />
                  </div>
                )}
                <dl className="legend">
                  <div className="legend__item legend__item--added">
                    <dt>{T.added}</dt>
                    <dd>{result.counts.added}</dd>
                  </div>
                  <div className="legend__item legend__item--removed">
                    <dt>{T.removed}</dt>
                    <dd>{result.counts.removed}</dd>
                  </div>
                  <div className="legend__item legend__item--changed">
                    <dt>{T.changed}</dt>
                    <dd>{result.counts.changed}</dd>
                  </div>
                  <div className="legend__item legend__item--meta">
                    <dt>A / B</dt>
                    <dd>
                      {result.elementsA} / {result.elementsB} <small>{T.elements}</small>
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="viewbar">
              <div className="seg" role="tablist">
                {(
                  [
                    ['side', T.viewSide],
                    ['inline', T.viewInline],
                    ['list', T.viewList],
                  ] as Array<[View, string]>
                ).map(([v, label]) => (
                  <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'is-on' : ''} onClick={() => setView(v)}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="viewbar__actions">
                <button type="button" className="btn btn--ghost btn--sm" onClick={copyReport}>
                  {copied ? <Check size={15} /> : <ClipboardCopy size={15} />}
                  {copied ? T.copied : T.copyReport}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={downloadReport}>
                  <Download size={15} />
                  {T.downloadReport}
                </button>
              </div>
            </div>

            {view === 'side' && <SideBySide rows={result.rows} target={target} onPick={pickRow} />}
            {view === 'inline' && <InlineDiff rows={result.rows} target={target} onPick={pickRow} />}
            {view === 'list' && <ChangeList changes={result.changes} onJump={jumpTo} />}
            {view !== 'list' && <ChangeStrip changes={result.changes} onJump={jumpTo} />}
          </>
        )}
      </section>
    </div>
  )
}

function ErrorNote({ side, error, empty }: { side: string; error: { message: string; line?: number; column?: number } | null; empty: boolean }) {
  const T = useT()
  return (
    <div className="note note--error" role="alert">
      <TriangleAlert size={16} />
      <div>
        {empty ? (
          <p>{T.errorEmpty}</p>
        ) : (
          <>
            <p className="note__title">{T.errorIn(side)}</p>
            <p className="note__msg" dir="ltr">
              {error?.line ? <span className="note__loc">{T.errorAt(error.line, error.column)}</span> : null}{' '}
              {error?.message}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

/** Compact clickable list of changes shown under the code views. */
function ChangeStrip({ changes, onJump }: { changes: Change[]; onJump: (c: Change) => void }) {
  const T = useT()
  return (
    <details className="strip" open={changes.length <= 30}>
      <summary>
        {T.viewList} <span className="strip__n">{changes.length}</span>
      </summary>
      <ul>
        {changes.map((c) => (
          <li key={c.id}>
            <button type="button" className={`strip__item strip__item--${c.kind}`} onClick={() => onJump(c)}>
              <span className="strip__dot" aria-hidden="true" />
              <code dir="ltr">{c.path}</code>
              {c.kind === 'changed' && (
                <span className="strip__vals" dir="ltr">
                  <s>{c.oldValue}</s> → <b>{c.newValue}</b>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
