// 메이커 제작물 저장소 — 맵 · 시나리오 · 챌린지 · 시대.
// 웹에서는 IndexedDB에, 데스크톱 앱에서는 시나리오와 챌린지를 저장 폴더에 제작물마다 폴더 하나로 둔다 (electron/projects.js).
// 앱 안(IndexedDB)에 있던 제작물은 처음 한 번 폴더로 옮기고, 원래 것은 moved 표시만 해 남겨 둔다.
type MakerKind = 'map' | 'campaign' | 'challenge' | 'era'
interface MakerItem { id: string; title: string; updatedAt: number; moved?: number; data?: unknown }
type MakerTitle = Pick<MakerItem, 'id' | 'title' | 'updatedAt'>

(function () {
    'use strict';
    const types = {
        map: { db: 'hemicycleMaps', last: 'hemicycleMapLast', editor: 'map.html', name: i18n('maker.makerStore.1'), list: 'mapSelectList' },
        campaign: { db: 'hemicycleCampaigns', last: 'hemicycleCampaignLast', editor: 'scenario.html', name: i18n('sim.campaign.2'), list: 'campaignSelectList' },
        challenge: { db: 'hemicycleScenarios', last: 'hemicycleScenarioLast', editor: 'challenge.html', name: i18n('sim.challenge.1'), list: 'challengeSelectList' },
        era: { db: 'hemicycleEras', last: 'hemicycleEraLast', editor: 'era.html', name: i18n('maker.era.name'), list: 'eraSelectList' },
    };
    async function transaction<T>(kind: MakerKind, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
        if (!Object.hasOwn(types, kind)) throw Error(i18n('maker.makerStore.2'));
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open(types[kind].db, 1);
            request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('items')) request.result.createObjectStore('items', { keyPath: 'id' }); };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            return await new Promise((resolve, reject) => {
                const tx = db.transaction('items', mode), result = run(tx.objectStore('items'));
                tx.oncomplete = () => resolve(result.result);
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error || Error(i18n('maker.makerStore.3')));
            });
        } finally { db.close(); }
    }
    const local = {
        list: (kind: MakerKind) => transaction<MakerItem[]>(kind, 'readonly', store => store.getAll()), get: (kind: MakerKind, id: string) => transaction<MakerItem | undefined>(kind, 'readonly', store => store.get(id)),
        put: (kind: MakerKind, item: MakerItem) => transaction(kind, 'readwrite', store => store.put(item)), remove: (kind: MakerKind, id: string) => transaction(kind, 'readwrite', store => store.delete(id)),
    };

    // ---- 앱: 폴더 ----
    const disk = (window.hemicycleDesktop && window.hemicycleDesktop.projects) || null, onDisk = (kind: MakerKind) => !!disk && (kind === 'campaign' || kind === 'challenge');
    async function call<T>(what: string, kind: MakerKind, arg?: unknown): Promise<T> {
        const r = JSON.parse(await disk!.call(what, kind, arg)); if (r.ok) return r.value;
        const key = 'common.saveFolder.' + r.code, why = i18n(key); throw Error(why === key ? r.error : why);
    }
    const FLAG = 'hemicycleMakerFolders:', flagged = (kind: MakerKind) => { try { return localStorage.getItem(FLAG + kind) === '1'; } catch (e) { return false; } }, flag = (kind: MakerKind, on: boolean) => { try { if (on) localStorage.setItem(FLAG + kind, '1'); else localStorage.removeItem(FLAG + kind); } catch (e) { /* 다음에 다시 살핀다 */ } };
    const moving: Partial<Record<MakerKind, Promise<MakerItem[]>>> = {}; // 종류 → 옮기기 (끝나면 아직 못 옮긴 제작물)
    const ready = (kind: MakerKind): Promise<MakerItem[]> => moving[kind] || (moving[kind] = (async () => {
        if (flagged(kind)) return [];
        const old = (await local.list(kind)).filter(x => x && !x.moved), left: MakerItem[] = []; if (!old.length) { flag(kind, true); return left; }
        const there = new Map((await call<MakerTitle[]>('titles', kind)).map(x => [x.id, x]));
        for (const it of old) {
            try { const now = there.get(it.id); if (!now || (it.updatedAt || 0) > now.updatedAt + 1000) await call('put', kind, JSON.stringify(it)); await local.put(kind, { ...it, moved: Date.now() }); }
            catch (e) { console.warn('project not moved to a folder:', it.title, e); left.push(it); }
        }
        if (!left.length) flag(kind, true);
        return left;
    })().catch(e => { delete moving[kind]; throw e; }));
    let broken: Partial<Record<MakerKind, unknown[]>> = {};
    async function list(kind: MakerKind, { light = false } = {}) {
        if (!onDisk(kind)) return local.list(kind);
        const left = await ready(kind), r = await call<{ rows: MakerItem[]; broken: unknown[] }>('list', kind, light); broken[kind] = r.broken; return r.rows.concat(left.filter(x => !r.rows.some(y => y.id === x.id)));
    }
    // 목록에 이름만 필요할 때 — 그림과 시작 세이브를 읽지 않는다
    async function titles(kind: MakerKind): Promise<MakerTitle[]> {
        if (!onDisk(kind)) return (await local.list(kind)).map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
        const left = await ready(kind), rows = await call<MakerTitle[]>('titles', kind); return rows.concat(left.filter(x => !rows.some(y => y.id === x.id)).map(({ id, title, updatedAt }) => ({ id, title, updatedAt })));
    }
    async function get(kind: MakerKind, id: string) { if (!onDisk(kind)) return local.get(kind, id); const left = await ready(kind); return (await call<MakerItem | null>('get', kind, id)) || left.find(x => x.id === id); }
    async function put(kind: MakerKind, item: MakerItem) {
        if (!onDisk(kind)) return local.put(kind, item);
        try { return await call('put', kind, JSON.stringify(item)); } // 화면을 떠날 때의 저장도 놓치지 않게 다른 일을 기다리지 않고 바로 보낸다
        catch (e) { flag(kind, false); await local.put(kind, item).catch(() => {}); throw e; } // 폴더에 못 쓰면 앱 안에 두었다가 다음에 옮긴다
    }
    // 제작물 파일 읽기 — 종류 · 형식 번호 · 깨진 자리를 확인하고, 안 되면 까닭을 글로 던진다 (frontend/src/core/content-format.ts)
    async function readFile(file: Blob, kinds?: string | string[]) {
        let text;
        try { text = await window.HemiFile.readText(file); } catch (e) { throw Error(i18n('maker.content.unreadable')); }
        const r = HemiElection.contentFormat.readContent(text, kinds);
        if (r.ok) return r.value;
        if (r.code === 'folder') throw Error(i18n('maker.makerStore.folderFile'));
        throw Error(i18n('maker.content.' + r.code, r.values.kind ? { kind: i18n('maker.content.kind.' + r.values.kind) } : r.values));
    }
    // JSON 칸의 글 → 값. 깨졌으면 몇째 줄 · 칸인지 알려 준다
    function parseJson(text: string): unknown {
        try { return JSON.parse(text); }
        catch (e) { throw Error(i18n('maker.content.json', HemiElection.contentFormat.jsonErrorAt(text) || { line: 1, column: 1 })); }
    }
    // 검사 결과 하나(code · values) → 화면 글
    const issueText = (x: ContentCheck) => i18n('maker.content.' + x.code, x.values);
    // 다른 편집기에서 파일을 고치고 돌아오면 다시 읽는다. busy(): 아직 저장하지 않은 것이 있는지
    function watch(kind: MakerKind | (() => MakerKind), id: () => string, busy: () => boolean) {
        if (!disk) return; let on = false;
        window.addEventListener('focus', async () => {
            const k = typeof kind === 'function' ? kind() : kind; if (on || busy() || !onDisk(k)) return; on = true;
            try {
                if (await call('changed', k, id()) && !busy()) {
                    if (await call('get', k, id())) { if (!busy()) { location.reload(); return; } } else if (window.HemiUI) await HemiUI.alert(i18n('maker.makerStore.badFile', { file: k === 'campaign' ? 'scenario.json' : 'challenge.json' }));
                }
            } catch (e) { /* 다음에 돌아올 때 다시 */ } finally { on = false; }
        });
    }
    async function remove(kind: MakerKind, id: string) {
        if (onDisk(kind)) await call('remove', kind, id);
        await local.remove(kind, id);
        if (localStorage.getItem(types[kind].last) === id) localStorage.removeItem(types[kind].last);
    }
    window.HemiMakerStore = {
        types,
        list, titles, get, put, remove, watch, onDisk, readFile, parseJson, issueText,
        openDir: disk ? () => disk.openDir() : null,
        broken: (kind: MakerKind) => broken[kind] || [],
        url: (kind: MakerKind, id?: string) => types[kind].editor + (id ? '?item=' + encodeURIComponent(id) : '?new=1'),
    };
})();
