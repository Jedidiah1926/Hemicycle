// 가상 세계 제작의 공통 타입. 설명은 docs/geography/WORLD_FORGE.md
// 칸(cell) 격자가 작업의 기준이다. 프로빈스 · 바다 · 고도가 같은 격자를 함께 쓴다.
import type { Shape } from '../geography/types'

export const FORMAT = 'hemicycle-world@1'
/** 고도를 모르는 칸 */
export const UNKNOWN = -32768
export const MAX_CELLS = 16_000_000
export const MAX_SIDE = 16384
export const MAX_PROVINCES = 10_000
/** 불러오거나 사람이 고친 것은 자동 생성이 덮어쓰지 않는다 */
export type Origin = 'none' | 'generated' | 'imported' | 'edited'
export type Kind = 'land' | 'sea' | 'lake'
/** land 격자의 값 */
export const LAND = { unknown: 0, land: 1, sea: 2, lake: 3 } as const
export const GROUNDS = ['', 'plains', 'forest', 'hills', 'mountain', 'plateau', 'desert', 'wetland', 'farmland', 'urban', 'ice', 'water', 'ocean'] as const
export type Ground = (typeof GROUNDS)[number]
export const CLIMATE_IDS = ['', 'tropical', 'arid', 'temperate', 'continental', 'polar'] as const
export const RESOURCES = ['crops', 'coal', 'oil', 'gas', 'iron', 'metals', 'rare'] as const

export type Made = 'terrain' | 'climate' | 'elevation' | 'depth' | 'population' | 'urban' | 'output' | 'infra' | 'resources' | 'state' | 'country' | 'rivers' | 'name'
export interface Province {
  key: string
  name: string
  names?: Record<string, string>
  /** 식별색. 화면에 칠하는 색이 아니다 */
  rgb: string
  kind: Kind
  terrain?: string
  climate?: string
  elevation?: number
  depth?: number
  population?: number
  urban?: number
  output?: number
  infra?: number
  port?: number
  resources?: Record<string, number>
  rivers?: string[]
  coast?: boolean
  basin?: string
  state?: string
  country?: string
  /** 자동 생성이 채운 칸. 여기 없는 값은 불러왔거나 사람이 적은 값이다 */
  made?: Partial<Record<Made, 1>>
}
export interface Unit { id: string; name: string; names?: Record<string, string>; color?: string; region?: string; /** 권역만 정해진 땅. 주를 만들지 않고 권역에 바로 넣는다 */ bare?: 1; made?: 1 }
export interface Country { id: string; name: string; names?: Record<string, string>; color: string; self?: boolean; capital?: string; flag?: string; made?: 1 }
export interface City { id: string; name: string; names?: Record<string, string>; x: number; y: number; province: string; population: number; capital?: boolean; made?: 1 }
export interface River { id: string; name: string; names?: Record<string, string>; points: number[]; /** 물의 양, 0–1 */ flow: number; basin: string; made?: 1 }
export interface Basin { id: string; name: string; names?: Record<string, string>; /** 유역 안의 프로빈스 수 */ size: number }

export interface View {
  /** plane 좌표계를 모르는 평면 지도 */
  projection: 'equirect' | 'mercator' | 'equal-earth' | 'plane'
  west: number; east: number; south: number; north: number
  /** 왼쪽 끝과 오른쪽 끝이 이어진다 */
  wrap: boolean
  /** plane 지도만: 위 · 아래 끝의 위도(기후 계산용)와 지도 너비 km. 네 끝의 값은 원본 좌표다 */
  lat?: [number, number]
  km?: number
}
export interface DataSource { kind: 'official' | 'estimate' | 'fiction' | 'test'; ref: string; year?: number }
export interface World {
  format: typeof FORMAT
  name: string
  seed: number
  w: number
  h: number
  view: View
  /** 0은 빈 칸, n은 provinces[n − 1] */
  label: Int32Array
  land: Uint8Array
  elevation: Int16Array
  /** 1이면 불러왔거나 사람이 고친 고도 */
  real: Uint8Array
  ground: Uint8Array
  climate: Uint8Array
  /** 한 해 강수량 mm */
  rain: Uint16Array
  origin: { land: Origin; label: Origin; elevation: Origin; climate: Origin; ground: Origin; rivers: Origin }
  provinces: Province[]
  states: Unit[]
  regions: Unit[]
  countries: Country[]
  cities: City[]
  rivers: River[]
  basins: Basin[]
  /** 지형마다의 표시색. 기본색과 다른 것만 */
  palette: Record<string, string>
  /** 불러온 속성표. 열 연결을 나중에 바꿀 수 있게 남겨 둔다 */
  attrs: { columns: string[]; rows: Record<string, (string | number)[]> }
  /** 벡터 지도의 원래 도형. 있으면 내보낼 때 격자 대신 이것을 쓴다 */
  vector: { frame: [number, number, number, number]; shapes: Record<string, Shape> } | null
  /** 이 지도가 온 .hemimap. 모르는 칸까지 다시 내보낸다 */
  base: Record<string, unknown> | null
  source: DataSource
}
export type Report = (done: number, stage?: string) => void
/** 화면이 번역하는 오류. 코드는 maker.worldforge.err_<코드> */
export class ForgeError extends Error {
  constructor(public code: string, public values: Record<string, string | number> = {}) { super(code + (Object.keys(values).length ? ' ' + JSON.stringify(values) : '')) }
}
export const fail = (code: string, values?: Record<string, string | number>): never => { throw new ForgeError(code, values) }
