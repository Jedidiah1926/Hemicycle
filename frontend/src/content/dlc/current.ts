import type { CatalogData } from './catalog'

/**
 * 실제 게임에 등록된 DLC와 콘텐츠. 아직 정해진 DLC가 없어 비어 있다.
 * 여기에 없는 현재 콘텐츠는 모두 기본 게임이며 소유권을 묻지 않는다.
 */
export const CURRENT: CatalogData = { content: [], dlcs: [], packs: [] }
