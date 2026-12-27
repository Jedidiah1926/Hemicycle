// ===== VOTE RESULT UPDATER =====
function updateVoteResults() {
    const isBi = hasSenateChamber();
    const isTri = hasThirdChamber();
    const hTotal = parseInt(document.getElementById('houseTotal').value) || 300;
    const sTotal = parseInt(document.getElementById('senateTotal').value) || 100;
    const tTotalEl = document.getElementById('thirdTotal');
    const tTotal = tTotalEl ? (parseInt(tTotalEl.value) || 100) : 100;

    calcAndRenderResult('house', hTotal, 'h');
    if(isBi) calcAndRenderResult('senate', sTotal, 's');
    if(isTri) calcAndRenderResult('third', tTotal, 't');
}

function calcAndRenderResult(chamber, total, prefix) {
    const bill = simState.activeBillId ? simState.bills.find(b=>b.id===simState.activeBillId) : null;
    const statusKey = chamber+'Status'; // houseStatus / senateStatus / thirdStatus
    const voteKey = chamber+'Vote';     // houseVote / senateVote / thirdVote
    const isConfirmed = bill && bill[statusKey] && bill[statusKey] !== 'pending' && bill[statusKey] !== 'skip' && bill[voteKey];

    let yea, nay, abs, validSeats;
    if(isConfirmed) {
        // 이미 표결 확정된 법안: 확정 당시 얼려둔 수치를 그대로 사용 (이후 정당 구성이 바뀌어도 그래프 불변)
        yea = bill[voteKey].yea; nay = bill[voteKey].nay; abs = bill[voteKey].abs;
        validSeats = bill[voteKey].total ?? total; // 구버전 파일 호환: total 없으면 현재 값으로 대체
    } else {
        ({ yea, nay, abs, total: validSeats } = HemiElection.legislation.chamberCount(
            localState.dotCache[chamber], simState.voteState[chamber], viewState.voteCast[chamber]));
    }
    const none = validSeats - yea - nay - abs;
    const t = validSeats || 1;

    // 현재 법안의 가결 기준 적용 (확정된 표결이면 확정 당시 required도 함께 사용)
    const chTh = billThresholdFor(bill, chamber);
    const threshold = chTh.threshold;
    const required = isConfirmed ? (bill[voteKey].required ?? requiredSeatsFor(validSeats, threshold)) : requiredSeatsFor(validSeats, threshold);

    document.getElementById(prefix+'CntYea').textContent = yea;
    document.getElementById(prefix+'CntNay').textContent = nay;
    document.getElementById(prefix+'CntAbs').textContent = abs;
    document.getElementById(prefix+'CntNone').textContent = none;

    document.getElementById(prefix+'BarYea').style.width = (yea/t*100).toFixed(1)+'%';
    document.getElementById(prefix+'BarNay').style.width = (nay/t*100).toFixed(1)+'%';
    document.getElementById(prefix+'BarAbs').style.width = (abs/t*100).toFixed(1)+'%';
    document.getElementById(prefix+'BarNone').style.width = (none/t*100).toFixed(1)+'%';

    // 기준선 표시 마커 (표결 바에만)
    const barOuter = document.getElementById(prefix+'BarYea')?.parentElement;
    if(barOuter) {
        let marker = barOuter.querySelector('.threshold-marker');
        if(!marker) {
            marker = document.createElement('div');
            marker.className = 'threshold-marker';
            barOuter.appendChild(marker);
        }
        let labelEl = barOuter.querySelector('.threshold-label');
        if(!labelEl) {
            labelEl = document.createElement('div');
            labelEl.className = 'threshold-label';
            barOuter.appendChild(labelEl);
        }
        barOuter.style.position = 'relative';
        const pct = Math.min(threshold * 100, 100).toFixed(1);
        marker.style.cssText = `position:absolute; left:${pct}%; top:0; bottom:0; width:2px; background:var(--tno-gold); box-shadow:0 0 5px var(--tno-gold); z-index:2; pointer-events:none;`;
        const thLabel = getThresholdLabel(threshold, chTh.numer, chTh.denom);
        labelEl.style.cssText = `position:absolute; left:${pct}%; top:-18px; transform:translateX(-50%); font-size:0.75rem; color:var(--tno-gold); white-space:nowrap; pointer-events:none; font-family:'NeoDunggeunmo','VT323',monospace;`;
        labelEl.textContent = i18n('sim.result.1', { thLabel, required });
    }

    const thresholdLabels = { 0.5:i18n('sim.bill.7'), 0.667:'2/3', 0.75:'3/4', 1.0:i18n('sim.result.2') };
    const thLabel = getThresholdLabel(threshold, chTh.numer, chTh.denom);

    // 부가 정보 (찬성수/기준, 기준명, 부족석)
    const infoEl = document.getElementById(prefix+'VoteInfo');
    const isPlan = !isConfirmed && !viewState.voteCast[chamber] && voteStyleNew();
    const planTag = isPlan && (yea + nay + abs) > 0 ? (i18n('sim.result.3') + " ") : (viewState.voteCast[chamber] ? (i18n('sim.result.4') + " ") : '');
    if(infoEl) {
        if(yea + nay + abs === 0) {
            infoEl.textContent = i18n('sim.result.5', { thLabel, required });
        } else if(yea >= required) {
            infoEl.textContent = `${planTag}${yea} / ${required} (${thLabel})`;
        } else {
            infoEl.textContent = i18n('sim.result.6', { planTag, yea, required, thLabel, yea2: required - yea });
        }
    }

    // 판정문 (원래 형식)
    const vEl = document.getElementById(prefix+'Verdict');
    vEl.className = 'vote-verdict';
    const billTitle = simState.activeBillId ? (simState.bills.find(b=>b.id===simState.activeBillId)?.title || i18n('sim.result.7')) : i18n('sim.result.7');
    if(yea + nay + abs === 0) {
        vEl.textContent = i18n('sim.contentVote.27');
        vEl.classList.add('verdict-pending');
    } else if(viewState.voteCast[chamber]) {
        vEl.textContent = i18n('sim.result.8', { nay: yea + nay + abs });
        vEl.classList.add('verdict-pending');
    } else if(yea >= required) {
        vEl.textContent = isPlan ? i18n('sim.result.9', { billTitle }) : i18n('sim.result.10', { billTitle });
        vEl.classList.add('verdict-pass');
    } else {
        vEl.textContent = isPlan ? i18n('sim.result.11', { billTitle }) : i18n('sim.result.12', { billTitle });
        vEl.classList.add('verdict-fail');
    }
}
