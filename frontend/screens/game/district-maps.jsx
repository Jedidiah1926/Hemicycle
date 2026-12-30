// ===== 원별 지역구 분리 =====
// 지역구 표시 이름 — 따로 쓰는 원의 지도 키는 앞의 "@원/"을 떼고 보여 준다
function districtShapeLabel(key) {
    const k = String(key);
    return districtKeyOwner(k) === 'house' ? k : k.slice(districtSplitPrefix(districtKeyOwner(k)).length);
}
// 한 원의 지역구 데이터(키 → 값)를 옮기거나 지운다 — 공유 ↔ 분리 전환에 사용
function districtMoveChamberKey(ch, fromKey, toKey) {
    const moveIn = (store) => {
        if (!store) return;
        if (toKey && store[fromKey] !== undefined) store[toKey] = store[fromKey];
        delete store[fromKey];
    };
    if (toKey) {
        simState.districtSeatCounts[toKey] = simState.districtSeatCounts[toKey] || {
            house: 0,
            senate: 0,
            third: 0,
        };
        simState.districtSeatCounts[toKey][ch] = simState.districtSeatCounts[fromKey]?.[ch] || 0;
        if (simState.districtSeatCounts[toKey][ch] > 0) simState.districtGrid[ch][toKey] = true;
        const tend = simState.districtSvgTendency[fromKey]?.[ch];
        if (tend) {
            simState.districtSvgTendency[toKey] = simState.districtSvgTendency[toKey] || {
                house: {},
                senate: {},
                third: {},
            };
            simState.districtSvgTendency[toKey][ch] = tend;
        }
    }
    if (simState.districtSeatCounts[fromKey]) simState.districtSeatCounts[fromKey][ch] = 0;
    if (simState.districtSvgTendency[fromKey]) delete simState.districtSvgTendency[fromKey][ch];
    delete simState.districtGrid[ch][fromKey];
    districtMemberKeysOf(ch, fromKey).forEach((k) => {
        const n = districtSeatNoOf(ch, k);
        if (n <= 1) return;
        if (toKey) simState.districtMembers[ch][districtSeatMemberKey(toKey, n)] = simState.districtMembers[ch][k];
        delete simState.districtMembers[ch][k];
    });
    moveIn(simState.districtMembers[ch]);
    moveIn(simState.districtRegionMap[ch]);
    moveIn(simState.districtSeatResults[ch]);
    if (toKey) {
        // 이름 · 인구 · 약칭은 지도에 딸린 값이라 복사 (원래 지역구에도 그대로 남김)
        ['house', 'senate', 'third'].forEach((c) => {
            if (simState.districtNames[c]?.[fromKey] !== undefined)
                simState.districtNames[c][toKey] = simState.districtNames[c][fromKey];
        });
        if (simState.districtPopulation.house?.[fromKey] != null)
            simState.districtPopulation.house[toKey] = simState.districtPopulation.house[fromKey];
        if (simState.districtPopulation[ch]?.[fromKey] != null)
            simState.districtPopulation[ch][toKey] = simState.districtPopulation[ch][fromKey];
        if (simState.districtAbbr[fromKey] !== undefined) simState.districtAbbr[toKey] = simState.districtAbbr[fromKey];
    }
}
// 따로 쓰는 원의 지역구 키를 전부 지운다
function districtDropSplitKeys(ch) {
    const prefix = districtSplitPrefix(ch);
    const keys = new Set([
        ...(simState.districtSvgMaps[ch]?.shapes || []).map((s) => s.key),
        ...Object.keys(simState.districtSeatCounts).filter((k) => k.startsWith(prefix)),
    ]);
    keys.forEach((k) => {
        delete simState.districtSeatCounts[k];
        delete simState.districtSvgTendency[k];
        delete simState.districtAbbr[k];
        ['house', 'senate', 'third'].forEach((c) => {
            delete simState.districtGrid[c][k];
            delete simState.districtNames[c][k];
            delete simState.districtPopulation[c][k];
            districtDeleteMembers(c, k);
            delete simState.districtRegionMap[c]?.[k];
            if (simState.districtSeatResults[c]) delete simState.districtSeatResults[c][k];
        });
    });
}
// 공유 ↔ 분리 전환. 분리할 때는 지금 쓰던 하원 지도를 복사해 그대로 이어 쓰고(의석 · 당선자 · 성향 · 권역 유지),
// 그 원만의 지도를 올리면 그때 새 지도로 바뀐다. 다시 공유로 돌리면 같은 지역구(원래 이름이 같은 도형)의 값은 하원 지도로 되돌린다
function districtSetMapShare(mode) {
    const ch = viewState.districtChamber;
    if (ch === 'house' || simState.districtMapMode !== 'svg') return;
    const split = mode === 'split';
    if (!!simState.districtSvgSplit[ch] === split) return;
    const name = chamberDisplayName(ch);
    const apply = () => {
        const prefix = districtSplitPrefix(ch);
        // 지도 색 · 숫자 박스가 기대는 당선 결과를 지금 값으로 고정해 둔 뒤 키를 옮긴다
        if (!simState.districtSeatResults[ch])
            simState.districtSeatResults[ch] = JSON.parse(JSON.stringify(districtEffectiveBreakdown(ch) || {}));
        if (split) {
            const base = simState.districtSvgMap;
            simState.districtSvgMaps[ch] = base
                ? {
                      ...JSON.parse(JSON.stringify(base)),
                      shapes: base.shapes.map((sh) => ({
                          ...JSON.parse(JSON.stringify(sh)),
                          key: prefix + sh.key,
                      })),
                  }
                : null;
            (base?.shapes || []).forEach((sh) => districtMoveChamberKey(ch, sh.key, prefix + sh.key));
            simState.districtOrder[ch] = (simState.districtOrder[ch] || []).map((k) => prefix + k);
            simState.districtSvgSplit[ch] = true;
        } else {
            const houseKeys = new Set((simState.districtSvgMap?.shapes || []).map((sh) => sh.key));
            (simState.districtSvgMaps[ch]?.shapes || []).forEach((sh) => {
                const orig = districtShapeLabel(sh.key);
                if (houseKeys.has(orig)) districtMoveChamberKey(ch, sh.key, orig);
            });
            simState.districtOrder[ch] = (simState.districtOrder[ch] || [])
                .map((k) => districtShapeLabel(k))
                .filter((k) => houseKeys.has(k));
            districtDropSplitKeys(ch);
            simState.districtSvgMaps[ch] = null;
            simState.districtSvgSplit[ch] = false;
        }
        districtOrderSync(ch);
        viewState.selectedDistrictKey = null;
        const panel = document.getElementById('districtNamePanel');
        if (panel) panel.style.display = 'none';
        districtUpdateModeUI();
        districtRedrawAllMaps();
        renderDistrictListPanel();
        elecUpdateDistrictInfo();
        if (typeof renderRegionMap === 'function' && document.getElementById('regionMapWrap')?.offsetParent)
            renderRegionMap();
    };
    if (split) {
        showCustomConfirm(i18n('sim.district.1', { name, name2: name }), apply);
    } else {
        showCustomConfirm(i18n('sim.district.2', { name, name2: name }), apply);
    }
}
// 따로 쓰는 원의 지도를 새 파일로 교체
function districtSplitReplaceMap(ch, parsed) {
    const prefix = districtSplitPrefix(ch);
    const old = simState.districtSvgMaps[ch];
    districtDropSplitKeys(ch);
    simState.districtGrid[ch] = {};
    simState.districtMembers[ch] = {};
    simState.districtSeatResults[ch] = {};
    if (simState.districtRegionMap[ch]) simState.districtRegionMap[ch] = {};
    simState.districtSvgMaps[ch] = {
        viewBox: parsed.viewBox,
        ...districtSvgStrokeFields(old?.strokeColor ? old : simState.districtSvgMap),
        shapes: parsed.shapes.map((sh) => ({ ...sh, key: prefix + sh.key })),
    };
    simState.districtSvgMaps[ch].shapes.forEach((sh) => {
        simState.districtSeatCounts[sh.key] = { house: 0, senate: 0, third: 0, [ch]: 1 };
        simState.districtGrid[ch][sh.key] = true;
        const nm = districtShapeLabel(sh.key);
        ['house', 'senate', 'third'].forEach((c) => {
            simState.districtNames[c][sh.key] = nm;
        });
    });
    simState.districtOrder[ch] = [];
    districtOrderSync(ch);
    viewState.selectedDistrictKey = null;
    const panel = document.getElementById('districtNamePanel');
    if (panel) panel.style.display = 'none';
    districtUpdateModeUI();
    districtRenderMap();
    renderDistrictListPanel();
    elecUpdateDistrictInfo();
}
// 하원 지도를 새로 올릴 때 따로 쓰는 원의 지역구 데이터를 잠시 떼어 두었다가 되돌린다
function districtSplitSnapshot() {
    const snap = {};
    ['senate', 'third'].forEach((ch) => {
        if (!simState.districtSvgSplit[ch]) return;
        const prefix = districtSplitPrefix(ch);
        const pick = (store) => Object.fromEntries(Object.entries(store || {}).filter(([k]) => k.startsWith(prefix)));
        snap[ch] = {
            seatCounts: pick(simState.districtSeatCounts),
            tendency: pick(simState.districtSvgTendency),
            abbr: pick(simState.districtAbbr),
            grid: pick(simState.districtGrid[ch]),
            members: pick(simState.districtMembers[ch]),
            order: [...(simState.districtOrder[ch] || [])],
            seatResults: pick(simState.districtSeatResults[ch]),
            region: pick(simState.districtRegionMap[ch]),
            names: Object.fromEntries(['house', 'senate', 'third'].map((c) => [c, pick(simState.districtNames[c])])),
            population: Object.fromEntries(
                ['house', 'senate', 'third'].map((c) => [c, pick(simState.districtPopulation[c])])
            ),
        };
    });
    return snap;
}
function districtSplitRestore(snap) {
    Object.entries(snap || {}).forEach(([ch, d]) => {
        Object.assign(simState.districtSeatCounts, d.seatCounts);
        Object.assign(simState.districtSvgTendency, d.tendency);
        Object.assign(simState.districtAbbr, d.abbr);
        simState.districtGrid[ch] = { ...d.grid };
        simState.districtMembers[ch] = { ...d.members };
        simState.districtOrder[ch] = d.order;
        simState.districtSeatResults[ch] = { ...d.seatResults };
        simState.districtRegionMap[ch] = { ...(simState.districtRegionMap[ch] || {}), ...d.region };
        ['house', 'senate', 'third'].forEach((c) => {
            Object.assign(simState.districtNames[c], d.names[c]);
            Object.assign(simState.districtPopulation[c], d.population[c]);
        });
    });
}

