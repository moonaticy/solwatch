/**
 * M7.8：Moonrona 分项 JSON 配置备份、校验解析与 0ms 无刷新热应用引擎
 *
 * 严格隔离规范：
 * 1. 仅持久化 4 个可独立勾选的核心配置分项（layout / theme / alerts / circuitMastered）；
 * 2. 严禁混入易失静态表与 API 缓存（wf-status-hub-export-* / baro-names-v2 / baro-last-manifest-v1 / weekly-check-v1:* / theme-cache-v1）；
 * 3. 全站备份时间与文件名时间戳严格按北京时间（UTC+8 / Asia/Shanghai）生成；
 * 4. layout 与 theme 严格物理字段解耦，导入任一分项绝不误伤其他分项。
 */

import {
  getAllCircuitKeys,
  resolveCanonicalCircuitKey,
} from '../data/circuitRotations'
import {
  getCoreVendorWeaponKeys,
  resolveCanonicalVendorWeaponKey,
} from '../data/vendorWeapons'
import {
  getCircuitMasteredData,
  importCircuitMastered,
  type CircuitMasteredImportMode,
} from '../hooks/useCircuitTracker'
import {
  getVendorMaxedData,
  importVendorMaxed,
  type VendorMaxedImportMode,
} from '../hooks/useVendorMaxedTracker'
import { applyThemeToDocument } from '../hooks/useThemeEffect'
import type {
  AlertRule,
  BaroAlertConfig,
  CircuitAlertConfig,
  QuietHoursConfig,
} from '../services/alertEngine'
import {
  exportCustomAudioDataUrl,
  importCustomAudioFromDataUrl,
  type CustomAudioMeta,
} from '../services/customAudioStorage'
import type { SoundPresetId } from '../services/notifier'
import type {
  BaseSyndicateTag,
  OpenWorldId,
} from '../services/parsers/types'
import {
  CARD_IDS,
  GRID_BREAKPOINT_KEYS,
  LAYOUT_SCHEMA_VERSION,
  isCardId,
  type AllBreakpointLayouts,
  type ArbitrationFilterTarget,
  type ArbitrationUpcomingCount,
  type ArchimedeaConfig,
  type ArchimedeaDifficulty,
  type ArchimedeaGroupConfig,
  type AreaBountiesConfig,
  type Calendar1999Config,
  type CardId,
  type CircuitConfig,
  type CircuitTrackMode,
  type DashboardPageId,
  type FissureFilterPrefs,
  type FornaxBountiesConfig,
  type PlainBountiesConfig,
  type ScenePreset,
  type VendorWeaponsGroupConfig,
  type VoidTraderConfig,
} from '../store/defaultLayouts'
import {
  ALERT_STORAGE_VERSION,
  sanitizeAlertBackupSlice,
  useAlertStore,
} from '../store/useAlertStore'
import {
  cardVisibilityToHiddenCards,
  useLayoutStore,
  type ThemeMode,
} from '../store/useLayoutStore'
import {
  PALETTE_PRESET_MAP,
  isBuiltinPaletteId,
  type CustomPalette,
  type PaletteMood,
  type SemanticToneMode,
  type SurfaceTint,
} from '../theme/palettes'
import {
  formatBeijingBackupDateTime,
  formatBeijingBackupFilenameStamp,
  isValidTimestampMs,
} from './time'

export const BACKUP_APP_ID = 'moonrona-warframe-hub' as const
export const BACKUP_FORMAT_VERSION = 1 as const
export const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024 // 5MB，兼容自定义本地提示音

export type BackupSectionKey =
  | 'layout'
  | 'theme'
  | 'alerts'
  | 'circuitMastered'
  | 'vendorMaxed'

export const ALL_BACKUP_SECTIONS: readonly BackupSectionKey[] = [
  'layout',
  'theme',
  'alerts',
  'circuitMastered',
  'vendorMaxed',
]

export const BACKUP_SECTION_LABELS: Record<BackupSectionKey, string> = {
  layout: '页面布局',
  theme: '主题配色',
  alerts: '提醒设置',
  circuitMastered: '回廊永久图鉴',
  vendorMaxed: '信条与终幕图鉴',
}

export interface LayoutBackupSection {
  schemaVersion: number
  activePage?: DashboardPageId
  layouts: AllBreakpointLayouts
  hiddenCards: CardId[]
  cardVisibility: Record<CardId, boolean>
  hideEditButtons: boolean
  hideCardEditButtons: boolean
  showLeftToc?: boolean
  rowAlignMode?: boolean
  directOfficialSource?: boolean
  rowAlignPinnedH?: Partial<Record<CardId, number>>
  openWorldVisibility: Record<OpenWorldId, boolean>
  openWorldOrder: OpenWorldId[]
  openWorldShowEcology: boolean
  fissurePrefs: FissureFilterPrefs
  arbitrationUpcomingCount: ArbitrationUpcomingCount
  arbitrationFilterTargets?: ArbitrationFilterTarget[]
  sortieShowLevelRange: boolean
  incursionsCheckEnabled: boolean
  watchedSyndicates?: BaseSyndicateTag[]
  voidTraderConfig: VoidTraderConfig
  circuitConfig: CircuitConfig
  archimedeaConfig: ArchimedeaConfig
  calendar1999Config?: Calendar1999Config
  /** @deprecated 历史存档兼容字段（M7.7-fix 起科研固定精英视图，导出不再主动写入） */
  deepArchimedeaDifficulty?: ArchimedeaDifficulty
  /** @deprecated 历史存档兼容字段（M7.7-fix 起科研固定精英视图，导出不再主动写入） */
  temporalArchimedeaDifficulty?: ArchimedeaDifficulty
  circuitSingleMode: CircuitTrackMode
  areaBountiesConfig: AreaBountiesConfig
  fornaxBountiesConfig?: FornaxBountiesConfig
  plainBountiesConfig: PlainBountiesConfig
  archimedeaGroupConfig: ArchimedeaGroupConfig
  vendorWeaponsGroupConfig?: VendorWeaponsGroupConfig
  scenePresets: ScenePreset[]
  activeScenePresetId: string | null
}

