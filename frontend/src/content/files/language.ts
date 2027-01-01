// 언어 팩의 글자가 원문과 맞는지. 형식(code · name · keys)은 js/lang.js의 normalizePack이 본다.
import type { ContentIssue } from '../../core/content-format'

type Text = string | Record<string, string>
const slots = (v: unknown) => {
  const all = typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v) : []
  return new Set(all.flatMap((s) => [...String(s).matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((m) => m[1])))
}
const LIST = 3

/** raw: 파일의 keys, source: 한국어 팩의 keys. 모두 경고이며 팩은 그대로 쓸 수 있다 */
export function inspectLanguage(raw: unknown, source: Record<string, Text>): ContentIssue[] {
  const keys = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const unknown: string[] = [], broken: string[] = [], unread: string[] = []
  let known = 0
  for (const [key, value] of Object.entries(keys)) {
    if (!Object.hasOwn(source, key)) {
      unknown.push(key)
      continue
    }
    const text = typeof value === 'string' || (!!value && typeof value === 'object' && typeof (value as Row).other === 'string')
    if (!text) {
      unread.push(key)
      continue
    }
    known++
    // 없는 자리를 적으면 {이름}이 화면에 그대로 나온다. 원문의 자리를 뺀 것은 일부러일 수 있어 알리지 않는다
    const has = slots(source[key])
    if ([...slots(value)].some((name) => !has.has(name))) broken.push(key)
  }
  const total = Object.keys(source).length
  const out: ContentIssue[] = []
  const add = (code: string, list: string[]) => {
    if (list.length) out.push({ path: 'keys', code, level: 'warning', values: { n: list.length, keys: list.slice(0, LIST).join(', ') + (list.length > LIST ? ' …' : '') } })
  }
  add('langSlots', broken)
  add('langUnread', unread)
  add('langUnknown', unknown)
  if (known < total) out.push({ path: 'keys', code: 'langMissing', level: 'warning', values: { n: total - known, total } })
  return out
}
type Row = Record<string, unknown>
