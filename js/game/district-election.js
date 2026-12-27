// ─────────────────────────────────────────
// 지역구 선거 시뮬레이션
// ─────────────────────────────────────────
// 지역구 선거에 후보를 내는 정당 — 그 원에 참여하고 활동 금지가 아닌 정당 (끈 무소속 · 다른 원 전용 정당은 지역구도 가져가지 않음)
// 해산한 정당은 활동 금지 정당처럼 선거에 나오지 않는다 (예전엔 "*해산됨*"이 지지율대로 의석을 얻어 의회에 다시 들어왔다)
function partyRunsInChamber(p, chamber) {
    return !!p && !!p[inKeyFor(chamber)] && p.status !== 'banned' && p.status !== 'dissolved';
}
function elecSimulateDistricts(chamber) {
    localState.unionShareCache = {}; // 단일화 지지율 비례 분배는 이번 개표 동안 한 번만 계산
    try { return elecSimulateDistrictsRun(chamber); } finally { localState.unionShareCache = null; }
}
function elecSimulateDistrictsRun(chamber) {
    if(simState.districtMapMode === 'svg') return elecSimulateDistrictsSvg(chamber);
    // 각 지역구마다 1위 결정 (성향 + 노이즈)
    // 반환: [{ key, partyId }] — 셔플 가능한 형태
    const results = [];
    const districtKeys = Object.keys(simState.districtGrid[chamber] || {});
    districtKeys.forEach(key => {
        let bestParty = null, bestScore = -1;
        const { scores: unionSupport, withdrawn } = applyCandidateUnions(
            Object.fromEntries(simState.parties.map(p => [p.id, simState.tendencyData[p.id]?.[key] || 0])), 'district', { chamber, key });
        // 이 지역구에 성향을 정한 정당이 있으면, 성향이 0인 정당(예: 무소속)은 노이즈만으로 당선되지 않는다
        const anySupport = simState.parties.some(p => !withdrawn.has(String(p.id)) && partyRunsInChamber(p, chamber) && (unionSupport[p.id] || 0) > 0);
        simState.parties.forEach(p => {
            if(withdrawn.has(String(p.id)) || !partyRunsInChamber(p, chamber)) return;
            const support = unionSupport[p.id] || 0;
            if(anySupport && support <= 0) return;
            // 노이즈: ±15% 정도 랜덤
            const noise = districtNoiseRoll(); // 성향 + 변동(±districtNoise)
            const score = support + noise;
            if(score > bestScore) { bestScore = score; bestParty = p; }
        });
        if(bestParty && bestScore > 0) {
            results.push({ key, partyId: bestParty.id });
        } else {
            // 지지도 없으면 그 원에 나온 정당 중 랜덤
            const pool = simState.parties.filter(x => partyRunsInChamber(x, chamber));
            const p = pool[Math.floor(Math.random()*pool.length)] || simState.parties[0];
            results.push({ key, partyId: p.id });
        }
    });
    return results;
}