// 지금 원에 이미 지역구가 있으면 새 지도로 바꾸기 전에 묻는다 — 업로드 · 맵 프리셋이 함께 씀
function districtConfirmReplaceMap(proceed, cancel) {
    const own = viewState.districtChamber !== 'house' && simState.districtSvgSplit[viewState.districtChamber];
    const hasExisting = own
        ? !!simState.districtSvgMaps[viewState.districtChamber]
        : simState.districtMapMode === 'svg' ||
          ['house', 'senate', 'third'].some((c) => Object.keys(simState.districtGrid[c] || {}).length > 0);
    if (!hasExisting) {
        proceed();
        return;
    }
    showCustomConfirm(
        own
            ? i18n('sim.district.3', { districtChamber: chamberDisplayName(viewState.districtChamber) })
            : i18n('sim.district.4'),
        proceed,
        cancel
    );
}
// 지역구 지도 업로드 — 맵 메이커의 .jsx(지도 모양만) 또는 지역구 프리셋 .hemimap(지도 · 이름 · 의석 · 인구 · 권역)
async function districtSvgUpload(input) {
    const file = input.files?.[0];
    if (!file) return;
    let text;
    try {
        text = window.HemiFile ? await window.HemiFile.readText(file) : await file.text();
    } catch (e) {
        input.value = '';
        showCustomAlert(i18n('sim.district.5'));
        return;
    }
    let obj = null;
    if (/^\s*[{\[]/.test(text)) {
        try {
            obj = JSON.parse(text);
        } catch (e) {
            obj = null;
        }
    }
    if (obj) {
        input.value = '';
        if (isDistrictPreset(obj)) {
            const go = () => {
                if (applyDistrictPreset(obj)) document.getElementById('districtSvgFileName').textContent = file.name;
            };
            const has = districtPresetHasData();
            if (!has) {
                go();
                return;
            }
            showCustomConfirm(i18n('sim.district.6'), go, () => {});
            return;
        }
        if (obj.parliament || obj.data) {
            showCustomAlert(i18n('sim.district.7'));
            return;
        }
        showCustomAlert(i18n('sim.district.8'));
        return;
    }
    districtConfirmReplaceMap(
        () => districtSvgUploadProceed(input, file, text),
        () => {
            input.value = '';
        }
    );
}

function districtSvgUploadProceed(input, file, text) {
    const parsed = parseDistrictJsx(text);
    input.value = '';
    if (parsed.shapes.length === 0) {
        showCustomAlert(i18n('sim.district.9'));
        return;
    }
    districtApplyMapData(parsed);
}

// 지도({ viewBox, shapes })를 지금 원의 지역구 지도로 — 업로드 · 맵 프리셋(js/mappresets.js)이 함께 씀
// labels: { [도형 키]: { name, abbr } } — 맵 프리셋은 지역구 이름 · 약칭도 함께 넣는다
function districtApplyMapData(parsed, labels) {
    const { viewBox, shapes } = parsed;
    // 따로 쓰는 원의 지도: 그 원의 지역구만 새 지도로 바꾼다
    if (viewState.districtChamber !== 'house' && simState.districtSvgSplit[viewState.districtChamber]) {
        districtSplitReplaceMap(viewState.districtChamber, parsed);
        if (labels) {
            const prefix = districtSplitPrefix(viewState.districtChamber);
            Object.entries(labels).forEach(([k, l]) => {
                if (l.name)
                    ['house', 'senate', 'third'].forEach((c) => {
                        simState.districtNames[c][prefix + k] = l.name;
                    });
                if (l.abbr) simState.districtAbbr[prefix + k] = l.abbr;
            });
            districtRenderMap();
            renderDistrictListPanel();
        }
        return;
    }
    {
        // 하원(공용) 지도: 따로 쓰는 원의 지도와 지역구 데이터는 그대로 둔다
        const keptSplit = districtSplitSnapshot();

        simState.districtSvgMap = { viewBox, ...districtSvgStrokeFields(simState.districtSvgMap), shapes };
        simState.districtMapMode = 'svg';
        simState.districtSeatCounts = {};
        simState.districtSvgTendency = {};
        simState.districtAbbr = {};
        simState.districtSeatResults = { house: {}, senate: {}, third: {} };
        ['house', 'senate', 'third'].forEach((ch) => {
            simState.districtGrid[ch] = {};
            simState.districtNames[ch] = {};
            simState.districtPopulation[ch] = {};
            simState.districtMembers[ch] = {};
        });
        shapes.forEach((s) => {
            // 기본값: 하원은 1석, 상원/삼원은 해당 원이 존재하면 1석 (뒤에서 지역구별로 조정 가능)
            simState.districtSeatCounts[s.key] = {
                house: 1,
                senate: hasSenateChamber() && !simState.districtSvgSplit.senate ? 1 : 0,
                third: hasThirdChamber() && !simState.districtSvgSplit.third ? 1 : 0,
            };
            ['house', 'senate', 'third'].forEach((ch) => {
                if (simState.districtSeatCounts[s.key][ch] > 0) simState.districtGrid[ch][s.key] = true;
                simState.districtNames[ch][s.key] = labels?.[s.key]?.name || s.key;
            });
            if (labels?.[s.key]?.abbr) simState.districtAbbr[s.key] = labels[s.key].abbr;
        });
        districtSplitRestore(keptSplit);
        ['house', 'senate', 'third'].forEach((ch) => districtOrderSync(ch));
        viewState.selectedDistrictKey = null;
        document.getElementById('districtNamePanel').style.display = 'none';

        districtUpdateModeUI();
        districtRenderMap();
        renderDistrictListPanel();
        elecUpdateDistrictInfo();
    }
}

// 지역구 지도 테두리 색 — 라이트/다크는 테마에 맞춘 고정색(바꿀 수 없음), 네온만 사용자가 고른 색
const DISTRICT_STROKE_LIGHT = '#A3A3A3';
const DISTRICT_STROKE_DARK = '#5C6370';
function districtStrokeLocked() {
    return document.documentElement.getAttribute('data-theme-family') === 'modern';
}
// 지역구 약칭 글씨(흰 글씨)의 테두리 색 — 라이트/다크는 고정색, 네온만 사용자가 고른 색(없으면 지도 테두리 색)
const DISTRICT_ABBR_STROKE_LIGHT = '#52525B';
const DISTRICT_ABBR_STROKE_DARK = '#404245';
function districtSvgEffectiveAbbrStroke(map) {
    const mode = document.documentElement.getAttribute('data-theme-mode');
    if (mode === 'light') return DISTRICT_ABBR_STROKE_LIGHT;
    if (mode === 'dark') return DISTRICT_ABBR_STROKE_DARK;
    if (map && map.abbrStrokeMode === 'theme' && map.abbrStrokeRel) return districtStrokeFromRel(map.abbrStrokeRel);
    return (map && map.abbrStrokeColor) || districtSvgEffectiveStroke(map);
}
function districtSvgEffectiveStroke(map) {
    const mode = document.documentElement.getAttribute('data-theme-mode');
    if (mode === 'light') return DISTRICT_STROKE_LIGHT;
    if (mode === 'dark') return DISTRICT_STROKE_DARK;
    if (map && map.strokeMode === 'theme' && map.strokeRel) return districtStrokeFromRel(map.strokeRel);
    return (map && map.strokeColor) || '#00ffff';
}

// 네온 테두리 · 글씨 테두리 색의 두 방식 (1.6.9)
//   직접 지정(기본) — 고른 색 그대로.
//   테마 색 비례 — 고른 색을 "지금 테마 색에서 색상을 얼마나 돌리고, 채도 · 밝기를 몇 배로 했는지"로 기억해 두었다가
//                  테마 색이 바뀌면 같은 비율로 새 색을 만든다 (테마 색과 같게 고르면 늘 테마 색을 그대로 따라감)
function districtThemeBaseColor() {
    let v = '';
    try {
        v = getComputedStyle(document.documentElement).getPropertyValue('--tno-neon').trim();
    } catch (e) {}
    if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(v))
        return (
            '#' +
            HemiGameUI.joinViews(
                v
                    .slice(1)
                    .split('')
                    .map((c) => c + c),
                ''
            )
        ).toLowerCase();
    const m = v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (m)
        return (
            '#' +
            HemiGameUI.joinViews(
                [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, +n)).toString(16).padStart(2, '0')),
                ''
            )
        );
    return (typeof getThemeColor === 'function' ? getThemeColor() : '#00ffff').toLowerCase();
}
function districtHexToHsl(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    const r = ((n >> 16) & 255) / 255,
        g = ((n >> 8) & 255) / 255,
        b = (n & 255) / 255;
    const max = Math.max(r, g, b),
        min = Math.min(r, g, b),
        l = (max + min) / 2;
    let h = 0,
        sat = 0;
    if (max !== min) {
        const d = max - min;
        sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h *= 60;
    }
    return { h, s: sat, l };
}
function districtHslToHex(h, sat, l) {
    h = ((h % 360) + 360) % 360;
    sat = Math.max(0, Math.min(1, sat));
    l = Math.max(0, Math.min(1, l));
    const k = (n) => (n + h / 30) % 12,
        a = sat * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return (
        '#' +
        HemiGameUI.joinViews(
            [f(0), f(8), f(4)].map((x) =>
                Math.round(x * 255)
                    .toString(16)
                    .padStart(2, '0')
            ),
            ''
        )
    );
}
// 색 → 지금 테마 색 기준의 비율 { h: 색상 차(도), s · l: 채도 · 밝기 배율 (테마 색이 무채색 · 검정이면 절대값 sa · la) }
function districtStrokeRelFrom(color) {
    const b = districtHexToHsl(districtThemeBaseColor()),
        c = districtHexToHsl(color);
    return {
        h: Math.round(((((c.h - b.h) % 360) + 360) % 360) * 10) / 10,
        s: b.s > 0.02 ? Math.round((c.s / b.s) * 1000) / 1000 : null,
        sa: Math.round(c.s * 1000) / 1000,
        l: b.l > 0.02 ? Math.round((c.l / b.l) * 1000) / 1000 : null,
        la: Math.round(c.l * 1000) / 1000,
    };
}
function districtStrokeFromRel(rel) {
    const b = districtHexToHsl(districtThemeBaseColor());
    const sat = rel.s != null && b.s > 0.02 ? b.s * rel.s : (rel.sa ?? b.s);
    const l = rel.l != null && b.l > 0.02 ? b.l * rel.l : (rel.la ?? b.l);
    return districtHslToHex(b.h + (+rel.h || 0), sat, l);
}
// 비율을 사람이 읽는 글로: "색상 +20° · 채도 ×0.80 · 밝기 ×1.10" (테마 색 그대로면 "테마 색 그대로")
function districtStrokeRelText(rel) {
    if (!rel) return '';
    const parts = [];
    const h = (((+rel.h || 0) + 180) % 360) - 180;
    if (Math.abs(h) >= 0.5) parts.push(i18n('sim.district.10') + ' ' + (h > 0 ? '+' : '') + Math.round(h) + '°');
    if (rel.s == null) parts.push(i18n('sim.district.11') + ' ' + Math.round((rel.sa || 0) * 100) + '%');
    else if (Math.abs(rel.s - 1) >= 0.005) parts.push(i18n('sim.district.11') + ' ×' + rel.s.toFixed(2));
    if (rel.l == null) parts.push(i18n('sim.district.12') + ' ' + Math.round((rel.la || 0) * 100) + '%');
    else if (Math.abs(rel.l - 1) >= 0.005) parts.push(i18n('sim.district.12') + ' ×' + rel.l.toFixed(2));
    return parts.length ? parts.join(' · ') : i18n('sim.district.13');
}
// 지도를 새로 올리거나 바꿀 때 이어 쓸 테두리 설정 (색 · 방식 · 비율)
function districtSvgStrokeFields(src) {
    return {
        strokeColor: src?.strokeColor || '#00ffff',
        abbrStrokeColor: src?.abbrStrokeColor || null,
        ...(src?.strokeMode === 'theme' && src.strokeRel
            ? { strokeMode: 'theme', strokeRel: { ...src.strokeRel } }
            : {}),
        ...(src?.abbrStrokeMode === 'theme' && src.abbrStrokeRel
            ? { abbrStrokeMode: 'theme', abbrStrokeRel: { ...src.abbrStrokeRel } }
            : {}),
    };
}
// 방식 고르기 — which: 'stroke'(지도 테두리) · 'abbr'(약칭 글씨 테두리), mode: 'custom' · 'theme'
function districtSvgSetStrokeMode(which, mode) {
    if (districtStrokeLocked()) {
        districtUpdateModeUI();
        return;
    }
    const map = districtSvgMapFor(viewState.districtChamber);
    if (!map) return;
    const modeKey = which === 'abbr' ? 'abbrStrokeMode' : 'strokeMode',
        relKey = which === 'abbr' ? 'abbrStrokeRel' : 'strokeRel';
    const colorKey = which === 'abbr' ? 'abbrStrokeColor' : 'strokeColor';
    const cur = which === 'abbr' ? districtSvgEffectiveAbbrStroke(map) : districtSvgEffectiveStroke(map);
    if (mode === 'theme') {
        map[modeKey] = 'theme';
        map[relKey] = districtStrokeRelFrom(cur); // 지금 보이는 색에서 시작 → 바꿔도 당장은 같은 색
    } else {
        delete map[modeKey];
        delete map[relKey];
        map[colorKey] = cur; // 지금 테마로 계산된 색을 그대로 고정
    }
    districtUpdateModeUI();
    districtRenderMap();
}
// 테마 색이 바뀌면(설정 · 다른 탭 · 테마 모드 전환) 비례 방식인 지도를 다시 그림
window.addEventListener('hemi-theme-color', () => {
    const maps = [simState.districtSvgMap, simState.districtSvgMaps?.senate, simState.districtSvgMaps?.third];
    if (!maps.some((m) => m && (m.strokeMode === 'theme' || m.abbrStrokeMode === 'theme'))) return;
    try {
        districtUpdateModeUI();
        withHiddenMapsLater(districtRenderMap);
    } catch (e) {}
});

