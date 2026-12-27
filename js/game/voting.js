// ===== 표결 연출 =====
// 좌석 · 당론으로 찍는 찬성 · 반대 · 기권은 "예정"(voteState)이다. 표결 버튼을 누르면 의원들이 무작위 타이밍으로
// 한 명씩 투표하고(voteCast — 집계도 0부터 올라감), 다 끝나면 찬성 · 반대 · 기권 순으로 자리를 다시 모은 뒤
// 결과를 확정한다(finalizeChamberVote). 버튼을 한 번 더 누르면 건너뛴다.
viewState.voteCast = { house: null, senate: null, third: null };      // 투표 중일 때만 Set(이미 투표한 좌석)
viewState.voteAnim = { house: null, senate: null, third: null };      // 진행 중인 연출 { skip }
viewState.voteSortView = { house: null, senate: null, third: null };  // 정렬된 결과 화면 { entries, t }
function voteCanvasId(ch) { return ch === 'senate' ? 'senateCanvas' : ch === 'third' ? 'thirdCanvas' : 'houseCanvas'; }
function onVoteSubTab() { return viewState.currentMainTab === 'law' && viewState.currentSubTab.law === 'vote'; }
function anyVoteAnimRunning() { return !!(viewState.voteAnim.house || viewState.voteAnim.senate || viewState.voteAnim.third); }
// 좌석 하나의 표결 모습 — fill: 칠할 표결 색, ring: 안쪽 링 색(없으면 정당 색)
// 예정 표는 예전처럼 표결 색 + 정당 색 링, 투표 연출 중 · 결과 화면은 정당과 상관없이 표결 색 + 조금 진한 같은 계열 링
// 투표 중 아직 표를 안 던진 좌석은 공석과 같은 색(blank)
const VOTE_BLANK_FILL = '#222', VOTE_BLANK_STROKE = '#333';
function seatVoteLook(chamber, i, d) {
    const planned = d && d.partyStatus === 'banned' ? 'none' : ((simState.voteState[chamber] || {})[i] || 'none');
    const cast = viewState.voteCast[chamber];
    if(cast) return cast.has(i) ? { fill: getVoteColor(planned), ring: voteRingColor(planned) } : { fill: VOTE_BLANK_FILL, ring: null, blank: true };
    return { fill: getVoteColor(planned), ring: null };
}
// 표결 연출 — 'new': 예정 표 · 무작위 타이밍 투표(개편), 'classic': 좌석에 바로 표를 찍고 확정(기존). 설정 › 화면, 이 브라우저(앱)에 저장
function voteStyleNew() { return HemiPlay.get('vote') !== 'classic'; }
// 표결 화면 글자를 지금 방식에 맞춤
function applyVoteStyleLabels() {
    const isNew = voteStyleNew();
    const set = (sel, txt) => { const el = document.querySelector(sel); if(el) el.innerHTML = txt; };
    set('#voteModePanel .vote-panel-title', `<span class="tno-prompt">&gt; </span>${isNew ? i18n('sim.contentVote.6') : i18n('sim.vote.1')}`);
    set('#voteModeHint', isNew
        ? i18n('sim.contentVote.15')
        : i18n('sim.vote.2'));
    set('#partyBulkPanel .vote-panel-title', `<span class="tno-prompt">&gt; </span>${isNew ? i18n('sim.contentVote.19') : i18n('sim.vote.3')}`);
    const bh = document.getElementById('partyBulkHint');
    if(bh) bh.style.display = isNew ? '' : 'none';
    try { setVoteMode(viewState.currentVoteMode); updateConfirmButtons(); updateVoteResults(); } catch(e) { /* 화면 준비 전 */ }
}
document.addEventListener('DOMContentLoaded', applyVoteStyleLabels);
HemiPlay.listen(id => { if(id === 'vote') applyVoteStyleLabels(); else if(id === 'count') syncElecSeatFillUI(); });
function voteRingColor(v) {
    if(v === 'yea') return '#00b863';
    if(v === 'nay') return '#c8102e';
    if(v === 'abs') return '#5c5c5c';
    return null;
}
function clearVoteSortView(chamber) {
    const chs = chamber ? [chamber] : ['house', 'senate', 'third'];
    let had = false;
    chs.forEach(ch => { if(viewState.voteSortView[ch]) { viewState.voteSortView[ch] = null; had = true; } });
    if(had) redrawAll();
}
// 투표를 마친 뒤: 찬성 → 반대 → 기권 → 불참 순으로 자리를 다시 모은다 (좌석은 왼쪽부터 각도순)
function buildVoteSortEntries(chamber) {
    const dots = localState.dotCache[chamber] || [];
    const rank = { yea: 0, nay: 1, abs: 2, none: 3 };
    const list = dots.map((d, i) => {
        const v = (isVacantSeat(d) || d.partyStatus === 'banned') ? 'none' : ((simState.voteState[chamber] || {})[i] || 'none');
        return { from: i, vote: rank[v] != null ? v : 'none', color: d.color };
    });
    const sorted = list.slice().sort((a, b) => rank[a.vote] - rank[b.vote] || a.from - b.from);
    sorted.forEach((en, j) => { en.to = j; });
    return list;
}
function drawVoteSortView(cvsId, chamber) {
    const sv = viewState.voteSortView[chamber];
    const dots = localState.dotCache[chamber];
    const cvs = document.getElementById(cvsId);
    if(!sv || !dots?.length || !cvs) return;
    const dpr = renderDpr();
    const ctx = cvs.getContext('2d');
    const W = cvs.width / dpr, H = cvs.height / dpr;
    ctx.clearRect(0, 0, W, H);
    const t = Math.max(0, Math.min(1, sv.t));
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    sv.entries.forEach(en => {
        const a = dots[en.from], b = dots[en.to];
        if(!a || !b) return;
        const x = a.x + (b.x - a.x) * e, y = a.y + (b.y - a.y) * e;
        const r = a.r * 0.85;
        const vc = getVoteColor(en.vote);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = vc || VOTE_BLANK_FILL;
        ctx.fill();
        if(vc) { ctx.strokeStyle = voteRingColor(en.vote); ctx.lineWidth = 2.5; }
        else { ctx.strokeStyle = VOTE_BLANK_STROKE; ctx.lineWidth = 1; }
        ctx.stroke();
    });
    drawChamberCenter(ctx, dots[0].cx ?? W / 2, dots[0].cy ?? H - 40, dots.length, chamber, cvsId, W);
}
function voteAnimDuration(n) { return Math.max(1800, Math.min(5200, 1400 + n * 9)); }
const voteWait = ms => new Promise(r => setTimeout(r, ms));
function animateFrames(ms, anim, onFrame) {
    return new Promise(resolve => {
        const start = performance.now();
        const tick = now => {
            const el = anim.skip ? ms : Math.min(ms, now - start);
            onFrame(el);
            if(el >= ms) resolve(); else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
}

// 표결 확정 버튼 — 투표 연출을 돌린 뒤 결과를 확정한다 (연출 중에 다시 누르면 건너뛰기)
async function confirmChamberVote(chamber) {
    if(viewState.voteAnim[chamber]) { viewState.voteAnim[chamber].skip = true; return; }
    if(!voteStyleNew()) { finalizeChamberVote(chamber); return; } // 기존 방식: 바로 확정
    if(!chamberVotePrecheck(chamber)) return;
    const targetBill = simState.bills.find(b=>b.id===simState.activeBillId);
    clearVoteSortView(chamber);
    const cvsId = voteCanvasId(chamber);
    const dots = localState.dotCache[chamber] || [];
    const voters = [];
    dots.forEach((d, i) => {
        if(isVacantSeat(d) || d.partyStatus === 'banned') return;
        const v = simState.voteState[chamber][i];
        if(v === 'yea' || v === 'nay' || v === 'abs') voters.push(i);
    });
    const anim = viewState.voteAnim[chamber] = { skip: false };
    viewState.voteCast[chamber] = new Set();
    updateConfirmButtons();
    try {
        // 1) 무작위 타이밍으로 한 명씩 투표 — 초반에 몰렸다가 끝으로 갈수록 드문드문
        const total = voteAnimDuration(voters.length);
        const times = voters.map(i => ({ i, t: Math.pow(Math.random(), 1.35) * total })).sort((a, b) => a.t - b.t);
        let k = 0;
        await animateFrames(total, anim, el => {
            let changed = false;
            while(k < times.length && times[k].t <= el) { viewState.voteCast[chamber].add(times[k++].i); changed = true; }
            if(changed || el >= total) { redrawChamber(cvsId, chamber); updateVoteResults(); }
        });
        viewState.voteCast[chamber] = null;
        if(!anim.skip) await voteWait(450);
        // 2) 찬성 · 반대 · 기권 순으로 자리 모으기
        viewState.voteSortView[chamber] = { entries: buildVoteSortEntries(chamber), t: 0 };
        await animateFrames(750, anim, el => { viewState.voteSortView[chamber].t = el / 750; redrawChamber(cvsId, chamber); });
    } finally {
        viewState.voteCast[chamber] = null;
        viewState.voteAnim[chamber] = null;
    }
    // 3) 결과 확정 — 모은 자리는 예정을 바꾸거나 법안을 바꿀 때까지 그대로
    const bill = simState.bills.find(b => b.id === simState.activeBillId);
    if(bill !== targetBill) { clearVoteSortView(chamber); updateConfirmButtons(); return; }
    finalizeChamberVote(chamber);
    const status = bill ? bill[chamber + 'Status'] : null;
    if(status !== 'pass' && status !== 'fail') clearVoteSortView(chamber);
    updateConfirmButtons();
}

// 표결을 시작할 수 있는지 (법안 선택 · 원 순서) — 안 되면 알림을 띄우고 false
function chamberVotePrecheck(chamber) {
    if(!simState.activeBillId) { showCustomAlert(i18n('sim.core.70')); return false; }
    const bill = simState.bills.find(b=>b.id===simState.activeBillId);
    if(!bill) return false;
    const reason = HemiElection.legislation.blocked(bill, chamber, thrActiveChambers());
    if(!reason) return true;
    if(reason === 'waiting' || reason === 'failed') {
        const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
        const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
        const prevName = hasSenateChamber() ? sName : hName;
        const key = chamber === 'senate' ? (reason === 'waiting' ? 'sim.vote.4' : 'sim.vote.5')
            : (reason === 'waiting' ? 'sim.vote.6' : 'sim.vote.7');
        showCustomAlert(i18n(key, { hName, sName, prevName }));
    }
    return false;
}

function finalizeChamberVote(chamber) {
    if(!chamberVotePrecheck(chamber)) return;
    const bill = simState.bills.find(b=>b.id===simState.activeBillId);
    const law = HemiElection.legislation;
    const counts = law.chamberCount(localState.dotCache[chamber], simState.voteState[chamber]);
    gameSession.send({type:'vote.finish', id:bill.id, chamber, active:thrActiveChambers(),
        counts, date:formatNationDate(), at:new Date().toISOString()});

    renderBillList();
    renderArchiveList();
    syncBillSelect();
    updateVoteResults();
    updateConfirmButtons();

    redrawAll();
    renderBulkPartyList();
}

// 확정 버튼 잠금/해제 상태 갱신
function updateConfirmButtons() {
    const isBi = hasSenateChamber();
    const isTri = hasThirdChamber();
    const bill = simState.activeBillId ? simState.bills.find(b=>b.id===simState.activeBillId) : null;
    const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
    const tName = document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7');

    const hBtn = document.getElementById('hConfirmBtn');
    const sBtn = document.getElementById('sConfirmBtn');
    const tBtn = document.getElementById('tConfirmBtn');
    if(!hBtn || !sBtn) return;

    const hDone = bill && bill.houseStatus !== 'pending';
    hBtn.disabled = !!hDone;
    hBtn.style.opacity = hDone ? '0.35' : '1';
    hBtn.style.cursor = hDone ? 'not-allowed' : 'pointer';
    hBtn.textContent = hDone
        ? (bill.houseStatus === 'pass' ? i18n('sim.vote.9', { hName }) : i18n('sim.vote.10', { hName }))
        : `▶ ${hName} ${voteStyleNew() ? i18n('sim.vote.11') : i18n('sim.vote.12')}`;

    if(isBi) {
        const hPassed = bill && bill.houseStatus === 'pass';
        const sDone   = bill && bill.senateStatus !== 'pending' && bill.senateStatus !== 'skip';
        const sSkip   = bill && bill.senateStatus === 'skip';

        sBtn.disabled = !hPassed || sDone || sSkip;
        sBtn.style.opacity = (!hPassed || sDone || sSkip) ? '0.35' : '1';
        sBtn.style.cursor = (!hPassed || sDone || sSkip) ? 'not-allowed' : 'pointer';

        if(sSkip)         sBtn.textContent = i18n('sim.vote.13', { hName, sName });
        else if(sDone)    sBtn.textContent = bill.senateStatus === 'pass' ? i18n('sim.vote.14', { sName }) : i18n('sim.vote.15', { sName });
        else if(!hPassed) sBtn.textContent = i18n('sim.vote.16', { hName });
        else              sBtn.textContent = `▶ ${sName} ${voteStyleNew() ? i18n('sim.vote.11') : i18n('sim.vote.12')}`;
    }

    if(isTri && tBtn) {
        const prevStatus = isBi ? bill?.senateStatus : bill?.houseStatus;
        const prevName   = isBi ? sName : hName;
        const prevPassed = bill && prevStatus === 'pass';
        const tDone      = bill && bill.thirdStatus !== 'pending' && bill.thirdStatus !== 'skip';
        const tSkip      = bill && bill.thirdStatus === 'skip';

        tBtn.disabled = !prevPassed || tDone || tSkip;
        tBtn.style.opacity = (!prevPassed || tDone || tSkip) ? '0.35' : '1';
        tBtn.style.cursor = (!prevPassed || tDone || tSkip) ? 'not-allowed' : 'pointer';

        if(tSkip)         tBtn.textContent = i18n('sim.vote.17', { prevName, tName });
        else if(tDone)    tBtn.textContent = bill.thirdStatus === 'pass' ? i18n('sim.vote.18', { tName }) : i18n('sim.vote.19', { tName });
        else if(!prevPassed) tBtn.textContent = i18n('sim.vote.20', { prevName });
        else              tBtn.textContent = `▶ ${tName} ${voteStyleNew() ? i18n('sim.vote.11') : i18n('sim.vote.12')}`;
    }
    // 투표 연출 중: 버튼은 건너뛰기
    [['house', hBtn], ['senate', sBtn], ['third', tBtn]].forEach(([ch, btn]) => {
        if(!btn || !viewState.voteAnim[ch]) return;
        btn.disabled = false; btn.style.opacity = '1'; btn.style.cursor = 'pointer';
        btn.textContent = i18n('sim.vote.21');
    });
}

function setVoteMode(mode) {
    viewState.currentVoteMode = mode;
    closeSeatInfoCard();
    const labels = voteStyleNew()
        ? { yea: i18n('sim.vote.22'), nay: i18n('sim.vote.23'), abs: i18n('sim.vote.24'), none: i18n('sim.vote.25'), info: i18n('sim.contentVote.14') }
        : { yea: i18n('sim.vote.26'), nay: i18n('sim.vote.27'), abs: i18n('sim.vote.28'), none: i18n('sim.vote.29'), info: i18n('sim.contentVote.14') };
    const colors  = { yea: '#00ff88', nay: '#ff2244', abs: '#888888', none: '#888', info: 'var(--tno-neon)' };
    const el = document.getElementById('currentModeLabel');
    el.textContent = labels[mode] || i18n('sim.contentVote.16');
    el.style.color = colors[mode] || '#888';
}

function clearAllVotes() {
    if(anyVoteAnimRunning()) return;
    clearVoteSortView();
    simState.voteState = { house: {}, senate: {}, third: {} };
    redrawAll();
    updateVoteResults();
    renderBulkPartyList();
}

// ===== BULK PARTY VOTE =====
// 체크된 의원실 목록 반환 (다중 선택)
function getBulkChambers() {
    const checked = Array.from(document.querySelectorAll('input[name="bulkChamber"]:checked')).map(el=>el.value);
    return checked.length > 0 ? checked : ['house'];
}
// 하위호환: 기준 의원실 하나(대표행 표시용)
function getBulkChamber() {
    return getBulkChambers()[0];
}
// 개별 체크박스 변경 시: 전체 체크 상태 동기화
function onBulkChamberChange() {
    const all = chamberList();
    const checked = getBulkChambers();
    const allChecked = all.every(c => checked.includes(c));
    const allBox = document.getElementById('bulkChamberAll');
    if(allBox) allBox.checked = allChecked;
    renderBulkPartyList();
}
// 전체 체크박스 변경 시: 모든 의원실 체크박스 동기화
function onBulkChamberAllChange(checked) {
    document.querySelectorAll('input[name="bulkChamber"]').forEach(el => {
        const wrap = el.closest('label');
        if(wrap && wrap.style.display === 'none') return; // 존재하지 않는 의원실은 건너뜀
        el.checked = checked;
    });
    renderBulkPartyList();
}

// 표결은 정당의 번호(id)로 — 이름이 비었거나 같거나 따옴표가 들어 있어도 그 정당만 (이름으로 불러도 된다)
function partyByRef(ref) { return simState.parties.find(p => String(p.id) === String(ref)) || simState.parties.find(p => p.name === ref) || null; }
function seatOfParty(d, party) { return !!party && (d.partyId != null ? String(d.partyId) === String(party.id) : d.partyName === party.name); }
function isVacantSeat(d) { return HemiElection.legislation.vacant(d); }
function applyPartyVote(ref, vote) {
    if(anyVoteAnimRunning()) return;
    clearVoteSortView();
    if(vote !== 'none' && isParliamentSuspended()) return;
    // 활동 금지된 정당은 표결에 참여할 수 없음
    const party = partyByRef(ref);
    if(!party || (vote !== 'none' && party.status==='banned')) return;
    const chambers = getBulkChambers();
    chambers.forEach(ch => {
        localState.dotCache[ch].forEach((d, i) => {
            if(seatOfParty(d, party)) {
                if(vote === 'none') delete simState.voteState[ch][i];
                else simState.voteState[ch][i] = vote;
            }
        });
    });
    redrawAll();
    updateVoteResults();
    renderBulkPartyList();
}

function getPartyDominantVote(ref) {
    const party = partyByRef(ref);
    // 체크된 의원실들을 합산해서 해당 당의 다수 투표 상태 반환
    const chambers = getBulkChambers();
    const counts = { yea: 0, nay: 0, abs: 0, none: 0 };
    chambers.forEach(ch => {
        localState.dotCache[ch].forEach((d, i) => {
            if(seatOfParty(d, party)) {
                const v = simState.voteState[ch][i] || 'none';
                counts[v]++;
            }
        });
    });
    const max = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
    return max[1] > 0 ? max[0] : 'none';
}

function renderBulkPartyList() {
    const container = document.getElementById('bulkPartyList');
    if(!container) return;
    const isBi = hasSenateChamber();
    const isTri = hasThirdChamber();

    const senateWrap = document.getElementById('bulkSenateRadioWrap');
    if(senateWrap) senateWrap.style.display = isBi ? '' : 'none';
    const thirdWrap = document.getElementById('bulkThirdRadioWrap');
    if(thirdWrap) thirdWrap.style.display = isTri ? '' : 'none';
    // 단원제: 일괄 투표 대상 선택 그룹 자체를 숨김 (선택할 게 없으므로)
    const bulkGroup = document.getElementById('bulkChamberSelectGroup');
    if(bulkGroup) bulkGroup.style.display = isBi ? '' : 'none';
    if(!isBi) {
        document.querySelector('input[name="bulkChamber"][value="house"]').checked = true;
        const senateChk = document.querySelector('input[name="bulkChamber"][value="senate"]');
        if(senateChk) senateChk.checked = false;
        const thirdChk = document.querySelector('input[name="bulkChamber"][value="third"]');
        if(thirdChk) thirdChk.checked = false;
        const allChk = document.getElementById('bulkChamberAll');
        if(allChk) allChk.checked = false;
    }

    const refCh = getBulkChamber();
    const seen = new Set();
    const partyOrder = [];
    localState.dotCache[refCh].forEach(d => {
        const key = d.partyId ?? d.partyName;
        if(!isVacantSeat(d) && !seen.has(key)) {
            seen.add(key);
            partyOrder.push(d);
        }
    });

    if(partyOrder.length === 0) {
        container.innerHTML = `<div style="color:#444;font-size:0.85rem;text-align:center;padding:8px;">${escapeHtmlText(i18n('sim.vote.30'))}</div>`;
        return;
    }

    container.innerHTML = '';
    partyOrder.forEach(d => {
        const party = simState.parties.find(p => seatOfParty(d, p));
        if(!party) return;
        const hasFactions = party?.factions?.length > 0;
        const dominant = getPartyDominantVote(party.id);
        const isBanned = party?.status === 'banned';
        const voteButtonsHtml = isBanned
            ? `<div class="bulk-vote-banned" title="${escapeHtmlText(i18n('sim.vote.31'))}">${escapeHtmlText(i18n('sim.vote.32'))}</div>`
            : `<button class="bulk-vote-btn yea ${dominant==='yea'?'active-yea':''}" onclick="applyPartyVote(this.closest('[data-pid]').dataset.pid,'yea')">${escapeHtmlText(i18n('sim.vote.33'))}</button>
                    <button class="bulk-vote-btn nay ${dominant==='nay'?'active-nay':''}" onclick="applyPartyVote(this.closest('[data-pid]').dataset.pid,'nay')">${escapeHtmlText(i18n('sim.vote.34'))}</button>
                    <button class="bulk-vote-btn abs ${dominant==='abs'?'active-abs':''}" onclick="applyPartyVote(this.closest('[data-pid]').dataset.pid,'abs')">${escapeHtmlText(i18n('sim.vote.35'))}</button>`;

        // 당 행
        const row = document.createElement('div');
        row.dataset.pid = party.id;
        row.className = 'bulk-party-row';
        row.style.cssText = hasFactions ? 'border-bottom:none;padding-bottom:2px;' : '';
        row.innerHTML = `
                    <div class="bulk-party-dot" style="background:${d.color};"></div>
                    <span class="bulk-party-name">${escapeHtmlText(party.name)}</span>
                    ${voteButtonsHtml}
                    <button data-ic class="bulk-vote-btn clr" onclick="applyPartyVote(this.closest('[data-pid]').dataset.pid,'none')">✕</button>
                `;
        container.appendChild(row);

        // 파벌 서브행
        if(hasFactions) {
            party.factions.forEach(f => {
                const fDominant = getFactionDominantVote(party, f, refCh);
                const fVoteButtonsHtml = isBanned
                    ? `<div class="bulk-vote-banned" title="${escapeHtmlText(i18n('sim.vote.31'))}">${escapeHtmlText(i18n('sim.vote.32'))}</div>`
                    : `<button class="bulk-vote-btn yea ${fDominant==='yea'?'active-yea':''}" onclick="applyFactionVote(this.closest('[data-pid]').dataset.pid,this.closest('[data-pid]').dataset.fid,'yea')">${escapeHtmlText(i18n('sim.vote.33'))}</button>
                            <button class="bulk-vote-btn nay ${fDominant==='nay'?'active-nay':''}" onclick="applyFactionVote(this.closest('[data-pid]').dataset.pid,this.closest('[data-pid]').dataset.fid,'nay')">${escapeHtmlText(i18n('sim.vote.34'))}</button>
                            <button class="bulk-vote-btn abs ${fDominant==='abs'?'active-abs':''}" onclick="applyFactionVote(this.closest('[data-pid]').dataset.pid,this.closest('[data-pid]').dataset.fid,'abs')">${escapeHtmlText(i18n('sim.vote.35'))}</button>`;
                const fRow = document.createElement('div');
                fRow.dataset.pid = party.id; fRow.dataset.fid = f.id;
                fRow.className = 'bulk-party-row';
                fRow.style.cssText = 'padding-left:18px;background:#080a0e;border-top:none;';
                fRow.innerHTML = `
                            <div class="bulk-party-dot" style="background:${f.color};width:7px;height:7px;"></div>
                            <span class="bulk-party-name" style="color:#888;font-size:0.82rem;" >${escapeHtmlText(f.name)}</span>
                            ${fVoteButtonsHtml}
                            <button data-ic class="bulk-vote-btn clr" onclick="applyFactionVote(this.closest('[data-pid]').dataset.pid,this.closest('[data-pid]').dataset.fid,'none')">✕</button>
                        `;
                container.appendChild(fRow);
            });
        }
    });
}

function getVoteColor(v) {
    if(v === 'yea') return '#00ff88';
    if(v === 'nay') return '#ff2244';
    if(v === 'abs') return '#888888';
    return null;
}

// 파벌의 지배적 투표 상태
function getFactionDominantVote(party, faction, chamber) {
    // 파벌 의석 수 파악: 해당 의원실 의석
    const seatKey = seatKeyFor(chamber);
    const fSeats = faction[seatKey] || 0;
    if(fSeats === 0) return 'none';
    // 파벌에 할당된 dot 인덱스를 찾아야 하는데, 현재는 dot에 파벌 정보가 없으므로
    // 당 전체 dot 중 파벌 비율만큼을 파벌 몫으로 간주해서 표결 상태를 산출
    // 단순화: 파벌 전용 voteState 키를 별도로 관리
    return simState.voteState[chamber]?.[factionVoteKey(party, faction.id)] || simState.voteState[chamber]?.[`__faction__${party.name}__${faction.id}`] || 'none'; // 뒤엣것은 예전 세이브의 이름 열쇠
}

function factionVoteKey(party, factionId) { return `__faction__${party.id}__${factionId}`; }
function applyFactionVote(ref, factionId, vote) {
    if(anyVoteAnimRunning()) return;
    clearVoteSortView();
    if(vote !== 'none' && isParliamentSuspended()) return;
    // 활동 금지된 정당은 표결에 참여할 수 없음
    const party = partyByRef(ref);
    if(!party || (vote !== 'none' && party.status==='banned')) return;
    const key = factionVoteKey(party, factionId);
    const chs = getBulkChambers();
    chs.forEach(ch => {
        if(!simState.voteState[ch]) simState.voteState[ch] = {};
        // 파벌 메타 키 저장
        delete simState.voteState[ch][`__faction__${party.name}__${factionId}`];
        if(vote === 'none') delete simState.voteState[ch][key];
        else simState.voteState[ch][key] = vote;

        // 실제 dot에 적용: 해당 당의 dot 중 파벌 의석 수만큼 앞에서부터 할당
        const faction = party.factions?.find(f => String(f.id) === String(factionId));
        if(!faction) return;

        const seatKey = seatKeyFor(ch);
        // 이 당의 모든 dot 인덱스 수집
        const dots = localState.dotCache[ch] || [];
        const partyDots = [];
        dots.forEach((d, i) => { if(seatOfParty(d, party)) partyDots.push(i); });

        // 파벌 순서: 파벌 목록에서 이 파벌 이전의 의석 합산 = offset
        let offset = 0;
        for(const f of (party.factions || [])) {
            if(String(f.id) === String(factionId)) break;
            offset += f[seatKey] || 0;
        }
        const fSeats = Math.min(faction[seatKey] || 0, partyDots.length - offset);
        for(let i = offset; i < offset + fSeats; i++) {
            if(i >= partyDots.length) break;
            const dotIdx = partyDots[i];
            if(vote === 'none') delete simState.voteState[ch][dotIdx];
            else simState.voteState[ch][dotIdx] = vote;
        }
    });
    simulate();
    renderBulkPartyList();
    updateConfirmButtons();
}

// ===== CANVAS CLICK HANDLER =====
// 표결 탭에서는 currentVoteMode로 "표결 입력" vs "정보 보기"를 선택하고,
// 그 외 탭에서는 항상 좌석 정보 카드를 띄운다 (투표 상태를 건드리지 않음).
function handleCanvasClick(e, chamber) {
    const cvs = e.target;
    const rect = cvs.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const scaleX = cvs.width / dpr / rect.width;
    const scaleY = cvs.height / dpr / rect.height;
    const mx = (e.clientX - rect.left) * scaleX;
    const my = (e.clientY - rect.top) * scaleY;

    const dots = localState.dotCache[chamber];
    let hit = -1;
    let minDist = Infinity;
    dots.forEach((d, i) => {
        const dist = Math.hypot(mx - d.x, my - d.y);
        if(dist <= d.r * 1.5 && dist < minDist) { minDist = dist; hit = i; }
    });

    if(hit === -1) return;

    const onVoteTab = viewState.currentMainTab === 'law' && viewState.currentSubTab.law === 'vote';
    if(!onVoteTab || viewState.currentVoteMode === 'info') {
        showSeatInfoCard(chamber, hit, e.clientX, e.clientY);
        return;
    }

    // 활동 금지된 정당의 좌석은 표결에 참여할 수 없으므로 클릭으로 표를 넣을 수 없음
    if(dots[hit].partyStatus === 'banned') {
        showSeatInfoCard(chamber, hit, e.clientX, e.clientY);
        return;
    }

    if(viewState.currentVoteMode !== 'none' && isParliamentSuspended()) return;
    if(viewState.voteAnim[chamber]) return; // 투표 중에는 예정을 바꿀 수 없음
    clearVoteSortView();

    const prev = simState.voteState[chamber][hit] || 'none';
    if(viewState.currentVoteMode === 'none') {
        // 초기화 모드: 해당 원만 리셋
        delete simState.voteState[chamber][hit];
    } else if(viewState.currentVoteMode === prev) {
        // 같은 모드 다시 클릭 → 초기화
        delete simState.voteState[chamber][hit];
    } else {
        simState.voteState[chamber][hit] = viewState.currentVoteMode;
    }

    redrawAll();
    updateVoteResults();
}