// 뉴 지역구(SVG): 지역구별로 배정된 원별 성향(%) + 노이즈를 "표"로 삼아, 그 지역구의 의석 수만큼
// 최대 잔여분 방식(비례 의석 배분과 동일한 방식)으로 정당들에 나눠 배분 — 의석이 여러 개인
// 지역구는 한 정당이 전부 가져가지 않고, 실제 개표처럼 지역구 안에서도 여러 정당이 나눠 가질 수 있음
function elecSimulateDistrictsSvg(chamber) {
    const results = [];
    Object.keys(simState.districtGrid[chamber] || {}).forEach(key => {
        const seatCount = simState.districtSeatCounts[key]?.[chamber] || 0;
        if(seatCount <= 0) return;
        // 후보 단일화: 이 지역구에서 성향이 가장 높은 참여 정당이 후보를 내고, 참여 정당의 성향을 합쳐 받는다
        const { scores: unionScores, withdrawn } = applyCandidateUnions(
            Object.fromEntries(simState.parties.map(p => [p.id, districtTendencyValue(key, chamber, p.id)])), 'district', { chamber, key });
        // 무당층 — 이번 개표에서 후보를 낸 정당들에 나눠 더한다
        const support = districtSpreadUndecided(unionScores,
            simState.parties.filter(p => !withdrawn.has(String(p.id)) && partyRunsInChamber(p, chamber)).map(p => p.id), districtUndecidedFor(key, chamber));
        // 이 지역구에 성향을 정한 정당이 있으면, 성향이 0인 정당은 노이즈(±15)만으로 표를 얻지 않는다 —
        // 예전엔 성향 0인 무소속도 노이즈로 표가 생겨, 의석이 여럿인 지역구에서 매번 무소속이 당선됐다
        const anySupport = simState.parties.some(p => !withdrawn.has(String(p.id)) && partyRunsInChamber(p, chamber) && (support[p.id] || 0) > 0);
        const scored = simState.parties.map(p => {
            if(withdrawn.has(String(p.id)) || !partyRunsInChamber(p, chamber)) return { id: p.id, score: 0 };
            const base = support[p.id] || 0;
            if(anySupport && base <= 0) return { id: p.id, score: 0 };
            const noise = districtNoiseRoll(); // 성향 + 변동(±districtNoise)
            return { id: p.id, score: Math.max(0, base + noise) };
        });
        const total = scored.reduce((s,p) => s + p.score, 0);
        if(total <= 0) {
            // 지지도 데이터가 전혀 없으면 무작위 한 정당이 그 지역구 의석을 모두 차지 (단일화로 후보를 내지 않은 정당 제외)
            // 성향을 정한 정당이 있는데 노이즈로 모두 0이 됐으면 그 정당들 중에서만 고른다
            const running = simState.parties.filter(x => !withdrawn.has(String(x.id)) && partyRunsInChamber(x, chamber) && (!anySupport || (support[x.id] || 0) > 0));
            const p = running[Math.floor(Math.random()*running.length)] || simState.parties[0];
            for(let i=0; i<seatCount; i++) results.push({ key, partyId: p.id });
            return;
        }
        const alloc = scored.map(p => ({ id: p.id, n: Math.floor((p.score/total)*seatCount) }));
        let allocated = alloc.reduce((s,p) => s + p.n, 0);
        if(allocated < seatCount) {
            const rems = scored.map((p,i) => ({ i, rem: (p.score/total)*seatCount - alloc[i].n })).sort((a,b) => b.rem - a.rem);
            for(let ri=0; allocated<seatCount; ri++, allocated++) alloc[rems[ri%rems.length].i].n++;
        }
        alloc.forEach(a => { for(let i=0; i<a.n; i++) results.push({ key, partyId: a.id }); });
    });
    return results;
}

// districtResults([{key,partyId}, ...]) → { key: { partyId: 그 지역구에서 얻은 의석 수 } }
function elecBuildDistrictSeatBreakdown(results) {
    const map = {};
    (results || []).forEach(({key, partyId}) => {
        if(!map[key]) map[key] = {};
        map[key][partyId] = (map[key][partyId] || 0) + 1;
    });
    return map;
}

