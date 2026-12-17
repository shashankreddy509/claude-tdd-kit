// Pure logic for the "Left undone" card: TODOs and skipped tests written into files. Reply lines are not
// scanned: report headings ("Skipped:", "Not proven yet") filled the card with noise (owner ruled 2026-10-09).
import type { Undone } from '../types'

export const MAX_UNDONE = 9
export const KEYS = 'abcdefghi'

// Skip markers: JS (.skip, xit), pytest, JUnit 4/5, Go t.Skip, Rust #[ignore], Swift XCTSkip / .disabled(,
// .NET Skip = "..." / [Ignore], PHPUnit markTestSkipped, RSpec xit 'x' do.
const TODO_RE =
  /\b(TODO|FIXME)\b|\.skip\(|\bx(it|describe)\(|@pytest\.mark\.skip|@Ignore\b|@Disabled\b|\bt\.Skip(?:f|Now)?\(|#\[ignore\]|\bXCTSkip\b|\.disabled\(|\bSkip\s*=\s*"|\[Ignore\b|markTestSkipped\(|\bx(it|describe|context)\s+['"]/

const squash = (s: string) => s.trim().replace(/^[-*>\d.)\s]+/, '').replace(/\s+/g, ' ')
// Windows paths come with backslashes: the card shows the file name either way.
const base = (path: string) => path.split(/[\\/]/).pop() ?? path

// Lines added by a write that carry a TODO or a skipped test; lines already in `before` were not added now.
// Each entry keeps its file and its trimmed line, so stillOpen can check later whether the line is still there.
export function todoEntries(path: string, after: string, before = ''): Undone[] {
  const old = new Set(before.split('\n').map(l => l.trim()))
  return after
    .split('\n')
    .filter(l => TODO_RE.test(l) && !old.has(l.trim()))
    .map(l => ({ text: `${base(path)}: ${squash(l)}`, path, line: l.trim() }))
}

export const fileTodos = (path: string, after: string, before = ''): string[] => todoEntries(path, after, before).map(u => u.text)

// New entries go on top, a repeat of an open entry is dropped, the list stays at MAX_UNDONE.
export function addUndone(list: readonly Undone[], items: ReadonlyArray<string | Undone>): Undone[] {
  const seen = new Set(list.map(u => u.text))
  const fresh: Undone[] = []
  for (const it of items) {
    const u = typeof it === 'string' ? { text: it } : it
    if (seen.has(u.text)) continue
    seen.add(u.text)
    fresh.push(u)
  }
  return [...fresh, ...list].slice(0, MAX_UNDONE)
}

// The files the open entries point at, each once.
export const pathsOf = (list: readonly Undone[]): string[] => [...new Set(list.flatMap(u => (u.path ? [u.path] : [])))]

// Drops an entry once its line is gone from its file (`files`: path -> content, null = the file is gone). An entry
// with no path (written before 0.4.2) or whose file was not read stays: nothing shows it was done.
export function stillOpen(list: readonly Undone[], files: Readonly<Record<string, string | null>>): Undone[] {
  const lines = new Map<string, Set<string>>()
  return list.filter(u => {
    if (!u.path || u.line === undefined || !(u.path in files)) return true
    const text = files[u.path]
    if (text === null) return false
    if (!lines.has(u.path)) lines.set(u.path, new Set(text.split('\n').map(l => l.trim())))
    return lines.get(u.path)!.has(u.line)
  })
}

export const doItNow = (u: Undone) => `You left this undone: ${u.text} Do it now.`
