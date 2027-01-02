/**
 * 布局 Schema 历史无损增量迁移链（v12 → v32）
 *
 * 严格底线：
 * - 完整保留全部历史迁移规则，确保旧浏览器本地存档与旧版 MoonronaBackupV1 备份文件 100% 无损升级；
 * - v12..v28 历史步均在旧 6 列 × 32px 坐标系下独立执行；
 * - v28 → v31 在 12 列 × 32px 坐标系下使用 LEGACY_DEFAULT_LAYOUTS_V31 独立执行；
 * - v31 → v32 将全断点 y 与 h 精确 × 8 无损步进至 4px 精细网格并应用放宽后的 minH；
 * - 仅依赖 defaultLayouts.ts 的静态布局常量与清洗函数，与 Zustand Store 主体完全解耦。
 */

import {
  CARD_IDS,
  DEFAULT_LAYOUTS,
  GRID_BREAKPOINT_KEYS,
  GRID_COLS,
  GRID_MAX_Y,
  GRID_V31_TO_V32_SCALE,
  LAYOUT_SCHEMA_VERSION,
  PAGE_CARD_IDS,
  buildBuiltInScenePresetLayouts,
  cloneDefaultLayouts,
  sanitizeAllLayouts,
  sanitizeSingleLayoutItem,
  type AllBreakpointLayouts,
  type BreakpointLayoutMap,
  type CardId,
  type GridBreakpoint,
  type SavedCardLayout,
} from './defaultLayouts'

const LEGACY_VOID_TRADER_ACTIVE_H_V31 = 18
const LEGACY_ARCHIMEDEA_EXPANDED_H_V31 = 23

const LEGACY_GRID_COLS_V28: Record<GridBreakpoint, number> = {
  lg: 6,
  md: 6,
  sm: 2,
  xs: 1,
}

const LEGACY_6COL_LAYOUT_V28: BreakpointLayoutMap = {
  openWorlds: { i: 'openWorlds', x: 0, y: 0, w: 3, h: 20, minW: 2, maxW: 3, minH: 7 },
  fissures: { i: 'fissures', x: 3, y: 0, w: 3, h: 20, minW: 3, maxW: 6, minH: 7 },
  areaBounties: { i: 'areaBounties', x: 0, y: 20, w: 6, h: 27, minW: 2, maxW: 6, minH: 7 },
  fornaxBounties: { i: 'fornaxBounties', x: 0, y: 156, w: 6, h: 20, minW: 2, maxW: 6, minH: 7 },
  plainBounties: { i: 'plainBounties', x: 0, y: 47, w: 6, h: 26, minW: 2, maxW: 6, minH: 7 },
  archimedea: { i: 'archimedea', x: 0, y: 73, w: 6, h: 23, minW: 2, maxW: 6, minH: 4 },
  circuit: { i: 'circuit', x: 0, y: 96, w: 3, h: 14, minW: 1, maxW: 6, minH: 4 },
  arbitration: { i: 'arbitration', x: 3, y: 96, w: 3, h: 14, minW: 2, maxW: 3, minH: 4 },
  voidTrader: { i: 'voidTrader', x: 0, y: 110, w: 6, h: 18, minW: 2, maxW: 6, minH: 4 },
  vendorWeapons: { i: 'vendorWeapons', x: 0, y: 128, w: 3, h: 15, minW: 2, maxW: 6, minH: 7 },
  archonHunt: { i: 'archonHunt', x: 0, y: 143, w: 2, h: 13, minW: 2, maxW: 6, minH: 4 },
  sortie: { i: 'sortie', x: 2, y: 143, w: 2, h: 13, minW: 2, maxW: 3, minH: 7 },
  incursions: { i: 'incursions', x: 4, y: 143, w: 2, h: 13, minW: 2, maxW: 3, minH: 7 },
  alerts: { i: 'alerts', x: 0, y: 176, w: 2, h: 15, minW: 2, maxW: 3, minH: 4 },
  invasions: { i: 'invasions', x: 2, y: 176, w: 4, h: 15, minW: 2, maxW: 6, minH: 6 },
  syndicates: { i: 'syndicates', x: 0, y: 191, w: 2, h: 15, minW: 2, maxW: 3, minH: 6 },
  nightwave: { i: 'nightwave', x: 0, y: 206, w: 6, h: 15, minW: 2, maxW: 6, minH: 6 },
  steelPath: { i: 'steelPath', x: 0, y: 221, w: 3, h: 9, minW: 2, maxW: 6, minH: 5 },
  calendar1999: { i: 'calendar1999', x: 0, y: 230, w: 6, h: 17, minW: 2, maxW: 6, minH: 6 },
  clanInitiative: { i: 'clanInitiative', x: 0, y: 247, w: 6, h: 8, minW: 2, maxW: 6, minH: 5 },
}

const LEGACY_SM_LAYOUT_V28: BreakpointLayoutMap = {
  openWorlds: { i: 'openWorlds', x: 0, y: 0, w: 2, h: 20, minW: 1, maxW: 2, minH: 7 },
  fissures: { i: 'fissures', x: 0, y: 20, w: 2, h: 20, minW: 2, maxW: 2, minH: 7 },
  areaBounties: { i: 'areaBounties', x: 0, y: 40, w: 2, h: 27, minW: 1, maxW: 2, minH: 7 },
  fornaxBounties: { i: 'fornaxBounties', x: 0, y: 199, w: 2, h: 20, minW: 1, maxW: 2, minH: 7 },
  plainBounties: { i: 'plainBounties', x: 0, y: 67, w: 2, h: 26, minW: 1, maxW: 2, minH: 7 },
  archimedea: { i: 'archimedea', x: 0, y: 93, w: 2, h: 23, minW: 1, maxW: 2, minH: 4 },
  circuit: { i: 'circuit', x: 0, y: 116, w: 2, h: 14, minW: 1, maxW: 2, minH: 4 },
  arbitration: { i: 'arbitration', x: 0, y: 130, w: 2, h: 14, minW: 1, maxW: 2, minH: 4 },
  voidTrader: { i: 'voidTrader', x: 0, y: 144, w: 2, h: 16, minW: 1, maxW: 2, minH: 4 },
  vendorWeapons: { i: 'vendorWeapons', x: 0, y: 160, w: 2, h: 15, minW: 1, maxW: 2, minH: 7 },
  archonHunt: { i: 'archonHunt', x: 0, y: 175, w: 1, h: 13, minW: 1, maxW: 2, minH: 4 },
  sortie: { i: 'sortie', x: 1, y: 175, w: 1, h: 13, minW: 1, maxW: 2, minH: 7 },
  incursions: { i: 'incursions', x: 0, y: 188, w: 2, h: 11, minW: 1, maxW: 2, minH: 7 },
  alerts: { i: 'alerts', x: 0, y: 219, w: 1, h: 15, minW: 1, maxW: 2, minH: 4 },
  invasions: { i: 'invasions', x: 0, y: 234, w: 2, h: 15, minW: 1, maxW: 2, minH: 6 },
  syndicates: { i: 'syndicates', x: 1, y: 219, w: 1, h: 15, minW: 1, maxW: 2, minH: 6 },
  nightwave: { i: 'nightwave', x: 0, y: 249, w: 2, h: 15, minW: 1, maxW: 2, minH: 6 },
  steelPath: { i: 'steelPath', x: 0, y: 264, w: 2, h: 9, minW: 1, maxW: 2, minH: 5 },
  calendar1999: { i: 'calendar1999', x: 0, y: 273, w: 2, h: 17, minW: 1, maxW: 2, minH: 6 },
  clanInitiative: { i: 'clanInitiative', x: 0, y: 290, w: 2, h: 8, minW: 1, maxW: 2, minH: 5 },
}

const LEGACY_XS_LAYOUT_V28: BreakpointLayoutMap = {
  openWorlds: { i: 'openWorlds', x: 0, y: 0, w: 1, h: 20, minW: 1, maxW: 1, minH: 7 },
  fissures: { i: 'fissures', x: 0, y: 20, w: 1, h: 20, minW: 1, maxW: 1, minH: 7 },
  areaBounties: { i: 'areaBounties', x: 0, y: 40, w: 1, h: 27, minW: 1, maxW: 1, minH: 7 },
  fornaxBounties: { i: 'fornaxBounties', x: 0, y: 214, w: 1, h: 20, minW: 1, maxW: 1, minH: 7 },
  plainBounties: { i: 'plainBounties', x: 0, y: 67, w: 1, h: 26, minW: 1, maxW: 1, minH: 7 },
  archimedea: { i: 'archimedea', x: 0, y: 93, w: 1, h: 23, minW: 1, maxW: 1, minH: 4 },
  circuit: { i: 'circuit', x: 0, y: 116, w: 1, h: 14, minW: 1, maxW: 1, minH: 4 },
  arbitration: { i: 'arbitration', x: 0, y: 130, w: 1, h: 14, minW: 1, maxW: 1, minH: 4 },
  voidTrader: { i: 'voidTrader', x: 0, y: 144, w: 1, h: 16, minW: 1, maxW: 1, minH: 4 },
  vendorWeapons: { i: 'vendorWeapons', x: 0, y: 160, w: 1, h: 15, minW: 1, maxW: 1, minH: 7 },
  archonHunt: { i: 'archonHunt', x: 0, y: 175, w: 1, h: 13, minW: 1, maxW: 1, minH: 4 },
  sortie: { i: 'sortie', x: 0, y: 188, w: 1, h: 13, minW: 1, maxW: 1, minH: 7 },
  incursions: { i: 'incursions', x: 0, y: 201, w: 1, h: 13, minW: 1, maxW: 1, minH: 7 },
  alerts: { i: 'alerts', x: 0, y: 234, w: 1, h: 15, minW: 1, maxW: 1, minH: 4 },
  invasions: { i: 'invasions', x: 0, y: 249, w: 1, h: 15, minW: 1, maxW: 1, minH: 6 },
  syndicates: { i: 'syndicates', x: 0, y: 264, w: 1, h: 15, minW: 1, maxW: 1, minH: 6 },
  nightwave: { i: 'nightwave', x: 0, y: 279, w: 1, h: 15, minW: 1, maxW: 1, minH: 6 },
  steelPath: { i: 'steelPath', x: 0, y: 294, w: 1, h: 9, minW: 1, maxW: 1, minH: 5 },
  calendar1999: { i: 'calendar1999', x: 0, y: 303, w: 1, h: 17, minW: 1, maxW: 1, minH: 6 },
  clanInitiative: { i: 'clanInitiative', x: 0, y: 320, w: 1, h: 8, minW: 1, maxW: 1, minH: 5 },
}

const LEGACY_DEFAULT_LAYOUTS_V28: AllBreakpointLayouts = {
  lg: LEGACY_6COL_LAYOUT_V28,
  md: LEGACY_6COL_LAYOUT_V28,
  sm: LEGACY_SM_LAYOUT_V28,
  xs: LEGACY_XS_LAYOUT_V28,
}