function districtSvgSetStrokeColor(color) {
    if (districtStrokeLocked()) {
        districtUpdateModeUI();
        return;
    }
    const map = districtSvgMapFor(viewState.districtChamber);
    if (!map) return;
    map.strokeColor = color;
    if (map.strokeMode === 'theme') map.strokeRel = districtStrokeRelFrom(color);
    districtUpdateModeUI();
    districtRenderMap();
}

function districtSvgSetStrokeColorHex(hex) {
    const v = hex.trim().startsWith('#') ? hex.trim() : '#' + hex.trim();
    if (typeof isValidHexColor === 'function' ? !isValidHexColor(v) : !/^#[0-9a-fA-F]{6}$/.test(v)) {
        districtUpdateModeUI(); // 잘못된 값이면 원래 값으로 되돌림
        return;
    }
    districtSvgSetStrokeColor(v);
}

// 지역구 테두리 색을 현재 사이트 테마 색(설정에서 고른 색)과 동일하게 맞춤
function districtSvgSyncStrokeColorWithTheme() {
    if (districtStrokeLocked()) return;
    districtSvgSetStrokeColor(districtThemeBaseColor());
}

function districtSvgSetAbbrStrokeColor(color) {
    if (districtStrokeLocked()) {
        districtUpdateModeUI();
        return;
    } // 라이트/다크는 고정색
    const map = districtSvgMapFor(viewState.districtChamber);
    if (!map) return;
    map.abbrStrokeColor = color;
    if (map.abbrStrokeMode === 'theme') map.abbrStrokeRel = districtStrokeRelFrom(color);
    districtUpdateModeUI();
    districtRenderMap();
}

