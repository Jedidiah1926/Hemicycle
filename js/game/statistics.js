// 통계 컨테이너 id로부터 의원실 추정 (houseStats/senateStats/thirdStats/elecResultStatsHouse 등)
function inferChamberFromStatsId(id) {
    const low = (id||'').toLowerCase();
    if(low.includes('third')) return 'third';
    if(low.includes('senate')) return 'senate';
    return 'house';
}

function updateStats(id, map, total) {
    const el = document.getElementById(id);
    if(total===0){ HemiGameUI.surface(el, ""); return; }
    let stats = {};
    const vac = map.filter(x=>isVacantSeat(x)).length;
    // 활동 금지된 정당은 표결에 참여할 수 없으므로 과반 기준 유효 의석에서 제외
    const bannedCount = map.filter(x=>x.partyStatus==='banned').length;
    const valid = total - vac - bannedCount;
    const maj = Math.floor(valid/2)+1;
    map.forEach(m => {
        if(isVacantSeat(m)) return;
        // 카드는 언제나 연정 또는 정당 단위 — 파벌은 카드를 따로 만들지 않고 그 안에 적는다
        let k = m.coalitionName ? 'c_'+m.coalitionName :
                m.externalSupport ? 'e_'+m.partyName :
                                  'p_'+m.partyName;
        const displayName = m.coalitionName || m.partyName;
        // partyColor: 당/연정 본래 색 (골드 stroke 아닌 실제 색)
        const party = simState.parties.find(p=>p.name===m.partyName);
        const coalObjForColor = m.coalitionName ? simState.coalitions.find(c=>c.name===m.coalitionName) : null;
        // legend-pill 등에는 멤버 정당의 실제 색을 그대로 사용 (연정 색과 무관)
        const partyColor = party?.color || m.color;
        // 카드 좌측 띠 색: 연정이면 연정 자체 색(집권 시 골드), 일반 정당이면 정당 색
        const cardStripColor = coalObjForColor ? coalObjForColor.color : partyColor;
        if(!stats[k]) stats[k] = { name: displayName, count:0, color: m.strokeColor||m.color, partyColor: cardStripColor, isRuling: m.isRuling, externalSupport: m.externalSupport, parties:{}, factions:{}, coalitionName: m.coalitionName };
        stats[k].count++;
        // parties: 당별 집계 (legend-pill용)
        if(!stats[k].parties[m.partyName]) stats[k].parties[m.partyName] = {n:0, c:partyColor, i:m.ideology};
        stats[k].parties[m.partyName].n++;
        // factions: 파벌별 집계 ("정당별"로 보이는 정당은 나누지 않음)
        if(m.factionName && showsFactions(party)) {
            const fKey = `${m.partyName}__${m.factionName}`;
            if(!stats[k].factions[fKey]) stats[k].factions[fKey] = {n:0, name:m.factionName, partyName:m.partyName, c:m.color};
            stats[k].factions[fKey].n++;
        }
    });
    const allStats = Object.values(stats);
    // 각외협력(신임과 보완) 정당들의 의석 합계 — 여당의 실질 과반 판정에 반영
    const extSupportTotal = allStats.reduce((sum,s)=> s.externalSupport ? sum+s.count : sum, 0);

    // 카테고리 분류: 여당 / 각외협력 / 야당
    const govArr = allStats.filter(s=>s.isRuling);
    const extArr = allStats.filter(s=>!s.isRuling && s.externalSupport).sort((a,b)=>b.count-a.count);
    const oppArr = allStats.filter(s=>!s.isRuling && !s.externalSupport).sort((a,b)=>b.count-a.count);
    // 여당(+각외협력) 실질 의석 — 이미 과반을 확보했다면 어떤 야당도 "여소야대"로 표시하지 않는다
    // (valid/maj 계산이 활동금지·궐석 등으로 왜곡돼도 여당·야당이 동시에 "과반"으로 표시되는 모순을 방지)
    const govEffectiveTotal = govArr.reduce((sum,s)=>sum+s.count, 0) + extSupportTotal;

    // 선거 결과 화면(elecResultStats*)에서만 의석 변동(▲▼)을 표시 — 이번 개표로 새로 계산된
    // 의석과, 개표 시작 전 해당 원의 실제 의석(elecLastResults[chamber].prevSeatMap)을 비교.
    // 평소 원 현황 탭(houseStats 등)에는 비교 기준(직전 선거)이 없으므로 표시하지 않는다
    const elecChamberForChange = id.startsWith('elecResultStats') ? inferChamberFromStatsId(id) : null;
    const prevSeatMap = elecChamberForChange ? simState.elecLastResults[elecChamberForChange]?.prevSeatMap : null;
    function seatChangeHtml(s) {
        if(!prevSeatMap) return '';
        const prevCount = Object.keys(s.parties).reduce((sum, pname) => {
            const p = simState.parties.find(x => x.name === pname);
            const prev = p ? prevSeatMap.find(x => x.id === p.id) : null;
            return sum + (prev ? prev.n : 0);
        }, 0);
        const diff = s.count - prevCount;
        if(diff === 0) return HemiGameUI.nodes(' ', ['span', { style: 'color:#666;font-size:0.85rem;' }], '(0)', ['/span']);
        const color = diff > 0 ? 'var(--vote-yea)' : 'var(--vote-nay)';
        const sign = diff > 0 ? '▲' : '▼';
        return HemiGameUI.nodes(
            ' ',
            ['span', { style: 'color:' + color + ';font-size:0.85rem;font-weight:bold;' }],
            '(',
            sign,
            Math.abs(diff),
            ')',
            ['/span']
        );
    }

    // "[여당 GOV]" 꼴 — 네온은 글자 그대로, 라이트/다크는 대괄호와 영문 약자를 숨긴 칩 (css/modern.css .seat-tag)
    function seatTag(kind, text, title) {
        const m = String(text).match(/^\[(.+?)( [A-Z&]{2,4})?\]$/), e = escapeHtmlText;
        return HemiGameUI.nodes(["span", {"class":"seat-tag "+(kind), ...HemiGameUI.props((title ? ` title="${e(title)}"` : ''))}], (m ? HemiGameUI.nodes(["i"], "[", ["/i"], (e(m[1])), (m[2] ? HemiGameUI.nodes(["i"], (e(m[2])), ["/i"]) : ''), ["i"], "]", ["/i"]) : e(text)), ["/span"]);
    }

    function renderCard(s) {
        let statusHtml = '';
        let extNoteHtml = '';
        if(s.isRuling) {
            const effectiveCount = s.count + extSupportTotal;
            statusHtml = seatTag('gov', i18n('sim.district.156')) + ' ';
            statusHtml += effectiveCount>=maj ? seatTag('maj', i18n('sim.district.157')) : seatTag('min', i18n('sim.district.158'));
            if(extSupportTotal > 0) {
                const pct = ((effectiveCount/total)*100).toFixed(1);
                const extLabel = extArr[0]?.externalSupport || i18n('sim.auto.23');
                extNoteHtml = HemiGameUI.nodes(
                    ['div', { class: 'seat-ext-note' }],
                    '+ ',
                    extLabel,
                    ' ',
                    extSupportTotal,
                    escapeHtmlText(i18n('sim.district.159')),
                    ' ',
                    effectiveCount,
                    escapeHtmlText(i18n('sim.district.160')),
                    pct,
                    '%)',
                    ['/div']
                );
            }
        } else if(s.externalSupport) {
            statusHtml = seatTag('ext', `[${s.externalSupport} C&S]`, i18n('sim.export.12'));
        } else if(s.count>=maj && govArr.length > 0 && govEffectiveTotal < maj) {
            statusHtml = seatTag('min', i18n('sim.district.161'));
        }

        // 대표당(leadPartyId) 조회 — 여당 연정 카드일 때 pill 순서에 사용
        const coalObj = s.coalitionName ? simState.coalitions.find(x=>x.name===s.coalitionName) : null;
        const leadPartyName = coalObj?.leadPartyId ? simState.parties.find(p=>p.id===coalObj.leadPartyId)?.name : null;

        // legend-pill: 파벌 있으면 파벌별, 없으면 당별 — 대표당 우선, 이후 의석 수 순
        let subs = '';
        const partyEntries = Object.entries(s.parties).sort((a,b)=>{
            if(a[0]===leadPartyName) return -1;
            if(b[0]===leadPartyName) return 1;
            return b[1].n - a[1].n;
        });
        const abbrOf = n => { const pp = simState.parties.find(x=>x.name===n); return pp?.abbr ? pp.abbr : n; };
        const fAbbrOf = (pn, fn) => simState.parties.find(x=>x.name===pn)?.factions?.find(f=>f.name===fn)?.abbr || fn;
        const pill = (title, color, text, n) => HemiGameUI.nodes(
            ['span', { class: 'legend-pill', title: escapeHtmlText(title) }],
            ['span', { style: 'background:' + color + ';width:8px;height:8px;display:inline-block;' }],
            ['/span'],
            text,
            '(',
            n,
            ')',
            ['/span']
        );
        // 정당 순서대로 — 파벌을 나눠 보이는 정당은 파벌들 다음에 파벌 밖 의석. 정당이 하나뿐인 카드는 파벌 이름만 적는다
        subs = partyEntries.map(([n,d])=>{
            const fs = Object.values(s.factions).filter(f=>f.partyName===n).sort((a,b)=>b.n-a.n);
            const rem = d.n - fs.reduce((a,f)=>a+f.n,0);
            const pre = partyEntries.length > 1 ? `${abbrOf(n)} — ` : '';
            return fs.map(f=>pill(`${n} — ${f.name}`, f.c, pre + fAbbrOf(n, f.name), f.n)).join('') + (rem > 0 ? pill(n, d.c, abbrOf(n), rem) : '');
        }).join('');

        // 사진/이름 결정
        let photo = '', leaderName = '', floorLeaderName = '', isLogo = false, hidePhotoBox = false;
        let isIndependentCard = false;
        let logoParty = null; // 사진 칸에 이 정당의 로고가 들어가면 (잘리지 않게 로고 바탕 위에)
        if(s.coalitionName) {
            const coal = coalObj;
            if(coal) {
                // 연정의 당수는 항상 대표당의 당수를 그대로 따른다
                const leadP = coal.leadPartyId ? simState.parties.find(p=>p.id===coal.leadPartyId) : null;
                hidePhotoBox = !!leadP?.hideStatsPhoto;
                photo      = hidePhotoBox ? '' : (leadP?.leaderPhoto || leadP?.logoPhoto || '');
                if(leadP && photo && photo === leadP.logoPhoto && !leadP.leaderPhoto) logoParty = leadP;
                leaderName = leadP?.leaderName  || '';
            }
        } else {
            const pName = Object.keys(s.parties)[0];
            const party = simState.parties.find(p=>p.name===pName);
            isLogo     = party?.showLogoInStats ?? false;
            hidePhotoBox = !!party?.hideStatsPhoto;
            photo      = (party && !hidePhotoBox) ? (isLogo ? (party.logoPhoto||party.leaderPhoto||'') : (party.leaderPhoto||party.logoPhoto||'')) : '';
            if(party && photo && photo === party.logoPhoto) logoParty = party;
            leaderName = party?.leaderName || '';
            floorLeaderName = floorLeaderOf(party, /senate/i.test(id) ? 'senate' : /third/i.test(id) ? 'third' : 'house').name; // 그 원의 원내대표
            isIndependentCard = party?.ideologyId === IND_IDEOLOGY_ID;
            // 무소속은 개별 의원만 있고 당대표 개념이 없으므로, 정당 파일에 값이 들어있어도
            // (대선/총리 후보 지정 등 다른 용도로 쓰일 수 있음) 이 통계 카드에는 항상 숨김
            if(isIndependentCard) { hidePhotoBox = true; photo = ''; leaderName = ''; floorLeaderName = ''; }
        }

        // 무소속 카드: 접고 펼 수 있는 개별 의원 리스트
        let independentToggleHtml = '';
        let independentListHtml = '';
        if(isIndependentCard) {
            const chamber = inferChamberFromStatsId(id);
            const listItems = simState.independents.filter(x=>x.chamber===chamber).sort((a,b)=>a.seatIndex-b.seatIndex);
            const panelId = `indPanel_${id}_${chamber}`;
            independentToggleHtml = HemiGameUI.nodes(
                [
                    'span',
                    {
                        ...HemiGameUI.props(
                            HemiGameUI.bindControl('click', (field, event) => {
                                event.stopPropagation();
                                toggleIndependentPanel(panelId);
                            })
                        ),
                        style: 'cursor:pointer;color:#888;font-size:0.85rem;user-select:none;flex-shrink:0;',
                        id: panelId + '_arrow',
                    },
                ],
                '▶',
                ['/span']
            );
            independentListHtml = HemiGameUI.nodes(["div", {"id":(panelId), "style":"display:none;margin-top:6px;border-top:1px dashed #333;padding-top:6px;"}], "\n                        ", (listItems.length===0 ? HemiGameUI.nodes(["div", {"style":"color:#444;font-size:0.78rem;"}], (escapeHtmlText(i18n('sim.district.162'))), ["/div"]) : listItems.map(ind => {
                    const indIdeo = ind.ideologyId ? ideologyName(ind.ideologyId) : null;
                    const districtLabel = ind.districtKey ? (simState.districtNames[chamber]?.[ind.districtKey] || ind.districtKey) : null;
                    return HemiGameUI.nodes(["div", {"style":"display:flex;align-items:center;gap:6px;padding:3px 0;font-size:0.8rem;color:#aaa;border-bottom:1px solid #1a1a1a;"}], "\n                                ", ["div", {"style":"width:22px;height:27px;flex-shrink:0;background:#0a0c10;border:1px solid #333;overflow:hidden;"}], "\n                                    ", (ind.photo?HemiGameUI.nodes(["img", {"src":(ind.photo), "style":"width:100%;height:100%;object-fit:cover;"}]):''), "\n                                ", ["/div"], "\n                                ", ["span", {"style":"width:24px;color:#666;flex-shrink:0;"}], "#", (ind.seatIndex), ["/span"], "\n                                ", ["span", {"style":"flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"}], (ind.name||i18n('sim.union.50')), ["/span"], "\n                                ", ["span", {"style":"color:#666;font-size:0.75rem;flex-shrink:0;"}], (indIdeo||'무소속'), (districtLabel?` (${districtLabel})`:''), ["/span"], "\n                                ", (ind.status==='banned' ? HemiGameUI.nodes(["span", {"class":"party-status-badge status-banned", "style":"flex-shrink:0;"}], (escapeHtmlText(i18n('sim.vote.32'))), ["/span"]) : ''), "\n                            ", ["/div"]);
                }).join('')), "\n                    ", ["/div"]);
        }

        return HemiGameUI.nodes(["div", {"class":"stat-block"+(s.coalitionName && s.isRuling ? ' ruling' : ''), "style":"border-left-color:"+((s.coalitionName && s.isRuling) ? 'var(--tno-gold)' : (s.partyColor||s.color))+";"}], "\n                    ", ["div", {"class":"dyn-row", "style":"display:flex;gap:8px;align-items:stretch;"}], "\n                        ", "\n                        ", (hidePhotoBox ? '' : HemiGameUI.nodes(["div", {"class":"leader-photo-box dyn-photo", "data-ratio":((isLogo || logoParty)?'1':'0.75'), "style":"flex-shrink:0;background:#0a0c10;border:1px solid #222;overflow:hidden;"}], "\n                            ", (photo?HemiGameUI.nodes(["img", {"src":(photo), "alt":"", ...HemiGameUI.props((logoParty && photo === logoParty.logoPhoto ? `data-logo="1" style="${logoImgStyle(logoParty)}"` : 'style="width:100%;height:100%;object-fit:cover;display:block;"'))}]):''), "\n                        ", ["/div"])), "\n                        ", "\n                        ", ["div", {"class":"dyn-ref", "style":"flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;"}], "\n                            ", "\n                            ", ["div", {"style":"display:flex;justify-content:space-between;align-items:baseline;gap:6px;flex-wrap:wrap;"}], "\n                                ", ["span", {"style":"font-size:1.1rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;display:flex;align-items:center;gap:6px;"}], (independentToggleHtml), (s.name), " : ", (s.count), " ", ["span", {"style":"color:#888;font-size:0.85rem;"}], "(", (((s.count/total)*100).toFixed(1)), "%)", ["/span"], (seatChangeHtml(s)), ["/span"], "\n                                ", ["span", {"style":"flex-shrink:0;font-size:0.9rem;"}], (statusHtml), ["/span"], "\n                            ", ["/div"], "\n                            ", (extNoteHtml), "\n                            ", "\n                            ", ["div", {"style":"color:#888;font-size:0.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"}], (leaderName||(floorLeaderName?'':'　')), (floorLeaderName?HemiGameUI.nodes(["span", {"style":"color:#666;"}], (leaderName?' · ':''), "원내대표 ", (floorLeaderName), ["/span"]):''), ["/div"], "\n                            ", "\n                            ", ["div", {"style":"opacity:0.8;line-height:1.8;flex-wrap:wrap;display:flex;gap:2px;"}], (subs), ["/div"], "\n                            ", (independentListHtml), "\n                        ", ["/div"], "\n                    ", ["/div"], "\n                ", ["/div"]);
    }

    function renderSectionHeader(label) {
        return HemiGameUI.nodes(
            ['div', { style: 'display:flex;align-items:center;gap:8px;margin:10px 0 6px;' }],
            '\n                    ',
            ['div', { style: 'flex:1;height:1px;background:#333;' }],
            ['/div'],
            '\n                    ',
            ['span', { style: 'color:#666;font-size:0.78rem;letter-spacing:2px;white-space:nowrap;' }],
            label,
            ['/span'],
            '\n                    ',
            ['div', { style: 'flex:1;height:1px;background:#333;' }],
            ['/div'],
            '\n                ',
            ['/div']
        );
    }

    let html = "";
    if(govArr.length > 0) {
        html += renderSectionHeader(i18n('sim.district.163'));
        govArr.forEach(s => html += renderCard(s));
    }
    if(extArr.length > 0) {
        html += renderSectionHeader(extArr[0]?.externalSupport || i18n('sim.auto.23'));
        extArr.forEach(s => html += renderCard(s));
    }
    if(oppArr.length > 0) {
        html += renderSectionHeader(i18n('sim.district.164'));
        oppArr.forEach(s => html += renderCard(s));
    }
    html += renderExtraPartiesSection(inferChamberFromStatsId(id));
    HemiGameUI.surface(el, html);
    fitDynPhotos(el);
}

function toggleIndependentPanel(panelId) {
    const panel = document.getElementById(panelId);
    const arrow = document.getElementById(panelId+'_arrow');
    if(!panel) return;
    const show = panel.style.display === 'none';
    panel.style.display = show ? '' : 'none';
    if(arrow) arrow.textContent = show ? '▼' : '▶';
}