const LEGACY_12COL_LAYOUT_V31: BreakpointLayoutMap = {
  openWorlds: { i: 'openWorlds', x: 0, y: 0, w: 6, h: 21, minW: 4, maxW: 6, minH: 7 },
  fissures: { i: 'fissures', x: 6, y: 0, w: 6, h: 21, minW: 6, maxW: 12, minH: 7 },
  areaBounties: { i: 'areaBounties', x: 0, y: 21, w: 12, h: 27, minW: 4, maxW: 12, minH: 7 },
  fornaxBounties: { i: 'fornaxBounties', x: 0, y: 48, w: 12, h: 20, minW: 4, maxW: 12, minH: 7 },
  plainBounties: { i: 'plainBounties', x: 0, y: 68, w: 12, h: 26, minW: 4, maxW: 12, minH: 7 },
  archimedea: { i: 'archimedea', x: 0, y: 94, w: 12, h: 23, minW: 4, maxW: 12, minH: 4 },
  circuit: { i: 'circuit', x: 0, y: 117, w: 6, h: 15, minW: 2, maxW: 12, minH: 4 },
  arbitration: { i: 'arbitration', x: 6, y: 117, w: 3, h: 15, minW: 3, maxW: 6, minH: 4 },
  incursions: { i: 'incursions', x: 9, y: 117, w: 3, h: 15, minW: 3, maxW: 6, minH: 7 },
  voidTrader: { i: 'voidTrader', x: 0, y: 132, w: 12, h: 18, minW: 4, maxW: 12, minH: 4 },
  vendorWeapons: { i: 'vendorWeapons', x: 0, y: 150, w: 6, h: 15, minW: 4, maxW: 12, minH: 7 },
  archonHunt: { i: 'archonHunt', x: 6, y: 150, w: 3, h: 15, minW: 3, maxW: 12, minH: 4 },
  sortie: { i: 'sortie', x: 9, y: 150, w: 3, h: 15, minW: 3, maxW: 6, minH: 7 },
  alerts: { i: 'alerts', x: 0, y: 165, w: 3, h: 15, minW: 3, maxW: 6, minH: 4 },
  invasions: { i: 'invasions', x: 3, y: 165, w: 6, h: 15, minW: 4, maxW: 12, minH: 6 },
  syndicates: { i: 'syndicates', x: 9, y: 165, w: 3, h: 15, minW: 3, maxW: 6, minH: 6 },
  nightwave: { i: 'nightwave', x: 0, y: 180, w: 12, h: 15, minW: 4, maxW: 12, minH: 6 },
  steelPath: { i: 'steelPath', x: 0, y: 195, w: 6, h: 9, minW: 3, maxW: 12, minH: 5 },
  calendar1999: { i: 'calendar1999', x: 0, y: 204, w: 12, h: 17, minW: 4, maxW: 12, minH: 6 },
  clanInitiative: { i: 'clanInitiative', x: 0, y: 221, w: 12, h: 8, minW: 4, maxW: 12, minH: 5 },
}

const LEGACY_SM_LAYOUT_V31: BreakpointLayoutMap = {
  openWorlds: { i: 'openWorlds', x: 0, y: 0, w: 2, h: 21, minW: 1, maxW: 2, minH: 7 },
  fissures: { i: 'fissures', x: 0, y: 21, w: 2, h: 21, minW: 2, maxW: 2, minH: 7 },
  areaBounties: { i: 'areaBounties', x: 0, y: 42, w: 2, h: 27, minW: 1, maxW: 2, minH: 7 },
  fornaxBounties: { i: 'fornaxBounties', x: 0, y: 69, w: 2, h: 20, minW: 1, maxW: 2, minH: 7 },
  plainBounties: { i: 'plainBounties', x: 0, y: 89, w: 2, h: 26, minW: 1, maxW: 2, minH: 7 },
  archimedea: { i: 'archimedea', x: 0, y: 115, w: 2, h: 23, minW: 1, maxW: 2, minH: 4 },
  circuit: { i: 'circuit', x: 0, y: 138, w: 2, h: 15, minW: 1, maxW: 2, minH: 4 },
  arbitration: { i: 'arbitration', x: 0, y: 153, w: 1, h: 15, minW: 1, maxW: 2, minH: 4 },
  incursions: { i: 'incursions', x: 1, y: 153, w: 1, h: 15, minW: 1, maxW: 2, minH: 7 },
  voidTrader: { i: 'voidTrader', x: 0, y: 168, w: 2, h: 16, minW: 1, maxW: 2, minH: 4 },
  vendorWeapons: { i: 'vendorWeapons', x: 0, y: 184, w: 2, h: 15, minW: 1, maxW: 2, minH: 7 },
  archonHunt: { i: 'archonHunt', x: 0, y: 199, w: 1, h: 15, minW: 1, maxW: 2, minH: 4 },
  sortie: { i: 'sortie', x: 1, y: 199, w: 1, h: 15, minW: 1, maxW: 2, minH: 7 },
  alerts: { i: 'alerts', x: 0, y: 214, w: 1, h: 15, minW: 1, maxW: 2, minH: 4 },
  invasions: { i: 'invasions', x: 0, y: 229, w: 2, h: 15, minW: 1, maxW: 2, minH: 6 },
  syndicates: { i: 'syndicates', x: 1, y: 214, w: 1, h: 15, minW: 1, maxW: 2, minH: 6 },
  nightwave: { i: 'nightwave', x: 0, y: 244, w: 2, h: 15, minW: 1, maxW: 2, minH: 6 },
  steelPath: { i: 'steelPath', x: 0, y: 259, w: 2, h: 9, minW: 1, maxW: 2, minH: 5 },
  calendar1999: { i: 'calendar1999', x: 0, y: 268, w: 2, h: 17, minW: 1, maxW: 2, minH: 6 },
  clanInitiative: { i: 'clanInitiative', x: 0, y: 285, w: 2, h: 8, minW: 1, maxW: 2, minH: 5 },
}

const LEGACY_XS_LAYOUT_V31: BreakpointLayoutMap = {
  openWorlds: { i: 'openWorlds', x: 0, y: 0, w: 1, h: 21, minW: 1, maxW: 1, minH: 7 },
  fissures: { i: 'fissures', x: 0, y: 21, w: 1, h: 21, minW: 1, maxW: 1, minH: 7 },
  areaBounties: { i: 'areaBounties', x: 0, y: 42, w: 1, h: 27, minW: 1, maxW: 1, minH: 7 },
  fornaxBounties: { i: 'fornaxBounties', x: 0, y: 69, w: 1, h: 20, minW: 1, maxW: 1, minH: 7 },
  plainBounties: { i: 'plainBounties', x: 0, y: 89, w: 1, h: 26, minW: 1, maxW: 1, minH: 7 },
  archimedea: { i: 'archimedea', x: 0, y: 115, w: 1, h: 23, minW: 1, maxW: 1, minH: 4 },
  circuit: { i: 'circuit', x: 0, y: 138, w: 1, h: 15, minW: 1, maxW: 1, minH: 4 },
  arbitration: { i: 'arbitration', x: 0, y: 153, w: 1, h: 15, minW: 1, maxW: 1, minH: 4 },
  incursions: { i: 'incursions', x: 0, y: 168, w: 1, h: 15, minW: 1, maxW: 1, minH: 7 },
  voidTrader: { i: 'voidTrader', x: 0, y: 183, w: 1, h: 16, minW: 1, maxW: 1, minH: 4 },
  vendorWeapons: { i: 'vendorWeapons', x: 0, y: 199, w: 1, h: 15, minW: 1, maxW: 1, minH: 7 },
  archonHunt: { i: 'archonHunt', x: 0, y: 214, w: 1, h: 15, minW: 1, maxW: 1, minH: 4 },
  sortie: { i: 'sortie', x: 0, y: 229, w: 1, h: 15, minW: 1, maxW: 1, minH: 7 },
  alerts: { i: 'alerts', x: 0, y: 244, w: 1, h: 15, minW: 1, maxW: 1, minH: 4 },
  invasions: { i: 'invasions', x: 0, y: 259, w: 1, h: 15, minW: 1, maxW: 1, minH: 6 },
  syndicates: { i: 'syndicates', x: 0, y: 274, w: 1, h: 15, minW: 1, maxW: 1, minH: 6 },
  nightwave: { i: 'nightwave', x: 0, y: 289, w: 1, h: 15, minW: 1, maxW: 1, minH: 6 },
  steelPath: { i: 'steelPath', x: 0, y: 304, w: 1, h: 9, minW: 1, maxW: 1, minH: 5 },
  calendar1999: { i: 'calendar1999', x: 0, y: 313, w: 1, h: 17, minW: 1, maxW: 1, minH: 6 },
  clanInitiative: { i: 'clanInitiative', x: 0, y: 330, w: 1, h: 8, minW: 1, maxW: 1, minH: 5 },
}

const LEGACY_DEFAULT_LAYOUTS_V31: AllBreakpointLayouts = {
  lg: LEGACY_12COL_LAYOUT_V31,
  md: LEGACY_12COL_LAYOUT_V31,
  sm: LEGACY_SM_LAYOUT_V31,
  xs: LEGACY_XS_LAYOUT_V31,
}

/** 在旧 12 列 × 32px 坐标系内清洗历史存档（供 v28..v31 历史迁移与 v31→v32 入口专用） */
function sanitizeLegacyV31Layouts(raw: unknown): AllBreakpointLayouts {
  const fresh: AllBreakpointLayouts = {
    lg: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.lg),
    md: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.md),
    sm: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.sm),
    xs: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.xs),
  }
  if (!raw || typeof raw !== 'object') return fresh

  const record = raw as Partial<
    Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
  >

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpRaw = record[bp]
    const cols = GRID_COLS[bp]
    if (!bpRaw || typeof bpRaw !== 'object') return

    const existingCardIds: CardId[] = []
    const missingCardIds: CardId[] = []

    CARD_IDS.forEach((cardId) => {
      if (bpRaw[cardId] && typeof bpRaw[cardId] === 'object') {
        existingCardIds.push(cardId)
        fresh[bp][cardId] = sanitizeSingleLayoutItem(
          bpRaw[cardId],
          LEGACY_DEFAULT_LAYOUTS_V31[bp][cardId],
          cols,
          1200,
        )
      } else {
        missingCardIds.push(cardId)
        fresh[bp][cardId] = { ...LEGACY_DEFAULT_LAYOUTS_V31[bp][cardId] }
      }
    })

    if (existingCardIds.length > 0 && missingCardIds.length > 0) {
      const existingPlaced = existingCardIds.map((id) => fresh[bp][id])
      const existingMaxBottomY = existingPlaced.reduce(
        (maxY, p) => Math.max(maxY, p.y + p.h),
        0,
      )
      const minMissingDefaultY = missingCardIds.reduce(
        (minY, id) => Math.min(minY, LEGACY_DEFAULT_LAYOUTS_V31[bp][id].y),
        Number.POSITIVE_INFINITY,
      )

      for (const missingId of missingCardIds) {
        const defaultItem = LEGACY_DEFAULT_LAYOUTS_V31[bp][missingId]
        const relativeY = defaultItem.y - minMissingDefaultY
        fresh[bp][missingId] = {
          ...defaultItem,
          y: Math.min(1200, existingMaxBottomY + relativeY),
        }
      }
    }
  })

  return fresh
}

function cloneLegacyBreakpointMap(map: BreakpointLayoutMap): BreakpointLayoutMap {
  return {
    openWorlds: { ...map.openWorlds },
    fissures: { ...map.fissures },
    areaBounties: { ...map.areaBounties },
    fornaxBounties: { ...map.fornaxBounties },
    plainBounties: { ...map.plainBounties },
    archimedea: { ...map.archimedea },
    arbitration: { ...map.arbitration },
    alerts: { ...map.alerts },
    invasions: { ...map.invasions },
    sortie: { ...map.sortie },
    incursions: { ...map.incursions },
    syndicates: { ...map.syndicates },
    nightwave: { ...map.nightwave },
    steelPath: { ...map.steelPath },
    calendar1999: { ...map.calendar1999 },
    clanInitiative: { ...map.clanInitiative },
    voidTrader: { ...map.voidTrader },
    vendorWeapons: { ...map.vendorWeapons },
    circuit: { ...map.circuit },
    archonHunt: { ...map.archonHunt },
  }
}