function districtSvgSetAbbrStrokeColorHex(hex) {
    const v = hex.trim().startsWith('#') ? hex.trim() : '#' + hex.trim();
    if (typeof isValidHexColor === 'function' ? !isValidHexColor(v) : !/^#[0-9a-fA-F]{6}$/.test(v)) {
        districtUpdateModeUI(); // 잘못된 값이면 원래 값으로 되돌림
        return;
    }
    districtSvgSetAbbrStrokeColor(v);
}

// 글씨 테두리 색을 현재 사이트 테마 색(설정에서 고른 색)과 동일하게 맞춤
function districtSvgSyncAbbrStrokeColorWithTheme() {
    districtSvgSetAbbrStrokeColor(districtThemeBaseColor());
}

// 예전 그리드(육각형) 세이브 → 지도 방식 데이터로 변환: 칸 하나가 1석짜리 지역구, 이름 · 인구 · 당선자 · 순서는 그대로,
// 칸별 성향(정당 → 강도)은 지역구가 있는 원마다 복사. 지도 파일이 없으니 국가 › 지역구 지도에서 지도를 올리면 새 지도로 대체된다
function migrateHexDistrictsToMap(hexTendency) {
    const chs = ['house', 'senate', 'third'];
    const keys = new Set();
    chs.forEach((ch) => Object.keys(simState.districtGrid[ch] || {}).forEach((k) => keys.add(k)));
    if (!keys.size) return;
    const tend = hexTendency && typeof hexTendency === 'object' ? hexTendency : {};
    keys.forEach((k) => {
        const seats = {};
        chs.forEach((ch) => {
            seats[ch] = simState.districtGrid[ch]?.[k] ? 1 : 0;
        });
        simState.districtSeatCounts[k] = seats;
        chs.forEach((ch) => {
            if (!seats[ch]) return;
            Object.keys(tend).forEach((pid) => {
                const v = tend[pid]?.[k];
                if (v === undefined) return;
                simState.districtSvgTendency[k] = simState.districtSvgTendency[k] || {};
                simState.districtSvgTendency[k][ch] = simState.districtSvgTendency[k][ch] || {};
                simState.districtSvgTendency[k][ch][pid] = v;
            });
        });
    });
}

