// 기다리는 절차 안내 (js/procedure-guide.js) — 멈춘 일을 찾아 보여 주고 그 화면으로 데려간다
//  개표 반영 · 날짜 없음 · 법안 단계 · 예산안 초안 · 국무회의 막다른 길 · 간단 메뉴 · 저장/복원 · 세 테마 · 두 언어 · 다섯 해상도
//   python3 -m http.server 8000 & node tests/procedure-guide.browser.cjs        (SHOTS=폴더 → 화면 저장)
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shots = process.env.SHOTS;
const SIZES = [[1280, 720], [1366, 768], [1500, 1000], [1920, 1080], [2560, 1440]];
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    const errors = [];
    async function game(theme, lang, menu, size = [1280, 720]) {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } }), p = await ctx.newPage();
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(`${theme}/${lang}: ${e.message}`));
        await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        await ctx.addInitScript(([t, l, m]) => { localStorage.setItem('hemiThemeMode', t); localStorage.setItem('hemiLang', l); localStorage.setItem('hemiMenuMode', m); }, [theme, lang, menu]);
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
        await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3);
        await p.waitForTimeout(300);
        return p;
    }
    const ids = p => p.evaluate(() => HemiProcedures.list().map(x => x.id));
    const item = (p, id) => p.evaluate(i => { const x = HemiProcedures.list().find(x => x.id === i); return x && { now: x.now, title: x.title, text: x.text, steps: x.steps?.map(s => s.key + ':' + s.state) }; }, id);
    const settle = p => p.waitForTimeout(120);
    const pressGo = async (p, id) => { if (!await p.locator('#pguideLayer').isVisible()) await p.click('#pguideBtn'); await p.click(`#pguideBody [data-id="${id}"] .pguide-go`); await settle(p); };
    try {
        const p = await game('tno', 'kr', 'simple');
        const bill = await p.evaluate(() => bills[0].id);
        assert.deepEqual(await ids(p), ['bill:' + bill], '처음에는 표결을 기다리는 법안 하나');
        assert.equal(await p.textContent('#pguideBtn'), '대기 절차 1');
        const spot = () => p.evaluate(() => JSON.stringify(document.getElementById('dispDateSettingsBtn').getBoundingClientRect()));

        // ---- 총선: 개표만으로는 의석이 그대로이고, 안내가 그 사실과 단추를 보여 준다 ----
        const before = await p.evaluate(() => JSON.stringify(parties.map(x => x.seatsHouse)));
        const at = await spot();
        await p.evaluate(() => { switchSubTab('vote', 'elecGeneral'); const s = elecStore.house; parties.forEach((x, i) => { s[x.id] = { prob: 10 + i * 5, err: 0 }; }); window.counting = elecRun(); });
        await settle(p);
        assert.ok(!(await ids(p)).includes('seats'), '개표하는 동안에는 알리지 않는다');
        await p.evaluate(() => { elecFinishNow(); return window.counting; }); await settle(p);
        assert.equal(await p.evaluate(() => JSON.stringify(parties.map(x => x.seatsHouse))), before, '안내는 의석을 바꾸지 않는다');
        assert.equal((await item(p, 'seats')).now, true);
        assert.equal(await p.textContent('#pguideBtn'), '대기 절차 2');
        assert.ok(await p.evaluate(() => document.getElementById('pguideBtn').classList.contains('now')));
        assert.equal(await spot(), at, '숫자가 바뀌어도 날짜 줄의 다른 단추는 움직이지 않는다');
        assert.ok(await p.locator('#dispPanelElecResultHouse .pguide-note').isVisible());
        if (shots) await p.screenshot({ path: shots + '/election-neon.png' });

        // 저장했다가 다시 열어도 반영할 수 있다 (예전에는 반영 단추가 사라졌다)
        const saved = await p.evaluate(() => JSON.stringify(getAppState()));
        await p.evaluate(() => { elecLastResults = {}; elecLastResult = null; HemiProcedures.refresh(); });
        assert.equal(await p.evaluate(() => document.getElementById('elecPostBtns').style.display), 'none');
        await p.evaluate(s => applyStateSafely(JSON.parse(s)), saved); await settle(p);
        await p.evaluate(() => switchSubTab('nation', 'symbol'));
        await pressGo(p, 'seats');
        assert.ok(await p.locator('#elecPostBtns').isVisible(), '다시 연 세이브에서도 반영 단추가 보인다');
        await p.click('#elecPostBtns button >> nth=0'); await settle(p);
        if (await p.locator('.hemi-dialog-overlay button').count()) await p.locator('.hemi-dialog-overlay button').first().click();
        assert.notEqual(await p.evaluate(() => JSON.stringify(parties.map(x => x.seatsHouse))), before);
        assert.ok(!(await ids(p)).includes('seats'), '반영하면 사라진다');
        assert.equal(await p.locator('.pguide-note:visible').count(), 0);

        // ---- 법안: 위원회 → 하원 → 상원 → 서명 ----
        await p.evaluate(id => { simState.committees = [{ id: 'c1', name: '국방위', size: 9, chamber: 'house', chairPartyId: null, tags: [] }]; setBillCommittee(id, 'c1'); vetoHolder = 'president'; renderBillList(); }, bill); await settle(p);
        assert.deepEqual((await item(p, 'bill:' + bill)).steps, ['committee:now', 'house:todo', 'senate:todo', 'sign:todo']);
        await pressGo(p, 'bill:' + bill);
        assert.equal(await p.evaluate(() => currentSubTab.law), 'committee');
        assert.ok(await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-item.active')].some(x => x.offsetParent)), '간단 메뉴에 없는 화면도 열린 동안 사이드바에 보인다');
        await p.evaluate(id => { bills.find(b => b.id === id).committeeStatus = 'pass'; renderBillList(); }, bill);
        await pressGo(p, 'bill:' + bill);
        assert.deepEqual(await p.evaluate(() => [currentSubTab.law, activeBillId]), ['vote', bill]);
        await p.evaluate(() => { voteState.house = {}; dotCache.house.forEach((d, i) => { voteState.house[i] = 'yea'; }); finalizeChamberVote('house'); }); await settle(p);
        assert.deepEqual((await item(p, 'bill:' + bill)).steps, ['committee:done', 'house:done', 'senate:now', 'sign:todo']);
        await p.evaluate(() => switchSubTab('law', 'table')); await settle(p);
        assert.equal(await p.locator('#billList .pguide-steps .now').count(), 1, '법안 카드에도 지금 단계');
        // 국무회의로 올렸는데 의회가 열려 있으면 아무도 의결할 수 없다
        await p.evaluate(id => setBillTabledTo(id, 'council'), bill); await settle(p);
        assert.equal((await item(p, 'bill:' + bill)).now, true);
        await pressGo(p, 'bill:' + bill); assert.equal(await p.evaluate(() => currentSubTab.law), 'table');
        await p.evaluate(id => { setBillTabledTo(id, 'parliament'); bills.find(b => b.id === id).senateStatus = 'pass'; renderBillList(); }, bill);
        await pressGo(p, 'bill:' + bill); assert.equal(await p.evaluate(() => currentSubTab.cabinet), 'sign');
        await p.evaluate(id => signBill(id), bill); await settle(p);
        assert.deepEqual(await ids(p), [], '서명하면 끝');
        assert.equal(await p.textContent('#pguideBtn'), '대기 절차 0');

        // ---- 예산안: 초안만 고친 상태 → 제출 → 단계 ----
        await p.evaluate(() => { HemiEconomy.ensureInit(); const E = HemiEconomy.state; E.settings.bills = true; E.draft = { spend: { ...E.spend, welfare: (E.spend.welfare || 0) + 1 }, taxes: { ...E.taxes, [Object.keys(E.taxes)[0]]: E.taxes[Object.keys(E.taxes)[0]] + 1 }, temps: [] }; HemiProcedures.refresh(); });
        assert.ok((await ids(p)).includes('budget'));
        await pressGo(p, 'budget'); assert.equal(await p.evaluate(() => currentMainTab + '/' + currentSubTab.economy), 'economy/fiscal');
        await p.evaluate(() => HemiEconomy.submitBudget(true)); await settle(p);
        await p.waitForSelector('#budgetReview');
        const budget = (await ids(p)); assert.equal(budget.length, 1); assert.match(budget[0], /^bill:/);
        assert.match((await item(p, budget[0])).text, /지난 예산/);
        await p.evaluate(() => HemiEconomy.refresh());
        assert.match(await p.textContent('#contentEcoFiscal'), /지금 단계:/);

        // ---- 날짜 없음 ----
        await p.evaluate(() => { ['Year', 'Month', 'Day'].forEach(k => { document.getElementById('nationDate' + k).value = ''; }); updateDispInfoBar(); }); await settle(p);
        assert.equal((await ids(p))[0], 'date');
        assert.ok(await p.locator('#mainContentEconomy .pguide-note').isVisible());
        await p.click('#mainContentEconomy .pguide-note .pguide-go');
        assert.equal(await p.evaluate(() => document.activeElement.id), 'nationDateYear');
        await p.keyboard.type('1983'); await p.keyboard.press('Tab'); await settle(p);
        assert.ok(!(await ids(p)).includes('date'));
        await p.keyboard.press('Escape');

        // ---- 창: Esc로 닫히고 포커스가 돌아온다 · 간단 메뉴가 숨긴 묶음 ----
        await p.evaluate(() => switchSubTab('nation', 'symbol')); await settle(p);
        await p.focus('#pguideBtn'); await p.keyboard.press('Enter');
        assert.match(await p.textContent('.pguide-menu'), /사법 · 경제 · 세계/);
        assert.match(await p.textContent('.mn-more'), /사법 · 경제 · 세계/);
        await p.keyboard.press('Escape');
        assert.ok(!await p.locator('#pguideLayer').isVisible()); assert.equal(await p.evaluate(() => document.activeElement.id), 'pguideBtn');
        await p.click('#pguideBtn'); await p.click('.pguide-menu .pguide-go'); await settle(p);
        assert.equal(await p.evaluate(() => menuMode), 'full');
        await p.click('#workspaceTabs [aria-label="경제"]');
        assert.ok(await p.locator('.mn-group[data-main="economy"]').isVisible());

        // 안내는 세이브에 아무것도 더하지 않는다
        assert.ok(!/pguide/.test(await p.evaluate(() => JSON.stringify(getAppState()))));
        await p.context().close();

        // ---- 테마 · 언어 · 해상도: 넘치거나 잘리지 않고 글자가 읽힌다 ----
        const combos = ['tno', 'light', 'dark'].flatMap(t => ['kr', 'en'].map(l => [t, l]));
        for (const [theme, lang] of combos) {
            const q = await game(theme, lang, 'simple');
            await q.evaluate(() => {
                document.getElementById('nationDateYear').value = ''; vetoHolder = 'president';
                bills.push({ ...bills[0], id: 'long', title: 'Comprehensive Infrastructure and Regional Development Appropriations Act '.repeat(2), tabledTo: 'council' });
                elecLastResults = { house: { seatMap: [] }, senate: { seatMap: [] } }; renderBillList(); updateDispInfoBar(); switchSubTab('law', 'table');
            });
            for (const [w, h] of SIZES) {
                await q.setViewportSize({ width: w, height: h }); await settle(q);
                await q.click('#pguideBtn');
                const bad = await q.evaluate(() => {
                    const out = [], rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
                    const lum = c => { const v = rgb(c).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
                    const back = el => { for (let n = el; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor, v = rgb(c); if (c.startsWith('rgb') && (v.length < 4 || v[3] > .9)) return c; } return document.documentElement.dataset.themeFamily === 'modern' ? 'rgb(255,255,255)' : 'rgb(0,0,0)'; };
                    const panel = document.querySelector('.pguide-panel').getBoundingClientRect();
                    if (panel.left < 0 || panel.right > innerWidth || panel.bottom > innerHeight) out.push('panel');
                    const bar = document.getElementById('dispInfoBar'); if (bar.scrollWidth > bar.clientWidth + 1) out.push('bar');
                    if (bar.getBoundingClientRect().bottom > document.querySelector(".display-area").getBoundingClientRect().top) out.push("status overlap");
                    document.querySelectorAll('.pguide-btn, .pguide-panel *, #billList .bill-stage *').forEach(el => {
                        if (!el.getClientRects().length) return;
                        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('wide ' + el.className);
                        if ([...el.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && !el.closest('.save-panel-head')) {
                            const a = lum(getComputedStyle(el).color), b = lum(back(el)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
                            if (r < 4.5) out.push(`contrast ${r.toFixed(2)} ${el.className || el.tagName} ${el.parentElement.className}`);
                        }
                    });
                    return [...new Set(out)];
                });
                assert.deepEqual(bad, [], `${theme}/${lang} ${w}x${h}`);
                if (shots && (w === 1280 || w === 1500)) await q.screenshot({ path: `${shots}/panel-${theme}-${lang}-${w}.png` });
                await q.keyboard.press('Escape');
            }
            if (lang === 'en') assert.ok(!/[가-힣]/.test(await q.evaluate(() => { HemiProcedures.open(); return document.querySelector('.pguide-panel').textContent.replace(bills[0].title, ''); })), theme + ': 영어 화면에 한국어가 없다');
            await q.context().close();
        }
        assert.deepEqual(errors, []);
        console.log('procedure-guide: 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
