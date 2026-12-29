import { expect, it } from 'vitest'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { content, joinViews, viewKey } from './screen-props'
it('keeps user text separate from markup', () => {
  const name = '<em>one</em> &amp; two'
  expect(render(<b>{content(name)}</b>)).toBe(
    '<b>&lt;em&gt;one&lt;/em&gt; &amp; two</b>',
  )
})
it('keeps a stable comparison for repeated lists', () => {
  const list = () => (
    <ul>
      {joinViews(
        ['A', 'B'].map((label) => <li title={label}>{label}</li>),
        '',
      )}
    </ul>
  )
  expect(viewKey(list())).toBe(viewKey(list()))
  expect(render(list())).toBe(
    '<ul><li title="A">A</li><li title="B">B</li></ul>',
  )
})
it('renders separators without stringifying elements', () => {
  expect(render(<>{joinViews(['A', 'B'], <i>·</i>)}</>)).toBe('A<i>·</i>B')
})
