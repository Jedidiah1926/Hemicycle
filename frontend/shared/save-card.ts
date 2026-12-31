// ===== 세이브 목록의 한 줄에 필요한 것만 — 이름 · 날짜 · 국기 · 의석 =====
// 세이브 전체(사진까지 몇 MB)를 넘기지 않고 이것만 넘긴다. 앱(electron/saves.js)과 웹(js/slotstore.js)이 함께 쓰고, js/save-list.js가 그린다.
(function (root: ScriptRoot, make: () => (state: unknown, text?: (value: string) => string) => SaveCard) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.HemiSaveCard = make(); })((typeof self !== 'undefined' ? self : this) as unknown as ScriptRoot, function () {
    'use strict';
    const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
    const CONFIG = ['nationName', 'nationFlag', 'nationDateEra', 'nationDateYear', 'nationDateMonth', 'nationDateDay'];
    // text: 글자 하나를 고쳐 넣는 함수 (앱은 그림 파일 이름을 그림으로 바꾼다)
    return function cardOf(state, text) {
        const s = obj(state), c = obj(s.config), p = obj(s.parliament), config: SaveCard['config'] = {};
        CONFIG.forEach(k => { const v = c[k]; if (typeof v === 'number') config[k] = v; else if (typeof v === 'string' && v) config[k] = text ? text(v) : v; });
        const card: SaveCard = { config, parliament: {
            ideologies: list(p.ideologies).map(x => ({ id: obj(x).id })),
            parties: list(p.parties).filter(x => parseInt(obj(x).seatsHouse as string) > 0).map(obj).map(x => ({ seatsHouse: x.seatsHouse, color: x.color, ideologyId: x.ideologyId })),
        } };
        if (obj(s.campaign).def) card.campaign = { def: true };
        if (obj(s.challenge).def || obj(s.challenge).id) card.challenge = { def: true };
        return card;
    };
});
