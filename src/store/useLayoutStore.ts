import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { BountyRewardItemKind } from '../data/bountyRewardCatalog'
import { VOID_TIER_MAP, type VoidTierCode } from '../i18n/zh-CN'
import {
  getArbitrationTargetSignature,
  isValidArbitrationTarget,
  normalizeArbitrationTargetDraft,
  type ArbitrationFilterTargetDraft,
} from '../utils/arbitrationFilter'
import { safeLocalStorage } from './safeStorage'
import {
  LEGACY_ARCHIMEDEA_EXPANDED_H_V20,
  LEGACY_CIRCUIT_EXPANDED_H_V27,
  LEGACY_CIRCUIT_EXPANDED_H_V29,
  migrateLayoutsChainToLatest,
  migrateLayoutsV18ToV19,
  migrateLayoutsV19ToV20,
  migrateLayoutsV20ToV21,
  migrateLayoutsV21ToV22,
  migrateLayoutsV22ToV23,
  migrateLayoutsV23ToV24,
  migrateLayoutsV24ToV25,
  migrateLayoutsV25ToV26,
  migrateLayoutsV26ToV27,
  migrateLayoutsV27ToV28,
  migrateLayoutsV28ToV29,
  migrateLayoutsV29ToV30,
  migrateLayoutsV30ToV31,
  migrateLayoutsV31ToV32,
  migrateLayoutsV32ToV33,
  migrateLayoutsV33ToV34,
  migrateLayoutsV34ToV35,
  migrateLayoutsV35ToV36,
  scaleLegacy6ColTo12Col,
} from './layoutMigrations'

export {
  migrateLayoutsV18ToV19,
  migrateLayoutsV19ToV20,
  migrateLayoutsV20ToV21,
  migrateLayoutsV21ToV22,
  migrateLayoutsV22ToV23,
  migrateLayoutsV23ToV24,
  migrateLayoutsV24ToV25,
  migrateLayoutsV25ToV26,
  migrateLayoutsV26ToV27,
  migrateLayoutsV27ToV28,
  migrateLayoutsV28ToV29,
  migrateLayoutsV29ToV30,
  migrateLayoutsV30ToV31,
  migrateLayoutsV31ToV32,
  migrateLayoutsV32ToV33,
  migrateLayoutsV33ToV34,
  migrateLayoutsV34ToV35,
  migrateLayoutsV35ToV36,
}
import type {
  BaseSyndicateTag,
  FissureCategory,
  OpenWorldId,
} from '../services/parsers/types'
import {
  DEFAULT_WATCHED_SYNDICATES,
  isBaseSyndicateTag,
} from '../services/parsers/syndicatesParser'
import {
  DEFAULT_PALETTE_ID,
  DEFAULT_PALETTE_MOOD,
  DEFAULT_SURFACE_TINT,
  PALETTE_PRESET_MAP,
  isBuiltinPaletteId,
  isPaletteMood,
  isSemanticToneMode,
  isSurfaceTint,
  normalizeHexColor,
  sanitizePaletteSeeds,
  type CustomPalette,
  type PaletteMood,
  type PaletteSeeds,
  type SemanticToneMode,
  type SurfaceTint,
} from '../theme/palettes'
import {
  ALL_FISSURE_CATEGORIES,
  ARCHIMEDEA_COLLAPSED_MAX_H,
  ARCHIMEDEA_COLLAPSED_MIN_H,
  ARCHIMEDEA_EXPANDED_MAX_H,
  ARCHIMEDEA_EXPANDED_MIN_H,
  CALENDAR_1999_COMPACT_MAX_H,
  CALENDAR_1999_COMPACT_MIN_H,
  CALENDAR_1999_EXPANDED_MAX_H,
  CALENDAR_1999_EXPANDED_MIN_H,
  CARD_IDS,
  CIRCUIT_COLLAPSED_MAX_H,
  CIRCUIT_COLLAPSED_MIN_H,
  CIRCUIT_EXPANDED_MAX_H,
  CIRCUIT_EXPANDED_MIN_H,
  COLLAPSED_STRIP_MAX_H,
  DEFAULT_ARCHIMEDEA_CONFIG,
  DEFAULT_ARCHIMEDEA_GROUP_CONFIG,
  DEFAULT_ARCHIMEDEA_ORDER,
  DEFAULT_CALENDAR_1999_CONFIG,
  DEFAULT_VENDOR_WEAPONS_GROUP_CONFIG,
  DEFAULT_VENDOR_WEAPONS_ORDER,
  DEFAULT_AREA_BOUNTIES_CONFIG,
  DEFAULT_AREA_BOUNTIES_ORDER,
  DEFAULT_FORNAX_BOUNTIES_CONFIG,
  DEFAULT_FORNAX_BOUNTIES_ORDER,
  DEFAULT_CARD_VISIBILITY,
  DEFAULT_CIRCUIT_CONFIG,
  DEFAULT_FISSURE_PREFS,
  DEFAULT_LAYOUTS,
  DEFAULT_OPEN_WORLD_ORDER,
  DEFAULT_OPEN_WORLD_VISIBILITY,
  DEFAULT_PLAIN_BOUNTIES_CONFIG,
  DEFAULT_PLAIN_BOUNTIES_ORDER,
  DEFAULT_VOID_TRADER_CONFIG,
  GRID_BREAKPOINT_KEYS,
  GRID_COLS,
  GRID_V31_TO_V32_SCALE,
  LAYOUT_SCHEMA_VERSION,
  MAX_ARBITRATION_UPCOMING_COUNT,
  MAX_CUSTOM_SCENE_PRESETS,
  OPEN_WORLD_META_LIST,
  PAGE_CARD_IDS,
  VOID_TRADER_ACTIVE_MAX_H,
  VOID_TRADER_ACTIVE_MIN_H,
  VOID_TRADER_AWAY_MAX_H,
  VOID_TRADER_AWAY_MIN_H,
  buildBuiltInScenePresetLayouts,
  cloneDefaultLayouts,
  createDefaultAreaBountySubFilter,
  createDefaultAreaBountySubFilters,
  createDefaultBountySubFilter,
  createDefaultFornaxBountySubFilter,
  createDefaultFornaxBountySubFilters,
  createDefaultPlainBountySubFilters,
  getCardPage,
  isBuiltInScenePresetId,
  isCardId,
  isDashboardPageId,
  resolveAllVisibleLayouts,
  resolveRestoredCardLayout,
  sanitizeAllLayouts,
  sanitizeSingleLayoutItem,
  type AllBreakpointLayouts,
  type ArbitrationFilterTarget,
  type ArbitrationUpcomingCount,
  type ArchimedeaConfig,
  type ArchimedeaGroupConfig,
  type ArchimedeaSubId,
  type VendorWeaponsGroupConfig,
  type VendorWeaponsSubId,
  type AreaBountiesConfig,
  type AreaBountyFocusMode,
  type AreaBountyRewardDisplayMode,
  type AreaBountySubFilter,
  type AreaBountySubFiltersMap,
  type AreaBountySubId,
  type BountyRewardDisplayMode,
  type BuiltInScenePresetId,
  type Calendar1999Config,
  type Calendar1999LayoutDirection,
  type CardId,
  type CircuitConfig,
  type CircuitTrackMode,
  type DashboardPageId,
  type FissureFilterPrefs,
  type FornaxBountiesConfig,
  type FornaxBountySubFilter,
  type FornaxBountySubFiltersMap,
  type FornaxBountySubId,
  type FornaxRewardDisplayMode,
  type GridBreakpoint,
  type PlainBountiesConfig,
  type PlainBountySubFilter,
  type PlainBountySubFiltersMap,
  type PlainBountySubId,
  type ScenePreset,
  type VoidTraderConfig,
} from './defaultLayouts'

export { MAX_ARBITRATION_UPCOMING_COUNT }

export const LAYOUT_STORAGE_KEY = 'wf-status-hub-layout-v1'

export type ThemeMode = 'light' | 'dark' | 'system'

export interface IncomingLayoutSlice {
  i: string
  x: number
  y: number
  w: number
  h: number
}

interface PersistedLayoutSlice {
  layoutSchemaVersion: number
  activePage: DashboardPageId
  themeMode: ThemeMode
  activePaletteId: string
  customPalettes: CustomPalette[]
  paletteMood: PaletteMood
  surfaceTint: SurfaceTint
  semanticToneMode: SemanticToneMode | null
  hideCardEditButtons: boolean
  showLeftToc: boolean
  rowAlignMode: boolean
  /** 仅 Tauri 桌面端生效：是否默认跳过系统代理直连 Warframe 官方源 */
  directOfficialSource: boolean
  /** 同行对齐模式下用户手动调整并锁定的整行高度（按卡片记录 4px 网格单位，缺省表示自然撑开） */
  rowAlignPinnedH: Partial<Record<CardId, number>>
  layouts: AllBreakpointLayouts
  cardVisibility: Record<CardId, boolean>
  openWorldVisibility: Record<OpenWorldId, boolean>
  openWorldOrder: OpenWorldId[]
  openWorldShowEcology: boolean
  fissurePrefs: FissureFilterPrefs
  arbitrationUpcomingCount: ArbitrationUpcomingCount
  arbitrationFilterTargets: ArbitrationFilterTarget[]
  sortieShowLevelRange: boolean
  incursionsCheckEnabled: boolean
  watchedSyndicates: BaseSyndicateTag[]
  voidTraderConfig: VoidTraderConfig
  circuitConfig: CircuitConfig
  archimedeaConfig: ArchimedeaConfig
  calendar1999Config: Calendar1999Config
  circuitSingleMode: CircuitTrackMode
  areaBountiesConfig: AreaBountiesConfig
  fornaxBountiesConfig: FornaxBountiesConfig
  plainBountiesConfig: PlainBountiesConfig
  archimedeaGroupConfig: ArchimedeaGroupConfig
  vendorWeaponsGroupConfig: VendorWeaponsGroupConfig
  scenePresets: ScenePreset[]
  activeScenePresetId: string | null
}

/** 仅包含布局与卡片业务偏好的持久化切片（严格剔除主题外观与色板字段） */
export type LayoutOnlySlice = Omit<
  PersistedLayoutSlice,
  | 'themeMode'
  | 'activePaletteId'
  | 'customPalettes'
  | 'paletteMood'
  | 'surfaceTint'
  | 'semanticToneMode'
>

/** 仅包含外观模式与主题色板的持久化切片 */
export interface ThemeOnlySlice {
  themeMode: ThemeMode
  activePaletteId: string
  customPalettes: CustomPalette[]
  paletteMood: PaletteMood
  surfaceTint: SurfaceTint
  semanticToneMode: SemanticToneMode | null
}

export interface LayoutStoreState extends PersistedLayoutSlice {
  /** 编辑模式开关（非持久化瞬态，每次打开页面默认进入安全锁定态 false） */
  isEditMode: boolean
  /** 右侧设置抽屉开关（非持久化瞬态） */
  isSettingsOpen: boolean
  /** 恢复默认布局版本号（用于强制响应式网格彻底清空内部缓存） */
  layoutResetRevision: number
  /** 配色编辑器实时预览草稿（非持久化瞬态，取消或关闭抽屉时自动清空回滚） */
  draftPaletteSeeds: PaletteSeeds | null
  /** 跨页瞬态卡片定位请求（非持久化瞬态，滚动高亮后自动清空） */
  focusedCardRequest: { cardId: CardId; seq: number } | null

  setActivePage: (page: DashboardPageId) => void
  focusCard: (cardId: CardId) => void
  clearFocusedCard: () => void
  setThemeMode: (mode: ThemeMode) => void
  cycleThemeMode: () => void
  setActivePaletteId: (paletteId: string) => void
  addCustomPalette: (
    palette: Omit<CustomPalette, 'id'> & { id?: string },
  ) => string
  updateCustomPalette: (
    id: string,
    patch: Partial<Omit<CustomPalette, 'id'>>,
  ) => void
  deleteCustomPalette: (id: string) => void
  setDraftPaletteSeeds: (seeds: PaletteSeeds | null) => void
  setPaletteMood: (mood: PaletteMood) => void
  setSurfaceTint: (tint: SurfaceTint) => void
  setSemanticToneMode: (mode: SemanticToneMode | null) => void

  setHideCardEditButtons: (hide: boolean) => void
  toggleHideCardEditButtons: () => void
  setShowLeftToc: (show: boolean) => void
  setRowAlignMode: (enabled: boolean) => void
  toggleRowAlignMode: () => void
  setDirectOfficialSource: (enabled: boolean) => void
  setRowAlignPinnedH: (next: Partial<Record<CardId, number>>) => void
  patchRowAlignPinnedH: (patch: Partial<Record<CardId, number | null>>) => void
  resetCardSizeToDefault: (
    cardId: CardId,
    breakpoint: GridBreakpoint,
    options?: {
      rowCardIds?: readonly CardId[]
      expectedDefaultH?: number
    },
  ) => void

  setEditMode: (editing: boolean) => void
  toggleEditMode: () => void
  setSettingsOpen: (open: boolean) => void

  /**
   * 仅合并更新当前可见并被拖拽/缩放后的卡片坐标，绝不删除已隐藏卡片的存档坐标
   */
  commitVisibleLayout: (
    breakpoint: GridBreakpoint,
    visibleItems: readonly IncomingLayoutSlice[],
    nextRowAlignPinnedH?: Partial<Record<CardId, number>>,
  ) => void

  setCardVisible: (cardId: CardId, visible: boolean) => void
  toggleCardVisible: (cardId: CardId) => void
  showAllCards: (page?: DashboardPageId) => void

  setOpenWorldVisible: (worldId: OpenWorldId, visible: boolean) => void
  toggleOpenWorldVisible: (worldId: OpenWorldId) => void
  moveOpenWorldOrder: (worldId: OpenWorldId, direction: 'up' | 'down') => void
  setOpenWorldOrder: (nextOrder: readonly OpenWorldId[]) => void
  setOpenWorldShowEcology: (show: boolean) => void
  showAllOpenWorlds: () => void
  resetOpenWorldPrefs: () => void

  setFissureTab: (tab: FissureCategory) => void
  setFissureTier: (tier: VoidTierCode | 'ALL') => void
  setFissureMission: (mission: string) => void
  toggleFissureCategoryVisible: (category: FissureCategory) => void
  setFissureDefaultTab: (tab: FissureCategory) => void
  setFissureDefaultTier: (tier: VoidTierCode | 'ALL') => void
  setFissureDefaultMission: (mission: string) => void
  setFissureHighlightedMissions: (missions: readonly string[]) => void
  toggleFissureHighlightedMission: (mission: string) => void
  clearFissureRuntimeFilters: () => void
  resetFissureFilters: () => void

  setArbitrationUpcomingCount: (count: ArbitrationUpcomingCount) => void
  addArbitrationFilterTarget: (
    target: ArbitrationFilterTargetDraft & { enabled?: boolean },
  ) => void
  toggleArbitrationFilterTarget: (id: string) => void
  removeArbitrationFilterTarget: (id: string) => void
  clearArbitrationFilterTargets: () => void
  setArbitrationFilterTargets: (targets: ArbitrationFilterTarget[]) => void
  setSortieShowLevelRange: (show: boolean) => void
  setIncursionsCheckEnabled: (enabled: boolean) => void
  setWatchedSyndicates: (tags: readonly BaseSyndicateTag[]) => void
  toggleWatchedSyndicate: (tag: BaseSyndicateTag) => void
  setVoidTraderAutoResizeHeight: (enabled: boolean) => void
  setVoidTraderHideCosmetics: (hide: boolean) => void
  updateVoidTraderConfig: (patch: Partial<VoidTraderConfig>) => void
  syncVoidTraderHeight: (isActive: boolean) => void
  setCircuitSingleMode: (mode: CircuitTrackMode) => void
  setCircuitAutoCollapseWhenDone: (enabled: boolean) => void
  updateCircuitConfig: (patch: Partial<CircuitConfig>) => void
  syncCircuitHeight: (allDone: boolean) => void