function setDistrictMapMode(mode) {
    if (mode !== 'svg' || mode === simState.districtMapMode) return; // 그리드 방식은 삭제됨 — 예전 호출 호환용
    simState.districtMapMode = 'svg';
    viewState.selectedDistrictKey = null;
    document.getElementById('districtNamePanel').style.display = 'none';
    districtUpdateModeUI();
    districtRenderMap();
    renderDistrictListPanel();
    elecUpdateDistrictInfo();
}

function districtSvgSetSeats(key, chamber, value) {
    const n = Math.max(0, parseInt(value) || 0);
    simState.districtSeatCounts[key] = simState.districtSeatCounts[key] || { house: 0, senate: 0, third: 0 };
    simState.districtSeatCounts[key][chamber] = n;
    if (n > 0) {
        simState.districtGrid[chamber][key] = true;
        districtDeleteMembers(chamber, key, n + 1); // 의석을 줄이면 남는 자리의 당선자는 정리
    } else {
        districtDeleteMembers(chamber, key);
        delete simState.districtGrid[chamber][key];
        if (simState.districtSeatResults[chamber]) delete simState.districtSeatResults[chamber][key];
    }
    districtOrderSync(chamber);
    districtRenderNamePanel(); // 성향 섹션이 늘거나 줄 수 있으므로 패널도 갱신
    districtRenderMap();
    renderDistrictListPanel();
    elecUpdateDistrictInfo();
}

