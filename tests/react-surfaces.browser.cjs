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
    await page.waitForFunction(
      () =>
        !!activeSlotId &&
        parties.length > 3 &&
        !document.getElementById('hemiLoad'),
    )
    await page.evaluate(() => {
      changeSaveView({ menuMode: 'full' })
      addCandidateUnion()
      addCandidateUnion()
      renderCandidateUnions()
    })
    // Exercise callbacks after the template binding table has expired.
    const name = '국민 "연합" <초안>'
    const changed = await page.evaluate((name) => {
      const box = document.getElementById('candidateUnionList')
      const row = () => box.querySelector('.cand-union:last-child')
      const input = row().querySelector('input[type=text]')
      input.value = name
      input.dispatchEvent(new Event('change', { bubbles: true }))
      const id = simState.candidateUnions.at(-1).id
      row().querySelector('input[type=checkbox]').click()
      const selected = simState.candidateUnions.at(-1).partyIds.length
      const retained = row().querySelector('input[type=text]').value
      row().querySelector('button').click()
      return {
        retained,
        selected,
        removed: !simState.candidateUnions.some((u) => u.id === id),
        other: simState.candidateUnions.at(-1).name,
      }
    }, name)
    assert.deepEqual(changed, {
      retained: name,
      selected: 1,
      removed: true,
      other: '',
    })
    const events = await page.evaluate(async () => {
      const host = document.createElement('div')
      document.body.appendChild(host)
      const calls = []
      for (let i = 0; i < 4; i++) {
        const { bindControl, surface } = HemiGameUI
        surface(
          host,
          HemiGameUI.jsx(
            HemiGameUI.Fragment,
            null,
            HemiGameUI.jsx(
              'button',
              HemiGameUI.fields(
                'button',
                HemiGameUI.props(bindControl('click', () => calls.push(i))),
              ),
              'ok',
            ),
            HemiGameUI.jsx(
              'select',
              HemiGameUI.fields(
                'select',
                HemiGameUI.props(
                  bindControl('change', (el) => calls.push(el.value)),
                ),
              ),
              HemiGameUI.jsx('option', null, 'a'),
              HemiGameUI.jsx(
                'option',
                HemiGameUI.fields('option', { selected: '' }),
                'b',
              ),
            ),
          ),
        )
        await Promise.resolve()
        host.querySelector('button').click()
        host
          .querySelector('select')
          .dispatchEvent(new Event('change', { bubbles: true }))
      }
      HemiGameUI.surface(host, '')
      host.remove()
      return calls
    })
    assert.deepEqual(events, [0, 'b', 1, 'b', 2, 'b', 3, 'b'])
    assert.deepEqual(errors, [])
    console.log('후보 단일화, 선택값 및 다시 그린 뒤 입력 처리 통과')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