  setArchimedeaAutoCollapseWhenDone: (enabled: boolean) => void
  setArchimedeaShowModifierSummary: (show: boolean) => void
  updateArchimedeaConfig: (patch: Partial<ArchimedeaConfig>) => void
  syncArchimedeaHeight: (allDone: boolean) => void

  setCalendar1999ShowEmbeddedBounties: (show: boolean) => void
  setCalendar1999LayoutDirection: (dir: Calendar1999LayoutDirection) => void
  updateCalendar1999Config: (patch: Partial<Calendar1999Config>) => void
  syncCalendar1999Height: (showEmbeddedBounties: boolean) => void

  setAreaBountiesOrder: (nextOrder: readonly AreaBountySubId[]) => void
  setAreaBountySubVisible: (subId: AreaBountySubId, visible: boolean) => void
  setAreaBountiesShowChallenge: (show: boolean) => void
  setAreaBountiesRewardDisplayMode: (mode: AreaBountyRewardDisplayMode) => void
  setAreaBountiesExpandAllRewards: (expand: boolean) => void
  setAreaBountiesShowRareRewards: (show: boolean) => void
  setAreaBountiesShowUncommonRewards: (show: boolean) => void
  setAreaBountiesShowCommonRewards: (show: boolean) => void
  setAreaBountiesHighlightedMissions: (missions: readonly string[]) => void
  updateAreaBountySubFilter: (
    subId: AreaBountySubId,
    patch: Partial<AreaBountySubFilter>,
  ) => void
  resetAreaBountySubFilter: (subId: AreaBountySubId) => void

  setFornaxBountiesOrder: (nextOrder: readonly FornaxBountySubId[]) => void
  setFornaxBountySubVisible: (
    subId: FornaxBountySubId,
    visible: boolean,
  ) => void
  setFornaxBountiesShowChallenge: (show: boolean) => void
  setFornaxBountiesRewardDisplayMode: (mode: FornaxRewardDisplayMode) => void
  setFornaxBountiesHighlightedMissions: (missions: readonly string[]) => void
  updateFornaxBountySubFilter: (
    subId: FornaxBountySubId,
    patch: Partial<FornaxBountySubFilter>,
  ) => void
  resetFornaxBountySubFilter: (subId: FornaxBountySubId) => void

  setPlainBountiesOrder: (nextOrder: readonly PlainBountySubId[]) => void
  setPlainBountySubVisible: (subId: PlainBountySubId, visible: boolean) => void
  setPlainBountiesRewardDisplayMode: (mode: BountyRewardDisplayMode) => void
  setPlainBountiesExpandAllRewards: (expand: boolean) => void
  setPlainBountiesShowRareRewards: (show: boolean) => void
  setPlainBountiesShowUncommonRewards: (show: boolean) => void
  setPlainBountiesShowCommonRewards: (show: boolean) => void
  setPlainBountiesHighlightedMissions: (missions: readonly string[]) => void
  updatePlainBountySubFilter: (
    subId: PlainBountySubId,
    patch: Partial<PlainBountySubFilter>,
  ) => void
  resetPlainBountySubFilter: (subId: PlainBountySubId) => void

  setArchimedeaOrder: (nextOrder: readonly ArchimedeaSubId[]) => void
  setArchimedeaSubVisible: (subId: ArchimedeaSubId, visible: boolean) => void
  setVendorWeaponsOrder: (nextOrder: readonly VendorWeaponsSubId[]) => void
  setVendorWeaponsSubVisible: (
    subId: VendorWeaponsSubId,
    visible: boolean,
  ) => void

  /** 内置与自定义场景布局预设 */
  applyBuiltInScenePreset: (presetId: BuiltInScenePresetId) => void
  saveScenePreset: (name: string) => ScenePreset | null
  applyScenePreset: (id: string) => void
  overwriteScenePreset: (id: string) => void
  deleteScenePreset: (id: string) => void

  /** 分项备份热导入（严格解耦：布局与主题互不干扰） */
  importLayoutOnlySlice: (
    rawLayoutData: Record<string, unknown>,
    sourceSchemaVersion: number,
  ) => void
  importThemeOnlySlice: (
    rawThemeData: {
      themeMode?: unknown
      paletteId?: unknown
      activePaletteId?: unknown
      customPalettes?: unknown
      paletteMood?: unknown
      surfaceTint?: unknown
      semanticToneMode?: unknown
    },
    mode?: 'merge' | 'replace',
  ) => ThemeOnlySlice

  /** 仅重置当前页面（实时信息或长期信息）的卡片坐标、定高与显隐 */
  resetPageLayoutToDefault: (page: DashboardPageId) => void
  /** 一键将所有卡片坐标、尺寸和显隐重置为初始推荐布局 */
  resetLayoutToDefault: () => void
}

function sanitizeDashboardPageId(raw: unknown): DashboardPageId {
  return isDashboardPageId(raw) ? raw : 'realtime'
}

function isValidFissureTab(val: unknown): val is FissureCategory {
  return (
    typeof val === 'string' &&
    (ALL_FISSURE_CATEGORIES as readonly string[]).includes(val)
  )
}

function sanitizeRowAlignPinnedH(
  raw: unknown,
): Partial<Record<CardId, number>> {
  const result: Partial<Record<CardId, number>> = {}
  if (!raw || typeof raw !== 'object') return result
  const rec = raw as Record<string, unknown>
  CARD_IDS.forEach((id) => {
    const val = rec[id]
    if (typeof val === 'number' && Number.isFinite(val)) {
      const minH = DEFAULT_LAYOUTS.lg[id].minH
      result[id] = Math.min(480, Math.max(minH, Math.round(val)))
    }
  })
  return result
}

function sanitizeCardVisibility(raw: unknown): Record<CardId, boolean> {
  const result = { ...DEFAULT_CARD_VISIBILITY }
  if (!raw || typeof raw !== 'object') return result
  const rec = raw as Record<string, unknown>
  CARD_IDS.forEach((id) => {
    if (typeof rec[id] === 'boolean') {
      result[id] = rec[id]
    }
  })
  return result
}

export function cardVisibilityToHiddenCards(
  visibility: Record<CardId, boolean>,
): CardId[] {
  return CARD_IDS.filter((id) => !visibility[id])
}

function sanitizeHiddenCardIds(raw: unknown): CardId[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<CardId>()
  const hidden: CardId[] = []
  for (const item of raw) {
    if (typeof item === 'string' && isCardId(item) && !seen.has(item)) {
      seen.add(item)
      hidden.push(item)
    }
  }
  return hidden
}

export function hiddenCardsToCardVisibility(
  rawHiddenCards: unknown,
): Record<CardId, boolean> {
  const hiddenSet = new Set(sanitizeHiddenCardIds(rawHiddenCards))
  const result = { ...DEFAULT_CARD_VISIBILITY }
  CARD_IDS.forEach((id) => {
    result[id] = !hiddenSet.has(id)
  })
  return result
}

function sanitizeScenePresets(
  raw: unknown,
  sourceVersion: number = LAYOUT_SCHEMA_VERSION,
): ScenePreset[] {
  if (!Array.isArray(raw)) return []
  const result: ScenePreset[] = []
  const seenIds = new Set<string>()

  for (const item of raw) {
    if (result.length >= MAX_CUSTOM_SCENE_PRESETS) break
    if (!item || typeof item !== 'object') continue
    const rec = item as Partial<ScenePreset>
    const rawId = typeof rec.id === 'string' ? rec.id.trim() : ''
    if (!rawId || seenIds.has(rawId) || isBuiltInScenePresetId(rawId)) {
      continue
    }
    seenIds.add(rawId)
    const name =
      typeof rec.name === 'string' && rec.name.trim().length > 0
        ? rec.name.trim().slice(0, 24)
        : `自定义预设 ${result.length + 1}`
    const updatedAtMs =
      typeof rec.updatedAtMs === 'number' && Number.isFinite(rec.updatedAtMs)
        ? Math.trunc(rec.updatedAtMs)
        : Date.now()

    const hiddenCards = sanitizeHiddenCardIds(rec.hiddenCards)
    const presetVisibility = hiddenCardsToCardVisibility(hiddenCards)

    const migratedPresetLayouts =
      sourceVersion < 29
        ? migrateLayoutsV32ToV33(
            migrateLayoutsV31ToV32(
              migrateLayoutsV30ToV31(
                migrateLayoutsV29ToV30(
                  scaleLegacy6ColTo12Col(
                    migrateLayoutsV27ToV28(
                      migrateLayoutsV26ToV27(
                        migrateLayoutsV25ToV26(rec.layouts, rec.layouts),
                      ),
                    ),
                  ),
                ),
                rec.layouts,
                presetVisibility,
              ),
            ),
          )
        : sourceVersion < 30
          ? migrateLayoutsV32ToV33(
              migrateLayoutsV31ToV32(
                migrateLayoutsV30ToV31(
                  migrateLayoutsV29ToV30(rec.layouts),
                  rec.layouts,
                  presetVisibility,
                ),
              ),
            )
          : sourceVersion < 31
            ? migrateLayoutsV32ToV33(
                migrateLayoutsV31ToV32(
                  migrateLayoutsV30ToV31(
                    rec.layouts,
                    rec.layouts,
                    presetVisibility,
                  ),
                ),
              )
            : sourceVersion < 32
              ? migrateLayoutsV32ToV33(migrateLayoutsV31ToV32(rec.layouts))
              : sourceVersion < 33
                ? migrateLayoutsV32ToV33(rec.layouts)
                : sourceVersion < 34
                  ? migrateLayoutsV34ToV35(
                      migrateLayoutsV33ToV34(rec.layouts, rec.layouts),
                      rec.layouts,
                    )
                  : sourceVersion < 35
                    ? migrateLayoutsV35ToV36(
                        migrateLayoutsV34ToV35(rec.layouts, rec.layouts),
                      )
                    : sourceVersion < 36
                      ? migrateLayoutsV35ToV36(rec.layouts)
                      : sanitizeAllLayouts(rec.layouts)

    result.push({
      id: rawId,
      name,
      layouts: migratedPresetLayouts,
      hiddenCards,
      rowAlignPinnedH:
        sourceVersion < 33 ? {} : sanitizeRowAlignPinnedH(rec.rowAlignPinnedH),
      updatedAtMs,
    })
  }

  return result
}

function sanitizeActiveScenePresetId(
  raw: unknown,
  scenePresets: readonly ScenePreset[],
): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (isBuiltInScenePresetId(trimmed)) return trimmed
  if (scenePresets.some((p) => p.id === trimmed)) return trimmed
  return null
}

function sanitizeWatchedSyndicates(raw: unknown): BaseSyndicateTag[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_WATCHED_SYNDICATES]
  }
  const seen = new Set<BaseSyndicateTag>()
  const result: BaseSyndicateTag[] = []
  for (const item of raw) {
    if (isBaseSyndicateTag(item) && !seen.has(item)) {
      seen.add(item)
      result.push(item)
    }
  }
  return result
}

function sanitizeOpenWorldVisibility(
  raw: unknown,
): Record<OpenWorldId, boolean> {
  const result = { ...DEFAULT_OPEN_WORLD_VISIBILITY }
  if (!raw || typeof raw !== 'object') return result
  const rec = raw as Record<string, unknown>
  OPEN_WORLD_META_LIST.forEach(({ id }) => {
    if (typeof rec[id] === 'boolean') {
      result[id] = rec[id]
    }
  })
  return result
}

function sanitizeOrderList<T extends string>(
  raw: unknown,
  defaults: readonly T[],
): T[] {
  const validSet = new Set<string>(defaults)
  const result: T[] = []
  const seen = new Set<T>()

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && validSet.has(item)) {
        const typed = item as T
        if (!seen.has(typed)) {
          seen.add(typed)
          result.push(typed)
        }
      }
    }
  }

  for (const fallbackId of defaults) {
    if (!seen.has(fallbackId)) {
      seen.add(fallbackId)
      result.push(fallbackId)
    }
  }

  return result
}

/** 净化子模块隐藏列表：严格保护至少保留 1 个子模块开启，防止空壳 */
function sanitizeHiddenList<T extends string>(
  raw: unknown,
  defaults: readonly T[],
): T[] {
  if (!Array.isArray(raw)) return []
  const validSet = new Set<string>(defaults)
  const seen = new Set<T>()
  const hidden: T[] = []

  for (const item of raw) {
    if (typeof item === 'string' && validSet.has(item)) {
      const typed = item as T
      if (!seen.has(typed)) {
        seen.add(typed)
        hidden.push(typed)
      }
    }
  }

  if (hidden.length >= defaults.length) {
    return hidden.slice(0, defaults.length - 1)
  }

  return hidden
}

function sanitizeOpenWorldOrder(raw: unknown): OpenWorldId[] {
  return sanitizeOrderList<OpenWorldId>(raw, DEFAULT_OPEN_WORLD_ORDER)
}

function sanitizeTierOrAll(raw: unknown): VoidTierCode | 'ALL' | null {
  if (raw === 'ALL') return 'ALL'
  if (typeof raw === 'string' && raw in VOID_TIER_MAP) {
    return raw as VoidTierCode
  }
  return null
}

function sanitizeMissionOrAll(raw: unknown): string | null {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim()
  }
  return null
}

function sanitizeFissurePrefs(raw: unknown): FissureFilterPrefs {
  const base: FissureFilterPrefs = {
    ...DEFAULT_FISSURE_PREFS,
    visibleCategories: [...DEFAULT_FISSURE_PREFS.visibleCategories],
    highlightedMissions: [],
  }
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>

  if (Array.isArray(rec.visibleCategories)) {
    const allowed = ALL_FISSURE_CATEGORIES.filter(
      (cat) =>
        rec.visibleCategories &&
        (rec.visibleCategories as unknown[]).includes(cat),
    )
    if (allowed.length >= 1) {
      base.visibleCategories = allowed
    }
  }

  const candidateDefaultTab = isValidFissureTab(rec.defaultTab)
    ? rec.defaultTab
    : isValidFissureTab(rec.activeTab)
      ? rec.activeTab
      : 'normal'

  base.defaultTab = base.visibleCategories.includes(candidateDefaultTab)
    ? candidateDefaultTab
    : base.visibleCategories[0]

  base.defaultTier =
    sanitizeTierOrAll(rec.defaultTier) ??
    sanitizeTierOrAll(rec.selectedTier) ??
    'ALL'

  base.defaultMission =
    sanitizeMissionOrAll(rec.defaultMission) ??
    sanitizeMissionOrAll(rec.selectedMission) ??
    'ALL'

  base.activeTab = base.defaultTab
  base.selectedTier = base.defaultTier
  base.selectedMission = base.defaultMission
  base.highlightedMissions = sanitizeRewardNameList(rec.highlightedMissions)

  return base
}

function sanitizeArbitrationUpcomingCount(
  raw: unknown,
): ArbitrationUpcomingCount {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(
      MAX_ARBITRATION_UPCOMING_COUNT,
      Math.max(0, Math.round(raw)),
    )
  }
  return 3
}

const MAX_ARBITRATION_FILTER_TARGETS = 24

