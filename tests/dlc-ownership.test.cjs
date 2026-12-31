// 앱의 DLC 소유권 기록 (electron/ownership.js) — 오프라인 · 환불 · 다른 상점 · 고친 기록. 상점은 모두 가상이다.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { createOwnership, steamStore, stoveStore, noStore } = require('../electron/ownership');
const { dlc } = require('../js/content-core.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-dlc-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const crypt = { available: () => true, encrypt: t => Buffer.from('k' + Buffer.from(t).toString('base64')), decrypt: b => { if (b[0] !== 107) throw Error('bad'); return Buffer.from(b.toString().slice(1), 'base64').toString(); } };
function setup(answer, { platform = 'steam', file = path.join(dir, 'f' + n++), c = crypt } = {}) {
    const shop = { platform, answer, read: async () => { if (shop.answer instanceof Error) throw shop.answer; return shop.answer === 'stuck' ? new Promise(() => {}) : shop.answer; } };
    const open = () => createOwnership({ store: shop, file: () => file, crypt: c, timeoutMs: 20 });
    return { shop, file, open };
}

test('상점에 연결할 수 없으면 마지막으로 확인한 기록으로 답하고, 환불되면 기록을 바꾼다', async () => {
    const { shop, open } = setup({ status: 'ok', owned: ['b', 'a'] });
    assert.deepEqual(await open().read(), { status: 'ok', owned: ['a', 'b'] });
    for (const down of [{ status: 'offline' }, Error('sdk'), 'stuck']) {
        shop.answer = down;
        assert.deepEqual(await open().read(), { status: 'ok', owned: ['a', 'b'], lastCheck: true });
    }
    shop.answer = { status: 'ok', owned: [] };
    assert.deepEqual(await open().read(), { status: 'ok', owned: [] });
    shop.answer = { status: 'offline' };
    assert.deepEqual(await open().read(), { status: 'ok', owned: [], lastCheck: true });
});
test('기록이 없거나, 고쳤거나, 다른 상점의 것이면 쓰지 않는다', async () => {
    const { shop, file, open } = setup({ status: 'offline' });
    assert.deepEqual(await open().read(), { status: 'offline' });
    fs.writeFileSync(file, JSON.stringify({ platform: 'steam', owned: ['x'] }));
    assert.deepEqual(await open().read(), { status: 'offline' });
    shop.answer = { status: 'ok', owned: ['x'] }; await open().read();
    assert.deepEqual(await setup({ status: 'offline' }, { platform: 'stove', file }).open().read(), { status: 'offline' });
});
test('암호화할 수 없으면 파일을 남기지 않고, 상점이 없으면 아무 일도 하지 않는다', async () => {
    const plain = setup({ status: 'ok', owned: ['x'] }, { c: { ...crypt, available: () => false } });
    assert.deepEqual((await plain.open().read()).owned, ['x']); assert.equal(fs.existsSync(plain.file), false);
    const file = path.join(dir, 'none');
    assert.deepEqual(await createOwnership({ file: () => file, crypt }).read(), { status: 'none' }); assert.equal(fs.existsSync(file), false);
    assert.equal(noStore.platform, 'none');
});
test('Steam · STOVE의 상품 번호를 게임의 DLC id로 바꾼다', async () => {
    assert.deepEqual(await steamStore({ isDlcInstalled: id => id === 11 }, { x1: 11, x2: 12 }).read(), { status: 'ok', owned: ['x1'] });
    const client = { isOnline: () => true, ownedProducts: async () => ['P2', 'other'] };
    assert.deepEqual(await stoveStore(client, { x1: 'P1', x2: 'P2' }).read(), { status: 'ok', owned: ['x2'] });
    assert.deepEqual(await stoveStore({ ...client, isOnline: () => false }, {}).read(), { status: 'offline' });
});
test('테마 같은 모드가 쓰는 DLC 콘텐츠는 마지막 확인 기록으로 판단한다', async () => {
    const catalog = dlc.createCatalog({ packs: [], dlcs: [{ id: 'x', kind: 'expansion', name: {} }], content: [{ id: 'x.era', kind: 'era', tier: 'exclusive', dlc: 'x', name: {} }] });
    const o = setup({ status: 'ok', owned: ['x'] }).open();
    assert.equal(o.hasContent('x.era', '1.0', catalog), false); await o.read();
    assert.equal(o.hasContent('x.era', '1.0', catalog), true); assert.equal(o.hasContent('x.era', '1.0'), false);
});
test('화면에는 소유권을 읽는 통로만 있다', () => {
    const src = ['main', 'preload'].map(f => fs.readFileSync(path.join(__dirname, `../electron/${f}.js`), 'utf8')).join('\n');
    assert.deepEqual([...new Set(src.match(/'dlc:[^']+'/g))], ["'dlc:owned'"]);
});
