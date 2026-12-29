// ===== 국가 > 부정선거 탭 =====
// ── 부정선거 시도 (정당별) — 다음 총선 개표 1회에만 적용되는 일회성 설정 ──────────────
// p.fraudAttempt = { chamber, boostPct, catchChance, manualCatch, riggedDistricts: string[] } | null
// 발각 확률은 기본적으로 득표율 부풀리기 폭 + 조작한 지역구 수에 비례해 자동 계산되지만,
// "수동" 체크 시 직접 지정한 값을 그대로 사용한다.
function computeAutoFraudCatchChance(fa) {
    const boostComponent = (fa.boostPct || 0) * 1.5;
    const districtComponent = (fa.riggedDistricts || []).length * 6;
    return Math.min(100, Math.round(boostComponent + districtComponent));
}
function toggleFraudAttempt(pid, checked) {
    const p = simState.parties.find((x) => x.id === pid);
    if (!p) return;
    if (checked) {
        const fa = { chamber: chamberList()[0], boostPct: 10, manualCatch: false, riggedDistricts: [] };
        fa.catchChance = computeAutoFraudCatchChance(fa);
        p.fraudAttempt = fa;
    } else {
        p.fraudAttempt = null;
    }
    renderFraudTab();
}
function updateFraudAttempt(pid, field, val) {
    const p = simState.parties.find((x) => x.id === pid);
    if (!p || !p.fraudAttempt) return;
    p.fraudAttempt[field] = val;
    if (field === 'chamber') p.fraudAttempt.riggedDistricts = []; // 원이 바뀌면 그 원에 없는 지역구 키가 남지 않도록 초기화
    if ((field === 'chamber' || field === 'boostPct') && !p.fraudAttempt.manualCatch) {
        p.fraudAttempt.catchChance = computeAutoFraudCatchChance(p.fraudAttempt);
    }
    renderFraudTab();
}
function toggleFraudManualCatch(pid, checked) {
    const p = simState.parties.find((x) => x.id === pid);
    if (!p || !p.fraudAttempt) return;
    p.fraudAttempt.manualCatch = checked;
    if (!checked) p.fraudAttempt.catchChance = computeAutoFraudCatchChance(p.fraudAttempt);
    renderFraudTab();
}
function updateFraudRiggedDistricts(pid, selectEl) {
    const p = simState.parties.find((x) => x.id === pid);
    if (!p || !p.fraudAttempt) return;
    p.fraudAttempt.riggedDistricts = Array.from(selectEl.selectedOptions).map((o) => o.value);
    const n = p.fraudAttempt.riggedDistricts.length;
    const cnt = document.getElementById('fraudRigCount_' + pid);
    if (cnt) {
        cnt.textContent = n ? i18n('sim.fraud.1', { v: n }) : i18n('sim.fraud.2');
        const clr = cnt.parentElement.querySelector('.fl-clear');
        if (clr) clr.disabled = !n;
    }
    // 선택 도중 목록 전체를 다시 그리면 <select multiple>의 선택 상태가 끊기므로,
    // 자동 발각 확률만 계산해 표시 요소를 직접 갱신한다 (전체 재렌더 없음)
    if (!p.fraudAttempt.manualCatch) {
        p.fraudAttempt.catchChance = computeAutoFraudCatchChance(p.fraudAttempt);
        const input = document.getElementById('fraudCatchInput_' + pid);
        if (input) input.value = p.fraudAttempt.catchChance;
        const note = document.getElementById('fraudCatchNote_' + pid);
        if (note) note.textContent = i18n('sim.fraud.3', { catchChance: p.fraudAttempt.catchChance });
    }
}
// 조작 지역구 목록 — Ctrl 없이 누를 때마다 선택 · 해제가 뒤바뀌게 (기본 동작은 누른 것 하나만 남기고 나머지를 지워서 해제가 어려웠다)
function fraudRigOptionToggle(e) {
    const opt = e.target;
    if (!opt || opt.tagName !== 'OPTION') return;
    e.preventDefault();
    const sel = opt.parentElement,
        top = sel.scrollTop;
    opt.selected = !opt.selected;
    sel.focus({ preventScroll: true });
    sel.scrollTop = top;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
}
function clearFraudRiggedDistricts(pid) {
    const p = simState.parties.find((x) => x.id === pid);
    if (!p || !p.fraudAttempt) return;
    p.fraudAttempt.riggedDistricts = [];
    if (!p.fraudAttempt.manualCatch) p.fraudAttempt.catchChance = computeAutoFraudCatchChance(p.fraudAttempt);
    renderFraudTab();
}
// 조작할 수 있는 지역구 — 이 원의 지역구이면서 의석이 있고, 미수복 지역(1.6.7 · js/unrecovered.js) · 종속국 땅(1.6.8 · js/vassals.js)이 아니어야
// (그런 곳은 선거에서 빠져 조작할 표가 없다). 오른쪽 포털 지도(js/fraudportal.js)도 같은 기준
function fraudCanRigDistrict(chamber, key) {
    if (!simState.districtGrid[chamber]?.[key] || (simState.districtSeatCounts[key]?.[chamber] || 0) <= 0)
        return false;
    if (typeof window.isDistrictUnrecovered === 'function' && window.isDistrictUnrecovered(key)) return false;
    if (typeof window.isDistrictVassal === 'function' && window.isDistrictVassal(key)) return false;
    return true;
}
function fraudDistrictOptionsHtml(chamber, selected) {
    const sel = new Set(selected || []);
    if (simState.districtMapMode === 'svg') {
        const map = districtSvgMapFor(chamber);
        if (!map) return '';
        return map.shapes
            .filter((s) => fraudCanRigDistrict(chamber, s.key))
            .map((s) => (
                <option
                    {...HemiGameUI.fields('option', {
                        value: s.key,
                        ...HemiGameUI.props(sel.has(s.key) ? 'selected' : ''),
                    })}
                >
                    {HemiGameUI.content(simState.districtNames.house[s.key] || s.key)}
                </option>
            ));
    }
    return districtSortedKeys(chamber)
        .filter((key) => fraudCanRigDistrict(chamber, key))
        .map((key) => (
            <option
                {...HemiGameUI.fields('option', {
                    value: key,
                    ...HemiGameUI.props(sel.has(key) ? 'selected' : ''),
                })}
            >
                {HemiGameUI.content(simState.districtNames[chamber][key] || key)}
            </option>
        ));
}
function renderFraudAttemptSection(p) {
    // 모양은 js/fraudportal.js의 뒷세계 포털 스타일(.fl-*)
    const fa = p.fraudAttempt;
    return (
        <>
            {'\n                '}
            <div className={HemiGameUI.label('fl-deal' + (fa ? ' on' : ''))}>
                {'\n                    '}
                <label className={'fl-toggle'}>
                    {'\n                        '}
                    <input
                        {...HemiGameUI.fields('input', {
                            'data-fraud-attempt': '',
                            type: 'checkbox',
                            class: 'chk-alert',
                            ...HemiGameUI.props(fa ? 'checked' : ''),
                            ...HemiGameUI.props(
                                HemiGameUI.bindControl('change', (field) =>
                                    toggleFraudAttempt(p.id, field.checked)
                                )
                            ),
                        })}
                    />{' '}
                    <span>
                        {HemiGameUI.content(
                            fa ? escapeHtmlText(i18n('sim.fraud.4')) : escapeHtmlText(i18n('sim.fraud.5'))
                        )}
                        <small>{i18n('sim.fraud.6')}</small>
                    </span>
                    {'\n                    '}
                </label>
                {'\n                    '}
                {!fa ? (
                    ''
                ) : (
                    <>
                        {'\n                    '}
                        <div className={'fl-fields'}>
                            {'\n                        '}
                            <div className={'fl-row'}>
                                {'\n                            '}
                                <span className={'fl-k'}>{i18n('sim.fraud.7')}</span>
                                {'\n                            '}
                                <select
                                    {...HemiGameUI.fields('select', {
                                        class: 'input-alert fl-in',
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) =>
                                                updateFraudAttempt(p.id, 'chamber', field.value)
                                            )
                                        ),
                                    })}
                                >
                                    {'\n                                '}
                                    {chamberList().map((ch) => (
                                        <option
                                            {...HemiGameUI.fields('option', {
                                                value: ch,
                                                ...HemiGameUI.props(fa.chamber === ch ? 'selected' : ''),
                                            })}
                                        >
                                            {HemiGameUI.content(chamberDisplayName(ch))}
                                        </option>
                                    ))}
                                    {'\n                            '}
                                </select>
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            <div className={'fl-row'}>
                                {'\n                            '}
                                <span className={'fl-k'}>{i18n('sim.fraud.8')}</span>
                                {'\n                            '}
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'number',
                                        class: 'input-alert fl-in',
                                        min: '0',
                                        max: '100',
                                        value: fa.boostPct,
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) =>
                                                updateFraudAttempt(p.id, 'boostPct', parseFloat(field.value) || 0)
                                            )
                                        ),
                                    })}
                                />
                                {'\n                            '}
                                <span className={'fl-u'}>%p</span>
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            <div className={'fl-row'}>
                                {'\n                            '}
                                <span className={'fl-k'}>{i18n('sim.fraud.9')}</span>
                                {'\n                            '}
                                <input
                                    {...HemiGameUI.fields('input', {
                                        type: 'number',
                                        class: 'input-alert fl-in',
                                        id: 'fraudCatchInput_' + p.id,
                                        min: '0',
                                        max: '100',
                                        value: fa.catchChance,
                                        ...HemiGameUI.props(fa.manualCatch ? '' : 'disabled'),
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) =>
                                                updateFraudAttempt(
                                                    p.id,
                                                    'catchChance',
                                                    parseFloat(field.value) || 0
                                                )
                                            )
                                        ),
                                    })}
                                />
                                {'\n                            '}
                                <span className={'fl-u'}>%</span>
                                {'\n                            '}
                                <label className={'fl-manual'}>
                                    <input
                                        {...HemiGameUI.fields('input', {
                                            type: 'checkbox',
                                            class: 'chk-alert',
                                            ...HemiGameUI.props(fa.manualCatch ? 'checked' : ''),
                                            ...HemiGameUI.props(
                                                HemiGameUI.bindControl('change', (field) =>
                                                    toggleFraudManualCatch(p.id, field.checked)
                                                )
                                            ),
                                        })}
                                    />{' '}
                                    {i18n('sim.fraud.10')}
                                </label>
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            {!fa.manualCatch ? (
                                <div id={HemiGameUI.label('fraudCatchNote_' + p.id)} className={'fl-note'}>
                                    {i18n('sim.fraud.3', { catchChance: fa.catchChance })}
                                </div>
                            ) : (
                                ''
                            )}
                            {'\n                        '}
                            <div>
                                {'\n                            '}
                                <span className={'fl-k'}>{i18n('sim.fraud.12')}</span>
                                {'\n                            '}
                                <div className={'fl-rig-bar'}>
                                    <span
                                        id={HemiGameUI.label('fraudRigCount_' + p.id)}
                                        className={'fl-rig-count'}
                                    >
                                        {HemiGameUI.content(
                                            (fa.riggedDistricts || []).length
                                                ? escapeHtmlText(
                                                      i18n('sim.fraud.13', {
                                                          riggedDistricts: fa.riggedDistricts.length,
                                                      })
                                                  )
                                                : escapeHtmlText(i18n('sim.fraud.2'))
                                        )}
                                    </span>
                                    <span className={'fl-rig-hint'}>{i18n('sim.fraud.14')}</span>
                                    <button
                                        {...HemiGameUI.fields('button', {
                                            type: 'button',
                                            class: 'fl-clear',
                                            ...HemiGameUI.props(
                                                HemiGameUI.bindControl('click', () =>
                                                    clearFraudRiggedDistricts(p.id)
                                                )
                                            ),
                                            ...HemiGameUI.props(
                                                (fa.riggedDistricts || []).length ? '' : 'disabled'
                                            ),
                                        })}
                                    >
                                        {i18n('sim.fraud.15')}
                                    </button>
                                </div>
                                {'\n                            '}
                                <select
                                    {...HemiGameUI.fields('select', {
                                        multiple: '',
                                        class: 'input-alert fl-in fl-multi',
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('mousedown', (field, event) =>
                                                fraudRigOptionToggle(event)
                                            )
                                        ),
                                        ...HemiGameUI.props(
                                            HemiGameUI.bindControl('change', (field) =>
                                                updateFraudRiggedDistricts(p.id, field)
                                            )
                                        ),
                                    })}
                                >
                                    {'\n                                '}
                                    {fraudDistrictOptionsHtml(fa.chamber, fa.riggedDistricts)}
                                    {'\n                            '}
                                </select>
                                {'\n                        '}
                            </div>
                            {'\n                        '}
                            <div className={'fl-fine'}>{i18n('sim.fraud.16')}</div>
                            {'\n                    '}
                        </div>
                    </>
                )}
                {'\n                '}
            </div>
            {'\n            '}
        </>
    );
}