function sanitizeArbitrationFilterTargets(
  raw: unknown,
): ArbitrationFilterTarget[] {
  if (!Array.isArray(raw)) return []
  const result: ArbitrationFilterTarget[] = []
  const seenSignatures = new Set<string>()
  const seenIds = new Set<string>()

  for (
    let i = 0;
    i < raw.length && result.length < MAX_ARBITRATION_FILTER_TARGETS;
    i++
  ) {
    const item = raw[i]
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const rec = item as Record<string, unknown>
    const draft = normalizeArbitrationTargetDraft({
      missionType:
        typeof rec.missionType === 'string' ? rec.missionType : undefined,
      faction: typeof rec.faction === 'string' ? rec.faction : undefined,
      planetName:
        typeof rec.planetName === 'string' ? rec.planetName : undefined,
      nodeCode: typeof rec.nodeCode === 'string' ? rec.nodeCode : undefined,
      nodeName: typeof rec.nodeName === 'string' ? rec.nodeName : undefined,
    })
    if (!isValidArbitrationTarget(draft)) continue
    const sig = getArbitrationTargetSignature(draft)
    if (seenSignatures.has(sig)) continue
    seenSignatures.add(sig)

    let id =
      typeof rec.id === 'string' && rec.id.trim().length > 0
        ? rec.id.trim()
        : `arbi-target-${i}-${sig}`
    while (seenIds.has(id)) {
      id = `${id}-${result.length}`
    }
    seenIds.add(id)

    result.push({
      id,
      enabled: typeof rec.enabled === 'boolean' ? rec.enabled : true,
      ...draft,
    })
  }

  return result
}

const VALID_THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system']

function sanitizeThemeMode(raw: unknown): ThemeMode {
  if (
    typeof raw === 'string' &&
    (VALID_THEME_MODES as readonly string[]).includes(raw)
  ) {
    return raw as ThemeMode
  }
  return 'light'
}

function sanitizePaletteMood(raw: unknown): PaletteMood {
  return isPaletteMood(raw) ? raw : DEFAULT_PALETTE_MOOD
}

function sanitizeSurfaceTint(raw: unknown): SurfaceTint {
  return isSurfaceTint(raw) ? raw : DEFAULT_SURFACE_TINT
}

function sanitizeSemanticToneOverride(raw: unknown): SemanticToneMode | null {
  return isSemanticToneMode(raw) ? raw : null
}

function sanitizeCustomPalettes(raw: unknown): CustomPalette[] {
  if (!Array.isArray(raw)) return []
  const result: CustomPalette[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Partial<CustomPalette>
    if (typeof rec.id !== 'string' || !rec.id.trim() || seen.has(rec.id)) {
      continue
    }
    const id = rec.id.trim()
    seen.add(id)
    const name =
      typeof rec.name === 'string' && rec.name.trim().length > 0
        ? rec.name.trim().slice(0, 24)
        : `自定义配色 ${result.length + 1}`
    const seeds = sanitizePaletteSeeds(rec)
    result.push({ id, name, ...seeds })
  }
  return result
}

function sanitizeActivePaletteState(raw: {
  activePaletteId?: unknown
  customPalettes?: unknown
  paletteId?: unknown
  customAccentHex?: unknown
}): { activePaletteId: string; customPalettes: CustomPalette[] } {
  const customPalettes = sanitizeCustomPalettes(raw.customPalettes)

  if (typeof raw.activePaletteId === 'string' && raw.activePaletteId.trim()) {
    const candidate = raw.activePaletteId.trim()
    if (
      isBuiltinPaletteId(candidate) ||
      customPalettes.some((p) => p.id === candidate)
    ) {
      return { activePaletteId: candidate, customPalettes }
    }
  }

  // 无损迁移旧版单主色字段（paletteId + customAccentHex）
  if (raw.paletteId === 'custom') {
    const migratedId = 'custom-migrated'
    if (!customPalettes.some((p) => p.id === migratedId)) {
      customPalettes.push({
        id: migratedId,
        name: '我的配色',
        bgColor: '#F5F5F7',
        structureColor: normalizeHexColor(
          raw.customAccentHex,
          PALETTE_PRESET_MAP.sakura.structureColor,
        ),
        accentColor: PALETTE_PRESET_MAP.sakura.accentColor,
      })
    }
    return { activePaletteId: migratedId, customPalettes }
  }

  if (isBuiltinPaletteId(raw.paletteId)) {
    return { activePaletteId: raw.paletteId, customPalettes }
  }

  return { activePaletteId: DEFAULT_PALETTE_ID, customPalettes }
}

function sanitizeTrackMode(raw: unknown): CircuitTrackMode {
  if (raw === 'steel' || raw === 'normal') return raw
  return 'steel'
}

const VALID_REWARD_ITEM_KINDS: ReadonlySet<BountyRewardItemKind> = new Set([
  'warframe',
  'weapon',
  'antivirus',
  'arcane',
  'mod',
  'aya',
  'ayatan',
  'lens',
  'relic',
  'endo',
  'credits',
  'resource',
  'other',
])

function sanitizeAreaRewardDisplayMode(
  rawMode: unknown,
  fallbackExpandAll: boolean,
): AreaBountyRewardDisplayMode {
  if (rawMode === 'default' || rawMode === 'important' || rawMode === 'all') {
    return rawMode
  }
  return fallbackExpandAll ? 'all' : 'default'
}

function sanitizeRewardNameList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim().slice(0, 64)
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

function sanitizeBlockedKindList(raw: unknown): BountyRewardItemKind[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<BountyRewardItemKind>()
  const result: BountyRewardItemKind[] = []
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      VALID_REWARD_ITEM_KINDS.has(item as BountyRewardItemKind)
    ) {
      const typed = item as BountyRewardItemKind
      if (!seen.has(typed)) {
        seen.add(typed)
        result.push(typed)
      }
    }
  }
  return result
}

function sanitizeNullableMissionList(raw: unknown): string[] | null {
  if (raw === null || raw === undefined) return null
  if (!Array.isArray(raw)) return null
  return sanitizeRewardNameList(raw)
}

function sanitizeAreaBountySubFilter(raw: unknown): AreaBountySubFilter {
  const base = createDefaultAreaBountySubFilter()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>
  const focusRewards = sanitizeRewardNameList(rec.focusRewards)
  const focusSet = new Set(focusRewards.map((item) => item.toLowerCase()))
  const blockedRewards = sanitizeRewardNameList(rec.blockedRewards).filter(
    (item) => !focusSet.has(item.toLowerCase()),
  )
  const focusMode: AreaBountyFocusMode =
    rec.focusMode === 'only' ? 'only' : 'boost'
  return {
    focusRewards,
    focusMode,
    blockedRewards,
    blockedKinds: sanitizeBlockedKindList(rec.blockedKinds),
    selectedMissions: sanitizeRewardNameList(rec.selectedMissions),
    highlightedMissions: sanitizeNullableMissionList(rec.highlightedMissions),
  }
}

function sanitizeAreaBountySubFilters(raw: unknown): AreaBountySubFiltersMap {
  if (!raw || typeof raw !== 'object') {
    return createDefaultAreaBountySubFilters()
  }
  const rec = raw as Record<string, unknown>
  return {
    zariman: sanitizeAreaBountySubFilter(rec.zariman),
    sanctum: sanitizeAreaBountySubFilter(rec.sanctum),
    hex: sanitizeAreaBountySubFilter(rec.hex),
  }
}

function cloneDefaultAreaBountiesConfig(): AreaBountiesConfig {
  return {
    order: [...DEFAULT_AREA_BOUNTIES_CONFIG.order],
    hidden: [...DEFAULT_AREA_BOUNTIES_CONFIG.hidden],
    showChallengeDetails: DEFAULT_AREA_BOUNTIES_CONFIG.showChallengeDetails,
    rewardDisplayMode: DEFAULT_AREA_BOUNTIES_CONFIG.rewardDisplayMode,
    expandAllRewards: DEFAULT_AREA_BOUNTIES_CONFIG.expandAllRewards,
    showRareRewards: DEFAULT_AREA_BOUNTIES_CONFIG.showRareRewards,
    showUncommonRewards: DEFAULT_AREA_BOUNTIES_CONFIG.showUncommonRewards,
    showCommonRewards: DEFAULT_AREA_BOUNTIES_CONFIG.showCommonRewards,
    highlightedMissions: [],
    subFilters: createDefaultAreaBountySubFilters(),
  }
}

function sanitizeAreaBountiesConfig(
  raw: unknown,
  legacyPrefs?: unknown,
): AreaBountiesConfig {
  const base = cloneDefaultAreaBountiesConfig()
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>
    const legacyExpandAll =
      typeof rec.expandAllRewards === 'boolean'
        ? rec.expandAllRewards
        : base.expandAllRewards
    const rewardDisplayMode = sanitizeAreaRewardDisplayMode(
      rec.rewardDisplayMode,
      legacyExpandAll,
    )
    return {
      order: sanitizeOrderList<AreaBountySubId>(
        rec.order,
        DEFAULT_AREA_BOUNTIES_ORDER,
      ),
      hidden: sanitizeHiddenList<AreaBountySubId>(
        rec.hidden,
        DEFAULT_AREA_BOUNTIES_ORDER,
      ),
      showChallengeDetails:
        typeof rec.showChallengeDetails === 'boolean'
          ? rec.showChallengeDetails
          : base.showChallengeDetails,
      rewardDisplayMode,
      expandAllRewards: rewardDisplayMode === 'all',
      showRareRewards:
        typeof rec.showRareRewards === 'boolean'
          ? rec.showRareRewards
          : base.showRareRewards,
      showUncommonRewards:
        typeof rec.showUncommonRewards === 'boolean'
          ? rec.showUncommonRewards
          : base.showUncommonRewards,
      showCommonRewards:
        typeof rec.showCommonRewards === 'boolean'
          ? rec.showCommonRewards
          : base.showCommonRewards,
      highlightedMissions: sanitizeRewardNameList(rec.highlightedMissions),
      subFilters: sanitizeAreaBountySubFilters(rec.subFilters),
    }
  }

  // 平滑迁移旧版分卡偏好中的「显示挑战条件」
  if (legacyPrefs && typeof legacyPrefs === 'object') {
    const legacyRec = legacyPrefs as Record<string, { showChallengeDetails?: unknown }>
    const zarimanShow = legacyRec.zariman?.showChallengeDetails
    if (typeof zarimanShow === 'boolean') {
      base.showChallengeDetails = zarimanShow
    }
  }

  return base
}

function sanitizeFornaxRewardDisplayMode(
  rawMode: unknown,
): FornaxRewardDisplayMode {
  return rawMode === 'all' ? 'all' : 'core'
}

function sanitizeFornaxBountySubFilter(raw: unknown): FornaxBountySubFilter {
  const baseFilter = sanitizeAreaBountySubFilter(raw)
  if (!raw || typeof raw !== 'object') {
    return {
      ...baseFilter,
      excludedChallenges: [],
    }
  }
  const rec = raw as Record<string, unknown>
  return {
    ...baseFilter,
    excludedChallenges: sanitizeRewardNameList(rec.excludedChallenges),
  }
}

function sanitizeFornaxBountySubFilters(
  raw: unknown,
): FornaxBountySubFiltersMap {
  if (!raw || typeof raw !== 'object') {
    return createDefaultFornaxBountySubFilters()
  }
  const rec = raw as Record<string, unknown>
  return {
    casino: sanitizeFornaxBountySubFilter(rec.casino),
    docks: sanitizeFornaxBountySubFilter(rec.docks),
    junkyard: sanitizeFornaxBountySubFilter(rec.junkyard),
  }
}

function cloneDefaultFornaxBountiesConfig(): FornaxBountiesConfig {
  return {
    order: [...DEFAULT_FORNAX_BOUNTIES_CONFIG.order],
    hidden: [...DEFAULT_FORNAX_BOUNTIES_CONFIG.hidden],
    showChallengeDetails: DEFAULT_FORNAX_BOUNTIES_CONFIG.showChallengeDetails,
    rewardDisplayMode: DEFAULT_FORNAX_BOUNTIES_CONFIG.rewardDisplayMode,
    highlightedMissions: [],
    subFilters: createDefaultFornaxBountySubFilters(),
  }
}

function sanitizeFornaxBountiesConfig(raw: unknown): FornaxBountiesConfig {
  const base = cloneDefaultFornaxBountiesConfig()
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>
    return {
      order: sanitizeOrderList<FornaxBountySubId>(
        rec.order,
        DEFAULT_FORNAX_BOUNTIES_ORDER,
      ),
      hidden: sanitizeHiddenList<FornaxBountySubId>(
        rec.hidden,
        DEFAULT_FORNAX_BOUNTIES_ORDER,
      ),
      showChallengeDetails:
        typeof rec.showChallengeDetails === 'boolean'
          ? rec.showChallengeDetails
          : base.showChallengeDetails,
      rewardDisplayMode: sanitizeFornaxRewardDisplayMode(rec.rewardDisplayMode),
      highlightedMissions: sanitizeRewardNameList(rec.highlightedMissions),
      subFilters: sanitizeFornaxBountySubFilters(rec.subFilters),
    }
  }
  return base
}

function sanitizePlainBountySubFilters(raw: unknown): PlainBountySubFiltersMap {
  if (!raw || typeof raw !== 'object') {
    return createDefaultPlainBountySubFilters()
  }
  const rec = raw as Record<string, unknown>
  return {
    cetus: sanitizeAreaBountySubFilter(rec.cetus),
    solaris: sanitizeAreaBountySubFilter(rec.solaris),
    deimos: sanitizeAreaBountySubFilter(rec.deimos),
  }
}

function cloneDefaultPlainBountiesConfig(): PlainBountiesConfig {
  return {
    order: [...DEFAULT_PLAIN_BOUNTIES_CONFIG.order],
    hidden: [...DEFAULT_PLAIN_BOUNTIES_CONFIG.hidden],
    rewardDisplayMode: DEFAULT_PLAIN_BOUNTIES_CONFIG.rewardDisplayMode,
    expandAllRewards: DEFAULT_PLAIN_BOUNTIES_CONFIG.expandAllRewards,
    showRareRewards: DEFAULT_PLAIN_BOUNTIES_CONFIG.showRareRewards,
    showUncommonRewards: DEFAULT_PLAIN_BOUNTIES_CONFIG.showUncommonRewards,
    showCommonRewards: DEFAULT_PLAIN_BOUNTIES_CONFIG.showCommonRewards,
    highlightedMissions: [],
    subFilters: createDefaultPlainBountySubFilters(),
  }
}

function sanitizePlainBountiesConfig(raw: unknown): PlainBountiesConfig {
  const base = cloneDefaultPlainBountiesConfig()
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>
    const legacyExpandAll =
      typeof rec.expandAllRewards === 'boolean'
        ? rec.expandAllRewards
        : base.expandAllRewards
    const rewardDisplayMode = sanitizeAreaRewardDisplayMode(
      rec.rewardDisplayMode,
      legacyExpandAll,
    )
    return {
      order: sanitizeOrderList<PlainBountySubId>(
        rec.order,
        DEFAULT_PLAIN_BOUNTIES_ORDER,
      ),
      hidden: sanitizeHiddenList<PlainBountySubId>(
        rec.hidden,
        DEFAULT_PLAIN_BOUNTIES_ORDER,
      ),
      rewardDisplayMode,
      expandAllRewards: rewardDisplayMode === 'all',
      showRareRewards:
        typeof rec.showRareRewards === 'boolean'
          ? rec.showRareRewards
          : base.showRareRewards,
      showUncommonRewards:
        typeof rec.showUncommonRewards === 'boolean'
          ? rec.showUncommonRewards
          : base.showUncommonRewards,
      showCommonRewards:
        typeof rec.showCommonRewards === 'boolean'
          ? rec.showCommonRewards
          : base.showCommonRewards,
      highlightedMissions: sanitizeRewardNameList(rec.highlightedMissions),
      subFilters: sanitizePlainBountySubFilters(rec.subFilters),
    }
  }

  return base
}

