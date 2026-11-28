import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror'
import { xml } from '@codemirror/lang-xml'
import { EditorView, Decoration, type DecorationSet } from '@codemirror/view'
import { StateField, StateEffect, RangeSetBuilder } from '@codemirror/state'
import { createTheme } from '@uiw/codemirror-themes'
import { tags as t } from '@lezer/highlight'
import { FileUp, Sparkles, Eraser } from 'lucide-react'
import { useT } from '../lib/i18n'
import { formatXml } from '../lib/xml'

const inkTheme = createTheme({
  theme: 'dark',
  settings: {
    background: 'transparent',
    foreground: '#d9e2ef',
    caret: '#d9b26f',
    selection: '#2a4066',
    selectionMatch: '#22385a',
    lineHighlight: '#ffffff08',
    gutterBackground: 'transparent',
    gutterForeground: '#4f6385',
    gutterBorder: 'transparent',
  },
  styles: [
    { tag: [t.tagName], color: '#8fb8ff' },
    { tag: [t.attributeName], color: '#d9b26f' },
    { tag: [t.attributeValue, t.string], color: '#9fdcc4' },
    { tag: [t.comment], color: '#5f7392', fontStyle: 'italic' },
    { tag: [t.angleBracket, t.definitionOperator, t.punctuation], color: '#61779a' },
    { tag: [t.processingInstruction, t.meta, t.documentMeta], color: '#b59cff' },
    { tag: [t.content], color: '#d9e2ef' },
    { tag: [t.character], color: '#ff9fae' },
  ],
})

const setErrorLine = StateEffect.define<number | null>()
const errorField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(setErrorLine)) {
        if (e.value == null || e.value < 1 || e.value > tr.state.doc.lines) return Decoration.none
        const line = tr.state.doc.line(e.value)
        const b = new RangeSetBuilder<Decoration>()
        b.add(line.from, line.from, Decoration.line({ class: 'cm-error-line' }))
        return b.finish()
      }
    }
    return value.map(tr.changes)
  },
  provide: (f) => EditorView.decorations.from(f),
})

interface Props {
  title: string
  badge?: ReactNode
  value: string
  onChange: (v: string) => void
  errorLine?: number | null
  height?: string
  accent?: 'a' | 'b' | 'neutral'
  actions?: ReactNode
  readOnly?: boolean
  accept?: string
}

export function XmlEditor({ title, badge, value, onChange, errorLine, height = '360px', accent = 'neutral', actions, readOnly, accept = '.xml,.xsd,.xsl,.xslt,.txt,.config,.wsdl,.svg,.html' }: Props) {
  const T = useT()
  const ref = useRef<ReactCodeMirrorRef>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [fileName, setFileName] = useState<string | null>(null)
  const extensions = useMemo(() => [xml(), errorField, EditorView.lineWrapping], [])

  // Push the error line into the editor whenever it changes.
  useEffect(() => {
    const view = ref.current?.view
    if (!view) return
    view.dispatch({ effects: setErrorLine.of(errorLine ?? null) })
    if (errorLine && errorLine <= view.state.doc.lines) {
      view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(errorLine).from, { y: 'center' }) })
    }
  }, [errorLine])

  const readFile = async (file: File) => {
    const text = await file.text()
    setFileName(file.name)
    onChange(text)
  }

  return (
    <section
      className={`editor editor--${accent} ${dragging ? 'is-dragging' : ''}`}
      onDragOver={(e) => {
        if (readOnly) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return
        setDragging(false)
      }}
      onDrop={(e) => {
        if (readOnly) return
        e.preventDefault()
        setDragging(false)
        const f = e.dataTransfer.files?.[0]
        if (f) readFile(f)
      }}
    >
      <header className="editor__head">
        <div className="editor__title">
          {badge}
          <h3>{title}</h3>
          {fileName && <span className="editor__file" title={fileName}>{fileName}</span>}
        </div>
        <div className="editor__actions">
          {actions}
          {!readOnly && (
            <>
              <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()} title={T.open} aria-label={T.open}>
                <FileUp size={16} />
              </button>
              <button
                type="button"
                className="icon-btn"
                title={T.format}
                aria-label={T.format}
                onClick={() => {
                  const f = formatXml(value)
                  if (f != null) onChange(f)
                }}
              >
                <Sparkles size={16} />
              </button>
              <button
                type="button"
                className="icon-btn"
                title={T.clear}
                aria-label={T.clear}
                onClick={() => {
                  setFileName(null)
                  onChange('')
                }}
              >
                <Eraser size={16} />
              </button>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept={accept}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) readFile(f)
              e.target.value = ''
            }}
          />
        </div>
      </header>
      <div className="editor__body" dir="ltr">
        <CodeMirror
          ref={ref}
          value={value}
          height={height}
          theme={inkTheme}
          extensions={extensions}
          onChange={onChange}
          readOnly={readOnly}
          placeholder={T.pastePlaceholder}
          basicSetup={{ foldGutter: true, highlightActiveLine: !readOnly, autocompletion: false }}
          onCreateEditor={(view) => {
            if (errorLine) view.dispatch({ effects: setErrorLine.of(errorLine) })
          }}
        />
        {dragging && <div className="editor__drop">{T.dropHere}</div>}
      </div>
    </section>
  )
}