// 국가 > 부정선거 탭 — 정당별 카드로 부정선거 시도를 한눈에 모아 설정 (정당 정보 탭에는 노출하지 않음)
// ===== ⚠ 탭 잠금 — 처음엔 이름 없이 ⚠. 누르면 몇 번 말리다가, 계속 들어가려 하면 화면이 점점 붉어지며 잠금이 풀리고
// 그 뒤로는 "부정선거"로 보인다 (세이브마다 따로 — config.fraudUnlocked). 튜토리얼 · 도움말이 switchSubTab으로 바로 여는 건 막지 않는다
// (예전엔 이 기기에 한 번만 기억해서, 한 세이브에서 풀면 모든 세이브에서 풀리고 연출도 처음 한 번만 나왔다)
simState.fraudUnlockedFlag = false;
try {
    localStorage.removeItem('hemicycleFraudUnlocked');
} catch (e) {
    /* 저장 공간 없음 */
}
function fraudUnlocked() {
    return simState.fraudUnlockedFlag;
}
function applyFraudTabLabel() {
    const b = document.getElementById('subTabFraud');
    if (b) {
        b.textContent = fraudUnlocked() ? i18n('sim.dispTabFraud.1') : '⚠';
        b.title = fraudUnlocked() ? i18n('sim.dispTabFraud.1') : '';
    }
}
applyFraudTabLabel();
viewState.fraudUnlocking = false;
const FRAUD_STEPS = [
    { msg: i18n('sim.fraud.17'), ok: i18n('sim.fraud.18'), cancel: i18n('sim.fraud.19'), red: 0.14, beat: 1.6 },
    { msg: i18n('sim.fraud.20'), ok: i18n('sim.fraud.21'), cancel: i18n('sim.fraud.22'), red: 0.28, beat: 1.2 },
    { msg: i18n('sim.fraud.23'), ok: i18n('sim.fraud.24'), cancel: i18n('sim.fraud.22'), red: 0.44, beat: 0.85 },
    { msg: i18n('sim.fraud.25'), ok: i18n('sim.fraud.18'), cancel: i18n('sim.fraud.22'), red: 0.6, beat: 0.55 },
];
function fraudVeil() {
    let v = document.getElementById('fraudVeil');
    if (!v) {
        v = document.createElement('div');
        v.id = 'fraudVeil';
        HemiGameUI.surface(
            v,
            <>
                <div className={'fraud-veil-pulse'}></div>
                <div className={'fraud-veil-text'}>{i18n('sim.fraud.26')}</div>
            </>
        );
        document.body.appendChild(v);
    }
    return v;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function fraudTabClick() {
    if (fraudUnlocked()) {
        switchSubTab('vote', 'fraud');
        return;
    }
    if (viewState.fraudUnlocking) return;
    viewState.fraudUnlocking = true;
    const v = fraudVeil();
    v.className = 'on';
    try {
        for (const st of FRAUD_STEPS) {
            v.style.setProperty('--red', st.red);
            v.style.setProperty('--beat', st.beat + 's');
            const ok = window.HemiUI
                ? await HemiUI.confirm(st.msg, {
                      title: '⚠',
                      okText: st.ok,
                      cancelText: st.cancel,
                      tone: 'danger',
                  })
                : confirm(st.msg);
            if (!ok) {
                v.style.setProperty('--red', 0);
                await wait(700);
                v.className = '';
                return;
            }
        }
        // 끝까지 들어가면 화면이 붉게 차오르고 잠금 해제
        v.style.setProperty('--red', 0.88);
        v.style.setProperty('--beat', '0.35s');
        v.classList.add('final');
        document.body.classList.add('fraud-shake');
        await wait(1500);
        simState.fraudUnlockedFlag = true;
        applyFraudTabLabel();
        switchSubTab('vote', 'fraud');
        document.body.classList.remove('fraud-shake');
        v.style.setProperty('--red', 0);
        v.classList.add('fade');
        await wait(1200);
        v.className = '';
    } finally {
        viewState.fraudUnlocking = false;
    }
}

function renderFraudTab() {
    const container = document.getElementById('fraudPartyList');
    if (!container) return;
    const list = livingParties().filter((p) => p.ideologyId !== IND_IDEOLOGY_ID);
    if (list.length === 0) {
        HemiGameUI.surface(container, <div className={'fl-empty'}>{i18n('sim.fraud.27')}</div>);
        return;
    }
    HemiGameUI.surface(
        container,
        list.map((p) => (
            <>
                {'\n                '}
                <div className={'fl-card'} style={HemiGameUI.style('--pc:' + p.color + ';')}>
                    {'\n                    '}
                    <div className={'fl-head'}>
                        {'\n                        '}
                        <i className={'fl-dot'}></i>
                        {'\n                        '}
                        <span className={'fl-name'}>{HemiGameUI.content(p.name)}</span>
                        {'\n                        '}
                        {p.status === 'banned' ? (
                            <span className={'party-status-badge status-banned'}>{i18n('sim.vote.32')}</span>
                        ) : (
                            ''
                        )}
                        {'\n                    '}
                    </div>
                    {'\n                    '}
                    {renderFraudAttemptSection(p)}
                    {'\n                '}
                </div>
                {'\n            '}
            </>
        ))
    );
}

function setAllPartyChambers(idx, checked) {
    const p = simState.parties[idx];
    if (!p) return;
    chamberList().forEach((c) => {
        const key = inKeyFor(c);
        p[key] = checked;
    });
    simulate();
    refreshUI();
}

function removeLeaderPhoto(pid) {
    const p = simState.parties.find((x) => x.id === pid);
    if (p) {
        p.leaderPhoto = '';
        simulate();
        refreshUI();
    }
}

// 원내대표는 원마다 — 하원(단원제 포함)은 예전 그대로 p.floorLeaderName · p.floorLeaderPhoto,
// 상원 · 삼원은 p.floorLeaders[ch] = { name, photo } (예전 세이브의 원내대표는 그대로 하원 원내대표로 읽힌다)
function floorLeaderOf(p, ch) {
    if (!p) return { name: '', photo: '' };
    if (!ch || ch === 'house') return { name: p.floorLeaderName || '', photo: p.floorLeaderPhoto || '' };
    const f = (p.floorLeaders || {})[ch] || {};
    return { name: f.name || '', photo: f.photo || '' };
}
function setFloorLeader(pid, ch, field, val) {
    const p = simState.parties.find((x) => x.id === pid);
    if (!p) return;
    if (!ch || ch === 'house') {
        p[field === 'photo' ? 'floorLeaderPhoto' : 'floorLeaderName'] = val;
        return;
    }
    p.floorLeaders = p.floorLeaders || {};
    const f = (p.floorLeaders[ch] = p.floorLeaders[ch] || { name: '', photo: '' });
    f[field === 'photo' ? 'photo' : 'name'] = val;
}
// 정당 카드에 원내대표 칸을 둘 원 — 단원제면 하나, 양원제 · 삼원제면 그 정당이 참여하는 원마다
function floorLeaderChambers(p) {
    const chs = chamberList();
    if (chs.length <= 1) return [chs[0] || 'house'];
    const mine = chs.filter((ch) => p[inKeyFor(ch)]);
    return mine.length ? mine : [chs[0]];
}

function uploadFloorLeaderPhoto(input, pid, ch) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        setFloorLeader(pid, ch, 'photo', e.target.result);
        simulate();
        refreshUI();
    };
    reader.readAsDataURL(file);
}

function removeFloorLeaderPhoto(pid, ch) {
    setFloorLeader(pid, ch, 'photo', '');
    simulate();
    refreshUI();
}
