import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { compareVersions, parseRange, parseVersion } from '../version'
import {
  collectMods,
  compareUse,
  moveMod,
  noWorkshop,
  readModMeta,
  readUse,
  resolveMods,
  workshopSource,
  writeUse,
  type ResolveOptions,
} from './index'

const mod = (id: string, more: object = {}) => {
  const { meta, issues } = readModMeta({ id, version: '1.0.0', ...more })
  if (!meta) throw Error('bad test mod ' + id)
  return { meta, issues }
}
const plan = (list: ReturnType<typeof mod>[], options?: ResolveOptions) => {
  const { active, mods } = resolveMods(list, options)
  return {
    active,
    why: Object.fromEntries(
      mods
        .filter((m) => m.status === 'blocked')
        .map((m) => [m.id, m.issues.map((i) => i.code)]),
    ),
  }
}

describe('versions', () => {
  const cmp = (a: string, b: string) =>
    Math.sign(compareVersions(parseVersion(a)!, parseVersion(b)!))
  it('compares each place as a number and puts pre-releases first', () => {
    expect(cmp('0.10.0', '0.9.0')).toBe(1)
    expect(cmp('1.0', '1.0.0')).toBe(0)
    expect(cmp('1.0.0-rc.2', '1.0.0')).toBe(-1)
    expect(cmp('1.0.0-rc.10', '1.0.0-rc.2')).toBe(1)
  })
  it.each([
    ['>=0.73 <2', '1.4.0', true],
    ['>= 0.73 < 2', '2.0.0', false],
    ['1.2', '1.2.9', true],
    ['1.2', '1.3.0', false],
    ['<1 || 3', '3.5.0', true],
    ['*', '9.9.9', true],
    ['', '0.0.1', true],
  ])('%s against %s', (range, version, ok) =>
    expect(parseRange(range)!(parseVersion(version)!)).toBe(ok),
  )
  it.each(['banana', '>=', '1.x', '^1', '>=1 oops', '||'])(
    'rejects %s',
    (range) => expect(parseRange(range)).toBeNull(),
  )
})

describe('mod information', () => {
  it.each(['__proto__', 'constructor', 'toString', '', 'a b', '../up', 'x'.repeat(65)])(
    'refuses the id %j',
    (id) => expect(readModMeta({ id }).meta).toBeNull(),
  )
  it('keeps base game names for the base game', () => {
    expect(readModMeta({ id: 'campaign.korea' }).issues[0].code).toBe('reserved-id')
    expect(readModMeta({ id: 'campaign.korea' }, null, { trusted: true }).meta?.id).toBe('campaign.korea')
  })
  it('reads old mods without the new fields', () => {
    const { meta, issues } = readModMeta({ id: 'old', name: 'Old', version: 'beta two' })
    expect(issues).toEqual([])
    expect(meta).toMatchObject({ version: 'beta two', dependencies: [], conflicts: [], gameVersion: '' })
    expect(plan([{ meta: meta!, issues }], { gameVersion: '0.73.0' }).active).toEqual(['old'])
  })
  it('takes missing fields from the item file and accepts both list styles', () => {
    const { meta } = readModMeta(
      { id: 'a', dependencies: { b: '>=1' } },
      { id: 'ignored', title: 'Title', conflicts: ['c'] },
    )
    expect(meta).toMatchObject({
      id: 'a',
      name: 'Title',
      dependencies: [{ id: 'b', range: '>=1' }],
      conflicts: [{ id: 'c', range: '' }],
    })
  })
  it('reports unreadable fields instead of ignoring them', () => {
    const bad = mod('a', { gameVersion: 'soon', dependencies: [{ id: 'b', version: 'x' }, 5] })
    expect(bad.issues.map((i) => i.code)).toEqual(['bad-field', 'bad-field', 'bad-field'])
    expect(plan([bad, mod('c')]).active).toEqual(['c'])
  })
})

