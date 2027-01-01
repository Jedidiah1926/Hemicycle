// 공간 데이터의 공통 타입. 설명은 docs/geography/DATA_SCHEMA.md
export type Key = string
export type Id = string
export type Names = Record<string, string>
export interface Shape { key: Key; tag: string; attrs: Record<string, string>; [extra: string]: unknown }

// ----- 프로빈스 -----
export type Kind = 'land' | 'sea' | 'lake'
export type Waters = 'internal' | 'territorial' | 'eez' | 'high'
export type Status = 'overseas' | 'autonomous' | 'international' | 'demilitarized' | 'leased'
export interface Industry { agri: number; manuf: number; service: number }
export interface Transport { road?: number; rail?: number; port?: number; air?: number }
export interface Source { kind: 'official' | 'estimate' | 'fiction' | 'test'; ref?: string; year?: number }
/** 칸이 없으면 자료가 없는 것이고, 0은 실제 값이다. */
export interface ProvinceRecord {
  names?: Names
  /** 지도 식별색. 표시색으로 쓰지 않는다 */
  rgb?: string
  kind?: Kind
  waters?: Waters
  status?: Status
  terrain?: string
  terrainColor?: string
  /** 해발 m */
  elevation?: number
  /** 수심 m (0 이상) */
  depth?: number
  climate?: string
  soil?: string
  cover?: string
  rivers?: string[]
  coast?: boolean
  /** 실제 면적 km². 없으면 도형과 축척으로 어림한다 */
  surface?: number
  population?: number
  /** 도시화율 % */
  urban?: number
  output?: number
  /** 산업 비중. 합은 1 */
  industry?: Industry
  resources?: Record<string, number>
  infra?: number
  transport?: Transport
  /** 행정 접근성 0–100 */
  access?: number
  source?: Source
  /** 일부 값을 모르는 곳을 합쳐서 실제보다 작을 수 있는 칸 */
  partial?: string[]
}
export type Field = keyof ProvinceRecord
export type Origin = 'record' | 'external' | 'derived'
export interface Known<T> { value: T; origin: Origin }

// ----- 행정 계층 -----
export interface Level { id: Id; names?: Names }
export interface Unit {
  id: Id
  level: Id
  name: string
  names?: Names
  /** 한 단계 이상 위의 행정구역. 없으면 국가 바로 아래다 */
  parent?: Id
  capital?: Key
  color?: string
  /** 이 행정구역을 정한 나라. 영토 소유권과 별개다 */
  country?: Id
}

// ----- 다중 구획 -----
export const LAYER_KINDS = ['electoral', 'economic', 'military', 'culture', 'language', 'religion', 'climate', 'basin', 'trade', 'timezone', 'custom'] as const
export type LayerKind = (typeof LAYER_KINDS)[number]
/** value는 구획마다의 숫자다 (시간대는 UTC와의 차이, 분) */
export interface Zone { id: Id; name: string; names?: Names; color?: string; value?: number }
export type Share = [Id, number]
export interface Layer {
  id: Id
  kind: LayerKind
  name: string
  names?: Names
  /** 프로빈스 하나가 여러 구획에 나뉘어 들 수 있다 */
  mixed?: boolean
  /** 몫을 어디에 곱하는가 */
  basis: 'population' | 'area'
  /** 게임의 다른 기능이 원본을 가진다. 엔진은 읽기만 한다 */
  external?: boolean
  zones: Record<Id, Zone>
  of: Record<Key, Id | Share[]>
}

// ----- 연결 -----
export const LINK_KINDS = ['bridge', 'tunnel', 'strait', 'ferry', 'sea', 'canal', 'road', 'rail', 'barrier'] as const
export type LinkKind = (typeof LINK_KINDS)[number]
export interface Link { id: Id; kind: LinkKind; a: Key; b: Key; open: boolean; name?: string; /** 지도 단위 */ length?: number }

// ----- 변화 -----
/** owner 법적 영유 · control 실효 지배 · occupier 군사 점령 · zone/<구획 id> … 값은 모두 글자다 */
export type Facet = 'owner' | 'control' | 'occupier' | 'claims' | 'shared' | 'admin' | 'parent' | `zone/${string}`
export interface Change { facet: Facet; key: Key; from: string; to: string }
export interface Delta { facet: Facet; from: string; to: string; keys: Key[] }
export interface Structure {
  /** 바뀌기 전에만 있던 · 바뀐 뒤에만 있는 프로빈스 */
  removed: Key[]
  added: Key[]
  shapes: Record<Key, Shape>
  records: Record<Key, ProvinceRecord>
  /** 없어진 프로빈스의 마지막 소속 */
  facets: Record<Key, Partial<Record<Facet, string>>>
}
export const ENTRY_KINDS = ['border', 'cession', 'return', 'control', 'occupation', 'liberation', 'claim', 'admin', 'zone', 'district', 'split', 'merge', 'unify', 'secede'] as const
export type EntryKind = (typeof ENTRY_KINDS)[number]
export interface Entry {
  id: Id
  /** HemiCalendar의 날 번호. 날짜가 없는 게임은 null */
  day: number | null
  kind: EntryKind
  source: string
  note?: string
  changes: Delta[]
  structure?: Structure
}

