// ===== Hemicycle 세이브 파일(.hemi) 읽기/쓰기 =====
// .hemi = 세이브 상태 JSON을 gzip으로 압축한 파일 (보통 원래 크기의 1/3 정도).
// 읽을 때는 파일 첫 두 바이트(1F 8B)로 gzip인지 알아보고, 아니면 예전처럼 그냥 JSON 글자로 읽는다
// → 예전 .json 세이브, 압축 전 .hemi 모두 그대로 불러올 수 있다.
// 압축 기능(CompressionStream)이 없는 오래된 브라우저에서는 압축 없이 JSON 그대로 저장한다.
(function () {
    'use strict';

    const canGzip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

    async function encode(obj: unknown) {
        const json = JSON.stringify(obj); // 들여쓰기 없이 — 사람이 읽을 파일이 아니므로
        if (!canGzip) return new Blob([json], { type: 'application/octet-stream' });
        const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
        return new Blob([await new Response(stream).arrayBuffer()], { type: 'application/octet-stream' });
    }

    // ── 읽기 ── 파일은 누가 만들었는지 모르는 자료다. 크기를 먼저 보고, 압축은 한도 안에서만 푼다 (frontend/src/content/files)
    // 안 되면 까닭을 화면 글(message)로 담은 오류를 던진다. contentCode · values는 부르는 쪽이 다른 글을 쓸 때
    const checks = () => window.HemiContent.files;
    function reject(code: string, values: Record<string, string | number> = {}): never {
        const text = values.kind ? { ...values, kind: i18n('maker.content.kind.' + values.kind) } : values;
        const key = code === 'folder' ? 'maker.makerStore.folderFile' : checks().messageKey(code);
        throw Object.assign(new Error(i18n(key, text)), { contentCode: code, values });
    }
    async function gunzip(bytes: Uint8Array<ArrayBuffer>, max: number) {
        const parts: Uint8Array<ArrayBuffer>[] = [];
        let size = 0;
        const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
        for (;;) {
            const { done, value } = await reader.read().catch(() => reject('unreadable'));
            if (done) break;
            if ((size += value.length) > max) { reader.cancel().catch(() => {}); reject('tooBigText', { max: checks().megabytes(max) }); }
            parts.push(value);
        }
        const out = new Uint8Array(size);
        let at = 0;
        for (const p of parts) { out.set(p, at); at += p.length; }
        return out;
    }
    /** 파일 → { text, damaged }. damaged: UTF-8이 아닌 글자가 있어 일부가 �로 바뀜 */
    async function read(file: Blob, limits?: { file?: number; text?: number }) {
        const { LIMITS, decodeText, megabytes } = checks(), max = { ...LIMITS, ...limits };
        if (file.size > max.file) reject('tooBig', { size: megabytes(file.size), max: megabytes(max.file) });
        let bytes = new Uint8Array(await file.arrayBuffer().catch(() => reject('unreadable')));
        if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
            if (!canGzip) throw new Error(i18n('sim.savefile.1'));
            bytes = await gunzip(bytes, max.text);
        }
        return decodeText(bytes);
    }
    // 글자가 깨진 파일은 묻고 연다 — 원본은 그대로지만, 연 것을 저장하면 깨진 글자가 그대로 남는다
    async function readText(file: Blob, limits?: { file?: number; text?: number }) {
        const { text, damaged } = await read(file, limits);
        if (damaged && !(await (window.HemiUI?.confirm ? window.HemiUI.confirm(i18n('compat.encodingAsk')) : confirm(i18n('compat.encodingAsk'))))) reject('encoding');
        return text;
    }
    // 글 → 값. 깨졌으면 몇째 줄 · 칸인지를 던진다
    function parseJson(text: string): unknown {
        try { return JSON.parse(text.replace(/^\ufeff/, '')); }
        catch (e) { return text.trim() ? reject('json', checks().jsonErrorAt(text) || { line: 1, column: 1 }) : reject('empty'); }
    }
    // 종류(kinds)가 맞는 제작물 · 모드 · 세이브 파일만 → 내용. 깨진 자리 · 더 새 형식 · 다른 종류는 까닭을 던진다
    async function readContent(file: Blob, kinds: string | string[]) {
        const r = checks().readContent(await readText(file), ([] as string[]).concat(kinds));
        return r.ok ? r.value : reject(r.code, r.values);
    }
    // 앱이 모드 폴더에서 읽지 못한 것(electron/mods.js problems) 하나 → 화면 글. where: 어느 파일, why: 까닭과 할 일
    function problemText(p: ModProblem) {
        const where = [p.source === 'workshop' ? i18n('common.source.workshop') + (p.itemId ? ' ' + p.itemId : '') : i18n('common.source.mods'), p.folder, p.file].filter(Boolean).join(' › ');
        return where + ': ' + i18n(checks().messageKey(p.code), p.values);
    }

    // ── 모바일: 파일 고르기 창이 .hemi · .jsx를 못 고르는 문제 ──
    // 안드로이드 · iOS의 파일 선택 창은 accept의 확장자를 파일 종류(MIME)로 바꿔 거르는데, .hemi · .jsx는 알려진 종류가 아니라
    // 회색으로 막혀 고를 수 없다 (예전 .json은 application/json이라 골라졌음). 모바일에서는 그런 칸의 거르기를 빼고,
    // 고른 파일은 읽을 때 내용으로 확인한다 (세이브가 아니면 "형식이 올바르지 않음" 안내).
    const isMobile = () => {
        try { return matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent); }
        catch (e) { return false; }
    };
    function relaxFileInputs(root?: ParentNode) {
        if (!isMobile()) return;
        (root || document).querySelectorAll<HTMLInputElement>('input[type=file][accept]').forEach(inp => {
            if (/\.(hemi|hemimap|jsx)\b/i.test(inp.getAttribute('accept') || '')) inp.removeAttribute('accept');
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => relaxFileInputs());
    else relaxFileInputs();

    // ── 큰 세이브 넘겨주기: 시작 화면 → 게임 화면 ──
    // 시작 화면에서 고른 세이브는 sessionStorage로 넘기는데, 지도 · 사진이 든 큰 세이브는 그 한도(약 5MB)를 넘어 실패한다.
    // 그럴 때는 IndexedDB에 잠깐 맡겨 두고 게임 화면이 열린 뒤 꺼내 쓴다.
    function idb() {
        return new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open('hemicycleHandoff', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('f');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    async function stash(key: string, value: unknown) {
        const db = await idb();
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction('f', 'readwrite');
            tx.objectStore('f').put(value, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        db.close();
    }
    async function take(key: string) {
        const db = await idb();
        const value = await new Promise((resolve, reject) => {
            const tx = db.transaction('f', 'readwrite');
            const store = tx.objectStore('f');
            const req = store.get(key);
            req.onsuccess = () => { store.delete(key); };
            tx.oncomplete = () => resolve(req.result);
            tx.onerror = () => reject(tx.error);
        });
        db.close();
        return value;
    }

    window.HemiFile = { encode, read, readText, readContent, parseJson, problemText, compressed: canGzip, relaxFileInputs, isMobile, stash, take };
})();
