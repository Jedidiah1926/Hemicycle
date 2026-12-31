// ===== 파벌 함수 =====
function addFaction(partyId) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p) return;
    if (!p.factions) p.factions = [];
    p.factions.push({
        id: 'f' + Date.now(),
        name: i18n('sim.faction.1'),
        color: '#808080',
        ideologyId: p.ideologyId,
        seatsHouse: 0,
        seatsSenate: 0,
        seatsThird: 0,
        leaderName: '',
        leaderPhoto: '',
        logoPhoto: '',
        usePartyColor: false,
    });
    window.HemiPartyFile?.openFaction(p.id, p.factions[p.factions.length - 1].id);
}
function removeFaction(partyId, factionId) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    p.factions = p.factions.filter((f) => f.id !== factionId);
    refreshUI();
}
// 파벌 복제 — 의석 수는 0으로 초기화(합계가 정당 총 의석을 넘지 않도록)하고 나머지는 그대로 복사
function duplicateFaction(partyId, factionId) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const idx = p.factions.findIndex((f) => f.id === factionId);
    if (idx === -1) return;
    const clone = JSON.parse(JSON.stringify(p.factions[idx]));
    clone.id = 'f' + Date.now();
    clone.name = clone.name + (' ' + i18n('sim.merge.15'));
    clone.seatsHouse = 0;
    clone.seatsSenate = 0;
    clone.seatsThird = 0;
    p.factions.splice(idx + 1, 0, clone);
    simulate();
    refreshUI();
}
function updateFactionById(partyId, factionId, key, val) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const f = p.factions.find((x) => x.id === factionId);
    if (!f) return;
    f[key] = val;
    simulate();
    const sum = p.factions.reduce((s, x) => s + (x[key] || 0), 0);
    const ok = sum === p[key];
    document
        .querySelectorAll(`[data-faction-sum][data-party-id="${partyId}"][data-seat-key="${key}"]`)
        .forEach((el) => {
            el.textContent = i18n('sim.faction.2', { sum, key: p[key], ok: ok ? '✓' : '✗' });
            el.style.color = ok ? '#00cc66' : '#cc3333';
        });
}
function updateFaction(partyId, factionId, key, val) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const f = p.factions.find((f) => f.id === factionId);
    if (!f) return;
    f[key] = val;
    simulate();
    renderPartyInfoList();
}
function updateFactionColorText(input, partyId, factionId) {
    if (!/^#[0-9A-Fa-f]{6}$/.test(input.value.trim())) return;
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const f = p.factions.find((f) => f.id === factionId);
    if (f) {
        f.color = input.value.trim();
        renderPartyInfoList();
    }
}
function updateFactionColorPicker(input, partyId, factionId) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const f = p.factions.find((f) => f.id === factionId);
    if (f) {
        f.color = input.value;
        renderPartyInfoList();
    }
}
function splitFaction(partyId, factionId) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const f = p.factions.find((x) => x.id === factionId);
    if (!f) return;
    showCustomConfirm(
        i18n('sim.faction.3', {
            name: f.name,
            name2: f.name,
            seatsHouse: f.seatsHouse,
            seatsSenate: f.seatsSenate,
        }),
        () => {
            p.seatsHouse = Math.max(0, p.seatsHouse - f.seatsHouse);
            p.seatsSenate = Math.max(0, p.seatsSenate - f.seatsSenate);
            p.factions = p.factions.filter((x) => x.id !== factionId);
            simState.parties.push({
                id: Date.now(),
                name: f.name,
                color: f.color,
                seatsHouse: f.seatsHouse,
                seatsSenate: f.seatsSenate,
                ideologyId: f.ideologyId || p.ideologyId,
                isRuling: false,
                inHouse: p.inHouse,
                inSenate: p.inSenate,
                leaderName: f.leaderName || '',
                leaderPhoto: f.leaderPhoto || '',
                logoPhoto: f.logoPhoto || '',
                showLogoInStats: false,
                hideStatsPhoto: false,
                description: '',
                factions: [],
            });
            simulate();
            refreshUI();
        }
    );
}
function moveFaction(partyId, factionId, dir) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const fs = p.factions;
    const fi = fs.findIndex((f) => f.id === factionId);
    if (fi < 0) return;
    const ni = fi + dir;
    if (ni < 0 || ni >= fs.length) return;
    [fs[fi], fs[ni]] = [fs[ni], fs[fi]];
    renderPartyInfoList();
}

function uploadFactionPhoto(input, partyIdx, factionId, field) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const p = simState.parties[partyIdx];
        const f = p?.factions?.find((x) => x.id === factionId);
        if (f) {
            f[field] = e.target.result;
            refreshUI();
        }
    };
    reader.readAsDataURL(file);
}