function cloneDefaultArchimedeaGroupConfig(): ArchimedeaGroupConfig {
  return {
    order: [...DEFAULT_ARCHIMEDEA_GROUP_CONFIG.order],
    hidden: [...DEFAULT_ARCHIMEDEA_GROUP_CONFIG.hidden],
  }
}

function sanitizeArchimedeaGroupConfig(raw: unknown): ArchimedeaGroupConfig {
  if (!raw || typeof raw !== 'object') {
    return cloneDefaultArchimedeaGroupConfig()
  }
  const rec = raw as Record<string, unknown>
  return {
    order: sanitizeOrderList<ArchimedeaSubId>(
      rec.order,
      DEFAULT_ARCHIMEDEA_ORDER,
    ),
    hidden: sanitizeHiddenList<ArchimedeaSubId>(
      rec.hidden,
      DEFAULT_ARCHIMEDEA_ORDER,
    ),
  }
}

function cloneDefaultVendorWeaponsGroupConfig(): VendorWeaponsGroupConfig {
  return {
    order: [...DEFAULT_VENDOR_WEAPONS_GROUP_CONFIG.order],
    hidden: [...DEFAULT_VENDOR_WEAPONS_GROUP_CONFIG.hidden],
  }
}

function sanitizeVendorWeaponsGroupConfig(
  raw: unknown,
): VendorWeaponsGroupConfig {
  if (!raw || typeof raw !== 'object') {
    return cloneDefaultVendorWeaponsGroupConfig()
  }
  const rec = raw as Record<string, unknown>
  return {
    order: sanitizeOrderList<VendorWeaponsSubId>(
      rec.order,
      DEFAULT_VENDOR_WEAPONS_ORDER,
    ),
    hidden: sanitizeHiddenList<VendorWeaponsSubId>(
      rec.hidden,
      DEFAULT_VENDOR_WEAPONS_ORDER,
    ),
  }
}

function cloneDefaultVoidTraderConfig(): VoidTraderConfig {
  return { ...DEFAULT_VOID_TRADER_CONFIG }
}

function sanitizeVoidTraderHeight(
  val: unknown,
  fallback: number,
  minH = VOID_TRADER_AWAY_MIN_H,
  maxH = VOID_TRADER_ACTIVE_MAX_H,
): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback
  return Math.min(maxH, Math.max(minH, Math.round(val)))
}

function sanitizeVoidTraderConfig(raw: unknown): VoidTraderConfig {
  const base = cloneDefaultVoidTraderConfig()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>
  return {
    autoResizeHeight:
      typeof rec.autoResizeHeight === 'boolean'
        ? rec.autoResizeHeight
        : base.autoResizeHeight,
    activeH: sanitizeVoidTraderHeight(
      rec.activeH,
      base.activeH,
      VOID_TRADER_ACTIVE_MIN_H,
      VOID_TRADER_ACTIVE_MAX_H,
    ),
    awayH: sanitizeVoidTraderHeight(
      rec.awayH,
      base.awayH,
      VOID_TRADER_AWAY_MIN_H,
      VOID_TRADER_AWAY_MAX_H,
    ),
    hideCosmetics:
      typeof rec.hideCosmetics === 'boolean'
        ? rec.hideCosmetics
        : base.hideCosmetics,
  }
}

function cloneDefaultCircuitConfig(): CircuitConfig {
  return { ...DEFAULT_CIRCUIT_CONFIG }
}

function sanitizeCircuitConfig(raw: unknown): CircuitConfig {
  const base = cloneDefaultCircuitConfig()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>
  return {
    autoCollapseWhenDone:
      typeof rec.autoCollapseWhenDone === 'boolean'
        ? rec.autoCollapseWhenDone
        : base.autoCollapseWhenDone,
    expandedH: sanitizeVoidTraderHeight(
      rec.expandedH,
      base.expandedH,
      CIRCUIT_EXPANDED_MIN_H,
      CIRCUIT_EXPANDED_MAX_H,
    ),
    collapsedH: sanitizeVoidTraderHeight(
      rec.collapsedH,
      base.collapsedH,
      CIRCUIT_COLLAPSED_MIN_H,
      CIRCUIT_COLLAPSED_MAX_H,
    ),
  }
}

function cloneDefaultArchimedeaConfig(): ArchimedeaConfig {
  return { ...DEFAULT_ARCHIMEDEA_CONFIG }
}

function sanitizeArchimedeaConfig(raw: unknown): ArchimedeaConfig {
  const base = cloneDefaultArchimedeaConfig()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>
  return {
    autoCollapseWhenDone:
      typeof rec.autoCollapseWhenDone === 'boolean'
        ? rec.autoCollapseWhenDone
        : base.autoCollapseWhenDone,
    expandedH: sanitizeVoidTraderHeight(
      rec.expandedH,
      base.expandedH,
      ARCHIMEDEA_EXPANDED_MIN_H,
      ARCHIMEDEA_EXPANDED_MAX_H,
    ),
    collapsedH: sanitizeVoidTraderHeight(
      rec.collapsedH,
      base.collapsedH,
      ARCHIMEDEA_COLLAPSED_MIN_H,
      ARCHIMEDEA_COLLAPSED_MAX_H,
    ),
    showModifierSummary:
      typeof rec.showModifierSummary === 'boolean'
        ? rec.showModifierSummary
        : base.showModifierSummary,
  }
}

function deriveMigratedVoidTraderConfig(
  rawConfig: unknown,
  sourceVersion: number,
): VoidTraderConfig {
  if (!rawConfig || typeof rawConfig !== 'object') {
    return cloneDefaultVoidTraderConfig()
  }
  const rec = rawConfig as Record<string, unknown>
  if (sourceVersion < 32) {
    return sanitizeVoidTraderConfig({
      ...rec,
      activeH:
        typeof rec.activeH === 'number' && Number.isFinite(rec.activeH)
          ? Math.round(rec.activeH) * GRID_V31_TO_V32_SCALE
          : undefined,
      awayH:
        typeof rec.awayH === 'number' && Number.isFinite(rec.awayH)
          ? Math.round(rec.awayH) * GRID_V31_TO_V32_SCALE
          : undefined,
    })
  }
  return sanitizeVoidTraderConfig(rec)
}

/**
 * 统一布局版本链式迁移管线（v12..v22 -> v23）：
 * 同时服务于 zustand persist.migrate 与 M7.8 分项备份导入，确保历史备份文件同样无损升级至 v23。
 */
export function migrateLayoutSliceToLatest(
  rawInput: Record<string, unknown>,
  sourceVersion: number,
): LayoutOnlySlice {
  const raw = rawInput as Partial<PersistedLayoutSlice> & {
    areaBountyPrefs?: unknown
    plainBountyPrefs?: unknown
    hiddenCards?: unknown
    hideEditButtons?: unknown
  }

  const cardVisibility =
    raw.cardVisibility && typeof raw.cardVisibility === 'object'
      ? sanitizeCardVisibility(raw.cardVisibility)
      : Array.isArray(raw.hiddenCards)
        ? hiddenCardsToCardVisibility(raw.hiddenCards)
        : { ...DEFAULT_CARD_VISIBILITY }

  const migratedLayouts = migrateLayoutsChainToLatest(
    raw.layouts,
    sourceVersion,
    cardVisibility,
  )

  const areaConfig = sanitizeAreaBountiesConfig(
    raw.areaBountiesConfig,
    raw.areaBountyPrefs,
  )
  const fornaxConfig = sanitizeFornaxBountiesConfig(raw.fornaxBountiesConfig)
  const plainConfig = sanitizePlainBountiesConfig(raw.plainBountiesConfig)
  const forceUpgradeBountyRarity = sourceVersion < 15
  const upgradeToCompactBountyRow = sourceVersion < 19

  const hideCardEditButtons =
    typeof raw.hideCardEditButtons === 'boolean'
      ? raw.hideCardEditButtons
      : typeof raw.hideEditButtons === 'boolean'
        ? raw.hideEditButtons
        : false

  const scenePresets = sanitizeScenePresets(raw.scenePresets, sourceVersion)
  const activeScenePresetId = sanitizeActiveScenePresetId(
    raw.activeScenePresetId,
    scenePresets,
  )

  return {
    layoutSchemaVersion: LAYOUT_SCHEMA_VERSION,
    activePage: sanitizeDashboardPageId(raw.activePage),
    hideCardEditButtons,
    showLeftToc:
      typeof raw.showLeftToc === 'boolean' ? raw.showLeftToc : true,
    rowAlignMode:
      typeof raw.rowAlignMode === 'boolean' ? raw.rowAlignMode : true,
    directOfficialSource:
      typeof raw.directOfficialSource === 'boolean'
        ? raw.directOfficialSource
        : false,
    rowAlignPinnedH:
      sourceVersion < 33 ? {} : sanitizeRowAlignPinnedH(raw.rowAlignPinnedH),
    layouts: migratedLayouts,
    cardVisibility,
    openWorldVisibility: sanitizeOpenWorldVisibility(raw.openWorldVisibility),
    openWorldOrder: sanitizeOpenWorldOrder(raw.openWorldOrder),
    openWorldShowEcology:
      typeof raw.openWorldShowEcology === 'boolean'
        ? raw.openWorldShowEcology
        : true,
    fissurePrefs: sanitizeFissurePrefs(raw.fissurePrefs),
    arbitrationUpcomingCount: sanitizeArbitrationUpcomingCount(
      raw.arbitrationUpcomingCount,
    ),
    arbitrationFilterTargets: sanitizeArbitrationFilterTargets(
      raw.arbitrationFilterTargets,
    ),
    sortieShowLevelRange:
      typeof raw.sortieShowLevelRange === 'boolean'
        ? raw.sortieShowLevelRange
        : true,
    incursionsCheckEnabled:
      typeof raw.incursionsCheckEnabled === 'boolean'
        ? raw.incursionsCheckEnabled
        : false,
    watchedSyndicates: sanitizeWatchedSyndicates(raw.watchedSyndicates),
    voidTraderConfig: deriveMigratedVoidTraderConfig(
      raw.voidTraderConfig,
      sourceVersion,
    ),
    circuitConfig: deriveMigratedCircuitConfig(
      raw.circuitConfig,
      migratedLayouts,
      sourceVersion,
    ),
    archimedeaConfig: deriveMigratedArchimedeaConfig(
      raw.archimedeaConfig,
      migratedLayouts,
      sourceVersion,
    ),
    calendar1999Config: sanitizeCalendar1999Config(raw.calendar1999Config),
    circuitSingleMode: sanitizeTrackMode(raw.circuitSingleMode),
    areaBountiesConfig: {
      ...areaConfig,
      ...(upgradeToCompactBountyRow
        ? { rewardDisplayMode: 'default' as const, expandAllRewards: false }
        : {}),
      ...(forceUpgradeBountyRarity
        ? {
            showRareRewards: true,
            showUncommonRewards: true,
            showCommonRewards: true,
          }
        : {}),
    },
    fornaxBountiesConfig: fornaxConfig,
    plainBountiesConfig: {
      ...plainConfig,
      ...(upgradeToCompactBountyRow
        ? { rewardDisplayMode: 'default' as const, expandAllRewards: false }
        : {}),
      ...(forceUpgradeBountyRarity
        ? {
            showRareRewards: true,
            showUncommonRewards: true,
            showCommonRewards: true,
          }
        : {}),
    },
    archimedeaGroupConfig: sanitizeArchimedeaGroupConfig(
      raw.archimedeaGroupConfig,
    ),
    vendorWeaponsGroupConfig: sanitizeVendorWeaponsGroupConfig(
      raw.vendorWeaponsGroupConfig,
    ),
    scenePresets,
    activeScenePresetId,
  }
}

function deriveMigratedCircuitConfig(
  rawConfig: unknown,
  migratedLayouts: AllBreakpointLayouts,
  persistedVersion: number,
): CircuitConfig {
  const rec =
    rawConfig && typeof rawConfig === 'object'
      ? (rawConfig as Record<string, unknown>)
      : null
  const rawExpandedH =
    rec && typeof rec.expandedH === 'number' && Number.isFinite(rec.expandedH)
      ? Math.round(rec.expandedH)
      : null
  const rawCollapsedH =
    rec && typeof rec.collapsedH === 'number' && Number.isFinite(rec.collapsedH)
      ? Math.round(rec.collapsedH)
      : null

  const normalizedInput =
    rec && persistedVersion < 32
      ? {
          ...rec,
          expandedH:
            rawExpandedH !== null
              ? (persistedVersion < 28 &&
                  rawExpandedH === LEGACY_CIRCUIT_EXPANDED_H_V27) ||
                (persistedVersion < 30 &&
                  rawExpandedH === LEGACY_CIRCUIT_EXPANDED_H_V29)
                ? DEFAULT_CIRCUIT_CONFIG.expandedH
                : rawExpandedH * GRID_V31_TO_V32_SCALE
              : undefined,
          collapsedH:
            rawCollapsedH !== null
              ? rawCollapsedH * GRID_V31_TO_V32_SCALE
              : undefined,
        }
      : rec

  const sanitized = sanitizeCircuitConfig(normalizedInput)
  if (rawExpandedH !== null) {
    return sanitized
  }

  const currentH = migratedLayouts.lg?.circuit?.h
  if (
    typeof currentH === 'number' &&
    Number.isFinite(currentH) &&
    currentH > COLLAPSED_STRIP_MAX_H
  ) {
    return {
      ...sanitized,
      expandedH: sanitizeVoidTraderHeight(
        currentH,
        DEFAULT_CIRCUIT_CONFIG.expandedH,
        CIRCUIT_EXPANDED_MIN_H,
        CIRCUIT_EXPANDED_MAX_H,
      ),
    }
  }
  return sanitized
}

function deriveMigratedArchimedeaConfig(
  rawConfig: unknown,
  migratedLayouts: AllBreakpointLayouts,
  persistedVersion: number,
): ArchimedeaConfig {
  const rec =
    rawConfig && typeof rawConfig === 'object'
      ? (rawConfig as Record<string, unknown>)
      : null
  const rawExpandedH =
    rec && typeof rec.expandedH === 'number' && Number.isFinite(rec.expandedH)
      ? Math.round(rec.expandedH)
      : null
  const rawCollapsedH =
    rec && typeof rec.collapsedH === 'number' && Number.isFinite(rec.collapsedH)
      ? Math.round(rec.collapsedH)
      : null

  const normalizedInput =
    rec && persistedVersion < 32
      ? {
          ...rec,
          expandedH:
            rawExpandedH !== null
              ? persistedVersion < 21 &&
                rawExpandedH === LEGACY_ARCHIMEDEA_EXPANDED_H_V20
                ? DEFAULT_ARCHIMEDEA_CONFIG.expandedH
                : rawExpandedH * GRID_V31_TO_V32_SCALE
              : undefined,
          collapsedH:
            rawCollapsedH !== null
              ? rawCollapsedH * GRID_V31_TO_V32_SCALE
              : undefined,
        }
      : rec

  const sanitized = sanitizeArchimedeaConfig(normalizedInput)
  if (rawExpandedH !== null) {
    return sanitized
  }

  const currentH = migratedLayouts.lg?.archimedea?.h
  if (
    typeof currentH === 'number' &&
    Number.isFinite(currentH) &&
    currentH > COLLAPSED_STRIP_MAX_H
  ) {
    return {
      ...sanitized,
      expandedH: sanitizeVoidTraderHeight(
        currentH,
        DEFAULT_ARCHIMEDEA_CONFIG.expandedH,
        ARCHIMEDEA_EXPANDED_MIN_H,
        ARCHIMEDEA_EXPANDED_MAX_H,
      ),
    }
  }
  return sanitized
}

function cloneDefaultCalendar1999Config(): Calendar1999Config {
  return { ...DEFAULT_CALENDAR_1999_CONFIG }
}