/** 在旧 6 列坐标系内清洗历史存档（供 v12..v28 历史迁移函数专用，避免提前按 12 列裁剪） */
function sanitizeLegacy6ColLayouts(raw: unknown): AllBreakpointLayouts {
  const fresh: AllBreakpointLayouts = {
    lg: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V28.lg),
    md: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V28.md),
    sm: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V28.sm),
    xs: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V28.xs),
  }
  if (!raw || typeof raw !== 'object') return fresh

  const record = raw as Partial<
    Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
  >

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpRaw = record[bp]
    const cols = LEGACY_GRID_COLS_V28[bp]
    if (!bpRaw || typeof bpRaw !== 'object') return

    const existingCardIds: CardId[] = []
    const missingCardIds: CardId[] = []

    CARD_IDS.forEach((cardId) => {
      if (bpRaw[cardId] && typeof bpRaw[cardId] === 'object') {
        existingCardIds.push(cardId)
        fresh[bp][cardId] = sanitizeSingleLayoutItem(
          bpRaw[cardId],
          LEGACY_DEFAULT_LAYOUTS_V28[bp][cardId],
          cols,
          1200,
        )
      } else {
        missingCardIds.push(cardId)
        fresh[bp][cardId] = { ...LEGACY_DEFAULT_LAYOUTS_V28[bp][cardId] }
      }
    })

    if (existingCardIds.length > 0 && missingCardIds.length > 0) {
      const existingPlaced = existingCardIds.map((id) => fresh[bp][id])
      const existingMaxBottomY = existingPlaced.reduce(
        (maxY, p) => Math.max(maxY, p.y + p.h),
        0,
      )
      const minMissingDefaultY = missingCardIds.reduce(
        (minY, id) => Math.min(minY, LEGACY_DEFAULT_LAYOUTS_V28[bp][id].y),
        Number.POSITIVE_INFINITY,
      )

      for (const missingId of missingCardIds) {
        const defaultItem = LEGACY_DEFAULT_LAYOUTS_V28[bp][missingId]
        const relativeY = defaultItem.y - minMissingDefaultY
        fresh[bp][missingId] = {
          ...defaultItem,
          y: Math.min(1200, existingMaxBottomY + relativeY),
        }
      }
    }
  })

  return fresh
}

function resolveAntiOverlapOrder(
  bpMap: BreakpointLayoutMap,
  priorityIds: readonly CardId[] = [],
  maxY: number = 1200,
): BreakpointLayoutMap {
  const prioritySet = new Set<CardId>(priorityIds)
  const ordered = CARD_IDS.map((id) => bpMap[id]).sort((a, b) => {
    if (a.y !== b.y) return a.y - b.y
    const aPrio = prioritySet.has(a.i) ? 0 : 1
    const bPrio = prioritySet.has(b.i) ? 0 : 1
    if (aPrio !== bPrio) return aPrio - bPrio
    return a.x - b.x
  })

  const nextMap = { ...bpMap }
  const placed: SavedCardLayout[] = []
  for (const item of ordered) {
    const adjusted = { ...item }
    let guard = 0
    while (placed.some((p) => layoutRectsOverlap(adjusted, p)) && guard < 100) {
      let nextY = adjusted.y + 1
      for (const p of placed) {
        if (layoutRectsOverlap(adjusted, p)) {
          nextY = Math.max(nextY, p.y + p.h)
        }
      }
      adjusted.y = Math.min(maxY, nextY)
      guard += 1
    }
    placed.push(adjusted)
    nextMap[adjusted.i] = adjusted
  }

  return nextMap
}

export const LEGACY_ARCHIMEDEA_EXPANDED_H_V20 = 29
export const LEGACY_AREA_BOUNTIES_H_V23 = 26
export const LEGACY_AREA_BOUNTIES_H_V24 = 28
export const LEGACY_PLAIN_BOUNTIES_H_V24 = 25
export const LEGACY_CIRCUIT_EXPANDED_H_V27 = 12
export const LEGACY_CIRCUIT_EXPANDED_H_V29 = 14

const LEGACY_TOP_ROW_H_V29 = 20
const TOP_ROW_TARGET_H_V30 = 21
const LEGACY_ROW5_H_V29 = 14
const ROW5_TARGET_H_V30 = 15

const TOP_ROW_TARGET_H_V13 = 20
const BOUNTY_TARGET_H_V14 = 24
const BOUNTY_TARGET_H_V15 = 38

const UPPER_CARD_IDS_V19: readonly CardId[] = [
  'openWorlds',
  'fissures',
  'areaBounties',
  'plainBounties',
  'archimedea',
]

const LEGACY_TALL_BOUNTY_THRESHOLD_V19 = 34

function layoutRectsOverlap(a: SavedCardLayout, b: SavedCardLayout): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  )
}

/**
 * v12 -> v13 无损增量布局迁移：
 * 仅对 lg / md 断点下位于顶部第一排（y === 0）且高度低于 20 的 openWorlds / fissures 提升至 h = 20，
 * 并将位于它们正下方的其他卡片按增量差值 deltaH 统一向下顺移 y，绝不重置整盘布局。
 */
export function migrateLayoutsV12ToV13(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const ow = bpMap.openWorlds
    const fis = bpMap.fissures

    const upgradedTops: Array<{
      id: CardId
      x: number
      w: number
      oldBottom: number
      deltaH: number
    }> = []

    if (ow && ow.y === 0 && ow.h < TOP_ROW_TARGET_H_V13) {
      const deltaH = TOP_ROW_TARGET_H_V13 - ow.h
      upgradedTops.push({
        id: 'openWorlds',
        x: ow.x,
        w: ow.w,
        oldBottom: ow.y + ow.h,
        deltaH,
      })
      bpMap.openWorlds = { ...ow, h: TOP_ROW_TARGET_H_V13 }
    }

    if (fis && fis.y === 0 && fis.h < TOP_ROW_TARGET_H_V13) {
      const deltaH = TOP_ROW_TARGET_H_V13 - fis.h
      upgradedTops.push({
        id: 'fissures',
        x: fis.x,
        w: fis.w,
        oldBottom: fis.y + fis.h,
        deltaH,
      })
      bpMap.fissures = { ...fis, h: TOP_ROW_TARGET_H_V13 }
    }

    if (upgradedTops.length > 0) {
      const minOldBottom = Math.min(...upgradedTops.map((t) => t.oldBottom))
      const maxDeltaH = Math.max(...upgradedTops.map((t) => t.deltaH))
      const upgradedIds = new Set<CardId>(upgradedTops.map((t) => t.id))

      CARD_IDS.forEach((cardId) => {
        if (upgradedIds.has(cardId)) return
        const item = bpMap[cardId]
        if (!item) return
        if (item.y >= minOldBottom) {
          bpMap[cardId] = {
            ...item,
            y: item.y + maxDeltaH,
          }
        }
      })
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * 通用双赏金无损增量增高迁移助手：
 * 在 lg / md 断点下按 y 从上到下依次检查 areaBounties 与 plainBounties：
 * 若 h < targetH，则将 h 提升至 targetH，并将所有位于该卡原底边（oldY + oldH）之下的卡片统一向下顺移 deltaH。
 */
function migrateBountyHeightsToTarget(
  rawLayouts: unknown,
  targetH: number,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const bountyOrder: CardId[] = (['areaBounties', 'plainBounties'] as const)
      .slice()
      .sort((a, b) => (bpMap[a]?.y ?? 0) - (bpMap[b]?.y ?? 0))

    bountyOrder.forEach((bountyId) => {
      const current = bpMap[bountyId]
      if (!current || current.h >= targetH) return

      const oldBottom = current.y + current.h
      const deltaH = targetH - current.h
      bpMap[bountyId] = { ...current, h: targetH }

      CARD_IDS.forEach((cardId) => {
        if (cardId === bountyId) return
        const item = bpMap[cardId]
        if (!item) return
        if (item.y >= oldBottom) {
          bpMap[cardId] = {
            ...item,
            y: item.y + deltaH,
          }
        }
      })
    })

    layouts[bp] = bpMap
  })

  return layouts
}

/** v13 -> v14 无损增量布局迁移（双赏金增高至 h=24） */
export function migrateLayoutsV13ToV14(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  return migrateBountyHeightsToTarget(rawLayouts, BOUNTY_TARGET_H_V14)
}

/** v14 -> v15 无损增量布局迁移（双赏金增高至 h=38 / 1200px） */
export function migrateLayoutsV14ToV15(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  return migrateBountyHeightsToTarget(rawLayouts, BOUNTY_TARGET_H_V15)
}

/**
 * v15 -> v16 无损增量布局迁移：
 * 在 lg / md 断点下将 voidTrader 升级为全宽 x: 0, w: 6：
 * - 若原同排存在其他并列卡片导致水平碰撞，则将 voidTrader 移至紧邻的独立新行（rowBottom），
 *   并将位于其下方的卡片统一向下顺移 targetH，绝不破坏其他卡片的用户排序与尺寸；
 * - 若原行无其他并列卡片，则原地扩宽至 x: 0, w: 6，并按 deltaH 顺移下方卡片；
 * - 末尾执行碰撞防重叠校验，确保零重叠、零破坏。
 */
export function migrateLayoutsV15ToV16(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)
  const defaultActiveH = LEGACY_VOID_TRADER_ACTIVE_H_V31

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const vt = bpMap.voidTrader
    if (!vt) return

    const oldTop = vt.y
    const oldBottom = vt.y + vt.h
    const targetH = Math.max(vt.h, defaultActiveH)

    // 找出所有在垂直区间 [oldTop, oldBottom) 与旧 voidTrader 同排并列的卡片
    const overlappingSiblings = CARD_IDS.filter((id) => id !== 'voidTrader')
      .map((id) => bpMap[id])
      .filter(
        (item): item is SavedCardLayout =>
          Boolean(item) && item.y < oldBottom && item.y + item.h > oldTop,
      )

    if (overlappingSiblings.length > 0) {
      const rowBottom = Math.max(
        oldBottom,
        ...overlappingSiblings.map((item) => item.y + item.h),
      )

      CARD_IDS.forEach((cardId) => {
        if (cardId === 'voidTrader') return
        const item = bpMap[cardId]
        if (!item) return
        if (item.y >= rowBottom) {
          bpMap[cardId] = {
            ...item,
            y: item.y + targetH,
          }
        }
      })

      bpMap.voidTrader = {
        ...vt,
        x: 0,
        y: rowBottom,
        w: 6,
        h: targetH,
        maxW: 6,
      }
    } else {
      const deltaH = targetH - vt.h
      bpMap.voidTrader = {
        ...vt,
        x: 0,
        w: 6,
        h: targetH,
        maxW: 6,
      }
      if (deltaH !== 0) {
        CARD_IDS.forEach((cardId) => {
          if (cardId === 'voidTrader') return
          const item = bpMap[cardId]
          if (!item) return
          if (item.y >= oldBottom) {
            bpMap[cardId] = {
              ...item,
              y: item.y + deltaH,
            }
          }
        })
      }
    }

    // 兜底防重叠校验：仅在极端非规整自定义坐标下按序下推碰撞卡，完整保留 x/w/h 与相对顺序
    const ordered = CARD_IDS.map((id) => bpMap[id]).sort((a, b) =>
      a.y !== b.y ? a.y - b.y : a.x - b.x,
    )
    const placed: SavedCardLayout[] = []
    for (const item of ordered) {
      const adjusted = { ...item }
      let guard = 0
      while (placed.some((p) => layoutRectsOverlap(adjusted, p)) && guard < 100) {
        let nextY = adjusted.y + 1
        for (const p of placed) {
          if (layoutRectsOverlap(adjusted, p)) {
            nextY = Math.max(nextY, p.y + p.h)
          }
        }
        adjusted.y = nextY
        guard += 1
      }
      placed.push(adjusted)
      bpMap[adjusted.i] = adjusted
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v16 -> v17 无损增量布局迁移：
 * 在 lg / md 断点下，若 circuit 当前处于展开态（h > 5）且 h < 12（排除用户刻意压成的 h <= 5 极简打卡态），
 * 顺滑将高度提升至 12（368px）并将位于其原底边之下的卡片统一向下顺移 deltaH，100% 保留其他所有卡片与偏好。
 */
export function migrateLayoutsV16ToV17(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)
  const targetH = LEGACY_CIRCUIT_EXPANDED_H_V27

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const circuit = bpMap.circuit
    if (!circuit || circuit.h <= 5 || circuit.h >= targetH) return

    const oldBottom = circuit.y + circuit.h
    const deltaH = targetH - circuit.h
    bpMap.circuit = {
      ...circuit,
      h: targetH,
    }

    CARD_IDS.forEach((cardId) => {
      if (cardId === 'circuit') return
      const item = bpMap[cardId]
      if (!item) return
      if (item.y >= oldBottom) {
        bpMap[cardId] = {
          ...item,
          y: item.y + deltaH,
        }
      }
    })

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v17 -> v18 无损增量布局迁移：
 * - 在 lg / md 断点下，若用户原始存档缺失 archonHunt：
 *   1) 若 circuit 当前为全宽（w >= 4）且同排右侧无冲突，将其收缩为半宽 x: 0, w: 3（h 确保 >= 12，若增高则顺移下方卡片），
 *      并将 archonHunt 无缝安放于其右侧 x: 3, y: circuit.y, w: 3, h: circuit.h；
 *   2) 若 circuit 此前已改窄或右侧存在其他占位，则安全把 archonHunt 置于网格最底端空闲行，绝不重叠。
 * - 100% 保留用户其他卡片位置/显隐、主题色板、自定义配色与全部偏好。
 */
