const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000'
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(base + '/main.html')
    await page.evaluate(() => startFromPresetOnBoot('builtin:korea'))
    await page.waitForFunction(() => !!activeSlotId && parties.length > 3)
    page.setDefaultTimeout(9000)
    await page.waitForFunction(() => !document.getElementById('hemiLoad'))
    const id = await page.evaluate(() => {
      changeSaveView({ menuMode: 'full' })
      addCommittee('A & B', ['보건'])
      const c = simState.committees.at(-1)
      for (const id of ['review1', 'review2']) {
        const b = HemiElection.legislation.propose(
          {
            id,
            title: id,
            content: '',
            articles: [],
            kind: 'law',
            tags: ['보건'],
            threshold: 0.5,
          },
          null,
          false,
          simState.committees,
        )
        b.committeeId = c.id
        b.committeeStatus = 'pending'
        simState.bills.push(b)
      }
      switchSubTab('law', 'committee')
      renderCommitteeTab()
      return c.id
    })
    const card = page
      .locator('.cm-card')
      .filter({ has: page.locator('#cmVote-review1') })
    const mode = card
      .locator('.cm-fields select')
      .filter({ has: page.locator('option[value=manual]') })
    await mode.selectOption('manual')
    assert.ok(await card.locator('.cm-manual input').count())
    await mode.selectOption('auto')
    const first = page.locator('#cmVote-review1'),
      other = page.locator('#cmVote-review2')
    await first.locator('[data-mode=abs]').click()
    assert.equal(
      await other.locator('[data-mode=abs]').getAttribute('aria-pressed'),
      'true',
    )
    const original = await other.locator('.cm-tally').textContent()
    const seat = first.locator('.cm-seat')
    await seat.nth(0).scrollIntoViewIfNeeded()
    for (const i of [0, 1]) {
      const r = await seat.nth(i).boundingBox()
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
      if (!i) await page.mouse.down()
    }
    await page.mouse.up()
    await page.waitForFunction(() =>
      document
        .querySelector('#cmVote-review1 .cm-tally .a')
        ?.textContent.endsWith(' 2'),
    )
    assert.equal(await other.locator('.cm-tally').textContent(), original)
    for (const b of await first.locator('.cm-pv-yea').all()) await b.click()
    assert.equal(
      await first.locator('.cm-pv-yea.on').count(),
      await first.locator('.cm-pv-yea').count(),
    )
    const confirm = card.locator('.cm-confirm').first()
    await confirm.click()
    if (await first.count()) await confirm.click()
    await page.waitForFunction(() => !document.getElementById('cmVote-review1'))
    assert.deepEqual(
      await page.evaluate(() =>
        simState.bills
          .filter((b) => b.id.startsWith('review'))
          .map((b) => b.committeeStatus),
      ),
      ['pass', 'pending'],
    )
    await page.evaluate(() => switchSubTab('law', 'bill'))
    const input = page.locator('#newBillTagsPicker .btp-new')
    await input.fill('의료，보건,보건')
    await input.press('Enter')
    assert.equal(await page.locator('#newBillTags').inputValue(), '의료, 보건')
    assert.equal(
      await input.evaluate((el) => el === document.activeElement),
      true,
    )
    await input.press('Backspace')
    await page.locator('#newBillTagsPicker [data-add="보건"]').first().click()
    assert.equal(await page.locator('#newBillTags').inputValue(), '의료, 보건')
    const story = await page.evaluate(() => {
      const bill = simState.bills.find((x) => x.id === 'review1')
      bill.title = 'A & B <u>개정</u>'
      viewState.amendmentSourceId = bill.id
      renderAmendmentBanner()
      const text = document.getElementById('amendmentBannerText')
      const valid =
        text.textContent.includes(bill.title) && !text.querySelector('u')
      cancelAmendment()
      simState.constitution = null
      switchSubTab('law', 'constitution')
      renderConstitutionTab()
      return valid
    })
    assert.ok(story)
    const book = page.locator('#constitutionBook')
    await book.locator('.cm-empty-btns button').click()
    await book.locator('#consTitleInput').fill('헌법 <초안>')
    await book.locator('#consPreambleInput').fill('전문 & 원칙')
    await book.locator('#consArticles .art-text').first().fill('시민의 권리')
    await book.locator('.lb-btns button').first().click()
    assert.match(await book.innerText(), /시민의 권리/)
    await book.locator('.bill-select-btn').click()
    await book.locator('#consTitleInput').fill('취소할 수정')
    await book.locator('.lb-btns button').last().click()
    assert.equal(
      await book.locator('.lb-cons-title').textContent(),
      '헌법 <초안>',
    )
    await page.evaluate(() => switchSubTab('law', 'lawbook'))
    const search = page.locator('#lawBook .bill-search-bar input')
    await search.fill('법률')
    await search.press('Home')
    await search.press('a')
    assert.equal(await search.inputValue(), 'a법률')
    assert.equal(await search.evaluate((el) => el.selectionStart), 1)
    assert.ok(id)
    const testCase = await page.evaluate(() => {
      const { court, review } = HemiKit.mods
      if (!court.api.bench().length) court.api.seat({ name: 'Judge <1>' })
      const trial = review.api.open('law', 'review1', 'Review <1>', 90)
      review.go('cases')
      return { id: trial.id, n: court.api.bench().length }
    })
    const trial = page.locator('details[data-k="r' + testCase.id + '"]')
    await trial.locator('[data-a="hear"]').click()
    await trial.locator('.jd-op').first().waitFor()
    assert.equal(await trial.locator('.jd-op').count(), testCase.n)
    const judge = trial.locator('.jd-op').first()
    await judge.locator('[data-v$="|no"]').click()
    await page.waitForFunction(
      () =>
        document
          .querySelector('.jd-op [data-v$="|no"]')
          ?.getAttribute('aria-pressed') === 'true',
    )
    const note = judge.locator('input')
    await note.fill('반대 의견 <초안>')
    await note.blur()
    await page.waitForFunction(() =>
      Object.values(HemiKit.mods.review.D.cases[0].votes).some(
        (v) => v.v === 'no' && v.note === '반대 의견 <초안>',
      ),
    )
    assert.equal(
      await trial.locator('svg.pvk-svg circle').first().getAttribute('fill'),
      '#3987e5',
    )
    await trial.locator('[data-a="decide"]').click()
    await trial.locator('.pvk-quote').first().waitFor()
    assert.match(await trial.innerText(), /반대 의견 <초안>/)
    assert.equal(await trial.locator('[data-a="hear"]').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      '위원회 표결, 법안 태그, 헌법 편집, 법령 검색, 재판관 의견 통과',
    )
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
