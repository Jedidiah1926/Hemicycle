// 언어 2 × 테마 3 화면 점검: 글자 누락 · 드러난 키 · 영어 화면의 한글 · 글꼴 · 잘림 · 겹침 · 가로 스크롤 · 대비 · 테마 잔여 스타일 · 콘솔 오류
//   python3 -m http.server 8000 & STUDIO_TEST_URL=http://127.0.0.1:8000 node tests/i18n-theme.browser.cjs
//   기본: 1366×768에서 대표 조합 셋. FULL=1: 여섯 조합 × 네 해상도
//   ONLY=main/subTab(정규식) · COMBO=en/dark · SIZE=1280x720 · SHOTS=폴더(화면 저장) · REPORT=파일(전체 결과 JSON) · LIST=1(실패해도 끝까지 목록만)
//   frontend/node_modules가 있으면 React 개발 빌드를 임시로 만들어 경고까지 본다 (REACT_DEV=0이면 배포 번들 그대로)
const { chromium } = require('playwright'), assert = require('node:assert/strict')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { pathToFileURL } = require('node:url')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', root = path.join(__dirname, '..')
const FULL = process.env.FULL === '1', ONLY = process.env.ONLY && new RegExp(process.env.ONLY)
const SIZES = [[1280, 720], [1366, 768], [1920, 1080], [2560, 1440]].filter(s => process.env.SIZE ? s.join('x') === process.env.SIZE : FULL || s[0] === 1366)
const COMBOS = ['kr/tno', 'kr/dark', 'kr/light', 'en/tno', 'en/dark', 'en/light'].filter(c => process.env.COMBO ? c === process.env.COMBO : FULL || ['kr/dark', 'en/tno', 'en/light'].includes(c))

async function reactDev() {
    const front = path.join(root, 'frontend')
    if (process.env.REACT_DEV === '0' || !fs.existsSync(path.join(front, 'node_modules/vite'))) return null
    const { build } = await import(pathToFileURL(path.join(front, 'node_modules/vite/dist/node/index.js')))
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-react-dev-'))
    await build({ root: front, configFile: false, logLevel: 'error', define: { 'process.env.NODE_ENV': '"development"' }, esbuild: { jsxDev: false },
        build: { outDir: dir, emptyOutDir: false, copyPublicDir: false, minify: false, lib: { entry: path.join(front, 'src/game-ui.ts'), name: 'HemiGameUI', formats: ['iife'], fileName: () => 'game-ui.js' } } })
    const text = fs.readFileSync(path.join(dir, 'game-ui.js'), 'utf8')
    fs.rmSync(dir, { recursive: true, force: true })
    return text
}

