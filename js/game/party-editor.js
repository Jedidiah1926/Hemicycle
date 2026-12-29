// Generated from frontend/screens/game/party-editor.jsx by npm run build.
// 사진 업로드
function uploadLogoPhoto(input, pid) {
    const file = input.files?.[0];
    if (!file)
        return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const p = simState.parties.find((x) => x.id === pid);
        if (p) {
            p.logoPhoto = e.target.result;
            simulate();
            refreshUI();
        }
    };
    reader.readAsDataURL(file);
}
function removeLogoPhoto(pid) {
    const p = simState.parties.find((x) => x.id === pid);
    if (p) {
        p.logoPhoto = '';
        simulate();
        refreshUI();
    }
}
function removeFactionLogo(partyIdx, factionId) {
    const f = simState.parties[partyIdx]?.factions?.find((x) => x.id === factionId);
    if (f) {
        f.logoPhoto = '';
        refreshUI();
    }
}
function openPartyLogoTab(pid) {
    switchSubTab('setup', 'party');
    window.HemiPartyFile?.open(pid, 'logo');
}
// 로고 바탕(당색 · 흰색) — 정당이면 factionId는 null
function setLogoBg(partyId, factionId, mode) {
    const p = simState.parties.find((x) => String(x.id) === String(partyId));
    if (!p)
        return;
    const t = factionId == null ? p : (p.factions || []).find((f) => f.id === factionId);
    if (!t)
        return;
    t.logoBg = mode === 'white' ? 'white' : mode === 'none' ? 'none' : 'party';
    refreshUI();
}
// ─────────────────────────────────────────
// 하원/상원 탭 - 반원/지역구 view 전환
// ─────────────────────────────────────────
function chamberSetView(chamber, view) {
    const arcWrap = document.getElementById(chamber + 'ViewArcWrap');
    const distWrap = document.getElementById(chamber + 'ViewDistrictWrap');
    const arcBtn = document.getElementById(chamber + 'ViewArcBtn');
    const distBtn = document.getElementById(chamber + 'ViewDistrictBtn');
    if (!arcWrap)
        return;
    if (view === 'arc') {
        arcWrap.style.display = '';
        distWrap.style.display = 'none';
        arcBtn.style.background = 'var(--tno-neon)';
        arcBtn.style.color = '#000';
        arcBtn.style.borderColor = 'var(--tno-neon)';
        distBtn.style.background = 'transparent';
        distBtn.style.color = '#555';
        distBtn.style.borderColor = '#333';
    }
    else {
        arcWrap.style.display = 'none';
        distWrap.style.display = '';
        distBtn.style.background = 'var(--tno-neon)';
        distBtn.style.color = '#000';
        distBtn.style.borderColor = 'var(--tno-neon)';
        arcBtn.style.background = 'transparent';
        arcBtn.style.color = '#555';
        arcBtn.style.borderColor = '#333';
        drawChamberDistrict(chamber);
    }
}
function drawChamberDistrict(chamber) {
    const cvs = document.getElementById(chamber + 'DistrictCanvas');
    const svgWrap = document.getElementById(chamber + 'DistrictSvgWrap');
    if (!cvs)
        return;
    if (simState.districtMapMode === 'svg') {
        cvs.style.display = 'none';
        if (svgWrap) {
            svgWrap.style.display = '';
            const breakdown = districtEffectiveBreakdown(chamber);
            const result = elecSvgBuildResultFill(breakdown, chamber);
            // 이 원에 자기 의석이 없는 지역구는, 속한 권역에 직접 지정한 의석이 있으면 그 권역의 1위 정당 색으로
            const regionOf = (key) => {
                if ((simState.districtSeatCounts[key]?.[chamber] || 0) > 0)
                    return null;
                const r = (simState.regions[chamber] || []).find((x) => x.id === simState.districtRegionMap[chamber]?.[key]);
                return r && Object.keys(r.seatResults || {}).length ? r : null;
            };
            const regionFill = (r) => {
                const entries = Object.entries(r.seatResults)
                    .filter(([, n]) => n > 0)
                    .sort((a, b) => b[1] - a[1]);
                const total = entries.reduce((a, [, n]) => a + n, 0);
                const top = simState.parties.find((p) => String(p.id) === String(entries[0]?.[0]));
                return top ? tendencyColorForPct(top.color, (entries[0][1] / total) * 100) : 'transparent';
            };
            const regionTitle = (r) => `${r.name}: ` +
                Object.entries(r.seatResults)
                    .filter(([, n]) => n > 0)
                    .sort((a, b) => b[1] - a[1])
                    .map(([pid, n]) => i18n('sim.party.35', {
                    name: simState.parties.find((p) => String(p.id) === String(pid))?.name || '?',
                    v: n,
                }))
                    .join(' · ');
            renderDistrictSvgInto(svgWrap, {
                chamber,
                getFill: (key) => {
                    const r = regionOf(key);
                    return r ? regionFill(r) : result.getFill(key);
                },
                title: (key) => {
                    const r = regionOf(key);
                    return r ? regionTitle(r) : result.getTitle(key);
                },
                seatBadges: result.getBadges,
                defs: result.defs,
            });
        }
        return;
    }
    if (svgWrap)
        svgWrap.style.display = 'none';
    cvs.style.display = '';
    const w = cvs.offsetWidth;
    const h = cvs.offsetHeight;
    if (!w || !h) {
        requestAnimationFrame(() => drawChamberDistrict(chamber));
        return;
    }
    cvs.width = w;
    cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    const grid = simState.districtGrid[chamber] || {};
    const keys = Object.keys(grid);
    if (keys.length === 0) {
        ctx.fillStyle = tc('#444', '--m-text-4');
        ctx.font = '14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(i18n('sim.party.36'), w / 2, h / 2);
        return;
    }
    // 이 의원실의 마지막 지역구 선거 결과 찾기
    const lastRecord = [...simState.elecRecords]
        .reverse()
        .find((r) => r.chamberType === chamber && r.districtResults?.length > 0);
    const resultMap = {};
    if (lastRecord)
        lastRecord.districtResults.forEach((d) => {
            resultMap[d.key] = d.partyId;
        });
    let minQ = Infinity, maxQ = -Infinity, minR = Infinity, maxR = -Infinity;
    keys.forEach((k) => {
        const [q, r] = k.split(',').map(Number);
        if (q < minQ)
            minQ = q;
        if (q > maxQ)
            maxQ = q;
        if (r < minR)
            minR = r;
        if (r > maxR)
            maxR = r;
    });
    const spanQ = maxQ - minQ + 1 + 2, spanR = maxR - minR + 1 + 2;
    const sizeByW = w / (spanQ * 1.5 + 0.5);
    const sizeByH = h / (spanR * Math.sqrt(3) + Math.sqrt(3) / 2 + 1);
    // 지역구 맵 편집 화면(HEX_SIZE*3 캡)과 동일한 크기 상한을 사용해 미리보기가 지나치게 작아지지 않게 함
    const size = Math.min(sizeByW, sizeByH, HEX_SIZE * 3);
    const cq = (minQ + maxQ) / 2, cr = (minR + maxR) / 2;
    const offX = w / 2 - size * ((3 / 2) * cq);
    const offY = h / 2 - size * ((Math.sqrt(3) / 2) * cq + Math.sqrt(3) * cr);
    const highlightGov = document.getElementById('chkGovHighlight')?.checked;
    const rulingCoal = simState.coalitions.find((c) => c.isRuling);
    keys.forEach((key) => {
        const [q, r] = key.split(',').map(Number);
        const [cx, cy] = districtAxialToPixel(q, r, size, offX, offY);
        const corners = districtHexCorners(cx, cy, size * 0.93);
        const pid = resultMap[key];
        const p = pid ? simState.parties.find((x) => x.id === pid) : null;
        ctx.beginPath();
        ctx.moveTo(...corners[0]);
        corners.slice(1).forEach((c) => ctx.lineTo(...c));
        ctx.closePath();
        ctx.fillStyle = p ? p.color : '#111';
        ctx.fill();
        ctx.strokeStyle = p ? p.color : '#333';
        ctx.lineWidth = p ? 1.2 : 0.8;
        ctx.stroke();
        // 집권 세력 강조: 여당(정당/연정 소속)은 골드 실선+글로우, 각외협력은 골드 점선
        if (p && highlightGov) {
            const coal = simState.coalitions.find((c) => c.members.includes(p.id));
            const isGov = p.isRuling || (coal && coal.isRuling);
            const isExtSupport = !isGov && rulingCoal && rulingCoal.externalSupporters?.includes(p.id);
            if (isGov) {
                ctx.save();
                ctx.shadowColor = govHlGlow('rgba(255,215,0,0.8)');
                ctx.shadowBlur = 6;
                ctx.strokeStyle = govHl('#ffd700');
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
            }
            else if (isExtSupport) {
                ctx.save();
                ctx.strokeStyle = govHl('#ffd700');
                ctx.lineWidth = 1.5;
                ctx.setLineDash([2, 2]);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.restore();
            }
        }
    });
    if (!lastRecord) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(0, h - 26, w, 26);
        ctx.fillStyle = '#888';
        ctx.font = '12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(i18n('sim.party.37'), w / 2, h - 9);
    }
}
// 사진 박스 크기를 기준 요소(dyn-ref) 실측 높이에 맞춰 JS로 직접 px 지정
// (CSS align-items:stretch + aspect-ratio 조합이 일부 환경에서 렌더 실패하므로 JS로 대체)
function fitDynPhotos(scopeEl, rows) {
    if (!scopeEl)
        return;
    // 높이를 전부 먼저 읽고 나서 한꺼번에 쓴다 — 카드마다 읽기/쓰기를 번갈아 하면 매번 레이아웃을 다시 계산해
    // 카드가 수백 장(예: 비례 300석)일 때 화면이 멈춘 듯 느려진다
    const measured = (rows || Array.from(scopeEl.querySelectorAll('.dyn-row'))).map((row) => {
        const ref = row.querySelector('.dyn-ref');
        return [row, ref ? ref.offsetHeight || 0 : 0];
    });
    measured.forEach(([row, h]) => {
        if (h <= 0)
            return;
        // 스택형 그룹(세로로 쌓인 여러 사진이 기준 높이를 나눠 가짐)
        row.querySelectorAll('.dyn-stack').forEach((stack) => {
            const photos = stack.querySelectorAll('.dyn-photo');
            const n = photos.length;
            if (n === 0)
                return;
            const gap = parseFloat(stack.dataset.gap) || 0;
            const per = Math.max(20, (h - gap * (n - 1)) / n);
            photos.forEach((box) => {
                const ratio = parseFloat(box.dataset.ratio) || 1;
                box.style.height = per + 'px';
                box.style.width = Math.round(per * ratio) + 'px';
            });
        });
        // 스택에 속하지 않은 단일 사진: 기준 높이 전체 사용
        row.querySelectorAll('.dyn-photo').forEach((box) => {
            if (box.closest('.dyn-stack'))
                return; // 이미 처리됨
            const ratio = parseFloat(box.dataset.ratio) || 1;
            box.style.height = h + 'px';
            box.style.width = Math.round(h * ratio) + 'px';
        });
    });
}
// 글꼴 · 칸 크기가 바뀐 뒤(테마 · 폰트) 사진 크기를 다시 맞춘다. 사진이 줄 높이를 붙들고 있으므로 먼저 풀고 잰다.
// 숨은 탭의 목록은 보이게 되는 순간에 맞춘다
const laterDynPhotos = typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver((entries) => {
        const shown = entries.map((e) => e.target).filter((el) => el.isConnected && el.offsetHeight);
        shown.forEach((el) => laterDynPhotos.unobserve(el));
        if (shown.length)
            refitRows([
                ...new Set(shown.flatMap((el) => el.matches('.dyn-row') ? [el] : Array.from(el.querySelectorAll('.dyn-row')))),
            ]);
    });