function sanitizeCalendar1999Config(raw: unknown): Calendar1999Config {
  const base = cloneDefaultCalendar1999Config()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>
  return {
    showEmbeddedBounties:
      typeof rec.showEmbeddedBounties === 'boolean'
        ? rec.showEmbeddedBounties
        : base.showEmbeddedBounties,
    layoutDirection:
      rec.layoutDirection === 'horizontal' || rec.layoutDirection === 'vertical'
        ? rec.layoutDirection
        : base.layoutDirection,
    compactH: sanitizeVoidTraderHeight(
      rec.compactH,
      base.compactH,
      CALENDAR_1999_COMPACT_MIN_H,
      CALENDAR_1999_COMPACT_MAX_H,
    ),
    expandedH: sanitizeVoidTraderHeight(
      rec.expandedH,
      base.expandedH,
      CALENDAR_1999_EXPANDED_MIN_H,
      CALENDAR_1999_EXPANDED_MAX_H,
    ),
  }
}

function restoreLayoutsAcrossBreakpoints(
  currentLayouts: AllBreakpointLayouts,
  cardId: CardId,
  nextVisibility: Record<CardId, boolean>,
): AllBreakpointLayouts {
  const next = { ...currentLayouts }
  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    next[bp] = resolveRestoredCardLayout(
      currentLayouts[bp],
      cardId,
      nextVisibility,
      bp,
    )
  })
  return next
}

