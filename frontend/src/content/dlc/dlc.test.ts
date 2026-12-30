import { describe, expect, it, vi } from 'vitest'
import { readModMeta, readUse, resolveMods, writeUse } from '../mods'
import {
  checkCatalog,
  createCatalog,
  createDlc,
  CURRENT,
  noStore,
  steamOwnership,
  stoveOwnership,
  testOwnership,
  type CatalogData,
  type OwnershipProvider,
} from './index'

const n = (en: string) => ({ en, kr: en })
// 가상 목록. 실제 판매 계획과 무관하다.
const DATA: CatalogData = {
  dlcs: [
    { id: 'x1', kind: 'expansion', name: n('X1') },
    { id: 'x2', kind: 'expansion', name: n('X2'), requires: ['x1'] },
    { id: 'x3', kind: 'expansion', name: n('X3') },
    { id: 'skin', kind: 'theme', name: n('Skin'), free: true },
  ],
  packs: [{ id: 'deluxe1', name: n('Deluxe'), expansions: ['x1', 'x2', 'x3'] }],
  content: [
    { id: 'core', kind: 'system', tier: 'base', name: n('Core') },
    { id: 'patch', kind: 'system', tier: 'free-update', name: n('Patch'), since: '1.1' },
    { id: 'early', kind: 'era', tier: 'early-access', dlc: 'x1', name: n('Early'), since: '1.1', freeFrom: '1.3' },
    { id: 'undated', kind: 'era', tier: 'early-access', dlc: 'x1', name: n('Undated') },
    { id: 'story', kind: 'scenario', tier: 'exclusive', dlc: 'x2', name: n('Story') },
    { id: 'look', kind: 'theme', tier: 'free-dlc', dlc: 'skin', name: n('Look') },
  ],
}
const memory = (init: Record<string, string> = {}) => {
  const data = new Map(Object.entries(init))
  return {
    data,
    get: (k: string) => data.get(k) ?? null,
    set: (k: string, v: string) => void data.set(k, v),
  }
}
async function game(
  provider: OwnershipProvider,
  release = '1.1.0',
  store = memory(),
) {
  const dlc = createDlc({ catalog: createCatalog(DATA), provider, release, store, timeoutMs: 20 })
  await dlc.refresh()
  return dlc
}
const reasons = (dlc: ReturnType<typeof createDlc>) =>
  Object.fromEntries(DATA.content.map((c) => [c.id, dlc.access(c.id).reason]))

describe('catalog', () => {
  it('ships without DLC, so nothing in the current game is locked', () =>
    expect(CURRENT).toEqual({ content: [], dlcs: [], packs: [] }))
  it('accepts the sample and names every mistake in a bad one', () => {
    expect(checkCatalog(DATA)).toEqual([])
    const bad = checkCatalog({
      dlcs: [
        { id: 'a', kind: 'expansion', name: {}, requires: ['b', 'zz'] },
        { id: 'b', kind: 'expansion', name: {}, requires: ['a'] },
        { id: 'f', kind: 'theme', name: {}, free: true, requires: ['a'] },
      ],
      packs: [{ id: 'p', name: {}, expansions: ['a', 'a', 'f'] }],
      content: [
        { id: 'a', kind: 'era', tier: 'exclusive', dlc: 'b', name: {}, freeFrom: '2' },
        { id: 'c', kind: 'era', tier: 'base', dlc: 'a', name: {} },
        { id: 'd', kind: 'era', tier: 'early-access', name: {}, since: 'soon' },
        { id: 'e', kind: 'theme', tier: 'free-dlc', dlc: 'a', name: {} },
      ],
    }).join('\n')
    for (const text of [
      'a: duplicate id', 'a: requires unknown DLC zz', 'a: requires itself', 'b: requires itself',
      'f: free DLC requires paid DLC a', 'p: needs 3 different expansions', 'p: f is not an expansion',
      'a: only early-access content can become free', 'c: base content cannot belong to a DLC',
      'd: needs a known DLC', 'd: bad since', 'e: free-dlc does not match DLC a',
    ]) expect(bad).toContain(text)
    expect(() => createCatalog({ ...DATA, packs: [{ id: 'p', name: {}, expansions: [] }] })).toThrow()
  })
})

