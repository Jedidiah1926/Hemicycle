// ===== 의회 › 정당 — 한 줄 목록과 정당 파일 (베타) =====
// 세이브마다 기존 카드(js/party-cards.js, 기본값)와 이 화면 중 하나를 쓴다 (js/main.js partyUi). 아래 HemiPartyFile의 함수는 카드일 때도 불러도 된다.
// 목록: 정당마다 한 줄(색 · 이름 · 여당/연정 · 의석 · 지지율). 찾기와 정렬, 원외 · 해산된 정당은 접힌 묶음으로.
// 정당 파일: 한 줄을 누르면 그 정당 하나만 연다 — 기본 / 당수 · 원내대표 · 로고 / 의석 · 지지율 / 연정 / 파벌 / 당내 정치를
// 접었다 펴는 묶음으로 모았고, 펼친 묶음만 그린다 (정당 30개 · 파벌 90개여도 칸이 수십 개를 넘지 않게).
// 값을 바꾸는 일은 모두 js/main.js의 편집 함수(updateParty · setPartySeats · elecSetProb …)가 한다 — 플레이 잠금(js/play-locks.js)도 거기서 걸린다.
//   HemiPartyFile.open(정당 id, 묶음) · home() · render() · openFaction(정당 id, 파벌 id) · sort(기준)
/* global parties, coalitions, elecStore, IND_IDEOLOGY_ID, manualSort, i18n, escapeHtmlText, chamberList, chamberDisplayName, inKeyFor, seatKeyFor, livingParties, partyOriginalName,
   partyStatusBadge, ideologyPairHtml, floorLeaderChambers, floorLeaderOf, seatPickAttr, seatPickFirst, chamberTotalSeats, chamberSeatSum, showsFactions, factionHomeHtml, startDragReorder,
   fitDynPhotos, lazyListShown, lazyListDirty, elecRenderList, HemiCalendar, switchSubTab, renderCoalitions */
