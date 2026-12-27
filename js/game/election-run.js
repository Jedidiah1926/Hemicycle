async function elecRun(isRerun) {
    if(viewState.elecRunning) return;

    // 지지율은 입력칸 oninput에서 elecStore[해당 의원실]에 실시간으로 이미 반영되어 있으므로
    // (다중 의원실 순차 개표 시 화면에는 다른 의원실 탭이 떠 있을 수 있어) 여기서 DOM을 다시 읽지 않는다.

    const targets = getElecTargets();
    const hName = document.getElementById('houseNameInput')?.value||i18n('sim.contentSettings.5');
    const sName = document.getElementById('senateNameInput')?.value||i18n('sim.contentSettings.6');
    const tName = document.getElementById('thirdNameInput')?.value||i18n('sim.contentSettings.7');
    const elecTitle = document.getElementById('elecTitle')?.value.trim() || i18n('sim.district.105');
    const elecYear  = document.getElementById('elecYear')?.value.trim() || nationYearAuto() || '?'; // 비우면 지금 게임 연도
    const elecMode  = getElecMode(); // 'proportional' | 'district'(지역구만) | 'mixed'(지역구+비례)
    const isByElection = document.getElementById('elecModeByElection')?.checked ?? false;

    // 여러 의원실 선택 시: 순차적으로 하원→상원→삼원 순서로 실행
    if(targets.length > 1) {
        const order = chamberList().filter(c => targets.includes(c));
        // 원래 체크 상태 기억
        const prevChecked = {};
        document.querySelectorAll('input[name="elecTarget"]').forEach(el => prevChecked[el.value] = el.checked);
        for(let i=0; i<order.length; i++) {
            document.querySelectorAll('input[name="elecTarget"]').forEach(el => { el.checked = (el.value === order[i]); });
            await elecRun(false);
            if(!viewState.elecRunning && i < order.length-1) {
                await new Promise(r=>setTimeout(r,600));
            } else if(viewState.elecRunning) {
                break; // 도중 취소/에러 시 중단
            }
        }
        // 원래 체크 상태 복원
        document.querySelectorAll('input[name="elecTarget"]').forEach(el => { el.checked = prevChecked[el.value]; });
        onElecTargetChange();
        return;
    }

    const chamber = targets[0]; // 'house' | 'senate' | 'third'
    const chamberName = chamber==='senate'?sName:chamber==='third'?tName:hName;
    const totalSeats = parseInt(document.getElementById(chamber==='senate'?'senateTotal':chamber==='third'?'thirdTotal':'houseTotal').value)||0;
    if(totalSeats<=0) { showCustomAlert(i18n('sim.district.134')); return; }

    // 보궐선거: 궐석 처리된 지역구만 대상으로 재선거
    if(isByElection) {
        const vacantKeys = Object.keys(simState.districtMembers[chamber]).filter(k => simState.districtMembers[chamber][k]?.vacant);
        if(vacantKeys.length === 0) {
            showCustomAlert(i18n('sim.district.135'));
            return;
        }
        await elecRunByElection(chamber, vacantKeys, chamberName);
        return;
    }

    // 모드별 의석 분리
    const activeDistrictCount = districtActiveSeatCount(chamber);
    let districtSeats, propSeats;
    if(elecMode === 'district') {
        // 지역구만: 비례 없이 지역구 수만큼만 채움 (전체 의석과 다를 수 있음)
        districtSeats = Math.min(activeDistrictCount, totalSeats);
        propSeats = 0;
    } else if(elecMode === 'mixed') {
        districtSeats = Math.min(activeDistrictCount, totalSeats);
        propSeats = Math.max(0, totalSeats - districtSeats - regionReservedSeats(chamber)); // 권역 선거구 의석은 직접 지정분이라 비례에서 제외
    } else {
        districtSeats = 0;
        propSeats = Math.max(0, totalSeats - regionReservedSeats(chamber));
    }

    // 비례 의석이 있으면 지지율 검사 (활동 금지된 정당은 저장된 수치가 있어도 반영 대상에서 제외)
    // 권역형은 국가 단위 지지율(elecStore)이 아니라 권역별 득표 데이터로 배분하므로 별도로 검사
    const isRegionalList = getElectionSystem(chamber).listScope === 'regional';
    const chamberStore = simState.elecStore[chamber] || {};
    // 그 원에 참여하지 않는 정당(정당 카드에서 그 원 체크를 끈 원외 정당)은 지지율 입력 목록에 없으므로 개표에서도 빠진다 — 지역구 후보와 같은 기준
    const runsHere = p => partyRunsInChamber(p, chamber);
    // 비례 득표율을 따로 정했으면 비례 의석 · 봉쇄조항은 그 값으로 (지역구는 성향)
    const listVote = simState.elecListVote[chamber];
    const partyProb = simState.parties.reduce((s,p)=>s+(runsHere(p)?(listVote ? (Number(listVote[p.id])||0) : (chamberStore[p.id]?.prob||0)):0),0);
    if(propSeats > 0 && !isRegionalList && partyProb<=0) {
        showCustomAlert(listVote ? i18n('sim.district.136') : i18n('sim.district.137'));
        return;
    }
    if(propSeats > 0 && isRegionalList && !regionScopeHasVoteData(chamber)) {
        showCustomAlert(i18n('sim.district.138'));
        return;
    }
    // 지역구 모드인데 활성 지역구가 없으면 안내
    if((elecMode === 'district' || elecMode === 'mixed') && districtSeats === 0) {
        showCustomAlert(i18n('sim.district.139'));
        return;
    }

    viewState.elecRunning   = true;
    viewState.elecPaused    = false;
    viewState.elecSkipToEnd = false;

    const runBtn   = document.getElementById('elecRunBtn');
    const midCtrl  = document.getElementById('elecMidControls');
    const postBtns = document.getElementById('elecPostBtns');
    runBtn.style.background='#222'; runBtn.style.color='#888'; runBtn.textContent=i18n('sim.district.140'); runBtn.dataset.modernLabel=i18n('sim.district.141');
    if(midCtrl)  midCtrl.style.display='block';
    if(postBtns) postBtns.style.display='none';

    const speed = Math.round((101 - parseInt(document.getElementById('elecSpeed').value)) * 1.5);

    // ── 부정선거 시도 판정 — 이 원(chamber)을 대상으로 시도한 정당마다 발각 여부를 미리 굴려 두되,
    // 발각은 개표 시작과 동시에가 아니라 개표 도중(무작위 시점)에 드러난다. 그때까지는 조작된 표로 개표가 진행되고,
    // 발각되는 순간 개표를 멈추고 해당 정당은 활동 금지 → 조작 표를 무효로 하고 처음부터 다시 개표한다.
    // 발각되지 않으면 득표율 부풀리기/지역구 조작이 그대로 반영됨. 결과와 무관하게 시도는 이 개표 1회로 소진(초기화)됨.
    const fraudAttempts = [];
    simState.parties.forEach(p => {
        const fa = p.fraudAttempt;
        if(!fa || fa.chamber !== chamber) return;
        // 정권 상태에 따른 발각 확률 보정(1.6.9 — js/politics.js의 HemiFraudRegime)
        const chance = window.HemiFraudRegime ? window.HemiFraudRegime.catchChance(p, fa.catchChance ?? 0) : (fa.catchChance ?? 0);
        fraudAttempts.push({ p, fa, chance, caught: Math.random()*100 < chance });
        p.fraudAttempt = null;
    });
    let effChamberStore, fraudRiggedByKey; // fraudRiggedByKey: { districtKey: partyId }
    const applyFraud = () => {
        effChamberStore = JSON.parse(JSON.stringify(chamberStore));
        fraudRiggedByKey = {};
        fraudAttempts.forEach(x => {
            const { p, fa } = x;
            if(x.voided || p.status === 'banned') return; // 발각된 조작은 무효 (활동 금지되지 않은 정당도)
            if(!effChamberStore[p.id]) effChamberStore[p.id] = { prob: 0, err: 0 };
            effChamberStore[p.id].prob = (effChamberStore[p.id].prob || 0) + (fa.boostPct || 0);
            (fa.riggedDistricts || []).forEach(key => { fraudRiggedByKey[key] = p.id; });
        });
    };
    applyFraud();
    const caughtFraud = fraudAttempts.filter(x => x.caught);

    let droppedDistrictKeys = []; // 전체 의석 상한으로 당선을 무효로 한 지역구 (반영할 때 당선자를 비운다)
    const computeOutcome = () => {
        // ── 오차 적용 후 각 당 지지율 계산 (활동 금지된 정당은 저장된 지지율과 무관하게 가중치 0) ──
        const partyWeighted = simState.parties.map(p => {
            const st = effChamberStore[p.id]||{prob:0,err:0};
            // 비례 득표율을 따로 정했으면 그 값에 부정선거 득표 부풀리기만 더한다
            const prob = listVote ? (Number(listVote[p.id])||0) + ((st.prob||0) - (chamberStore[p.id]?.prob||0)) : st.prob;
            const w  = !runsHere(p) ? 0 : Math.max(0, prob + (Math.random()*2-1)*(st.err||0));
            return { id:p.id, w, origProb: prob };
        });

        // ── 무당파 계산 ───────────────────────
        const swingSt   = chamberStore['__swing__']||{prob:0,err:0};
        const swingRaw  = Math.max(0, swingSt.prob + (Math.random()*2-1)*(swingSt.err||0));

        // ── 무당파 분배 알고리즘 ──────────────
        // A/B 비율 랜덤 결정 (매 선거마다 다름)
        const ratioA = Math.random(); // 0~1 사이 랜덤 (그룹A 비율)
        const ratioB = 1 - ratioA;
        const swingA = swingRaw * ratioA; // 완전 랜덤 그룹
        const swingB = swingRaw * ratioB; // 지지율×친화도 그룹

        // 무소속은 "무소속 포함하기"를 켰을 때만 무당파 표를 받는다 (끄면 지지율 0인 무소속이 무작위 몫으로 당선되던 문제 방지)
        const swingTakes = p => runsHere(p) && (p.ideologyId !== IND_IDEOLOGY_ID || !!swingSt.includeInd);
        // 그룹A: 각 당에 균등 랜덤 분배 (난수 비중) — 활동 금지된 정당은 무당파 배분도 받지 않음
        const randWeights = simState.parties.map(p => swingTakes(p) ? Math.random() : 0);
        const randTotal   = randWeights.reduce((a,b)=>a+b,0);

        // 그룹B: 각 당의 (지지율 × 친화도 계수) 비중으로 분배
        // 친화도 계수: 0.5~1.5 사이 랜덤 (매 선거 당마다 다름)
        const affinities = simState.parties.map(() => 0.5 + Math.random());
        const bWeights   = partyWeighted.map((p,i) => swingTakes(simState.parties[i]) ? Math.max(0, p.w) * affinities[i] : 0);
        const bTotal     = bWeights.reduce((a,b)=>a+b,0);

        // 각 당에 무당파 배분량 합산
        const swingBonus = simState.parties.map((p,i) => {
            const fromA = randTotal  > 0 ? swingA * (randWeights[i] / randTotal) : 0;
            const fromB = bTotal     > 0 ? swingB * (bWeights[i]    / bTotal)    : 0;
            return fromA + fromB;
        });

        // ── 최종 가중치 (정당 지지율 + 무당파 배분) ──
        const weighted = partyWeighted.map((p,i) => ({
            id: p.id,
            w:  p.w + swingBonus[i],
            origProb: p.origProb,
        }));
        const wTotal = weighted.reduce((s,p)=>s+p.w,0);

        // ── 지역구 선거 결과 먼저 계산 (연동형/권역형 비례 배분에 지역구 당선 결과가 필요) ──
        const districtResults = districtSeats > 0 ? elecSimulateDistricts(chamber) : [];
        // 발각되지 않은 부정선거 시도의 지역구 개표 조작 반영 — 실제 결과와 무관하게 지정된 정당으로 덮어씀
        if(Object.keys(fraudRiggedByKey).length > 0) {
            districtResults.forEach(d => { if(fraudRiggedByKey[d.key]) d.partyId = fraudRiggedByKey[d.key]; });
        }

        // ── 비례 의석 배분 (전국형/권역형 × 병립~연동 절충, 원별 설정) ────
        const listSeatMap = allocateListSeats(chamber, weighted, districtResults, propSeats, totalSeats);
        const districtWinCounts = {};
        districtResults.forEach(({partyId}) => { districtWinCounts[partyId] = (districtWinCounts[partyId]||0) + 1; });
        const seatMap = weighted.map(p => ({
            id: p.id,
            n: (districtWinCounts[p.id]||0) + (listSeatMap[p.id]||0),
            origProb: p.origProb,
        }));
        // 전체 의석 상한 (원별 설정 capTotal) — 지역구가 전체 의석보다 많거나 권역 선거구 의석까지 더해 넘치면,
        // 각 정당 의석을 지금 결과의 비율대로 줄여 (전체 의석 − 권역 선거구 지정 의석)에 맞춘다.
        // 줄어든 정당은 비례 의석부터 빼고, 그래도 넘치면 그 정당의 지역구 당선 몇 곳을 무작위로 무효(당선자 없음)로 한다
        droppedDistrictKeys = [];
        if(getElectionSystem(chamber).capTotal) {
            const regionFixed = Object.values(regionSeatTotalsByParty(chamber)).reduce((a, n) => a + (n || 0), 0);
            const budget = Math.max(0, totalSeats - regionFixed);
            const cur = seatMap.reduce((a, x) => a + x.n, 0);
            if(cur > budget) {
                const capped = largestRemainderAlloc(seatMap.map(x => ({ id: x.id, w: x.n })), budget);
                seatMap.forEach(x => {
                    const n = capped[x.id] || 0;
                    const d = districtWinCounts[x.id] || 0;
                    const keepD = Math.min(d, n);
                    if(keepD < d) {
                        const mine = districtResults.map((r, i) => r && r.partyId === x.id ? i : -1).filter(i => i >= 0);
                        for(let i = mine.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mine[i], mine[j]] = [mine[j], mine[i]]; }
                        mine.slice(0, d - keepD).forEach(i => { droppedDistrictKeys.push(districtResults[i].key); districtResults[i] = null; });
                        districtWinCounts[x.id] = keepD;
                    }
                    listSeatMap[x.id] = n - keepD;
                    x.n = n;
                });
                for(let i = districtResults.length - 1; i >= 0; i--) if(!districtResults[i]) districtResults.splice(i, 1);
            }
        }

        // 지역구 개표 순서 셔플 (연출용)
        for(let i=districtResults.length-1; i>0; i--) {
            const j = Math.floor(Math.random()*(i+1));
            [districtResults[i], districtResults[j]] = [districtResults[j], districtResults[i]];
        }
        // ── 비례 풀 생성 + 셔플 ─────────────────
        const pool=[];
        weighted.forEach(p => { const n = listSeatMap[p.id]||0; for(let i=0;i<n;i++) pool.push(p.id); });
        for(let i=pool.length-1;i>0;i--){
            const j=Math.floor(Math.random()*(i+1));
            [pool[i],pool[j]]=[pool[j],pool[i]];
        }
        const thresholdOut = [...listThresholdOut(chamber, weighted, districtResults)];
        return { weighted, wTotal, districtResults, listSeatMap, seatMap, pool, thresholdOut };
    };
    let { weighted, wTotal, districtResults, listSeatMap, seatMap, pool, thresholdOut } = computeOutcome();
    // wTotal(지지율+무당파 가중치)은 비례 의석 배분에만 쓰이므로, 비례 의석이 0석인
    // 지역구 전용 개표에서는 지지율을 하나도 입력하지 않았어도 막을 이유가 없음
    // (이 조건 없이 막으면 지역구만 개표할 때 안내 문구 하나 없이 조용히 실패한 것처럼 보임)
    if(propSeats > 0 && !isRegionalList && wTotal<=0) {
        viewState.elecRunning=false;
        runBtn.style.background='var(--tno-neon)'; runBtn.style.color='#000'; runBtn.textContent=i18n('sim.contentElecPresidential.8'); runBtn.dataset.modernLabel=i18n('sim.district.142');
        showCustomAlert(i18n('sim.district.137'));
        return;
    }

    const seatKey = seatKeyFor(chamber);

    // ── 결과 저장 (반영/재개표용) ───────
    // prevSeatMap: 개표로 이 원의 실제 의석(party[seatKey])이 리셋되기 직전의 스냅샷 —
    // 선거 결과 화면에서 "직전 대비 의석 변동"을 계산하는 기준이 된다
    const prevSeatMap = simState.parties.map(p => ({ id: p.id, n: p[inKeyFor(chamber)] ? (p[seatKey]||0) : 0 })); // 원외 정당은 직전 의석 0
    const saveLastResult = () => {
        simState.elecLastResult = { chamber, isSenate: chamber==='senate', seatMap: seatMap.map(x=>({...x})), weighted, districtResults: [...districtResults], droppedDistrictKeys: [...droppedDistrictKeys], mode: elecMode, prevSeatMap, thresholdOut };
        simState.elecLastResults[chamber] = simState.elecLastResult;
    };
    saveLastResult();

    // 개표는 별도 집계(counts)에만 쌓는다 — 실제 의석(party[seatKey])은 "✔ 의회에 반영"을 누를 때만 바뀐다
    // (예전엔 개표가 실제 의석을 바로 바꿔서, 반영 전에도 의회가 바뀌고 재개표의 "직전 대비" 기준이 틀어졌다)
    let counts = {};

    // ── 선거 결과 탭으로 전환 (각 의원실별 독립된 탭) ──────
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    document.getElementById('dispTabElecResult'+suf).style.display='';
    document.getElementById('dispTabElecResult'+suf).querySelector('.disp-tab-label').textContent = i18n('sim.district.143', { chamberName });
    switchDispTab('elecResult'+suf);
    document.getElementById('elecResultTitle'+suf).innerText = i18n('sim.district.144', { elecTitle, elecYear, chamberName });
    document.getElementById('elecResultBar'+suf).style.width='0%';
    document.getElementById('elecProgressBar').style.width='0%';

    // 모드에 따라 view 자동 전환
    if(districtSeats > 0) elecSetView('district', chamber);
    else elecSetView('arc', chamber);

    await new Promise(r=>setTimeout(r,150));

    // 한 차례 개표 애니메이션 — detectAt(개표된 의석 수)에 이르면 부정선거 발각으로 중단하고 true를 돌려준다
    const runCount = async (detectAt) => {
        counts = {};
        simState.parties.forEach(p=>{ counts[p.id]=0; });
        const hit = n => detectAt != null && n >= detectAt;
        // ── 1단계: 지역구 개표 애니메이션 ─────
        if(districtSeats > 0 && simState.districtMapMode === 'svg' && simState.elecCountMode === 'manual') {
            // 선택 개표: 자동으로 순서를 섞어 넘기지 않고, 사용자가 결과 지도에서 지역구를 하나씩 클릭해 개표
            const pauseBtn = document.getElementById('elecPauseBtn');
            if(pauseBtn) pauseBtn.style.display = 'none'; // 자동 진행이 없으므로 일시정지는 의미가 없음
            const allDistrictKeys = [...new Set(districtResults.map(d => d.key))];
            const revealedKeys = new Set();
            let revealedSeats = 0, aborted = false;
            const revealOne = key => {
                if(aborted || revealedKeys.has(key)) return;
                revealedKeys.add(key);
                districtResults.filter(d => d.key === key).forEach(({ partyId }) => {
                    const p = simState.parties.find(x => x.id === partyId);
                    if(p) { counts[p.id]=(counts[p.id]||0)+1; revealedSeats++; }
                });
                elecDrawDistrictResultManualSvg(chamber, districtResults, revealedKeys, revealOne);
                const distName = simState.districtNames[chamber][key];
                document.getElementById('elecResultTitle'+suf).innerText = i18n('sim.district.145', { elecTitle, elecYear, chamberName, key: distName || key });
                const pct = (revealedSeats/totalSeats*100).toFixed(1)+'%';
                document.getElementById('elecProgressBar').style.width = pct;
                document.getElementById('elecResultBar'+suf).style.width = pct;
                const map = buildElecMap(chamber, totalSeats, counts);
                updateStats('elecResultStats'+suf, map, totalSeats);
                if(hit(revealedSeats)) aborted = true;
            };
            document.getElementById('elecResultTitle'+suf).innerText = i18n('sim.district.146', { elecTitle, elecYear, chamberName });
            elecDrawDistrictResultManualSvg(chamber, districtResults, revealedKeys, revealOne);
            while(revealedKeys.size < allDistrictKeys.length && !viewState.elecSkipToEnd && !aborted) {
                await new Promise(r=>setTimeout(r,100));
            }
            if(viewState.elecSkipToEnd) allDistrictKeys.forEach(k => revealOne(k)); // 즉시 완료 시 남은 지역구 일괄 개표
            if(pauseBtn) pauseBtn.style.display = ''; // 비례 단계는 다시 자동 애니메이션이므로 복원
            if(aborted) return true;
            if(propSeats > 0 && !viewState.elecSkipToEnd) {
                await new Promise(r=>setTimeout(r,300));
                elecSetView('arc', chamber);
                await new Promise(r=>setTimeout(r,200));
            }
            elecDrawDistrictResult(districtResults, districtResults.length, chamber);
        } else if(districtSeats > 0) {
            const districtSpeed = Math.max(speed, 20);
            for(let i = 0; i < districtResults.length; i++) {
                if(viewState.elecSkipToEnd) break;
                while(viewState.elecPaused && !viewState.elecSkipToEnd) await new Promise(r=>setTimeout(r,80));
                if(viewState.elecSkipToEnd) break;

                const { key, partyId } = districtResults[i];
                const p = simState.parties.find(x=>x.id===partyId);
                if(p){ counts[p.id]=(counts[p.id]||0)+1; }

                elecDrawDistrictResult(districtResults, i+1, chamber);

                const distName = simState.districtNames[chamber][key];
                document.getElementById('elecResultTitle'+suf).innerText = i18n('sim.district.145', { elecTitle, elecYear, chamberName, key: distName || key });

                const pct = ((i+1)/totalSeats*100).toFixed(1)+'%';
                document.getElementById('elecProgressBar').style.width = pct;
                document.getElementById('elecResultBar'+suf).style.width   = pct;

                if(i % Math.max(1, Math.floor(districtResults.length/30)) === 0 || i === districtResults.length-1 || hit(i+1)) {
                    const map = buildElecMap(chamber, totalSeats, counts);
                    updateStats('elecResultStats'+suf, map, totalSeats);
                }
                if(hit(i+1)) return true; // 부정선거 발각 — 개표 중단
                if(districtSpeed > 0) await new Promise(r=>setTimeout(r, districtSpeed));
            }
            // 지역구 끝나면 비례로 view 전환
            if(propSeats > 0 && !viewState.elecSkipToEnd) {
                await new Promise(r=>setTimeout(r,300));
                elecSetView('arc', chamber);
                await new Promise(r=>setTimeout(r,200));
            }
            // 지역구 최종 렌더
            elecDrawDistrictResult(districtResults, districtResults.length, chamber);
        }

        // ── 2단계: 비례 개표 애니메이션 ─────
        const drawEvery = Math.max(1, Math.floor(propSeats/100));
        // 무작위 자리 채우기: 최종 결과의 자리 배치를 먼저 정해 두고, 개표한 만큼 무작위 순서로 켠다
        let revealRank = null, finalSeatMap = null;
        if(HemiPlay.get('count') === 'random') {
            const finalCounts = { ...counts };
            pool.forEach(id => { finalCounts[id] = (finalCounts[id] || 0) + 1; });
            finalSeatMap = buildElecMap(chamber, totalSeats, finalCounts);
            const order = Array.from({ length: totalSeats }, (_, k) => k);
            for(let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
            revealRank = new Array(totalSeats);
            order.forEach((seat, r) => { revealRank[seat] = r; });
        }
        // 아직 개표 안 된 자리 — 빈 의석보다 흐리게 (라이트 · 다크 테마는 테두리 색)
        const unrevealed = { color: tc('#1a1f27', '--m-border'), partyName:'Vacant', factionName:null, ideology:'-', strokeColor: tc('#262c36', '--m-border'), isRuling:false, externalSupport:false };
        const seatFillMap = (map, counted) => revealRank ? finalSeatMap.map((m, k) => revealRank[k] < counted ? m : unrevealed) : map;
        const countedTitle = counted => revealRank
            ? i18n('sim.district.147', { elecTitle, elecYear, chamberName, totalSeats: (Math.min(counted, totalSeats) / totalSeats * 100).toFixed(1) })
            : null;
        if(revealRank && propSeats > 0 && !viewState.elecSkipToEnd) {
            drawChamber('elecCanvas'+suf, seatFillMap(null, districtResults.length), totalSeats, '_elec');
            document.getElementById('elecResultTitle'+suf).innerText = countedTitle(districtResults.length);
        }

        for(let i=0; i<pool.length; i++) {
            if(viewState.elecSkipToEnd) {
                for(let j=i; j<pool.length; j++) {
                    const pp=simState.parties.find(x=>x.id===pool[j]);
                    if(pp){ counts[pp.id]=(counts[pp.id]||0)+1; }
                }
                break;
            }
            while(viewState.elecPaused && !viewState.elecSkipToEnd) await new Promise(r=>setTimeout(r,80));
            if(viewState.elecSkipToEnd) {
                for(let j=i; j<pool.length; j++) {
                    const pp=simState.parties.find(x=>x.id===pool[j]);
                    if(pp){ counts[pp.id]=(counts[pp.id]||0)+1; }
                }
                break;
            }

            const p = simState.parties.find(x=>x.id===pool[i]);
            if(p){ counts[p.id]=(counts[p.id]||0)+1; }

            const pct = ((districtResults.length + i + 1)/totalSeats*100).toFixed(1)+'%';
            document.getElementById('elecProgressBar').style.width=pct;
            document.getElementById('elecResultBar'+suf).style.width=pct;

            const stop = hit(districtResults.length + i + 1);
            if(i%drawEvery===0 || i===pool.length-1 || stop) {
                const map = buildElecMap(chamber, totalSeats, counts);
                drawChamber('elecCanvas'+suf, seatFillMap(map, districtResults.length + i + 1), totalSeats, '_elec');
                updateStats('elecResultStats'+suf, map, totalSeats);
                if(revealRank) document.getElementById('elecResultTitle'+suf).innerText = countedTitle(districtResults.length + i + 1);
            }
            if(stop) return true; // 부정선거 발각 — 개표 중단

            if(speed>0) await new Promise(r=>setTimeout(r,speed));
        }
        return false;
    };

    // 발각될 시도가 있으면 전체 개표 의석의 15~85% 사이 무작위 시점에 발각
    const countTotal = districtResults.length + pool.length;
    const fraudDetectAt = caughtFraud.length > 0 ? Math.max(1, Math.round(countTotal * (0.15 + Math.random()*0.7))) : null;
    const fraudHit = await runCount(fraudDetectAt);
    if(caughtFraud.length > 0) {
        // 즉시 완료 등으로 발각 시점을 지나쳐 끝까지 개표했더라도, 결과 확정 전에 발각된다
        const pct = (Math.min(fraudHit ? fraudDetectAt : countTotal, totalSeats)/totalSeats*100).toFixed(0);
        document.getElementById('elecResultTitle'+suf).innerText = i18n('sim.district.148', { elecTitle, elecYear, chamberName, v: pct });
        // 발각된 정당은 활동 금지 — 정권 상태에 따라 다른 조치(1.6.9 — js/politics.js의 HemiFraudRegime.punish)
        const fates = caughtFraud.map(x => {
            x.voided = true;
            const r = window.HemiFraudRegime ? window.HemiFraudRegime.punish(x.p) : null;
            if(!r || r.ban) x.p.status = 'banned';
            return { p: x.p, text: r ? r.text : '' };
        });
        renderPartyInfoList();
        const names = caughtFraud.map(({ p }) => p.name).join(', ');
        const fateTxt = window.HemiFraudRegime ? fates.map(f => `${f.p.name}: ${f.text}`).join('\n') : i18n('sim.district.149', { names });
        await (window.HemiUI ? HemiUI.alert(i18n('sim.district.150', { names, v: pct, fateTxt })) : Promise.resolve(alert(i18n('sim.district.151', { names }))));
        applyFraud();
        ({ weighted, wTotal, districtResults, listSeatMap, seatMap, pool, thresholdOut } = computeOutcome());
        saveLastResult();
        document.getElementById('elecResultTitle'+suf).innerText = i18n('sim.district.152', { elecTitle, elecYear, chamberName });
        document.getElementById('elecResultBar'+suf).style.width='0%';
        document.getElementById('elecProgressBar').style.width='0%';
        if(districtSeats > 0) elecSetView('district', chamber);
        else elecSetView('arc', chamber);
        await new Promise(r=>setTimeout(r,300));
        await runCount(null);
    }

    // 최종 렌더
    document.getElementById('elecProgressBar').style.width='100%';
    document.getElementById('elecResultBar'+suf).style.width='100%';
    const finalMap = buildElecMap(chamber, totalSeats, counts);
    drawChamber('elecCanvas'+suf, finalMap, totalSeats, '_elec');
    updateStats('elecResultStats'+suf, finalMap, totalSeats);
    if(districtSeats > 0) elecDrawDistrictResult(districtResults, districtResults.length, chamber);

    // ── 개표 완료 ──────────────────────
    const thNames = thresholdOut.map(id => simState.parties.find(p => p.id === id)?.name).filter(Boolean);
    const thPct = parseFloat(getElectionSystem(chamber).threshold) || 0;
    document.getElementById('elecResultTitle'+suf).innerText = i18n('sim.district.153', { elecTitle, elecYear, chamberName })
        + (thNames.length ? (" " + i18n('sim.district.155', { thPct, thNames: thNames.length > 4 ? thNames.slice(0, 4).join(', ') + (" " + i18n('sim.district.154', { thNames: thNames.length - 4 })) : thNames.join(', ') })) : '');
    if(midCtrl)  midCtrl.style.display='none';
    if(postBtns) postBtns.style.display='block';

    // 기록 저장
    elecSaveRecord(elecTitle, elecYear, chamber, seatMap, weighted, districtResults);
    if(chamber === 'house' && !isByElection && !isRerun) autoAdvanceTermOnElection();
    // 부정선거 시도의 결과를 뒷세계 포털(js/fraudportal.js)의 거래 기록으로
    if(fraudAttempts.length && typeof window.HemiFraudOutcome === 'function') {
        try {
            window.HemiFraudOutcome({ title: elecTitle, year: elecYear, chamber, chamberName, date: typeof formatNationDate === 'function' ? formatNationDate() : '',
                ops: fraudAttempts.map(({ p, fa, chance, caught }) => ({ partyId: p.id, name: p.name, color: p.color, boostPct: fa.boostPct || 0, rigged: (fa.riggedDistricts || []).length, catchChance: chance ?? fa.catchChance ?? 0, caught })) });
        } catch(e) { /* 기록 실패는 무시 */ }
    }

    viewState.elecRunning=false;
    runBtn.style.background='var(--tno-neon)'; runBtn.style.color='#000'; runBtn.textContent=i18n('sim.contentElecPresidential.8'); runBtn.dataset.modernLabel=i18n('sim.district.142');
}