// ── 총선에서 파벌 의석 ──────────────────
// p.factionElection: 'merge'(합쳐서, 기본 — 반영하면 파벌 의석을 0으로 돌려 정당 몫으로) | 'split'(나눠서 — 새 의석을 파벌 몫대로 나눔)
// f.homeDistricts: [지역구 키] — 지역 기반 파벌(예: 바이에른에서만 나오는 기독교사회연합). 나눠서 반영할 때
//   그 지역구들에서 정당이 얻는 표(성향 × 인구)의 몫만큼 새 의석을 가져가고, 나머지는 선거 전 의석 비율대로 나눈다
function setPartyFactionElection(partyId, mode) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p) return;
    p.factionElection = mode === 'split' ? 'split' : 'merge';
    renderPartyInfoList();
    try {
        elecRenderList();
    } catch (e) {
        /* 지지율 탭 준비 전 */
    }
}
// ── 파벌 의석 표시 ──────────────────
// p.factionView: 'party'(정당별 — 반원의 좌석은 정당 색, 의석 카드에도 파벌을 적지 않음) | 그 밖(파벌별, 기본)
// 보이는 방식만 바꾼다 — 파벌 의석 · 소속 의원 · 연정은 그대로다
const showsFactions = (p) => !!p && p.factionView !== 'party';
const factionSeatColor = (p, f) => (f.usePartyColor || !showsFactions(p) ? p.color : f.color);
function setPartyFactionView(partyId, mode) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p) return;
    if (mode === 'party') p.factionView = 'party';
    else delete p.factionView;
    simulate();
    renderPartyInfoList();
}
function toggleFactionHome(partyId, factionId, key, on) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p?.factions) return;
    const f = p.factions.find((x) => x.id === factionId);
    if (!f) return;
    const set = new Set(f.homeDistricts || []);
    if (on) set.add(key);
    else set.delete(key);
    f.homeDistricts = [...set];
    renderPartyInfoList();
}
function factionHomeHtml(p, f) {
    if (p.factionElection !== 'split') return '';
    const keys = districtSortedKeys('house');
    if (!keys.length) return '';
    const home = new Set((f.homeDistricts || []).filter((k) => simState.districtGrid.house?.[k]));
    const pid = JSON.stringify(p.id).replace(/"/g, '&quot;');
    const nm = (k) => String((simState.districtNames.house[k] || k) ?? '');
    const picked = [...home].map(nm).join(', ');
    return (
        <details className={'faction-home'} style={{ marginBottom: '5px', fontSize: '0.78rem' }}>
            {'\n                '}
            <summary
                style={{
                    cursor: 'pointer',
                    color: '#888',
                    padding: '3px 6px',
                    background: '#0a0c10',
                    border: '1px solid #222',
                }}
            >
                {i18n('sim.faction.4')}{' '}
                {home.size ? (
                    <span style={{ color: 'var(--tno-neon)' }}>{picked}</span>
                ) : (
                    <span style={{ color: '#555' }}>{i18n('sim.faction.5')}</span>
                )}
            </summary>
            {'\n                '}
            <div
                style={{
                    maxHeight: '140px',
                    overflow: 'auto',
                    scrollbarGutter: 'stable',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '3px 10px',
                    padding: '5px 6px',
                    border: '1px solid #222',
                    borderTop: 'none',
                }}
            >
                {'\n                    '}
                {keys.map((k) => (
                    <label
                        style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', color: '#999' }}
                    >
                        <input
                            type="checkbox"
                            defaultChecked={Boolean(home.has(k))}
                            ref={HemiGameUI.inlineHandler(
                                'onchange',
                                'toggleFactionHome(' +
                                    pid +
                                    ",'" +
                                    f.id +
                                    "'," +
                                    JSON.stringify(k).replace(/"/g, '"') +
                                    ',this.checked)'
                            )}
                        />
                        {nm(k)}
                    </label>
                ))}
                {'\n                '}
            </div>
            {'\n            '}
        </details>
    );
}
// 지역구에서 정당의 득표 힘 — 성향(%) × 인구 (인구가 없으면 1)
function factionDistrictVotes(key, ch, pid) {
    const t =
        simState.districtMapMode === 'svg'
            ? districtTendencyValue(key, ch, pid)
            : Number(simState.tendencyData[pid]?.[key]) || 0;
    const pop = Number(simState.districtPopulation[ch]?.[key] || simState.districtPopulation.house?.[key]) || 1;
    return t * pop;
}
// 나눠서 반영할 때 파벌들과 정당 본체(id null)가 가져가는 몫(0~1, 합 1) — [{ id, exact }]
function factionSplitShares(p, ch, prevTotal, prevF) {
    const grid = simState.districtGrid[ch] || {};
    const votes = Object.fromEntries(Object.keys(grid).map((k) => [k, factionDistrictVotes(k, ch, p.id)]));
    return HemiElection.constituencies.shares(p.factions || [], votes, prevTotal, prevF, grid);
}
// 나눠서 반영: 새 의석 newTotal을 파벌들과 정당 본체(파벌 밖)에 나눠 { 파벌 id: 의석 } 반환 (정당 본체 몫은 나머지)
function factionSplitSeats(p, ch, newTotal, prevTotal, prevF) {
    return HemiElection.constituencies.splitSeats(
        p.factions || [],
        newTotal,
        factionSplitShares(p, ch, prevTotal, prevF)
    );
}
// "파벌 나눠서" 정당의 지지율을 파벌별로 — 총선에서 의석을 나누는 규칙과 같다 (지금 의석이 "선거 전 몫")
// [{ id, name, color, share }] (정당 본체는 id null), 나눠서가 아니거나 파벌이 없으면 null
function factionSupportShares(p, ch) {
    if (!p || p.factionElection !== 'split' || !(p.factions || []).length) return null;
    const seatKey = seatKeyFor(ch);
    const prevF = p.factions.map((f) => f[seatKey] || 0);
    return factionSplitShares(p, ch, p[seatKey] || 0, prevF)
        .map((it) => {
            const f = it.id != null ? p.factions.find((x) => x.id === it.id) : null;
            return {
                id: it.id,
                name: f ? f.name : i18n('sim.faction.6', { name: p.name }),
                color: f ? (f.usePartyColor ? p.color : f.color) : p.color,
                share: it.exact,
            };
        })
        .filter((x) => x.share > 0);
}
