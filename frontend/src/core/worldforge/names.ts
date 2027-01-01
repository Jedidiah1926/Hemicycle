// 지어낸 이름. 한글과 로마자를 함께 만든다. 실제 지명 목록은 쓰지 않는다
import { random } from './random'
const ON = [['', ''], ['ㄱ', 'g'], ['ㄴ', 'n'], ['ㄷ', 'd'], ['ㄹ', 'r'], ['ㅁ', 'm'], ['ㅂ', 'b'], ['ㅅ', 's'], ['ㅇ', ''], ['ㅈ', 'j'], ['ㅋ', 'k'], ['ㅌ', 't'], ['ㅍ', 'p'], ['ㅎ', 'h']] as const
const MID = [['ㅏ', 'a'], ['ㅔ', 'e'], ['ㅣ', 'i'], ['ㅗ', 'o'], ['ㅜ', 'u'], ['ㅏ', 'a'], ['ㅗ', 'o'], ['ㅕ', 'yeo']] as const
const END = [['', ''], ['', ''], ['', ''], ['ㄴ', 'n'], ['ㄹ', 'l'], ['ㅁ', 'm'], ['ㄴ', 'n'], ['ㄱ', 'k']] as const
const L = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', V = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', T = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'
const block = (a: string, b: string, c: string) => String.fromCharCode(0xac00 + (L.indexOf(a || 'ㅇ') * 21 + V.indexOf(b)) * 28 + Math.max(0, T.indexOf(c || ' ')))
export type Thing = 'province' | 'state' | 'region' | 'country' | 'city' | 'river'
const TAIL: Record<Thing, [string, string][]> = {
  province: [['', '']], city: [['', '']], river: [['강', ' River']], region: [['권', ' Region']],
  state: [['주', ''], ['도', '']], country: [['', ''], ['국', 'ia'], [' 공화국', ' Republic'], [' 왕국', ' Kingdom'], [' 연방', ' Federation']],
}
export function nameMaker(seed: number, stage: string, taken: Iterable<string> = []) {
  const r = random(seed, 'name ' + stage), used = new Set(taken), pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]
  return (thing: Thing): { name: string; names: Record<string, string> } => {
    for (let tries = 0; ; tries++) {
      let ko = '', en = ''
      const n = 2 + Number(r() < 0.45) + (tries > 20 ? 1 : 0)
      for (let i = 0; i < n; i++) { const a = pick(i ? ON.slice(1) : ON), b = pick(MID), c = pick(i === n - 1 ? END : END.slice(0, 5)); ko += block(a[0], b[0], c[0]); en += a[1] + b[1] + c[1] }
      const t = pick(TAIL[thing]), name = ko + t[0]
      if (used.has(name)) continue
      used.add(name)
      return { name, names: { ko: name, en: en[0].toUpperCase() + en.slice(1) + t[1] } }
    }
  }
}