export function migrateLayoutsV17ToV18(
  rawLayouts: unknown,
  originalRawLayouts: unknown = rawLayouts,
): AllBreakpointLayouts {
  const originalRecord =
    originalRawLayouts && typeof originalRawLayouts === 'object'
      ? (originalRawLayouts as Partial<
          Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
        >)
      : null

  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)
  const defaultArchonH = LEGACY_DEFAULT_LAYOUTS_V28.lg.archonHunt.h

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpOriginal = originalRecord?.[bp]
    if (
      bpOriginal &&
      typeof bpOriginal === 'object' &&
      bpOriginal.archonHunt &&
      typeof bpOriginal.archonHunt === 'object'
    ) {
      return
    }

    const bpMap = { ...layouts[bp] }
    const circuit = bpMap.circuit
    const others = CARD_IDS.filter(
      (id) => id !== 'circuit' && id !== 'archonHunt',
    )
      .map((id) => bpMap[id])
      .filter((item): item is SavedCardLayout => Boolean(item))

    if (circuit && circuit.w >= 4) {
      const oldBottom = circuit.y + circuit.h
      const targetH = Math.max(circuit.h, defaultArchonH)
      const deltaH = targetH - circuit.h

      const nextCircuit: SavedCardLayout = {
        ...circuit,
        x: 0,
        w: 3,
        h: targetH,
      }
      const nextArchon: SavedCardLayout = {
        ...LEGACY_DEFAULT_LAYOUTS_V28[bp].archonHunt,
        x: 3,
        y: circuit.y,
        w: 3,
        h: targetH,
      }

      const hasSideCollision = others.some(
        (item) =>
          layoutRectsOverlap(item, { ...nextCircuit, h: circuit.h }) ||
          layoutRectsOverlap(item, { ...nextArchon, h: circuit.h }),
      )

      if (!hasSideCollision) {
        bpMap.circuit = nextCircuit
        bpMap.archonHunt = nextArchon

        if (deltaH > 0) {
          CARD_IDS.forEach((cardId) => {
            if (cardId === 'circuit' || cardId === 'archonHunt') return
            const item = bpMap[cardId]
            if (!item) return
            if (item.y >= oldBottom) {
              bpMap[cardId] = {
                ...item,
                y: item.y + deltaH,
              }
            }
          })
        }

        layouts[bp] = bpMap
        return
      }
    }

    const maxBottom = Math.max(
      circuit ? circuit.y + circuit.h : 0,
      ...others.map((item) => item.y + item.h),
      0,
    )
    bpMap.archonHunt = {
      ...LEGACY_DEFAULT_LAYOUTS_V28[bp].archonHunt,
      x: 0,
      y: Math.min(1200, maxBottom),
      w: 3,
      h: defaultArchonH,
    }
    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v18 -> v19 无损增量布局迁移：
 * 1. 仅对仍保持旧高默认尺寸（h >= 34）的 areaBounties / plainBounties 收紧至单行奖励新默认高度（26 / 25），
 *    并平滑上提紧随其后的上半部卡片消除垂直空洞；
 * 2. 在 archimedea 下方紧密衔接重排底部 6 卡为新 3 行秩序：
 *    - circuit (0, y, w:3, h:12) + arbitration (3, y, w:3, h:12)
 *    - voidTrader (0, y+12, w:6, 保留当前双态高度)
 *    - archonHunt (0, y', w:2, h:13) + sortie (2, y', w:2, h:13) + incursions (4, y', w:2, h:13)
 * 3. sm / xs 断点同步按同一顺序紧排，确保全断点零重叠、无空洞，100% 保留用户其他配置与本地持久化数据。
 */
export function migrateLayoutsV18ToV19(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const defaults = LEGACY_DEFAULT_LAYOUTS_V28[bp]

    // 1. 按 y 从上到下收紧旧高默认赏金卡（h >= 34），并同步上提下方上半部卡片消除空洞
    const bountyIds: CardId[] = (['areaBounties', 'plainBounties'] as const)
      .slice()
      .sort((a, b) => (bpMap[a]?.y ?? 0) - (bpMap[b]?.y ?? 0))

    bountyIds.forEach((bountyId) => {
      const current = bpMap[bountyId]
      if (!current || current.h < LEGACY_TALL_BOUNTY_THRESHOLD_V19) return

      const targetH = defaults[bountyId].h
      const oldBottom = current.y + current.h
      const shrinkH = current.h - targetH
      bpMap[bountyId] = { ...current, h: targetH }

      if (shrinkH > 0) {
        UPPER_CARD_IDS_V19.forEach((cardId) => {
          if (cardId === bountyId) return
          const item = bpMap[cardId]
          if (!item) return
          if (item.y >= oldBottom) {
            bpMap[cardId] = {
              ...item,
              y: Math.max(0, item.y - shrinkH),
            }
          }
        })
      }
    })

    // 2. 计算上半部 5 卡的紧密底边，确保底部 3 行零重叠零空洞衔接
    const bottomStartY = UPPER_CARD_IDS_V19.reduce((maxY, id) => {
      const item = bpMap[id]
      return item ? Math.max(maxY, item.y + item.h) : maxY
    }, 0)

    const rowAH = defaults.circuit.h // 12
    const vtH = Math.max(
      defaults.voidTrader.minH,
      bpMap.voidTrader?.h ?? defaults.voidTrader.h,
    )
    const rowCH = defaults.incursions.h // 13

    bpMap.circuit = {
      ...defaults.circuit,
      x: 0,
      y: bottomStartY,
      w: 3,
      h: rowAH,
    }
    bpMap.arbitration = {
      ...defaults.arbitration,
      x: 3,
      y: bottomStartY,
      w: 3,
      h: rowAH,
    }
    bpMap.voidTrader = {
      ...defaults.voidTrader,
      x: 0,
      y: bottomStartY + rowAH,
      w: 6,
      h: vtH,
    }
    const rowCY = bottomStartY + rowAH + vtH
    bpMap.archonHunt = {
      ...defaults.archonHunt,
      x: 0,
      y: rowCY,
      w: 2,
      h: rowCH,
    }
    bpMap.sortie = {
      ...defaults.sortie,
      x: 2,
      y: rowCY,
      w: 2,
      h: rowCH,
    }
    bpMap.incursions = {
      ...defaults.incursions,
      x: 4,
      y: rowCY,
      w: 2,
      h: rowCH,
    }

    layouts[bp] = bpMap
  })

  // sm (2 列) 与 xs (1 列) 同步收紧旧高默认赏金卡并按新顺序紧排底部 6 卡
  ;(['sm', 'xs'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const defaults = LEGACY_DEFAULT_LAYOUTS_V28[bp]

    let cursorY = 0
    for (const id of UPPER_CARD_IDS_V19) {
      const cur = bpMap[id] ?? defaults[id]
      const tightenedH =
        (id === 'areaBounties' || id === 'plainBounties') &&
        cur.h >= LEGACY_TALL_BOUNTY_THRESHOLD_V19
          ? defaults[id].h
          : cur.h
      bpMap[id] = {
        ...defaults[id],
        x: 0,
        y: cursorY,
        w: defaults[id].w,
        h: tightenedH,
      }
      cursorY += tightenedH
    }

    const vtH = Math.max(
      defaults.voidTrader.minH,
      bpMap.voidTrader?.h ?? defaults.voidTrader.h,
    )

    if (bp === 'sm') {
      bpMap.circuit = { ...defaults.circuit, x: 0, y: cursorY, w: 2, h: defaults.circuit.h }
      cursorY += defaults.circuit.h
      bpMap.arbitration = { ...defaults.arbitration, x: 0, y: cursorY, w: 2, h: defaults.arbitration.h }
      cursorY += defaults.arbitration.h
      bpMap.voidTrader = { ...defaults.voidTrader, x: 0, y: cursorY, w: 2, h: vtH }
      cursorY += vtH
      bpMap.archonHunt = { ...defaults.archonHunt, x: 0, y: cursorY, w: 1, h: defaults.archonHunt.h }
      bpMap.sortie = { ...defaults.sortie, x: 1, y: cursorY, w: 1, h: defaults.sortie.h }
      cursorY += Math.max(defaults.archonHunt.h, defaults.sortie.h)
      bpMap.incursions = { ...defaults.incursions, x: 0, y: cursorY, w: 2, h: defaults.incursions.h }
    } else {
      const bottomOrder: readonly CardId[] = [
        'circuit',
        'arbitration',
        'voidTrader',
        'archonHunt',
        'sortie',
        'incursions',
      ]
      for (const id of bottomOrder) {
        const h = id === 'voidTrader' ? vtH : defaults[id].h
        bpMap[id] = { ...defaults[id], x: 0, y: cursorY, w: 1, h }
        cursorY += h
      }
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v19 -> v20 无损增量迁移：
 * 100% 不改动任何卡片坐标、显隐与既有偏好，仅配合注入默认 archimedeaConfig。
 */
export function migrateLayoutsV19ToV20(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  return sanitizeLegacy6ColLayouts(rawLayouts)
}

/**
 * v20 -> v21 无损增量迁移：
 * 若旧布局中 archimedea 仍为旧默认大高度（h === 29），自动收紧至新默认高度（h = 23 / 720px），
 * 并将底边位于其下方的全部卡片（item.y >= oldY + oldH）统一向上顺移 deltaH，零重叠、零缝隙。
 */
export function migrateLayoutsV20ToV21(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)
  const targetH = LEGACY_ARCHIMEDEA_EXPANDED_H_V31

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const arch = bpMap.archimedea
    if (!arch || arch.h !== LEGACY_ARCHIMEDEA_EXPANDED_H_V20) return

    const oldTop = arch.y
    const oldBottom = arch.y + arch.h
    const deltaH = targetH - arch.h
    bpMap.archimedea = {
      ...arch,
      h: targetH,
    }

    let effectiveShift = deltaH
    if ((bp === 'lg' || bp === 'md') && deltaH < 0) {
      let maxSiblingBottom = oldTop + targetH
      CARD_IDS.forEach((cardId) => {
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
      CARD_IDS.forEach((cardId) => {
        if (cardId === 'archimedea') return
        const item = bpMap[cardId]
        if (!item) return
        if (item.y >= oldBottom) {
          bpMap[cardId] = {
            ...item,
            y: Math.max(0, item.y + effectiveShift),
          }
        }
      })
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v21 -> v22 无损增量迁移：
 * 100% 不改动用户既有卡片坐标、尺寸与偏好，仅在状态层增量补齐 scenePresets 与 activeScenePresetId。
 */
export function migrateLayoutsV21ToV22(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  return sanitizeLegacy6ColLayouts(rawLayouts)
}

/**
 * v22 -> v23 无损增量迁移：
 * 100% 不改动用户既有卡片坐标、尺寸、场景预设与偏好，仅在状态层增量补齐 showLeftToc: true。
 */
export function migrateLayoutsV22ToV23(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  return sanitizeLegacy6ColLayouts(rawLayouts)
}

/**
 * v23 -> v24 无损增量迁移（历史步：保留以兼容 v23 存档链路）
 */
export function migrateLayoutsV23ToV24(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)
  const targetH = LEGACY_AREA_BOUNTIES_H_V24

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const area = bpMap.areaBounties
    if (!area || area.h !== LEGACY_AREA_BOUNTIES_H_V23) {
      return
    }

    const oldBottom = area.y + area.h
    const deltaH = targetH - area.h
    bpMap.areaBounties = {
      ...area,
      h: targetH,
    }

    if (deltaH > 0) {
      CARD_IDS.forEach((cardId) => {
        if (cardId === 'areaBounties') return
        const item = bpMap[cardId]
        if (!item) return
        if (item.y >= oldBottom) {
          bpMap[cardId] = {
            ...item,
            y: item.y + deltaH,
          }
        }
      })
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v24 -> v25 无损增量迁移：
 * 1. 若 areaBounties 仍为 v24 默认高度（h === 28 / 880px），收紧至精准贴底高度 h = 27（848px），消除底部多余留白；
 * 2. 若 plainBounties 仍为旧默认高度（h === 25 / 784px），增高至 h = 26（816px），确保三平原全部条目免滚完整展示；
 * 3. 均按自上而下顺序调整并同步顺移下方卡片 y 坐标，零重叠且 100% 保留用户自定义高度。
 */
export function migrateLayoutsV24ToV25(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)
  const targetAreaH = LEGACY_DEFAULT_LAYOUTS_V28.lg.areaBounties.h
  const targetPlainH = LEGACY_DEFAULT_LAYOUTS_V28.lg.plainBounties.h

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpMap = { ...layouts[bp] }

    const adjustCardHeight = (
      targetId: 'areaBounties' | 'plainBounties',
      expectedOldH: number,
      nextH: number,
    ) => {
      const card = bpMap[targetId]
      if (!card || card.h !== expectedOldH || card.h === nextH) return
      const oldTop = card.y
      const oldBottom = card.y + card.h
      const deltaH = nextH - card.h

      bpMap[targetId] = {
        ...card,
        h: nextH,
      }

      let effectiveShift = deltaH
      if ((bp === 'lg' || bp === 'md') && deltaH < 0) {
        let maxSiblingBottom = oldTop + nextH
        CARD_IDS.forEach((cardId) => {
          if (cardId === targetId) return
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
        CARD_IDS.forEach((cardId) => {
          if (cardId === targetId) return
          const item = bpMap[cardId]
          if (!item) return
          if (item.y >= oldBottom) {
            bpMap[cardId] = {
              ...item,
              y: Math.max(0, item.y + effectiveShift),
            }
          }
        })
      }
    }

    const order: Array<'areaBounties' | 'plainBounties'> = (
      ['areaBounties', 'plainBounties'] as const
    )
      .slice()
      .sort((a, b) => (bpMap[a]?.y ?? 0) - (bpMap[b]?.y ?? 0))

    order.forEach((id) => {
      if (id === 'areaBounties') {
        adjustCardHeight('areaBounties', LEGACY_AREA_BOUNTIES_H_V24, targetAreaH)
      } else {
        adjustCardHeight('plainBounties', LEGACY_PLAIN_BOUNTIES_H_V24, targetPlainH)
      }
    })

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v25 -> v26 无损增量迁移：
 * 为缺失第 12 张主卡 vendorWeapons（信条与终幕商店）的历史布局与自定义场景预设无缝插入该卡：
 * - 在全部断点（lg / md / sm / xs）下，优先安放于 voidTrader 所在行的正下方（insertY = maxBottomOfVoidTraderRow）；
 * - 将所有位于 insertY 及以下的卡片统一向下顺移 targetH，再做防重叠兜底校验，
 *   确保零重叠、无空洞，100% 保留用户其他卡片坐标、尺寸与偏好。
 */
export function migrateLayoutsV25ToV26(
  rawLayouts: unknown,
  originalRawLayouts: unknown = rawLayouts,
): AllBreakpointLayouts {
  const originalRecord =
    originalRawLayouts && typeof originalRawLayouts === 'object'
      ? (originalRawLayouts as Partial<
          Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
        >)
      : null

  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpOriginal = originalRecord?.[bp]
    if (
      bpOriginal &&
      typeof bpOriginal === 'object' &&
      bpOriginal.vendorWeapons &&
      typeof bpOriginal.vendorWeapons === 'object'
    ) {
      return
    }

    const bpMap = { ...layouts[bp] }
    const defaultVendor = LEGACY_DEFAULT_LAYOUTS_V28[bp].vendorWeapons
    const targetH = defaultVendor.h

    const vt = bpMap.voidTrader
    let insertY: number
    if (vt) {
      let rowBottom = vt.y + vt.h
      CARD_IDS.forEach((cardId) => {
        if (cardId === 'vendorWeapons' || cardId === 'voidTrader') return
        const item = bpMap[cardId]
        if (!item) return
        if (item.y < vt.y + vt.h && item.y + item.h > vt.y) {
          rowBottom = Math.max(rowBottom, item.y + item.h)
        }
      })
      insertY = rowBottom
    } else {
      insertY = CARD_IDS.filter((id) => id !== 'vendorWeapons').reduce(
        (maxY, id) => {
          const item = bpMap[id]
          return item ? Math.max(maxY, item.y + item.h) : maxY
        },
        0,
      )
    }

    CARD_IDS.forEach((cardId) => {
      if (cardId === 'vendorWeapons') return
      const item = bpMap[cardId]
      if (!item) return
      if (item.y >= insertY) {
        bpMap[cardId] = {
          ...item,
          y: Math.min(1200, item.y + targetH),
        }
      }
    })

    bpMap.vendorWeapons = {
      ...defaultVendor,
      x: 0,
      y: Math.min(1200, insertY),
      w: defaultVendor.w,
      h: targetH,
    }

    // 兜底防重叠校验：仅在极端非规整自定义坐标下按序下推碰撞卡
    const ordered = CARD_IDS.map((id) => bpMap[id]).sort((a, b) =>
      a.y !== b.y ? a.y - b.y : a.x - b.x,
    )
    const placed: SavedCardLayout[] = []
    for (const item of ordered) {
      const adjusted = { ...item }
      let guard = 0
      while (placed.some((p) => layoutRectsOverlap(adjusted, p)) && guard < 100) {
        let nextY = adjusted.y + 1
        for (const p of placed) {
          if (layoutRectsOverlap(adjusted, p)) {
            nextY = Math.max(nextY, p.y + p.h)
          }
        }
        adjusted.y = nextY
        guard += 1
      }
      placed.push(adjusted)
      bpMap[adjusted.i] = adjusted
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v26 -> v27 无损增量迁移：
 * 精修第 12 张主卡 vendorWeapons（信条与终幕商店）：
 * - 在 lg / md 断点下，若仍为 v26 旧默认全宽（w === 6）且左侧对齐，则顺滑收敛为桌面半宽 w = 3（右侧自然留空）；
 * - 若任意断点下高度低于满载零滚动条高度 h = 15（464px），则自动提升至 h = 15，
 *   并将位于其原底边下方的其他卡片统一向下顺移 deltaH，零重叠且 100% 保留用户其余布局与自定义偏好。
 */
export function migrateLayoutsV26ToV27(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const vendor = bpMap.vendorWeapons
    if (!vendor) return

    const targetH = LEGACY_DEFAULT_LAYOUTS_V28[bp].vendorWeapons.h // 15
    const nextW =
      (bp === 'lg' || bp === 'md') && vendor.w === 6 && vendor.x === 0
        ? LEGACY_DEFAULT_LAYOUTS_V28[bp].vendorWeapons.w
        : vendor.w
    const nextH = vendor.h < targetH ? targetH : vendor.h
    const deltaH = nextH - vendor.h

    if (nextW === vendor.w && deltaH === 0) {
      return
    }

    const oldBottom = vendor.y + vendor.h
    bpMap.vendorWeapons = {
      ...vendor,
      w: nextW,
      h: nextH,
    }

    if (deltaH > 0) {
      CARD_IDS.forEach((cardId) => {
        if (cardId === 'vendorWeapons') return
        const item = bpMap[cardId]
        if (!item) return
        if (item.y >= oldBottom) {
          bpMap[cardId] = {
            ...item,
            y: Math.min(1200, item.y + deltaH),
          }
        }
      })
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * v27 -> v28 无损增量迁移：
 * 将无尽回廊（circuit）与仲裁（arbitration）展开态默认高度提升至 h = 14（432px），
 * 为无尽回廊更大条目框高/字号与下周预告底部叠加挤压交互提供充裕纵深：
 * - 严格跳过已主动压成极简打卡条（h <= 5）或已高于目标高度（h >= targetH）的卡片；
 * - 若 circuit 与 arbitration 在同一排并列增高，合并计算该排 deltaH 仅向下顺移一次，避免双重留白；
 * - 末尾执行兜底防重叠校验，100% 保留用户其余布局坐标、显隐与自定义偏好。
 */
export function migrateLayoutsV27ToV28(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacy6ColLayouts(rawLayouts)

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const targetCircuitH = LEGACY_DEFAULT_LAYOUTS_V28[bp].circuit.h
    const targetArbH = LEGACY_DEFAULT_LAYOUTS_V28[bp].arbitration.h

    const circuit = bpMap.circuit
    const arb = bpMap.arbitration

    const shouldUpgradeCircuit = Boolean(
      circuit && circuit.h > 5 && circuit.h < targetCircuitH,
    )
    const shouldUpgradeArb = Boolean(
      arb && arb.h > 5 && arb.h < targetArbH,
    )

    if (!shouldUpgradeCircuit && !shouldUpgradeArb) {
      return
    }

    const sameRow =
      shouldUpgradeCircuit &&
      shouldUpgradeArb &&
      circuit.y < arb.y + arb.h &&
      circuit.y + circuit.h > arb.y

    if (sameRow) {
      const oldRowBottom = Math.max(circuit.y + circuit.h, arb.y + arb.h)
      bpMap.circuit = { ...circuit, h: targetCircuitH }
      bpMap.arbitration = { ...arb, h: targetArbH }
      const newRowBottom = Math.max(
        circuit.y + targetCircuitH,
        arb.y + targetArbH,
      )
      const deltaH = newRowBottom - oldRowBottom

      if (deltaH > 0) {
        CARD_IDS.forEach((cardId) => {
          if (cardId === 'circuit' || cardId === 'arbitration') return
          const item = bpMap[cardId]
          if (!item) return
          if (item.y >= oldRowBottom) {
            bpMap[cardId] = {
              ...item,
              y: Math.min(1200, item.y + deltaH),
            }
          }
        })
      }
    } else {
      const targets: Array<{ id: 'circuit' | 'arbitration'; targetH: number }> =
        []
      if (shouldUpgradeCircuit) {
        targets.push({ id: 'circuit', targetH: targetCircuitH })
      }
      if (shouldUpgradeArb) {
        targets.push({ id: 'arbitration', targetH: targetArbH })
      }
      targets.sort((a, b) => (bpMap[a.id]?.y ?? 0) - (bpMap[b.id]?.y ?? 0))

      for (const { id, targetH } of targets) {
        const cur = bpMap[id]
        if (!cur || cur.h >= targetH) continue
        const oldBottom = cur.y + cur.h
        const deltaH = targetH - cur.h
        bpMap[id] = { ...cur, h: targetH }

        if (deltaH > 0) {
          CARD_IDS.forEach((cardId) => {
            if (cardId === id) return
            const item = bpMap[cardId]
            if (!item) return
            if (item.y >= oldBottom) {
              bpMap[cardId] = {
                ...item,
                y: Math.min(1200, item.y + deltaH),
              }
            }
          })
        }
      }
    }

    // 兜底防重叠校验：保护非规整自定义布局零重叠
    const ordered = CARD_IDS.map((id) => bpMap[id]).sort((a, b) =>
      a.y !== b.y ? a.y - b.y : a.x - b.x,
    )
    const placed: SavedCardLayout[] = []
    for (const item of ordered) {
      const adjusted = { ...item }
      let guard = 0
      while (placed.some((p) => layoutRectsOverlap(adjusted, p)) && guard < 100) {
        let nextY = adjusted.y + 1
        for (const p of placed) {
          if (layoutRectsOverlap(adjusted, p)) {
            nextY = Math.max(nextY, p.y + p.h)
          }
        }
        adjusted.y = nextY
        guard += 1
      }
      placed.push(adjusted)
      bpMap[adjusted.i] = adjusted
    }

    layouts[bp] = bpMap
  })

  return layouts
}

/**
 * 将旧 6 列坐标系布局等比无损映射至 12 列坐标系（桌面 lg / md 的 x、w 乘 2，高度与相对位置 100% 保持不变），
 * 适用于迁移用户自定义场景预设，绝不擅自改动用户自定义排列。
 */
export function scaleLegacy6ColTo12Col(
  rawV28Layouts: unknown,
): AllBreakpointLayouts {
  const legacy = sanitizeLegacy6ColLayouts(rawV28Layouts)
  const scaled: AllBreakpointLayouts = {
    lg: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.lg),
    md: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.md),
    sm: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.sm),
    xs: cloneLegacyBreakpointMap(LEGACY_DEFAULT_LAYOUTS_V31.xs),
  }

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const cols = GRID_COLS[bp]
    const isDesktop = bp === 'lg' || bp === 'md'
    const bpMap = { ...scaled[bp] }

    CARD_IDS.forEach((cardId) => {
      const oldItem = legacy[bp][cardId]
      const fallback = LEGACY_DEFAULT_LAYOUTS_V31[bp][cardId]
      bpMap[cardId] = sanitizeSingleLayoutItem(
        {
          i: cardId,
          x: isDesktop ? oldItem.x * 2 : oldItem.x,
          y: oldItem.y,
          w: isDesktop ? oldItem.w * 2 : oldItem.w,
          h: oldItem.h,
        },
        fallback,
        cols,
        1200,
      )
    })

    scaled[bp] = bpMap
  })

  return scaled
}

/**
 * v28 -> v29 无损增量迁移（6 列 → 12 列并落地四分之一宽度规范）：
 * 1. 先将全部既有卡片从 6 列无损等比扩展至 12 列（x*2, w*2），完整保留其他卡片坐标、高度（含虚空商人离开收缩态）与显隐；
 * 2. 将仲裁（arbitration）与钢铁侵袭（incursions）均收口为四分之一宽（w = 3）并排放置在一起（优先紧邻无尽回廊右侧齐平）；
 * 3. 将执刑官猎杀（archonHunt）与突击（sortie）均收口为四分之一宽（w = 3）并排放置在武器数值轮换（vendorWeapons）旁边；
 * 4. 末尾执行防重叠校验，确保全断点零重叠、零数据丢失。
 */
export function migrateLayoutsV28ToV29(
  rawV28Layouts: unknown,
): AllBreakpointLayouts {
  const layouts = scaleLegacy6ColTo12Col(rawV28Layouts)

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const defaults = LEGACY_DEFAULT_LAYOUTS_V31[bp]

    // 1. 仲裁 + 钢铁侵袭：两个 1/4 宽（w=3）放在一起
    const circuit = bpMap.circuit
    const arb = bpMap.arbitration
    const arbSameRowAsCircuit =
      circuit.x === 0 &&
      circuit.w === 6 &&
      arb.y < circuit.y + circuit.h &&
      arb.y + arb.h > circuit.y

    if (arbSameRowAsCircuit) {
      const pairH =
        circuit.h > 5
          ? Math.max(circuit.h, defaults.arbitration.h)
          : defaults.arbitration.h
      bpMap.arbitration = {
        ...defaults.arbitration,
        x: 6,
        y: circuit.y,
        w: 3,
        h: pairH,
      }
      bpMap.incursions = {
        ...defaults.incursions,
        x: 9,
        y: circuit.y,
        w: 3,
        h: pairH,
      }
    } else {
      const pairX = Math.min(6, Math.max(0, arb.x))
      const pairH = Math.max(
        arb.h > 5 ? arb.h : defaults.arbitration.h,
        defaults.incursions.h,
      )
      bpMap.arbitration = {
        ...defaults.arbitration,
        x: pairX,
        y: arb.y,
        w: 3,
        h: pairH,
      }
      bpMap.incursions = {
        ...defaults.incursions,
        x: pairX + 3,
        y: arb.y,
        w: 3,
        h: pairH,
      }
    }

    // 2. 执刑官猎杀 + 突击：两个 1/4 宽（w=3）放在武器数值轮换旁边
    const vendor = bpMap.vendorWeapons
    const vendorH = Math.max(vendor.h, defaults.vendorWeapons.h)
    bpMap.vendorWeapons = {
      ...vendor,
      h: vendorH,
    }

    if (vendor.w <= 6 && vendor.x <= 6) {
      const sideStartX = vendor.x === 0 ? 6 : 0
      bpMap.archonHunt = {
        ...defaults.archonHunt,
        x: sideStartX,
        y: vendor.y,
        w: 3,
        h: vendorH,
      }
      bpMap.sortie = {
        ...defaults.sortie,
        x: sideStartX + 3,
        y: vendor.y,
        w: 3,
        h: vendorH,
      }
    } else {
      const belowY = Math.min(1200, vendor.y + vendorH)
      bpMap.archonHunt = {
        ...defaults.archonHunt,
        x: 0,
        y: belowY,
        w: 3,
        h: defaults.archonHunt.h,
      }
      bpMap.sortie = {
        ...defaults.sortie,
        x: 3,
        y: belowY,
        w: 3,
        h: defaults.sortie.h,
      }
    }

    layouts[bp] = resolveAntiOverlapOrder(bpMap, [
      'circuit',
      'arbitration',
      'incursions',
      'vendorWeapons',
      'archonHunt',
      'sortie',
    ])
  })

  // sm (2 列)：仲裁+侵袭同行双半宽，执刑官+突击同行双半宽紧随武器数值轮换
  {
    const bpMap = { ...layouts.sm }
    const defaults = LEGACY_DEFAULT_LAYOUTS_V31.sm
    const arbY = bpMap.arbitration.y
    const pair1H = Math.max(bpMap.arbitration.h, defaults.incursions.h)
    bpMap.arbitration = {
      ...defaults.arbitration,
      x: 0,
      y: arbY,
      w: 1,
      h: pair1H,
    }
    bpMap.incursions = {
      ...defaults.incursions,
      x: 1,
      y: arbY,
      w: 1,
      h: pair1H,
    }
    const vendorBottomY = bpMap.vendorWeapons.y + bpMap.vendorWeapons.h
    const pair2H = Math.max(bpMap.archonHunt.h, defaults.archonHunt.h)
    bpMap.archonHunt = {
      ...defaults.archonHunt,
      x: 0,
      y: vendorBottomY,
      w: 1,
      h: pair2H,
    }
    bpMap.sortie = {
      ...defaults.sortie,
      x: 1,
      y: vendorBottomY,
      w: 1,
      h: pair2H,
    }
    layouts.sm = resolveAntiOverlapOrder(bpMap, [
      'arbitration',
      'incursions',
      'vendorWeapons',
      'archonHunt',
      'sortie',
    ])
  }

  // xs (1 列)：同步提升默认高度并防重叠
  {
    const bpMap = { ...layouts.xs }
    const defaults = LEGACY_DEFAULT_LAYOUTS_V31.xs
    bpMap.incursions = {
      ...bpMap.incursions,
      h: Math.max(bpMap.incursions.h, defaults.incursions.h),
    }
    bpMap.archonHunt = {
      ...bpMap.archonHunt,
      h: Math.max(bpMap.archonHunt.h, defaults.archonHunt.h),
    }
    bpMap.sortie = {
      ...bpMap.sortie,
      h: Math.max(bpMap.sortie.h, defaults.sortie.h),
    }
    layouts.xs = resolveAntiOverlapOrder(bpMap)
  }

  return layouts
}

/**
 * v29 -> v30 无损增量迁移（Bento v3.0 同行等高行高微调）：
 * 1. 行 1（openWorlds / fissures）：旧默认高度 h === 20 → 21（656px），消除高 DPI 开启生态速览时的临界滚动条；
 * 2. 行 5（circuit / arbitration / incursions）：旧默认展开高度 h === 14 → 15（464px），缓解侵袭长节点折行与仲裁预告裁切；
 *    严格保护已处于 h <= 5 的收缩极简条与用户手调的其他自定义高度；
 * 3. 按垂直区间自动聚合同排卡片，自上而下逐排处理，同排仅顺移下方卡片一次，零重叠、零双重留白。
 */
export function migrateLayoutsV29ToV30(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeLegacyV31Layouts(rawLayouts)

  const upgradeSpecs: ReadonlyArray<{
    id: CardId
    legacyH: number
    targetH: number
  }> = [
    {
      id: 'openWorlds',
      legacyH: LEGACY_TOP_ROW_H_V29,
      targetH: TOP_ROW_TARGET_H_V30,
    },
    {
      id: 'fissures',
      legacyH: LEGACY_TOP_ROW_H_V29,
      targetH: TOP_ROW_TARGET_H_V30,
    },
    {
      id: 'circuit',
      legacyH: LEGACY_ROW5_H_V29,
      targetH: ROW5_TARGET_H_V30,
    },
    {
      id: 'arbitration',
      legacyH: LEGACY_ROW5_H_V29,
      targetH: ROW5_TARGET_H_V30,
    },
    {
      id: 'incursions',
      legacyH: LEGACY_ROW5_H_V29,
      targetH: ROW5_TARGET_H_V30,
    },
  ]

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpMap = { ...layouts[bp] }

    const candidates = upgradeSpecs
      .filter(({ id, legacyH }) => {
        const item = bpMap[id]
        return Boolean(item && item.h > 5 && item.h === legacyH)
      })
      .sort((a, b) => bpMap[a.id].y - bpMap[b.id].y)

    if (candidates.length === 0) {
      return
    }

    // 将垂直区间有交叠的同排待升级卡片归为同一组，保证同排下方卡片仅顺移一次
    const rowClusters: Array<
      Array<{ id: CardId; targetH: number }>
    > = []

    for (const cand of candidates) {
      const item = bpMap[cand.id]
      const lastCluster = rowClusters[rowClusters.length - 1]
      const overlapsLast =
        lastCluster &&
        lastCluster.some((member) => {
          const m = bpMap[member.id]
          return item.y < m.y + m.h && item.y + item.h > m.y
        })

      if (overlapsLast) {
        lastCluster.push({ id: cand.id, targetH: cand.targetH })
      } else {
        rowClusters.push([{ id: cand.id, targetH: cand.targetH }])
      }
    }

    for (const cluster of rowClusters) {
      const clusterIdSet = new Set<CardId>(cluster.map((c) => c.id))
      const oldRowTop = Math.min(...cluster.map((c) => bpMap[c.id].y))
      const oldRowBottom = Math.max(
        ...cluster.map((c) => bpMap[c.id].y + bpMap[c.id].h),
      )

      // 计入同排未升级兄弟卡片的底边（例如 v28->v29 链路中已先到 15 的仲裁/侵袭，避免二次下推）
      let effectiveOldBottom = oldRowBottom
      CARD_IDS.forEach((cardId) => {
        if (clusterIdSet.has(cardId)) return
        const sibling = bpMap[cardId]
        if (!sibling) return
        if (sibling.y < oldRowBottom && sibling.y + sibling.h > oldRowTop) {
          effectiveOldBottom = Math.max(
            effectiveOldBottom,
            sibling.y + sibling.h,
          )
        }
      })

      for (const { id, targetH } of cluster) {
        bpMap[id] = {
          ...bpMap[id],
          h: targetH,
        }
      }

      const newRowBottom = Math.max(
        ...cluster.map((c) => bpMap[c.id].y + bpMap[c.id].h),
      )
      const deltaH = newRowBottom - effectiveOldBottom

      if (deltaH > 0) {
        CARD_IDS.forEach((cardId) => {
          if (clusterIdSet.has(cardId)) return
          const item = bpMap[cardId]
          if (!item) return
          if (item.y >= effectiveOldBottom) {
            bpMap[cardId] = {
              ...item,
              y: Math.min(1200, item.y + deltaH),
            }
          }
        })
      }
    }

    layouts[bp] = resolveAntiOverlapOrder(bpMap)
  })

  return layouts
}

/**
 * v30 -> v31 无损增量迁移（新增第 13 张主卡「熔城赏金」fornaxBounties）：
 * - 对尚未包含 fornaxBounties 的历史布局、自定义场景预设与 MoonronaBackupV1 备份，
 *   自动将 fornaxBounties（全宽 w=12/2/1，h=20）插入 areaBounties（区域赏金）正下方并顺移下方卡片；
 * - 兼容 areaBounties 被隐藏的边界情况：优先插于 plainBounties 上方（若其可见），否则复用 areaBounties 槽位 y；
 * - 严守不修改任何其他卡片高度（包括科研/回廊 h <= 5 极简收缩条），末尾兜底防重叠校验。
 */
export function migrateLayoutsV30ToV31(
  rawLayouts: unknown,
  originalRawLayouts: unknown = rawLayouts,
  cardVisibility?: Partial<Record<CardId, boolean>>,
): AllBreakpointLayouts {
  const originalRecord =
    originalRawLayouts && typeof originalRawLayouts === 'object'
      ? (originalRawLayouts as Partial<
          Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
        >)
      : null

  const layouts = sanitizeLegacyV31Layouts(rawLayouts)

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpOriginal = originalRecord?.[bp]
    if (
      bpOriginal &&
      typeof bpOriginal === 'object' &&
      bpOriginal.fornaxBounties &&
      typeof bpOriginal.fornaxBounties === 'object'
    ) {
      return
    }

    const bpMap = { ...layouts[bp] }
    const defaultFornax = LEGACY_DEFAULT_LAYOUTS_V31[bp].fornaxBounties
    const fornaxH = defaultFornax.h
    const area = bpMap.areaBounties
    const plain = bpMap.plainBounties
    const isAreaHidden = cardVisibility?.areaBounties === false

    let insertY: number
    if (!isAreaHidden && area) {
      let rowBottom = area.y + area.h
      CARD_IDS.forEach((cardId) => {
        if (cardId === 'areaBounties' || cardId === 'fornaxBounties') return
        if (cardVisibility?.[cardId] === false) return
        const sibling = bpMap[cardId]
        if (!sibling) return
        if (sibling.y < area.y + area.h && sibling.y + sibling.h > area.y) {
          rowBottom = Math.max(rowBottom, sibling.y + sibling.h)
        }
      })
      insertY = rowBottom
    } else if (plain && cardVisibility?.plainBounties !== false) {
      insertY = plain.y
    } else if (area) {
      insertY = area.y
    } else {
      insertY = defaultFornax.y
    }

    insertY = Math.max(0, Math.min(1200, Math.round(insertY)))

    CARD_IDS.forEach((cardId) => {
      if (cardId === 'fornaxBounties') return
      const item = bpMap[cardId]
      if (!item) return
      if (item.y >= insertY) {
        bpMap[cardId] = {
          ...item,
          y: Math.min(1200, item.y + fornaxH),
        }
      }
    })

    bpMap.fornaxBounties = {
      ...defaultFornax,
      x: 0,
      y: insertY,
      w: defaultFornax.w,
      h: fornaxH,
    }

    layouts[bp] = resolveAntiOverlapOrder(bpMap, ['fornaxBounties'])
  })

  return layouts
}

