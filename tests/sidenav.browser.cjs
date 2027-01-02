// 상단 대분류와 독립적인 조작 패널, 하위 폴더 및 검색 회귀 검사
//   python3 -m http.server 8000 & node tests/sidenav.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        for (const theme of ['tno', 'light', 'dark']) {
            const errors = [];
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage();
            p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
            await ctx.addInitScript(t => { localStorage.setItem('hemiThemeMode', t); localStorage.setItem('hemiMenuMode', 'full'); localStorage.removeItem('hemiSideNavCollapsed'); localStorage.removeItem('hemiSideNavClosedGroups'); }, theme);
            await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
            await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3); await p.waitForTimeout(600);
            const category = p.locator('#workspaceTabs [aria-expanded=true]');
            const settled = () => p.waitForFunction(() => !document.querySelector('.sliding'));
            const state = async () => {
                await settled();
                return p.evaluate(() => ['#sideNav','.controls'].map(q => !!document.querySelector(q).offsetWidth));
            };
            assert.equal(await p.locator('#controlsGrip').evaluate(e => getComputedStyle(e).opacity), '0');
            assert.equal(await p.locator('#panelResizer').evaluate(e => getComputedStyle(e,'::after').height), await p.locator('#panelResizer').evaluate(e => getComputedStyle(e).height));
            await category.click();
            assert.deepEqual(await state(), [false,true]);
            await p.click('#workspaceTabs [aria-label="의회"]');
            assert.deepEqual(await state(), [true,true]);
            await p.click('#closeControls');
            assert.deepEqual(await state(), [true,false]);
            await p.click('#controlsGrip'); await settled();
            const edge = await p.locator('#panelResizer').boundingBox();
            const x = edge.x + edge.width / 2, y = edge.y + 60;
            await p.mouse.move(x, y);
            await p.mouse.down();
            await p.mouse.move(x + 55, y, {steps:4});
            await p.mouse.up();
            const moved = await p.locator('#panelResizer').boundingBox();
            assert.ok(moved.x > edge.x + 40);
            await p.click('#controlsGrip');
            assert.deepEqual(await state(), [true,false]);
            await p.click('#controlsGrip'); await settled();
            assert.equal((await p.locator('#panelResizer').boundingBox()).x, moved.x);
            await p.mouse.dblclick(moved.x + moved.width / 2, y);
            assert.deepEqual(await state(), [true,true]);
            assert.equal(await p.locator('.controls').evaluate(e => e.offsetWidth), 400);
            await p.keyboard.press('Tab');
            assert.deepEqual(await state(), [false,false]);
            await p.keyboard.press('Tab');
            assert.deepEqual(await state(), [true,true]);
            await p.keyboard.press('Escape');
            assert.deepEqual(await state(), [true,false]);
            await p.click('#controlsGrip'); await settled();
            // ---- 폴더 안의 폴더: 화면이 여러 장인 탭은 패널이 아니라 여기에서 고른다 ----
            const SUB = '#sideNav [data-side-view="subTabPartypol/', kid = v => p.locator(`${SUB}${v}"]`), subHead = p.locator('#sideNav .mn-sub-head').filter({ hasText: '당내 정치' });
            const subState = () => p.evaluate(() => ({ open: !document.querySelector('#sideNav [data-side-view^="subTabPartypol/"]').closest('.mn-sub').classList.contains('closed'), on: [...document.querySelectorAll('#sideNav .mn-item.active')].map(e => e.dataset.sideView || e.textContent.trim()), tab: currentSubTab.setup, view: HemiSideViews.subTabPartypol.now() }));
            await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'assembly'); }); await p.waitForTimeout(100);
            assert.equal(await kid('contest').isVisible(), false, `${theme}: 처음에는 닫혀 있다`);
            await subHead.click(); await p.waitForTimeout(350);
            assert.deepEqual(await subState(), { open: true, on: ['subTabPartypol/overview'], tab: 'partypol', view: 'overview' }, `${theme}: 폴더를 누르면 펼치고 그 화면으로`);
            await kid('contest').click(); await p.waitForTimeout(100); assert.deepEqual((await subState()).on, ['subTabPartypol/contest']);
            assert.equal(await p.locator('#contentPartypol [data-view], #contentPartypol .pp-views').count(), 0, `${theme}: 패널 안에는 탭이 없다`);
            assert.match(await p.evaluate(() => document.getElementById('mnSectionTitle').textContent), /당내 정치›선출$/, `${theme}: 경로`);
            await subHead.click(); await p.waitForTimeout(350); let ss = await subState(); assert.equal(ss.open, false); assert.equal(ss.on.length, 1, `${theme}: 닫으면 폴더가 켜진 표시를 맡는다`); assert.equal(ss.tab, 'partypol');
            await p.evaluate(() => switchSubTab('setup', 'assembly')); await p.waitForTimeout(100); await subHead.locator('.mn-fold').click(); await p.waitForTimeout(350); ss = await subState(); assert.deepEqual([ss.open, ss.tab], [true, 'assembly'], `${theme}: 화살표는 여닫기만`);
            await p.fill('#mnSearchInput', '징계'); await p.waitForTimeout(80); await p.press('#mnSearchInput', 'Enter'); await p.waitForTimeout(400); ss = await subState(); assert.deepEqual([ss.tab, ss.view], ['partypol', 'discipline'], `${theme}: 검색으로 바로`);
            assert.ok(await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-subitem .mn-text')].filter(e => e.getClientRects().length).every(e => e.scrollWidth <= e.clientWidth + 1)), `${theme}: 하위 항목 이름이 잘리지 않는다`);

            // ---- 심화 기능을 모은 폴더: 머리 = 마지막에 보던 탭으로, 화살표 = 여닫기만, 다른 곳에서 오면 저절로 펼침 ----
            const dirHead = id => p.locator(`#sideNav [data-dir="${id}"] > .mn-sub-head`), dirNow = () => p.evaluate(() => ({ on: [...document.querySelectorAll('#sideNav .mn-item.active')].map(e => e.querySelector('.mn-text').textContent), open: [...document.querySelectorAll('#sideNav .mn-dir:not(.closed)')].map(e => e.dataset.dir), path: document.getElementById('mnSectionTitle').textContent }));
            const dirs = await p.$$eval('#sideNav .mn-dir', nodes => nodes.map(n => n.dataset.dir));
            assert.equal(dirs.length, 18, `${theme}: ${dirs.join(', ')}`);
            assert.equal(new Set(dirs).size, dirs.length, `${theme}: 폴더별 고유 식별자`);
            for (const id of ['electoral', 'power', 'geography', 'diplomacy', 'times']) assert.ok(dirs.includes(id), id);
            // 폴더에 넣어도 사라진 탭이 없다 — 보이는 탭 버튼마다 사이드바 항목이 하나씩
            assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-group:not(.mn-group-locked)')].filter(g => g.style.display !== 'none').map(g => { const m = document.getElementById('mainContent' + g.dataset.main[0].toUpperCase() + g.dataset.main.slice(1)), n = [...m.querySelectorAll(':scope > .sub-tab-container .sub-tab-btn')].filter(b => !b.hidden && b.style.display !== 'none').length, k = [...g.querySelectorAll('.mn-item:not(.mn-locked):not([data-side-view])')].filter(e => !e.matches('.mn-dir > .mn-sub-head') && e.style.display !== 'none' && (!e.closest('.mn-sub') || e.closest('.mn-sub').style.display !== 'none')).length; return n === k ? '' : `${g.dataset.main} ${n}/${k}`; }).filter(Boolean)), []);
            await p.evaluate(() => { switchMainTab('cabinet'); switchSubTab('cabinet', 'system'); }); await p.waitForTimeout(100);
            assert.equal((await dirNow()).open.includes('force'), false, `${theme}: 처음에는 닫혀 있다`);
            await dirHead('force').click(); await p.waitForTimeout(350); let dn = await dirNow(); assert.deepEqual(dn.on, ['군부']); assert.ok(dn.open.includes('force')); assert.match(dn.path, /내각›군부 · 정변›군부$/, `${theme}: 경로에 폴더`);
            await p.locator('#sideNav [data-dir="force"] .mn-subitem').nth(1).click(); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => currentSubTab.cabinet), 'coup');
            await p.evaluate(() => switchSubTab('cabinet', 'system')); await p.waitForTimeout(100); await dirHead('force').locator('.mn-fold').click(); await p.waitForTimeout(350); dn = await dirNow(); assert.equal(dn.open.includes('force'), false); assert.equal(await p.evaluate(() => currentSubTab.cabinet), 'system', `${theme}: 화살표는 여닫기만`);
            await dirHead('force').click(); await p.waitForTimeout(350); assert.equal(await p.evaluate(() => currentSubTab.cabinet), 'coup', `${theme}: 마지막에 보던 탭으로`);
            await dirHead('force').click(); await p.waitForTimeout(350); assert.deepEqual((await dirNow()).on, ['군부 · 정변'], `${theme}: 닫으면 폴더가 켜진 표시를 맡는다`);
            await p.evaluate(() => { switchMainTab('nation'); switchSubTab('nation', 'vassals'); }); await p.waitForTimeout(400); dn = await dirNow(); assert.ok(dn.open.includes('land')); assert.deepEqual(dn.on, ['종속국'], `${theme}: 다른 곳에서 오면 펼친다`);
            await p.fill('#mnSearchInput', '여론조사'); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => document.querySelector('.mn-search-path').textContent), '여론 › 언론 · 조사 › 여론조사'); await p.press('#mnSearchInput', 'Enter'); await p.waitForTimeout(400); assert.deepEqual((await dirNow()).on, ['여론조사']);
            // 시민 여론은 이민자 여론과 짝인 폴더 — 자주 쓰므로 처음부터 펼쳐져 있고, 접으면 접은 대로 기억한다
            assert.ok((await dirNow()).open.includes('citizen'), `${theme}: 시민 여론은 처음부터 펼침`); assert.deepEqual(await p.locator('#sideNav [data-dir="citizen"] .mn-subitem').allInnerTexts(), ['성향', '지지율', '국정 지지율']);
            await dirHead('citizen').locator('.mn-fold').click(); await p.waitForTimeout(350); assert.equal((await dirNow()).open.includes('citizen'), false); assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hemiSideNavOpenSubs')).includes('shut:election/citizen')));
            await p.evaluate(() => { switchMainTab('election'); elecSwitchSub('prob'); }); await p.waitForTimeout(400); dn = await dirNow(); assert.deepEqual(dn.on, ['지지율']); assert.match(dn.path, /여론›시민 여론›지지율$/); assert.ok(dn.open.includes('citizen'));
            // 보이는 탭이 하나뿐이면 폴더 없이 그 항목만
            await p.evaluate(() => { document.getElementById('subTabCouncilArchive').style.display = 'none'; switchMainTab('cabinet'); }); await p.waitForTimeout(150); assert.equal(await dirHead('council').isVisible(), false); assert.equal(await p.locator('#sideNav [data-dir="council"] .mn-subitem').first().innerText(), '국무회의'); await p.evaluate(() => { document.getElementById('subTabCouncilArchive').style.display = ''; });
            assert.ok(await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-item .mn-text')].filter(e => e.getClientRects().length).every(e => e.scrollWidth <= e.clientWidth + 1)), `${theme}: 이름이 잘리지 않는다`);

            // ---- 접힌 상태의 검색 아이콘을 누르면 펼치고 검색 ----
            await category.click(); await p.keyboard.press('Control+k'); await p.waitForTimeout(500);
            await p.click('#mnSearchInput'); await p.waitForTimeout(500);
            assert.equal(await p.evaluate(() => document.body.classList.contains('side-nav-collapsed')), false, `${theme}: 검색을 누르면 펼친다`);
            assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.id), 'mnSearchInput');

            const labels = () => p.locator('#workspaceTabs button:visible').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
            const full = await labels();
            await p.evaluate(() => changeSaveView({menuMode:'simple'}));
            await p.waitForSelector('#workspaceTabs [aria-label="정치"]');
            assert.deepEqual(await labels(), ['의회','정치','내각','국가']);
            for (const [label, keys] of [['의회',['setup','law']], ['정치',['election','vote']], ['내각',['cabinet']], ['국가',['nation']]]) {
                const tab = p.locator('#workspaceTabs [aria-label="' + label + '"]');
                if (await tab.getAttribute('aria-expanded') !== 'true') await tab.click();
                await settled();
                const shown = await p.locator('#mnGroups .mn-group:visible').evaluateAll(gs => gs.map(g => g.dataset.main));
                assert.deepEqual(shown.filter(k => k !== 'campaign'), keys);
            }
            await p.evaluate(() => changeSaveView({menuMode:'full'}));
            await p.waitForSelector('#workspaceTabs [aria-label="입법"]');
            assert.deepEqual(await labels(), full);
            assert.ok(!full.includes('도움말'));
            await p.click('#workspaceMenu');
            await p.click('#saveTabHelpBtn');
            await p.waitForSelector('#mainContentHelp.active .sub-tab-content.active');
            await p.waitForSelector('.mn-group[data-main="help"] .mn-items');
            assert.equal(await p.isVisible('#saveTabBar'), false);
            assert.deepEqual(errors, []);
            await ctx.close();
        }
        console.log('sidenav: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
