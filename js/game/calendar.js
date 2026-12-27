function setNationSessionType(type) {
    simState.nationSessionType = type;
    document.getElementById('nationSessionTypeRegularBtn')?.classList.toggle('active', type==='regular');
    document.getElementById('nationSessionTypeExtraBtn')?.classList.toggle('active', type==='extraordinary');
    updateDispInfoBar();
}

// 예전 호출 호환 (모드 선택은 없어짐)
function setNationDateMode() { updateDispInfoBar(); }
function setNationSessionMode() { updateDispInfoBar(); }

// 예전 세이브의 "직접 입력" 날짜 · "단순형" 회기 글자를 새 칸으로 옮긴다
// 날짜: "레이와 1년 4월 20일" → 연호 "레이와" · 1 · 4 · 20 (숫자를 못 찾으면 글자 전체를 연호 칸에 남김)
// 회기: "제21대 국회 제1회 임시회" → 21 · 국회 · 1 · 임시회
function migrateLegacyNationDateSession(cfg) {
    const set = (id, v) => { const el = document.getElementById(id); if(el) el.value = v; };
    const val = id => document.getElementById(id)?.value || '';
    if(cfg.nationDateMode === 'simple' && (cfg.nationDate || '').trim() && !val('nationDateYear') && !val('nationDateMonth') && !val('nationDateDay')) {
        const t = cfg.nationDate.trim();
        const m = t.match(/^(.*?)(\d+)\s*년(?:\s*(\d+)\s*월)?(?:\s*(\d+)\s*일)?/);
        if(m) { set('nationDateEra', m[1].trim()); set('nationDateYear', m[2]); set('nationDateMonth', m[3] || ''); set('nationDateDay', m[4] || ''); }
        else set('nationDateEra', t);
    }
    if(cfg.nationSessionMode !== 'individual' && (cfg.nationSession || '').trim() && !val('nationSessionTerm') && !val('nationSessionNumber')) {
        const t = cfg.nationSession.trim();
        const m = t.match(/제\s*(\d+)\s*대\s*(.*?)\s*제\s*(\d+)\s*회\s*(정기회|임시회)?/);
        if(m) {
            set('nationSessionTerm', m[1]); set('nationSessionOrgName', m[2].trim()); set('nationSessionNumber', m[3]);
            if(m[4]) simState.nationSessionType = m[4] === '임시회' ? 'extraordinary' : 'regular';
        }
    }
}

// 수동 진행형 날짜: +1일/+7일/+1개월 진행 (달력 계산은 js/calendar.js — 월말 · 윤년 · 직접 만든 달력)
function advanceNationDate(amount, unit) {
    const yEl = document.getElementById('nationDateYear');
    const mEl = document.getElementById('nationDateMonth');
    const dEl = document.getElementById('nationDateDay');
    // 아직 날짜를 안 정했으면 넘길 기준이 없으므로 설정(국가 › 날짜)을 열어 연도 칸으로
    if(!yEl.value && !mEl.value && !dEl.value) { openDatePanel(); setTimeout(() => yEl.focus(), 50); return; }
    const before = HemiCalendar.keyOf(HemiCalendar.clamp({ y: parseInt(yEl.value) || 1, m: parseInt(mEl.value) || 1, d: parseInt(dEl.value) || 1 }));
    const after = unit === 'month' ? HemiCalendar.addMonths(before, amount) : HemiCalendar.addDays(before, amount);
    const now = HemiCalendar.split(after);
    yEl.value = now.y;
    mEl.value = now.m;
    dEl.value = now.d;
    updateDispInfoBar();
    autoStartRegularSessions(before, after);
}

// 없는 날짜(2월 31일 · 13월)를 달력에 있는 가장 가까운 날로 — 칸을 고친 뒤, 세이브를 연 뒤, 달력을 바꾼 뒤. notify면 고쳤다고 알린다
function clampNationDate(notify) {
    const el = id => document.getElementById(id), val = id => { const v = String(el(id)?.value ?? '').trim(); return v === '' ? null : Math.trunc(Number(v)) || 0; };
    let fixed = false;
    const put = (id, v) => { const e = el(id); if(e && e.value !== String(v)) { e.value = v; fixed = true; } };
    const month = (id, dayId, y) => {
        const m = val(id), d = val(dayId), mm = m == null ? null : Math.min(HemiCalendar.months(), Math.max(1, m));
        if(m != null) put(id, mm);
        if(d != null) put(dayId, Math.min(mm == null ? HemiCalendar.longest() : HemiCalendar.dim(y, mm), Math.max(1, d)));
        el(id).max = HemiCalendar.months(); el(dayId).max = mm == null ? HemiCalendar.longest() : HemiCalendar.dim(y, mm);
    };
    const y = val('nationDateYear');
    if(y != null) put('nationDateYear', y);
    month('nationDateMonth', 'nationDateDay', y);
    month('nationRegularSessionMonth', 'nationRegularSessionDay', null);
    [['nationDateHour', HemiCalendar.hours], ['nationDateMinute', HemiCalendar.minutes]].forEach(([id, n]) => { const v = val(id); if(v != null) put(id, Math.min(n - 1, Math.max(0, v))); if(el(id)) el(id).max = n - 1; });
    const week = document.querySelector('.dib-play[onclick*="HemiCalendar.week"]');
    if(week) week.title = HemiCalendar.week === 7 ? i18n('sim.dispDateControls.3') : i18n('sim.calendar.weekTip', { n: HemiCalendar.week });
    if(!fixed) return;
    updateDispInfoBar();
    if(notify) showKbdToast(i18n('sim.calendar.fixed', { date: formatNationDate() }));
}
// 날짜 줄에 붙는 시각 (적어 두었을 때만)
function nationTimeText() {
    const h = document.getElementById('nationDateHour')?.value, m = document.getElementById('nationDateMinute')?.value;
    return h || m ? ` ${String(h || 0).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}` : '';
}