/**
 * v31 -> v32 无损增量迁移（32px 垂直网格步进 → 4px 精细步进）：
 * - 将全部断点（lg / md / sm / xs）中 13 张卡片的 y 与 h 精确 × 8（8 × 4px = 32px），
 *   像素高度 4 * (8h) - 16 === 32h - 16 保持 100% 像素级等价；
 * - 同步应用 v32 放宽后的 minH 限位并做兜底防重叠校验，零丢弃、零重叠。
 */
export function migrateLayoutsV31ToV32(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const v31 = sanitizeLegacyV31Layouts(rawLayouts)
  const scaled = cloneDefaultLayouts()

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const cols = GRID_COLS[bp]
    const bpMap = { ...scaled[bp] }

    CARD_IDS.forEach((cardId) => {
      const oldItem = v31[bp][cardId]
      const fallback = DEFAULT_LAYOUTS[bp][cardId]
      bpMap[cardId] = sanitizeSingleLayoutItem(
        {
          i: cardId,
          x: oldItem.x,
          y: oldItem.y * GRID_V31_TO_V32_SCALE,
          w: oldItem.w,
          h: oldItem.h * GRID_V31_TO_V32_SCALE,
        },
        fallback,
        cols,
        GRID_MAX_Y,
      )
    })

    scaled[bp] = resolveAntiOverlapOrder(bpMap, [], GRID_MAX_Y)
  })

  return scaled
}

