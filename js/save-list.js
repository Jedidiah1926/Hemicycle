// ===== 시작하기 › 이어하기 — 세이브 목록 =====
// 맨 위에 마지막으로 한 세이브를 크게, 그 아래에 즐겨찾기 · 나머지를 한 줄씩. 줄마다 국기와 그 의회의 의석 줄을 보여 이름이 비슷한 세이브도 구분되게 한다.
// 세이브를 읽고 쓰는 일(loadSaveSlotsForMenu · deleteSaveFromMenu · continueSave …)은 index.html에 있다.
/* global i18n, HemiLang, HemiUI, HemiSlotStore, loadSaveSlotsForMenu, loadFavorites, targetSlots, saveIngameDate, saveRealTime, TEASER_PREFIX, SAVE_SLOTS_KEY */
(function () {
    'use strict';
    const num = v => Math.max(0, parseInt(v) || 0);
    function seats(state) {
        const pl = (state && state.parliament) || {}, order = new Map((pl.ideologies || []).map((x, i) => [String(x && x.id), i]));
        const ps = (pl.parties || []).filter(p => p && num(p.seatsHouse) > 0).map(p => ({ n: num(p.seatsHouse), c: p.color, o: order.has(String(p.ideologyId)) ? order.get(String(p.ideologyId)) : 99 })).sort((a, b) => a.o - b.o);
        const all = ps.reduce((s, p) => s + p.n, 0); let at = 0;
        return ps.map(p => {
            const width = p.n / all * 100, x = at;
            at += width;
            return {x,width,color:p.c};
        });
    }
    // "3시간 전" — 일주일이 넘으면 날짜
    function ago(iso) {
        const t = Date.parse(iso || ''), lang = document.documentElement.lang || 'ko'; if (!t) return '';
        const s = (Date.now() - t) / 1000; if (s > 604800) return new Date(t).toLocaleDateString(lang);
        try { const f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }); return s < 60 ? i18n('saveSelect.justNow') : s < 3600 ? f.format(-Math.floor(s / 60), 'minute') : s < 86400 ? f.format(-Math.floor(s / 3600), 'hour') : f.format(-Math.floor(s / 86400), 'day'); } catch (e) { return saveRealTime(iso); }
    }
    const nation = s => ((s.state && s.state.config) || {}).nationName || '';
    function render() {
        const box = document.getElementById('saveSelectList'); if (!box) return;
        const all = loadSaveSlotsForMenu().sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0)), fav = loadFavorites();
        HemiGameUI.resumeList(box, {
            query:(document.getElementById('saveSearchInput')?.value || '').trim().toLowerCase(),
            t:i18n, open:continueSave, favorite:toggleFavorite, rename, remove:deleteSaveFromMenu,
            slots:all.map(s => {
                const st = s.state || {};
                const tag = st.campaign?.def ? i18n('saveSelect.stories.campaigns')
                    : st.challenge?.def || st.challenge?.id ? i18n('saveSelect.stories.challenges') : '';
                return {id:s.id, name:String(s.name || ''), nation:nation(s), flag:String(st.config?.nationFlag || ''),
                    tag, seats:seats(st), fav:fav.has(s.id), savedAt:s.savedAt,
                    day:saveIngameDate(st), time:saveRealTime(s.savedAt), ago:ago(s.savedAt)};
            })
        });
    }

    // 이름 바꾸기 — 같은 이름은 안 된다 (저장 폴더의 파일 이름이 된다)
    async function rename(id) {
        const key = SAVE_SLOTS_KEY, slots = HemiSlotStore.metas(key) || [];
        const slot = slots.find(s => s && s.id === id); if (!slot) return;
        const typed = await HemiUI.prompt(i18n('saveSelect.renameAsk'), slot.name, { title: i18n('saveSelect.rename'), maxLength: 40 }), name = String(typed || '').trim().slice(0, 40);
        if (!name || name === slot.name) return;
        if (slots.some(s => s && s !== slot && !s.isAutosave && s.name === name)) { HemiUI.alert(i18n('saveSelect.nameTaken', { name })); return; }
        let ok = false; try { ok = HemiSlotStore.renameSlot(key, id, name); } catch (e) { /* 아래 안내 */ }
        if (!ok) { HemiUI.alert(i18n('saveSelect.renameFailed')); return; }
        window.renderSaveSelectList();
    }
    window.HemiSaveList = { render, rename, ago };
})();