// 지역구(SVG) 개표 결과 지도 채우기 계산 — 그 지역구에서 1위 정당의 의석 점유율(%)에 따라
// tendencyColorForPct로 밝기를 정함(100%면 원색 그대로, 낮을수록 연하게).
// 1위가 동률(경합)이면 각 정당 색을 50% 밝기로 겹친 빗금 패턴으로 표시.
// getBadges(key)로 지역구별 정당당 획득 의석 수 배지 정보도 함께 반환.
function elecSvgBuildResultFill(breakdown, chamber) {
    const patternDefs = new Map();
    const tieScope = newTieScope();
    const fillMap = {};
    const titleMap = {};
    const badgeMap = {};
    (districtSvgMapFor(chamber)?.shapes || []).forEach(s => {
        const key = s.key;
        const nm = simState.districtNames[chamber]?.[key] || simState.districtNames.house[key] || key;
        const seats = simState.districtSeatCounts[key]?.[chamber] || 0;
        // 이 원에 의석이 배정되지 않은 지역구는 개표 결과가 없는 게 정상이므로, 완전히 투명하게(안 보이게)
        // 두지 않고 성향 지도와 같은 어두운 회색 + 안내 문구로 명확히 표시한다 (원마다 지역구 의석이
        // 다를 수 있어 하원/상원 중 한쪽에서만 이렇게 보이는 것은 버그가 아니라 의도된 동작)
        if(seats <= 0) { fillMap[key] = '#141414'; titleMap[key] = i18n('sim.district.36', { nm }); return; }
        const dist = breakdown[key];
        if(!dist) { fillMap[key] = 'transparent'; titleMap[key] = nm; return; }
        const entries = Object.keys(dist).map(pid => ({ pid, n: dist[pid] }));
        const total = entries.reduce((s,e) => s + e.n, 0);
        if(total <= 0) { fillMap[key] = 'transparent'; titleMap[key] = nm; return; }
        const withParty = entries.map(e => ({ ...e, party: simState.parties.find(p => String(p.id)===String(e.pid)) })).filter(e => e.party);
        // 한 정당이 그 지역구 의석을 전부 가져갔다면(1석 지역구 포함) 색만으로 충분하므로 의석 수 배지는 숨김
        if(withParty.length > 1) badgeMap[key] = withParty.slice().sort((a,b) => b.n - a.n);
        if(withParty.length === 0) { fillMap[key] = 'transparent'; titleMap[key] = nm; return; }
        const maxN = Math.max(...withParty.map(e => e.n));
        const top = withParty.filter(e => e.n === maxN);
        const breakdownText = withParty.slice().sort((a,b) => b.n - a.n).map(e => i18n('sim.party.35', { name: e.party.name, v: e.n })).join(' · ');
        if(top.length === 1) {
            const pct = (maxN/total) * 100;
            fillMap[key] = tendencyColorForPct(top[0].party.color, pct);
            titleMap[key] = `${nm}: ${breakdownText}`;
        } else {
            // 50%로 섞으면 정당 원색이 옅을 때 검은 배경과 대비가 거의 없어 안 보이는 것처럼
            // 보일 수 있어(예: #3498DB, #E74C3C), 경합 빗금은 확실히 알아볼 수 있도록 진하게 표시
            const colors = top.map(e => tendencyColorForPct(e.party.color, 85));
            fillMap[key] = tendencyRegisterTiePattern(patternDefs, colors, tieScope);
            titleMap[key] = i18n('sim.district.131', { nm, breakdownText });
        }
    });
    return {
        getFill: key => fillMap[key] || 'transparent',
        getTitle: key => titleMap[key] || (simState.districtNames[chamber]?.[key] || key),
        getBadges: key => badgeMap[key] || null,
        defs: Array.from(patternDefs.values()).join('')
    };
}

// "선택 개표" 지도 렌더링 — 아직 공개 안 된 지역구는 클릭을 기다리는 중립색으로, 공개된 지역구만
// elecSvgBuildResultFill과 동일한 색/빗금/배지로 표시. 미공개 지역구를 클릭하면 onReveal(key) 호출
function elecDrawDistrictResultManualSvg(chamber, districtResults, revealedKeys, onReveal) {
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    const cvs = document.getElementById('elecDistrictResultCanvas'+suf);
    const svgWrap = document.getElementById('elecDistrictResultSvg'+suf);
    if(cvs) cvs.style.display = 'none';
    if(!svgWrap) return;
    svgWrap.style.display = '';
    const allKeys = new Set(districtResults.map(d => d.key));
    const revealedResults = districtResults.filter(d => revealedKeys.has(d.key));
    const result = elecSvgBuildResultFill(elecBuildDistrictSeatBreakdown(revealedResults), chamber);
    renderDistrictSvgInto(svgWrap, {
        chamber,
        clickable: true,
        getFill: key => {
            if(revealedKeys.has(key)) return result.getFill(key);
            if(allKeys.has(key)) return 'rgba(255,255,255,0.1)';
            return (simState.districtSeatCounts[key]?.[chamber] || 0) <= 0 ? '#141414' : 'transparent';
        },
        title: key => {
            if(revealedKeys.has(key)) return result.getTitle(key);
            const nm = simState.districtNames[chamber]?.[key] || key;
            if(allKeys.has(key)) return i18n('sim.district.132', { nm });
            return (simState.districtSeatCounts[key]?.[chamber] || 0) <= 0 ? i18n('sim.district.36', { nm }) : nm;
        },
        seatBadges: key => revealedKeys.has(key) ? result.getBadges(key) : null,
        defs: result.defs,
        onClickKey: key => { if(allKeys.has(key) && !revealedKeys.has(key)) onReveal(key); }
    });
}