// "전체에 반영" (성향 탭, 지지율 탭과 같은 방식) — 켜져 있으면 한 원에서 지역구 성향(%)을 바꿀 때
// 같은 지역구의 다른 원에도 그대로 반영 (원마다 지역구 성향을 독립적으로 관리하기 때문에 필요)
viewState.tendencySvgSyncAll = false;

function tendencySvgPropagateValue(key, fromChamber, partyId, value) {
    chamberList().forEach((c) => {
        if (c === fromChamber) return;
        simState.districtSvgTendency[key] = simState.districtSvgTendency[key] || {
            house: {},
            senate: {},
            third: {},
        };
        simState.districtSvgTendency[key][c] = simState.districtSvgTendency[key][c] || {};
        simState.districtSvgTendency[key][c][partyId] = value;
    });
}

// 지역구 하나의 실제로 쓰이는 성향 — 지역구에 따로 정한 값(하나라도 0보다 크면)이 우선, 없으면 속한 권역의 성향
// 반환 { values: {partyId: pct}, source: 'district' | 'region' | null, region }
const tendencyHasAny = (obj) => !!obj && Object.values(obj).some((v) => (Number(v) || 0) > 0);
function setDistrictNoise(v) {
    const n = Number(v);
    simState.districtNoise = Number.isFinite(n) ? Math.max(0, Math.min(50, Math.round(n * 10) / 10)) : 15;
    const ni = document.getElementById('districtNoiseInput');
    if (ni) ni.value = simState.districtNoise;
}
function districtTendencyFor(key, chamber) {
    const own = simState.districtSvgTendency[key]?.[chamber];
    if (tendencyHasAny(own)) return { values: own, source: 'district', region: null };
    const rid = simState.districtRegionMap[chamber]?.[key];
    const region = rid != null ? (simState.regions[chamber] || []).find((r) => String(r.id) === String(rid)) : null;
    const rt = region ? simState.regionTendency[chamber]?.[region.id] : null;
    if (tendencyHasAny(rt)) return { values: rt, source: 'region', region };
    return { values: {}, source: null, region };
}
const districtTendencyValue = (key, chamber, partyId) => Number(districtTendencyFor(key, chamber).values[partyId]) || 0;
// 지역구 하나의 무당층(%) — 지역구에 따로 정한 값이 있으면 그 값, 없으면 권역 성향을 쓸 때 권역 값
function districtUndecidedFor(key, chamber) {
    const own = simState.districtUndecided[key]?.[chamber];
    if (own != null && own !== '') return Math.max(0, Number(own) || 0);
    const eff = districtTendencyFor(key, chamber);
    if (eff.source === 'region' && eff.region)
        return Math.max(0, Number(simState.regionUndecided[chamber]?.[eff.region.id]) || 0);
    return 0;
}
function districtSetUndecided(key, chamber, value) {
    const v = Math.max(0, Math.min(100, parseFloat(value) || 0));
    simState.districtUndecided[key] = simState.districtUndecided[key] || {};
    simState.districtUndecided[key][chamber] = v;
    if (viewState.tendencySvgSyncAll)
        chamberList().forEach((c) => {
            simState.districtUndecided[key][c] = v;
        });
}
function regionSetUndecided(chamber, regionId, value) {
    simState.regionUndecided[chamber] = simState.regionUndecided[chamber] || {};
    simState.regionUndecided[chamber][regionId] = Math.max(0, Math.min(100, parseFloat(value) || 0));
}
// 무당층 S를 정당들(ids)에 나눠 scores에 더한다 — 여론 › 지지율의 무당파와 같은 식:
//   r = 0~1 난수 · 무작위 몫 S·r는 정당마다 난수 u로, 지지 몫 S·(1−r)는 성향 × 친화도(0.5~1.5 난수) 비율로
// 성향이 0인 정당은 받지 않는다 (무당층만으로 당선되지 않게) — 성향을 정한 정당이 하나도 없으면 모두 받음
function districtSpreadUndecided(scores, ids, S) {
    if (!(S > 0) || !ids.length) return scores;
    const anyPos = ids.some((id) => (scores[id] || 0) > 0);
    const pool = anyPos ? ids.filter((id) => (scores[id] || 0) > 0) : ids;
    const r = gameSession.random();
    const u = pool.map(() => gameSession.random()),
        uSum = u.reduce((a, b) => a + b, 0) || 1;
    const wa = pool.map((id) => Math.max(0, scores[id] || 0) * (0.5 + gameSession.random())),
        waSum = wa.reduce((a, b) => a + b, 0);
    const out = { ...scores };
    pool.forEach((id, i) => {
        out[id] =
            (out[id] || 0) +
            (S * r * u[i]) / uSum +
            (waSum > 0 ? (S * (1 - r) * wa[i]) / waSum : (S * (1 - r)) / pool.length);
    });
    return out;
}
function regionSetTendency(chamber, regionId, partyId, value) {
    const v = Math.max(0, Math.min(100, parseFloat(value) || 0));
    simState.regionTendency[chamber] = simState.regionTendency[chamber] || {};
    simState.regionTendency[chamber][regionId] = simState.regionTendency[chamber][regionId] || {};
    simState.regionTendency[chamber][regionId][partyId] = v;
}
// 권역에 속한 지역구들의 따로 정한 성향을 지워, 모두 권역 성향을 따르게 한다
function regionClearDistrictTendencies(chamber, regionId) {
    const keys = Object.keys(simState.districtRegionMap[chamber] || {}).filter(
        (k) =>
            String(simState.districtRegionMap[chamber][k]) === String(regionId) &&
            tendencyHasAny(simState.districtSvgTendency[k]?.[chamber])
    );
    if (!keys.length) return;
    showCustomConfirm(i18n('sim.district.14', { keys: keys.length }), () => {
        keys.forEach((k) => {
            if (simState.districtSvgTendency[k]) simState.districtSvgTendency[k][chamber] = {};
        });
        tendencyRenderMaps();
    });
}

