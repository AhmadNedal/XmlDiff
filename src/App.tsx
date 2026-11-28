import { useEffect, useState } from 'react'
import { Languages, Lock } from 'lucide-react'
import { ComparePage } from './components/ComparePage'
import { LabPage, type LabMode } from './components/LabPage'
import { I18nContext, dicts, type Lang } from './lib/i18n'
import { defaultOptions, type CompareOptions } from './lib/xml'

type Tab = 'compare' | 'lab'

const STORE = 'xmldiff:v1'

interface Saved {
  lang: Lang
  tab: Tab
  a: string
  b: string
  opts: CompareOptions
  labMode: LabMode
  labXml: string
  labXslt: string
  labXsd: string
}

function load(): Partial<Saved> {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '{}')
  } catch {
    return {}
  }
}

const initialTab = (): Tab | undefined => {
  const h = location.hash.replace('#', '')
  return h === 'lab' || h === 'compare' ? h : undefined
}

export default function App() {
  const saved = load()
  const [lang, setLang] = useState<Lang>(saved.lang ?? 'en')
  const [tab, setTab] = useState<Tab>(initialTab() ?? saved.tab ?? 'compare')
  const [a, setA] = useState(saved.a ?? '')
  const [b, setB] = useState(saved.b ?? '')
  const [opts, setOpts] = useState<CompareOptions>({ ...defaultOptions, ...saved.opts })
  const [labMode, setLabMode] = useState<LabMode>(saved.labMode ?? 'xslt')
  const [labXml, setLabXml] = useState(saved.labXml ?? '')
  const [labXslt, setLabXslt] = useState(saved.labXslt ?? '')
  const [labXsd, setLabXsd] = useState(saved.labXsd ?? '')
  const [autoRun, setAutoRun] = useState(0)

  const T = dicts[lang]

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const data: Saved = { lang, tab, a, b, opts, labMode, labXml, labXslt, labXsd }
        localStorage.setItem(STORE, JSON.stringify(data))
      } catch {
        /* storage full or unavailable */
      }
    }, 300)
    return () => clearTimeout(id)
  }, [lang, tab, a, b, opts, labMode, labXml, labXslt, labXsd])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])

  useEffect(() => {
    history.replaceState(null, '', `#${tab}`)
  }, [tab])

  return (
    <I18nContext.Provider value={T}>
      <div className="shell">
        <header className="top">
          <a className="brand" href="#compare" onClick={() => setTab('compare')} aria-label="XmlDiff">
            <span className="brand__mark" aria-hidden="true">
              <span className="brand__lt">&lt;</span>
              <span className="brand__a" />
              <span className="brand__b" />
              <span className="brand__gt">/&gt;</span>
            </span>
            <span className="brand__word">
              xml<span>diff</span>
            </span>
          </a>

          <nav className="tabs" aria-label="Sections">
            <button type="button" className={tab === 'compare' ? 'is-on' : ''} aria-current={tab === 'compare' ? 'page' : undefined} onClick={() => setTab('compare')}>
              {T.tabCompare}
            </button>
            <button type="button" className={tab === 'lab' ? 'is-on' : ''} aria-current={tab === 'lab' ? 'page' : undefined} onClick={() => setTab('lab')}>
              {T.tabLab}
            </button>
          </nav>

          <button type="button" className="lang" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}>
            <Languages size={16} />
            {T.lang}
          </button>
        </header>

        <main>
          {tab === 'compare' ? (
            <ComparePage a={a} b={b} setA={setA} setB={setB} opts={opts} setOpts={setOpts} autoRun={autoRun} />
          ) : (
            <LabPage
              mode={labMode}
              setMode={setLabMode}
              xml={labXml}
              setXml={setLabXml}
              xslt={labXslt}
              setXslt={setLabXslt}
              xsd={labXsd}
              setXsd={setLabXsd}
              onCompare={(x, y) => {
                setA(x)
                setB(y)
                setTab('compare')
                setAutoRun((n) => n + 1)
              }}
            />
          )}
        </main>

        <footer className="foot">
          <Lock size={14} />
          <span>{T.privacy}</span>
        </footer>
      </div>
    </I18nContext.Provider>
  )
}