// ===== 자동 진행 (국가 › 날짜 › 자동 진행) =====
// 날짜를 넘기다 정기회 시작일(기본 9월 1일)을 지나면, 지난 횟수만큼 다음 회기를 정기회로 시작 (회기 개별형일 때)
function autoStartRegularSessions(from, to) {
    if(!document.getElementById('nationAutoRegularSession')?.checked || !(to > from)) return;
    const m = parseInt(document.getElementById('nationRegularSessionMonth')?.value) || 9;
    const d = parseInt(document.getElementById('nationRegularSessionDay')?.value) || 1;
    let count = 0;
    for(let y = HemiCalendar.split(from).y; y <= HemiCalendar.split(to).y; y++) {
        const start = HemiCalendar.keyOf(HemiCalendar.clamp({ y, m, d }));
        if(start > from && start <= to) count++;
    }
    if(!count) return;
    const keepNext = simState.nationNextSessionType;
    for(let i = 0; i < count; i++) { simState.nationNextSessionType = 'regular'; advanceNationSession(); }
    setNationNextSessionType(keepNext); // 날짜 줄에서 골라 둔 "다음:" 선택은 그대로 둔다
    if(typeof showKbdToast === 'function') showKbdToast(i18n('sim.auto.1', { formatNationSession: formatNationSession() }));
}
// 하원 총선 결과가 확정되면 대수 +1 (회기 개별형일 때 · 보궐선거와 재개표는 제외 — elecRun에서 호출)
function autoAdvanceTermOnElection() {
    if(!document.getElementById('nationAutoTermOnElection')?.checked) return;
    const termEl = document.getElementById('nationSessionTerm');
    if(!termEl) return;
    termEl.value = (parseInt(termEl.value) || 0) + 1;
    updateDispInfoBar();
    const orgName = document.getElementById('nationSessionOrgName')?.value?.trim() || i18n('sim.contentDate.12');
    if(typeof showKbdToast === 'function') showKbdToast(i18n('sim.auto.2', { value: termEl.value, orgName }));
}

// 개별형 회기: 다음 회기 (회기 번호만 +1, 대수는 총선 등 큰 이벤트 때 수동으로 바꾸는 값이라 유지)
function advanceNationSession() {
    const numEl = document.getElementById('nationSessionNumber');
    const num = parseInt(numEl.value) || 0;
    numEl.value = num + 1;
    setNationSessionType(simState.nationNextSessionType); // 골라 둔 다음 회기 종류가 이제 지금 회기 종류가 됨
}
// 날짜 줄의 정기회/임시회 토글 — 지금 회기는 그대로, 다음 회기부터 적용
function setNationNextSessionType(type) {
    simState.nationNextSessionType = type === 'extraordinary' ? 'extraordinary' : 'regular';
    updateDispInfoBar();
}
function toggleNationNextSessionType() {
    setNationNextSessionType(simState.nationNextSessionType === 'regular' ? 'extraordinary' : 'regular');
}

function formatNationDate() {
    const era = document.getElementById('nationDateEra')?.value?.trim() || '';
    const y = document.getElementById('nationDateYear')?.value;
    const m = document.getElementById('nationDateMonth')?.value;
    const d = document.getElementById('nationDateDay')?.value;
    if(!y && !m && !d) return era; // 날짜 없이 연호만 적어 둔 경우엔 연호만
    return HemiCalendar.named(y||'?', m, d||'?', era) || i18n('sim.auto.3', { era: era ? era + ' ' : '', y: y||'?', m: m||'?', v: d||'?' });
}