export interface ThemeBackupSection {
  themeMode: ThemeMode
  paletteId: string
  customPalettes: CustomPalette[]
  paletteMood?: PaletteMood
  surfaceTint?: SurfaceTint
  semanticToneMode?: SemanticToneMode | null
}

export interface AlertsBackupSection {
  soundPreset: SoundPresetId
  volume: number
  muted: boolean
  customAudioMeta: CustomAudioMeta | null
  customAudioDataUrl?: string | null
  quietConfig: QuietHoursConfig
  baroAlert?: BaroAlertConfig
  circuitAlert?: CircuitAlertConfig
  rules: AlertRule[]
  notifiedEvents?: Record<string, number>
}

export interface CircuitMasteredBackupSection {
  warframes: string[]
  incarnons: string[]
}

export interface VendorMaxedBackupSection {
  tenet: string[]
  coda: string[]
}

export interface MoonronaBackupV1 {
  app: typeof BACKUP_APP_ID
  backupVersion: typeof BACKUP_FORMAT_VERSION
  exportedAt: string
  exportedAtMs: number
  schemaVersions: {
    layout: number
    alerts: number
  }
  sections: {
    layout?: LayoutBackupSection
    theme?: ThemeBackupSection
    alerts?: AlertsBackupSection
    circuitMastered?: CircuitMasteredBackupSection
    vendorMaxed?: VendorMaxedBackupSection
  }
}

export interface LayoutSectionSummary {
  schemaVersion: number
  hiddenCount: number
  scenePresetCount: number
  needsMigration: boolean
}

export interface ThemeSectionSummary {
  themeMode: ThemeMode
  themeModeLabel: string
  paletteId: string
  paletteName: string
  customPaletteCount: number
}

export interface AlertsSectionSummary {
  schemaVersion: number
  needsMigration: boolean
  ruleCount: number
  enabledRuleCount: number
  baroAlertEnabled: boolean
  circuitAlertEnabled: boolean
  circuitWatchCount: number
  hasQuietHours: boolean
  hasDnd: boolean
  hasCustomAudio: boolean
}

export interface CircuitMasteredSectionSummary {
  warframeCount: number
  warframeTotal: number
  incarnonCount: number
  incarnonTotal: number
}

export interface VendorMaxedSectionSummary {
  tenetCount: number
  tenetTotal: number
  codaCount: number
  codaTotal: number
}

export interface BackupSummaryMap {
  layout?: LayoutSectionSummary
  theme?: ThemeSectionSummary
  alerts?: AlertsSectionSummary
  circuitMastered?: CircuitMasteredSectionSummary
  vendorMaxed?: VendorMaxedSectionSummary
}

export interface CurrentBackupStats {
  layout: LayoutSectionSummary
  theme: ThemeSectionSummary
  alerts: AlertsSectionSummary
  circuitMastered: CircuitMasteredSectionSummary
  vendorMaxed: VendorMaxedSectionSummary
}

export interface ParsedBackupData {
  backup: MoonronaBackupV1
  exportedAtText: string
  availableSections: BackupSectionKey[]
  summaries: BackupSummaryMap
}

export type ParseBackupResult =
  | { ok: true; data: ParsedBackupData }
  | { ok: false; error: string }

export interface ApplyBackupOptions {
  circuitMasteredMode?: CircuitMasteredImportMode
  vendorMaxedMode?: VendorMaxedImportMode
  themePaletteMode?: 'merge' | 'replace'
}

export interface ApplyBackupResult {
  appliedSections: BackupSectionKey[]
  details: Partial<Record<BackupSectionKey, string>>
}

const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val)
}

function getThemeModeLabel(mode: unknown): {
  mode: ThemeMode
  label: string
} {
  if (mode === 'dark' || mode === 'system' || mode === 'light') {
    return { mode, label: THEME_MODE_LABELS[mode] }
  }
  return { mode: 'light', label: THEME_MODE_LABELS.light }
}

function resolvePaletteDisplayName(
  paletteId: string,
  customPalettes: readonly CustomPalette[],
): string {
  if (isBuiltinPaletteId(paletteId)) {
    return PALETTE_PRESET_MAP[paletteId].name
  }
  const found = customPalettes.find((item) => item.id === paletteId)
  if (found) return found.name
  return PALETTE_PRESET_MAP.sakura.name
}

function getCircuitTotals(): { warframeTotal: number; incarnonTotal: number } {
  return {
    warframeTotal: getAllCircuitKeys('normal').length,
    incarnonTotal: getAllCircuitKeys('steel').length,
  }
}

function getVendorMaxedTotals(): { tenetTotal: number; codaTotal: number } {
  return {
    tenetTotal: getCoreVendorWeaponKeys('tenet').length,
    codaTotal: getCoreVendorWeaponKeys('coda').length,
  }
}

