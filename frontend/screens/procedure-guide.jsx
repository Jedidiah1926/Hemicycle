// ===== 기다리는 절차 안내 — 플레이어의 조작을 기다리며 멈춘 일을 모아 보여 준다 =====
// 날짜 줄 오른쪽 끝의 "대기 절차 n"(늘 같은 자리) → 창: 무엇이 왜 멈췄는지 · 그 화면으로 가는 단추.
// 총선 결과 화면과 경제 화면에는 같은 내용을 한 줄로도 적는다 ([data-pguide]).
// 판정은 frontend/src/core/procedures.ts(읽기만 함), 법안 단계 글은 js/legis.js billStage. 세이브에 남기는 것은 없다.
/* global i18n, simState, viewState, getBillOverallStatus, billTabledTo, billStage, voteChamberLabel, effRoleLabel, electionFrozen, resolveElectionCandidate, elecApplyToParliament,
   applyPresidentialWinner, applyPmElectionWinner, openDatePanel, closeDatePanel, selectBillForVote, selectBillForCouncilVote, setElectionKind, switchSubTab, closeSavePanel */
(function () {
    'use strict';
    const bar = document.getElementById('dispInfoBar');
    if (!bar) return;
    const rules = HemiElection.procedures;
    const T = (key, values) => i18n('pguide.' + key, values);

    const isUndated = () =>
        !window.HemiCampaign?.state?.clock && rules.undated(document.getElementById('nationDateYear')?.value);
    function seatResult() {
        if (viewState.elecRunning) return null;
        const chambers = rules.unappliedChambers(simState);
        if (!chambers.length) return null;
        return {
            chambers,
            names: chambers.map((ch) => voteChamberLabel(ch)).join(' · '),
            frozen: chambers.some((ch) =>
                electionFrozen((simState.elecLastResults?.[ch] || simState.elecLastResult)?.recordId)
            ),
        };
    }
    function officeResult(office) {
        const pm = office === 'pm',
            result = pm ? simState.pmElectionLastResult : simState.presElectionLastResult;
        const party = result && simState.parties.find((p) => p.id === result.winnerPartyId);
        if (!party) return null;
        const name = resolveElectionCandidate(party).name || '';
        if (
            !rules.officeUnapplied(
                result,
                simState.presElectionRecords || [],
                office,
                pm ? simState.pm : simState.president,
                name
            )
        )
            return null;
        return {
            name: name || party.name,
            role: effRoleLabel(office),
            frozen:
                !!result.perception?.voided ||
                !!window.HemiKit?.mods.links?.api?.ballotBlocked?.(office, result.perception),
        };
    }
    function goBill(bill, at) {
        if (at === 'committee') return switchSubTab('law', 'committee');
        if (at === 'sign') return switchSubTab('cabinet', 'sign');
        if (at === 'floor') {
            if (simState.activeBillId !== bill.id) selectBillForVote(bill.id);
            return switchSubTab('law', 'vote');
        }
        if (at === 'council') {
            if (simState.activeCouncilBillId !== bill.id) selectBillForCouncilVote(bill.id);
            return switchSubTab('cabinet', 'council');
        }
        switchSubTab('law', 'table');
    }
    const goElection = (kind) => {
        switchSubTab('vote', 'elecGeneral');
        setElectionKind(kind);
    };
    const goCourt = () => switchSubTab('vote', 'electionlaw');
    const goDate = () => {
        openDatePanel();
        document.getElementById('nationDateYear')?.focus();
    };

    // now: 눌러야만 풀리는 것 (색으로 알림) · 나머지는 차례를 기다리는 법안
    function collect() {
        const list = [];
        const add = (id, now, title, text, go, label, steps) => list.push({ id, now, title, text, go, label, steps });
        if (isUndated()) add('date', true, T('date.title'), T('date.text'), goDate, T('date.go'));
        const seats = seatResult();
        if (seats)
            add(
                'seats',
                true,
                T('seats.title', { names: seats.names }),
                T(seats.frozen ? 'frozen' : 'seats.text'),
                seats.frozen ? goCourt : () => goElection('member'),
                T(seats.frozen ? 'frozen.go' : 'seats.go')
            );
        for (const office of ['president', 'pm']) {
            const r = officeResult(office);
            if (!r) continue;
            const open = () =>
                office === 'pm' && simState.pmDirectElectionEnabled
                    ? goElection('pm')
                    : switchSubTab('vote', 'elecPresidential');
            if (office === 'pm' && !simState.pmDirectElectionEnabled) continue;
            add(
                office,
                true,
                T('office.title', { role: r.role }),
                r.frozen ? T('frozen') : T('office.text', { name: r.name }),
                r.frozen ? goCourt : open,
                T(r.frozen ? 'frozen.go' : 'office.go')
            );
        }
        const powers = simState.emergencyPowers;
        if (!seats && (powers.dissolution?.active || powers.dissolutionHouse?.active || powers.dissolutionSenate?.active))
            add('dissolved', true, T('dissolved.title'), T('dissolved.text'), () => goElection('member'), T('seats.go'));
        const draft = window.HemiEconomy?.budgetDraft?.();
        if (draft?.changes)
            add(
                'budget',
                true,
                T(draft.failed ? 'budget.failed' : 'budget.title', { n: draft.changes }),
                T('budget.text'),
                () => switchSubTab('economy', 'fiscal'),
                T('budget.go')
            );
        const bills = simState.bills
            .map((bill) => ({ bill, stage: billStage(bill) }))
            .filter((x) => x.stage)
            .sort((a, b) => !!b.bill.econBudget - !!a.bill.econBudget);
        for (const { bill, stage } of bills)
            add(
                'bill:' + bill.id,
                stage.at === 'councilIdle' || stage.at === 'suspended',
                bill.title,
                stage.text + (bill.econBudget ? ' ' + T('budget.wait') : ''),
                () => goBill(bill, stage.at),
                T('go.' + stage.at),
                stage.steps
            );
        return list;
    }

    // ---- 날짜 줄의 단추 ----
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'pguideBtn';
    btn.className = 'dib-btn pguide-btn';
    btn.dataset.undoIgnore = '';
    btn.setAttribute('aria-haspopup', 'dialog');
    bar.append(btn);

    // ---- 창 (날짜 창과 같은 틀) ----
    const layer = document.createElement('div');
    layer.id = 'pguideLayer';
    layer.className = 'save-panel-overlay';
    layer.style.display = 'none';
    layer.dataset.undoIgnore = '';
    HemiGameUI.surface(
        layer,
        <div className="save-panel pguide-panel" role="dialog" aria-modal="true" aria-labelledby="pguideTitle">
            <div className="save-panel-head">
                <span className="save-panel-title" id="pguideTitle">
                    {T('title')}
                </span>
                <button
                    data-ic=""
                    type="button"
                    className="save-panel-close"
                    title={i18n('sim.main.2')}
                    aria-label={i18n('sim.main.2')}
                    onClick={() => close()}
                >
                    ✕
                </button>
            </div>
            <div className="save-panel-body" id="pguideBody"></div>
        </div>
    );
    document.body.append(layer);
    const panel = layer.querySelector('.pguide-panel'),
        body = layer.querySelector('#pguideBody');
    const isOpen = () => layer.style.display !== 'none';
    function open() {
        closeSavePanel();
        closeDatePanel();
        seen = '';
        layer.style.display = '';
        refresh();
        const r = btn.getBoundingClientRect();
        panel.style.top = Math.round(r.bottom + 6) + 'px';
        panel.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + 'px';
        panel.style.maxHeight = `calc(100vh - ${Math.round(r.bottom + 18)}px)`;
        btn.setAttribute('aria-expanded', 'true');
        HemiLayers.enter(layer, panel.querySelector('.save-panel-close'));
    }
    function close() {
        if (!isOpen()) return;
        HemiLayers.leave(layer);
        layer.style.display = 'none';
        btn.setAttribute('aria-expanded', 'false');
    }
    btn.addEventListener('click', () => (isOpen() ? close() : open()));
    layer.addEventListener('mousedown', (e) => {
        if (e.target === layer) close();
    });
    window.addEventListener(
        'keydown',
        (e) => {
            if (e.key !== 'Escape' || !isOpen() || HemiLayers.covered(layer, e)) return;
            e.preventDefault();
            close();
        },
        true
    );
    const go = (act) => () => {
        close();
        window.hemiWorkspace?.openControls();
        act();
    };
    function view(list, menu) {
        return (
            <>
                {list.length ? (
                    <ul className="pguide-list">
                        {list.map((x) => (
                            <li key={x.id} data-id={x.id} className={'pguide-item' + (x.now ? ' now' : '')}>
                                <div className="pguide-name">{x.title}</div>
                                {x.steps && <HemiGameUI.BillSteps steps={x.steps} />}
                                <div className="pguide-text">{x.text}</div>
                                <button type="button" className="pguide-go" onClick={go(x.go)}>
                                    {x.label}
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="pguide-empty">{T('none')}</div>
                )}
                {menu && (
                    <div className="pguide-menu">
                        <div className="pguide-text">{menu}</div>
                        <button type="button" className="pguide-go" onClick={go(() => window.HemiSideNav.showAll())}>
                            {T('menu.go')}
                        </button>
                    </div>
                )}
            </>
        );
    }

    // ---- 화면 안의 한 줄 안내 ----
    const economy = document.querySelector('#mainContentEconomy > .sub-tab-container');
    if (economy) {
        const note = document.createElement('div');
        note.className = 'pguide-note';
        note.dataset.pguide = 'date';
        note.dataset.undoIgnore = '';
        economy.after(note);
    }
    function notes() {
        const seats = seatResult(),
            noDate = isUndated();
        document.querySelectorAll('[data-pguide]').forEach((host) => {
            const at = host.dataset.pguide;
            let text = '',
                label = '',
                act = null;
            if (at === 'date') {
                if (noDate) [text, label, act] = [T('date.text'), T('date.go'), goDate];
            } else if (seats && (at === 'seats' || seats.chambers.includes(at))) {
                text = T('seats.title', { names: seats.names }) + '. ' + T(seats.frozen ? 'frozen' : 'seats.text');
                // 총선 화면에는 바로 위에 반영 단추가 있다
                if (seats.frozen) [label, act] = [T('frozen.go'), goCourt];
                else if (at !== 'seats') [label, act] = [i18n('sim.contentElecGeneral.22'), () => elecApplyToParliament()];
            }
            const sig = text + '|' + label;
            if (host.dataset.sig === sig) return;
            host.dataset.sig = sig;
            HemiGameUI.surface(
                host,
                text && (
                    <>
                        <span>{text}</span>
                        {label && (
                            <button type="button" className="pguide-go" onClick={act}>
                                {label}
                            </button>
                        )}
                    </>
                )
            );
        });
        // 반영하지 않은 결과가 든 세이브를 다시 열어도 반영 단추가 보이게 (예전에는 개표한 그 자리에서만 나왔다)
        const post = document.getElementById('elecPostBtns');
        if (post && !viewState.elecRunning) {
            if (seats) post.style.display = 'block';
            else if (!simState.elecLastResult) post.style.display = 'none';
        }
    }

    const budget = document.getElementById('budgetReview');
    budget.dataset.undoIgnore = '';
    budget.onclick = () => {
        window.hemiWorkspace?.openControls();
        switchSubTab('economy', 'fiscal');
    };
    const indicators = [
        ['nationalApproval', 'sim.workspace.nationalApproval', () => window.HemiNews?.approval('cabinet'),
            () => { switchMainTab('election'); elecSwitchSub('approval'); }],
        ['nationalStability', 'sim.workspace.nationalStability', () => window.HemiKit?.mods.foreign?.api?.homeStability(),
            () => window.HemiKit?.mods.foreign?.go()],
        ['nationalSatisfaction', 'sim.workspace.nationalSatisfaction', () => window.HemiKit?.mods.links?.api?.citizenScore(),
            () => window.HemiKit?.mods.links?.go('now')],
        ['nationalConflict', 'sim.workspace.nationalConflict', () => window.HemiKit?.mods.civil?.D?.tension,
            () => window.HemiKit?.mods.civil?.go('now')],
        ['nationalEconomy', 'sim.workspace.nationalEconomy', () => window.HemiEconomy?.ready ? HemiEconomy.state.nat.growth : null,
            () => switchSubTab('economy', 'overview')],
    ].map(([id, key, read, open]) => {
        const button = document.getElementById(id);
        const value = button.querySelector('strong');
        button.dataset.undoIgnore = '';
        button.onclick = () => { window.hemiWorkspace?.openControls(); open(); };
        return () => {
            const n = read();
            const percent = id === 'nationalEconomy' || id === 'nationalApproval';
            const text = !Number.isFinite(n) ? '—' : id === 'nationalEconomy' ?
                (n > 0 ? '+' : '') + n.toFixed(1) + '%' : Math.round(n) + (percent ? '%' : '');
            const label = i18n(key) + ' · ' + text + (percent || text === '—' ? '' : '/100');
            if (value.textContent !== text) value.textContent = text;
            if (button.getAttribute('aria-label') !== label) {
                button.setAttribute('aria-label', label);
                button.dataset.hemiTip = label;
            }
        };
    });
    let seen = '';
    function refresh() {
        indicators.forEach(update => update());
        budget.hidden = window.HemiEconomy?.state?.budgetBill?.status !== 'pending';
        const list = collect();
        const count = T('button', { n: list.length });
        if (btn.textContent !== count) btn.textContent = count;
        btn.classList.toggle('now', list.some((x) => x.now));
        btn.title = list.length ? list.slice(0, 5).map((x) => '· ' + x.title).join('\n') : T('none');
        notes();
        if (!isOpen()) return;
        const tucked = window.HemiSideNav?.tucked?.();
        const menu = tucked?.count ? T('menu.text', { n: tucked.count, names: tucked.names.join(' · ') || '-' }) : '';
        const sig = JSON.stringify([list, menu]);
        if (sig === seen) return;
        seen = sig;
        HemiGameUI.surface(body, view(list, menu));
    }
    let timer = 0;
    function schedule() {
        if (timer) return;
        timer = setTimeout(() => {
            timer = 0;
            refresh();
        }, 60);
    }
    // 상태를 바꾸는 입구마다 다시 센다. 직접 누른 조작은 클릭 · 입력으로 안다
    ['refreshUI', 'renderBillList', 'renderSignList', 'updateDispInfoBar', 'elecRenderRecords', 'renderPresElecResultPanel', 'renderPmElecResultPanel'].forEach((name) => {
        const orig = window[name];
        if (typeof orig !== 'function') return;
        window[name] = function () {
            const r = orig.apply(this, arguments);
            schedule();
            return r;
        };
    });
    document.addEventListener('click', schedule, true);
    document.addEventListener('change', schedule, true);
    window.addEventListener('hemi-campaign-changed', schedule);
    window.HemiProcedures = { list: collect, open, close, refresh };
    schedule();
})();