// 지역구 시스템 방식에 관계없이 "그 의원실이 지역구에서 채울 수 있는 총 의석 수"를 반환
// (육각형은 활성 칸 1개 = 1석, SVG는 지역구별 배정 의석 수의 합)
function districtActiveSeatCount(chamber) {
    if(simState.districtMapMode !== 'svg') return Object.keys(simState.districtGrid[chamber]||{}).length;
    return Object.keys(simState.districtGrid[chamber]||{}).reduce((sum, key) => sum + (simState.districtSeatCounts[key]?.[chamber]||0), 0);
}

// 선거 결과 지역구 캔버스 호버용: 마지막으로 그려진 데이터(좌표→이름) 기억
viewState.lastDistrictResultCtx = { house: null, senate: null, third: null };
viewState.elecDistrictHoverBound = { house: false, senate: false, third: false };

function elecDistrictBindHover(chamber) {
    if(viewState.elecDistrictHoverBound[chamber]) return;
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    const cvs = document.getElementById('elecDistrictResultCanvas'+suf);
    if(!cvs) return;
    viewState.elecDistrictHoverBound[chamber] = true;
    cvs.addEventListener('mousemove', e => {
        const ctxData = viewState.lastDistrictResultCtx[chamber];
        const tip = document.getElementById('tooltipBox');
        if(!ctxData || !tip) { if(tip) tip.style.display='none'; return; }
        const [hq, hr] = districtPixelToAxial(e.offsetX, e.offsetY, ctxData.size, ctxData.offX, ctxData.offY);
        const hkey = `${hq},${hr}`;
        const found = ctxData.nameMap[hkey];
        if(found !== undefined) {
            positionTooltip(tip, found || `(${hkey})`, e.clientX, e.clientY);
        } else {
            tip.style.display = 'none';
        }
    });
    cvs.addEventListener('mouseleave', () => { document.getElementById('tooltipBox').style.display='none'; });
}

