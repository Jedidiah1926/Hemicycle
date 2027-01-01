// 화면 파일들이 함께 쓰는 전역 — shared/의 스크립트가 실제로 부르는 것만 적는다
declare const module: { exports: unknown } | undefined
declare function require(path: string): unknown
declare function i18n(key: string, vars?: Record<string, unknown>): string

/** 이름으로 붙이는 전역 객체. 읽을 때는 모양을 밝혀 쓴다 */
interface ScriptRoot { [name: string]: unknown }

/** 세이브 목록 한 줄 — 상태(state)는 목록을 그릴 때 읽지 않는다 */
interface SaveMeta { id: string; name?: string; savedAt?: string; createdAt?: string; isAutosave?: boolean; parentId?: string; [field: string]: unknown }
interface SaveSlot extends SaveMeta { state?: unknown; stateZ?: string }
interface SaveCard {
  config: Record<string, string | number>
  parliament: { ideologies: { id: unknown }[]; parties: { seatsHouse: unknown; color: unknown; ideologyId: unknown }[] }
  campaign?: { def: true }
  challenge?: { def: true }
}
interface ThemeEntry { folder?: string; source?: string; theme?: unknown }
interface ModProblem { source?: string; itemId?: string | null; folder?: string; file?: string; level?: string; code: string; values?: Record<string, string | number> }
interface DialogFrameOptions { title: string; wide: boolean; closeLabel: string; close: () => void }
interface ContentCheck { code: string; values: Record<string, string | number> }

declare const HemiGameUI: { dialogFrame(host: HTMLElement, options: DialogFrameOptions): void }
declare const HemiLayers: NonNullable<Window['HemiLayers']>
declare const HemiUI: NonNullable<Window['HemiUI']>
declare const HemiElection: {
  contentFormat: {
    readContent(text: string, kinds?: string | string[]): { ok: true; value: unknown } | ({ ok: false } & ContentCheck)
    jsonErrorAt(text: string): { line: number; column: number } | null
  }
}

interface Window {
  i18n?: typeof i18n
  HemiLang?: { ready?: boolean; has?(key: string): boolean }
  HemiUI?: { alert(message: string, options?: { tone?: string; title?: string }): Promise<unknown>; confirm?(message: string): Promise<boolean> }
  HemiBackground?: { start(): void; stop(): void }
  HemiSaveCard(state: unknown, text?: (value: string) => string): SaveCard
  HemiSlotStore: unknown
  /** js/content-core.js (frontend/src/content) */
  HemiContent: { files: {
    LIMITS: { file: number; text: number }
    megabytes(bytes: number): number
    decodeText(bytes: Uint8Array): { text: string; damaged: boolean }
    messageKey(code: string): string
    jsonErrorAt(text: string): { line: number; column: number } | null
    readContent(text: string, kinds: string[]): { ok: true; value: unknown } | ({ ok: false } & ContentCheck)
  } }
  HemiFile: { readText(file: Blob): Promise<string>; parseJson(text: string): unknown; readContent(file: Blob, kinds: string | string[]): Promise<unknown>; [name: string]: unknown }
  HemiPlay: { touched: (() => void) | null; [name: string]: unknown }
  HemiMakerStore: unknown
  /** js/official-challenges.js */
  HemiOfficialChallenges: unknown
  HemiEmoji: unknown
  HemiModernStyleIndex?: { start(): void }
  HemiSettingsHooks?: { open?(): void; close?(): void; language?(code: string): void }
  HemiLayers?: {
    top(e?: Event): HTMLElement | null
    covered(el: Element | null, e?: Event): boolean
    enter(el: HTMLElement, first?: HTMLElement | null): void
    leave(el: HTMLElement): void
    readonly keyboard: boolean
  }
  hemicycleDesktop?: {
    modThemes?: ThemeEntry[]
    projects?: { call(what: string, kind: string, arg?: unknown): Promise<string>; openDir(): void }
  }
  /** settings.html?warm=1 이 준비해 두는 시작 함수 */
  startSettings?(url: string): Promise<void>
  getAppState?: unknown
  openSettingsPanel(section?: unknown, scope?: string): void
  closeSettingsPanel(): void
  openRoadmap(page?: string): void
  closeRoadmap(): void
  applyThemeColorForMode?(): void
  getThemeMode(): string
  setThemeMode(mode: string): void
  getThemeMod(): string
  setThemeMod(id: string): void
  /** 쓰지 못했거나 일부만 쓴 테마 모드 — 설정 › 모드 */
  themeModProblems(): ModProblem[]
  listModThemes(): { id: string; name: string; author: string; base: string; source: string }[]
  themeModBase(id: string): string
  syncTheme(): void
}
