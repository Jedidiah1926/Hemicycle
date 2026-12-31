// ===== DLC 소유권 — 상점에 묻고 마지막 답을 기억한다 (메인 프로세스) =====
// 화면은 결과를 읽을 수만 있고 바꿀 수 없다 (통로는 dlc:owned 하나). 규칙과 목록은 frontend/src/content/dlc.
// 지금은 연결된 상점이 없다(noStore). 실제 연동은 createOwnership에 steamStore · stoveStore를 넘기는 것으로 시작한다.
// 기록은 운영체제의 암호화(safeStorage)로 저장한다. 손으로 고치는 것을 막을 뿐, 컴퓨터를 완전히 다루는 사람까지 막지는 못한다.
const fs = require('fs');
const { dlc: rules } = require('../js/content-core.js');

const noStore = { platform: 'none', read: async () => ({ status: 'none' }) };

// products: 게임의 DLC id → 상점 상품 번호. client는 상점 SDK를 감싼 것
const steamStore = (client, products) => ({
    platform: 'steam',
    async read() {
        const has = await Promise.all(Object.values(products).map(appId => client.isDlcInstalled(appId)));
        return { status: 'ok', owned: Object.keys(products).filter((id, i) => has[i]) };
    },
});
const stoveStore = (client, products) => ({
    platform: 'stove',
    async read() {
        if (!client.isOnline()) return { status: 'offline' };
        const has = new Set(await client.ownedProducts());
        return { status: 'ok', owned: Object.keys(products).filter(id => has.has(products[id])) };
    },
});

/**
 * crypt: { available(), encrypt(글자) → Buffer, decrypt(Buffer) → 글자 }. 암호화할 수 없으면 기록을 남기지 않는다.
 * timeoutMs는 화면이 기다리는 시간(runtime.ts의 3초)보다 짧아야 기록으로 답할 수 있다
 */
function createOwnership({ store = noStore, file, crypt, timeoutMs = 2500 }) {
    let record; // undefined: 아직 읽지 않음, null: 없음
    function last() {
        if (record !== undefined) return record;
        try {
            const r = JSON.parse(crypt.decrypt(fs.readFileSync(file())));
            // 다른 상점에서 확인한 기록은 쓰지 않는다
            record = r.platform === store.platform && Array.isArray(r.owned) ? r.owned.filter(id => typeof id === 'string') : null;
        } catch (e) { record = null; }
        return record;
    }
    function remember(owned) {
        if (last() && last().join('\n') === owned.join('\n')) return;
        record = owned;
        try {
            if (!crypt.available()) return;
            fs.writeFileSync(file() + '.tmp', crypt.encrypt(JSON.stringify({ platform: store.platform, owned })));
            fs.renameSync(file() + '.tmp', file());
        } catch (e) { console.warn('DLC 확인 기록을 저장하지 못했습니다:', e && e.message); }
    }
    async function ask() {
        let timer;
        try {
            return await Promise.race([store.read(), new Promise(r => { timer = setTimeout(r, timeoutMs, { status: 'offline' }); })]);
        } catch (e) {
            console.warn('DLC 소유권을 확인하지 못했습니다:', e && e.message);
            return { status: 'offline' };
        } finally { clearTimeout(timer); }
    }
    async function read() {
        const answer = await ask();
        if (answer.status === 'none') return answer;
        if (answer.status === 'ok') { const owned = [...answer.owned].sort(); remember(owned); return { status: 'ok', owned }; }
        return last() ? { status: 'ok', owned: last(), lastCheck: true } : { status: 'offline' };
    }
    /** 언어 팩 · 테마 같은 모드가 쓰는 DLC 콘텐츠를 지금 쓸 수 있는지 (마지막 확인 기록 기준) */
    function hasContent(id, release, catalog = rules.createCatalog(rules.CURRENT)) {
        return rules.contentAccess(id, catalog, { release, known: !!last(), off: new Set(), owned: rules.expandOwned(last() || [], catalog) }).available;
    }
    return { read, last, hasContent };
}

module.exports = { createOwnership, noStore, steamStore, stoveStore };