/**
 * v32 -> v33 无损迁移（单页 13 卡 → 实时信息 / 长期信息 双页独立布局）：
 * - 按新双页推荐布局为两页分别建立从 y = 0 起算的独立坐标；
 * - 自动保留动态高度卡片（虚空商人、科研、无尽回廊）当前的展开/收缩高度，避免自动收缩态发生跳变；
 * - 100% 保留用户卡片显隐、主题配色、提醒规则、赏金筛选与图鉴进度（在 store 层保持原值）。
 */
export function migrateLayoutsV32ToV33(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const sanitizedPrev = sanitizeAllLayouts(rawLayouts)
  return buildBuiltInScenePresetLayouts('default', sanitizedPrev)
}

/** 按独立页面（realtime / longterm）分别执行防重叠消解，避免双页各自 y=0 互相干扰 */
function resolvePerPageAntiOverlapOrder(
  bpMap: BreakpointLayoutMap,
  priorityIds: readonly CardId[] = [],
  maxY: number = GRID_MAX_Y,
): BreakpointLayoutMap {
  const prioritySet = new Set<CardId>(priorityIds)
  const nextMap = { ...bpMap }

  ;(['realtime', 'longterm'] as const).forEach((pageId) => {
    const ordered = PAGE_CARD_IDS[pageId]
      .map((id) => nextMap[id])
      .sort((a, b) => {
        if (a.y !== b.y) return a.y - b.y
        const aPrio = prioritySet.has(a.i) ? 0 : 1
        const bPrio = prioritySet.has(b.i) ? 0 : 1
        if (aPrio !== bPrio) return aPrio - bPrio
        return a.x - b.x
      })

    const placed: SavedCardLayout[] = []
    for (const item of ordered) {
      const adjusted = { ...item }
      let guard = 0
      while (placed.some((p) => layoutRectsOverlap(adjusted, p)) && guard < 120) {
        let nextY = adjusted.y + 1
        for (const p of placed) {
          if (layoutRectsOverlap(adjusted, p)) {
            nextY = Math.max(nextY, p.y + p.h)
          }
        }
        adjusted.y = Math.min(maxY, nextY)
        guard += 1
      }
      placed.push(adjusted)
      nextMap[adjusted.i] = adjusted
    }
  })

  return nextMap
}