/** 读取当前本地各分项的实时统计微标（供导出面板即时展示） */
export function getCurrentBackupStats(): CurrentBackupStats {
  const layoutState = useLayoutStore.getState()
  const alertState = useAlertStore.getState()
  const mastered = getCircuitMasteredData()
  const vendorMaxed = getVendorMaxedData()
  const { warframeTotal, incarnonTotal } = getCircuitTotals()
  const { tenetTotal, codaTotal } = getVendorMaxedTotals()

  const hiddenCount = cardVisibilityToHiddenCards(
    layoutState.cardVisibility,
  ).length
  const modeInfo = getThemeModeLabel(layoutState.themeMode)
  const paletteName = resolvePaletteDisplayName(
    layoutState.activePaletteId,
    layoutState.customPalettes,
  )

  return {
    layout: {
      schemaVersion: layoutState.layoutSchemaVersion,
      hiddenCount,
      scenePresetCount: layoutState.scenePresets.length,
      needsMigration: false,
    },
    theme: {
      themeMode: modeInfo.mode,
      themeModeLabel: modeInfo.label,
      paletteId: layoutState.activePaletteId,
      paletteName,
      customPaletteCount: layoutState.customPalettes.length,
    },
    alerts: {
      schemaVersion: ALERT_STORAGE_VERSION,
      needsMigration: false,
      ruleCount: alertState.rules.length,
      enabledRuleCount: alertState.rules.filter((r) => r.enabled).length,
      baroAlertEnabled:
        alertState.baroAlert.enabled &&
        (alertState.baroAlert.notifyOnArrival ||
          alertState.baroAlert.notifyBeforeDeparture),
      circuitAlertEnabled: alertState.circuitAlert.enabled,
      circuitWatchCount:
        alertState.circuitAlert.watchedWarframes.length +
        alertState.circuitAlert.watchedIncarnons.length,
      hasQuietHours: alertState.quietConfig.quietHoursEnabled,
      hasDnd: alertState.quietConfig.dndEnabled,
      hasCustomAudio: Boolean(alertState.customAudioMeta),
    },
    circuitMastered: {
      warframeCount: mastered.warframes.length,
      warframeTotal,
      incarnonCount: mastered.incarnons.length,
      incarnonTotal,
    },
    vendorMaxed: {
      tenetCount: vendorMaxed.tenet.length,
      tenetTotal,
      codaCount: vendorMaxed.coda.length,
      codaTotal,
    },
  }
}

