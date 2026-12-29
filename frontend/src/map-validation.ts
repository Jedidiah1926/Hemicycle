const tags = new Set([
  'path',
  'polygon',
  'polyline',
  'rect',
  'circle',
  'ellipse',
])
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

export function validMapPreset(value: unknown, format: string): boolean {
  if (!record(value) || value.format !== format || !record(value.district))
    return false
  const map = value.district.svgMap
  if (!record(map) || !Array.isArray(map.shapes) || !map.shapes.length)
    return false
  if (map.viewBox) {
    const bounds = String(map.viewBox)
      .trim()
      .split(/[\s,]+/)
      .map(Number)
    if (
      bounds.length !== 4 ||
      !bounds.every(Number.isFinite) ||
      bounds[2] <= 0 ||
      bounds[3] <= 0
    )
      return false
  }
  return map.shapes.every(
    (s) =>
      record(s) &&
      tags.has(String(s.tag ?? 'path')) &&
      (typeof s.key === 'string' || typeof s.key === 'number') &&
      String(s.key).trim() !== '' &&
      (s.attrs == null || record(s.attrs)),
  )
}

export function parseMapSvg(text: string) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  const root = doc.documentElement
  if (
    doc.querySelector('parsererror') ||
    root.localName !== 'svg' ||
    root.namespaceURI !== 'http://www.w3.org/2000/svg'
  )
    return null
  // Imported shapes are inserted into a live document. Reject active content.
  if (
    root.querySelector(
      'script,foreignObject,iframe,object,embed,animate,animateTransform,set',
    )
  )
    return null
  for (const el of [root, ...root.querySelectorAll('*')]) {
    for (const a of Array.from(el.attributes)) {
      if (
        /^on/i.test(a.name) ||
        (a.localName === 'href' && !a.value.trim().startsWith('#'))
      )
        return null
    }
  }
  return doc
}

export function mapIdentifier(value: unknown, fallback: string) {
  return value ? String(value).replace(/[^\w-]/g, '_') : fallback
}
export function mapQuantity(value: unknown, empty: number | '') {
  if (value == null || String(value).trim() === '') return empty
  const n = Number(value)
  return Number.isSafeInteger(n) && n >= 0 ? n : empty
}
export function mapShapeKind(el: SVGElement, tag: string) {
  if (tag === 'rect') return 'rect'
  if (tag === 'circle' || tag === 'ellipse') return 'circle'
  if (tag === 'polyline' || tag === 'line') return 'line'
  const fill = (el.getAttribute('fill') || getComputedStyle(el).fill || '')
    .trim()
    .toLowerCase()
  return fill === 'none' || fill === 'transparent' ? 'line' : 'area'
}
