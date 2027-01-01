// 세계 제작 엔진의 생성물(js/world-forge.js)과 게임 쪽 해독기(js/world-map-data.js)가 같은 형식을 쓰는지, 본문이 Worker로 옮겨 돌 수 있는지
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path')
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')
const load = () => { const c = { console, structuredClone, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, Blob, Response, ReadableStream, atob, btoa, performance, setTimeout }; vm.runInNewContext(read('js/world-forge.js'), c); return c }
const D = require('../js/world-map-data.js')

test('고도 격자: 엔진이 적은 것을 게임의 해독기가 같은 값으로 읽는다', () => {
  const { HemiForge: F } = load(), W = F.generate('relief', F.blankWorld(128, 64, { seed: 5 }), {}, () => {}), packed = JSON.parse(JSON.stringify(F.packRelief(W, [0, 0, 1000, 500])))
  const a = F.openRelief(packed), b = D.relief({ relief: packed })
  assert.ok(b); assert.deepEqual([b.width, b.height, b.source, b.box], [a.width, a.height, 'generated', [0, 0, 1000, 500]])
  assert.ok(new Set(a.data).size > 20); assert.deepEqual([...b.data], [...a.data])
  for (const bad of [{ ...packed, version: 2 }, { ...packed, data: packed.data.slice(0, 20) }, { ...packed, data: '%%' }, { ...packed, width: 1e9 }, { ...packed, box: [0, 0, 0, 1] }, null]) assert.equal(D.relief({ relief: bad }), null)
})
test('엔진은 화면 없이 혼자 돌고, 따로 떼어 낸 본문도 같은 결과를 낸다', () => {
  const c = load(), G = vm.runInNewContext(`(${c.hemiForgeSource})()`, { structuredClone, TextEncoder, TextDecoder, atob, btoa })
  const make = (F) => { const w = F.generateAll(F.blankWorld(128, 64, { seed: 9 }), { provinces: { count: 30 }, admin: { countries: 3 } }, () => {}); return JSON.stringify([w.provinces, w.countries, w.cities, [...w.label]]) }
  assert.equal(make(c.HemiForge), make(G))
})
test('엔진 본문에 시드 없는 난수와 통신이 없다', () => assert.doesNotMatch(read('js/world-forge.js'), /Math\.random|fetch\(|XMLHttpRequest|importScripts/))