describe('access', () => {
  it('separates the five kinds of content for a player without DLC', async () =>
    expect(reasons(await game(testOwnership()))).toEqual({
      core: 'included', patch: 'included', early: 'not-owned',
      undated: 'not-owned', story: 'not-owned', look: 'not-claimed',
    }))
  it('opens early content by game version, not by ownership or the clock', async () => {
    const none = testOwnership()
    const mine = testOwnership(['x1'])
    expect((await game(mine, '1.0.9')).access('early').reason).toBe('not-yet')
    expect((await game(mine, '1.2.9')).access('early').reason).toBe('owned')
    expect((await game(none, '1.2.9')).available('early')).toBe(false)
    expect((await game(none, '1.3.0-rc.1')).available('early')).toBe(false)
    expect((await game(none, '1.3.0')).access('early').reason).toBe('now-free')
    expect((await game(none, '9.0.0')).available('undated')).toBe(false)
    expect((await game(none, '9.0.0')).available('story')).toBe(false)
    vi.useFakeTimers({ now: new Date('2099-01-01'), toFake: ['Date'] })
    try {
      expect((await game(none, '1.2.9')).available('early')).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
  it('needs every required DLC and expands Deluxe packs', async () => {
    const half = await game(testOwnership(['x2']))
    expect(half.access('story')).toMatchObject({ reason: 'needs-dlc', missing: ['x1'] })
    const pack = await game(testOwnership(['deluxe1', 'not-in-catalog']))
    expect(pack.list().filter((d) => d.owned).map((d) => d.id)).toEqual(['x1', 'x2', 'x3'])
    expect(pack.available('story')).toBe(true)
  })
  it('lets players turn a DLC off, but not content that became free', async () => {
    const store = memory()
    const dlc = await game(testOwnership(['x1', 'x2']), '1.1', store)
    dlc.setEnabled('x1', false)
    expect(dlc.access('early').reason).toBe('off')
    expect(dlc.access('story')).toMatchObject({ reason: 'needs-dlc', missing: ['x1'] })
    expect((await game(testOwnership(['x1']), '1.1', store)).access('early').reason).toBe('off')
    expect((await game(testOwnership(['x1']), '1.3', store)).available('early')).toBe(true)
    dlc.setEnabled('x1', true)
    expect(dlc.available('story')).toBe(true)
  })
})

describe('ownership', () => {
  it('uses the last confirmed answer while offline and drops it after a refund', async () => {
    const store = memory()
    const shop = testOwnership(['x1'])
    await game(shop, '1.1', store)
    shop.set({ status: 'offline' })
    const offline = await game(shop, '1.1', store)
    expect([offline.available('early'), offline.source]).toEqual([true, 'last-check'])
    shop.set(Error('sdk crashed'))
    expect((await game(shop, '1.1', store)).available('early')).toBe(true)
    shop.set({ status: 'ok', owned: [] })
    await offline.refresh()
    expect([offline.available('early'), offline.source]).toEqual([false, 'store'])
  })
  it('says "not confirmed" when there has never been an answer', async () => {
    const shop = testOwnership()
    shop.set({ status: 'offline' })
    expect((await game(shop)).access('early').reason).toBe('unverified')
    expect((await game(noStore)).available('core')).toBe(true)
  })
  it('does not wait forever or trust another store’s record', async () => {
    const stuck: OwnershipProvider = { platform: 'steam', read: () => new Promise(() => {}) }
    expect((await game(stuck)).access('early').reason).toBe('unverified')
    const store = memory({ hemicycleDlcOwned: '{"platform":"stove","owned":["x1"]}' })
    expect((await game(stuck, '1.1', store)).available('early')).toBe(false)
  })
  it('survives damaged settings and storage that cannot be written', async () => {
    const store = memory({ hemicycleDlcOwned: '{', hemicycleDlcOff: '"x"' })
    store.set = () => { throw Error('full') }
    expect((await game(testOwnership(['x1']), '1.1', store)).available('early')).toBe(true)
  })
  it('maps store products through the platform adapters', async () => {
    const steam = steamOwnership({ isDlcInstalled: (id) => id === 11 }, { x1: 11, x2: 12 })
    expect(await steam.read()).toEqual({ status: 'ok', owned: ['x1'] })
    const client = { isOnline: () => true, ownedProducts: async () => ['P2', 'other'] }
    expect(await stoveOwnership(client, { x1: 'P1', x2: 'P2' }).read()).toEqual({ status: 'ok', owned: ['x2'] })
    expect(await stoveOwnership({ ...client, isOnline: () => false }, {}).read()).toEqual({ status: 'offline' })
  })
})

describe('saves and mods', () => {
  it('records DLC content only, and keeps it when the DLC is gone', async () => {
    const owner = await game(testOwnership(['x1', 'skin']))
    expect(['core', 'early', 'early', 'look', 'story'].map(owner.use)).toEqual([true, true, true, true, false])
    const saved = JSON.parse(JSON.stringify(writeUse(readUse(null), [], () => false, owner.usedContent())))
    expect(saved).toEqual({ v: 1, mods: [], content: [{ id: 'early', dlc: 'x1', name: n('Early') }] })
    const other = await game(testOwnership())
    other.loadUsed(saved)
    expect(other.missing()).toMatchObject([{ id: 'early', access: { reason: 'not-owned' } }])
    expect(writeUse(readUse(saved), [], () => false, other.usedContent())).toEqual(saved)
    const later = await game(testOwnership(), '1.3')
    later.loadUsed(saved)
    expect(later.missing()).toEqual([])
  })
  it('names content from a newer game and ignores damaged records', async () => {
    const dlc = await game(testOwnership())
    dlc.loadUsed({ content: [{ id: 'future', name: { en: 'Future' } }, null, { id: 5 }, { id: 'x', name: 'bad' }] })
    expect(dlc.missing().map((m) => [m.id, m.name, m.access.reason])).toEqual([
      ['future', { en: 'Future' }, 'unknown'],
      ['x', {}, 'unknown'],
    ])
    for (const bad of [null, 3, { content: 'x' }]) dlc.loadUsed(bad)
    expect(dlc.usedContent()).toEqual([])
  })
  it('keeps mods that use DLC content off until it is available', async () => {
    const { meta, issues } = readModMeta({ id: 'm', requiresContent: ['early'] })
    const run = async (owned: string[]) => {
      const dlc = await game(testOwnership(owned))
      return resolveMods([{ meta: meta!, issues }], { hasContent: dlc.available })
    }
    expect((await run([])).mods[0].issues).toEqual([{ code: 'content', id: 'early' }])
    expect((await run(['x1'])).active).toEqual(['m'])
    expect(readModMeta({ id: 'dlc.x1' }).meta).toBeNull()
  })
})
