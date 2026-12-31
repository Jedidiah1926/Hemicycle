import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup as render } from 'react-dom/server'
import { attributes, handle, joinViews, viewKey } from './screen-props'
it('shows user text exactly as typed', () => {
  const name = '<em>one</em> &amp; two'
  expect(render(<b title={name}>{joinViews([name], '')}</b>)).toBe(
    '<b title="&lt;em&gt;one&lt;/em&gt; &amp;amp; two">&lt;em&gt;one&lt;/em&gt; &amp;amp; two</b>',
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
it('maps stored attributes to React properties', () => {
  expect(
    render(
      <p
        {...attributes({ class: 'x', style: 'color:red;--n:2', 'data-a': 1 })}
      />,
    ),
  ).toBe('<p class="x" style="color:red;--n:2" data-a="1"></p>')
})
it('cancels the browser action only when a handler returns false', () => {
  const event = () =>
    ({ currentTarget: null, preventDefault: vi.fn() }) as never
  const kept = event() as { preventDefault: () => void }
  handle(() => undefined)(kept as never)
  expect(kept.preventDefault).not.toHaveBeenCalled()
  handle(() => false)(kept as never)
  expect(kept.preventDefault).toHaveBeenCalledOnce()
})
