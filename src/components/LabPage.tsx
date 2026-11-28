import { useEffect, useState } from 'react'
import { BadgeCheck, Check, ClipboardCopy, Code2, Download, Eye, FlaskConical, GitCompareArrows, Loader2, Play, ShieldCheck, TriangleAlert, Wand2 } from 'lucide-react'
import { XmlEditor } from './XmlEditor'
import { runXslt, runXsd, type XsdResult, type XsltResult } from '../lib/engines'
import { useT } from '../lib/i18n'
import { sampleA, sampleB, sampleXsd, sampleXslt } from '../lib/samples'

export type LabMode = 'xslt' | 'xsd'

interface Props {
  mode: LabMode
  setMode: (m: LabMode) => void
  xml: string
  setXml: (v: string) => void
  xslt: string
  setXslt: (v: string) => void
  xsd: string
  setXsd: (v: string) => void
  onCompare: (a: string, b: string) => void
}

export function LabPage({ mode, setMode, xml, setXml, xslt, setXslt, xsd, setXsd, onCompare }: Props) {
  const T = useT()
  const [busy, setBusy] = useState(false)
  const [xr, setXr] = useState<XsltResult | null>(null)
  const [vr, setVr] = useState<XsdResult | null>(null)
  const [outView, setOutView] = useState<'source' | 'preview'>('source')
  const [copied, setCopied] = useState(false)
  const [picked, setPicked] = useState<{ file: 'xml' | 'xsd'; line: number } | null>(null)

  const run = async () => {
    setBusy(true)
    try {
      if (mode === 'xslt') {
        const r = await runXslt(xml, xslt)
        setXr(r)
        setOutView(r.isHtml ? 'preview' : 'source')
      } else {
        setPicked(null)
        setVr(await runXsd(xml, xsd))
      }
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        run()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const loadSample = () => {
    if (mode === 'xslt') {
      setXml(sampleA)
      setXslt(sampleXslt)
    } else {
      setXml(sampleB)
      setXsd(sampleXsd)
    }
  }

  const xmlErrLine = picked?.file === 'xml' ? picked.line : mode === 'xslt' ? (xr?.where === 'xml' ? xr.line : null) : vr?.issues.find((i) => i.file !== 'xsd')?.line
  const sideErrLine = picked?.file === 'xsd' ? picked.line : mode === 'xslt' ? (xr?.where === 'xslt' ? xr.line : null) : vr?.issues.find((i) => i.file === 'xsd')?.line

  const copy = async () => {
    if (!xr?.output) return
    try {
      await navigator.clipboard.writeText(xr.output)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* ignore */
    }
  }
  const download = () => {
    if (!xr?.output) return
    const blob = new Blob([xr.output], { type: xr.isHtml ? 'text/html' : xr.isText ? 'text/plain' : 'application/xml' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = xr.isHtml ? 'transform-output.html' : xr.isText ? 'transform-output.txt' : 'transform-output.xml'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="page">
      <section className="intro intro--lab">
        <div className="seg seg--lg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'xslt'} className={mode === 'xslt' ? 'is-on' : ''} onClick={() => setMode('xslt')}>
            <Wand2 size={16} />
            {T.labTransform}
          </button>
          <button type="button" role="tab" aria-selected={mode === 'xsd'} className={mode === 'xsd' ? 'is-on' : ''} onClick={() => setMode('xsd')}>
            <ShieldCheck size={16} />
            {T.labValidate}
          </button>
        </div>
        <p className="intro__sub">{mode === 'xslt' ? T.xslNote : T.xsdNote}</p>
      </section>

      <div className="pair pair--lab">
        <div className="pair__col">
          <XmlEditor title={T.labXml} accent="a" value={xml} onChange={setXml} errorLine={xmlErrLine ?? null} height="340px" />
        </div>
        <div className="pair__col">
          {mode === 'xslt' ? (
            <XmlEditor title={T.labXslt} accent="b" value={xslt} onChange={setXslt} errorLine={sideErrLine ?? null} height="340px" accept=".xsl,.xslt,.xml" />
          ) : (
            <XmlEditor title={T.labXsd} accent="b" value={xsd} onChange={setXsd} errorLine={sideErrLine ?? null} height="340px" accept=".xsd,.xml" />
          )}
        </div>
      </div>

      <div className="controls controls--end">
        <div className="controls__actions">
          <button type="button" className="btn btn--ghost" onClick={loadSample}>
            <FlaskConical size={16} />
            {T.sample}
          </button>
          <button type="button" className="btn btn--primary" onClick={run} disabled={busy}>
            {busy ? <Loader2 size={17} className="spin" /> : mode === 'xslt' ? <Play size={17} /> : <BadgeCheck size={17} />}
            {busy ? T.running : mode === 'xslt' ? T.run : T.validate}
            <kbd>Ctrl ↵</kbd>
          </button>
        </div>
      </div>

      <section className="result" aria-live="polite">
        {mode === 'xslt' ? (
          !xr ? (
            <Placeholder text={T.outputEmpty} />
          ) : !xr.ok ? (
            <div className="note note--error note--block" role="alert">
              <TriangleAlert size={18} />
              <div>
                <p className="note__title">{xr.where === 'xml' ? T.errorIn(T.labXml) : xr.where === 'xslt' ? T.errorIn(T.labXslt) : T.transformFailed}</p>
                <p className="note__msg" dir="ltr">
                  {xr.line ? <span className="note__loc">{T.errorAt(xr.line)}</span> : null}{' '}
                  {xr.error || T.transformFailed}
                </p>
              </div>
            </div>
          ) : (
            <div className="output">
              <div className="viewbar">
                <div className="seg" role="tablist">
                  <button type="button" role="tab" aria-selected={outView === 'source'} className={outView === 'source' ? 'is-on' : ''} onClick={() => setOutView('source')}>
                    <Code2 size={15} />
                    {T.source}
                  </button>
                  {xr.isHtml && (
                    <button type="button" role="tab" aria-selected={outView === 'preview'} className={outView === 'preview' ? 'is-on' : ''} onClick={() => setOutView('preview')}>
                      <Eye size={15} />
                      {T.preview}
                    </button>
                  )}
                </div>
                <div className="viewbar__actions">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={copy}>
                    {copied ? <Check size={15} /> : <ClipboardCopy size={15} />}
                    {copied ? T.copied : T.copy}
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={download}>
                    <Download size={15} />
                    {T.download}
                  </button>
                  {xr.xmlOutput !== '' && (<button type="button" className="btn btn--ghost btn--sm" onClick={() => onCompare(xml, xr.xmlOutput || xr.output || '')}>
                    <GitCompareArrows size={15} />
                    {T.sendToCompare}
                  </button>)}
                </div>
              </div>
              {outView === 'preview' && xr.isHtml ? (
                <iframe className="preview" title={T.preview} sandbox="" srcDoc={xr.output} />
              ) : (
                <XmlEditor title={T.output} value={xr.output || ''} onChange={() => {}} readOnly height="380px" />
              )}
            </div>
          )
        ) : !vr ? (
          <Placeholder text={T.validEmpty} />
        ) : vr.valid ? (
          <div className="same same--valid">
            <span className="same__icon">
              <BadgeCheck size={22} />
            </span>
            <div>
              <h2>{T.valid}</h2>
              <p>{T.validSub}</p>
            </div>
          </div>
        ) : (
          <div className="issues">
            <div className="issues__head">
              <TriangleAlert size={18} />
              <h2>{vr.where === 'xsd' ? T.schemaBroken : vr.where === 'xml' ? T.errorIn(T.labXml) : T.invalid(vr.issues.length)}</h2>
            </div>
            <ol>
              {vr.issues.map((i, k) => (
                <li key={k}>
                  <button
                    type="button"
                    className="issues__row"
                    disabled={!i.line}
                    onClick={() => i.line && setPicked({ file: i.file === 'xsd' ? 'xsd' : 'xml', line: i.line })}
                  >
                    <span className="issues__loc">{i.line ? `${i.file === 'xsd' ? 'XSD' : 'XML'}, ${T.line} ${i.line}` : ''}</span>
                    <span className="issues__msg" dir="ltr">
                      {i.message}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  )
}

function Placeholder({ text }: { text: string }) {
  return (
    <div className="empty empty--small">
      <p>{text}</p>
    </div>
  )
}