// ── 표결일 · 선거일 자동 지정 ──
// 직접 적지 않았으면 지금 게임 날짜(오른쪽 위 날짜 줄)를 쓴다. 표결일은 직접 적으면 그대로, 비우면 다시 자동
function nationYearAuto() { return String(document.getElementById('nationDateYear')?.value || '').trim(); }
function stampBillVoteDate(bill) {
    if(!bill) return '';
    if(!bill.voteDate || bill.voteDateAuto) {
        const nd = formatNationDate();
        if(nd) { bill.voteDate = nd; bill.voteDateAuto = true; }
    }
    return bill.voteDate || '';
}
function billVoteDateInputValue(bill) { return bill && !bill.voteDateAuto ? (bill.voteDate || '') : ''; }
// 비워 둔 날짜 · 연도 칸에 "자동: 지금 날짜"를 보여 줌 (날짜를 넘길 때마다 갱신)
function refreshAutoDatePlaceholders() {
    const nd = formatNationDate();
    ['voteDateInput', 'councilVoteDateInput'].forEach(id => {
        const el = document.getElementById(id);
        if(el) el.placeholder = nd ? i18n('sim.auto.4', { nd }) : i18n('sim.contentVote.5');
    });
    const y = nationYearAuto();
    ['elecYear', 'presElecYear', 'pmElecYear', 'pvLocalYear', 'pvRefYear'].forEach(id => {
        const el = document.getElementById(id);
        if(!el) return;
        if(!el.dataset.basePh) el.dataset.basePh = el.placeholder || '';
        el.placeholder = y ? i18n('sim.auto.5', { y }) : el.dataset.basePh;
    });
}

function formatNationSession() {
    const term = document.getElementById('nationSessionTerm')?.value;
    const orgName = document.getElementById('nationSessionOrgName')?.value?.trim() || i18n('sim.contentDate.12');
    const num  = document.getElementById('nationSessionNumber')?.value;
    if(!term && !num) return '';
    const typeLabel = simState.nationSessionType === 'extraordinary' ? i18n('sim.contentDate.15') : i18n('sim.contentDate.14');
    return i18n('sim.auto.6', { term: term||'?', orgName, num: num||'?', typeLabel });
}

function updateDispInfoBar() {
    const dateEl = document.getElementById('dispInfoDate');
    const sessEl = document.getElementById('dispInfoSession');
    if(dateEl) dateEl.textContent = formatNationDate() ? formatNationDate() + nationTimeText() : i18n('sim.dispInfoDate.1');
    if(sessEl) sessEl.textContent = formatNationSession() || i18n('sim.dispInfoSession.1');
    refreshAutoDatePlaceholders();
    // 진행 버튼은 수동 진행형 날짜, 다음 회기 · … 는 개별형 회기일 때만 (단순형은 글자를 직접 쓰는 방식이라 진행할 값이 없음)
    const dateCtl = document.getElementById('dispDateControls');
    const sessCtl = document.getElementById('dispSessionControls');
    if(dateCtl) dateCtl.style.visibility = '';
    if(sessCtl) sessCtl.style.visibility = '';
    const nextBtn = document.getElementById('dispNextSessionTypeBtn');
    if(nextBtn) {
        const extra = simState.nationNextSessionType === 'extraordinary';
        nextBtn.textContent = extra ? i18n('sim.auto.7') : i18n('sim.dispNextSessionTypeBtn.2');
        nextBtn.classList.toggle('is-extra', extra);
    }
}
// 날짜 줄의 설정 버튼 — 국가 › 날짜 탭을 연다
// 날짜 줄의 ⚙ — 날짜 · 회기 설정 창(구 국가 › 날짜)을 ⚙ 바로 아래에 띄운다 (다시 누르면 닫힘)
function openNationDateSettings() { isDatePanelOpen() ? closeDatePanel() : openDatePanel(); }
function openDatePanel() {
    const ov = document.getElementById('datePanelLayer');
    const panel = document.getElementById('datePanel');
    if(!ov || !panel) return;
    if(typeof closeSavePanel === 'function') closeSavePanel();
    ov.style.display = '';
    const btn = document.getElementById('dispDateSettingsBtn');
    const r = btn && btn.offsetParent !== null ? btn.getBoundingClientRect() : null;
    if(r && r.width) {
        panel.style.top = Math.round(r.bottom + 6) + 'px';
        panel.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + 'px';
    } else { panel.style.top = ''; panel.style.right = ''; }
    btn?.classList.add('active');
    panel.querySelector('.save-panel-close')?.focus({ preventScroll: true });
}
function closeDatePanel() {
    const ov = document.getElementById('datePanelLayer');
    if(ov) ov.style.display = 'none';
    document.getElementById('dispDateSettingsBtn')?.classList.remove('active');
}
function isDatePanelOpen() {
    const ov = document.getElementById('datePanelLayer');
    return !!ov && ov.style.display !== 'none';
}