// ----- 저장 -----
export interface GeoDoc {
  version: 1
  serial: number
  /** 지도 단위 하나의 km. 모르면 null */
  scale: number | null
  levels: Level[]
  units: Record<Id, Unit>
  /** 프로빈스가 바로 속한 가장 낮은 행정구역 */
  admin: Record<Key, Id>
  capitals: Record<Id, Key>
  records: Record<Key, ProvinceRecord>
  control: Record<Key, Id>
  occupier: Record<Key, Id>
  claims: Record<Key, Id[]>
  shared: Record<Key, Share[]>
  layers: Record<Id, Layer>
  links: Link[]
  /** 합쳐져 없어진 프로빈스 → 이어받은 곳. 없어진 ID는 다시 쓰지 않는다 */
  retired: Record<Key, Key>
  history: Entry[]
}

// ----- 쓰기 -----
export type Point = [number, number]
export type Command =
  | { do: 'transfer' | 'control' | 'occupy'; keys: Key[]; to: Id }
  | { do: 'claim'; keys: Key[]; by: Id; on: boolean }
  | { do: 'share'; keys: Key[]; parts: Share[] }
  | { do: 'country.merge'; from: Id; to: Id }
  | { do: 'country.capital'; country: Id; key: Key | null }
  | { do: 'assign'; keys: Key[]; unit: Id }
  | { do: 'unit.add'; unit: Omit<Unit, 'id'> & { id?: Id }; keys?: Key[] }
  | { do: 'unit.update'; id: Id; patch: Partial<Omit<Unit, 'id' | 'level'>> }
  | { do: 'unit.remove'; id: Id }
  | { do: 'unit.merge'; from: Id[]; to: Id }
  | { do: 'levels'; levels: Level[] }
  | { do: 'layer.add'; layer: Pick<Layer, 'id' | 'kind' | 'name'> & Partial<Layer> }
  | { do: 'layer.update'; id: Id; patch: Partial<Pick<Layer, 'name' | 'names' | 'basis' | 'mixed'>> }
  | { do: 'layer.remove'; id: Id }
  | { do: 'zone.add'; layer: Id; zone: Omit<Zone, 'id'> & { id?: Id }; keys?: Key[] }
  | { do: 'zone.update'; layer: Id; id: Id; patch: Partial<Omit<Zone, 'id'>> }
  | { do: 'zone.remove'; layer: Id; id: Id }
  | { do: 'zone.merge'; layer: Id; from: Id[]; to: Id }
  | { do: 'zone.assign'; layer: Id; keys: Key[]; zone: Id }
  | { do: 'zone.shares'; layer: Id; key: Key; parts: Share[] }
  | { do: 'record'; keys: Key[]; patch: { [K in Field]?: ProvinceRecord[K] | null } }
  /** 사람이 옮겨 간다. 두 곳의 인구 합은 그대로다 */
  | { do: 'migrate'; from: Key; to: Key; people: number }
  | { do: 'scale'; km: number | null }
  | { do: 'link.add'; link: Omit<Link, 'id' | 'open'> & { id?: Id; open?: boolean } }
  | { do: 'link.update'; id: Id; patch: Partial<Omit<Link, 'id'>> }
  | { do: 'link.remove'; id: Id }
  | { do: 'split'; key: Key; line: [Point, Point]; names?: string[]; weights?: number[] }
  | { do: 'merge'; keys: Key[]; into: Key; mix?: boolean }
export type ErrorCode =
  | 'unknown-province' | 'unknown-country' | 'unknown-unit' | 'unknown-zone' | 'unknown-layer' | 'unknown-link' | 'unknown-entry'
  | 'bad-value' | 'bad-id' | 'duplicate' | 'bad-parent' | 'in-use' | 'managed' | 'shares' | 'same' | 'no-cut' | 'mixed-owner' | 'mixed-zone' | 'apart' | 'chain' | 'empty'
export interface Meta { source?: string; day?: number | null; note?: string; kind?: EntryKind; /** false면 역사에 적지 않는다 */ record?: boolean }
export interface GeoEvent {
  revision: number
  source: string
  day: number | null
  changes: Change[]
  /** 속성 · 도형 · 구획 정의가 바뀐 곳 */
  records: Key[]
  /** 분할 · 병합. 새 도형은 shape(key)로 읽는다 */
  structure: { removed: Key[]; added: Key[]; reshaped: Key[]; successor: Record<Key, Key>; parent: Record<Key, Key>; /** 나뉜 뒤 각 조각이 가진 인구 · 생산의 몫 */ share: Record<Key, number> } | null
  definitions: ('units' | 'layers' | 'links' | 'levels' | 'scale' | 'capitals')[]
}
export type Result = { ok: true; event: GeoEvent; created: Id[] } | { ok: false; code: ErrorCode; at: string }
