import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { controls, nodes, viewKey } from './nodes'

describe('screen nodes', () => {
  it('renders markup-shaped user text literally, including escaped names', () => {
    const name = '<em>one</em> &amp; two'
    expect(renderToStaticMarkup(controls(nodes(['b'], name, ['/b'])))).toBe(
      '<b>&lt;em&gt;one&lt;/em&gt; &amp; two</b>',
    )
  })

  it('keeps nested lists and their attributes across synchronous joins', () => {
    const list = () => nodes(
      ['ul'],
      ['A', 'B'].map(label => nodes(['li', { title: label }], label, ['/li'])).join(''),
      ['/ul'],
    )
    expect(viewKey(list())).toEqual(viewKey(list()))
    expect(renderToStaticMarkup(controls(list()))).toBe(
      '<ul><li title="A">A</li><li title="B">B</li></ul>',
    )
  })

  it('closes fragments assembled by different formatters', () => {
    const row = nodes(['section'], ['input', { value: 'abc' }]) + String(nodes(['/section']))
    expect(renderToStaticMarkup(controls(row))).toBe('<section><input value="abc"/></section>')
  })
})