const PHASE2_NEW_CARD_IDS: readonly CardId[] = [
  'alerts',
  'invasions',
  'syndicates',
  'nightwave',
  'steelPath',
]

/**
 * v33 -> v34 无损增量迁移（安全注入 Phase 2 新增 5 张主卡：alerts / invasions / syndicates / nightwave / steelPath）：
 * - 严格保留老用户已自定义的旧 13 张卡片排版坐标与尺寸，绝不覆盖重置；
 * - 仅对原始存档中缺失的新卡按双页安全坐标注入：
 *   - 实时信息页：alerts(3) + invasions(6) 优先紧接 arbitration 右侧，冲突时自动顺排底部；
 *   - 长期信息页：syndicates(3) 优先紧接 sortie 右侧（x=9），nightwave(12) 与 steelPath(6) 插入 voidTrader 上方（同步下移 voidTrader），冲突时自动消解重叠。
 */
export function migrateLayoutsV33ToV34(
  rawLayouts: unknown,
  originalRawLayouts: unknown = rawLayouts,
): AllBreakpointLayouts {
  const originalRecord =
    originalRawLayouts && typeof originalRawLayouts === 'object'
      ? (originalRawLayouts as Partial<
          Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
        >)
      : null

  const layouts = sanitizeAllLayouts(rawLayouts)

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpOriginal = originalRecord?.[bp]
    const hasOriginal = Boolean(bpOriginal && typeof bpOriginal === 'object')
    const missingIds = PHASE2_NEW_CARD_IDS.filter(
      (id) =>
        !hasOriginal ||
        !bpOriginal?.[id] ||
        typeof bpOriginal[id] !== 'object',
    )
    if (missingIds.length === 0) return

    const bpMap = { ...layouts[bp] }
    const defaults = DEFAULT_LAYOUTS[bp]
    const missingSet = new Set<CardId>(missingIds)

    const isDesktop = bp === 'lg' || bp === 'md'

    // 1. 实时信息页注入 alerts & invasions
    const realtimeExisting = PAGE_CARD_IDS.realtime
      .filter((id) => !missingSet.has(id))
      .map((id) => bpMap[id])

    if (isDesktop) {
      const arbi = bpMap.arbitration
      const placedNewRealtime: SavedCardLayout[] = []

      if (missingSet.has('alerts')) {
        const cand: SavedCardLayout = {
          ...defaults.alerts,
          x: 3,
          y: arbi.y,
          w: defaults.alerts.w,
          h: arbi.h,
        }
        const overlaps = realtimeExisting.some((item) =>
          layoutRectsOverlap(cand, item),
        )
        if (!overlaps) {
          bpMap.alerts = cand
        } else {
          const maxBottom = realtimeExisting.reduce(
            (m, it) => Math.max(m, it.y + it.h),
            0,
          )
          bpMap.alerts = {
            ...defaults.alerts,
            x: 0,
            y: Math.min(GRID_MAX_Y, maxBottom),
          }
        }
        placedNewRealtime.push(bpMap.alerts)
      }

      if (missingSet.has('invasions')) {
        const allRealtimePlaced = [...realtimeExisting, ...placedNewRealtime]
        const cand: SavedCardLayout = {
          ...defaults.invasions,
          x: 6,
          y: arbi.y,
          w: defaults.invasions.w,
          h: arbi.h,
        }
        const overlaps = allRealtimePlaced.some((item) =>
          layoutRectsOverlap(cand, item),
        )
        if (!overlaps) {
          bpMap.invasions = cand
        } else {
          const maxBottom = allRealtimePlaced.reduce(
            (m, it) => Math.max(m, it.y + it.h),
            0,
          )
          bpMap.invasions = {
            ...defaults.invasions,
            x: 0,
            y: Math.min(GRID_MAX_Y, maxBottom),
          }
        }
      }
    }

    // 2. 长期信息页注入 steelPath / nightwave / syndicates
    const longtermExisting = PAGE_CARD_IDS.longterm
      .filter((id) => !missingSet.has(id))
      .map((id) => bpMap[id])

    if (isDesktop) {
      if (missingSet.has('steelPath')) {
        const sortie = bpMap.sortie
        const cand: SavedCardLayout = {
          ...defaults.steelPath,
          x: 9,
          y: sortie.y,
          w: defaults.steelPath.w,
          h: sortie.h,
        }
        const overlaps = longtermExisting.some((item) =>
          layoutRectsOverlap(cand, item),
        )
        if (!overlaps) {
          bpMap.steelPath = cand
        } else {
          const maxBottom = longtermExisting.reduce(
            (m, it) => Math.max(m, it.y + it.h),
            0,
          )
          bpMap.steelPath = {
            ...defaults.steelPath,
            x: 0,
            y: Math.min(GRID_MAX_Y, maxBottom),
          }
        }
      }

      // 将 nightwave(6) + syndicates(6) 同行并排插入 voidTrader 原位置上方，顺移 voidTrader 及更下方卡片
      const needNightwave = missingSet.has('nightwave')
      const needSyndicates = missingSet.has('syndicates')
      if (needNightwave || needSyndicates) {
        const vt = bpMap.voidTrader
        const insertY = vt ? vt.y : defaults.nightwave.y
        const rowH = Math.max(
          needNightwave ? defaults.nightwave.h : 0,
          needSyndicates ? defaults.syndicates.h : 0,
        )

        PAGE_CARD_IDS.longterm.forEach((id) => {
          if (id === 'nightwave' || id === 'syndicates') return
          const item = bpMap[id]
          if (item && item.y >= insertY) {
            bpMap[id] = {
              ...item,
              y: Math.min(GRID_MAX_Y, item.y + rowH),
            }
          }
        })

        if (needNightwave) {
          bpMap.nightwave = {
            ...defaults.nightwave,
            x: 0,
            y: Math.min(GRID_MAX_Y, insertY),
            w: defaults.nightwave.w,
            h: rowH,
          }
        }
        if (needSyndicates) {
          bpMap.syndicates = {
            ...defaults.syndicates,
            x: needNightwave ? 6 : 0,
            y: Math.min(GRID_MAX_Y, insertY),
            w: defaults.syndicates.w,
            h: rowH,
          }
        }
      }
    }

    layouts[bp] = resolvePerPageAntiOverlapOrder(bpMap, [], GRID_MAX_Y)
  })

  return layouts
}

