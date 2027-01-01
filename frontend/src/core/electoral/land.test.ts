import { describe, expect, it } from 'vitest'
import { match, prune, record, restoreLand } from './land'

const names = (id: string) => ({ a: '가', b: '나', c: '다' })[id] ?? ''
const move = (region: string, from: string, to: string) => ({ region, name: region + '주', from, to })

describe('영토가 바뀐 뒤의 명단', () => {
  it('우리 땅이 오간 것만 적고, 남의 나라끼리 바꾼 땅은 적지 않는다', () => {
    const l = record([], [move('r1', 'a', 'b'), move('r2', 'b', 'a'), move('r3', 'b', 'c'), move('r4', 'a', 'a')], 'a', names, 10)
    expect(l.map((x) => [x.region, x.kind, x.other, x.otherName, x.at])).toEqual([['r1', 'lost', 'b', '나', 10], ['r2', 'gained', 'b', '나', 10]])
    expect(record([], [move('r1', 'a', 'b')], '', names, 10)).toEqual([])
  })
  it('정리하기 전에 되돌아온 땅은 빠지고, 잃은 땅의 주인이 또 바뀌면 따라간다', () => {
    const l = record([], [move('r1', 'a', 'b'), move('r2', 'a', 'b')], 'a', names, 1)
    expect(record(l, [move('r1', 'b', 'a')], 'a', names, 2).map((x) => x.region)).toEqual(['r2'])
    expect(record(l, [move('r2', 'b', 'c')], 'a', names, 2)[1]).toMatchObject({ kind: 'lost', other: 'c', otherName: '다', at: 1 })
  })
  it('손으로 고친 지도와 맞지 않는 줄은 뺀다', () => {
    const l = record([], [move('r1', 'a', 'b'), move('r2', 'b', 'a')], 'a', names, 1)
    expect(prune(l, 'a', () => 'a').map((x) => x.region)).toEqual(['r2'])
    expect(prune(l, 'a', () => 'b').map((x) => x.region)).toEqual(['r1'])
  })
  it('직접 이은 지역구, 같은 키, 같은 이름의 차례로 찾는다', () => {
    const places = [{ key: 'x', name: 'North Coast' }, { key: 'r1', name: '딴 곳' }, { key: '@senate/x', name: 'north-coast' }]
    expect(match({ key: 'r1', name: 'North Coast', link: 'x' }, places)).toEqual(['x'])
    expect(match({ key: 'r1', name: 'North Coast' }, places)).toEqual(['r1'])
    expect(match({ key: 'r1', name: 'North Coast' }, places, false)).toEqual(['x', '@senate/x'])
    expect(match({ key: 'r1', name: 'North Coast', link: '-' }, places)).toEqual([])
    expect(match({ key: 'q', name: '' }, [{ key: 'z', name: '' }])).toEqual([])
  })
  it('깨진 세이브를 고쳐 읽는다', () => {
    expect(restoreLand(null)).toEqual([])
    expect(restoreLand([null, 3, { region: 'r' }, { region: 'r', kind: 'lost', at: 'x', add: ['k', 1, 'k'] }])).toEqual([{ region: 'r', name: 'r', kind: 'lost', other: '', otherName: '', at: null, add: ['k'] }])
  })
})