/** 按勾选分项构建标准化 MoonronaBackupV1 载荷 */
export async function buildBackupPayload(
  selectedSections: readonly BackupSectionKey[],
  nowMs: number = Date.now(),
): Promise<MoonronaBackupV1> {
  const sectionSet = new Set<BackupSectionKey>(selectedSections)
  const sections: MoonronaBackupV1['sections'] = {}

  const layoutState = useLayoutStore.getState()

  if (sectionSet.has('layout')) {
    const hiddenCards = cardVisibilityToHiddenCards(layoutState.cardVisibility)
    sections.layout = {
      schemaVersion: layoutState.layoutSchemaVersion,
      activePage: layoutState.activePage,
      layouts: layoutState.layouts,
      hiddenCards,
      cardVisibility: { ...layoutState.cardVisibility },
      hideEditButtons: layoutState.hideCardEditButtons,
      hideCardEditButtons: layoutState.hideCardEditButtons,
      showLeftToc: layoutState.showLeftToc,
      rowAlignMode: layoutState.rowAlignMode,
      directOfficialSource: layoutState.directOfficialSource,
      rowAlignPinnedH: { ...layoutState.rowAlignPinnedH },
      openWorldVisibility: { ...layoutState.openWorldVisibility },
      openWorldOrder: [...layoutState.openWorldOrder],
      openWorldShowEcology: layoutState.openWorldShowEcology,
      fissurePrefs: {
        ...layoutState.fissurePrefs,
        visibleCategories: [...layoutState.fissurePrefs.visibleCategories],
        highlightedMissions: [...layoutState.fissurePrefs.highlightedMissions],
      },
      arbitrationUpcomingCount: layoutState.arbitrationUpcomingCount,
      arbitrationFilterTargets: layoutState.arbitrationFilterTargets.map(
        (target) => ({ ...target }),
      ),
      sortieShowLevelRange: layoutState.sortieShowLevelRange,
      incursionsCheckEnabled: layoutState.incursionsCheckEnabled,
      watchedSyndicates: [...layoutState.watchedSyndicates],
      voidTraderConfig: { ...layoutState.voidTraderConfig },
      circuitConfig: { ...layoutState.circuitConfig },
      archimedeaConfig: { ...layoutState.archimedeaConfig },
      calendar1999Config: { ...layoutState.calendar1999Config },
      circuitSingleMode: layoutState.circuitSingleMode,
      areaBountiesConfig: {
        ...layoutState.areaBountiesConfig,
        order: [...layoutState.areaBountiesConfig.order],
        hidden: [...layoutState.areaBountiesConfig.hidden],
        highlightedMissions: [
          ...layoutState.areaBountiesConfig.highlightedMissions,
        ],
        subFilters: {
          zariman: {
            ...layoutState.areaBountiesConfig.subFilters.zariman,
            focusRewards: [
              ...layoutState.areaBountiesConfig.subFilters.zariman.focusRewards,
            ],
            blockedRewards: [
              ...layoutState.areaBountiesConfig.subFilters.zariman
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.areaBountiesConfig.subFilters.zariman.blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.areaBountiesConfig.subFilters.zariman
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.areaBountiesConfig.subFilters.zariman
                .highlightedMissions !== null
                ? [
                    ...layoutState.areaBountiesConfig.subFilters.zariman
                      .highlightedMissions,
                  ]
                : null,
          },
          sanctum: {
            ...layoutState.areaBountiesConfig.subFilters.sanctum,
            focusRewards: [
              ...layoutState.areaBountiesConfig.subFilters.sanctum.focusRewards,
            ],
            blockedRewards: [
              ...layoutState.areaBountiesConfig.subFilters.sanctum
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.areaBountiesConfig.subFilters.sanctum.blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.areaBountiesConfig.subFilters.sanctum
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.areaBountiesConfig.subFilters.sanctum
                .highlightedMissions !== null
                ? [
                    ...layoutState.areaBountiesConfig.subFilters.sanctum
                      .highlightedMissions,
                  ]
                : null,
          },
          hex: {
            ...layoutState.areaBountiesConfig.subFilters.hex,
            focusRewards: [
              ...layoutState.areaBountiesConfig.subFilters.hex.focusRewards,
            ],
            blockedRewards: [
              ...layoutState.areaBountiesConfig.subFilters.hex.blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.areaBountiesConfig.subFilters.hex.blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.areaBountiesConfig.subFilters.hex.selectedMissions,
            ],
            highlightedMissions:
              layoutState.areaBountiesConfig.subFilters.hex
                .highlightedMissions !== null
                ? [
                    ...layoutState.areaBountiesConfig.subFilters.hex
                      .highlightedMissions,
                  ]
                : null,
          },
        },
      },
      fornaxBountiesConfig: {
        ...layoutState.fornaxBountiesConfig,
        order: [...layoutState.fornaxBountiesConfig.order],
        hidden: [...layoutState.fornaxBountiesConfig.hidden],
        highlightedMissions: [
          ...layoutState.fornaxBountiesConfig.highlightedMissions,
        ],
        subFilters: {
          casino: {
            ...layoutState.fornaxBountiesConfig.subFilters.casino,
            focusRewards: [
              ...layoutState.fornaxBountiesConfig.subFilters.casino
                .focusRewards,
            ],
            blockedRewards: [
              ...layoutState.fornaxBountiesConfig.subFilters.casino
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.fornaxBountiesConfig.subFilters.casino
                .blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.fornaxBountiesConfig.subFilters.casino
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.fornaxBountiesConfig.subFilters.casino
                .highlightedMissions !== null
                ? [
                    ...layoutState.fornaxBountiesConfig.subFilters.casino
                      .highlightedMissions,
                  ]
                : null,
            excludedChallenges: [
              ...layoutState.fornaxBountiesConfig.subFilters.casino
                .excludedChallenges,
            ],
          },
          docks: {
            ...layoutState.fornaxBountiesConfig.subFilters.docks,
            focusRewards: [
              ...layoutState.fornaxBountiesConfig.subFilters.docks.focusRewards,
            ],
            blockedRewards: [
              ...layoutState.fornaxBountiesConfig.subFilters.docks
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.fornaxBountiesConfig.subFilters.docks.blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.fornaxBountiesConfig.subFilters.docks
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.fornaxBountiesConfig.subFilters.docks
                .highlightedMissions !== null
                ? [
                    ...layoutState.fornaxBountiesConfig.subFilters.docks
                      .highlightedMissions,
                  ]
                : null,
            excludedChallenges: [
              ...layoutState.fornaxBountiesConfig.subFilters.docks
                .excludedChallenges,
            ],
          },
          junkyard: {
            ...layoutState.fornaxBountiesConfig.subFilters.junkyard,
            focusRewards: [
              ...layoutState.fornaxBountiesConfig.subFilters.junkyard
                .focusRewards,
            ],
            blockedRewards: [
              ...layoutState.fornaxBountiesConfig.subFilters.junkyard
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.fornaxBountiesConfig.subFilters.junkyard
                .blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.fornaxBountiesConfig.subFilters.junkyard
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.fornaxBountiesConfig.subFilters.junkyard
                .highlightedMissions !== null
                ? [
                    ...layoutState.fornaxBountiesConfig.subFilters.junkyard
                      .highlightedMissions,
                  ]
                : null,
            excludedChallenges: [
              ...layoutState.fornaxBountiesConfig.subFilters.junkyard
                .excludedChallenges,
            ],
          },
        },
      },
      plainBountiesConfig: {
        ...layoutState.plainBountiesConfig,
        order: [...layoutState.plainBountiesConfig.order],
        hidden: [...layoutState.plainBountiesConfig.hidden],
        highlightedMissions: [
          ...layoutState.plainBountiesConfig.highlightedMissions,
        ],
        subFilters: {
          cetus: {
            ...layoutState.plainBountiesConfig.subFilters.cetus,
            focusRewards: [
              ...layoutState.plainBountiesConfig.subFilters.cetus.focusRewards,
            ],
            blockedRewards: [
              ...layoutState.plainBountiesConfig.subFilters.cetus
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.plainBountiesConfig.subFilters.cetus.blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.plainBountiesConfig.subFilters.cetus
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.plainBountiesConfig.subFilters.cetus
                .highlightedMissions !== null
                ? [
                    ...layoutState.plainBountiesConfig.subFilters.cetus
                      .highlightedMissions,
                  ]
                : null,
          },
          solaris: {
            ...layoutState.plainBountiesConfig.subFilters.solaris,
            focusRewards: [
              ...layoutState.plainBountiesConfig.subFilters.solaris
                .focusRewards,
            ],
            blockedRewards: [
              ...layoutState.plainBountiesConfig.subFilters.solaris
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.plainBountiesConfig.subFilters.solaris
                .blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.plainBountiesConfig.subFilters.solaris
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.plainBountiesConfig.subFilters.solaris
                .highlightedMissions !== null
                ? [
                    ...layoutState.plainBountiesConfig.subFilters.solaris
                      .highlightedMissions,
                  ]
                : null,
          },
          deimos: {
            ...layoutState.plainBountiesConfig.subFilters.deimos,
            focusRewards: [
              ...layoutState.plainBountiesConfig.subFilters.deimos.focusRewards,
            ],
            blockedRewards: [
              ...layoutState.plainBountiesConfig.subFilters.deimos
                .blockedRewards,
            ],
            blockedKinds: [
              ...layoutState.plainBountiesConfig.subFilters.deimos.blockedKinds,
            ],
            selectedMissions: [
              ...layoutState.plainBountiesConfig.subFilters.deimos
                .selectedMissions,
            ],
            highlightedMissions:
              layoutState.plainBountiesConfig.subFilters.deimos
                .highlightedMissions !== null
                ? [
                    ...layoutState.plainBountiesConfig.subFilters.deimos
                      .highlightedMissions,
                  ]
                : null,
          },
        },
      },
      archimedeaGroupConfig: {
        ...layoutState.archimedeaGroupConfig,
        order: [...layoutState.archimedeaGroupConfig.order],
        hidden: [...layoutState.archimedeaGroupConfig.hidden],
      },
      vendorWeaponsGroupConfig: {
        ...layoutState.vendorWeaponsGroupConfig,
        order: [...layoutState.vendorWeaponsGroupConfig.order],
        hidden: [...layoutState.vendorWeaponsGroupConfig.hidden],
      },
      scenePresets: layoutState.scenePresets.map((preset) => ({
        ...preset,
        hiddenCards: [...preset.hiddenCards],
      })),
      activeScenePresetId: layoutState.activeScenePresetId,
    }
  }

  if (sectionSet.has('theme')) {
    sections.theme = {
      themeMode: layoutState.themeMode,
      paletteId: layoutState.activePaletteId,
      customPalettes: layoutState.customPalettes.map((palette) => ({
        ...palette,
      })),
      paletteMood: layoutState.paletteMood,
      surfaceTint: layoutState.surfaceTint,
      semanticToneMode: layoutState.semanticToneMode,
    }
  }

  if (sectionSet.has('alerts')) {
    const alertState = useAlertStore.getState()
    const customAudioDataUrl = alertState.customAudioMeta
      ? await exportCustomAudioDataUrl()
      : null

    sections.alerts = {
      soundPreset: alertState.soundPreset,
      volume: alertState.volume,
      muted: alertState.muted,
      customAudioMeta: alertState.customAudioMeta
        ? { ...alertState.customAudioMeta }
        : null,
      ...(customAudioDataUrl ? { customAudioDataUrl } : {}),
      quietConfig: { ...alertState.quietConfig },
      baroAlert: { ...alertState.baroAlert },
      circuitAlert: {
        ...alertState.circuitAlert,
        watchedWarframes: [...alertState.circuitAlert.watchedWarframes],
        watchedIncarnons: [...alertState.circuitAlert.watchedIncarnons],
      },
      rules: alertState.rules.map((rule) => {
        if (rule.category === 'openWorld' && rule.worldId === 'duviri') {
          return {
            ...rule,
            duviriIslands: [...(rule.duviriIslands ?? [])],
            duviriMoods: [...(rule.duviriMoods ?? [])],
          }
        }
        if (rule.category === 'areaBounty') {
          return {
            ...rule,
            excludedChallenges: [...(rule.excludedChallenges ?? [])],
          }
        }
        if (rule.category === 'fornaxBounty') {
          return {
            ...rule,
            excludedChallenges: [...(rule.excludedChallenges ?? [])],
          }
        }
        if (rule.category === 'sortie') {
          return {
            ...rule,
            excludedMissions: [...(rule.excludedMissions ?? [])],
          }
        }
        if (rule.category === 'weeklyTodo') {
          return {
            ...rule,
            targets: [...rule.targets],
          }
        }
        return { ...rule }
      }),
      notifiedEvents: { ...alertState.notifiedEvents },
    }
  }

  if (sectionSet.has('circuitMastered')) {
    const mastered = getCircuitMasteredData()
    sections.circuitMastered = {
      warframes: [...mastered.warframes],
      incarnons: [...mastered.incarnons],
    }
  }

  if (sectionSet.has('vendorMaxed')) {
    const maxed = getVendorMaxedData()
    sections.vendorMaxed = {
      tenet: [...maxed.tenet],
      coda: [...maxed.coda],
    }
  }

  return {
    app: BACKUP_APP_ID,
    backupVersion: BACKUP_FORMAT_VERSION,
    exportedAt: formatBeijingBackupDateTime(nowMs),
    exportedAtMs: nowMs,
    schemaVersions: {
      layout: LAYOUT_SCHEMA_VERSION,
      alerts: ALERT_STORAGE_VERSION,
    },
    sections,
  }
}

/** 序列化勾选分项为 2 空格缩进 JSON 并触发浏览器下载（严格北京时间文件名） */
export async function exportBackupToFile(
  selectedSections: readonly BackupSectionKey[],
): Promise<{ fileName: string; backup: MoonronaBackupV1 }> {
  const nowMs = Date.now()
  const backup = await buildBackupPayload(selectedSections, nowMs)
  const fileName = `solwatch-backup-${formatBeijingBackupFilenameStamp(nowMs)}.json`
  const jsonText = JSON.stringify(backup, null, 2)

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([jsonText], {
      type: 'application/json;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return { fileName, backup }
}

function countHiddenCardsFromRawLayout(raw: Record<string, unknown>): number {
  if (isPlainRecord(raw.cardVisibility)) {
    let count = 0
    for (const id of CARD_IDS) {
      if (raw.cardVisibility[id] === false) count += 1
    }
    return count
  }
  if (Array.isArray(raw.hiddenCards)) {
    const seen = new Set<CardId>()
    for (const item of raw.hiddenCards) {
      if (typeof item === 'string' && isCardId(item)) {
        seen.add(item)
      }
    }
    return seen.size
  }
  return 0
}

function countValidCircuitKeys(
  track: 'normal' | 'steel',
  raw: unknown,
): number {
  if (!Array.isArray(raw)) return 0
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const canonical = resolveCanonicalCircuitKey(track, item)
    if (canonical) seen.add(canonical)
  }
  return seen.size
}

function countValidVendorMaxedKeys(
  vendor: 'tenet' | 'coda',
  raw: unknown,
): number {
  if (!Array.isArray(raw)) return 0
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const canonical = resolveCanonicalVendorWeaponKey(vendor, item)
    if (canonical) seen.add(canonical)
  }
  return seen.size
}

/**
 * 严格解析并预检备份 JSON 文本，绝不抛出未捕获异常；
 * 返回清晰的简短中文错误原因，或完整可视化统计摘要。
 */
export function parseBackupFile(rawText: string): ParseBackupResult {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    return { ok: false, error: '备份文件内容为空，请重新选择有效的 JSON 文件。' }
  }

  let parsedUnknown: unknown
  try {
    parsedUnknown = JSON.parse(rawText)
  } catch {
    return {
      ok: false,
      error: '文件不是合法的 JSON 格式，可能已损坏或内容不完整。',
    }
  }

  if (!isPlainRecord(parsedUnknown)) {
    return { ok: false, error: '备份文件根节点格式无效，需为 JSON 对象。' }
  }

  if (
    parsedUnknown.app !== BACKUP_APP_ID &&
    parsedUnknown.app !== 'solwatch-warframe-hub'
  ) {
    return {
      ok: false,
      error: '该文件不是 Solwatch（或旧版 Moonrona）配置备份文件，请确认文件来源。',
    }
  }

  if (parsedUnknown.backupVersion !== BACKUP_FORMAT_VERSION) {
    return {
      ok: false,
      error: `不支持的备份格式版本（v${String(parsedUnknown.backupVersion ?? '?')}）。`,
    }
  }

  if (!isPlainRecord(parsedUnknown.sections)) {
    return { ok: false, error: '备份文件缺少有效的配置分项（sections）。' }
  }

  const rawSchemaVersions = isPlainRecord(parsedUnknown.schemaVersions)
    ? parsedUnknown.schemaVersions
    : {}
  const topLayoutVersion =
    typeof rawSchemaVersions.layout === 'number' &&
    Number.isFinite(rawSchemaVersions.layout) &&
    rawSchemaVersions.layout >= 1
      ? Math.round(rawSchemaVersions.layout)
      : LAYOUT_SCHEMA_VERSION
  const topAlertsVersion =
    typeof rawSchemaVersions.alerts === 'number' &&
    Number.isFinite(rawSchemaVersions.alerts) &&
    rawSchemaVersions.alerts >= 1
      ? Math.round(rawSchemaVersions.alerts)
      : ALERT_STORAGE_VERSION

  const rawSections = parsedUnknown.sections
  const availableSections: BackupSectionKey[] = []
  const summaries: BackupSummaryMap = {}
  const validatedSections: MoonronaBackupV1['sections'] = {}

  // 1. 校验 layout 分项
  if (rawSections.layout !== undefined) {
    if (!isPlainRecord(rawSections.layout)) {
      return { ok: false, error: '备份中的「页面布局」分项格式损坏。' }
    }
    const rawLayout = rawSections.layout
    if (!isPlainRecord(rawLayout.layouts)) {
      return { ok: false, error: '「页面布局」分项缺少有效的卡片坐标数据。' }
    }
    const hasAnyBreakpoint = GRID_BREAKPOINT_KEYS.some((bp) =>
      isPlainRecord((rawLayout.layouts as Record<string, unknown>)[bp]),
    )
    if (!hasAnyBreakpoint) {
      return { ok: false, error: '「页面布局」分项不包含任何有效断点布局。' }
    }

    const sectionSchemaVersion =
      typeof rawLayout.schemaVersion === 'number' &&
      Number.isFinite(rawLayout.schemaVersion) &&
      rawLayout.schemaVersion >= 1
        ? Math.round(rawLayout.schemaVersion)
        : topLayoutVersion

    const scenePresetCount = Array.isArray(rawLayout.scenePresets)
      ? rawLayout.scenePresets.filter((item) => isPlainRecord(item)).length
      : 0

    availableSections.push('layout')
    validatedSections.layout = rawLayout as unknown as LayoutBackupSection
    summaries.layout = {
      schemaVersion: sectionSchemaVersion,
      hiddenCount: countHiddenCardsFromRawLayout(rawLayout),
      scenePresetCount,
      needsMigration: sectionSchemaVersion < LAYOUT_SCHEMA_VERSION,
    }
  }

  // 2. 校验 theme 分项
  if (rawSections.theme !== undefined) {
    if (!isPlainRecord(rawSections.theme)) {
      return { ok: false, error: '备份中的「主题配色」分项格式损坏。' }
    }
    const rawTheme = rawSections.theme
    if (
      rawTheme.customPalettes !== undefined &&
      !Array.isArray(rawTheme.customPalettes)
    ) {
      return { ok: false, error: '「主题配色」分项中的自定义色板列表格式无效。' }
    }
    const hasAnyThemeField =
      typeof rawTheme.themeMode === 'string' ||
      typeof rawTheme.paletteId === 'string' ||
      typeof rawTheme.activePaletteId === 'string' ||
      Array.isArray(rawTheme.customPalettes)
    if (!hasAnyThemeField) {
      return { ok: false, error: '「主题配色」分项内容为空或缺少有效字段。' }
    }

    const modeInfo = getThemeModeLabel(rawTheme.themeMode)
    const customPalettes = Array.isArray(rawTheme.customPalettes)
      ? (rawTheme.customPalettes.filter((p) =>
          isPlainRecord(p),
        ) as unknown as CustomPalette[])
      : []
    const paletteId =
      typeof rawTheme.paletteId === 'string'
        ? rawTheme.paletteId
        : typeof rawTheme.activePaletteId === 'string'
          ? rawTheme.activePaletteId
          : 'sakura'

    availableSections.push('theme')
    validatedSections.theme = rawTheme as unknown as ThemeBackupSection
    summaries.theme = {
      themeMode: modeInfo.mode,
      themeModeLabel: modeInfo.label,
      paletteId,
      paletteName: resolvePaletteDisplayName(paletteId, customPalettes),
      customPaletteCount: customPalettes.length,
    }
  }

  // 3. 校验 alerts 分项
  if (rawSections.alerts !== undefined) {
    if (!isPlainRecord(rawSections.alerts)) {
      return { ok: false, error: '备份中的「提醒设置」分项格式损坏。' }
    }
    const rawAlerts = rawSections.alerts
    if (rawAlerts.rules !== undefined && !Array.isArray(rawAlerts.rules)) {
      return { ok: false, error: '「提醒设置」分项中的规则列表格式无效。' }
    }
    const sanitized = sanitizeAlertBackupSlice(rawAlerts, topAlertsVersion)

    availableSections.push('alerts')
    validatedSections.alerts = rawAlerts as unknown as AlertsBackupSection
    summaries.alerts = {
      schemaVersion: topAlertsVersion,
      needsMigration: topAlertsVersion < ALERT_STORAGE_VERSION,
      ruleCount: sanitized.rules.length,
      enabledRuleCount: sanitized.rules.filter((r) => r.enabled).length,
      baroAlertEnabled:
        sanitized.baroAlert.enabled &&
        (sanitized.baroAlert.notifyOnArrival ||
          sanitized.baroAlert.notifyBeforeDeparture),
      circuitAlertEnabled: sanitized.circuitAlert.enabled,
      circuitWatchCount:
        sanitized.circuitAlert.watchedWarframes.length +
        sanitized.circuitAlert.watchedIncarnons.length,
      hasQuietHours: sanitized.quietConfig.quietHoursEnabled,
      hasDnd: sanitized.quietConfig.dndEnabled,
      hasCustomAudio: Boolean(
        sanitized.customAudioMeta ||
          (typeof rawAlerts.customAudioDataUrl === 'string' &&
            rawAlerts.customAudioDataUrl.startsWith('data:audio/')),
      ),
    }
  }

  // 4. 校验 circuitMastered 分项
  if (rawSections.circuitMastered !== undefined) {
    if (!isPlainRecord(rawSections.circuitMastered)) {
      return { ok: false, error: '备份中的「回廊永久图鉴」分项格式损坏。' }
    }
    const rawCircuit = rawSections.circuitMastered
    if (
      (rawCircuit.warframes !== undefined &&
        !Array.isArray(rawCircuit.warframes)) ||
      (rawCircuit.incarnons !== undefined &&
        !Array.isArray(rawCircuit.incarnons))
    ) {
      return {
        ok: false,
        error: '「回廊永久图鉴」分项数据结构无效（需为战甲/灵化数组）。',
      }
    }
    if (
      rawCircuit.warframes === undefined &&
      rawCircuit.incarnons === undefined
    ) {
      return { ok: false, error: '「回廊永久图鉴」分项内容为空。' }
    }

    const { warframeTotal, incarnonTotal } = getCircuitTotals()
    const warframeCount = countValidCircuitKeys('normal', rawCircuit.warframes)
    const incarnonCount = countValidCircuitKeys('steel', rawCircuit.incarnons)

    availableSections.push('circuitMastered')
    validatedSections.circuitMastered = {
      warframes: Array.isArray(rawCircuit.warframes)
        ? rawCircuit.warframes.filter((x): x is string => typeof x === 'string')
        : [],
      incarnons: Array.isArray(rawCircuit.incarnons)
        ? rawCircuit.incarnons.filter((x): x is string => typeof x === 'string')
        : [],
    }
    summaries.circuitMastered = {
      warframeCount,
      warframeTotal,
      incarnonCount,
      incarnonTotal,
    }
  }

  // 5. 校验 vendorMaxed 分项（向后兼容旧版不含此分项的备份文件）
  if (rawSections.vendorMaxed !== undefined) {
    if (!isPlainRecord(rawSections.vendorMaxed)) {
      return { ok: false, error: '备份中的「信条与终幕图鉴」分项格式损坏。' }
    }
    const rawVendor = rawSections.vendorMaxed
    if (
      (rawVendor.tenet !== undefined && !Array.isArray(rawVendor.tenet)) ||
      (rawVendor.coda !== undefined && !Array.isArray(rawVendor.coda))
    ) {
      return {
        ok: false,
        error: '「信条与终幕图鉴」分项数据结构无效（需为信条/终幕数组）。',
      }
    }
    if (rawVendor.tenet === undefined && rawVendor.coda === undefined) {
      return { ok: false, error: '「信条与终幕图鉴」分项内容为空。' }
    }

    const { tenetTotal, codaTotal } = getVendorMaxedTotals()
    const tenetCount = countValidVendorMaxedKeys('tenet', rawVendor.tenet)
    const codaCount = countValidVendorMaxedKeys('coda', rawVendor.coda)

    availableSections.push('vendorMaxed')
    validatedSections.vendorMaxed = {
      tenet: Array.isArray(rawVendor.tenet)
        ? rawVendor.tenet.filter((x): x is string => typeof x === 'string')
        : [],
      coda: Array.isArray(rawVendor.coda)
        ? rawVendor.coda.filter((x): x is string => typeof x === 'string')
        : [],
    }
    summaries.vendorMaxed = {
      tenetCount,
      tenetTotal,
      codaCount,
      codaTotal,
    }
  }

  if (availableSections.length === 0) {
    return { ok: false, error: '该备份文件中不包含任何可恢复的配置分项。' }
  }

  const exportedAtMs =
    typeof parsedUnknown.exportedAtMs === 'number' &&
    isValidTimestampMs(parsedUnknown.exportedAtMs)
      ? Math.trunc(parsedUnknown.exportedAtMs)
      : Date.now()

  const exportedAtText =
    typeof parsedUnknown.exportedAtMs === 'number' &&
    isValidTimestampMs(parsedUnknown.exportedAtMs)
      ? formatBeijingBackupDateTime(parsedUnknown.exportedAtMs)
      : typeof parsedUnknown.exportedAt === 'string' &&
          parsedUnknown.exportedAt.trim().length > 0
        ? parsedUnknown.exportedAt.trim()
        : formatBeijingBackupDateTime(exportedAtMs)

  const normalizedBackup: MoonronaBackupV1 = {
    app: BACKUP_APP_ID,
    backupVersion: BACKUP_FORMAT_VERSION,
    exportedAt: exportedAtText,
    exportedAtMs,
    schemaVersions: {
      layout: topLayoutVersion,
      alerts: topAlertsVersion,
    },
    sections: validatedSections,
  }

  return {
    ok: true,
    data: {
      backup: normalizedBackup,
      exportedAtText,
      availableSections,
      summaries,
    },
  }
}

/**
 * 0ms 无刷新热应用选中的配置分项：
 * - layout：先经既有迁移链无损升至最新 v23，仅写布局与卡片偏好，绝不覆盖主题色板；
 * - theme：写入主题模式、当前色板与 customPalettes，并立即调用 applyThemeToDocument 同步 DOM 与防闪屏缓存；
 * - alerts：经 useAlertStore 清洗/迁移后热更新状态（含自定义提示音恢复），不中断轮询；
 * - circuitMastered：按 merge（默认去重并集）或 replace 写入并通知全部 useSyncExternalStore 订阅者。
 */
export async function applyBackupSections(
  parsed: ParsedBackupData,
  selectedSections: readonly BackupSectionKey[],
  options: ApplyBackupOptions = {},
): Promise<ApplyBackupResult> {
  const selectedSet = new Set<BackupSectionKey>(selectedSections)
  const appliedSections: BackupSectionKey[] = []
  const details: Partial<Record<BackupSectionKey, string>> = {}
  const { sections, schemaVersions } = parsed.backup

  // 1. 页面布局与卡片偏好（严格不动主题色板）
  if (selectedSet.has('layout') && sections.layout) {
    const sourceVersion =
      parsed.summaries.layout?.schemaVersion ?? schemaVersions.layout
    useLayoutStore
      .getState()
      .importLayoutOnlySlice(
        sections.layout as unknown as Record<string, unknown>,
        sourceVersion,
      )
    appliedSections.push('layout')
    details.layout =
      sourceVersion < LAYOUT_SCHEMA_VERSION
        ? `已无损迁移 v${sourceVersion} → v${LAYOUT_SCHEMA_VERSION}`
        : `已应用布局 v${LAYOUT_SCHEMA_VERSION}`
  }

  // 2. 主题模式与配色方案（立即同步 DOM CSS 变量与防闪屏缓存，严格不动布局）
  if (selectedSet.has('theme') && sections.theme) {
    const appliedTheme = useLayoutStore
      .getState()
      .importThemeOnlySlice(
        sections.theme as unknown as {
          themeMode?: unknown
          paletteId?: unknown
          activePaletteId?: unknown
          customPalettes?: unknown
          paletteMood?: unknown
          surfaceTint?: unknown
          semanticToneMode?: unknown
        },
        options.themePaletteMode ?? 'merge',
      )
    applyThemeToDocument(
      appliedTheme.themeMode,
      appliedTheme.activePaletteId,
      appliedTheme.customPalettes,
      null,
      {
        paletteMood: appliedTheme.paletteMood,
        surfaceTint: appliedTheme.surfaceTint,
        semanticToneMode: appliedTheme.semanticToneMode,
      },
    )
    appliedSections.push('theme')
    details.theme = `${THEME_MODE_LABELS[appliedTheme.themeMode]} · ${resolvePaletteDisplayName(appliedTheme.activePaletteId, appliedTheme.customPalettes)}`
  }

  // 3. 提醒规则、勿扰与提示音（不中断轮询；音频数据缺失或写入失败时自动安全回退）
  if (selectedSet.has('alerts') && sections.alerts) {
    const rawAlerts = sections.alerts
    let restoredAudioMeta = rawAlerts.customAudioMeta ?? null
    let nextSoundPreset = rawAlerts.soundPreset
    if (restoredAudioMeta) {
      if (
        typeof rawAlerts.customAudioDataUrl === 'string' &&
        rawAlerts.customAudioDataUrl.startsWith('data:audio/')
      ) {
        try {
          const savedMeta = await importCustomAudioFromDataUrl(
            restoredAudioMeta,
            rawAlerts.customAudioDataUrl,
          )
          if (savedMeta) {
            restoredAudioMeta = savedMeta
          } else {
            restoredAudioMeta = null
            if (nextSoundPreset === 'custom') {
              nextSoundPreset = 'chime'
            }
          }
        } catch {
          restoredAudioMeta = null
          if (nextSoundPreset === 'custom') {
            nextSoundPreset = 'chime'
          }
        }
      } else {
        restoredAudioMeta = null
        if (nextSoundPreset === 'custom') {
          nextSoundPreset = 'chime'
        }
      }
    } else if (nextSoundPreset === 'custom') {
      nextSoundPreset = 'chime'
    }

    const appliedAlerts = useAlertStore.getState().importAlertSlice(
      {
        ...rawAlerts,
        soundPreset: nextSoundPreset,
        customAudioMeta: restoredAudioMeta,
      },
      schemaVersions.alerts,
    )
    const watchCount =
      appliedAlerts.circuitAlert.watchedWarframes.length +
      appliedAlerts.circuitAlert.watchedIncarnons.length
    const summaryParts: string[] = [
      `已同步 ${appliedAlerts.rules.length} 条规则`,
    ]
    if (watchCount > 0) {
      summaryParts.push(`回廊关注 ${watchCount} 项`)
    }
    if (schemaVersions.alerts < ALERT_STORAGE_VERSION) {
      summaryParts.push(
        `无损升 v${schemaVersions.alerts} → v${ALERT_STORAGE_VERSION}`,
      )
    }
    appliedSections.push('alerts')
    details.alerts = summaryParts.join(' · ')
  }

  // 4. 无尽回廊永久已毕业图鉴（默认 merge 并集，0ms 同步主卡与日历弹窗）
  if (selectedSet.has('circuitMastered') && sections.circuitMastered) {
    const mode: CircuitMasteredImportMode =
      options.circuitMasteredMode ?? 'merge'
    const updated = importCircuitMastered(sections.circuitMastered, mode)
    const { warframeTotal, incarnonTotal } = getCircuitTotals()
    appliedSections.push('circuitMastered')
    details.circuitMastered = `${mode === 'merge' ? '已合并' : '已覆盖'} · 战甲 ${updated.warframes.length}/${warframeTotal} · 灵化 ${updated.incarnons.length}/${incarnonTotal}`
  }

  // 5. 信条与终幕武器永久已满 60% 图鉴（默认 merge 并集，0ms 同步主卡与图鉴弹窗）
  if (selectedSet.has('vendorMaxed') && sections.vendorMaxed) {
    const mode: VendorMaxedImportMode = options.vendorMaxedMode ?? 'merge'
    const updated = importVendorMaxed(sections.vendorMaxed, mode)
    const { tenetTotal, codaTotal } = getVendorMaxedTotals()
    appliedSections.push('vendorMaxed')
    details.vendorMaxed = `${mode === 'merge' ? '已合并' : '已覆盖'} · 信条 ${updated.tenet.length}/${tenetTotal} · 终幕 ${updated.coda.length}/${codaTotal}`
  }

  return { appliedSections, details }
}