// 화면 안에서 도는 검사. 보이는 글자만 본다.
function audit({ lang, mode, data }) {
    const out = [], seen = new Set()
    const add = (kind, el, detail) => {
        const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''
        const host = el.closest('[id]')
        const where = (host && host !== el ? '#' + host.id + ' ' : '') + (el.id ? '#' + el.id : el.tagName.toLowerCase() + cls)
        const key = kind + '|' + where + '|' + detail
        if (seen.has(key)) return
        seen.add(key); out.push({ kind, where, detail })
    }
    const vw = innerWidth, vh = innerHeight, color = s => { const n = (s.match(/[\d.]+/g) || []).map(Number); return s.startsWith('color(srgb') ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : s.startsWith('rgb') ? [n[0], n[1], n[2], n[3] ?? 1] : null }
    const over = (a, b) => { const t = a[3]; return [0, 1, 2].map(i => a[i] * t + b[i] * (1 - t)).concat(1) }
    const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
    const styles = new Map(), css = el => { let s = styles.get(el); if (!s) styles.set(el, s = getComputedStyle(el)); return s }
    // 바탕색은 겹친 순서대로. 그림 · 그라데이션이 있으면 재지 않는다
    const ground = el => { const stack = []; for (let e = el; e; e = e.parentElement) { const s = css(e); if (s.backgroundImage !== 'none' && !/repeating|0\.0\d/.test(s.backgroundImage)) return null; const c = color(s.backgroundColor); if (!c) return null; if (c[3]) { stack.push(c); if (c[3] === 1) break } } let g = [255, 255, 255, 1]; if (!stack.length || stack[stack.length - 1][3] < 1) stack.push(mode === 'light' ? [255, 255, 255, 1] : [0, 0, 0, 1]); for (const c of stack.reverse()) g = over(c, g); return g }
    const alpha = el => { let a = 1; for (let e = el; e; e = e.parentElement) a *= Number(css(e).opacity); return a }
    const KEY = /(?:^|\s)(?:sim|common|home|settings|maker|map|tutorial|saveSelect|credits|roadmap|studio|help|news|lang|error|pv|core)\.[A-Za-z][\w-]*(?:\.[\w-]+)*(?=$|[\s,)])/
    // 제작자 · 자료 출처의 고유 이름은 어느 언어에서나 적힌 그대로 둔다
    const NAMES = ['왕조명', '스노든', '사세공', '델리델리델리만쥬', '중앙선거관리위원회']
    const foreign = s => (s.match(/[가-힣]+/g) || []).filter(w => !data.includes(w) && !NAMES.includes(w))
    const top = [...document.querySelectorAll('.hemi-dialog-overlay,[aria-modal="true"]')].filter(e => e.getClientRects().length && css(e).visibility !== 'hidden').pop()
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const leaves = []
    for (let n; (n = walker.nextNode());) {
        const text = n.data.trim(), el = n.parentElement
        if (!text || !el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TEXTAREA)$/.test(el.tagName) || el.closest('svg,#hemiLoad,[data-lang-native],.home-lang-menu')) continue
        // 업데이트 로그의 지난 기록은 한국어로만 두고 화면에 그렇게 적는다
        const history = el.closest('#releaseHub')
        const s = css(el)
        if (s.visibility === 'hidden' || s.display === 'none' || !el.getClientRects().length || !el.checkVisibility()) continue
        if (KEY.test(text) && !el.closest('code,pre')) add('key', el, text.slice(0, 60))
        if (/\bundefined\b|\bNaN\b|\[object /.test(text)) add('key', el, text.slice(0, 60))
        if (lang === 'en' && !history && /[가-힣]/.test(text)) { const f = foreign(text); if (f.length) add('hangul', el, text.slice(0, 80)) }
        const range = document.createRange(); range.selectNodeContents(n)
        const r = range.getBoundingClientRect()
        if (r.width < 2 || r.height < 2) continue
        const family = s.fontFamily.toLowerCase(), code = el.closest('code,pre,kbd,.mono,[data-look]')
        if (!code && !el.closest('[class*=ic-]') && mode !== 'tno' && /^["']?(neodunggeunmo|vt323)/.test(family.replace(/["']?hemi ?icons?[^,]*,\s*/, ''))) add('font', el, family.slice(0, 60))
        if (!code && mode === 'tno' && /^["']?(pretendard|inter|arial|sans-serif|times)/.test(family)) add('font', el, family.slice(0, 60))
        // 화면 · 스크롤 칸 안에 실제로 보이는 부분만
        let clip = { l: 0, t: 0, r: vw, b: vh }, ellipsis = false, gone = false, cutX = null, cutY = null
        for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
            const c = css(e); if (c.textOverflow === 'ellipsis') ellipsis = true
            if (c.overflowX !== 'visible' || c.overflowY !== 'visible') {
                const b = e.getBoundingClientRect()
                if (c.overflowX === 'hidden' && !cutX && (r.right > b.right + 1.5 || r.left < b.left - 1.5) && r.left < b.right && r.right > b.left) cutX = e
                if (c.overflowY === 'hidden' && !cutY && r.bottom > b.bottom + 3 && r.top < b.bottom - 3) cutY = e
                clip = { l: Math.max(clip.l, b.left), t: Math.max(clip.t, b.top), r: Math.min(clip.r, b.right), b: Math.min(clip.b, b.bottom) }
            }
            if (c.position === 'fixed') break
        }
        if (r.left >= clip.r || r.right <= clip.l || r.top >= clip.b || r.bottom <= clip.t) gone = true
        if (gone) continue
        const collapsed = el.closest('.side-nav.collapsed,.closed,[aria-hidden="true"]')
        if (!collapsed && cutX && !ellipsis && alpha(el) > .05) add('clip', el, text.slice(0, 50) + ' ⟂ ' + (cutX.id || cutX.className || cutX.tagName).toString().slice(0, 40))
        const lines = [...range.getClientRects()].filter(q => q.width > 1 && q.height > 1)
        const button = el.closest('button,.add-btn,select,[role=button]')
        if (button && !collapsed && !ellipsis) { const b = button.getBoundingClientRect(); if (r.right > b.right + 1.5 || r.left < b.left - 1.5 || r.bottom > b.bottom + 4 || r.top < b.top - 4) add('spill', button, text.slice(0, 50)) }
        const cx = Math.min(vw - 1, Math.max(0, (Math.max(r.left, clip.l) + Math.min(r.right, clip.r)) / 2)), cy = (Math.max(r.top, clip.t) + Math.min(r.bottom, clip.b)) / 2
        const hit = document.elementFromPoint(cx, cy), covered = !hit || !(hit === el || el.contains(hit) || hit.contains(el))
        const disabled = el.closest(':disabled,[aria-disabled=true],.disabled,.locked')
        if (!covered && !collapsed) {
            const bg = ground(el), fg = color(s.webkitTextFillColor || s.color) || color(s.color)
            // 막대 위의 숫자처럼 형제 요소가 바탕인 곳은 색을 화면이 따로 고른다 (r.dark)
            const onBar = el.closest('.elec-seg-lbl')
            // 색을 자료로 정하는 글자(정당 색 등)는 style에 색이 직접 있다
            if (!onBar && bg && fg && fg[3] > 0 && !/[\u{1F000}-\u{1FFFF}☀-➿]/u.test(text)) {
                const a = alpha(el), shown = over([fg[0], fg[1], fg[2], fg[3] * a], bg), c = ratio(shown, bg), big = parseFloat(s.fontSize) >= 18.6 || (parseFloat(s.fontSize) >= 14 && Number(s.fontWeight) >= 700)
                const need = disabled ? 2 : big ? 2.5 : 3
                if (c < need) add(disabled ? 'dim-disabled' : 'contrast', el, c.toFixed(2) + ' ' + s.color + ' on ' + bg.slice(0, 3).map(Math.round) + ' “' + text.slice(0, 30) + '”')
            }
            for (const q of lines) leaves.push({ el, text, r: { l: Math.max(q.left, clip.l), r: Math.min(q.right, clip.r), t: Math.max(q.top, clip.t), b: Math.min(q.bottom, clip.b) } })
        }
    }
    // 위에 뜬 창 · 메뉴가 아래 글자를 덮은 것은 겹침이 아니다: 두 글자 사이에 불투명한 바탕이 있는지 본다
    const between = (a, b, w, h) => {
        const x = Math.max(a.r.l, b.r.l) + w / 2, y = Math.max(a.r.t, b.r.t) + h / 2
        let met = 0
        for (const e of document.elementsFromPoint(x, y)) {
            if (e === a.el || e === b.el) { if (++met === 2) return false }
            const c = color(css(e).backgroundColor)
            if (c && c[3] === 1 && !(e.contains(a.el) && e.contains(b.el))) return true
        }
        return false
    }
    // 겹침: 서로 품지 않은 두 글자가 같은 자리에 있고 둘 다 맨 위에 보일 때
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
        const a = leaves[i], b = leaves[j]
        if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue
        const w = Math.min(a.r.r, b.r.r) - Math.max(a.r.l, b.r.l), h = Math.min(a.r.b, b.r.b) - Math.max(a.r.t, b.r.t)
        if (w > 6 && h > 6 && !a.el.closest('.elec-seg-lbl') && !between(a, b, w, h)) add('overlap', a.el, a.text.slice(0, 30) + ' × ' + b.text.slice(0, 30))
    }
    for (const el of document.querySelectorAll('[title],[data-hemi-tip],[placeholder],[aria-label]')) {
        if (!el.getClientRects().length || el.closest('[data-lang-native],.home-lang-menu')) continue
        for (const k of ['title', 'data-hemi-tip', 'placeholder', 'aria-label']) {
            const v = el.getAttribute(k); if (!v) continue
            if (KEY.test(v)) add('key', el, k + '=' + v.slice(0, 60))
            if (lang === 'en' && foreign(v).length) add('hangul', el, k + '=' + v.slice(0, 80))
        }
    }
    if (lang === 'en') for (const o of document.querySelectorAll('option')) if (o.parentElement.getClientRects().length && foreign(o.textContent).length) add('hangul', o.closest('select'), 'option ' + o.textContent.trim().slice(0, 50))
    if (document.documentElement.scrollWidth > vw + 1) add('hscroll', document.documentElement, 'page ' + document.documentElement.scrollWidth + '>' + vw)
    // 중점 과제 나무 · 로드맵 경로 줄 · 지역 경제의 넓은 표는 일부러 옆으로 끌어 본다
    // 가로 스크롤: 표 · 지도 · 그래프처럼 일부러 둔 칸은 overflow-x만 따로 정한다
    const scrolls = []
    for (const el of document.querySelectorAll('body *')) {
        if (!el.getClientRects().length) continue
        const s = css(el)
        if (/auto|scroll/.test(s.overflowY) && /auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 40 && !el.matches('.cpe-tree-wrap,.path,.econ-tablewrap') && !/TEXTAREA|SELECT/.test(el.tagName)) add('hscroll', el, el.scrollWidth + '>' + el.clientWidth)
        if (top && (top.contains(el) || el.contains(top)) && /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 2) scrolls.push(el)
    }
    for (const a of scrolls) for (const b of scrolls) if (a !== b && a.contains(b) && b.clientHeight > a.clientHeight * .6 && css(b).overscrollBehaviorY === 'auto' && !/TEXTAREA|SELECT/.test(b.tagName)) add('nested', b, 'inside ' + (a.id || a.className))
    if (window.HemiLang) for (const k of HemiLang.missing()) add('key', document.body, 'missing ' + k)
    return out
}

const MAIN_MODALS = [
    ['party-file', () => { document.getElementById('subTabParty').click(); changeSaveView({ partyUi: 'file' }); refreshUI() }, () => {}],
    ['party-file-open', () => HemiPartyFile.open(parties.find(p => p.seatsHouse > 0).id), () => { changeSaveView({ partyUi: 'cards' }); refreshUI() }],
    ['save', () => openSavePanel(), () => closeSavePanel()], ['date', () => openDatePanel(), () => closeDatePanel()],
    ['calendar', () => HemiCalendarPanel.open(), () => HemiCalendarPanel.close && HemiCalendarPanel.close()],
    ['tutorial', () => { HemiTutorial.start(); HemiTutorial.showMenu() }, () => HemiTutorial.stop()],
    ['shortcut-alert', () => { HemiUI.alert(i18n('sim.tabs.8')) }, () => document.querySelector('.hemi-dialog-btn').click()],
]
const PAGES = {
    index: [['menu'], ['start-new', () => { openSaveSelectModal(); switchSaveSelectTab('new') }], ['start-continue', () => switchSaveSelectTab('continue')], ['start-stories', () => switchSaveSelectTab('stories')], ['tutorial', () => { closeSaveSelectModal(); openTutorialModal() }], ['credits', () => { closeTutorialModal(); return HemiCredits.open() }]],
    settings: ['theme', 'font', 'display', 'play', 'save', 'lang', 'dev'].map(k => [k, k => document.querySelector(`.mn-item[data-section="${k}"]`).click(), k]),
    roadmap: [['roadmap'], ['detail', () => document.querySelector('.rd-card.has-detail').click()], ['updates', () => { location.hash = 'updates' }]],
    maker: [['hub']],
    scenario: ['info', 'starts', 'focus', 'articles', 'events', 'decisions', 'ops', 'crises', 'endings', 'adv'].map(k => [k, k => HemiCampaignEditor.setTab(k), k]).concat([['json', () => document.querySelector('[data-mode="json"]').click()]]),
    challenge: [['start'], ['example', () => document.getElementById('scnExample').click()]],
    studio: [['about']].concat(['start', 'focus', 'events', 'decisions', 'endings', 'ai', 'check'].map(k => [k, k => document.querySelector(`[data-a="sec"][data-v="${k}"]`).click(), k])),
    map: [['empty'], ['more', () => document.getElementById('btnMoreMenu').click()], ['export', () => { document.body.click(); document.getElementById('btnExportMenu').click() }]],
}

// 다른 테마로 갔다가 돌아왔을 때 남은 스타일: 처음 연 화면과 색 · 테두리 · 글꼴 · 크기가 같아야 한다
function look() {
    return [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && !e.closest('svg,#hemiLoad,#hemiTip,.save-tab-bar')).map(e => {
        const s = getComputedStyle(e), r = e.getBoundingClientRect()
        return [e.tagName + (e.id ? '#' + e.id : '.' + String(e.className).replace(/\bhs\d+/g, '').trim().slice(0, 40)), s.color, s.backgroundColor, s.borderTopColor, s.fontFamily, s.boxShadow, Math.round(r.width) + 'x' + Math.round(r.height)].join(' | ')
    })
}
const SWITCH_TABS = ['subTabParty', 'subTabLawbook', 'subTabVote', 'subTabCabinetmembers', 'subTabPeople', 'subTabEcoFiscal', 'subTabEcoOverview', 'elecSubTabPolls', 'elecSubTabCivil', 'subTabSupreme', 'subTabLocalgov', 'subTabMilitary', 'subTabWorldmap', 'subTabLinks']

;(async () => {
    const dev = await reactDev()
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true })
    const found = new Map(), shots = process.env.SHOTS
    let views = 0
    const note = (screen, combo, size, issue) => { const k = [issue.kind, screen, issue.where, issue.detail].join('|'), e = found.get(k) || { screen, ...issue, at: [] }; e.at.push(combo + ' ' + size); found.set(k, e) }
    try {
        // 조합마다 따로 창을 쓰므로 기본 점검은 함께 돌린다. FULL은 화면이 많아 차례로
        const inspect = async combo => {
            const [lang, mode] = combo.split('/')
            const ctx = await browser.newContext({ viewport: { width: SIZES[0][0], height: SIZES[0][1] }, reducedMotion: 'reduce' })
            await ctx.route('https://fonts.googleapis.com/**', r => r.abort())
            if (dev) await ctx.route('**/js/game-ui.js', r => r.fulfill({ contentType: 'text/javascript', body: dev }))
            await ctx.addInitScript(([l, m]) => { localStorage.setItem('hemiLang', l); localStorage.setItem('hemiThemeMode', m); addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; document.head.append(s) }) }, [lang, mode])
            let screen = '', size = ''
            const open = async url => {
                const page = await ctx.newPage(); page.setDefaultTimeout(30000)
                page.on('pageerror', e => note(screen, combo, size, { kind: 'console', where: 'pageerror', detail: e.message.slice(0, 200) }))
                page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) note(screen, combo, size, { kind: 'console', where: 'console.error', detail: m.text().slice(0, 300) }) })
                screen = url; await page.goto(base + '/' + url); await page.waitForFunction(() => window.i18n && (!window.HemiLang || HemiLang.lang === 'kr' || HemiLang.ready))
                await page.evaluate(() => document.fonts.ready)
                return page
            }
            const check = async (page, name, data) => {
                screen = name; views++
                await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
                for (const issue of await page.evaluate(audit, { lang, mode, data })) note(name, combo, size, issue)
                if (shots) { const dir = path.join(shots, combo.replace('/', '-') + '-' + size); fs.mkdirSync(dir, { recursive: true }); await page.screenshot({ path: path.join(dir, name.replace(/\W+/g, '-') + '.png') }) }
            }
            // 메인 화면 · 메이커 · 설정 · 로드맵
            for (const [name, steps] of Object.entries(PAGES)) {
                if (ONLY && !steps.some(s => ONLY.test(name + '/' + s[0]))) continue
                for (const [w, h] of SIZES) {
                    size = w + 'x' + h
                    const page = await open(name + '.html'); await page.setViewportSize({ width: w, height: h })
                    await page.waitForTimeout(400)
                    for (const [step, run, arg] of steps) { screen = name + '/' + step; if (run) { await page.evaluate(run, arg); await page.waitForTimeout(150) } if (!ONLY || ONLY.test(screen)) await check(page, screen, '한국어') }
                    await page.close()
                }
            }
            // 본편
            if (!ONLY || !Object.keys(PAGES).some(n => ONLY.source.startsWith(n))) {
                size = SIZES[0].join('x')
                for (const kind of lang === 'en' ? ['blank', 'korea'] : ['korea']) {
                const top = kind === 'korea' ? 'main' : 'blank'
                const page = await open('main.html')
                // korea: 자료가 많은 화면 · blank: 영어로 새로 시작한 게임에는 한글이 하나도 없어야 한다
                await page.evaluate(kind => kind === 'korea' ? startFromPresetOnBoot('builtin:korea') : createNamedSlotFromCurrentState('blank'), kind)
                await page.waitForFunction(() => !!activeSlotId && parties.length > 3 && !document.getElementById('hemiLoad'))
                await page.evaluate(() => changeSaveView({ menuMode: 'full' }))
                await page.waitForTimeout(500)
                const data = kind === 'blank' ? '한국어' : await page.evaluate(() => JSON.stringify(getAppState(), (k, v) => typeof v === 'string' && v.length > 20000 ? '' : v) + document.querySelector('.save-tab-bar').textContent)
                // 선거 조작 탭은 들어갈지 묻는 창이 먼저 뜬다 (tests/political-costs가 따로 본다)
                const tabs = await page.evaluate(() => [...document.querySelectorAll('[id^=subTab],[id^=elecSubTab]')].filter(b => b.id !== 'subTabFraud' && b.style.display !== 'none' && !b.hidden).map(b => ({ id: b.id, views: (HemiSideViews[b.id]?.list() || []).map(v => v.id) })))
                for (const [w, h] of kind === 'blank' ? SIZES.slice(0, 1) : SIZES) {
                    size = w + 'x' + h; await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150)
                    for (const tab of tabs) for (const view of tab.views.length ? tab.views : ['']) {
                        const name = top + '/' + tab.id + (view && '/' + view); screen = name
                        if (ONLY && !ONLY.test(name)) continue
                        await page.evaluate(({ id, view }) => { document.getElementById(id).click(); if (view) HemiSideViews[id].go(view) }, { id: tab.id, view })
                        await page.waitForTimeout(tab.id === 'subTabWorldmap' || tab.id === 'subTabEconblocs' ? 500 : 60)
                        await check(page, name, data)
                    }
                    for (const [name, show, hide] of MAIN_MODALS) {
                        screen = top + '/modal-' + name
                        if (ONLY && !ONLY.test(screen)) continue
                        await page.evaluate(show); await page.waitForTimeout(150); await check(page, screen, data); await page.evaluate(hide)
                    }
                }
                if (kind === 'korea' && (!ONLY || ONLY.test('main/switch'))) {
                    size = SIZES[0].join('x'); await page.setViewportSize({ width: SIZES[0][0], height: SIZES[0][1] })
                    for (const id of SWITCH_TABS) {
                        assert.ok(tabs.some(t => t.id === id), id + ' 탭이 없음')
                        screen = 'main/switch/' + id
                        await page.evaluate(id => document.getElementById(id).click(), id); await page.mouse.move(0, 0); await page.waitForTimeout(400)
                        const before = await page.evaluate(look)
                        for (const other of ['tno', 'dark', 'light'].filter(m => m !== mode)) {
                            await page.evaluate(m => setThemeMode(m), other); await page.waitForTimeout(80)
                            await page.evaluate(m => setThemeMode(m), mode); await page.waitForTimeout(80)
                            // 차트는 테마가 바뀐 다음 프레임에 다시 그려져 높이가 잠깐 1px 다르다. 바쁜 컴퓨터에서는 80ms로 모자라므로 가라앉기를 2초까지 기다리고, 그래도 다르면 남은 스타일이다
                            let after, at
                            for (const end = Date.now() + 2000; ;) {
                                after = await page.evaluate(look); at = before.findIndex((x, i) => x !== after[i])
                                if (at < 0 || Date.now() > end) break
                                await page.waitForTimeout(100)
                            }
                            if (at >= 0) note(screen, combo, size, { kind: 'residue', where: other + '→' + mode, detail: before[at].replace(/"[^|]*sans-serif/, '') + ' ⇒ ' + after[at].replace(/"[^|]*sans-serif/, '') })
                        }
                        // 단추 · 입력 칸: 올리거나 초점을 주어도 자리 · 크기가 그대로인지 (모서리에 붙은 0.5px 미만은 반올림)
                        const moved = await page.evaluate(() => [...document.querySelectorAll('.controls-content :is(button,input,select)')].filter(e => !e.disabled && e.checkVisibility()).slice(0, 60).flatMap(e => {
                            const box = () => { const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return [r.left - p.left, r.top - p.top, r.width, r.height, p.width, p.height] }
                            const a = box(); e.focus({ preventScroll: true }); const b = box(); e.blur()
                            return a.some((v, i) => Math.abs(v - b[i]) > .5) ? [(e.id || e.className || e.tagName) + ' ' + a.map(Math.round) + ' ⇒ ' + b.map(Math.round)] : []
                        }))
                        moved.forEach(d => note(screen, combo, size, { kind: 'shift', where: 'focus', detail: d }))
                        const targets = await page.$$('.controls-content button:not(:disabled)')
                        let n = 0
                        for (const t of targets) {
                            const a = await t.boundingBox(); if (!a || a.y < 60 || a.y + a.height > SIZES[0][1] - 10 || ++n > 12) continue
                            const lay = e => [e.offsetWidth, e.offsetHeight, e.offsetLeft, e.offsetTop].join()
                            const was = await t.evaluate(lay); await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
                            const now = await t.evaluate(lay); if (was !== now) note(screen, combo, size, { kind: 'shift', where: 'hover', detail: await t.evaluate(e => e.id || e.className) + ' ' + was + ' ⇒ ' + now })
                        }
                        await page.mouse.move(0, 0); views++
                    }
                }
                await page.close()
                }
            }
            await ctx.close()
            console.log(combo, '점검함')
        }
        if (FULL) for (const combo of COMBOS) await inspect(combo)
        else await Promise.all(COMBOS.map(inspect))
    } finally { await browser.close() }
    const list = [...found.values()].sort((a, b) => (a.kind + a.screen).localeCompare(b.kind + b.screen))
    if (process.env.REPORT) fs.writeFileSync(process.env.REPORT, JSON.stringify(list, null, 1))
    const count = {}; list.forEach(i => { count[i.kind] = (count[i.kind] || 0) + 1 })
    console.log(`화면 ${views}장`, count)
    if (list.length) list.slice(0, 80).forEach(i => console.log(`[${i.kind}] ${i.screen} ${i.where} — ${i.detail} (${i.at.length}: ${i.at[0]})`))
    if (process.env.LIST !== '1') assert.equal(list.length, 0, '언어 · 테마 점검에서 문제를 찾음')
})().catch(e => { console.error(e.message || e); process.exit(1) })
