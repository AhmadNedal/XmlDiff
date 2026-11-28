# XmlDiff

Compare XML documents by structure, run XSLT transforms and validate against XSD — entirely in the browser. No backend, nothing is uploaded.

## Run it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

Production build (static files in `dist/`, can be hosted on any static host such as IIS, Nginx, Netlify or GitHub Pages):

```bash
npm run build
npm run preview
```

> The built site must be served over http(s). Opening `dist/index.html` directly from disk will not load the WebAssembly engines.

## Features

**Compare**
- Structural diff: each change is reported with its XPath (`/order/items/item[2]/@qty`), old and new value.
- Elements with an `id`, `key`, `code`, `uid`, `guid`, `ref` or `name` attribute are matched by that key, so reordering or replacing them is reported correctly.
- Options: ignore whitespace, attribute order, comments and namespaces.
- Three views: side by side (with word-level highlights and folded unchanged lines), inline, and a filterable change list. Clicking a change jumps to its line.
- Drag and drop files, format (pretty print), swap sides, copy or download a text report.
- Ctrl + Enter runs the comparison.

**XSLT & XSD**
- XSLT 1.0 transforms through [`xslt-polyfill`](https://github.com/mfreed7/xslt_polyfill) (libxslt in WebAssembly). Chrome removed its built-in XSLT engine in version 158, so the app does not depend on it. HTML output gets a live preview, and the output can be sent to Compare against the input.
- XSD 1.0 validation through [`xmllint-wasm`](https://github.com/noppa/xmllint-wasm) (libxml2 in WebAssembly), with line numbers; click an issue to jump to it.

The interface is available in English and Arabic (RTL). Editor contents are saved in the browser's local storage.

## Project layout

```
src/
  App.tsx                  shell, tabs, language, persistence
  components/
    ComparePage.tsx        compare screen
    DiffViews.tsx          side-by-side, inline and change list views
    LabPage.tsx            XSLT / XSD screen
    XmlEditor.tsx          CodeMirror editor with file drop and format
  lib/
    xml.ts                 parsing, normalisation, pretty printing
    diff.ts                structural diff and line alignment
    engines.ts             XSLT and XSD engines (lazy loaded)
    highlight.ts           XML tokenizer for the diff views
    i18n.ts                English / Arabic strings
    samples.ts             example documents
  styles.css               theme and layout
```

## Limits

- XSLT 2.0/3.0 is not supported (the engine is XSLT 1.0). For 2.0/3.0, SaxonJS would be the replacement.
- XSD `xs:include` / `xs:import` of other local files is not wired up yet; single-file schemas work.
- Very large files (tens of MB) work but the side-by-side view renders every changed line, so it can get slow.