function elecDrawDistrictResult(districtResults, progress, chamber) {
    // 우측 elecDistrictResultCanvas에 지역구 색 칠하기
    const suf = chamber.charAt(0).toUpperCase() + chamber.slice(1);
    const cvs = document.getElementById('elecDistrictResultCanvas'+suf);
    const svgWrap = document.getElementById('elecDistrictResultSvg'+suf);
    if(!cvs) return;
    viewState.lastElecDistrictDraw[chamber] = { districtResults, progress };
    if(simState.districtMapMode === 'svg') {
        cvs.style.display = 'none';
        if(svgWrap) {
            svgWrap.style.display = '';
            const revealed = districtResults.slice(0, progress);
            const breakdown = elecBuildDistrictSeatBreakdown(revealed);
            const result = elecSvgBuildResultFill(breakdown, chamber);
            // 자동 개표는 지역구 순서가 아니라 의석 단위로 뒤섞여 진행되므로, 의석이 여럿인
            // 지역구는 그 의석들이 개표 순서상 아직 하나도 나오지 않은 동안 결과가 없는 것처럼
            // (의석 없음과 똑같이 안 보이게) 보일 수 있다. 아직 개표되지 않았을 뿐인 지역구는
            // "선택 개표"의 대기 표시와 같은 중립색으로 구분해 보여준다
            const isComplete = progress >= districtResults.length;
            const countedSoFar = {};
            if(!isComplete) revealed.forEach(r => { countedSoFar[r.key] = true; });
            renderDistrictSvgInto(svgWrap, {
                chamber,
                getFill: key => {
                    if(!isComplete && (simState.districtSeatCounts[key]?.[chamber] || 0) > 0 && !countedSoFar[key]) return 'rgba(255,255,255,0.1)';
                    return result.getFill(key);
                },
                title: key => {
                    if(!isComplete && (simState.districtSeatCounts[key]?.[chamber] || 0) > 0 && !countedSoFar[key]) {
                        return i18n('sim.district.133', { key: simState.districtNames[chamber]?.[key] || key });
                    }
                    return result.getTitle(key);
                },
                seatBadges: result.getBadges,
                defs: result.defs
            });
        }
        return;
    }
    if(svgWrap) svgWrap.style.display = 'none';
    cvs.style.display = '';
    elecDistrictBindHover(chamber);
    const w = cvs.offsetWidth;
    const h = cvs.offsetHeight;
    // 캔버스가 아직 숨겨져 있거나(0px) 레이아웃 전이면 다음 프레임에 재시도 (기본값으로 잘못 그리는 것 방지)
    if(!w || !h) {
        requestAnimationFrame(() => elecDrawDistrictResult(districtResults, progress, chamber));
        return;
    }
    cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const bounds = tendencyGetBounds();
    if(!bounds) return;
    const { minQ, maxQ, minR, maxR } = bounds;
    // flat-top 공식 (districtAxialToPixel과 동일) — 여백 1칸씩 추가로 위아래/좌우 잘림 방지
    const spanQ = (maxQ - minQ + 1) + 2;
    const spanR = (maxR - minR + 1) + 2;
    const sizeByW = w / (spanQ * 1.5 + 0.5);
    const sizeByH = (h) / (spanR * Math.sqrt(3) + Math.sqrt(3)/2 + 1);
    const size = Math.min(sizeByW, sizeByH, 30);
    const cq = (minQ + maxQ) / 2;
    const cr = (minR + maxR) / 2;
    const offX = w/2 - size * (3/2 * cq);
    const offY = h/2 - size * (Math.sqrt(3)/2 * cq + Math.sqrt(3) * cr);

    // 호버 툴팁용 컨텍스트 저장 (기록 재생 시엔 고정된 districtName, 실시간이면 현재 이름)
    const nameMap = {};
    districtResults.forEach(d => { nameMap[d.key] = (d.districtName !== undefined ? d.districtName : simState.districtNames[chamber][d.key]) || ''; });
    viewState.lastDistrictResultCtx[chamber] = { size, offX, offY, nameMap };

    // 모든 지역구를 배경으로 그리기
    tendencyAllKeys().forEach(key => {
        const [q, r] = key.split(',').map(Number);
        const [cx, cy] = districtAxialToPixel(q, r, size, offX, offY);
        const corners = districtHexCorners(cx, cy, size*0.93);
        ctx.beginPath();
        ctx.moveTo(...corners[0]);
        corners.slice(1).forEach(c => ctx.lineTo(...c));
        ctx.closePath();
        ctx.fillStyle = tc('#0a0c10', '--m-surface-2');
        ctx.fill();
        ctx.strokeStyle = '#222';
        ctx.lineWidth = 0.8;
        ctx.stroke();
    });

    // 진행도까지 결과 색 칠하기
    const highlightGov = document.getElementById('chkGovHighlight')?.checked;
    const rulingCoal = simState.coalitions.find(c=>c.isRuling);
    for(let i = 0; i < Math.min(progress, districtResults.length); i++) {
        const { key, partyId } = districtResults[i];
        const p = simState.parties.find(x => x.id === partyId);
        if(!p) continue;
        const [q, r] = key.split(',').map(Number);
        const [cx, cy] = districtAxialToPixel(q, r, size, offX, offY);
        const corners = districtHexCorners(cx, cy, size*0.93);
        ctx.beginPath();
        ctx.moveTo(...corners[0]);
        corners.slice(1).forEach(c => ctx.lineTo(...c));
        ctx.closePath();
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 집권 세력 강조
        if(highlightGov) {
            const coal = simState.coalitions.find(c=>c.members.includes(p.id));
            const isGov = p.isRuling || (coal && coal.isRuling);
            const isExtSupport = !isGov && rulingCoal && rulingCoal.externalSupporters?.includes(p.id);
            if(isGov) {
                ctx.save();
                ctx.shadowColor = govHlGlow('rgba(255,215,0,0.8)');
                ctx.shadowBlur = 6;
                ctx.strokeStyle = govHl('#ffd700');
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
            } else if(isExtSupport) {
                ctx.save();
                ctx.strokeStyle = govHl('#ffd700');
                ctx.lineWidth = 1.5;
                ctx.setLineDash([2,2]);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
            }
        }
    }
}
