import { expect, test } from 'claude-code/testing'

import { MAX_UNDONE, addUndone, doItNow, fileTodos, pathsOf, stillOpen, todoEntries } from './undone'

test('file TODOs and skipped tests: only lines this write added', () => {
  const before = 'a()\n// TODO: old one\n'
  const after = 'a()\n// TODO: old one\n// TODO: retry with backoff\nit.skip("flaky", f)\nb()\n'
  expect(fileTodos('/x/src/retry.ts', after, before)).toEqual([
    'retry.ts: // TODO: retry with backoff',
    'retry.ts: it.skip("flaky", f)',
  ])
  expect(fileTodos('t.py', '@pytest.mark.skip\nok = 1\n')).toEqual(['t.py: @pytest.mark.skip'])
  expect(fileTodos('a.ts', 'const todo = 1\n')).toEqual([])
  const skips = ['@Disabled("flaky")', 't.Skip("needs db")', '#[ignore]', 'throw XCTSkip("ci")', '@Test(.disabled("slow"))',
    '[Fact(Skip = "flaky")]', '[Ignore("slow")]', '$this->markTestSkipped("no db");', "xit 'charges once' do"]
  expect(fileTodos('s.txt', skips.join('\n'))).toEqual(skips.map(l => `s.txt: ${l}`))
  expect(fileTodos('s.go', 't.Skipped()\n')).toEqual([])
  expect(fileTodos('c.cs', 'var SkipCount = 0\n')).toEqual([])
})

test('new entries on top, repeats dropped, capped', () => {
  const one = addUndone([], ['a', 'a', 'b'])
  expect(one).toEqual([{ text: 'a' }, { text: 'b' }])
  expect(addUndone(one, ['b', 'c'])[0]).toEqual({ text: 'c' })
  expect(addUndone(one, ['b', 'c']).length).toBe(3)
  const many = addUndone([], Array.from({ length: 20 }, (_, i) => `t${i}`))
  expect(many.length).toBe(MAX_UNDONE)
})

test('do it now prompt', () => {
  expect(doItNow({ text: 'run the restart check.' })).toBe('You left this undone: run the restart check. Do it now.')
})

test('entries carry their file and line; a Windows path shows only the file name', () => {
  expect(todoEntries('C:\\app\\src\\Vm.kt', 'fun retry() { TODO("Phase 4") }\nfun ok() = 1\n')).toEqual([
    { text: 'Vm.kt: fun retry() { TODO("Phase 4") }', path: 'C:\\app\\src\\Vm.kt', line: 'fun retry() { TODO("Phase 4") }' },
  ])
  expect(addUndone([], todoEntries('/x/a.ts', '  // TODO: one\n'))).toEqual([{ text: 'a.ts: // TODO: one', path: '/x/a.ts', line: '// TODO: one' }])
})

test('an entry closes itself once its line is gone from the file', () => {
  const list = [
    ...todoEntries('/x/Vm.kt', 'fun retry() { TODO("Phase 4") }\nfun more() { TODO("Phase 4") }\n'),
    ...todoEntries('/x/gone.ts', '// TODO: deleted file\n'),
    { text: 'legacy entry without a path' },
  ]
  expect(pathsOf(list)).toEqual(['/x/Vm.kt', '/x/gone.ts'])
  // retry() got real code (indent changed on the line that stayed), gone.ts was deleted, the legacy entry cannot be checked.
  const files = { '/x/Vm.kt': 'fun retry() {\n  tick += 1\n}\n    fun more() { TODO("Phase 4") }\n', '/x/gone.ts': null }
  expect(stillOpen(list, files).map(u => u.text)).toEqual(['Vm.kt: fun more() { TODO("Phase 4") }', 'legacy entry without a path'])
  // A file that was not read (absent from the map) keeps its entries: no evidence, no removal.
  expect(stillOpen(list, {}).length).toBe(4)
})
