// XSLT and XSD engines. Both run fully client-side through WebAssembly and are
// loaded lazily the first time they are needed.
//
// XSLT: Chrome removed its built-in XSLTProcessor in version 158 (Nov 2026), and
// other engines plan to follow, so we always use the libxslt-based polyfill.
import polyfillUrl from 'xslt-polyfill/xslt-polyfill.min.js?url'
import { formatXml, parseXml } from './xml'

declare global {
  interface Window {
    xsltDontAutoloadXmlDocs?: boolean
    xsltPolyfillQuiet?: boolean
    xsltPolyfillReady?: () => Promise<void>
    xsltPolyfillInstalled?: boolean
  }
}

let xsltLoading: Promise<void> | null = null

function loadXslt(): Promise<void> {
  if (xsltLoading) return xsltLoading
  xsltLoading = new Promise<void>((resolve, reject) => {
    window.xsltDontAutoloadXmlDocs = true
    window.xsltPolyfillQuiet = true
    const s = document.createElement('script')
    s.src = polyfillUrl
    s.charset = 'utf-8'
    s.onload = () => {
      const ready = window.xsltPolyfillReady
      if (ready) ready().then(resolve, reject)
      else resolve()
    }
    s.onerror = () => reject(new Error('Could not load the XSLT engine.'))
    document.head.appendChild(s)
  }).catch((e) => {
    xsltLoading = null
    throw e
  })
  return xsltLoading
}

export const xsltEngineLoaded = () => !!window.xsltPolyfillInstalled

export interface XsltResult {
  ok: boolean
  output?: string
  /** Well-formed XML version of the output (XHTML for HTML results), used for comparing. */
  xmlOutput?: string
  isHtml?: boolean
  isText?: boolean
  error?: string
  where?: 'xml' | 'xslt' | 'engine'
  line?: number
}

export async function runXslt(xml: string, xslt: string): Promise<XsltResult> {
  const px = parseXml(xml)
  if (!px.ok) return { ok: false, where: 'xml', error: px.error.message, line: px.error.line }
  const ps = parseXml(xslt)
  if (!ps.ok) return { ok: false, where: 'xslt', error: ps.error.message, line: ps.error.line }

  try {
    await loadXslt()
  } catch (e) {
    return { ok: false, where: 'engine', error: (e as Error).message }
  }

  try {
    const proc = new XSLTProcessor()
    proc.importStylesheet(ps.doc)
    const out = proc.transformToDocument(px.doc) as Document | null
    if (!out) return { ok: false, where: 'xslt' }

    const method = ps.doc.documentElement
      ? Array.from(ps.doc.getElementsByTagNameNS('http://www.w3.org/1999/XSL/Transform', 'output'))[0]?.getAttribute('method')
      : null
    const root = out.documentElement
    // Text output is wrapped by engines in a <pre>/<transformiix:result> element.
    if (method === 'text' || (root && /^(transformiix:result|pre)$/i.test(root.nodeName) && method !== 'html' && method !== 'xml')) {
      return { ok: true, output: root?.textContent ?? '', xmlOutput: '', isHtml: false, isText: true }
    }
    const isHtml = method === 'html' || (!method && !!root && root.nodeName.toLowerCase() === 'html')
    const xmlSerial = new XMLSerializer().serializeToString(out)
    const serial = isHtml && root ? '<!DOCTYPE html>\n' + (root as Element).outerHTML : xmlSerial
    return { ok: true, output: serial, xmlOutput: formatXml(xmlSerial) ?? xmlSerial, isHtml }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { ok: false, where: 'xslt', error: msg }
  }
}

export interface XsdIssue {
  message: string
  line?: number
  file?: string
}

export interface XsdResult {
  valid: boolean
  issues: XsdIssue[]
  fatal?: string
  where?: 'xml' | 'xsd'
}

export async function runXsd(xml: string, xsd: string): Promise<XsdResult> {
  const px = parseXml(xml)
  if (!px.ok) return { valid: false, where: 'xml', fatal: px.error.message, issues: [{ message: px.error.message, line: px.error.line, file: 'xml' }] }
  const ps = parseXml(xsd)
  if (!ps.ok) return { valid: false, where: 'xsd', fatal: ps.error.message, issues: [{ message: ps.error.message, line: ps.error.line, file: 'xsd' }] }

  const { validateXML } = await import('xmllint-wasm')
  try {
    const res = await validateXML({
      xml: [{ fileName: 'document.xml', contents: xml }],
      schema: [{ fileName: 'schema.xsd', contents: xsd }],
    })
    const issues: XsdIssue[] = res.errors.map((e) => ({
      message: e.message.replace(/^\s*(Schemas validity error\s*:\s*)?/i, '').trim(),
      line: e.loc?.lineNumber,
      file: e.loc?.fileName?.includes('schema') ? 'xsd' : 'xml',
    }))
    const schemaProblem = /failed to compile|Schemas parser error/i.test(res.rawOutput)
    return { valid: res.valid, issues, where: schemaProblem ? 'xsd' : undefined, fatal: schemaProblem ? res.rawOutput.split('\n')[0] : undefined }
  } catch (e) {
    return { valid: false, issues: [{ message: (e as Error).message }], fatal: (e as Error).message }
  }
}
