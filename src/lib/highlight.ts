// Tiny XML line tokenizer used by the diff views, plus a helper that merges
// syntax tokens with diff "marks" into renderable spans.

export type Tok = 'punct' | 'tag' | 'attr' | 'value' | 'text' | 'comment' | 'pi' | 'entity'

export interface Token {
  start: number
  end: number
  cls: Tok
}

export function tokenize(line: string): Token[] {
  const out: Token[] = []
  let i = 0
  const n = line.length
  const push = (start: number, end: number, cls: Tok) => {
    if (end > start) out.push({ start, end, cls })
  }
  while (i < n) {
    if (line.startsWith('<!--', i)) {
      const end = line.indexOf('-->', i + 4)
      const stop = end < 0 ? n : end + 3
      push(i, stop, 'comment')
      i = stop
    } else if (line.startsWith('<?', i)) {
      const end = line.indexOf('?>', i + 2)
      const stop = end < 0 ? n : end + 2
      push(i, stop, 'pi')
      i = stop
    } else if (line[i] === '<') {
      const start = i
      i += line[i + 1] === '/' ? 2 : 1
      push(start, i, 'punct')
      const ns = i
      while (i < n && /[^\s/>]/.test(line[i])) i++
      push(ns, i, 'tag')
      // attributes
      while (i < n && line[i] !== '>' && !(line[i] === '/' && line[i + 1] === '>')) {
        if (/\s/.test(line[i])) {
          const ws = i
          while (i < n && /\s/.test(line[i])) i++
          push(ws, i, 'text')
        } else if (line[i] === '"' || line[i] === "'") {
          const q = line[i]
          const vs = i
          const end = line.indexOf(q, i + 1)
          i = end < 0 ? n : end + 1
          push(vs, i, 'value')
        } else if (line[i] === '=') {
          push(i, i + 1, 'punct')
          i++
        } else {
          const as = i
          while (i < n && /[^\s=>/"']/.test(line[i])) i++
          if (i === as) i++
          push(as, i, 'attr')
        }
      }
      if (i < n) {
        const ps = i
        i += line[i] === '/' ? 2 : 1
        push(ps, i, 'punct')
      }
    } else {
      const start = i
      while (i < n && line[i] !== '<') {
        if (line[i] === '&') {
          const semi = line.indexOf(';', i)
          if (semi > i && semi - i < 10) {
            push(start, i, 'text')
            push(i, semi + 1, 'entity')
            i = semi + 1
            continue
          }
        }
        i++
      }
      // re-scan pushes above may have emitted part of this run already
      const last = out[out.length - 1]
      const from = last && last.end > start ? last.end : start
      push(from, i, 'text')
    }
  }
  return out
}

export interface Span {
  text: string
  cls: Tok
  mark: boolean
}

/** Merge syntax tokens with marked ranges (from intra-line diff segments). */
export function spans(line: string, segs?: { text: string; mark?: boolean }[]): Span[] {
  const toks = tokenize(line)
  const marks: Array<[number, number]> = []
  if (segs) {
    let p = 0
    for (const s of segs) {
      if (s.mark) marks.push([p, p + s.text.length])
      p += s.text.length
    }
  }
  const cuts = new Set<number>([0, line.length])
  for (const t of toks) {
    cuts.add(t.start)
    cuts.add(t.end)
  }
  for (const [s, e] of marks) {
    cuts.add(s)
    cuts.add(e)
  }
  const points = [...cuts].sort((a, b) => a - b)
  const res: Span[] = []
  let ti = 0
  for (let k = 0; k < points.length - 1; k++) {
    const s = points[k]
    const e = points[k + 1]
    if (e <= s) continue
    while (ti < toks.length && toks[ti].end <= s) ti++
    const tok = toks[ti] && toks[ti].start <= s ? toks[ti].cls : 'text'
    const mark = marks.some(([ms, me]) => ms <= s && e <= me)
    const prev = res[res.length - 1]
    if (prev && prev.cls === tok && prev.mark === mark) prev.text += line.slice(s, e)
    else res.push({ text: line.slice(s, e), cls: tok, mark })
  }
  return res
}
