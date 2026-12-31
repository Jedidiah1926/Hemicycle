// 키보드 · 창 순서 · 입력 — Esc 한 번에 창 하나, Tab은 맨 위 창 안에서, 글자 입력 중에는 단축키가 먹지 않게 (js/modal-layers.js)
//   python3 -m http.server 8000 & node tests/a11y.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.g*/**', r => r.abort());
        const key = k => p.keyboard.press(k), shown = sel => p.locator(sel).first().isVisible();
        const inside = sel => p.evaluate(sel => !!document.activeElement.closest(sel), sel);
        // 창을 연 채 Tab · Shift+Tab을 여러 번 눌러도 포커스가 창을 벗어나지 않는다
        const trapped = async (sel, n = 24) => {
            await p.waitForFunction(sel => document.activeElement.closest(sel), sel); // 열면 안으로
            for (const k of ['Tab', 'Shift+Tab']) for (let i = 0; i < n; i++) { await key(k); assert.equal(await inside(sel), true, `${sel} ${k} ${i}`); }
        };

        // ---- 시작 화면: 시작하기 창과 튜토리얼 창 ----
        await p.goto(base + '/index.html'); await p.locator('.home-menu-primary').click(); await trapped('#saveSelectOverlay', 25);
        await p.evaluate(() => { HemiUI.alert('알림'); }); await key('Escape'); // 위에 뜬 알림창만 닫힌다
        assert.equal(await p.locator('.hemi-dialog').count(), 0); assert.equal(await shown('#saveSelectOverlay'), true);
        await key('Escape'); assert.equal(await shown('#saveSelectOverlay'), false); assert.equal(await p.evaluate(() => document.activeElement.classList.contains('home-menu-primary')), true);
        await p.locator('#homeTutorialBtn').click(); await trapped('#tutorialOverlay', 12); await key('Escape'); assert.equal(await shown('#tutorialOverlay'), false);
        await p.locator('#homeLangBtn').click(); assert.equal(await shown('#homeLangMenu'), true); await key('Escape'); assert.equal(await shown('#homeLangMenu'), false); assert.equal(await p.locator('#homeLangBtn').getAttribute('aria-expanded'), 'false');

        // ---- 게임 화면 ----
        await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); });
        await p.goto(base + '/main.html'); await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(500);
        await p.evaluate(() => { try { HemiTutorial.stop(); } catch (e) { /* 꺼져 있음 */ } window.__run = 0; const run = simulate; window.simulate = function () { __run++; return run.apply(this, arguments); }; });

        // 창마다 — 안으로 들어가고, 가두고, Esc로 닫고, 있던 곳으로 되돌아온다
        for (const [sel, open] of [['#savePanelLayer', () => openSavePanel()], ['#datePanelLayer', () => openDatePanel()], ['#partyMergeOverlay', () => openPartyMergeDialog()],
            ['#exportDialogOverlay', () => { viewState.canvasExportTarget = document.getElementById('houseCanvas'); openExportDialog(); }], ['.cal-overlay', () => HemiCalendarPanel.open()], ['.hemi-mp-overlay', () => HemiMapPresetPicker.open()]]) {
            await p.evaluate(() => { document.activeElement.blur(); document.getElementById('saveTabSaveBtn').focus(); }); await p.evaluate(open); await trapped(sel); await key('Escape');
            assert.equal(await p.locator(sel + ':visible').count(), 0, `${sel} Esc`); assert.equal(await p.evaluate(() => document.activeElement.id), 'saveTabSaveBtn', `${sel} 닫은 뒤 포커스`);
        }

        // 겹친 창 — 한 번에 하나씩, 위부터
        await p.evaluate(() => { openSavePanel(); HemiCalendarPanel.open(); HemiUI.alert('가'); });
        const stack = () => p.evaluate(() => ['.hemi-dialog-overlay:not(.cal-overlay)', '.cal-overlay', '#savePanelLayer'].map(s => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }));
        for (const want of [[true, true, true], [false, true, true], [false, false, true], [false, false, false]]) { assert.deepEqual(await stack(), want); await key('Escape'); }
        // 누르고 있어도(키 반복) 하나만
        await p.evaluate(() => { openSavePanel(); HemiCalendarPanel.open(); }); await p.keyboard.down('Escape'); for (let i = 0; i < 6; i++) await p.keyboard.down('Escape'); await p.keyboard.up('Escape');
        assert.deepEqual(await stack(), [false, false, true]); await key('Escape');
        // 설정 창 위의 확인창
        await p.evaluate(() => { openSettingsPanel(); HemiUI.confirm('나'); }); await key('Escape'); assert.equal(await shown('#settingsPanelLayer'), true); assert.equal(await p.locator('.hemi-dialog').count(), 0);
        await key('Escape'); assert.equal(await shown('#settingsPanelLayer'), false);
        // 저장 창 안의 이름 바꾸기 — Esc는 이름 바꾸기만 거둔다
        await p.evaluate(() => openSavePanel()); const nameEdit = p.locator('#savePanelLayer .save-rename-input');
        const rename = p.locator('#saveCurrentCard button', { hasText: /이름/ }); if (await rename.count()) { await rename.first().click(); await nameEdit.waitFor(); await key('Escape'); assert.equal(await nameEdit.count(), 0); assert.equal(await shown('#savePanelLayer'), true); }
        await key('Escape'); assert.equal(await shown('#savePanelLayer'), false);

        // ---- Enter: Tab으로 고른 버튼은 눌리고, 마우스를 쓰는 중에는 예전처럼 실행 ----
        await p.evaluate(() => { const b = document.createElement('button'); b.id = 'a11yBtn'; b.textContent = '시험'; b.style.cssText = 'position:fixed;left:50%;top:200px;z-index:5000'; b.onclick = () => { b.dataset.n = +(b.dataset.n || 0) + 1; }; document.body.prepend(b); });
        const counts = () => p.evaluate(() => [__run, +(document.getElementById('a11yBtn').dataset.n || 0)]); await p.evaluate(() => { __run = 0; document.getElementById('a11yBtn').focus(); });
        await key('Tab'); await key('Shift+Tab'); await key('Enter'); assert.deepEqual(await counts(), [0, 1], 'Tab으로 고른 버튼');
        await p.locator('#a11yBtn').click(); await key('Enter'); assert.deepEqual(await counts(), [1, 2], '마우스로 누른 뒤의 Enter는 실행');
        await p.evaluate(() => { openSavePanel(); __run = 0; }); await key('Enter'); assert.equal((await counts())[0], 0, '창이 떠 있으면 실행하지 않는다'); await p.evaluate(() => { closeSavePanel(); __run = 0; });
        // 글자 입력 중 · 한글 조합 중
        await p.locator('.mn-search input').focus(); await p.keyboard.type('a '); await key('Enter'); assert.equal((await counts())[0], 0);
        assert.equal(await p.evaluate(() => { let seen = 0; const i = document.createElement('input'); i.onkeydown = () => seen++; document.body.append(i); i.focus(); for (const isComposing of [true, false]) i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing, bubbles: true })); i.remove(); return seen; }), 1, '조합 중의 Enter는 창이 받지 않는다');

        // ---- 휠 · 말풍선 · 이름 ----
        await key('Escape'); await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-item')].find(e => /원 구성/.test(e.textContent)).click()); const total = p.locator('#houseTotal'); await total.scrollIntoViewIfNeeded(); await total.click(); const before = await total.inputValue();
        for (let i = 0; i < 3; i++) await p.mouse.wheel(0, 100); await p.waitForTimeout(100); assert.equal(await total.inputValue(), before, '휠로 숫자가 바뀌지 않는다');
        await total.focus(); assert.match(await total.getAttribute('aria-label') || '', /의석/);
        for (const [x, y] of [[4, 4], [1436, 896], [1436, 4], [4, 896]]) assert.equal(await p.evaluate(([x, y]) => { const t = document.getElementById('tooltipBox'); positionTooltip(t, '긴 지역구 이름 '.repeat(20), x, y); const r = t.getBoundingClientRect(); t.style.display = 'none'; return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }, [x, y]), true, `말풍선 ${x},${y}`);
        // 고른 곳은 색 말고도 알 수 있다 — 지금 화면(aria-current) · 테두리를 지웠던 조작부의 키보드 초점
        assert.deepEqual(await p.locator('#sideNav [aria-current="page"]').evaluateAll(l => l.map(e => e.textContent.trim())), ['의석 · 원 구성']);
        for (const theme of ['tno', 'light']) for (const type of ['checkbox', 'file', 'color', 'range']) assert.equal(await p.evaluate(([theme, type]) => { window.setThemeMode(theme); const i = document.createElement('input'); i.type = type; document.body.append(i); i.focus({ focusVisible: true }); const w = getComputedStyle(i); const ok = w.outlineStyle === 'solid' && parseFloat(w.outlineWidth) >= 2; i.remove(); return ok; }, [theme, type]), true, `${theme} ${type} 초점`);
        assert.equal(await p.locator('[tabindex]').evaluateAll(l => l.filter(e => e.tabIndex > 0).length), 0, 'Tab 순서는 화면 순서 그대로');

        // ---- 튜토리얼 안: 키보드로 목차를 고르고 실습 때 허용한 곳과 말풍선만 돈다 ----
        await p.evaluate(() => { localStorage.setItem('hemiTutorialDoneIds', '["tour"]'); HemiTutorial.start(); }); assert.equal(await p.evaluate(() => HemiTutorial.state().mode), 'menu');
        for (let i = 0; i < 30 && !(await p.evaluate(() => document.activeElement.matches('.tut-lesson-btn'))); i++) await key('Tab'); await key('Enter');
        assert.equal(await p.evaluate(() => HemiTutorial.state().mode), 'step'); await key('Escape'); assert.equal(await p.evaluate(() => HemiTutorial.isActive()), false);

        assert.deepEqual(errors, []); console.log('키보드 · 창 순서 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