export const useLayoutStore = create<LayoutStoreState>()(
  persist(
    (set) => ({
      layoutSchemaVersion: LAYOUT_SCHEMA_VERSION,
      activePage: 'realtime',
      themeMode: 'light',
      activePaletteId: DEFAULT_PALETTE_ID,
      customPalettes: [],
      paletteMood: DEFAULT_PALETTE_MOOD,
      surfaceTint: DEFAULT_SURFACE_TINT,
      semanticToneMode: null,
      hideCardEditButtons: false,
      showLeftToc: true,
      rowAlignMode: true,
      directOfficialSource: false,
      rowAlignPinnedH: {},
      layouts: cloneDefaultLayouts(),
      cardVisibility: { ...DEFAULT_CARD_VISIBILITY },
      openWorldVisibility: { ...DEFAULT_OPEN_WORLD_VISIBILITY },
      openWorldOrder: [...DEFAULT_OPEN_WORLD_ORDER],
      openWorldShowEcology: true,
      fissurePrefs: {
        ...DEFAULT_FISSURE_PREFS,
        visibleCategories: [...DEFAULT_FISSURE_PREFS.visibleCategories],
        highlightedMissions: [],
      },
      arbitrationUpcomingCount: 3,
      arbitrationFilterTargets: [],
      sortieShowLevelRange: true,
      incursionsCheckEnabled: false,
      watchedSyndicates: [...DEFAULT_WATCHED_SYNDICATES],
      voidTraderConfig: cloneDefaultVoidTraderConfig(),
      circuitConfig: cloneDefaultCircuitConfig(),
      archimedeaConfig: cloneDefaultArchimedeaConfig(),
      calendar1999Config: cloneDefaultCalendar1999Config(),
      circuitSingleMode: 'steel',
      areaBountiesConfig: cloneDefaultAreaBountiesConfig(),
      fornaxBountiesConfig: cloneDefaultFornaxBountiesConfig(),
      plainBountiesConfig: cloneDefaultPlainBountiesConfig(),
      archimedeaGroupConfig: cloneDefaultArchimedeaGroupConfig(),
      vendorWeaponsGroupConfig: cloneDefaultVendorWeaponsGroupConfig(),
      scenePresets: [],
      activeScenePresetId: null,

      isEditMode: false,
      isSettingsOpen: false,
      layoutResetRevision: 0,
      draftPaletteSeeds: null,
      focusedCardRequest: null,

      setActivePage: (page) =>
        set({ activePage: sanitizeDashboardPageId(page) }),
      focusCard: (cardId) =>
        set((state) => {
          const targetPage = getCardPage(cardId)
          return {
            activePage: targetPage,
            focusedCardRequest: {
              cardId,
              seq: (state.focusedCardRequest?.seq ?? 0) + 1,
            },
          }
        }),
      clearFocusedCard: () => set({ focusedCardRequest: null }),
      setThemeMode: (mode) => set({ themeMode: sanitizeThemeMode(mode) }),
      cycleThemeMode: () =>
        set((state) => ({
          themeMode:
            state.themeMode === 'light'
              ? 'dark'
              : state.themeMode === 'dark'
                ? 'system'
                : 'light',
        })),
      setActivePaletteId: (paletteId) =>
        set((state) => {
          const valid =
            isBuiltinPaletteId(paletteId) ||
            state.customPalettes.some((item) => item.id === paletteId)
          return {
            activePaletteId: valid ? paletteId : DEFAULT_PALETTE_ID,
            draftPaletteSeeds: null,
          }
        }),
      addCustomPalette: (palette) => {
        const id =
          palette.id && palette.id.trim().length > 0
            ? palette.id.trim()
            : `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        set((state) => {
          const name =
            palette.name.trim().slice(0, 24) ||
            `自定义配色 ${state.customPalettes.length + 1}`
          const seeds = sanitizePaletteSeeds(palette)
          const nextItem: CustomPalette = { id, name, ...seeds }
          return {
            customPalettes: [...state.customPalettes, nextItem],
            activePaletteId: id,
            draftPaletteSeeds: null,
          }
        })
        return id
      },
      updateCustomPalette: (id, patch) =>
        set((state) => ({
          customPalettes: state.customPalettes.map((item) => {
            if (item.id !== id) return item
            const nextName =
              typeof patch.name === 'string' && patch.name.trim().length > 0
                ? patch.name.trim().slice(0, 24)
                : item.name
            const nextSeeds = sanitizePaletteSeeds(
              {
                bgColor: patch.bgColor ?? item.bgColor,
                structureColor: patch.structureColor ?? item.structureColor,
                accentColor: patch.accentColor ?? item.accentColor,
                basePresetId:
                  patch.basePresetId !== undefined
                    ? patch.basePresetId
                    : item.basePresetId,
              },
              item,
            )
            return {
              id: item.id,
              name: nextName,
              ...nextSeeds,
            }
          }),
          draftPaletteSeeds: null,
        })),
      deleteCustomPalette: (id) =>
        set((state) => {
          const nextList = state.customPalettes.filter((item) => item.id !== id)
          const nextActive =
            state.activePaletteId === id
              ? DEFAULT_PALETTE_ID
              : state.activePaletteId
          return {
            customPalettes: nextList,
            activePaletteId: nextActive,
            draftPaletteSeeds: null,
          }
        }),
      setDraftPaletteSeeds: (seeds) =>
        set({
          draftPaletteSeeds: seeds ? sanitizePaletteSeeds(seeds) : null,
        }),
      setPaletteMood: (mood) =>
        set({ paletteMood: sanitizePaletteMood(mood) }),
      setSurfaceTint: (tint) =>
        set({ surfaceTint: sanitizeSurfaceTint(tint) }),
      setSemanticToneMode: (mode) =>
        set({ semanticToneMode: sanitizeSemanticToneOverride(mode) }),

      setHideCardEditButtons: (hide) => set({ hideCardEditButtons: hide }),
      toggleHideCardEditButtons: () =>
        set((state) => ({
          hideCardEditButtons: !state.hideCardEditButtons,
        })),
      setShowLeftToc: (show) => set({ showLeftToc: show }),
      setRowAlignMode: (enabled) => set({ rowAlignMode: enabled }),
      toggleRowAlignMode: () =>
        set((state) => ({
          rowAlignMode: !state.rowAlignMode,
        })),
      setDirectOfficialSource: (enabled) =>
        set({ directOfficialSource: enabled }),
      setRowAlignPinnedH: (next) =>
        set({ rowAlignPinnedH: sanitizeRowAlignPinnedH(next) }),
      patchRowAlignPinnedH: (patch) =>
        set((state) => {
          const next: Partial<Record<CardId, number>> = {
            ...state.rowAlignPinnedH,
          }
          for (const key of CARD_IDS) {
            if (!(key in patch)) continue
            const val = patch[key]
            if (val === null || val === undefined) {
              delete next[key]
            } else if (typeof val === 'number' && Number.isFinite(val)) {
              const minH = DEFAULT_LAYOUTS.lg[key].minH
              next[key] = Math.min(480, Math.max(minH, Math.round(val)))
            }
          }
          return { rowAlignPinnedH: next }
        }),
      resetCardSizeToDefault: (cardId, breakpoint, options) =>
        set((state) => {
          const cols = GRID_COLS[breakpoint]
          const defaults = DEFAULT_LAYOUTS[breakpoint]
          const defItem = defaults[cardId]
          const currentBpMap = state.layouts[breakpoint]
          const curItem = currentBpMap[cardId]
          if (!curItem) return state

          const nextW = defItem.w
          const nextX = Math.max(0, Math.min(curItem.x, cols - nextW))
          const nextBpMap: Record<CardId, typeof curItem> = {
            ...currentBpMap,
          }
          const nextPinned: Partial<Record<CardId, number>> = {
            ...state.rowAlignPinnedH,
          }

          if (state.rowAlignMode) {
            const rowIds =
              options?.rowCardIds && options.rowCardIds.length > 0
                ? options.rowCardIds
                : [cardId]
            for (const rid of rowIds) {
              delete nextPinned[rid]
              const rItem = nextBpMap[rid]
              if (rItem) {
                nextBpMap[rid] = {
                  ...rItem,
                  h: defaults[rid].h,
                }
              }
            }
            nextBpMap[cardId] = {
              ...nextBpMap[cardId],
              x: nextX,
              w: nextW,
              h: options?.expectedDefaultH ?? defItem.h,
            }
          } else {
            const targetH = Math.max(
              defItem.minH,
              Math.round(options?.expectedDefaultH ?? defItem.h),
            )
            nextBpMap[cardId] = {
              ...curItem,
              x: nextX,
              w: nextW,
              h: targetH,
            }
          }

          // 若还原宽度后与同页同行其他卡片发生横向重叠，将重叠的兄弟温和下推避碰
          const updatedAnchor = nextBpMap[cardId]
          const pageIds = PAGE_CARD_IDS[getCardPage(cardId)]
          const visibleOthers = pageIds
            .filter((id) => id !== cardId && state.cardVisibility[id])
            .map((id) => ({ ...nextBpMap[id] }))
            .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))

          const overlaps = (a: typeof curItem, b: typeof curItem) =>
            a.x < b.x + b.w &&
            a.x + a.w > b.x &&
            a.y < b.y + b.h &&
            a.y + a.h > b.y

          const placed = [updatedAnchor]
          for (const other of visibleOthers) {
            let guard = 0
            while (placed.some((p) => overlaps(other, p)) && guard < 100) {
              let nextY = other.y + 1
              for (const p of placed) {
                if (overlaps(other, p)) {
                  nextY = Math.max(nextY, p.y + p.h)
                }
              }
              other.y = nextY
              guard += 1
            }
            placed.push(other)
            nextBpMap[other.i] = other
          }

          const nextLayouts =
            breakpoint === 'lg' || breakpoint === 'md'
              ? {
                  ...state.layouts,
                  lg: nextBpMap,
                  md: nextBpMap,
                }
              : {
                  ...state.layouts,
                  [breakpoint]: nextBpMap,
                }

          return {
            layouts: nextLayouts,
            rowAlignPinnedH: nextPinned,
            activeScenePresetId: null,
            layoutResetRevision: state.layoutResetRevision + 1,
          }
        }),

      setEditMode: (editing) => set({ isEditMode: editing }),
      toggleEditMode: () =>
        set((state) => ({ isEditMode: !state.isEditMode })),
      setSettingsOpen: (open) => set({ isSettingsOpen: open }),

      commitVisibleLayout: (breakpoint, visibleItems, nextRowAlignPinnedH) =>
        set((state) => {
          const cols = GRID_COLS[breakpoint]
          const nextBpMap = { ...state.layouts[breakpoint] }

          visibleItems.forEach((incoming) => {
            if (!isCardId(incoming.i)) return
            if (!state.cardVisibility[incoming.i]) return

            nextBpMap[incoming.i] = sanitizeSingleLayoutItem(
              {
                i: incoming.i,
                x: incoming.x,
                y: incoming.y,
                w: incoming.w,
                h: incoming.h,
              },
              DEFAULT_LAYOUTS[breakpoint][incoming.i],
              cols,
            )
          })

          let pinnedPatch: { rowAlignPinnedH?: Partial<Record<CardId, number>> } =
            {}
          if (nextRowAlignPinnedH !== undefined) {
            const incomingPage =
              visibleItems.find((it) => isCardId(it.i))?.i ?? null
            const targetPage: DashboardPageId =
              incomingPage && isCardId(incomingPage)
                ? getCardPage(incomingPage)
                : state.activePage
            const sanitizedIncoming = sanitizeRowAlignPinnedH(nextRowAlignPinnedH)
            const mergedPinned: Partial<Record<CardId, number>> = {}
            CARD_IDS.forEach((id) => {
              if (getCardPage(id) === targetPage) {
                if (typeof sanitizedIncoming[id] === 'number') {
                  mergedPinned[id] = sanitizedIncoming[id]
                }
              } else if (typeof state.rowAlignPinnedH[id] === 'number') {
                mergedPinned[id] = state.rowAlignPinnedH[id]
              }
            })
            pinnedPatch = { rowAlignPinnedH: mergedPinned }
          }

          // lg 与 md 同为桌面 12 列体系，拖拽或缩放后保持双向同步，避免窗口微调时布局跳变
          if (breakpoint === 'lg' || breakpoint === 'md') {
            return {
              layouts: {
                ...state.layouts,
                lg: nextBpMap,
                md: nextBpMap,
              },
              ...pinnedPatch,
              activeScenePresetId: null,
            }
          }

          return {
            layouts: {
              ...state.layouts,
              [breakpoint]: nextBpMap,
            },
            ...pinnedPatch,
            activeScenePresetId: null,
          }
        }),

      setCardVisible: (cardId, visible) =>
        set((state) => {
          if (state.cardVisibility[cardId] === visible) return state
          const nextVisibility = {
            ...state.cardVisibility,
            [cardId]: visible,
          }

          if (!visible) {
            return { cardVisibility: nextVisibility }
          }

          return {
            cardVisibility: nextVisibility,
            layouts: restoreLayoutsAcrossBreakpoints(
              state.layouts,
              cardId,
              nextVisibility,
            ),
          }
        }),

      toggleCardVisible: (cardId) =>
        set((state) => {
          const nextVisible = !state.cardVisibility[cardId]
          const nextVisibility = {
            ...state.cardVisibility,
            [cardId]: nextVisible,
          }

          if (!nextVisible) {
            return { cardVisibility: nextVisibility }
          }

          return {
            cardVisibility: nextVisibility,
            layouts: restoreLayoutsAcrossBreakpoints(
              state.layouts,
              cardId,
              nextVisibility,
            ),
          }
        }),

      showAllCards: (page) =>
        set((state) => {
          if (!page) {
            return {
              cardVisibility: { ...DEFAULT_CARD_VISIBILITY },
              layouts: resolveAllVisibleLayouts(state.layouts),
            }
          }
          const nextVisibility = { ...state.cardVisibility }
          PAGE_CARD_IDS[page].forEach((id) => {
            nextVisibility[id] = true
          })
          return {
            cardVisibility: nextVisibility,
            layouts: resolveAllVisibleLayouts(state.layouts),
          }
        }),

      setOpenWorldVisible: (worldId, visible) =>
        set((state) => ({
          openWorldVisibility: {
            ...state.openWorldVisibility,
            [worldId]: visible,
          },
        })),

      toggleOpenWorldVisible: (worldId) =>
        set((state) => ({
          openWorldVisibility: {
            ...state.openWorldVisibility,
            [worldId]: !state.openWorldVisibility[worldId],
          },
        })),

      moveOpenWorldOrder: (worldId, direction) =>
        set((state) => {
          const current = sanitizeOpenWorldOrder(state.openWorldOrder)
          const idx = current.indexOf(worldId)
          if (idx < 0) return state
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1
          if (targetIdx < 0 || targetIdx >= current.length) return state

          const next = [...current]
          const temp = next[idx]
          next[idx] = next[targetIdx]
          next[targetIdx] = temp

          return { openWorldOrder: next }
        }),

      setOpenWorldOrder: (nextOrder) =>
        set({
          openWorldOrder: sanitizeOpenWorldOrder(nextOrder),
        }),

      setOpenWorldShowEcology: (show) => set({ openWorldShowEcology: show }),

      showAllOpenWorlds: () =>
        set({
          openWorldVisibility: { ...DEFAULT_OPEN_WORLD_VISIBILITY },
        }),

      resetOpenWorldPrefs: () =>
        set({
          openWorldVisibility: { ...DEFAULT_OPEN_WORLD_VISIBILITY },
          openWorldOrder: [...DEFAULT_OPEN_WORLD_ORDER],
        }),

      setFissureTab: (tab) =>
        set((state) => {
          if (!state.fissurePrefs.visibleCategories.includes(tab)) {
            return state
          }
          return {
            fissurePrefs: {
              ...state.fissurePrefs,
              activeTab: tab,
            },
          }
        }),

      setFissureTier: (tier) =>
        set((state) => ({
          fissurePrefs: {
            ...state.fissurePrefs,
            selectedTier: tier,
          },
        })),

      setFissureMission: (mission) =>
        set((state) => ({
          fissurePrefs: {
            ...state.fissurePrefs,
            selectedMission: mission,
          },
        })),

      toggleFissureCategoryVisible: (category) =>
        set((state) => {
          const currentVisible = state.fissurePrefs.visibleCategories
          const isCurrentlyAllowed = currentVisible.includes(category)

          if (isCurrentlyAllowed && currentVisible.length <= 1) {
            return state
          }

          const nextVisible = isCurrentlyAllowed
            ? currentVisible.filter((c) => c !== category)
            : ALL_FISSURE_CATEGORIES.filter(
                (c) => c === category || currentVisible.includes(c),
              )

          const nextDefaultTab = nextVisible.includes(
            state.fissurePrefs.defaultTab,
          )
            ? state.fissurePrefs.defaultTab
            : nextVisible[0]

          const nextActiveTab = nextVisible.includes(
            state.fissurePrefs.activeTab,
          )
            ? state.fissurePrefs.activeTab
            : nextDefaultTab

          return {
            fissurePrefs: {
              ...state.fissurePrefs,
              visibleCategories: nextVisible,
              defaultTab: nextDefaultTab,
              activeTab: nextActiveTab,
            },
          }
        }),

      setFissureDefaultTab: (tab) =>
        set((state) => {
          const nextVisible = state.fissurePrefs.visibleCategories.includes(tab)
            ? state.fissurePrefs.visibleCategories
            : ALL_FISSURE_CATEGORIES.filter(
                (c) =>
                  c === tab ||
                  state.fissurePrefs.visibleCategories.includes(c),
              )

          return {
            fissurePrefs: {
              ...state.fissurePrefs,
              visibleCategories: nextVisible,
              defaultTab: tab,
              activeTab: tab,
            },
          }
        }),

      setFissureDefaultTier: (tier) =>
        set((state) => ({
          fissurePrefs: {
            ...state.fissurePrefs,
            defaultTier: tier,
            selectedTier: tier,
          },
        })),

      setFissureDefaultMission: (mission) =>
        set((state) => ({
          fissurePrefs: {
            ...state.fissurePrefs,
            defaultMission: mission,
            selectedMission: mission,
          },
        })),

      clearFissureRuntimeFilters: () =>
        set((state) => ({
          fissurePrefs: {
            ...state.fissurePrefs,
            selectedTier: 'ALL',
            selectedMission: 'ALL',
          },
        })),

      setFissureHighlightedMissions: (missions) =>
        set((state) => ({
          fissurePrefs: {
            ...state.fissurePrefs,
            highlightedMissions: sanitizeRewardNameList(missions),
          },
        })),

      toggleFissureHighlightedMission: (mission) =>
        set((state) => {
          const trimmed = mission.trim()
          if (!trimmed) return state
          const cur = state.fissurePrefs.highlightedMissions
          const next = cur.includes(trimmed)
            ? cur.filter((item) => item !== trimmed)
            : [...cur, trimmed]
          return {
            fissurePrefs: {
              ...state.fissurePrefs,
              highlightedMissions: sanitizeRewardNameList(next),
            },
          }
        }),

      resetFissureFilters: () =>
        set({
          fissurePrefs: {
            ...DEFAULT_FISSURE_PREFS,
            visibleCategories: [...DEFAULT_FISSURE_PREFS.visibleCategories],
            highlightedMissions: [],
          },
        }),

      setArbitrationUpcomingCount: (count) =>
        set({
          arbitrationUpcomingCount: sanitizeArbitrationUpcomingCount(count),
        }),

      addArbitrationFilterTarget: (rawDraft) =>
        set((state) => {
          const draft = normalizeArbitrationTargetDraft(rawDraft)
          if (!isValidArbitrationTarget(draft)) return state
          const sig = getArbitrationTargetSignature(draft)
          const existingIdx = state.arbitrationFilterTargets.findIndex(
            (t) => getArbitrationTargetSignature(t) === sig,
          )
          if (existingIdx !== -1) {
            const existing = state.arbitrationFilterTargets[existingIdx]
            if (existing.enabled) return state
            const next = [...state.arbitrationFilterTargets]
            next[existingIdx] = { ...existing, enabled: true }
            return { arbitrationFilterTargets: next }
          }
          if (
            state.arbitrationFilterTargets.length >=
            MAX_ARBITRATION_FILTER_TARGETS
          ) {
            return state
          }
          const id = `arbi-target-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          return {
            arbitrationFilterTargets: [
              ...state.arbitrationFilterTargets,
              {
                id,
                enabled: rawDraft.enabled ?? true,
                ...draft,
              },
            ],
          }
        }),

      toggleArbitrationFilterTarget: (id) =>
        set((state) => ({
          arbitrationFilterTargets: state.arbitrationFilterTargets.map((t) =>
            t.id === id ? { ...t, enabled: !t.enabled } : t,
          ),
        })),

      removeArbitrationFilterTarget: (id) =>
        set((state) => ({
          arbitrationFilterTargets: state.arbitrationFilterTargets.filter(
            (t) => t.id !== id,
          ),
        })),

      clearArbitrationFilterTargets: () =>
        set({ arbitrationFilterTargets: [] }),

      setArbitrationFilterTargets: (targets) =>
        set({
          arbitrationFilterTargets: sanitizeArbitrationFilterTargets(targets),
        }),

      setSortieShowLevelRange: (show) => set({ sortieShowLevelRange: show }),

      setIncursionsCheckEnabled: (enabled) =>
        set({ incursionsCheckEnabled: enabled }),

      setWatchedSyndicates: (tags) =>
        set({ watchedSyndicates: sanitizeWatchedSyndicates(tags) }),

      toggleWatchedSyndicate: (tag) =>
        set((state) => {
          const exists = state.watchedSyndicates.includes(tag)
          return {
            watchedSyndicates: exists
              ? state.watchedSyndicates.filter((t) => t !== tag)
              : [...state.watchedSyndicates, tag],
          }
        }),

      setVoidTraderAutoResizeHeight: (enabled) =>
        set((state) => ({
          voidTraderConfig: {
            ...state.voidTraderConfig,
            autoResizeHeight: enabled,
          },
        })),

      setVoidTraderHideCosmetics: (hide) =>
        set((state) => ({
          voidTraderConfig: {
            ...state.voidTraderConfig,
            hideCosmetics: hide,
          },
        })),

      updateVoidTraderConfig: (patch) =>
        set((state) => ({
          voidTraderConfig: sanitizeVoidTraderConfig({
            ...state.voidTraderConfig,
            ...patch,
          }),
        })),

      syncVoidTraderHeight: (isActive) =>
        set((state) => {
          if (!state.voidTraderConfig.autoResizeHeight) return state
          const targetH = sanitizeVoidTraderHeight(
            isActive
              ? state.voidTraderConfig.activeH
              : state.voidTraderConfig.awayH,
            isActive
              ? DEFAULT_VOID_TRADER_CONFIG.activeH
              : DEFAULT_VOID_TRADER_CONFIG.awayH,
            isActive ? VOID_TRADER_ACTIVE_MIN_H : VOID_TRADER_AWAY_MIN_H,
            isActive ? VOID_TRADER_ACTIVE_MAX_H : VOID_TRADER_AWAY_MAX_H,
          )

          let changed = false
          const nextLayouts: AllBreakpointLayouts = { ...state.layouts }

          ;(['lg', 'md'] as const).forEach((bp) => {
            const bpMap = state.layouts[bp]
            const vt = bpMap.voidTrader
            if (!vt || vt.w < 8 || vt.h === targetH) return

            changed = true
            const oldTop = vt.y
            const oldBottom = vt.y + vt.h
            const deltaH = targetH - vt.h
            const updatedMap = {
              ...bpMap,
              voidTrader: {
                ...vt,
                h: targetH,
              },
            }

            // 若向上收缩且同页同排存在较高并列卡（w=4 或 w=5 场景），限制下方卡片上移幅度以防重叠
            const vtPageIds = PAGE_CARD_IDS[getCardPage('voidTrader')]
            let effectiveShift = deltaH
            if (deltaH < 0) {
              let maxSiblingBottom = oldTop + targetH
              vtPageIds.forEach((cardId) => {
                if (cardId === 'voidTrader') return
                const sibling = bpMap[cardId]
                if (!sibling) return
                if (sibling.y < oldBottom && sibling.y + sibling.h > oldTop) {
                  maxSiblingBottom = Math.max(
                    maxSiblingBottom,
                    sibling.y + sibling.h,
                  )
                }
              })
              effectiveShift = Math.max(deltaH, maxSiblingBottom - oldBottom)
            }

            if (effectiveShift !== 0) {
              vtPageIds.forEach((cardId) => {
                if (cardId === 'voidTrader') return
                const item = bpMap[cardId]
                if (!item) return
                if (item.y >= oldBottom) {
                  updatedMap[cardId] = {
                    ...item,
                    y: Math.max(0, item.y + effectiveShift),
                  }
                }
              })
            }

            nextLayouts[bp] = updatedMap
          })

          if (!changed) return state
          return { layouts: nextLayouts }
        }),

      setCircuitSingleMode: (mode) =>
        set({
          circuitSingleMode: sanitizeTrackMode(mode),
        }),

      setCircuitAutoCollapseWhenDone: (enabled) =>
        set((state) => ({
          circuitConfig: {
            ...state.circuitConfig,
            autoCollapseWhenDone: enabled,
          },
        })),

      updateCircuitConfig: (patch) =>
        set((state) => ({
          circuitConfig: sanitizeCircuitConfig({
            ...state.circuitConfig,
            ...patch,
          }),
        })),

      syncCircuitHeight: (allDone) =>
        set((state) => {
          if (!state.circuitConfig.autoCollapseWhenDone) return state
          const targetH = sanitizeVoidTraderHeight(
            allDone
              ? state.circuitConfig.collapsedH
              : state.circuitConfig.expandedH,
            allDone
              ? DEFAULT_CIRCUIT_CONFIG.collapsedH
              : DEFAULT_CIRCUIT_CONFIG.expandedH,
            allDone ? CIRCUIT_COLLAPSED_MIN_H : CIRCUIT_EXPANDED_MIN_H,
            allDone ? CIRCUIT_COLLAPSED_MAX_H : CIRCUIT_EXPANDED_MAX_H,
          )

          let changed = false
          const nextLayouts: AllBreakpointLayouts = { ...state.layouts }

          ;(['lg', 'md'] as const).forEach((bp) => {
            const bpMap = state.layouts[bp]
            const circuit = bpMap.circuit
            if (!circuit || circuit.w < 8 || circuit.h === targetH) return

            changed = true
            const oldTop = circuit.y
            const oldBottom = circuit.y + circuit.h
            const deltaH = targetH - circuit.h
            const updatedMap = {
              ...bpMap,
              circuit: {
                ...circuit,
                h: targetH,
              },
            }

            const circuitPageIds = PAGE_CARD_IDS[getCardPage('circuit')]
            let effectiveShift = deltaH
            if (deltaH < 0) {
              let maxSiblingBottom = oldTop + targetH
              circuitPageIds.forEach((cardId) => {
                if (cardId === 'circuit') return
                const sibling = bpMap[cardId]
                if (!sibling) return
                if (sibling.y < oldBottom && sibling.y + sibling.h > oldTop) {
                  maxSiblingBottom = Math.max(
                    maxSiblingBottom,
                    sibling.y + sibling.h,
                  )
                }
              })
              effectiveShift = Math.min(
                0,
                Math.max(deltaH, maxSiblingBottom - oldBottom),
              )
            }

            if (effectiveShift !== 0) {
              circuitPageIds.forEach((cardId) => {
                if (cardId === 'circuit') return
                const item = bpMap[cardId]
                if (!item) return
                if (item.y >= oldBottom) {
                  updatedMap[cardId] = {
                    ...item,
                    y: Math.max(0, item.y + effectiveShift),
                  }
                }
              })
            }

            nextLayouts[bp] = updatedMap
          })

          if (!changed) return state
          return { layouts: nextLayouts }
        }),

      setArchimedeaAutoCollapseWhenDone: (enabled) =>
        set((state) => ({
          archimedeaConfig: {
            ...state.archimedeaConfig,
            autoCollapseWhenDone: enabled,
          },
        })),

      setArchimedeaShowModifierSummary: (show) =>
        set((state) => ({
          archimedeaConfig: {
            ...state.archimedeaConfig,
            showModifierSummary: show,
          },
        })),

      setCalendar1999ShowEmbeddedBounties: (show) =>
        set((state) => ({
          calendar1999Config: {
            ...state.calendar1999Config,
            showEmbeddedBounties: show,
          },
        })),

      setCalendar1999LayoutDirection: (dir) =>
        set((state) => ({
          calendar1999Config: {
            ...state.calendar1999Config,
            layoutDirection: dir === 'horizontal' ? 'horizontal' : 'vertical',
          },
        })),

      updateCalendar1999Config: (patch) =>
        set((state) => ({
          calendar1999Config: sanitizeCalendar1999Config({
            ...state.calendar1999Config,
            ...patch,
          }),
        })),

      syncCalendar1999Height: (showEmbeddedBounties) =>
        set((state) => {
          const targetH = sanitizeVoidTraderHeight(
            showEmbeddedBounties
              ? state.calendar1999Config.expandedH
              : state.calendar1999Config.compactH,
            showEmbeddedBounties
              ? DEFAULT_CALENDAR_1999_CONFIG.expandedH
              : DEFAULT_CALENDAR_1999_CONFIG.compactH,
            showEmbeddedBounties
              ? CALENDAR_1999_EXPANDED_MIN_H
              : CALENDAR_1999_COMPACT_MIN_H,
            showEmbeddedBounties
              ? CALENDAR_1999_EXPANDED_MAX_H
              : CALENDAR_1999_COMPACT_MAX_H,
          )

          let changed = false
          const nextLayouts: AllBreakpointLayouts = { ...state.layouts }

          ;(['lg', 'md'] as const).forEach((bp) => {
            const bpMap = state.layouts[bp]
            const cal = bpMap.calendar1999
            if (!cal || cal.w < 8 || cal.h === targetH) return

            changed = true
            const oldTop = cal.y
            const oldBottom = cal.y + cal.h
            const deltaH = targetH - cal.h
            const updatedMap = {
              ...bpMap,
              calendar1999: {
                ...cal,
                h: targetH,
              },
            }

            const pageIds = PAGE_CARD_IDS[getCardPage('calendar1999')]
            let effectiveShift = deltaH
            if (deltaH < 0) {
              let maxSiblingBottom = oldTop + targetH
              pageIds.forEach((cardId) => {
                if (cardId === 'calendar1999') return
                const sibling = bpMap[cardId]
                if (!sibling) return
                if (sibling.y < oldBottom && sibling.y + sibling.h > oldTop) {
                  maxSiblingBottom = Math.max(
                    maxSiblingBottom,
                    sibling.y + sibling.h,
                  )
                }
              })
              effectiveShift = Math.min(
                0,
                Math.max(deltaH, maxSiblingBottom - oldBottom),
              )
            }

            if (effectiveShift !== 0) {
              pageIds.forEach((cardId) => {
                if (cardId === 'calendar1999') return
                const item = bpMap[cardId]
                if (!item) return
                if (item.y >= oldBottom) {
                  updatedMap[cardId] = {
                    ...item,
                    y: Math.max(0, item.y + effectiveShift),
                  }
                }
              })
            }

            nextLayouts[bp] = updatedMap
          })

          if (!changed) return state
          return { layouts: nextLayouts }
        }),

      updateArchimedeaConfig: (patch) =>
        set((state) => ({
          archimedeaConfig: sanitizeArchimedeaConfig({
            ...state.archimedeaConfig,
            ...patch,
          }),
        })),

      syncArchimedeaHeight: (allDone) =>
        set((state) => {
          if (!state.archimedeaConfig.autoCollapseWhenDone) return state
          const targetH = sanitizeVoidTraderHeight(
            allDone
              ? state.archimedeaConfig.collapsedH
              : state.archimedeaConfig.expandedH,
            allDone
              ? DEFAULT_ARCHIMEDEA_CONFIG.collapsedH
              : DEFAULT_ARCHIMEDEA_CONFIG.expandedH,
            allDone ? ARCHIMEDEA_COLLAPSED_MIN_H : ARCHIMEDEA_EXPANDED_MIN_H,
            allDone ? ARCHIMEDEA_COLLAPSED_MAX_H : ARCHIMEDEA_EXPANDED_MAX_H,
          )

          let changed = false
          const nextLayouts: AllBreakpointLayouts = { ...state.layouts }

          ;(['lg', 'md'] as const).forEach((bp) => {
            const bpMap = state.layouts[bp]
            const arch = bpMap.archimedea
            if (!arch || arch.w < 8 || arch.h === targetH) return

            changed = true
            const oldTop = arch.y
            const oldBottom = arch.y + arch.h
            const deltaH = targetH - arch.h
            const updatedMap = {
              ...bpMap,
              archimedea: {
                ...arch,
                h: targetH,
              },
            }

            const archPageIds = PAGE_CARD_IDS[getCardPage('archimedea')]
            let effectiveShift = deltaH
            if (deltaH < 0) {
              let maxSiblingBottom = oldTop + targetH
              archPageIds.forEach((cardId) => {
                if (cardId === 'archimedea') return
                const sibling = bpMap[cardId]
                if (!sibling) return
                if (sibling.y < oldBottom && sibling.y + sibling.h > oldTop) {
                  maxSiblingBottom = Math.max(
                    maxSiblingBottom,
                    sibling.y + sibling.h,
                  )
                }
              })
              effectiveShift = Math.min(
                0,
                Math.max(deltaH, maxSiblingBottom - oldBottom),
              )
            }

            if (effectiveShift !== 0) {
              archPageIds.forEach((cardId) => {
                if (cardId === 'archimedea') return
                const item = bpMap[cardId]
                if (!item) return
                if (item.y >= oldBottom) {
                  updatedMap[cardId] = {
                    ...item,
                    y: Math.max(0, item.y + effectiveShift),
                  }
                }
              })
            }

            nextLayouts[bp] = updatedMap
          })

          if (!changed) return state
          return { layouts: nextLayouts }
        }),

      setAreaBountiesOrder: (nextOrder) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            order: sanitizeOrderList<AreaBountySubId>(
              nextOrder,
              DEFAULT_AREA_BOUNTIES_ORDER,
            ),
          },
        })),

      setAreaBountySubVisible: (subId, visible) =>
        set((state) => {
          const curHidden = state.areaBountiesConfig.hidden
          const isCurrentlyHidden = curHidden.includes(subId)
          if (visible && !isCurrentlyHidden) return state
          if (!visible && isCurrentlyHidden) return state

          if (!visible) {
            const remainingVisible =
              DEFAULT_AREA_BOUNTIES_ORDER.length - curHidden.length
            if (remainingVisible <= 1) return state
            return {
              areaBountiesConfig: {
                ...state.areaBountiesConfig,
                hidden: [...curHidden, subId],
              },
            }
          }

          return {
            areaBountiesConfig: {
              ...state.areaBountiesConfig,
              hidden: curHidden.filter((id) => id !== subId),
            },
          }
        }),

      setAreaBountiesShowChallenge: (show) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            showChallengeDetails: show,
          },
        })),

      setAreaBountiesRewardDisplayMode: (mode) =>
        set((state) => {
          const safeMode = sanitizeAreaRewardDisplayMode(mode, false)
          return {
            areaBountiesConfig: {
              ...state.areaBountiesConfig,
              rewardDisplayMode: safeMode,
              expandAllRewards: safeMode === 'all',
            },
          }
        }),

      setAreaBountiesExpandAllRewards: (expand) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            rewardDisplayMode: expand ? 'all' : 'default',
            expandAllRewards: expand,
          },
        })),

      setAreaBountiesShowRareRewards: (show) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            showRareRewards: show,
          },
        })),

      setAreaBountiesShowUncommonRewards: (show) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            showUncommonRewards: show,
          },
        })),

      setAreaBountiesShowCommonRewards: (show) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            showCommonRewards: show,
          },
        })),

      setAreaBountiesHighlightedMissions: (missions) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            highlightedMissions: sanitizeRewardNameList(missions),
          },
        })),

      updateAreaBountySubFilter: (subId, patch) =>
        set((state) => {
          const current =
            state.areaBountiesConfig.subFilters[subId] ??
            createDefaultAreaBountySubFilter()
          const merged = sanitizeAreaBountySubFilter({
            ...current,
            ...patch,
          })
          return {
            areaBountiesConfig: {
              ...state.areaBountiesConfig,
              subFilters: {
                ...state.areaBountiesConfig.subFilters,
                [subId]: merged,
              },
            },
          }
        }),

      resetAreaBountySubFilter: (subId) =>
        set((state) => ({
          areaBountiesConfig: {
            ...state.areaBountiesConfig,
            subFilters: {
              ...state.areaBountiesConfig.subFilters,
              [subId]: createDefaultAreaBountySubFilter(),
            },
          },
        })),

      setFornaxBountiesOrder: (nextOrder) =>
        set((state) => ({
          fornaxBountiesConfig: {
            ...state.fornaxBountiesConfig,
            order: sanitizeOrderList<FornaxBountySubId>(
              nextOrder,
              DEFAULT_FORNAX_BOUNTIES_ORDER,
            ),
          },
        })),

      setFornaxBountySubVisible: (subId, visible) =>
        set((state) => {
          const curHidden = state.fornaxBountiesConfig.hidden
          const isCurrentlyHidden = curHidden.includes(subId)
          if (visible && !isCurrentlyHidden) return state
          if (!visible && isCurrentlyHidden) return state

          if (!visible) {
            const remainingVisible =
              DEFAULT_FORNAX_BOUNTIES_ORDER.length - curHidden.length
            if (remainingVisible <= 1) return state
            return {
              fornaxBountiesConfig: {
                ...state.fornaxBountiesConfig,
                hidden: [...curHidden, subId],
              },
            }
          }

          return {
            fornaxBountiesConfig: {
              ...state.fornaxBountiesConfig,
              hidden: curHidden.filter((id) => id !== subId),
            },
          }
        }),

      setFornaxBountiesShowChallenge: (show) =>
        set((state) => ({
          fornaxBountiesConfig: {
            ...state.fornaxBountiesConfig,
            showChallengeDetails: show,
          },
        })),

      setFornaxBountiesRewardDisplayMode: (mode) =>
        set((state) => ({
          fornaxBountiesConfig: {
            ...state.fornaxBountiesConfig,
            rewardDisplayMode: sanitizeFornaxRewardDisplayMode(mode),
          },
        })),

      setFornaxBountiesHighlightedMissions: (missions) =>
        set((state) => ({
          fornaxBountiesConfig: {
            ...state.fornaxBountiesConfig,
            highlightedMissions: sanitizeRewardNameList(missions),
          },
        })),

      updateFornaxBountySubFilter: (subId, patch) =>
        set((state) => {
          const current =
            state.fornaxBountiesConfig.subFilters[subId] ??
            createDefaultFornaxBountySubFilter()
          const merged = sanitizeFornaxBountySubFilter({
            ...current,
            ...patch,
          })
          return {
            fornaxBountiesConfig: {
              ...state.fornaxBountiesConfig,
              subFilters: {
                ...state.fornaxBountiesConfig.subFilters,
                [subId]: merged,
              },
            },
          }
        }),

      resetFornaxBountySubFilter: (subId) =>
        set((state) => ({
          fornaxBountiesConfig: {
            ...state.fornaxBountiesConfig,
            subFilters: {
              ...state.fornaxBountiesConfig.subFilters,
              [subId]: createDefaultFornaxBountySubFilter(),
            },
          },
        })),

      setPlainBountiesOrder: (nextOrder) =>
        set((state) => ({
          plainBountiesConfig: {
            ...state.plainBountiesConfig,
            order: sanitizeOrderList<PlainBountySubId>(
              nextOrder,
              DEFAULT_PLAIN_BOUNTIES_ORDER,
            ),
          },
        })),

      setPlainBountySubVisible: (subId, visible) =>
        set((state) => {
          const curHidden = state.plainBountiesConfig.hidden
          const isCurrentlyHidden = curHidden.includes(subId)
          if (visible && !isCurrentlyHidden) return state
          if (!visible && isCurrentlyHidden) return state

          if (!visible) {
            const remainingVisible =
              DEFAULT_PLAIN_BOUNTIES_ORDER.length - curHidden.length
            if (remainingVisible <= 1) return state
            return {
              plainBountiesConfig: {
                ...state.plainBountiesConfig,
                hidden: [...curHidden, subId],
              },
            }
          }

          return {
            plainBountiesConfig: {
              ...state.plainBountiesConfig,
              hidden: curHidden.filter((id) => id !== subId),
            },
          }
        }),

      setPlainBountiesRewardDisplayMode: (mode) =>
        set((state) => {
          const safeMode = sanitizeAreaRewardDisplayMode(mode, false)
          return {
            plainBountiesConfig: {
              ...state.plainBountiesConfig,
              rewardDisplayMode: safeMode,
              expandAllRewards: safeMode === 'all',
            },
          }
        }),

      setPlainBountiesExpandAllRewards: (expand) =>
        set((state) => ({
          plainBountiesConfig: {
            ...state.plainBountiesConfig,
            rewardDisplayMode: expand ? 'all' : 'default',
            expandAllRewards: expand,
          },
        })),

      setPlainBountiesShowRareRewards: (show) =>
        set((state) => ({
          plainBountiesConfig: {
            ...state.plainBountiesConfig,
            showRareRewards: show,
          },
        })),

      setPlainBountiesShowUncommonRewards: (show) =>
        set((state) => ({
          plainBountiesConfig: {
            ...state.plainBountiesConfig,
            showUncommonRewards: show,
          },
        })),

      setPlainBountiesShowCommonRewards: (show) =>
        set((state) => ({
          plainBountiesConfig: {
            ...state.plainBountiesConfig,
            showCommonRewards: show,
          },
        })),

      setPlainBountiesHighlightedMissions: (missions) =>
        set((state) => ({
          plainBountiesConfig: {
            ...state.plainBountiesConfig,
            highlightedMissions: sanitizeRewardNameList(missions),
          },
        })),

      updatePlainBountySubFilter: (subId, patch) =>
        set((state) => {
          const current =
            state.plainBountiesConfig.subFilters[subId] ??
            createDefaultBountySubFilter()
          const merged = sanitizeAreaBountySubFilter({
            ...current,
            ...patch,
          })
          return {
            plainBountiesConfig: {
              ...state.plainBountiesConfig,
              subFilters: {
                ...state.plainBountiesConfig.subFilters,
                [subId]: merged,
              },
            },
          }
        }),

      resetPlainBountySubFilter: (subId) =>
        set((state) => ({
          plainBountiesConfig: {
            ...state.plainBountiesConfig,
            subFilters: {
              ...state.plainBountiesConfig.subFilters,
              [subId]: createDefaultBountySubFilter(),
            },
          },
        })),

      setArchimedeaOrder: (nextOrder) =>
        set((state) => ({
          archimedeaGroupConfig: {
            ...state.archimedeaGroupConfig,
            order: sanitizeOrderList<ArchimedeaSubId>(
              nextOrder,
              DEFAULT_ARCHIMEDEA_ORDER,
            ),
          },
        })),

      setArchimedeaSubVisible: (subId, visible) =>
        set((state) => {
          const curHidden = state.archimedeaGroupConfig.hidden
          const isCurrentlyHidden = curHidden.includes(subId)
          if (visible && !isCurrentlyHidden) return state
          if (!visible && isCurrentlyHidden) return state

          if (!visible) {
            const remainingVisible =
              DEFAULT_ARCHIMEDEA_ORDER.length - curHidden.length
            if (remainingVisible <= 1) return state
            return {
              archimedeaGroupConfig: {
                ...state.archimedeaGroupConfig,
                hidden: [...curHidden, subId],
              },
            }
          }

          return {
            archimedeaGroupConfig: {
              ...state.archimedeaGroupConfig,
              hidden: curHidden.filter((id) => id !== subId),
            },
          }
        }),

      setVendorWeaponsOrder: (nextOrder) =>
        set((state) => ({
          vendorWeaponsGroupConfig: {
            ...state.vendorWeaponsGroupConfig,
            order: sanitizeOrderList<VendorWeaponsSubId>(
              nextOrder,
              DEFAULT_VENDOR_WEAPONS_ORDER,
            ),
          },
        })),

      setVendorWeaponsSubVisible: (subId, visible) =>
        set((state) => {
          const curHidden = state.vendorWeaponsGroupConfig.hidden
          const isCurrentlyHidden = curHidden.includes(subId)
          if (visible && !isCurrentlyHidden) return state
          if (!visible && isCurrentlyHidden) return state

          if (!visible) {
            const remainingVisible =
              DEFAULT_VENDOR_WEAPONS_ORDER.length - curHidden.length
            if (remainingVisible <= 1) return state
            return {
              vendorWeaponsGroupConfig: {
                ...state.vendorWeaponsGroupConfig,
                hidden: [...curHidden, subId],
              },
            }
          }

          return {
            vendorWeaponsGroupConfig: {
              ...state.vendorWeaponsGroupConfig,
              hidden: curHidden.filter((id) => id !== subId),
            },
          }
        }),

      applyBuiltInScenePreset: (presetId) =>
        set((state) => ({
          layouts: buildBuiltInScenePresetLayouts(presetId, state.layouts),
          rowAlignPinnedH: {},
          activeScenePresetId: presetId,
          layoutResetRevision: state.layoutResetRevision + 1,
        })),

      saveScenePreset: (name) => {
        let created: ScenePreset | null = null
        set((state) => {
          if (state.scenePresets.length >= MAX_CUSTOM_SCENE_PRESETS) {
            return state
          }
          const trimmed = name.trim().slice(0, 24)
          const id = `scene-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
          created = {
            id,
            name: trimmed || `自定义场景 ${state.scenePresets.length + 1}`,
            layouts: sanitizeAllLayouts(state.layouts),
            hiddenCards: cardVisibilityToHiddenCards(state.cardVisibility),
            rowAlignPinnedH: sanitizeRowAlignPinnedH(state.rowAlignPinnedH),
            updatedAtMs: Date.now(),
          }
          return {
            scenePresets: [...state.scenePresets, created],
            activeScenePresetId: id,
          }
        })
        return created
      },

      applyScenePreset: (id) =>
        set((state) => {
          const target = state.scenePresets.find((p) => p.id === id)
          if (!target) return state
          return {
            layouts: sanitizeAllLayouts(target.layouts),
            cardVisibility: hiddenCardsToCardVisibility(target.hiddenCards),
            rowAlignPinnedH: sanitizeRowAlignPinnedH(target.rowAlignPinnedH),
            activeScenePresetId: target.id,
            layoutResetRevision: state.layoutResetRevision + 1,
          }
        }),

      overwriteScenePreset: (id) =>
        set((state) => {
          const exists = state.scenePresets.some((p) => p.id === id)
          if (!exists) return state
          const nextLayouts = sanitizeAllLayouts(state.layouts)
          const nextHidden = cardVisibilityToHiddenCards(state.cardVisibility)
          const nextPinned = sanitizeRowAlignPinnedH(state.rowAlignPinnedH)
          const nowMs = Date.now()
          return {
            scenePresets: state.scenePresets.map((p) =>
              p.id === id
                ? {
                    ...p,
                    layouts: nextLayouts,
                    hiddenCards: nextHidden,
                    rowAlignPinnedH: nextPinned,
                    updatedAtMs: nowMs,
                  }
                : p,
            ),
            activeScenePresetId: id,
          }
        }),

      deleteScenePreset: (id) =>
        set((state) => ({
          scenePresets: state.scenePresets.filter((p) => p.id !== id),
          activeScenePresetId:
            state.activeScenePresetId === id ? null : state.activeScenePresetId,
        })),

      importLayoutOnlySlice: (rawLayoutData, sourceSchemaVersion) =>
        set((state) => {
          const migrated = migrateLayoutSliceToLatest(
            rawLayoutData,
            sourceSchemaVersion,
          )
          return {
            ...migrated,
            directOfficialSource:
              typeof rawLayoutData.directOfficialSource === 'boolean'
                ? rawLayoutData.directOfficialSource
                : state.directOfficialSource,
            layoutResetRevision: state.layoutResetRevision + 1,
          }
        }),

      importThemeOnlySlice: (rawThemeData, mode = 'merge') => {
        let applied: ThemeOnlySlice = {
          themeMode: 'light',
          activePaletteId: DEFAULT_PALETTE_ID,
          customPalettes: [],
          paletteMood: DEFAULT_PALETTE_MOOD,
          surfaceTint: DEFAULT_SURFACE_TINT,
          semanticToneMode: null,
        }
        set((state) => {
          const incomingCustom = sanitizeCustomPalettes(
            rawThemeData.customPalettes,
          )
          let mergedCustom: CustomPalette[]
          if (mode === 'replace') {
            mergedCustom = incomingCustom
          } else {
            const byId = new Map<string, CustomPalette>()
            for (const existing of state.customPalettes) {
              byId.set(existing.id, existing)
            }
            for (const item of incomingCustom) {
              byId.set(item.id, item)
            }
            mergedCustom = Array.from(byId.values())
          }

          const candidateId =
            typeof rawThemeData.paletteId === 'string'
              ? rawThemeData.paletteId
              : rawThemeData.activePaletteId
          const paletteState = sanitizeActivePaletteState({
            activePaletteId: candidateId,
            customPalettes: mergedCustom,
          })

          const nextThemeMode =
            rawThemeData.themeMode !== undefined
              ? sanitizeThemeMode(rawThemeData.themeMode)
              : state.themeMode

          const nextPaletteMood =
            rawThemeData.paletteMood !== undefined
              ? sanitizePaletteMood(rawThemeData.paletteMood)
              : state.paletteMood
          const nextSurfaceTint =
            rawThemeData.surfaceTint !== undefined
              ? sanitizeSurfaceTint(rawThemeData.surfaceTint)
              : state.surfaceTint
          const nextSemanticToneMode =
            rawThemeData.semanticToneMode !== undefined
              ? sanitizeSemanticToneOverride(rawThemeData.semanticToneMode)
              : state.semanticToneMode

          applied = {
            themeMode: nextThemeMode,
            activePaletteId: paletteState.activePaletteId,
            customPalettes: paletteState.customPalettes,
            paletteMood: nextPaletteMood,
            surfaceTint: nextSurfaceTint,
            semanticToneMode: nextSemanticToneMode,
          }

          return {
            themeMode: applied.themeMode,
            activePaletteId: applied.activePaletteId,
            customPalettes: applied.customPalettes,
            paletteMood: applied.paletteMood,
            surfaceTint: applied.surfaceTint,
            semanticToneMode: applied.semanticToneMode,
            draftPaletteSeeds: null,
          }
        })
        return applied
      },

      resetPageLayoutToDefault: (page) =>
        set((state) => {
          const pageIds = PAGE_CARD_IDS[page]
          const freshDefaults = cloneDefaultLayouts()
          const nextLayouts: AllBreakpointLayouts = {
            lg: { ...state.layouts.lg },
            md: { ...state.layouts.md },
            sm: { ...state.layouts.sm },
            xs: { ...state.layouts.xs },
          }
          const nextPinned: Partial<Record<CardId, number>> = {
            ...state.rowAlignPinnedH,
          }
          const nextVisibility = { ...state.cardVisibility }

          pageIds.forEach((id) => {
            GRID_BREAKPOINT_KEYS.forEach((bp) => {
              nextLayouts[bp][id] = { ...freshDefaults[bp][id] }
            })
            delete nextPinned[id]
            nextVisibility[id] = true
          })

          return {
            layouts: nextLayouts,
            rowAlignPinnedH: nextPinned,
            cardVisibility: nextVisibility,
            activeScenePresetId: null,
            layoutResetRevision: state.layoutResetRevision + 1,
          }
        }),

      resetLayoutToDefault: () =>
        set((state) => ({
          layoutSchemaVersion: LAYOUT_SCHEMA_VERSION,
          layouts: cloneDefaultLayouts(),
          rowAlignPinnedH: {},
          cardVisibility: { ...DEFAULT_CARD_VISIBILITY },
          openWorldVisibility: { ...DEFAULT_OPEN_WORLD_VISIBILITY },
          openWorldOrder: [...DEFAULT_OPEN_WORLD_ORDER],
          areaBountiesConfig: cloneDefaultAreaBountiesConfig(),
          fornaxBountiesConfig: cloneDefaultFornaxBountiesConfig(),
          plainBountiesConfig: cloneDefaultPlainBountiesConfig(),
          archimedeaGroupConfig: cloneDefaultArchimedeaGroupConfig(),
          vendorWeaponsGroupConfig: cloneDefaultVendorWeaponsGroupConfig(),
          voidTraderConfig: cloneDefaultVoidTraderConfig(),
          circuitConfig: cloneDefaultCircuitConfig(),
          archimedeaConfig: cloneDefaultArchimedeaConfig(),
          calendar1999Config: cloneDefaultCalendar1999Config(),
          activeScenePresetId: 'default',
          layoutResetRevision: state.layoutResetRevision + 1,
        })),
    }),
    {
      name: LAYOUT_STORAGE_KEY,
      version: LAYOUT_SCHEMA_VERSION,
      storage: createJSONStorage(() => safeLocalStorage),
      /**
       * 布局版本迁移策略：
       * - v22 -> v23：无损增量迁移——仅补齐 showLeftToc: true，
       *   100% 保留全部 11 张卡片现有坐标与显隐、全部场景预设、业务偏好、多套 customPalettes 与提醒。
       * - v12..v21 -> v23：链式执行增量迁移，绝不重置整盘配置。
       * - v1..v11 -> v23：切入 6 列 32px 精细网格默认布局，同时无损保留用户所有非布局偏好。
       */
      migrate: (persistedState, persistedVersion) => {
        const raw =
          persistedState && typeof persistedState === 'object'
            ? (persistedState as Record<string, unknown>)
            : {}

        if (persistedVersion < LAYOUT_SCHEMA_VERSION) {
          const migratedLayoutSlice = migrateLayoutSliceToLatest(
            raw,
            persistedVersion,
          )
          return {
            ...raw,
            ...migratedLayoutSlice,
          }
        }

        return raw
      },
      partialize: (state): PersistedLayoutSlice => ({
        layoutSchemaVersion: state.layoutSchemaVersion,
        activePage: state.activePage,
        themeMode: state.themeMode,
        activePaletteId: state.activePaletteId,
        customPalettes: state.customPalettes,
        paletteMood: state.paletteMood,
        surfaceTint: state.surfaceTint,
        semanticToneMode: state.semanticToneMode,
        hideCardEditButtons: state.hideCardEditButtons,
        showLeftToc: state.showLeftToc,
        rowAlignMode: state.rowAlignMode,
        directOfficialSource: state.directOfficialSource,
        rowAlignPinnedH: state.rowAlignPinnedH,
        layouts: state.layouts,
        cardVisibility: state.cardVisibility,
        openWorldVisibility: state.openWorldVisibility,
        openWorldOrder: state.openWorldOrder,
        openWorldShowEcology: state.openWorldShowEcology,
        fissurePrefs: state.fissurePrefs,
        arbitrationUpcomingCount: state.arbitrationUpcomingCount,
        arbitrationFilterTargets: state.arbitrationFilterTargets,
        sortieShowLevelRange: state.sortieShowLevelRange,
        incursionsCheckEnabled: state.incursionsCheckEnabled,
        watchedSyndicates: state.watchedSyndicates,
        voidTraderConfig: state.voidTraderConfig,
        circuitConfig: state.circuitConfig,
        archimedeaConfig: state.archimedeaConfig,
        calendar1999Config: state.calendar1999Config,
        circuitSingleMode: state.circuitSingleMode,
        areaBountiesConfig: state.areaBountiesConfig,
        fornaxBountiesConfig: state.fornaxBountiesConfig,
        plainBountiesConfig: state.plainBountiesConfig,
        archimedeaGroupConfig: state.archimedeaGroupConfig,
        vendorWeaponsGroupConfig: state.vendorWeaponsGroupConfig,
        scenePresets: state.scenePresets,
        activeScenePresetId: state.activeScenePresetId,
      }),
      merge: (persistedState, currentState) => {
        const raw =
          persistedState && typeof persistedState === 'object'
            ? (persistedState as Partial<PersistedLayoutSlice> & {
                areaBountyPrefs?: unknown
                plainBountyPrefs?: unknown
                paletteId?: unknown
                customAccentHex?: unknown
              })
            : {}

        const canPreserveLayouts =
          raw.layoutSchemaVersion === LAYOUT_SCHEMA_VERSION
        const paletteState = sanitizeActivePaletteState(raw)
        const scenePresets = sanitizeScenePresets(
          raw.scenePresets,
          typeof raw.layoutSchemaVersion === 'number'
            ? raw.layoutSchemaVersion
            : LAYOUT_SCHEMA_VERSION,
        )

        return {
          ...currentState,
          layoutSchemaVersion: LAYOUT_SCHEMA_VERSION,
          activePage: sanitizeDashboardPageId(raw.activePage),
          themeMode: sanitizeThemeMode(raw.themeMode),
          activePaletteId: paletteState.activePaletteId,
          customPalettes: paletteState.customPalettes,
          paletteMood: sanitizePaletteMood(raw.paletteMood),
          surfaceTint: sanitizeSurfaceTint(raw.surfaceTint),
          semanticToneMode: sanitizeSemanticToneOverride(raw.semanticToneMode),
          hideCardEditButtons:
            typeof raw.hideCardEditButtons === 'boolean'
              ? raw.hideCardEditButtons
              : false,
          showLeftToc:
            typeof raw.showLeftToc === 'boolean' ? raw.showLeftToc : true,
          rowAlignMode:
            typeof raw.rowAlignMode === 'boolean' ? raw.rowAlignMode : true,
          directOfficialSource:
            typeof raw.directOfficialSource === 'boolean'
              ? raw.directOfficialSource
              : false,
          rowAlignPinnedH: sanitizeRowAlignPinnedH(raw.rowAlignPinnedH),
          layouts: canPreserveLayouts
            ? sanitizeAllLayouts(raw.layouts)
            : cloneDefaultLayouts(),
          cardVisibility: sanitizeCardVisibility(raw.cardVisibility),
          openWorldVisibility: sanitizeOpenWorldVisibility(
            raw.openWorldVisibility,
          ),
          openWorldOrder: sanitizeOpenWorldOrder(raw.openWorldOrder),
          openWorldShowEcology:
            typeof raw.openWorldShowEcology === 'boolean'
              ? raw.openWorldShowEcology
              : true,
          fissurePrefs: sanitizeFissurePrefs(raw.fissurePrefs),
          arbitrationUpcomingCount: sanitizeArbitrationUpcomingCount(
            raw.arbitrationUpcomingCount,
          ),
          arbitrationFilterTargets: sanitizeArbitrationFilterTargets(
            raw.arbitrationFilterTargets,
          ),
          sortieShowLevelRange:
            typeof raw.sortieShowLevelRange === 'boolean'
              ? raw.sortieShowLevelRange
              : true,
          incursionsCheckEnabled:
            typeof raw.incursionsCheckEnabled === 'boolean'
              ? raw.incursionsCheckEnabled
              : false,
          watchedSyndicates: sanitizeWatchedSyndicates(raw.watchedSyndicates),
          voidTraderConfig: sanitizeVoidTraderConfig(raw.voidTraderConfig),
          circuitConfig: sanitizeCircuitConfig(raw.circuitConfig),
          archimedeaConfig: sanitizeArchimedeaConfig(raw.archimedeaConfig),
          calendar1999Config: sanitizeCalendar1999Config(
            raw.calendar1999Config,
          ),
          circuitSingleMode: sanitizeTrackMode(raw.circuitSingleMode),
          areaBountiesConfig: sanitizeAreaBountiesConfig(
            raw.areaBountiesConfig,
            raw.areaBountyPrefs,
          ),
          fornaxBountiesConfig: sanitizeFornaxBountiesConfig(
            raw.fornaxBountiesConfig,
          ),
          plainBountiesConfig: sanitizePlainBountiesConfig(
            raw.plainBountiesConfig,
          ),
          archimedeaGroupConfig: sanitizeArchimedeaGroupConfig(
            raw.archimedeaGroupConfig,
          ),
          vendorWeaponsGroupConfig: sanitizeVendorWeaponsGroupConfig(
            raw.vendorWeaponsGroupConfig,
          ),
          scenePresets,
          activeScenePresetId: sanitizeActiveScenePresetId(
            raw.activeScenePresetId,
            scenePresets,
          ),
          // 强制每次页面刷新后默认回到锁定态、关闭抽屉态与无预览草稿态
          isEditMode: false,
          isSettingsOpen: false,
          layoutResetRevision: 0,
          draftPaletteSeeds: null,
          focusedCardRequest: null,
        }
      },
    },
  ),
)
