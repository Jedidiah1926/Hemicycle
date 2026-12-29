import { expect, it } from 'vitest'
import { mapIdentifier, mapQuantity, validMapPreset } from './map-validation'
it('도형 종류와 좌표 범위를 검사한다', () => {
  const check = (tag: string, viewBox = '0 0 20 30') =>
    validMapPreset(
      {
        format: 'map',
        district: { svgMap: { viewBox, shapes: [{ tag, key: 'a' }] } },
      },
      'map',
    )
  expect(check('path')).toBe(true)
  expect(check('script')).toBe(false)
  expect(check('rect', '0 0 -1 20')).toBe(false)
  expect(check('circle', '0 0 1 Infinity')).toBe(false)
  expect(validMapPreset(null, 'map')).toBe(false)
})
it('의석·인구는 0과 빈 값을 구분하고 소수와 음수를 거부한다', () => {
  for (const v of ['', null, '-1', '1.3', '7a', Infinity])
    expect(mapQuantity(v, '')).toBe('')
  expect(mapQuantity('0', '')).toBe(0)
  expect(mapQuantity('20', 0)).toBe(20)
  expect(mapIdentifier('A B', 'id')).toBe('A_B')
})