describe('load plan', () => {
  it('loads requirements first and otherwise keeps the chosen order', () => {
    const list = [mod('a', { dependencies: ['c'] }), mod('b'), mod('c')]
    expect(plan(list).active).toEqual(['b', 'c', 'a'])
    expect(plan(list, { order: ['c', 'gone', 'a'] }).active).toEqual(['c', 'a', 'b'])
  })
  it('treats loadAfter as a wish', () => {
    const a = mod('a', { loadAfter: ['b', 'missing'] })
    expect(plan([a, mod('b')]).active).toEqual(['b', 'a'])
    expect(plan([a, mod('b', { loadAfter: ['a'] })]).active).toEqual(['a', 'b'])
  })
  it('blocks only the mods that depend on a problem', () => {
    const list = [
      mod('top', { dependencies: ['middle'] }),
      mod('middle', { dependencies: ['gone'] }),
      mod('needs-off', { dependencies: ['off'] }),
      mod('off'),
      mod('needs-new', { dependencies: [{ id: 'fine', version: '>=2' }] }),
      mod('future', { gameVersion: '>=5' }),
      mod('fine'),
    ]
    expect(plan(list, { off: new Set(['off']), gameVersion: '0.73.0' })).toEqual({
      active: ['fine'],
      why: {
        top: ['dependency-blocked'],
        middle: ['dependency-missing'],
        'needs-off': ['dependency-off'],
        'needs-new': ['dependency-version'],
        future: ['game-version'],
      },
    })
  })
  it('separates a cycle from the mods that only lean on it', () => {
    const list = [
      mod('a', { dependencies: ['b'] }),
      mod('b', { dependencies: ['a'] }),
      mod('c', { dependencies: ['a'] }),
      mod('d'),
    ]
    expect(plan(list)).toEqual({
      active: ['d'],
      why: { a: ['cycle'], b: ['cycle'], c: ['dependency-blocked'] },
    })
  })
  it('keeps the earlier of two conflicting mods, whichever one declares it', () => {
    const list = [mod('a'), mod('b', { conflicts: ['a'] }), mod('c', { dependencies: ['b'] })]
    expect(plan(list)).toEqual({
      active: ['a'],
      why: { b: ['conflict'], c: ['dependency-blocked'] },
    })
    expect(plan(list, { order: ['b'] }).active).toEqual(['b', 'c'])
    expect(plan(list, { off: new Set(['a']) }).active).toEqual(['b', 'c'])
  })
  it('does not let a blocked mod block others through a conflict', () => {
    const list = [mod('x', { conflicts: ['y'], dependencies: ['gone'] }), mod('y')]
    expect(plan(list).active).toEqual(['y'])
  })
  it('limits conflicts to the versions they name', () => {
    const list = (version: string) => [
      mod('a', { version }),
      mod('b', { conflicts: [{ id: 'a', version: '<2' }] }),
    ]
    expect(plan(list('1.9')).active).toEqual(['a'])
    expect(plan(list('2.0')).active).toEqual(['a', 'b'])
  })
  it('moves one step and stops at the ends', () => {
    expect(moveMod(['a', 'b', 'c'], [], 'c', -1)).toEqual(['a', 'c', 'b'])
    expect(moveMod(['a', 'b', 'c'], ['b'], 'b', -1)).toEqual(['b', 'a', 'c'])
  })
  it('handles 300 chained mods', () => {
    const list = Array.from({ length: 300 }, (_, i) =>
      mod('m' + i, i < 299 ? { dependencies: ['m' + (i + 1)] } : {}),
    )
    expect(plan(list).active[0]).toBe('m299')
  })
})

describe('save record', () => {
  const used = (id: string, version = '1.0') => ({ id, version, name: id.toUpperCase() })
  it('keeps a missing mod on record while the save still holds its data', () => {
    const first = writeUse(readUse(null), [used('a'), used('b')], () => false)
    const later = writeUse(readUse(first), [used('a')], (id) => id === 'b')
    expect(later?.mods.map((m) => m.id)).toEqual(['a', 'b'])
    expect(writeUse(readUse(later), [used('a')], () => false)?.mods).toHaveLength(1)
  })
  it('adds nothing to saves without mods', () =>
    expect(writeUse(readUse(undefined), [], () => true)).toBeNull())
  it('names missing, inactive and changed mods', () => {
    const use = readUse({ v: 1, mods: [used('a'), used('b'), used('c'), used('d')] })
    const now = new Map([
      ['b', { version: '1.0', active: false }],
      ['c', { version: '2.0', active: true }],
      ['d', { version: '1.0', active: true }],
    ])
    expect(compareUse(use, now).map((d) => [d.id, d.kind])).toEqual([
      ['a', 'missing'],
      ['b', 'inactive'],
      ['c', 'version'],
    ])
  })
  it('survives damaged records and reads its own output unchanged', () => {
    for (const bad of [null, 5, [], { mods: 'x' }, { mods: [null, 3, { id: '__proto__' }] }])
      expect(readUse(bad)).toEqual({ v: 1, mods: [] })
    const once = readUse({ mods: [used('a'), used('a'), { id: 'b', version: 7 }] })
    expect(readUse(JSON.parse(JSON.stringify(once)))).toEqual(once)
  })
})

describe('sources', () => {
  it('keeps other sources when one fails', () => {
    const { packages, failed } = collectMods([
      { id: 'broken', list: () => { throw Error('disk') } },
      { id: 'local', list: () => [{ source: 'local', data: {} }] },
      workshopSource(noWorkshop),
      workshopSource({ platform: 'test', available: () => true, installed: () => [{ data: { id: 'w' }, itemId: '7' }] }),
    ])
    expect(packages.map((p) => p.source)).toEqual(['local', 'workshop'])
    expect(failed).toEqual([{ source: 'broken', message: 'disk' }])
  })
  it('resolves the bundled example mods', () => {
    const load = (name: string) => {
      const file = (f: string) =>
        JSON.parse(readFileSync(new URL(`../../../../docs/example-mods/${name}/${f}`, import.meta.url), 'utf8'))
      const { meta, issues } = readModMeta(file('script.json'), file('hemicycle-item.json'))
      return { meta: meta!, issues }
    }
    expect(plan(['addon', 'rival', 'base'].map(load), { gameVersion: '0.73.0' })).toEqual({
      active: ['example.closed-house'],
      why: { 'example.forum': ['conflict'], 'example.forum-plus': ['dependency-blocked'] },
    })
    expect(plan(['addon', 'base'].map(load), { gameVersion: '1.0.0' }).active).toEqual([
      'example.forum',
      'example.forum-plus',
    ])
  })
})
