// 오류가 나도 게임 전체가 멈추지 않고, 오류 기록은 누를 때만 이 컴퓨터에 저장되는지
//   python3 -m http.server 8000 & STUDIO_TEST_URL=http://127.0.0.1:8000 node tests/error-recovery.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'

;(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true })
    const open = async (url, { lang = 'kr', init, route } = {}) => {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true })
        await ctx.route('https://fonts.googleapis.com/**', r => r.abort())
        if (route) await route(ctx)
        await ctx.addInitScript(l => { try { localStorage.setItem('hemiLang', l) } catch (e) {} }, lang)
        if (init) await ctx.addInitScript(init)
        const page = await ctx.newPage(), errors = []
        page.setDefaultTimeout(20000)
        page.on('pageerror', e => errors.push(process.env.TRACE ? e.stack : e.message))
        await page.goto(base + url)
        return { ctx, page, errors }
    }
    const game = async (options) => {
        const g = await open('/main.html', options)
        await g.page.evaluate(() => startFromPresetOnBoot('builtin:tutorial'))
        await g.page.waitForFunction(() => !!activeSlotId && parties.length > 3 && !document.getElementById('hemiLoad'))
        return g
    }
    try {
        // 1. 화면 하나가 실패하면 그 자리에만 안내가 보이고, 다시 그리면 돌아온다
        {
            const { ctx, page, errors } = await game()
            const r = await page.evaluate(() => {
                const host = document.body.appendChild(document.createElement('div')); host.id = 'faultProbe'
                const { jsx, renderView, clearView } = HemiGameUI
                let bad = true
                const View = () => { if (bad) throw new Error('probe'); return jsx('b', null, 'ok') }
                renderView(host, jsx(View))
                const first = host.textContent, recorded = HemiGameUI.listFaults().filter(f => f.where === 'faultProbe').length
                bad = false; host.querySelector('button').click()
                const retried = host.textContent
                bad = true; renderView(host, jsx(View)); bad = false; renderView(host, jsx(View))
                const redrawn = host.textContent
                const table = document.body.appendChild(document.createElement('table')).appendChild(document.createElement('tbody'))
                bad = true; renderView(table, jsx(View))
                const select = document.body.appendChild(document.createElement('select')); renderView(select, jsx(View))
                const cells = table.querySelectorAll('td .hemi-fault').length
                clearView(host)
                return { first, recorded, retried, redrawn, cells, select: select.childNodes.length, empty: host.childNodes.length }
            })
            assert.match(r.first, /이 화면을 표시하지 못했습니다/)
            assert.deepEqual([r.recorded, r.retried, r.redrawn, r.cells, r.select, r.empty], [1, 'ok', 'ok', 1, 0, 0])

            // 2. 기능 하나가 다시 그리다 실패해도 나머지 겹과 다음 동작은 이어진다
            const layers = await page.evaluate(() => {
                const log = []
                const wrap = (name, after) => { const o = window[name]; window[name] = function () { const r = o.apply(this, arguments); after(); return r } }
                wrap('refreshUI', () => { throw new Error('one feature') })
                wrap('refreshUI', () => log.includes('outer') || log.push('outer'))
                refreshUI()
                wrap('switchSubTab', () => { throw new Error('one tab') })
                switchSubTab('law', 'bill'); log.push(viewState.currentMainTab)
                // 자료를 넣는 함수의 실패는 삼키지 않는다 (세이브를 되돌릴 수 있게)
                wrap('setAppState', () => { if (window.__bad) throw new Error('bad data') })
                window.__bad = true
                const name = document.getElementById('nationNameInput').value, state = getAppState()
                state.config.nationName = 'changed'
                try { applyStateSafely(state); log.push('swallowed') } catch (e) { log.push(e.message) }
                window.__bad = false
                log.push(typeof getAppState().parliament)
                return log
            })
            assert.deepEqual(layers, ['outer', 'law', 'bad data', 'object'])

            // 3. 저장할 상태를 만들지 못하면 마지막 저장을 두고 알린다
            const saved = await page.evaluate(() => {
                const before = JSON.stringify(loadSlotState(activeSlotId)), real = window.currentStateJSON
                window.currentStateJSON = () => { throw new Error('state') }
                const result = saveActiveNow(true)
                window.currentStateJSON = real
                return [result, JSON.stringify(loadSlotState(activeSlotId)) === before, localState.saveDirty]
            })
            assert.deepEqual(saved, [false, true, true])
            assert.match(await page.locator('.hemi-dialog-msg').innerText(), /지금 상태를 저장하지 못했습니다/)
            await page.locator('.hemi-dialog-btn.cancel').click()
            // 저장하지 못한 채 다른 세이브로 떠나려 하면 먼저 묻는다
            const left = await page.evaluate(() => {
                const real = window.currentStateJSON; window.currentStateJSON = () => { throw new Error('state') }
                localState.autosaveEnabled = true; window.__left = false
                confirmSaveBeforeLeaving('', () => { window.__left = true })
                window.currentStateJSON = real
                return window.__left
            })
            assert.equal(left, false)
            await page.locator('.hemi-dialog-msg', { hasText: '떠날까요' }).waitFor()
            await page.locator('.hemi-dialog-btn.cancel').click()
            assert.equal(await page.evaluate(() => window.__left), false)
            assert.equal(await page.evaluate(() => saveActiveNow(true)), true, '원인이 사라지면 다시 저장한다')

            // 4. 기록 파일에 이름 · 위치 · 주소 · 키가 남지 않는다. 스스로 보내지도 않는다
            const sent = []
            page.on('request', q => { if (!q.url().startsWith(base) && !q.url().startsWith('blob:')) sent.push(q.url()) })
            const secrets = ['hong@example.com', 'C:\\Users\\Hong\\Documents', '/home/hong', 'sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWx', '비밀 세이브', 'SecretSave', '홍길동', 'data:image/png']
            await page.evaluate(() => {
                document.getElementById('nationNameInput').value = 'Nation of Test'
                const f = (m, s) => { const e = new Error(m); if (s) e.stack = s; HemiGameUI.recordFault('script', e, 'probe') }
                f('cannot open C:\\Users\\Hong\\Documents\\Hemicycle\\Saves\\비밀 세이브\\save.json')
                f('ENOENT: /home/hong/Saves/x.json'); f('key sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWx rejected for hong@example.com')
                f('save "SecretSave" of 홍길동 failed'); f('photo data:image/png;base64,AAAA'); f('Nation of Test broke')
                f("Cannot read properties of undefined (reading 'seats')", 'TypeError: x\n    at draw (file:///C:/Users/Hong/AppData/Hemicycle/resources/app/js/media.js:12:5)\n    at C:\\Users\\Hong\\secret.js:1:1')
                try { JSON.parse('{"name":"홍길동"') } catch (e) { HemiGameUI.recordFault('file', e) }
            })
            const [download] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => HemiGameUI.saveReport())])
            const text = fs.readFileSync(await download.path(), 'utf8'), report = JSON.parse(text)
            for (const s of [...secrets, 'Hong', 'Nation of Test']) assert.ok(!text.includes(s), '기록에 남음: ' + s)
            assert.equal(report.format, 'hemicycle-report@1'); assert.equal(typeof report.saves, 'number')
            const probe = report.faults.find(f => f.message.includes("reading 'seats'"))
            assert.deepEqual(probe.stack, ['draw js/media.js:12:5'], '게임 파일의 위치만 남긴다')
            assert.match(download.suggestedFilename(), /^hemicycle-report-\d+\.json$/)
            assert.deepEqual(sent, [])
            assert.deepEqual(errors, [])

            // 5. 설정 창의 단추로도 바깥 화면의 기록을 받는다
            await page.evaluate(() => openSettingsPanel())
            const frame = page.frameLocator('iframe[src*="settings.html"]')
            await frame.locator('.mn-item[data-section="dev"]').click()
            const [fromSettings] = await Promise.all([page.waitForEvent('download'), frame.locator('#faultReportBtn').click()])
            assert.ok(JSON.parse(fs.readFileSync(await fromSettings.path(), 'utf8')).faults.some(f => f.where === 'probe'))
            await ctx.close()
        }
        // 6. 읽지 못하는 파일은 알리고 지금 게임을 그대로 둔다
        {
            const { ctx, page, errors } = await game({ lang: 'en' })
            const before = await page.evaluate(() => [activeSlotId, parties.length])
            await page.setInputFiles('#fileLoadJsonTab', { name: 'broken.hemi', mimeType: 'application/octet-stream', buffer: Buffer.from('{"parliament":{"par') })
            await page.locator('.hemi-dialog').waitFor()
            assert.ok(!/[가-힣]/.test(await page.locator('.hemi-dialog').innerText()))
            assert.deepEqual(await page.evaluate(() => [activeSlotId, parties.length]), before)
            assert.deepEqual(errors, [])
            await ctx.close()
        }
        // 7. 시작하다 실패하면 로딩에 멈추지 않고 알린다
        {
            const { ctx, page } = await open('/main.html', { init: () => addEventListener('DOMContentLoaded', () => { window.restoreStartup = () => { throw new Error('startup') } }) })
            await page.locator('.hemi-dialog').waitFor()
            assert.match(await page.locator('.hemi-dialog-msg').innerText(), /게임을 여는 중에 문제가 생겼습니다/)
            await page.waitForFunction(() => !document.getElementById('hemiLoad'))
            await ctx.close()
        }
        // 8. 저장소 · IndexedDB · 압축 · 앱 기능이 없거나 스크립트 하나가 빠져도 열린다
        {
            const { ctx, page, errors } = await open('/main.html', { init: () => {
                for (const k of ['localStorage', 'sessionStorage', 'indexedDB']) Object.defineProperty(window, k, { get() { throw new DOMException('denied', 'SecurityError') } })
                delete window.CompressionStream; delete window.DecompressionStream
            } })
            await page.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('.side-nav'))
            await page.evaluate(() => { switchSubTab('law', 'bill'); switchSubTab('setup', 'party') })
            assert.deepEqual(errors, [], '저장소가 막힌 화면')
            assert.equal(await page.evaluate(() => HemiGameUI.buildReport().support.localStorage), false)
            await ctx.close()
        }
        {
            const { ctx, page } = await open('/main.html', { init: () => { window.hemicycleDesktop = {} } })
            await page.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('.side-nav'))
            await ctx.close()
        }
        {
            const { ctx, page } = await game({ route: c => c.route('**/js/podium.js', r => r.abort()) })
            await page.evaluate(() => { switchSubTab('law', 'bill'); refreshUI() })
            assert.ok(await page.evaluate(() => HemiGameUI.listFaults().some(f => f.kind === 'file' && f.where === 'js/podium.js')))
            await ctx.close()
        }
        console.log('화면 · 기능 격리, 저장과 파일 실패 안내, 오류 기록 저장 통과')
    } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