const PHASE3_NEW_CARD_IDS: readonly CardId[] = [
  'calendar1999',
  'clanInitiative',
]

/**
 * v34 -> v35 无损增量迁移（安全注入 Phase 3 新增 2 张主卡：calendar1999 / clanInitiative）：
 * - 100% 保留老用户对既有 18 张卡片的自定义排版坐标与尺寸；
 * - 仅对原始存档缺失的新卡按长期信息页安全坐标注入于 voidTrader 上方并顺移 voidTrader 及更下方卡片；
 * - 末尾沿用 resolvePerPageAntiOverlapOrder 分页消解重叠。
 */
export function migrateLayoutsV34ToV35(
  rawLayouts: unknown,
  originalRawLayouts: unknown = rawLayouts,
): AllBreakpointLayouts {
  const originalRecord =
    originalRawLayouts && typeof originalRawLayouts === 'object'
      ? (originalRawLayouts as Partial<
          Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
        >)
      : null

  const layouts = sanitizeAllLayouts(rawLayouts)

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpOriginal = originalRecord?.[bp]
    const hasOriginal = Boolean(bpOriginal && typeof bpOriginal === 'object')
    const missingIds = PHASE3_NEW_CARD_IDS.filter(
      (id) =>
        !hasOriginal ||
        !bpOriginal?.[id] ||
        typeof bpOriginal[id] !== 'object',
    )
    if (missingIds.length === 0) return

    const bpMap = { ...layouts[bp] }
    const defaults = DEFAULT_LAYOUTS[bp]
    const missingSet = new Set<CardId>(missingIds)

    const needCalendar = missingSet.has('calendar1999')
    const needClan = missingSet.has('clanInitiative')
    const vt = bpMap.voidTrader
    const insertY = vt ? vt.y : defaults.calendar1999.y

    const addedH =
      (needCalendar ? defaults.calendar1999.h : 0) +
      (needClan ? defaults.clanInitiative.h : 0)

    if (addedH > 0) {
      PAGE_CARD_IDS.longterm.forEach((id) => {
        if (id === 'calendar1999' || id === 'clanInitiative') return
        const item = bpMap[id]
        if (item && item.y >= insertY) {
          bpMap[id] = {
            ...item,
            y: Math.min(GRID_MAX_Y, item.y + addedH),
          }
        }
      })
    }

    let cursorY = insertY
    if (needCalendar) {
      bpMap.calendar1999 = {
        ...defaults.calendar1999,
        x: 0,
        y: Math.min(GRID_MAX_Y, cursorY),
      }
      cursorY += defaults.calendar1999.h
    }
    if (needClan) {
      bpMap.clanInitiative = {
        ...defaults.clanInitiative,
        x: 0,
        y: Math.min(GRID_MAX_Y, cursorY),
      }
    }

    layouts[bp] = resolvePerPageAntiOverlapOrder(bpMap, [], GRID_MAX_Y)
  })

  return layouts
}

/**
 * v35 -> v36 无损增量迁移（实时信息首行改为 世界状态(6)+虚空裂缝(3)+仲裁(3)，底行警报补全为 6）：
 * - 始终放宽 fissures.minW 至 3，支持 1/4 宽与 1/2 宽自由伸缩；
 * - 仅当用户实时信息页仍处于 v35 默认排布（openWorlds 6 + fissures 6 首行、arbitration 3 + alerts 3 底行）时，
 *   无损将 fissures 缩至 3、arbitration 移至首行右侧 (x=9, w=3)、alerts 扩至半宽 (x=0, w=6)；
 * - 若用户已深度自定义实时信息页排布，则 100% 保留其自定义坐标。
 */
export function migrateLayoutsV35ToV36(
  rawLayouts: unknown,
): AllBreakpointLayouts {
  const layouts = sanitizeAllLayouts(rawLayouts)

  ;(['lg', 'md'] as const).forEach((bp) => {
    const bpMap = { ...layouts[bp] }
    const ow = bpMap.openWorlds
    const fis = bpMap.fissures
    const arbi = bpMap.arbitration
    const alerts = bpMap.alerts

    const isDefaultTopRow =
      ow.x === 0 && ow.y === 0 && ow.w === 6 && fis.x === 6 && fis.y === 0 && fis.w === 6
    const isDefaultBottomArbiAlerts =
      arbi.x === 0 && arbi.w === 3 && alerts.x === 3 && alerts.w === 3 && alerts.y === arbi.y

    if (isDefaultTopRow && isDefaultBottomArbiAlerts) {
      bpMap.fissures = {
        ...fis,
        x: 6,
        y: 0,
        w: 3,
      }
      bpMap.arbitration = {
        ...arbi,
        x: 9,
        y: 0,
        w: 3,
        h: fis.h,
      }
      bpMap.alerts = {
        ...alerts,
        x: 0,
        w: 6,
      }
      layouts[bp] = resolvePerPageAntiOverlapOrder(bpMap, [], GRID_MAX_Y)
    }
  })

  return layouts
}

/**
 * 执行 v12..v35 → v36 全量链式布局迁移（严禁跳级，确保任意历史版本存档无损升级）
 */
export function migrateLayoutsChainToLatest(
  rawLayouts: unknown,
  sourceVersion: number,
  cardVisibility?: Partial<Record<CardId, boolean>>,
): AllBreakpointLayouts {
  if (sourceVersion >= LAYOUT_SCHEMA_VERSION) {
    return sanitizeAllLayouts(rawLayouts)
  }
  if (sourceVersion < 12) {
    return cloneDefaultLayouts()
  }

  let current: unknown = rawLayouts
  if (sourceVersion <= 12) current = migrateLayoutsV12ToV13(current)
  if (sourceVersion <= 13) current = migrateLayoutsV13ToV14(current)
  if (sourceVersion <= 14) current = migrateLayoutsV14ToV15(current)
  if (sourceVersion <= 15) current = migrateLayoutsV15ToV16(current)
  if (sourceVersion <= 16) current = migrateLayoutsV16ToV17(current)
  if (sourceVersion <= 17) current = migrateLayoutsV17ToV18(current, rawLayouts)
  if (sourceVersion <= 18) current = migrateLayoutsV18ToV19(current)
  if (sourceVersion <= 19) current = migrateLayoutsV19ToV20(current)
  if (sourceVersion <= 20) current = migrateLayoutsV20ToV21(current)
  if (sourceVersion <= 21) current = migrateLayoutsV21ToV22(current)
  if (sourceVersion <= 22) current = migrateLayoutsV22ToV23(current)
  if (sourceVersion <= 23) current = migrateLayoutsV23ToV24(current)
  if (sourceVersion <= 24) current = migrateLayoutsV24ToV25(current)
  if (sourceVersion <= 25) current = migrateLayoutsV25ToV26(current, rawLayouts)
  if (sourceVersion <= 26) current = migrateLayoutsV26ToV27(current)
  if (sourceVersion <= 27) current = migrateLayoutsV27ToV28(current)
  if (sourceVersion <= 28) current = migrateLayoutsV28ToV29(current)
  if (sourceVersion <= 29) current = migrateLayoutsV29ToV30(current)
  if (sourceVersion <= 30) {
    current = migrateLayoutsV30ToV31(current, rawLayouts, cardVisibility)
  }
  if (sourceVersion <= 31) {
    current = migrateLayoutsV31ToV32(current)
  }
  if (sourceVersion <= 32) {
    current = migrateLayoutsV32ToV33(current)
  } else {
    if (sourceVersion === 33) {
      current = migrateLayoutsV33ToV34(current, rawLayouts)
    }
    if (sourceVersion <= 34) {
      current = migrateLayoutsV34ToV35(current, rawLayouts)
    }
    if (sourceVersion <= 35) {
      current = migrateLayoutsV35ToV36(current)
    }
  }
  return current as AllBreakpointLayouts
}