(function () {
    'use strict';
    const SORTS = ['seats', 'support', 'name', 'order'], STORE = 'hemiPartyList';
    const T = (k, o) => i18n('sim.partyFile.' + k, o);
    const same = (a, b) => a != null && b != null && String(a) === String(b);
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { saved = {}; }
    const ui = {
        id: null, q: '', faction: null, listTop: 0,
        sort: SORTS.includes(saved.sort) ? saved.sort : 'seats',
        secs: new Set(Array.isArray(saved.secs) ? saved.secs : ['base', 'seats']), // 펼쳐 둔 묶음 — 다른 정당으로 넘어가도 그대로
        extra: false, gone: false,
    };
    const remember = () => { try { localStorage.setItem(STORE, JSON.stringify({ sort: ui.sort, secs: [...ui.secs] })); } catch (e) { /* 저장 불가 환경 */ } };

    const host = () => document.getElementById('partyInfoList'), bar = () => document.getElementById('partyListBar'), foot = () => document.getElementById('partyListFoot');
    // 진짜 무소속 정당(첫 번째) 하나만 숨긴다 — 실수로 무소속 이념을 단 정당은 보여야 고치거나 지울 수 있다
    const listed = () => { const ind = simState.parties.find(p => p.ideologyId === IND_IDEOLOGY_ID); return simState.parties.filter(p => p !== ind); };
    const gone = p => p.status === 'dissolved';
    const seats = (p, ch) => (p[inKeyFor(ch)] ? p[seatKeyFor(ch)] || 0 : 0);
    const allSeats = p => chamberList().reduce((n, ch) => n + seats(p, ch), 0);
    const support = (p, ch = chamberList()[0]) => (p.status === 'banned' ? 0 : Math.max(0, Number(simState.elecStore[ch]?.[p.id]?.prob) || 0));
    const pct = v => `${Math.round(v * 10) / 10}%`;
    const coalitionOf = p => simState.coalitions.find(c => c.members.includes(p.id)) || null;
    const backerOf = p => simState.coalitions.find(c => c.isRuling && (c.externalSupporters || []).includes(p.id)) || null;
    const extLabel = c => c.externalSupportLabel ?? i18n('sim.auto.23');

    function identity(p) {
        const c = coalitionOf(p), b = backerOf(p), government = !!(p.isRuling || c?.isRuling);
        return {
            id: p.id, name: partyOriginalName(p), color: p.color, government,
            badge: government ? T('gov') : b ? extLabel(b) : c ? T('coal') : '',
            tooltip: !government && !b ? c?.name : undefined, status: p.status,
            statusLabel: gone(p) ? i18n('sim.export.3') : p.status === 'banned' ? i18n('sim.vote.32') : ''
        };
    }
    function sorted(list) {
        const name = (a, b) => partyOriginalName(a).localeCompare(partyOriginalName(b)), main = chamberList()[0];
        if (ui.sort === 'seats') return list.slice().sort((a, b) => seats(b, main) - seats(a, main) || allSeats(b) - allSeats(a) || support(b) - support(a) || name(a, b));
        if (ui.sort === 'support') return list.slice().sort((a, b) => support(b) - support(a) || allSeats(b) - allSeats(a) || name(a, b));
        return ui.sort === 'name' ? list.slice().sort(name) : list;
    }
    // 화면에 보이는 묶음 — 자리 순서로 볼 때는 끌어서 옮기므로 원외 정당도 섞어 한 줄로 세운다
    function groups() {
        const all = sorted(listed()), live = all.filter(p => !gone(p)), split = ui.sort !== 'order' && live.some(p => allSeats(p) > 0);
        return { main: split ? live.filter(p => allSeats(p) > 0) : live, extra: split ? live.filter(p => !allSeats(p)) : [], gone: all.filter(gone) };
    }

    // ---------------------------------------------------------------
    // 목록
    // ---------------------------------------------------------------
    function renderList(box) {
        const g = groups(), q = ui.q.trim().toLowerCase(), chs = chamberList(), drag = ui.sort === 'order' && !q;
        const hit = l => (q ? l.filter(p => `${partyOriginalName(p)} ${(gone(p) && p._abbrBeforeDissolution) || p.abbr || ''}`.toLowerCase().includes(q)) : l);
        const main = hit(g.main), extra = hit(g.extra), old = hit(g.gone);
        box.className = 'pf-list';
        const row = p => ({
            ...identity(p), share: support(p),
            values: gone(p) ? [] : [...chs.map(ch => p[inKeyFor(ch)] ? seats(p, ch) : '–'), pct(support(p))]
        });
        editors.push(HemiGameUI.partyList(box, {
            t: i18n, label: T, drag, ordered: ui.sort === 'order', manual: simState.manualSort, sort: () => autoSortParties(),
            header: [...chs.map(ch => chs.length > 1 ? chamberDisplayName(ch) : T('seats')), T('support')],
            empty: main.length || extra.length || old.length ? '' : T(q ? 'none' : 'empty'),
            rows: main.map(row),
            groups: [['extra', extra], ['gone', old]].filter(([, list]) => list.length).map(([key, list]) => {
                const open = ui[key] || !!q;
                return {
                    key, open, rows: open ? list.map(row) : [],
                    title: key === 'gone' ? i18n('sim.extraParl.dissolved', { n: list.length }) : T('extra', { n: list.length }),
                    hint: key === 'gone' ? i18n('sim.extraParl.dissolvedHint') : undefined
                };
            })
        }));
        if (!drag) return;
        // 끌어서 옮길 때는 화면에 보이는 정당끼리만 자리를 바꾸고, 무소속 · 해산된 정당은 제자리에 둔다
        const order = g.main.slice();
        const commit = () => {
            const moving = new Set(order), slots = simState.parties.map((p, i) => (moving.has(p) ? i : -1)).filter(i => i >= 0);
            if (slots.some((at, i) => simState.parties[at] !== order[i])) { slots.forEach((at, i) => { simState.parties[at] = order[i]; }); simState.manualSort = true; }
            render();
        };
        box.querySelectorAll('.drag-handle').forEach(h => startDragReorder(h, 'partyInfoList', '.drag-card-party', order, commit));
    }

    // ---------------------------------------------------------------
    // 정당 파일
    // ---------------------------------------------------------------
    const SECTIONS = {
        base: {
            title: () => T('base'), sum: () => '',
        },
        people: {
            title: () => T('people'), sum: p => p.leaderName || T('noLeader'),
        },
        seats: {
            title: () => T('seatsSup'), sum: p => `${chamberList().map(ch => T('nSeats', { n: seats(p, ch) })).join(' · ')} · ${pct(support(p))}`,
        },
        coal: {
            title: () => T('coal'),
            sum(p) { const c = coalitionOf(p), b = backerOf(p); return c ? c.name : b ? `${b.name} · ${extLabel(b)}` : p.isRuling ? T('coalSolo') : T('coalNone'); },
        },
        factions: {
            title: () => T('factions'),
            sum(p) {
                const l = p.factions || []; if (!l.length) return T('facNone');
                const n = f => chamberList().reduce((a, ch) => a + (f[seatKeyFor(ch)] || 0), 0), top = l.reduce((a, b) => (n(b) > n(a) ? b : a));
                return n(top) ? T('facTop', { n: l.length, name: top.name, seats: n(top) }) : T('facN', { n: l.length });
            },
        },
        politics: {
            title: () => T('politics'),
            sum(p) { const P = window.HemiPartyPolitics; return P && !gone(p) ? T('members', { n: Math.round(Number(P.rec(p).members) || 0).toLocaleString() }) : ''; },
            when: p => !!window.HemiPartyPolitics && !gone(p) && p.ideologyId !== IND_IDEOLOGY_ID,
        },
    };
    function peopleModel(p) {
        const id = p.id, multi = chamberList().length > 1;
        return {
            t: i18n, hint: T('pasteHint'),
            leaders: [{
                label: i18n('sim.contentParty.2'), placeholder: i18n('sim.leader.2'),
                name: p.leaderName || '', photo: p.leaderPhoto,
                change: value => updateLeaderField(id, 'leaderName', value),
                upload: input => uploadLeaderPhoto(input, id), remove: () => removeLeaderPhoto(id),
                seat: { id: 'leaderSeatSelect_' + id, pick: id + '|', paste: value => pasteLeaderToSeat(id, value) }
            }, ...floorLeaderChambers(p).map(ch => {
                const fl = floorLeaderOf(p, ch);
                const label = multi ? T('floorCh', { ch: chamberDisplayName(ch) }) : T('floor');
                return {
                    label, placeholder: T('nameOf', { v: label }), name: fl.name || '', photo: fl.photo,
                    change(value) { setFloorLeader(id, ch, 'name', value); simulate(); refreshUI(); },
                    upload: input => uploadFloorLeaderPhoto(input, id, ch), remove: () => removeFloorLeaderPhoto(id, ch),
                    seat: { id: 'floorLeaderSeatSelect_' + id + '_' + ch, pick: id + '|' + (multi ? ch : ''), paste: value => pasteFloorLeaderToSeat(id, value, ch) }
                };
            })],
            logo: {
                color: p.color, photo: p.logoPhoto, bg: p.logoBg,
                upload: input => uploadLogoPhoto(input, id), remove: () => removeLogoPhoto(id),
                set: mode => setLogoBg(id, null, mode)
            }
        };
    }

    function factionModel(p, idx, card = false) {
        const id = p.id, list = p.factions || [], split = p.factionElection === 'split';
        const chambers = chamberList().filter(ch => p[inKeyFor(ch)]).map(ch => {
            const key = seatKeyFor(ch), sum = list.reduce((a, f) => a + (f[key] || 0), 0);
            const total = p[key] || 0, ok = sum === total;
            return { key, name: chamberDisplayName(ch), ok, summary: i18n('sim.faction.2', { sum, key: total, ok: ok ? '✓' : '✗' }) };
        });
        return {
            t: i18n, label: T, id, listId: 'factionList_' + String(id).replace(/[^\w-]/g, '_'),
            disabled: gone(p), parents: simState.ideologies, chambers,
            districts: split && list.length ? districtSortedKeys('house').map(key => ({ id: key, name: simState.districtNames.house[key] || key })) : [],
            modes: [
                { key: 'faction-view-mode', index: 20, active: showsFactions(p), change: on => setPartyFactionView(id, on ? 'faction' : 'party') },
                { key: 'faction-elec-mode', index: 15, active: split, change: on => setPartyFactionElection(id, on ? 'split' : 'merge') }
            ],
            add: () => addFaction(id),
            rows: list.map(f => {
                const fid = f.id, parent = ideologyParentOf(f.ideologyId), color = f.usePartyColor ? p.color : f.color;
                const update = (key, value) => updateFaction(id, fid, key, value);
                return {
                    id: fid, name: f.name, abbr: f.abbr || '', shared: !!f.usePartyColor, color, open: !card && same(ui.faction, fid),
                    parent, ideology: f.ideologyId, subs: simState.ideologies.find(i => i.id === parent)?.subs || [],
                    seats: chambers.map(ch => f[ch.key] || 0), home: f.homeDistricts || [], update,
                    seat(key, value) { updateFactionById(id, fid, key, value); render(); },
                    district: (key, on) => toggleFactionHome(id, fid, key, on),
                    hex: el => updateFactionColorText(el, id, fid), pick: el => updateFactionColorPicker(el, id, fid),
                    leader: {
                        label: i18n('sim.contentParty.2'), placeholder: i18n('sim.leader.1'), name: f.leaderName || '', photo: f.leaderPhoto,
                        change: value => update('leaderName', value), remove: () => update('leaderPhoto', ''),
                        upload: el => uploadFactionPhoto(el, idx, fid, 'leaderPhoto')
                    },
                    logo: {
                        color, photo: f.logoPhoto, bg: f.logoBg, set: mode => setLogoBg(id, fid, mode),
                        upload: el => uploadFactionPhoto(el, idx, fid, 'logoPhoto'), remove: () => removeFactionLogo(idx, fid)
                    },
                    duplicate: () => duplicateFaction(id, fid), split: () => splitFaction(id, fid), remove: () => removeFaction(id, fid)
                };
            })
        };
    }
    function baseModel(p, idx, card = false) {
        const parent = ideologyParentOf(p.ideologyId);
        return {
            t: i18n, label: T, index: idx, name: partyOriginalName(p), color: p.color,
            abbr: (gone(p) && p._abbrBeforeDissolution) || p.abbr || '',
            status: p.status || 'active', description: p.description || '', founded: p.founded || '',
            custom: HemiCalendar.custom, mode: p.hideStatsPhoto ? 'none' : p.showLogoInStats ? 'logo' : 'leader',
            parent, ideology: p.ideologyId,
            parents: simState.ideologies.filter(i => i.id !== IND_IDEOLOGY_ID || i.id === parent),
            subs: simState.ideologies.find(i => i.id === parent)?.subs || [],
            chambers: chamberList().map(ch => ({key: inKeyFor(ch), name: chamberDisplayName(ch), active: !!p[inKeyFor(ch)]})),
            update: (key, value) => updateParty(idx, key, value),
            hex: el => updatePartyColorText(el, idx), pick: el => updatePartyColorPicker(el, idx),
            statusChange: value => updatePartyStatus(idx, value),
            participate: (key, checked) => { togglePartyParticipation(idx, key, checked); if (card) syncPartyChamberAll(idx); },
            all: card ? value => setAllPartyChambers(idx, value) : undefined,
            photo: mode => setPartyStatsPhotoMode(idx, mode),
            duplicate: () => duplicateParty(idx), remove: () => removeParty(idx)
        };
    }
    const neighbors = p => { const g = groups(); return gone(p) ? g.gone : [...g.main, ...g.extra]; };
    const editors = [];
    function renderFile(box, p) {
        const idx = simState.parties.indexOf(p), near = neighbors(p), at = near.indexOf(p);
        box.className = 'pf-file'; box.dataset.partyId = p.id;
        const model = {
            p: identity(p), label: T, at, count: near.length,
            logo: p.logoPhoto, background: p.logoBg, ideology: ideologyName(p.ideologyId),
            leader: p.leaderName || T('noLeader'), leaderLabel: i18n('sim.contentParty.2'),
            metrics: gone(p) ? [] : [
                ...chamberList().map(ch => ({
                    label: chamberList().length === 1 ? T('seats') : chamberDisplayName(ch),
                    value: p[inKeyFor(ch)] ? T('nSeats', { n: seats(p, ch) }) : '–',
                    share: seats(p, ch) / Math.max(1, chamberTotalSeats(ch)) * 100
                })),
                { label: T('support'), value: pct(support(p)), share: support(p) }
            ],
            sections: Object.entries(SECTIONS).filter(([, s]) => !s.when || s.when(p)).map(([key, s]) => ({
                key, title: s.title(), summary: s.sum(p), open: ui.secs.has(key)
            })),
            politics: () => HemiPartyPolitics.show(p.id)
        };
        if (ui.secs.has('base')) model.base = baseModel(p, idx);
        if (ui.secs.has('people')) model.people = peopleModel(p);
        if (ui.secs.has('factions')) model.factions = factionModel(p, idx);
        if (ui.secs.has('seats')) model.seats = {
            seatsLabel: T('seats'), supportLabel: T('support'),
            rows: chamberList().map(ch => {
                const active = !!p[inKeyFor(ch)], disabled = !active || gone(p);
                const total = chamberTotalSeats(ch), count = seats(p, ch);
                return {
                    key: ch, name: chamberDisplayName(ch),
                    availability: active ? T('free', { n: Math.max(0, total - chamberSeatSum(ch)) }) : T('notIn'),
                    seats: count, maximum: Math.max(count, total - chamberSeatSum(ch, p.id)),
                    support: Number(simState.elecStore[ch]?.[p.id]?.prob) || 0,
                    disabled, supportDisabled: disabled || p.status === 'banned'
                };
            }),
            setSeats: (ch, value) => setPartySeats(idx, ch, value),
            setSupport: (ch, value) => {
                elecSetProb(ch, String(p.id), value);
                HemiPartyFile.supportChanged();
            }
        };
        if (ui.secs.has('coal')) {
            const c = coalitionOf(p), b = backerOf(p);
            model.coal = {
                label: T('coal'), openLabel: T('coalOpen'), disabled: gone(p),
                value: c ? 'm:' + c.id : b ? 'e:' + b.id : p.isRuling ? 'solo' : '',
                options: [
                    { id: '', name: T('coalNone') }, { id: 'solo', name: T('coalSolo') },
                    ...simState.coalitions.map(x => ({ id: 'm:' + x.id, name: T(x.isRuling ? 'coalRuling' : 'coalJoin', { name: x.name }) })),
                    ...simState.coalitions.filter(x => x.isRuling).map(x => ({ id: 'e:' + x.id, name: x.name + ' · ' + extLabel(x) }))
                ],
                change: value => setPartyCoalition(p.id, value),
                open: () => switchSubTab('setup', 'coalition')
            };
        }
        editors.push(HemiGameUI.partyFile(box, model));
        // 파벌 순서도 정당처럼 끌어서
        box.querySelectorAll('.faction-drag-handle').forEach(h => startDragReorder(h, h.closest('.pf-facs').id, '.drag-card-faction', p.factions, render));
        fitDynPhotos(box);
    }

    // ---------------------------------------------------------------
    // 그리기 · 이동
    // ---------------------------------------------------------------
    const current = () => (ui.id == null ? null : listed().find(p => same(p.id, ui.id)) || null);
    // 값을 바꾸면 화면을 다시 그리므로 — 쓰던 칸(Tab으로 넘어가던 중이면 그다음 칸)에 커서를 되돌린다
    let tabbing = 0, tabFrom = -1;
    const stops = box => [...box.querySelectorAll('input, select, textarea, button, [tabindex="0"]')].filter(x => !x.disabled);
    function render() {
        const box = host(), el = document.activeElement, at = !box ? -1 : tabbing ? tabFrom : box.contains(el) ? stops(box).indexOf(el) : -1, was = box && box.dataset.partyId;
        draw(box);
        if (at < 0 || !was || box.dataset.partyId !== was) return;
        const step = tabbing, put = () => { if (box.contains(document.activeElement)) return; const list = stops(box), to = list[Math.min(list.length - 1, Math.max(0, at + step))]; if (to) to.focus({ preventScroll: !step }); };
        if (step) setTimeout(put, 0); else put(); // Tab은 브라우저가 커서를 옮기는 도중이라 끝난 뒤에
    }
    function draw(box) {
        if (!box) return;
        const p = current(); if (!p) ui.id = null; // 지웠거나 다른 세이브
        const c = cards();
        document.getElementById('partyAddCard').hidden = !c; document.getElementById('partyUiPick').hidden = tutoring();
        document.querySelectorAll('#partyUiPick button').forEach(b => { const on = (b.dataset.partyUi === 'cards') === c; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
        if (bar()) { bar().hidden = c || !!p; bar().querySelector('#partySort').value = ui.sort; }
        if (foot()) foot().hidden = c ? view !== 'info' : !!p;
        if (!lazyListShown('contentParty')) { viewState.lazyListDirty.add('partyInfoList'); return; } // 안 보이는 동안은 적어만 두고 열 때 그린다
        for (const dispose of editors.splice(0)) dispose();
        delete box.dataset.partyId;
        if (cards()) { editors.push(HemiPartyCards.draw(box, view, { baseModel, peopleModel, factionModel })); box.dataset.partyId = 'cards-' + view; return; }
        if (p) renderFile(box, p); else renderList(box);
    }
    function scroller() { let e = host(); while (e && e !== document.body && !/(auto|scroll)/.test(getComputedStyle(e).overflowY)) e = e.parentElement; return e || document.scrollingElement; }
    // 기존 카드 — 정보 · 당수 · 로고 중 하나. 튜토리얼은 늘 카드로 진행한다
    let view = 'info';
    const tutoring = () => !!(window.HemiTutorial && window.HemiTutorial.active);
    const cards = () => viewState.partyUi !== 'file' || tutoring();
    const VIEWS = { info: 'sim.contentParty.1', leader: 'sim.contentParty.2', logo: 'sim.contentParty.3' };
    const goView = v => { view = VIEWS[v] ? v : 'info'; render(); };
    // 사이드바에서 고르면 곧이어 탭을 여는 쪽(refreshUI)이 그린다 — 여기서는 적어만 두어 두 번 그리지 않는다. 그리지 않았으면 잠시 뒤에
    const pickView = v => { view = VIEWS[v] ? v : 'info'; viewState.lazyListDirty.add('partyInfoList'); setTimeout(flushLazyLists, 0); };
    (window.HemiSideViews = window.HemiSideViews || {}).subTabParty = { list: () => (cards() ? Object.entries(VIEWS).map(([id, k]) => ({ id, label: i18n(k) })) : []), now: () => view, go: pickView };
    function openCard(id, sec) {
        const p = id == null ? null : listed().find(x => same(x.id, id));
        if (p) HemiPartyCards.reveal(p);
        goView(sec === 'people' ? 'leader' : sec); window.HemiSideNav?.sync();
        if (p) host().querySelector(`[data-party-card="${CSS.escape(String(p.id))}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    function open(id, sec) {
        if (cards()) { openCard(id, sec); return; }
        if (sec === 'logo') sec = 'people';
        const live = groups(), p = id == null ? [...live.main, ...live.extra][0] : listed().find(x => same(x.id, id));
        if (!p) return;
        const sc = scroller(); if (ui.id == null) ui.listTop = sc.scrollTop;
        if (!same(ui.id, p.id)) ui.faction = null;
        ui.id = p.id; if (sec && !ui.secs.has(sec)) { ui.secs.add(sec); remember(); }
        render(); sc.scrollTop = 0;
        if (sec) host().querySelector(`[data-pf-sec="${sec}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    function home() {
        if (cards()) { goView('info'); window.HemiSideNav?.sync(); return; }
        const was = ui.id; ui.id = null; ui.faction = null; render();
        if (was == null) return;
        scroller().scrollTop = ui.listTop;
        host().querySelector(`[data-pf-open="${CSS.escape(String(was))}"]`)?.focus({ preventScroll: true });
    }
    function onClick(e) {
        const t = e.target; if (!t.closest || t.closest('.drag-handle')) return;
        const go = s => t.closest(s);
        if (go('[data-pf-open]')) { open(go('[data-pf-open]').dataset.pfOpen); return; }
        if (go('[data-pf-home]')) { home(); return; }
        if (go('[data-pf-group]')) { const k = go('[data-pf-group]').dataset.pfGroup; ui[k] = !ui[k]; render(); return; }
        const step = go('[data-pf-step]');
        if (step) { const p = current(), l = neighbors(p), to = l[l.indexOf(p) + Number(step.dataset.pfStep)]; if (to) { const top = scroller().scrollTop; open(to.id); scroller().scrollTop = top; host().querySelector(`[data-pf-step="${step.dataset.pfStep}"]:not(:disabled)`)?.focus({ preventScroll: true }); } return; }
        const shortcut = go('[data-pf-jump]');
        if (shortcut) {
            const key = shortcut.dataset.pfJump;
            if (!ui.secs.has(key)) { ui.secs.add(key); remember(); render(); }
            const section = host().querySelector(`[data-pf-sec="${key}"]`);
            section?.querySelector('.pf-sec-head')?.focus({ preventScroll: true });
            section?.scrollIntoView({ block: 'start' });
            return;
        }
        const fac = go('[data-pf-faction]');
        if (fac) { const id = fac.dataset.pfFaction; ui.faction = ui.faction === id ? null : id; render(); host().querySelector(`[data-pf-faction="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); return; }
        const head = go('.pf-sec-head');
        if (head) { const k = head.parentElement.dataset.pfSec; if (ui.secs.has(k)) ui.secs.delete(k); else ui.secs.add(k); remember(); render(); host().querySelector(`[data-pf-sec="${k}"] .pf-sec-head`)?.focus({ preventScroll: true }); }
    }
    const box = host();
    if (!box) return;
    box.addEventListener('click', onClick);
    box.addEventListener('keydown', e => { if (e.key === 'Tab') { tabbing = e.shiftKey ? -1 : 1; tabFrom = stops(box).indexOf(e.target); setTimeout(() => { tabbing = 0; }, 0); return; } if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pf-open]')) { e.preventDefault(); open(e.target.dataset.pfOpen); } });
    bar().querySelector('#partySearch').addEventListener('input', e => { ui.q = e.target.value; render(); });
    bar().querySelector('#partySort').addEventListener('change', e => { ui.sort = e.target.value; remember(); render(); });

    document.addEventListener('hemi-tutorial', () => { view = 'info'; render(); });
    window.HemiPartyFile = {
        render, open, home,
        sort(k) { if (SORTS.includes(k)) { ui.sort = k; remember(); render(); } },
        // 사이드바에서 정당을 누름 — 목록과 파일이면 목록으로 (카드는 보던 화면 그대로)
        tab() { if (!cards()) home(); },
        openFaction(pid, fid) { if (cards()) { render(); return; } ui.secs.add('factions'); remember(); ui.faction = fid; if (!same(ui.id, pid)) { ui.id = pid; } render(); },
        supportChanged() { try { elecRenderList(); } catch (e) { /* 지지율 화면 준비 전 */ } render(); },
        get now() { return { id: ui.id, sort: ui.sort, faction: ui.faction, sections: [...ui.secs] }; },
    };
    render();
})();
