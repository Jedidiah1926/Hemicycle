// Generated from frontend/screens/campaign-ops.jsx by npm run build.
// ===== 시나리오 › 운영 — 자원 · 시설 · 기술 · 군사 · 무역 화면 (v1.7.1 · 시나리오 0.3.2) =====
// 규칙은 js/ops-rules.js, 계산 시점(하루마다)과 행동 처리는 js/campaign.js(HemiCampaign.opsAct). 이 파일은 보여 주고 누르게만 한다.
// 국가 운영을 쓰는 시나리오(자원 · 시설 · 기술 · 부대 · 무역 중 하나라도 있음)에서만 탭이 보인다.
/* global switchSubTab, currentMainTab, currentSubTab, showKbdToast, showCustomAlert */
(function () {
    'use strict';
    const O = window.HemiOps;
    const host0 = document.getElementById('mainContentCampaign');
    if (!O || !host0)
        return;
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const C = () => window.HemiCampaign && window.HemiCampaign.state;
    const toast = (t) => {
        if (typeof showKbdToast === 'function')
            showKbdToast(t);
    };
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const r1 = (v) => Math.round(v * 10) / 10;
    // 탭
    const bar = host0.querySelector('.sub-tab-container');
    const tab = document.createElement('button');
    tab.className = 'sub-tab-btn';
    tab.id = 'subTabCampops';
    tab.textContent = i18n('sim.campaignOps.1');
    tab.style.display = 'none';
    tab.setAttribute('onclick', "switchSubTab('campaign','campops')");
    bar.insertBefore(tab, document.getElementById('subTabCamparticles'));
    const box = document.createElement('div');
    box.id = 'contentCampops';
    box.className = 'sub-tab-content';
    host0.appendChild(box);
    let view = 'res';
    const res = (d, id) => O.byId(d, 'resources', id);
    const resLabel = (d, id) => {
        const r = res(d, id);
        return r ? `${r.icon ? r.icon + ' ' : ''}${r.name || id}` : id;
    };
    const amountText = (d, m, sign = '') => O.amounts(m)
        .map(([k, v]) => `${resLabel(d, k)} ${sign}${r1(v)}`)
        .join(' · ');
    const period = (days) => C() && C().clock && C().clock.mode === 'turn'
        ? i18n('sim.campaignOps.2', { days: Math.max(0, Math.ceil(days - 1e-9)) })
        : i18n('sim.campaignOps.3', { days: Math.max(0, Math.ceil(days - 1e-9)) });
    const left = (j) => Math.max(0, n(j.days) - (n(window.HemiCampaign.nowDay()) - n(j.started)));
    const pct = (j) => (n(j.days) ? Math.max(0, Math.min(100, (1 - left(j) / n(j.days)) * 100)) : 100);
    const testCond = (cond) => (cond == null ? true : !!window.HemiCampaign.test(cond));
    function act(kind, id, a) {
        const why = window.HemiCampaign.opsAct(kind, id, a);
        if (why)
            toast('⛔ ' + why);
        render();
    }
    // 화면(자원 · 기술 · 군사 · 무역)은 사이드바에서 이 탭 아래의 하위 항목으로 고른다 (js/sidenav.js)
    function viewsOf(d) {
        const has = (k) => O.list(d, k).length > 0;
        return [
            ['res', i18n('sim.campaignOps.5'), has('resources') || has('facilities')],
            ['tech', i18n('sim.campaignOps.6'), has('tech')],
            ['mil', i18n('sim.campaignOps.7'), has('units')],
            ['trade', i18n('sim.campaignOps.8'), has('trades')],
        ].filter((v) => v[2]);
    }
    (window.HemiSideViews = window.HemiSideViews || {}).subTabCampops = {
        list: () => {
            const R = C();
            return R && R.ops && O.uses(R.data) ? viewsOf(R.data).map(([id, label]) => ({ id, label })) : [];
        },
        now: () => view,
        go: (v) => {
            view = v;
            render();
        },
    };
    function render() {
        draw();
        if (window.HemiSideNav)
            window.HemiSideNav.refresh();
    }
    function draw() {
        const R = C();
        const on = !!(R && R.ops && O.uses(R.data));
        tab.style.display = on ? '' : 'none';
        if (!on) {
            HemiGameUI.surface(box, HemiGameUI.jsx("div", { className: 'cp-empty' }, i18n('sim.campaignOps.4')));
            return;
        }
        const d = R.data, s = R.ops;
        const views = viewsOf(d);
        if (!views.some((v) => v[0] === view))
            view = views[0][0];
        const body = view === 'res'
            ? resHtml(d, s)
            : view === 'tech'
                ? techHtml(d, s)
                : view === 'mil'
                    ? milHtml(d, s)
                    : tradeHtml(d, s);
        const log = s.log.length ? (HemiGameUI.jsx("details", { className: 'cp-card' },
            HemiGameUI.jsx("summary", { className: 'cp-h' },
                i18n('sim.campaignOps.9'),
                " ",
                HemiGameUI.content(s.log.length)),
            s.log
                .slice()
                .reverse()
                .slice(0, 12)
                .map((t) => (HemiGameUI.jsx("div", { className: 'cp-dim' }, t))))) : ('');
        HemiGameUI.surface(box, HemiGameUI.jsx("div", { className: 'cp-wrap cp-ops' },
            body,
            log));
        box.querySelectorAll('[data-ops]').forEach((b) => {
            b.onclick = () => {
                const [kind, id, a] = b.dataset.ops.split('|');
                act(kind, id, a);
            };
        });
    }
    function resHtml(d, s) {
        const fc = O.forecast(s, d);
        const rows = O.list(d, 'resources').map((r) => {
            const v = n(s.stock[r.id]), f = fc[r.id] || 0;
            return (HemiGameUI.jsx("tr", null,
                HemiGameUI.jsx("td", null, resLabel(d, r.id)),
                HemiGameUI.jsx("td", { className: 'cp-num' },
                    HemiGameUI.content(r1(v)),
                    r.unit ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        ' ',
                        HemiGameUI.jsx("span", { className: 'cp-dim' }, r.unit))) : (''),
                    r.max != null ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        ' ',
                        HemiGameUI.jsx("span", { className: 'cp-dim' },
                            '/ ',
                            HemiGameUI.content(n(r.max))))) : ('')),
                HemiGameUI.jsx("td", { className: HemiGameUI.label('cp-num ' + (f > 0 ? 'cp-up' : f < 0 ? 'cp-down' : '')) },
                    HemiGameUI.content(f > 0 ? '+' : ''),
                    HemiGameUI.content(r1(f)))));
        });
        const fac = O.list(d, 'facilities').map((f) => {
            const cnt = Math.floor(n(s.facilities[f.id])), job = s.building.find((j) => j.id === f.id), why = O.whyNot('facility', s, d, f.id, testCond), short = s.shortage.facilities.includes(f.id);
            return (HemiGameUI.jsx("div", { className: HemiGameUI.label('cp-dec ' + (why && !job ? 'off' : '')) },
                HemiGameUI.jsx("div", { className: 'cp-grow' },
                    HemiGameUI.jsx("b", null, `${f.icon ? f.icon + ' ' : ''}${f.name || f.id}`),
                    ' ',
                    HemiGameUI.jsx("span", { className: 'cp-dim' },
                        '× ',
                        HemiGameUI.content(cnt),
                        HemiGameUI.content(f.max != null ? ` / ${n(f.max)}` : '')),
                    short ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        ' ',
                        HemiGameUI.jsx("span", { className: 'cp-down' }, i18n('sim.campaignOps.10')))) : (''),
                    '\n                ',
                    f.desc ? HemiGameUI.jsx("div", { className: 'cp-dim' }, f.desc) : '',
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'cp-dim' }, HemiGameUI.content([
                        O.amounts(f.produce).length
                            ? i18n('sim.campaignOps.11', { produce: amountText(d, f.produce, '+') })
                            : '',
                        O.amounts(f.consume).length
                            ? i18n('sim.campaignOps.12', { consume: amountText(d, f.consume, '-') })
                            : '',
                        O.amounts(f.upkeep).length
                            ? i18n('sim.campaignOps.13', { upkeep: amountText(d, f.upkeep, '-') })
                            : '',
                    ]
                        .filter(Boolean)
                        .join(' · ') || i18n('sim.campaignOps.14'))),
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'cp-dim' },
                        HemiGameUI.content(f.buildable === false
                            ? i18n('sim.campaignOps.15')
                            : i18n('sim.campaignOps.17', {
                                cost: amountText(d, f.cost) || i18n('sim.campaignOps.16'),
                                days: period(n(f.days)),
                            })),
                        HemiGameUI.content((f.requires || []).length
                            ? ' ' +
                                i18n('sim.campaignOps.18', {
                                    title: (f.requires || [])
                                        .map((id) => esc((O.byId(d, 'tech', id) || {}).title || id))
                                        .join(', '),
                                })
                            : '')),
                    '\n                ',
                    job ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("div", { className: 'cp-bar' },
                            HemiGameUI.jsx("i", { style: HemiGameUI.style('width:' + pct(job) + '%') })),
                        HemiGameUI.jsx("div", { className: 'cp-dim' },
                            i18n('sim.campaignOps.19'),
                            " ",
                            HemiGameUI.content(period(left(job))),
                            ' ',
                            i18n('sim.campaignOps.20')))) : ('')),
                '\n                ',
                job ? (HemiGameUI.jsx("button", { type: 'button', className: 'cp-btn', "data-ops": HemiGameUI.label('facility|' + esc(f.id) + '|cancel') }, i18n('sim.campaignOps.21'))) : f.buildable === false ? ('') : (HemiGameUI.jsx("button", { ...HemiGameUI.fields('button', {
                        type: 'button',
                        class: 'cp-btn ' + (why ? '' : 'cp-primary'),
                        'data-ops': 'facility|' + esc(f.id) + '|start',
                        ...HemiGameUI.props(why ? 'disabled' : ''),
                    }) }, why || i18n('sim.campaignOps.22')))));
        });
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.content(rows ? (HemiGameUI.jsx("div", { className: 'cp-card' },
                HemiGameUI.jsx("div", { className: 'cp-h' }, i18n('sim.campaignOps.23')),
                HemiGameUI.jsx("table", { className: 'cp-table' },
                    HemiGameUI.jsx("thead", null,
                        HemiGameUI.jsx("tr", null,
                            HemiGameUI.jsx("th", null, i18n('sim.campaignOps.23')),
                            HemiGameUI.jsx("th", null, i18n('sim.campaignOps.24')),
                            HemiGameUI.jsx("th", null, i18n('sim.campaignOps.25')))),
                    HemiGameUI.jsx("tbody", null, rows)))) : ('')),
            HemiGameUI.content('\n            '),
            HemiGameUI.content(fac ? (HemiGameUI.jsx("div", { className: 'cp-card' },
                HemiGameUI.jsx("div", { className: 'cp-h' }, i18n('sim.campaignOps.26')),
                HemiGameUI.jsx("div", { className: 'cp-dim' }, i18n('sim.campaignOps.27')),
                fac)) : (''))));
    }
    // 기술 트리 — 기술마다 x · y 칸 (방향성 트리와 같은 칸 배치), 선은 선행 → 이 기술
    function techHtml(d, s) {
        const list = O.list(d, 'tech'), W = 150, H = 64, GX = 26, GY = 34, P = 14;
        const pos = (t) => ({ x: P + (n(t.x) * (W + GX)) / 2, y: P + n(t.y) * (H + GY) });
        const cols = Math.max(1, ...list.map((t) => n(t.x) + 2)), rows = Math.max(1, ...list.map((t) => n(t.y) + 1));
        const wpx = P * 2 + (cols * (W + GX)) / 2 + W / 2, hpx = P * 2 + rows * (H + GY);
        const lines = HemiGameUI.joinViews(list.flatMap((t) => [...(t.prereq || []).map((id) => [id, 'req']), ...(t.any || []).map((id) => [id, 'any'])].map(([id, kind]) => {
            const a = O.byId(d, 'tech', id);
            if (!a)
                return '';
            const p1 = pos(a), p2 = pos(t);
            return (HemiGameUI.jsx("path", { d: HemiGameUI.label('M' +
                    (p1.x + W / 2) +
                    ' ' +
                    (p1.y + H) +
                    ' V' +
                    (p1.y + H + p2.y) / 2 +
                    ' H' +
                    (p2.x + W / 2) +
                    ' V' +
                    p2.y), className: HemiGameUI.label('cp-tech-line ' +
                    (kind === 'any' ? 'any' : '') +
                    ' ' +
                    (O.techDone(s, id) ? 'done' : '')) }));
        })), '');
        const cur = s.tech.cur, curT = cur && O.byId(d, 'tech', cur.id);
        const nodes = list.map((t) => {
            const st = O.techState(s, d, t), p = pos(t), why = st === 'available' ? O.whyNot('tech', s, d, t.id, testCond) : null;
            return (HemiGameUI.jsx("button", { ...HemiGameUI.fields('button', {
                    type: 'button',
                    class: 'cp-tech cp-tech-' + st + ' ' + (why ? 'cp-tech-wait' : ''),
                    style: 'left:' + p.x + 'px;top:' + p.y + 'px;width:' + W + 'px;height:' + H + 'px',
                    ...HemiGameUI.props(st === 'available' && !why ? `data-ops="tech|${esc(t.id)}|start"` : ''),
                    title: esc([
                        t.desc,
                        amountText(d, t.cost) &&
                            i18n('sim.campaignOps.28', { cost: amountText(d, t.cost) }),
                        `${period(n(t.days))}`,
                        why,
                    ]
                        .filter(Boolean)
                        .join('\n')),
                }) },
                '\n                ',
                HemiGameUI.jsx("span", { className: 'cp-tech-t' }, `${t.icon ? t.icon + ' ' : ''}${t.title || t.id}`),
                HemiGameUI.jsx("span", { className: 'cp-tech-s' }, HemiGameUI.content(st === 'done'
                    ? i18n('sim.campaignOps.29')
                    : st === 'current'
                        ? i18n('sim.campaignOps.30', { cur: period(left(cur)) })
                        : st === 'blocked'
                            ? i18n('sim.campaignOps.31')
                            : st === 'locked'
                                ? i18n('sim.campaignOps.32')
                                : why
                                    ? esc(why)
                                    : i18n('sim.campaignOps.33', { days: period(n(t.days)) })))));
        });
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: 'cp-card' },
                HemiGameUI.jsx("div", { className: 'cp-h' }, i18n('sim.campaignOps.34')),
                curT ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                    HemiGameUI.jsx("div", { className: 'cp-focus-cur' },
                        HemiGameUI.jsx("b", null, curT.title || curT.id),
                        HemiGameUI.jsx("span", { className: 'cp-grow' }),
                        HemiGameUI.jsx("span", { className: 'cp-days' },
                            HemiGameUI.content(period(left(cur))),
                            " ",
                            i18n('sim.campaignOps.20')),
                        HemiGameUI.jsx("button", { type: 'button', className: 'cp-btn', "data-ops": HemiGameUI.label('tech|' + esc(cur.id) + '|cancel') }, i18n('sim.campaignOps.35'))),
                    HemiGameUI.jsx("div", { className: 'cp-bar' },
                        HemiGameUI.jsx("i", { style: HemiGameUI.style('width:' + pct(cur) + '%') })),
                    HemiGameUI.jsx("div", { className: 'cp-dim' }, i18n('sim.campaignOps.36')))) : (HemiGameUI.jsx("div", { className: 'cp-dim' }, i18n('sim.campaignOps.37'))),
                '\n            ',
                HemiGameUI.jsx("div", { className: 'cp-dim' },
                    i18n('sim.campaignOps.38'),
                    " ",
                    HemiGameUI.content(Object.keys(s.tech.done).length),
                    ' / ',
                    HemiGameUI.content(list.length))),
            '\n            ',
            HemiGameUI.jsx("div", { className: 'cp-tech-wrap' },
                HemiGameUI.jsx("div", { className: 'cp-tech-board', style: HemiGameUI.style('width:' + wpx + 'px;height:' + hpx + 'px') },
                    HemiGameUI.jsx("svg", { className: 'cp-tech-svg', width: HemiGameUI.label(wpx), height: HemiGameUI.label(hpx), "aria-hidden": 'true' }, lines),
                    nodes))));
    }
    function milHtml(d, s) {
        const total = O.strength(s, d);
        const units = O.list(d, 'units').map((u) => {
            const cnt = Math.floor(n(s.units[u.id])), job = s.recruiting.find((j) => j.id === u.id), why = O.whyNot('unit', s, d, u.id, testCond), short = s.shortage.units.includes(u.id);
            return (HemiGameUI.jsx("div", { className: HemiGameUI.label('cp-dec ' + (why && !job ? 'off' : '')) },
                HemiGameUI.jsx("div", { className: 'cp-grow' },
                    HemiGameUI.jsx("b", null, `${u.icon ? u.icon + ' ' : ''}${u.name || u.id}`),
                    ' ',
                    HemiGameUI.jsx("span", { className: 'cp-dim' },
                        u.branch || '',
                        ' × ',
                        HemiGameUI.content(cnt),
                        HemiGameUI.content(u.max != null ? ` / ${n(u.max)}` : ''),
                        ' ',
                        i18n('sim.campaignOps.39'),
                        ' ',
                        HemiGameUI.content(r1(cnt * n(u.strength) * (short ? 0.5 : 1)))),
                    short ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        ' ',
                        HemiGameUI.jsx("span", { className: 'cp-down' }, i18n('sim.campaignOps.40')))) : (''),
                    '\n                ',
                    u.desc ? HemiGameUI.jsx("div", { className: 'cp-dim' }, u.desc) : '',
                    '\n                ',
                    HemiGameUI.jsx("div", { className: 'cp-dim' },
                        i18n('sim.campaignOps.41'),
                        ' ',
                        HemiGameUI.content(amountText(d, u.cost) || esc(i18n('sim.campaignOps.16'))),
                        ' · ',
                        HemiGameUI.content(period(n(u.days))),
                        HemiGameUI.content(O.amounts(u.upkeep).length
                            ? esc(' ' +
                                i18n('sim.campaignOps.42', { upkeep: amountText(d, u.upkeep, '-') }))
                            : ''),
                        HemiGameUI.content((u.requires || []).length
                            ? esc(' ' +
                                i18n('sim.campaignOps.18', {
                                    title: (u.requires || [])
                                        .map((id) => esc((O.byId(d, 'tech', id) || {}).title || id))
                                        .join(', '),
                                }))
                            : '')),
                    '\n                ',
                    job ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        HemiGameUI.jsx("div", { className: 'cp-bar' },
                            HemiGameUI.jsx("i", { style: HemiGameUI.style('width:' + pct(job) + '%') })),
                        HemiGameUI.jsx("div", { className: 'cp-dim' },
                            i18n('sim.campaignOps.43'),
                            " ",
                            HemiGameUI.content(period(left(job))),
                            ' ',
                            i18n('sim.campaignOps.20')))) : ('')),
                '\n                ',
                job ? (HemiGameUI.jsx("button", { type: 'button', className: 'cp-btn', "data-ops": HemiGameUI.label('unit|' + esc(u.id) + '|cancel') }, i18n('sim.campaignOps.44'))) : u.recruitable === false ? ('') : (HemiGameUI.jsx("button", { ...HemiGameUI.fields('button', {
                        type: 'button',
                        class: 'cp-btn ' + (why ? '' : 'cp-primary'),
                        'data-ops': 'unit|' + esc(u.id) + '|start',
                        ...HemiGameUI.props(why ? 'disabled' : ''),
                    }) }, why || esc(i18n('sim.campaignOps.45'))))));
        });
        return (HemiGameUI.jsx(HemiGameUI.Fragment, null,
            HemiGameUI.jsx("div", { className: 'cp-card' },
                HemiGameUI.jsx("div", { className: 'cp-h' }, i18n('sim.campaignOps.46')),
                HemiGameUI.jsx("div", { className: 'cp-big' },
                    i18n('sim.campaignOps.47'),
                    " ",
                    HemiGameUI.content(r1(total))),
                HemiGameUI.jsx("div", { className: 'cp-dim' }, i18n('sim.campaignOps.48'))),
            HemiGameUI.jsx("div", { className: 'cp-card' },
                HemiGameUI.jsx("div", { className: 'cp-h' }, i18n('sim.campaignOps.49')),
                units)));
    }
    function tradeHtml(d, s) {
        const names = new Map((d.world && Array.isArray(d.world.countries) ? d.world.countries : []).map((c) => [
            c.key,
            c.name || c.key,
        ]));
        const row = (t) => {
            const st = s.trades[t.id], why = O.whyNot('trade', s, d, t.id, testCond), active = st && st.status === 'active';
            const left2 = active && st.ends != null ? Math.max(0, st.ends - n(s.day)) : null;
            const label = !st
                ? ''
                : {
                    active: left2 != null
                        ? i18n('sim.campaignOps.50', { left2: period(left2) })
                        : i18n('sim.campaignOps.51'),
                    done: i18n('sim.campaignOps.52'),
                    failed: i18n('sim.campaignOps.53'),
                    cancelled: i18n('sim.campaignOps.54'),
                }[st.status] || st.status;
            return (HemiGameUI.jsx("div", { className: HemiGameUI.label('cp-dec ' + (!active && why ? 'off' : '')) },
                HemiGameUI.jsx("div", { className: 'cp-grow' },
                    HemiGameUI.jsx("b", null, t.title || t.id),
                    ' ',
                    HemiGameUI.jsx("span", { className: 'cp-dim' },
                        i18n('sim.campaignOps.55'),
                        " ",
                        names.get(t.partner) || t.partner || '—'),
                    label ? (HemiGameUI.jsx(HemiGameUI.Fragment, null,
                        ' ',
                        HemiGameUI.jsx("span", { className: 'cp-dim' },
                            '· ',
                            label))) : (''),
                    '\n                ',
                    t.desc ? HemiGameUI.jsx("div", { className: 'cp-dim' }, t.desc) : '',
                    HemiGameUI.jsx("div", { className: 'cp-dim' },
                        i18n('sim.campaignOps.56'),
                        ' ',
                        HemiGameUI.content(amountText(d, t.give) || esc(i18n('sim.contentVote.16'))),
                        ' ',
                        i18n('sim.campaignOps.57'),
                        ' ',
                        HemiGameUI.content(amountText(d, t.get) || esc(i18n('sim.contentVote.16'))),
                        HemiGameUI.content(n(t.days) > 0 ? ` · ${period(n(t.days))}` : esc(' ' + i18n('sim.campaignOps.58'))))),
                '\n                ',
                active ? (HemiGameUI.jsx("button", { type: 'button', className: 'cp-btn', "data-ops": HemiGameUI.label('trade|' + esc(t.id) + '|cancel') }, i18n('sim.campaignOps.59'))) : (HemiGameUI.jsx("button", { ...HemiGameUI.fields('button', {
                        type: 'button',
                        class: 'cp-btn ' + (why ? '' : 'cp-primary'),
                        'data-ops': 'trade|' + esc(t.id) + '|start',
                        ...HemiGameUI.props(why ? 'disabled' : ''),
                    }) }, why || esc(i18n('sim.campaignOps.60'))))));
        };
        const visible = O.list(d, 'trades').filter((t) => s.trades[t.id] || testCond(t.visible));
        return (HemiGameUI.jsx("div", { className: 'cp-card' },
            HemiGameUI.jsx("div", { className: 'cp-h' }, i18n('sim.campaignOps.61')),
            HemiGameUI.jsx("div", { className: 'cp-dim' }, i18n('sim.campaignOps.62')),
            HemiGameUI.content(HemiGameUI.joinViews(visible.map(row), '') || (HemiGameUI.jsx("div", { className: 'cp-dim' }, i18n('sim.campaignOps.63'))))));
    }
    const onTab = () => typeof viewState.currentMainTab !== 'undefined' &&
        viewState.currentMainTab === 'campaign' &&
        viewState.currentSubTab &&
        viewState.currentSubTab.campaign === 'campops';
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'campaign' && sub === 'campops')
            render();
        return r;
    };
    window.addEventListener('hemi-campaign-changed', () => setTimeout(() => {
        render();
        if (tab.style.display === 'none' && onTab())
            switchSubTab('campaign', 'campaign');
    }, 0));
    window.addEventListener('hemi-campaign-ticked', () => {
        if (onTab())
            render();
        else {
            const R = C();
            tab.style.display = R && R.ops ? '' : 'none';
        }
    });
    window.addEventListener('hemi-script-effects-applied', () => {
        if (onTab())
            render();
    });
    const css = document.createElement('style');
    css.textContent = `
        .cp-table { width: 100%; border-collapse: collapse; font-size: .82rem; }
        .cp-table th, .cp-table td { padding: 5px 6px; border-bottom: 1px solid #2a3138; text-align: left; }
        .cp-table th { color: #8a94a3; font-weight: normal; font-size: .74rem; }
        .cp-num { text-align: right !important; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .cp-up { color: #6fd38a; } .cp-down { color: #ff8a8a; }
        .cp-big { font-size: 1.4rem; color: var(--tno-gold, #ffd700); margin: 4px 0; }
        .cp-tech-wrap { overflow: auto; max-height: 60vh; border: 1px solid #2a3138; }
        .cp-tech-board { position: relative; }
        .cp-tech-svg { position: absolute; inset: 0; pointer-events: none; }
        .cp-tech-line { fill: none; stroke: #3a4552; stroke-width: 2; } .cp-tech-line.any { stroke-dasharray: 5 4; } .cp-tech-line.done { stroke: var(--tno-neon, #0ff); }
        .cp-tech { position: absolute; display: flex; flex-direction: column; justify-content: center; gap: 3px; padding: 6px 8px; font: inherit; font-size: .78rem; text-align: left; cursor: default;
            background: #0d1117; color: #ccc; border: 1px solid #3a4552; overflow: hidden; }
        .cp-tech-t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #eee; } .cp-tech-s { font-size: .7rem; color: #8a94a3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .cp-tech-available:not(.cp-tech-wait) { border-color: var(--tno-neon, #0ff); cursor: pointer; } .cp-tech-available:not(.cp-tech-wait):hover { background: rgba(0,255,255,.08); }
        .cp-tech-current { border-color: var(--tno-gold, #ffd700); } .cp-tech-done { border-color: #2f6b45; background: rgba(47,107,69,.18); } .cp-tech-locked, .cp-tech-blocked { opacity: .5; }
        html[data-theme-family="modern"] .cp-tech { background: var(--m-surface); color: var(--m-text); border-color: var(--m-border); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .cp-tech-t { color: var(--m-text); } html[data-theme-family="modern"] .cp-tech-available:not(.cp-tech-wait) { border-color: var(--m-accent); }
        html[data-theme-family="modern"] .cp-tech-line { stroke: var(--m-border); } html[data-theme-family="modern"] .cp-tech-line.done { stroke: var(--m-accent); }
        html[data-theme-family="modern"] .cp-tech-wrap, html[data-theme-family="modern"] .cp-table th, html[data-theme-family="modern"] .cp-table td { border-color: var(--m-border); }
        html[data-theme-family="modern"] .cp-big { color: var(--m-text); }
    `;
    document.head.appendChild(css);
    window.HemiCampaignOps = {
        render,
        get view() {
            return view;
        },
        set view(v) {
            view = v;
            render();
        },
    };
    setTimeout(render, 0);
})();