function districtSvgSetTendency(key, chamber, partyId, value) {
    const v = Math.max(0, Math.min(100, parseFloat(value) || 0));
    simState.districtSvgTendency[key] = simState.districtSvgTendency[key] || { house: {}, senate: {}, third: {} };
    simState.districtSvgTendency[key][chamber] = simState.districtSvgTendency[key][chamber] || {};
    simState.districtSvgTendency[key][chamber][partyId] = v;
    if (viewState.tendencySvgSyncAll) tendencySvgPropagateValue(key, chamber, partyId, v);
}

// "전체에 반영" 체크박스 — 켜는 순간 현재 선택된 지역구의 현재 원 값을 다른 모든 원에 즉시 동기화
function onTendencySvgSyncAllChange(checked) {
    viewState.tendencySvgSyncAll = checked;
    if (checked && viewState.selectedDistrictKey) {
        const key = viewState.selectedDistrictKey;
        const store = simState.districtSvgTendency[key]?.[viewState.tendencySvgChamber] || {};
        Object.keys(store).forEach((partyId) =>
            tendencySvgPropagateValue(key, viewState.tendencySvgChamber, partyId, store[partyId])
        );
        tendencyRenderMaps();
    }
}

// 지도에 잘못 섞여 들어온 도형(예: 배경/틀 사각형)을 통째로 제거 — 지도 자체에서 삭제되며 복구 불가
function districtSvgRemoveShape(key) {
    const owner = districtKeyOwner(key);
    const map = owner === 'house' ? simState.districtSvgMap : simState.districtSvgMaps[owner];
    if (!map) return;
    showCustomConfirm(i18n('sim.district.15', { key: simState.districtNames.house[key] || key }), () => {
        map.shapes = map.shapes.filter((s) => s.key !== key);
        delete simState.districtSeatCounts[key];
        delete simState.districtSvgTendency[key];
        delete simState.districtUndecided[key];
        delete simState.districtAbbr[key];
        ['house', 'senate', 'third'].forEach((ch) => {
            delete simState.districtGrid[ch][key];
            delete simState.districtNames[ch][key];
            delete simState.districtPopulation[ch][key];
            districtDeleteMembers(ch, key);
            if (simState.districtSeatResults[ch]) delete simState.districtSeatResults[ch][key];
            districtOrderSync(ch);
        });
        if (viewState.selectedDistrictKey === key) viewState.selectedDistrictKey = null;
        document.getElementById('districtNamePanel').style.display = 'none';
        districtUpdateModeUI();
        districtRenderMap();
        renderDistrictListPanel();
        elecUpdateDistrictInfo();
    });
}

// SVG 지역구의 이름은 세 원이 공유하므로 house/senate/third 이름 저장소에 동시 반영
function districtSvgSetName(name) {
    if (!viewState.selectedDistrictKey) return;
    const key = viewState.selectedDistrictKey;
    ['house', 'senate', 'third'].forEach((ch) => {
        if (name.trim()) simState.districtNames[ch][key] = name.trim();
        else delete simState.districtNames[ch][key];
    });
    renderDistrictListPanel();
}

// 지역구 약칭 — 설정하면 지도에서 그 지역구 도형 가운데에 표시됨 (이름과 마찬가지로 원 구분 없이 공유)
function districtSvgSetAbbr(abbr) {
    if (!viewState.selectedDistrictKey) return;
    const key = viewState.selectedDistrictKey;
    if (abbr.trim()) simState.districtAbbr[key] = abbr.trim();
    else delete simState.districtAbbr[key];
    districtRenderMap();
}

function districtSetMode(mode) {
    viewState.districtMode = mode;
    const addBtn = document.getElementById('districtModeAdd');
    const remBtn = document.getElementById('districtModeRemove');
    const nameBtn = document.getElementById('districtModeName');
    const noneBtn = document.getElementById('districtModeNone');
    if (addBtn) {
        addBtn.style.background = mode === 'add' ? '#0a2a1a' : 'transparent';
        addBtn.style.color = mode === 'add' ? '#00cc66' : '#336644';
        addBtn.style.borderColor = mode === 'add' ? '#00cc66' : '#336644';
        addBtn.style.boxShadow = mode === 'add' ? '0 0 8px #00cc6688' : 'none';
    }
    if (remBtn) {
        remBtn.style.background = mode === 'remove' ? '#2a0a0a' : 'transparent';
        remBtn.style.color = mode === 'remove' ? '#cc3333' : '#663333';
        remBtn.style.borderColor = mode === 'remove' ? '#cc3333' : '#663333';
        remBtn.style.boxShadow = mode === 'remove' ? '0 0 8px #cc333388' : 'none';
    }
    if (nameBtn) {
        nameBtn.style.background = mode === 'name' ? '#2a2a0a' : 'transparent';
        nameBtn.style.color = mode === 'name' ? '#cccc33' : '#666633';
        nameBtn.style.borderColor = mode === 'name' ? '#cccc33' : '#666633';
        nameBtn.style.boxShadow = mode === 'name' ? '0 0 8px #cccc3388' : 'none';
    }
    if (noneBtn) {
        noneBtn.style.background = mode === 'none' ? '#1a1a1a' : 'transparent';
        noneBtn.style.color = mode === 'none' ? '#aaa' : '#555';
        noneBtn.style.borderColor = mode === 'none' ? '#888' : '#444';
    }
    const namePanel = document.getElementById('districtNamePanel');
    if (namePanel) {
        if (mode !== 'name') {
            namePanel.style.display = 'none';
            viewState.selectedDistrictKey = null;
        }
    }
    const cvs = document.getElementById('districtCanvas');
    if (cvs)
        cvs.style.cursor =
            mode === 'none' ? 'grab' : mode === 'remove' ? 'cell' : mode === 'name' ? 'pointer' : 'crosshair';
    districtRenderMap();
}