// counts: 개표 중 집계({ partyId: 석 }) — 주면 실제 의석 대신 이것으로 그린다
function buildElecMap(chamber, totalSeats, counts) {
    const hG = document.getElementById('chkGovHighlight').checked;
    const seatKey = seatKeyFor(chamber);
    const rulingCoal = simState.coalitions.find(c=>c.isRuling);
    let map=[];
    simState.parties.forEach(p=>{
        const cnt = counts ? (counts[p.id]||0) : p[seatKey];
        const coal = simState.coalitions.find(c=>c.members.includes(p.id));
        const isPartyRuling = p.isRuling;
        const isCoalRuling  = !isPartyRuling && (coal && coal.isRuling);
        const isGov = isPartyRuling || isCoalRuling;
        const isExtSupport = !isGov && rulingCoal && rulingCoal.externalSupporters?.includes(p.id);
        // 각외협력 정당은 (다른 연정 소속이더라도) 그 연정 카드가 아니라 각외협력 항목으로 별도 집계
        const effectiveCoal = (isExtSupport || (isPartyRuling && !(coal && coal.isRuling))) ? null : coal;
        let stroke = hG&&isGov ? govHl('var(--tno-gold)') : (effectiveCoal?effectiveCoal.color:null);
        let strokeDashed = false;
        if(isExtSupport && rulingCoal) { stroke = hG ? govHl('#ffd700') : rulingCoal.color; strokeDashed = true; }

        // 개표 결과에는 파벌 구분이 없다 (의회에 반영하면 파벌 의석은 다시 나눠야 함)
        const factions = counts ? [] : (p.factions||[]).filter(f=>(f[seatKey]||0)>0);
        if(factions.length > 0) {
            let placed = 0;
            factions.forEach(f => {
                const fc = factionSeatColor(p, f);
                const fKey = `${p.id}__${f.id}`;
                const fCoal = simState.coalitions.find(c=>c.members.includes(fKey));
                const fCoalRuling = !isPartyRuling && (fCoal && fCoal.isRuling);
                const fIsGov = isPartyRuling || fCoalRuling;
                const fEffCoal = (isPartyRuling && !(fCoal && fCoal.isRuling)) ? null : fCoal;
                const fStroke = hG&&fIsGov ? govHl('var(--tno-gold)') : (fEffCoal?fEffCoal.color:null);
                for(let k=0; k<(f[seatKey]||0); k++){
                    if(map.length>=totalSeats) break;
                    map.push({color:fc, partyName:p.name, factionName:f.name,
                        ideology:ideologyName(f.ideologyId)||ideologyName(p.ideologyId)||'?',
                        coalitionName:fEffCoal?.name, strokeColor:fStroke, isRuling:fIsGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
                }
                placed += f[seatKey]||0;
            });
            for(let k=placed; k<cnt; k++){
                if(map.length>=totalSeats) break;
                map.push({color:p.color, partyName:p.name, factionName:null,
                    ideology:ideologyName(p.ideologyId)||'?',
                    coalitionName:effectiveCoal?.name, strokeColor:stroke, strokeDashed, isRuling:isGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
            }
        } else {
            for(let k=0;k<cnt;k++){
                if(map.length>=totalSeats) break;
                map.push({color:p.color, partyName:p.name, factionName:null,
                    ideology:ideologyName(p.ideologyId)||'?',
                    coalitionName:effectiveCoal?.name, strokeColor:stroke, strokeDashed, isRuling:isGov, externalSupport:isExtSupport?(rulingCoal.externalSupportLabel||i18n('sim.auto.23')):false});
            }
        }
    });
    while(map.length<totalSeats) map.push({color:'#222',partyName:'Vacant',factionName:null,ideology:'-',strokeColor:'#333',isRuling:false,externalSupport:false});
    return map;
}