function refitRows(rows) {
    rows.forEach((row) => row.querySelectorAll('.dyn-photo').forEach((box) => {
        box.style.height = box.style.width = '';
    }));
    fitDynPhotos(document.body, rows);
}
function refitDynPhotos() {
    const shown = [], hidden = new Set();
    document.querySelectorAll('.dyn-row').forEach((row) => {
        if (row.offsetHeight) {
            shown.push(row);
            return;
        }
        const list = row.closest('[id]');
        if (list)
            hidden.add(list);
    });
    refitRows(shown);
    if (laterDynPhotos)
        hidden.forEach((el) => laterDynPhotos.observe(el));
}
function uploadLeaderPhoto(input, pid) {
    const file = input.files?.[0];
    if (!file)
        return;
    const reader = new FileReader();
    reader.onload = (e) => {
        const p = simState.parties.find((x) => x.id === pid);
        if (p) {
            p.leaderPhoto = e.target.result;
            simulate();
            refreshUI();
        }
    };
    reader.readAsDataURL(file);
}
function updateLeaderField(pid, field, val) {
    const p = simState.parties.find((x) => x.id === pid);
    if (p) {
        p[field] = val;
        simulate();
        renderPartyInfoList();
    }
}
// ── 당수 ↔ 의석 정보 복사: 정당 파일에서 편집한 이름·사진을 고른 의석에 붙여넣거나,
// 반대로 의원 카드에서 "당수로 지정"을 눌러 그 의원 정보를 당수로 끌어올림. 양쪽 다 1회성 복사이며
// 이후에는 서로 독립적으로 값이 유지됨 (자동 동기화하지 않음) ──────────────
function writeLinkedSeatInfo(link, name, photo) {
    if (!link)
        return;
    if (link.type === 'district') {
        const m = simState.districtMembers[link.chamber]?.[link.key];
        if (!m)
            return;
        const party = simState.parties.find((p) => p.id === m.partyId);
        if (party?.ideologyId === IND_IDEOLOGY_ID) {
            const ind = simState.independents.find((x) => x.chamber === link.chamber && x.districtKey === link.key);
            if (ind) {
                ind.name = name;
                ind.photo = photo;
            }
        }
        else {
            m.name = name;
            m.photo = photo;
        }
        renderMembersList();
    }
    else if (link.type === 'list') {
        const m = simState.listMembers[link.chamber]?.[link.partyId]?.find((x) => x.id === link.memberId);
        if (!m)
            return;
        m.name = name;
        m.photo = photo;
        renderListMemberList();
    }
    else if (link.type === 'independent') {
        const ind = simState.independents.find((x) => x.id === link.memberId);
        if (!ind)
            return;
        ind.name = name;
        ind.photo = photo;
        rerenderIndependentOwner(ind);
    }
}
// 정당 파일에서 고른 의석 선택 드롭다운 — 해당 정당 소속 의원만 나열
// 의석 고르기 칸 — 정당마다 수백 줄이라, 누르거나 커서가 들어올 때 채운다 (memberPickerLazy*와 같은 방식). <select data-seat-pick="정당|원">
const seatPickAttr = (pid, ch) => `data-seat-pick="${escapeHtmlText(String(pid))}|${ch || ''}"`;
const seatPickFirst = () => HemiGameUI.jsx("option", { value: '' }, i18n('sim.party.38'));
function fillSeatPick(el) {
    const v = el.dataset.seatPick, i = v.lastIndexOf('|'), p = simState.parties.find((x) => String(x.id) === v.slice(0, i));
    delete el.dataset.seatPick;
    if (p)
        HemiGameUI.surface(el, partyMemberPickerOptionsHtml(p.id, v.slice(i + 1) || undefined));
}
function partyMemberPickerOptionsHtml(partyId, onlyChamber) {
    const party = simState.parties.find((p) => p.id === partyId);
    const opts = [HemiGameUI.jsx("option", { value: '' }, i18n('sim.party.38'))];
    chamberList()
        .filter((ch) => !onlyChamber || ch === onlyChamber)
        .forEach((ch) => {
        const chLabel = chamberDisplayName(ch);
        districtMemberKeys(ch).forEach((key) => {
            const m = simState.districtMembers[ch]?.[key];
            if (!m || m.vacant || m.partyId !== partyId)
                return;
            const seatNo = memberSeatNo(ch, 'd:' + key);
            const isInd = party?.ideologyId === IND_IDEOLOGY_ID;
            const ind = isInd
                ? simState.independents.find((x) => x.chamber === ch && x.districtKey === key)
                : null;
            const nm = isInd ? ind?.name || '무소속' : m.name || i18n('sim.core.7');
            opts.push(HemiGameUI.jsx("option", { value: HemiGameUI.label('district:' + ch + ':' + key) },
                "[",
                HemiGameUI.content(chLabel),
                "] #",
                HemiGameUI.content(seatNo ?? '—'),
                ' ',
                HemiGameUI.content(nm)));
        });
        (simState.listMembers[ch]?.[partyId] || []).forEach((m) => {
            if (m.vacant)
                return;
            opts.push(HemiGameUI.jsx("option", { value: HemiGameUI.label('list:' + ch + ':' + partyId + ':' + m.id) },
                "[",
                HemiGameUI.content(chLabel),
                " ",
                i18n('sim.core.8'),
                ' ',
                HemiGameUI.content(m.name || escapeHtmlText(i18n('sim.core.7')))));
        });
        if (party?.ideologyId === IND_IDEOLOGY_ID) {
            simState.independents
                .filter((x) => x.chamber === ch && !x.districtKey)
                .forEach((ind) => {
                const label = ind.name || `#${independentSeatNo(ind) ?? '—'}`;
                opts.push(HemiGameUI.jsx("option", { value: HemiGameUI.label('independent:' + ind.id) },
                    "[",
                    HemiGameUI.content(chLabel),
                    " ",
                    i18n('sim.core.9'),
                    " ",
                    HemiGameUI.content(label)));
            });
        }
    });
    return HemiGameUI.joinViews(opts, '');
}
// 정당 파일에서 편집 중인 이름·사진을 고른 의석에 1회 붙여넣기
function pasteLeaderToSeat(pid, val) {
    const link = parseMemberPickerValue(val);
    if (!link)
        return;
    const p = simState.parties.find((x) => x.id === pid);
    if (!p)
        return;
    writeLinkedSeatInfo(link, p.leaderName || '', p.leaderPhoto || '');
    refreshUI();
}
function pasteFloorLeaderToSeat(pid, val, ch) {
    const link = parseMemberPickerValue(val);
    if (!link)
        return;
    const p = simState.parties.find((x) => x.id === pid);
    if (!p)
        return;
    const fl = floorLeaderOf(p, ch);
    writeLinkedSeatInfo(link, fl.name, fl.photo);
    refreshUI();
}
// 이 의원의 이름·사진이 현재 당수 정보와 일치하는지 — 일치하면 "당수로 지정" 버튼을 숨겨서
// 이미 당수인 사람에게 다시 버튼을 보여주지 않는다 (이름 없는 빈 카드끼리의 우연한 일치는 제외)
function isPartyLeaderMatch(partyId, name, photo) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p || !name)
        return false;
    return (p.leaderName || '') === name && (p.leaderPhoto || '') === (photo || '');
}
// 의원 카드의 "당수로 지정" 버튼 — 그 의원의 이름·사진을 당수로 1회 복사
function designatePartyLeader(partyId, name, photo) {
    const p = simState.parties.find((x) => x.id === partyId);
    if (!p)
        return;
    p.leaderName = name || '';
    p.leaderPhoto = photo || '';
    renderPartyInfoList();
    refreshUI();
}
function designatePartyLeaderFromDistrictSeat(ch, key) {
    const m = simState.districtMembers[ch]?.[key];
    if (!m)
        return;
    const party = simState.parties.find((p) => p.id === m.partyId);
    if (!party)
        return;
    let name = m.name || '', photo = m.photo || '';
    if (party.ideologyId === IND_IDEOLOGY_ID) {
        const ind = simState.independents.find((x) => x.chamber === ch && x.districtKey === key);
        name = ind?.name || '';
        photo = ind?.photo || '';
    }
    designatePartyLeader(party.id, name, photo);
}
function designatePartyLeaderFromListSeat(ch, partyId, memberId) {
    const m = simState.listMembers[ch]?.[partyId]?.find((x) => String(x.id) === String(memberId));
    if (!m)
        return;
    designatePartyLeader(parseInt(partyId), m.name || '', m.photo || '');
}
function designatePartyLeaderFromIndependent(indId) {
    const ind = simState.independents.find((x) => String(x.id) === String(indId));
    if (!ind)
        return;
    const party = getIndependentParty();
    if (!party)
        return;
    designatePartyLeader(party.id, ind.name || '', ind.photo || '');
}
function addIdeology() {
    simState.ideologies.push({ id: Date.now(), name: i18n('sim.party.39') });
    refreshUI();
}
function addIndependentIdeology() {
    if (!simState.ideologies.find((i) => i.id === IND_IDEOLOGY_ID))
        simState.ideologies.push({ id: IND_IDEOLOGY_ID, name: '무소속' });
    simulate();
    refreshUI();
}
function removeIdeology(idx) {
    if (simState.ideologies.length <= 1)
        return;
    const ide = simState.ideologies[idx];
    const gone = new Set([ide.id, ...(ide.subs || []).map((s) => s.id)]);
    simState.ideologies.splice(idx, 1);
    simState.parties.forEach((p) => {
        if (gone.has(p.ideologyId))
            p.ideologyId = simState.ideologies[0].id;
    });
    reassignIdeologyRefs(gone, null);
    simulate();
    refreshUI();
}
// 이념이 지워졌을 때 파벌·무소속 의원이 가리키던 이념을 바꾼다 (toId가 null이면 파벌은 정당 이념을 따르게)
function reassignIdeologyRefs(goneIds, toId) {
    simState.parties.forEach((p) => (p.factions || []).forEach((f) => {
        if (gone(f.ideologyId))
            f.ideologyId = toId ?? p.ideologyId;
    }));
    simState.independents.forEach((ind) => {
        if (gone(ind.ideologyId))
            ind.ideologyId = toId;
    });
    function gone(id) {
        return goneIds.has(id);
    }
}
function addSubIdeology(parentId) {
    const ide = simState.ideologies.find((i) => i.id === parentId);
    if (!ide)
        return;
    if (!ide.subs)
        ide.subs = [];
    ide.subs.push({ id: Date.now(), name: i18n('sim.party.40') }); // 영어 모드면 기본 이름도 번역
    refreshUI();
}
function updateSubIdeology(parentId, subId, name) {
    const sub = simState.ideologies.find((i) => i.id === parentId)?.subs?.find((s) => s.id === subId);
    if (sub) {
        sub.name = name;
        simulate();
        refreshUI();
    }
}
function moveSubIdeology(parentId, subId, dir) {
    const subs = simState.ideologies.find((i) => i.id === parentId)?.subs;
    if (!subs)
        return;
    const i = subs.findIndex((s) => s.id === subId), j = i + dir;
    if (i < 0 || j < 0 || j >= subs.length)
        return;
    [subs[i], subs[j]] = [subs[j], subs[i]];
    simulate();
    refreshUI();
}
// 서브 이념을 지우면 그 서브를 고른 정당·파벌·무소속 의원은 부모 이념으로 돌아간다
function removeSubIdeology(parentId, subId) {
    const ide = simState.ideologies.find((i) => i.id === parentId);
    if (!ide?.subs)
        return;
    ide.subs = ide.subs.filter((s) => s.id !== subId);
    simState.parties.forEach((p) => {
        if (p.ideologyId === subId)
            p.ideologyId = parentId;
    });
    reassignIdeologyRefs(new Set([subId]), parentId);
    simulate();
    refreshUI();
}
function updateIdeology(i, k, v) {
    simState.ideologies[i][k] = v;
    simulate();
    refreshUI();
}
function moveIdeology(i, d) {
    if ((d === -1 && i > 0) || (d === 1 && i < simState.ideologies.length - 1)) {
        [simState.ideologies[i], simState.ideologies[i + d]] = [
            simState.ideologies[i + d],
            simState.ideologies[i],
        ];
        simulate();
        refreshUI();
    }
}
function addParty(chamber) {
    const flags = { inHouse: false, inSenate: false, inThird: false };
    if (chamber === 'house')
        flags.inHouse = true;
    else if (chamber === 'senate')
        flags.inSenate = true;
    else if (chamber === 'third')
        flags.inThird = true;
    else
        flags.inHouse = true; // 정당 탭 등 컨텍스트 없을 때 기본값
    // 새 정당의 기본 이념: 무소속 이념은 제외하고 마지막 일반 이념을 사용 (무소속은 목록 맨 뒤에 자동 추가되므로)
    const nonIndIdeologies = simState.ideologies.filter((i) => i.id !== IND_IDEOLOGY_ID);
    const defaultIdeologyId = nonIndIdeologies.length > 0
        ? nonIndIdeologies[nonIndIdeologies.length - 1].id
        : simState.ideologies[0]?.id;
    gameSession.send({
        type: 'party.add',
        party: {
            id: Date.now(),
            name: i18n('sim.party.41'),
            color: '#555555',
            seatsHouse: 0,
            seatsSenate: 0,
            seatsThird: 0,
            ideologyId: defaultIdeologyId,
            isRuling: false,
            ...flags,
            leaderName: '',
            leaderPhoto: '',
            logoPhoto: '',
            showLogoInStats: false,
            hideStatsPhoto: false,
            factions: [],
        },
    });
    const made = simState.parties[simState.parties.length - 1].id;
    refreshUI();
    window.HemiPartyFile?.open(made, 'base'); // 새 정당은 의석이 없어 원외 묶음에 들어가므로 바로 연다
}
function addIndependentParty() {
    if (!simState.ideologies.find((i) => i.id === IND_IDEOLOGY_ID))
        addIndependentIdeology();
    gameSession.send({
        type: 'party.add',
        party: {
            id: Date.now(),
            name: '무소속',
            color: '#999999',
            seatsHouse: 1,
            seatsSenate: 0,
            seatsThird: 0,
            ideologyId: IND_IDEOLOGY_ID,
            isRuling: false,
            inHouse: true,
            inSenate: true,
            inThird: false,
            leaderName: '',
            leaderPhoto: '',
            logoPhoto: '',
            showLogoInStats: false,
            hideStatsPhoto: false,
            factions: [],
        },
    });
    simulate();
    refreshUI();
}
// 정당 삭제 — 정당 목록에서 빼고, 그 정당을 가리키던 데이터도 함께 정리한다.
// (예전엔 연정 구성원만 지워서, 지지율(시민 · 이민자) · 지역구 성향 · 지역구 당선자 · 개표 대기 결과 · 인물 소속 등에 남아
//  여론 합계가 어긋나고, 지역구 자리에 없는 정당 의원이 남거나 개표 결과를 반영할 때 다시 끼어들었다)
// 지난 선거 기록 · 연표 · 뉴스는 그때의 기록이라 그대로 둔다.
function removeParty(i) {
    const party = simState.parties[i];
    if (!party)
        return;
    const pid = party.id;
    const same = (x) => x != null && String(x) === String(pid);
    const dropKey = (obj) => {
        if (obj && typeof obj === 'object')
            Object.keys(obj).forEach((k) => {
                if (same(k))
                    delete obj[k];
            });
    };
    // 여론 › 이민자 탭이 열려 있으면 시민 성향이 이민자 데이터와 바뀌어 있다 — 먼저 되돌린다
    try {
        window.HemiPeople?.swapOut?.();
    }
    catch (e) {
        /* 사람 모듈 없음 */
    }
    gameSession.send({ type: 'party.remove', id: pid });
    const CHS = ['house', 'senate', 'third'];
    // 이민자 성향 (js/people.js — 시민 성향과 같은 모양)
    const mig = window.HemiPeople?.opinion?.migrant;
    if (mig) {
        CHS.forEach((ch) => {
            dropKey(mig.prob?.[ch]);
            Object.values(mig.regionTendency?.[ch] || {}).forEach(dropKey);
        });
        dropKey(mig.tendencyData);
        Object.values(mig.svgTendency || {}).forEach((byCh) => Object.values(byCh || {}).forEach(dropKey));
    }
    // 인물 · 직책: 소속을 비운다 (사람은 남는다)
    (window.HemiPeople?.people || []).forEach((h) => {
        if (same(h.partyId)) {
            h.partyId = null;
            h.factionId = null;
        }
    });
    // 국민투표 입장 · 지방선거 당선자
    try {
        window.PopVote?.forgetParty?.(pid);
    }
    catch (e) {
        /* 지방선거 모듈 없음 */
    }
    try {
        window.HemiMedia?.forgetParty(pid);
    }
    catch (e) {
        /* 언론사 모듈 없음 */
    }
    simulate();
    refreshUI();
}