function districtRenderNamePanel() {
    const panel = document.getElementById('districtNamePanel');
    if (!panel || !viewState.selectedDistrictKey) {
        if (panel) panel.style.display = 'none';
        return;
    }
    panel.style.display = '';
    const key = viewState.selectedDistrictKey;

    if (simState.districtMapMode !== 'svg') {
        // 구 지역구(육각형): 이름만 입력
        HemiGameUI.surface(
            panel,
            <>
                {'\n                    '}
                <div style={{ color: '#888', fontSize: '0.78rem', marginBottom: '5px' }}>
                    {i18n('sim.district.16')} <span style={{ color: '#666' }}>({key})</span>
                </div>
                {'\n                    '}
                <input
                    type="text"
                    placeholder={i18n('sim.district.17')}
                    defaultValue={String(simState.districtNames[viewState.districtChamber][key] || '')}
                    style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        background: '#000',
                        border: '1px solid #665500',
                        color: 'var(--tno-gold)',
                        fontFamily: 'inherit',
                        fontSize: '0.9rem',
                        padding: '6px',
                    }}
                    onInput={HemiGameUI.handle((field) => districtSetName(field.value))}
                />
                {'\n                    '}
                {districtPopulationInputHtml(viewState.districtChamber, key, { marginTop: '6px' })}
                {'\n                '}
            </>
        );
        return;
    }

    // 뉴 지역구(SVG): 이름 + 의석 수(하원/상원/삼원). 정당별 성향(%)은 '성향' 탭에서 이 지도를 직접 클릭해 편집한다
    // 원별로 지도를 나눴다면 이 지역구가 든 지도를 쓰는 원만 보여 준다
    const chambers = districtChambersForKey(key);
    const chLabel = {
        house: document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5'),
        senate: document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6'),
        third: document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7'),
    };
    const seats = simState.districtSeatCounts[key] || { house: 0, senate: 0, third: 0 };
    const activeChambers = chambers.filter((ch) => (seats[ch] || 0) > 0);

    HemiGameUI.surface(
        panel,
        <>
            {'\n                '}
            <div style={{ color: '#888', fontSize: '0.78rem', marginBottom: '5px' }}>
                {i18n('sim.district.16')} <span style={{ color: '#666' }}>({districtShapeLabel(key)})</span>
            </div>
            {'\n                '}
            <input
                type="text"
                placeholder={i18n('sim.district.17')}
                defaultValue={String(simState.districtNames.house[key] || '')}
                style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#000',
                    border: '1px solid #665500',
                    color: 'var(--tno-gold)',
                    fontFamily: 'inherit',
                    fontSize: '0.9rem',
                    padding: '6px',
                    marginBottom: '8px',
                }}
                onInput={HemiGameUI.handle((field) => districtSvgSetName(field.value))}
            />
            {'\n                '}
            <input
                type="text"
                placeholder={i18n('sim.district.18')}
                defaultValue={String(simState.districtAbbr[key] || '')}
                maxLength="6"
                style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#000',
                    border: '1px solid #333',
                    color: 'var(--tno-text)',
                    fontFamily: 'inherit',
                    fontSize: '0.85rem',
                    padding: '6px',
                    marginBottom: '8px',
                }}
                onInput={HemiGameUI.handle((field) => districtSvgSetAbbr(field.value))}
            />
            {'\n                '}
            {districtPopulationInputHtml('house', key, { marginBottom: '8px' })}
            {'\n                '}
            <div style={{ color: '#666', fontSize: '0.72rem', marginBottom: '4px' }}>{i18n('sim.district.19')}</div>
            {'\n                '}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${chambers.length},1fr)`,
                    gap: '6px',
                    marginBottom: '10px',
                }}
            >
                {'\n                    '}
                {chambers.map((ch) => (
                    <>
                        {'\n                        '}
                        <div>
                            {'\n                            '}
                            <div
                                style={{
                                    fontSize: '0.72rem',
                                    color: '#666',
                                    marginBottom: '3px',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {chLabel[ch]}
                            </div>
                            {'\n                            '}
                            <input
                                type="number"
                                min="0"
                                defaultValue={String((seats[ch] || 0) ?? '')}
                                style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    background: '#000',
                                    border: '1px solid #333',
                                    color: 'var(--tno-neon)',
                                    fontFamily: 'inherit',
                                    fontSize: '0.85rem',
                                    padding: '5px',
                                    textAlign: 'center',
                                }}
                                ref={HemiGameUI.onCommit((field) => districtSvgSetSeats(key, ch, field.value))}
                            />
                            {'\n                        '}
                        </div>
                        {'\n                    '}
                    </>
                ))}
                {'\n                '}
            </div>
            {'\n                '}
            {activeChambers.length ? districtManualSeatsHtml(key, activeChambers, chLabel) : ''}
            {'\n                '}
            {activeChambers.length === 0 ? (
                <div
                    style={{
                        color: '#444',
                        fontSize: '0.78rem',
                        textAlign: 'center',
                        padding: '10px',
                        borderTop: '1px solid #222',
                    }}
                >
                    {i18n('sim.district.20')}
                </div>
            ) : (
                <div
                    style={{
                        color: '#555',
                        fontSize: '0.75rem',
                        padding: '8px',
                        background: '#0a0c10',
                        border: '1px solid #222',
                    }}
                >
                    {i18n('sim.district.21')}{' '}
                    <b style={{ color: 'var(--tno-neon)' }}>{i18n('sim.dispTabTendency.1')}</b>{' '}
                    {i18n('sim.district.22')}
                </div>
            )}
            {'\n                '}
            <div
                style={{
                    borderTop: '1px solid #222',
                    marginTop: '10px',
                    paddingTop: '8px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '8px',
                }}
            >
                {'\n                    '}
                <button
                    onClick={HemiGameUI.handle(() => clearSelectedDistrict())}
                    style={{
                        background: 'transparent',
                        border: '1px solid #333',
                        color: '#888',
                        padding: '4px 10px',
                        fontFamily: 'inherit',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                    }}
                >
                    {i18n('sim.fraud.15')}
                </button>
                {'\n                    '}
                <button
                    onClick={HemiGameUI.handle(() => districtSvgRemoveShape(key))}
                    style={{
                        background: 'transparent',
                        border: '1px solid #663333',
                        color: '#cc6666',
                        padding: '4px 10px',
                        fontFamily: 'inherit',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                    }}
                >
                    {i18n('sim.district.23')}
                </button>
                {'\n                '}
            </div>
            {'\n            '}
        </>
    );
}
