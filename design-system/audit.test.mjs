import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyExceptions, hint, scanCss } from './audit.mjs'

test('a raw spacing next to a token is still counted', () => {
  const spacing = (css) => scanCss(css).filter((f) => f.kind === 'spacing').map((f) => f.raw)
  assert.deepEqual(spacing('.a { padding: 8px var(--pz-space-16) 8px 4px; }'), ['8px', '8px', '4px'])
  assert.deepEqual(spacing('.a { padding: var(--pz-space-8) var(--pz-space-16); }'), [])
  assert.deepEqual(spacing('.a { margin: calc(-1 * var(--pz-space-8)) 0 env(safe-area-inset-bottom); }'), [])
})

test('a shadow token stays a token when it is marked !important', () => {
  const shadows = (css) => scanCss(css).filter((f) => f.kind === 'shadow').map((f) => f.raw)
  assert.deepEqual(shadows('.a { box-shadow: var(--pz-ring-error) !important; }'), [])
  assert.deepEqual(shadows('.a { box-shadow: var(--pz-ring-error); }'), [])
  assert.deepEqual(shadows('.a { box-shadow: 0 0 0 2px red !important; }'), ['0 0 0 2px red !important'])
})

const report = { tokens: [2, 4, 8, 12, 16, 24, 32].map((n) => ({ name: `--pz-space-${n}`, value: `${n}px` })) }

test('a negative spacing keeps its sign', () => {
  assert.equal(hint(report, 'spacing', '-8px'), 'use calc(-1 * var(--pz-space-8))')
  assert.equal(hint(report, 'spacing', '-6px'), '-8px, calc(-1 * var(--pz-space-8))')
  assert.equal(hint(report, 'spacing', '-2px'), 'use calc(-1 * var(--pz-space-2))')
})

test('a positive spacing takes the closest step', () => {
  assert.equal(hint(report, 'spacing', '8px'), 'use var(--pz-space-8)')
  assert.equal(hint(report, 'spacing', '10px'), '12px, var(--pz-space-12)')
})

test('a listed exception is left out of the counts, an unlisted value stays', () => {
  const items = [
    { file: 'a.jsx', kind: 'color', key: '#4285f4' },
    { file: 'a.jsx', kind: 'color', key: '#123456' },
    { file: 'b.jsx', kind: 'color', key: '#4285f4' },
  ]
  const { kept, justified, unused } = applyExceptions(items, [{ file: 'a.jsx', kind: 'color', value: '#4285f4', reason: 'brand' }])
  assert.deepEqual(kept.map((i) => `${i.file} ${i.key}`), ['a.jsx #123456', 'b.jsx #4285f4'])
  assert.equal(justified[0].reason, 'brand')
  assert.deepEqual(unused, [])
})

test('an exception that matches nothing is reported, so it can be removed', () => {
  const stale = { file: 'a.jsx', kind: 'color', value: '#4285f4', reason: 'brand' }
  assert.deepEqual(applyExceptions([], [stale]).unused, [stale])
})
