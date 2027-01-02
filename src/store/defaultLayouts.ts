import type { BountyRewardItemKind } from '../data/bountyRewardCatalog'
import type { VoidTierCode } from '../i18n/zh-CN'
import type { FissureCategory, OpenWorldId } from '../services/parsers/types'

export type CardId =
  | 'openWorlds'
  | 'fissures'
  | 'areaBounties'
  | 'fornaxBounties'
  | 'plainBounties'
  | 'archimedea'
  | 'arbitration'
  | 'alerts'
  | 'invasions'
  | 'sortie'
  | 'incursions'
  | 'syndicates'
  | 'nightwave'
  | 'steelPath'
  | 'calendar1999'
  | 'clanInitiative'
  | 'voidTrader'
  | 'vendorWeapons'
  | 'circuit'
  | 'archonHunt'

export type DashboardPageId = 'realtime' | 'longterm'

export type CardGroup = DashboardPageId

export interface DashboardPageMeta {
  id: DashboardPageId
  label: string
  cardIds: readonly CardId[]
}

export type ArchimedeaDifficulty = 'hard' | 'normal'

export type CircuitTrackMode = 'steel' | 'normal'

export type AreaBountySubId = 'zariman' | 'sanctum' | 'hex'
export type FornaxBountySubId = 'casino' | 'docks' | 'junkyard'
export type PlainBountySubId = 'cetus' | 'solaris' | 'deimos'
export type ArchimedeaSubId = 'deep' | 'temporal'
export type VendorWeaponsSubId = 'tenet' | 'coda'

export type BountyRewardDisplayMode = 'default' | 'important' | 'all'
export type FornaxRewardDisplayMode = 'core' | 'all'
export type BountyFocusMode = 'boost' | 'only'

export type AreaBountyRewardDisplayMode = BountyRewardDisplayMode
export type AreaBountyFocusMode = BountyFocusMode

export interface BountySubFilter {
  /** 自定义关注奖励（去数量前缀规范名，如「阿耶精华」「Gyre 头部 蓝图」） */
  focusRewards: string[]
  /** 关注奖励的显示模式：boost 加强显示效果 | only 只显示该奖励 */
  focusMode: BountyFocusMode
  /** 指定屏蔽的奖励（去数量前缀规范名） */
  blockedRewards: string[]
  /** 按类型屏蔽的奖励分类 */
  blockedKinds: BountyRewardItemKind[]
  /** 子栏持久化「仅显示任务」（空数组表示继承总栏临时筛选） */
  selectedMissions: string[]
  /** 子栏持久化「高亮任务」（null 表示继承总栏；数组表示已单独覆写总栏，含空数组） */
  highlightedMissions: string[] | null
}

export type AreaBountySubFilter = BountySubFilter
export type PlainBountySubFilter = BountySubFilter

export interface FornaxBountySubFilter extends BountySubFilter {
  /** 屏蔽的附加挑战名 */
  excludedChallenges: string[]
}

export type AreaBountySubFiltersMap = Record<AreaBountySubId, BountySubFilter>
export type FornaxBountySubFiltersMap = Record<
  FornaxBountySubId,
  FornaxBountySubFilter
>
export type PlainBountySubFiltersMap = Record<PlainBountySubId, BountySubFilter>

export interface FornaxBountiesConfig {
  order: FornaxBountySubId[]
  hidden: FornaxBountySubId[]
  showChallengeDetails: boolean
  /** 奖励显示模式：core（仅显示核心奖励）| all（展开全部奖励） */
  rewardDisplayMode: FornaxRewardDisplayMode
  /** 大模块级持久化「高亮任务」（子栏未覆写时默认继承） */
  highlightedMissions: string[]
  /** 三个枢纽子栏各自独立的任务/挑战/奖励筛选规则 */
  subFilters: FornaxBountySubFiltersMap
}

export interface AreaBountiesConfig {
  order: AreaBountySubId[]
  hidden: AreaBountySubId[]
  showChallengeDetails: boolean
  /** 奖励显示模式：default（默认均衡排版）| important（仅显示重要奖励）| all（展开全部奖励） */
  rewardDisplayMode: BountyRewardDisplayMode
  /** 兼容字段：与 rewardDisplayMode === 'all' 同步 */
  expandAllRewards: boolean
  showRareRewards: boolean
  showUncommonRewards: boolean
  showCommonRewards: boolean
  /** 大模块级持久化「高亮任务」（子栏未覆写时默认继承） */
  highlightedMissions: string[]
  /** 三个区域子模块各自独立的自定义奖励筛选与屏蔽规则 */
  subFilters: AreaBountySubFiltersMap
}

export interface PlainBountiesConfig {
  order: PlainBountySubId[]
  hidden: PlainBountySubId[]
  /** 奖励显示模式：default（默认均衡排版）| important（仅显示重要奖励）| all（展开全部奖励） */
  rewardDisplayMode: BountyRewardDisplayMode
  /** 兼容字段：与 rewardDisplayMode === 'all' 同步 */
  expandAllRewards: boolean
  showRareRewards: boolean
  showUncommonRewards: boolean
  showCommonRewards: boolean
  /** 大模块级持久化「高亮任务」（子栏未覆写时默认继承） */
  highlightedMissions: string[]
  /** 三个平原子模块各自独立的自定义奖励筛选与屏蔽规则 */
  subFilters: PlainBountySubFiltersMap
}

export interface ArchimedeaGroupConfig {
  order: ArchimedeaSubId[]
  hidden: ArchimedeaSubId[]
}

export interface VendorWeaponsGroupConfig {
  order: VendorWeaponsSubId[]
  hidden: VendorWeaponsSubId[]
}

export interface VoidTraderConfig {
  /** 离开时自动收缩高度 / 到访时自动展开 */
  autoResizeHeight: boolean
  /** 到达态默认高度（4px 网格单位，144 = 560px） */
  activeH: number
  /** 离开态默认收缩高度（4px 网格单位，40 = 144px） */
  awayH: number
  /** 默认隐藏纯外观开关 */
  hideCosmetics: boolean
}

export interface CircuitConfig {
  /** 普通 + 钢铁周常全部勾选完成后自动收缩至极简条，周一重置或取消勾选自动展开 */
  autoCollapseWhenDone: boolean
  /** 展开态默认高度（4px 网格单位，120 = 464px） */
  expandedH: number
  /** 全清收缩态默认高度（4px 网格单位，32 = 112px） */
  collapsedH: number
}

export interface ArchimedeaConfig {
  /** 深层 + 时光均打卡完成后自动收缩为 h = 32（112px）极简横幅，周一刷新或取消勾选自动展开 */
  autoCollapseWhenDone: boolean
  /** 展开态默认高度（4px 网格单位，184 = 720px） */
  expandedH: number
  /** 全清收缩态默认高度（4px 网格单位，32 = 112px） */
  collapsedH: number
  /** 默认在任务偏差与个人负面效果下方直显精简说明 */
  showModifierSummary: boolean
}

export type Calendar1999LayoutDirection = 'vertical' | 'horizontal'

export interface Calendar1999Config {
  /** 是否在 1999 月历卡片正下方内嵌显示 1999 实时赏金 */
  showEmbeddedBounties: boolean
  /** 1999 月历日程排版方向：vertical（4 竖列整框）| horizontal（4 列横排整框） */
  layoutDirection: Calendar1999LayoutDirection
  /** 收起态（仅月历）默认高度（4px 网格单位） */
  compactH: number
  /** 展开态（月历 + 内嵌 1999 赏金）默认高度（4px 网格单位） */
  expandedH: number
}

export type DeimosNarrowTab = 'bounty' | 'vault'

export type GridBreakpoint = 'lg' | 'md' | 'sm' | 'xs'

export const MAX_ARBITRATION_UPCOMING_COUNT = 36

export type ArbitrationUpcomingCount = number

export interface ArbitrationFilterTarget {
  id: string
  /** 是否启用该目标（支持同时添加多个目标并独立开关） */
  enabled: boolean
  /** 任务类型中文名（如「防御」「生存」「中断」），空或 undefined 表示不限 */
  missionType?: string
  /** 阵营名（如「Infested」「Grineer」「Corpus」），空或 undefined 表示不限 */
  faction?: string
  /** 星球中文名（如「谷神星」「赛德娜」），空或 undefined 表示不限 */
  planetName?: string
  /** 具体节点代码（如「SolNode149」），空表示不限 */
  nodeCode?: string
  /** 具体节点中文名（如「Casta」「Seimeni」），用于展示与兜底匹配 */
  nodeName?: string
}

export interface CardMeta {
  id: CardId
  group: CardGroup
  title: string
  description: string
}

export interface CardGroupMeta {
  id: CardGroup
  label: string
  cardIds: readonly CardId[]
}

export interface SavedCardLayout {
  i: CardId
  x: number
  y: number
  w: number
  h: number
  minW: number
  maxW: number
  minH: number
}

export type BreakpointLayoutMap = Record<CardId, SavedCardLayout>
export type AllBreakpointLayouts = Record<GridBreakpoint, BreakpointLayoutMap>

export interface FissureFilterPrefs {
  activeTab: FissureCategory
  selectedTier: VoidTierCode | 'ALL'
  selectedMission: string
  visibleCategories: FissureCategory[]
  defaultTab: FissureCategory
  defaultTier: VoidTierCode | 'ALL'
  defaultMission: string
  /** 持久化「高亮任务」列表（不隐藏其他裂缝，仅醒目凸显匹配任务类型） */
  highlightedMissions: string[]
}

/** 12 列 4px 精细垂直网格 + 同行对齐 + 双页（实时信息 / 长期信息）架构版本号（v36：实时信息首行改为 世界状态(6)+虚空裂缝(3)+仲裁(3)，底行警报扩宽为 6） */
export const LAYOUT_SCHEMA_VERSION = 36

export type BuiltInScenePresetId = 'default' | 'weekly' | 'daily'

export interface BuiltInScenePresetMeta {
  id: BuiltInScenePresetId
  label: string
}

export const BUILTIN_SCENE_PRESETS: readonly BuiltInScenePresetMeta[] = [
  { id: 'default', label: '默认均衡' },
  { id: 'weekly', label: '周一清周常' },
  { id: 'daily', label: '日常刷图' },
]

export const MAX_CUSTOM_SCENE_PRESETS = 5

export interface ScenePreset {
  id: string
  name: string
  layouts: AllBreakpointLayouts
  hiddenCards: CardId[]
  rowAlignPinnedH?: Partial<Record<CardId, number>>
  updatedAtMs: number
}

export const MOBILE_FLOW_BREAKPOINT_PX = 768

export const GRID_BREAKPOINT_KEYS: readonly GridBreakpoint[] = [
  'lg',
  'md',
  'sm',
  'xs',
]

export const GRID_BREAKPOINTS: Record<GridBreakpoint, number> = {
  lg: 1100,
  md: 860,
  sm: 560,
  xs: 0,
}

export const GRID_COLS: Record<GridBreakpoint, number> = {
  lg: 12,
  md: 12,
  sm: 2,
  xs: 1,
}

/** 4px 精细垂直网格步进：rowHeight=4 + marginY=0，卡间 16px 底距由子项 pb-4 提供，卡片实际像素高 pixelHeight = 4 * gridH - 16 */
export const GRID_ROW_HEIGHT = 4
export const GRID_MARGIN: readonly [number, number] = [16, 0]
export const GRID_CARD_GAP_Y = 16
/** v31 (32px 步进) → v32 (4px 步进) 的精确换算倍率（8 × 4px = 32px） */
export const GRID_V31_TO_V32_SCALE = 8
/** 垂直坐标安全上限（对应旧版 1200 × 8） */
export const GRID_MAX_Y = 9600
/** 同行聚合 y 容差（8 格 = 32px，与旧版 <= 1 格完全等价） */
export const ROW_GROUP_Y_TOLERANCE = 8

/** 极简收缩条 / 超紧凑态高度上限（41 格 = 148px，与 deriveHeightTier 的 <= 150px 严格对齐，覆盖旧版 h <= 5） */
export const COLLAPSED_STRIP_MAX_H = 41
/** 虚空商人展开态/高视图高度下限（80 格 = 304px，对应旧版 h >= 10） */
export const VOID_TRADER_TALL_MIN_H = 80

/** 动态高度卡片持久化清洗上下限（4px 网格单位） */
export const VOID_TRADER_ACTIVE_MIN_H = 28
export const VOID_TRADER_ACTIVE_MAX_H = 480
export const VOID_TRADER_AWAY_MIN_H = 28
export const VOID_TRADER_AWAY_MAX_H = 320
export const CIRCUIT_EXPANDED_MIN_H = COLLAPSED_STRIP_MAX_H + 1
export const CIRCUIT_EXPANDED_MAX_H = 320
export const CIRCUIT_COLLAPSED_MIN_H = 28
export const CIRCUIT_COLLAPSED_MAX_H = COLLAPSED_STRIP_MAX_H
export const ARCHIMEDEA_EXPANDED_MIN_H = COLLAPSED_STRIP_MAX_H + 1
export const ARCHIMEDEA_EXPANDED_MAX_H = 480
export const ARCHIMEDEA_COLLAPSED_MIN_H = 28
export const ARCHIMEDEA_COLLAPSED_MAX_H = COLLAPSED_STRIP_MAX_H
export const CALENDAR_1999_COMPACT_MIN_H = 44
export const CALENDAR_1999_COMPACT_MAX_H = 360
export const CALENDAR_1999_EXPANDED_MIN_H = 72
export const CALENDAR_1999_EXPANDED_MAX_H = 480

export function computeGridPixelHeight(gridH: number): number {
  const safeH = Math.max(1, gridH)
  return Math.max(0, GRID_ROW_HEIGHT * safeH - GRID_CARD_GAP_Y)
}

export const CARD_IDS: readonly CardId[] = [
  'openWorlds',
  'fissures',
  'areaBounties',
  'fornaxBounties',
  'plainBounties',
  'arbitration',
  'alerts',
  'invasions',
  'archimedea',
  'circuit',
  'vendorWeapons',
  'archonHunt',
  'incursions',
  'sortie',
  'syndicates',
  'nightwave',
  'steelPath',
  'calendar1999',
  'clanInitiative',
  'voidTrader',
]

export const PAGE_CARD_IDS: Record<DashboardPageId, readonly CardId[]> = {
  realtime: [
    'openWorlds',
    'fissures',
    'areaBounties',
    'fornaxBounties',
    'plainBounties',
    'arbitration',
    'alerts',
    'invasions',
  ],
  longterm: [
    'archimedea',
    'circuit',
    'vendorWeapons',
    'archonHunt',
    'incursions',
    'sortie',
    'syndicates',
    'nightwave',
    'steelPath',
    'calendar1999',
    'clanInitiative',
    'voidTrader',
  ],
}

export const CARD_PAGE_MAP: Record<CardId, DashboardPageId> = {
  openWorlds: 'realtime',
  fissures: 'realtime',
  areaBounties: 'realtime',
  fornaxBounties: 'realtime',
  plainBounties: 'realtime',
  arbitration: 'realtime',
  alerts: 'realtime',
  invasions: 'realtime',
  archimedea: 'longterm',
  circuit: 'longterm',
  vendorWeapons: 'longterm',
  archonHunt: 'longterm',
  incursions: 'longterm',
  sortie: 'longterm',
  syndicates: 'longterm',
  nightwave: 'longterm',
  steelPath: 'longterm',
  calendar1999: 'longterm',
  clanInitiative: 'longterm',
  voidTrader: 'longterm',
}

export const DASHBOARD_PAGES: readonly DashboardPageMeta[] = [
  {
    id: 'realtime',
    label: '实时信息',
    cardIds: PAGE_CARD_IDS.realtime,
  },
  {
    id: 'longterm',
    label: '长期信息',
    cardIds: PAGE_CARD_IDS.longterm,
  },
]

export function isDashboardPageId(val: unknown): val is DashboardPageId {
  return val === 'realtime' || val === 'longterm'
}

export function getCardPage(cardId: CardId): DashboardPageId {
  return CARD_PAGE_MAP[cardId]
}

export const CARD_GROUPS: readonly CardGroupMeta[] = [
  {
    id: 'realtime',
    label: '实时信息',
    cardIds: PAGE_CARD_IDS.realtime,
  },
  {
    id: 'longterm',
    label: '长期信息',
    cardIds: PAGE_CARD_IDS.longterm,
  },
]

export const CARD_META_LIST: readonly CardMeta[] = [
  {
    id: 'openWorlds',
    group: 'realtime',
    title: '世界状态',
    description: '夜灵平野、奥布山谷、魔胎之境、双衍王境实时周期与扎里曼当前派系',
  },
  {
    id: 'fissures',
    group: 'realtime',
    title: '虚空裂缝',
    description: '普通、钢铁与虚空风暴筛选列表',
  },
  {
    id: 'areaBounties',
    group: 'realtime',
    title: '区域赏金',
    description: '扎里曼、解剖圣所与 1999 实时赏金聚合模块',
  },
  {
    id: 'fornaxBounties',
    group: 'realtime',
    title: '熔城赏金',
    description: '终绽休息室、万生巢 90-BF 与长者锈园实时赏金聚合模块',
  },
  {
    id: 'plainBounties',
    group: 'realtime',
    title: '平原赏金',
    description: '夜灵平野、奥布山谷与魔胎之境实时赏金聚合模块',
  },
  {
    id: 'arbitration',
    group: 'realtime',
    title: '仲裁',
    description: '当前整点仲裁节点详情与后续场次预告',
  },
  {
    id: 'alerts',
    group: 'realtime',
    title: '警报',
    description: '全星图限时警报任务、Lotus 的馈赠与剩余倒计时',
  },
  {
    id: 'invasions',
    group: 'realtime',
    title: '入侵',
    description: '阵营拉锯与 Infested 爆发进度、高价值奖励与巨人战舰/利刃豺狼建造进度',
  },
  {
    id: 'archimedea',
    group: 'longterm',
    title: '科研',
    description: '深层科研与时光科研每周三关任务、词条与打卡聚合模块',
  },
  {
    id: 'circuit',
    group: 'longterm',
    title: '无尽回廊',
    description: '每周普通战甲三选与钢铁之路五把灵化之源武器轮换及独立打卡',
  },
  {
    id: 'vendorWeapons',
    group: 'longterm',
    title: '武器兑换',
    description: '艾尔戈·格拉斯（信条）与埃莉诺（终幕）4 天轮换元素效价、52.8% 高亮与 60% 永久图鉴',
  },
  {
    id: 'archonHunt',
    group: 'longterm',
    title: '执刑官猎杀',
    description: '每周执刑官目标、源力石颜色、三阶段任务节点与周一 08:00 自动重置打卡',
  },
  {
    id: 'incursions',
    group: 'longterm',
    title: '钢铁侵袭',
    description: '每日 5 场钢铁侵袭节点与北京时间 08:00 重置倒计时',
  },
  {
    id: 'sortie',
    group: 'longterm',
    title: '突击',
    description: '当日讨伐头目与三阶段环境词条详情',
  },
  {
    id: 'syndicates',
    group: 'longterm',
    title: '集团任务',
    description: '六大基础集团每日节点筛选与北京时间重置倒计时',
  },
  {
    id: 'nightwave',
    group: 'longterm',
    title: '午夜电波任务',
    description: '精英每周、每周与每日电波挑战分组与本地已完成打卡',
  },
  {
    id: 'steelPath',
    group: 'longterm',
    title: '钢铁精华兑换（Teshin）',
    description: 'Teshin 每周钢铁精华特供轮换、下周预告、固定限购打卡与 8 周排期',
  },
  {
    id: 'calendar1999',
    group: 'longterm',
    title: '1999 月历',
    description: '1999 季节日程、生日、二选一奖励与三选一覆写，支持横/竖排切换、内嵌 1999 赏金与跨页联动',
  },
  {
    id: 'clanInitiative',
    group: 'longterm',
    title: '氏族每周倡议',
    description: '氏族每周加成区域、四档积分奖励打卡与下周完整视图切换',
  },
  {
    id: 'voidTrader',
    group: 'longterm',
    title: "虚空商人（Baro Ki'Teer）",
    description: '双周抵达/离开倒计时、全量简中货单分类搜索、双货币算账与上期离线回看',
  },
]

export const DEFAULT_AREA_BOUNTIES_ORDER: readonly AreaBountySubId[] = [
  'zariman',
  'sanctum',
  'hex',
]

export const DEFAULT_FORNAX_BOUNTIES_ORDER: readonly FornaxBountySubId[] = [
  'casino',
  'docks',
  'junkyard',
]

export function createDefaultBountySubFilter(): BountySubFilter {
  return {
    focusRewards: [],
    focusMode: 'boost',
    blockedRewards: [],
    blockedKinds: [],
    selectedMissions: [],
    highlightedMissions: null,
  }
}

export function createDefaultFornaxBountySubFilter(): FornaxBountySubFilter {
  return {
    ...createDefaultBountySubFilter(),
    excludedChallenges: [],
  }
}

export const createDefaultAreaBountySubFilter = createDefaultBountySubFilter

export function createDefaultAreaBountySubFilters(): AreaBountySubFiltersMap {
  return {
    zariman: createDefaultBountySubFilter(),
    sanctum: createDefaultBountySubFilter(),
    hex: createDefaultBountySubFilter(),
  }
}

export function createDefaultFornaxBountySubFilters(): FornaxBountySubFiltersMap {
  return {
    casino: createDefaultFornaxBountySubFilter(),
    docks: createDefaultFornaxBountySubFilter(),
    junkyard: createDefaultFornaxBountySubFilter(),
  }
}

export function createDefaultPlainBountySubFilters(): PlainBountySubFiltersMap {
  return {
    cetus: createDefaultBountySubFilter(),
    solaris: createDefaultBountySubFilter(),
    deimos: createDefaultBountySubFilter(),
  }
}

export const DEFAULT_FORNAX_BOUNTIES_CONFIG: FornaxBountiesConfig = {
  order: ['casino', 'docks', 'junkyard'],
  hidden: [],
  showChallengeDetails: true,
  rewardDisplayMode: 'core',
  highlightedMissions: [],
  subFilters: createDefaultFornaxBountySubFilters(),
}

export const DEFAULT_AREA_BOUNTIES_CONFIG: AreaBountiesConfig = {
  order: ['zariman', 'sanctum', 'hex'],
  hidden: [],
  showChallengeDetails: true,
  rewardDisplayMode: 'default',
  expandAllRewards: false,
  showRareRewards: true,
  showUncommonRewards: true,
  showCommonRewards: true,
  highlightedMissions: [],
  subFilters: createDefaultAreaBountySubFilters(),
}

export const DEFAULT_PLAIN_BOUNTIES_ORDER: readonly PlainBountySubId[] = [
  'cetus',
  'solaris',
  'deimos',
]

export const DEFAULT_PLAIN_BOUNTIES_CONFIG: PlainBountiesConfig = {
  order: ['cetus', 'solaris', 'deimos'],
  hidden: [],
  rewardDisplayMode: 'default',
  expandAllRewards: false,
  showRareRewards: true,
  showUncommonRewards: true,
  showCommonRewards: true,
  highlightedMissions: [],
  subFilters: createDefaultPlainBountySubFilters(),
}

export const DEFAULT_ARCHIMEDEA_ORDER: readonly ArchimedeaSubId[] = [
  'deep',
  'temporal',
]

export const DEFAULT_ARCHIMEDEA_GROUP_CONFIG: ArchimedeaGroupConfig = {
  order: ['deep', 'temporal'],
  hidden: [],
}

export const DEFAULT_VENDOR_WEAPONS_ORDER: readonly VendorWeaponsSubId[] = [
  'tenet',
  'coda',
]

export const DEFAULT_VENDOR_WEAPONS_GROUP_CONFIG: VendorWeaponsGroupConfig = {
  order: ['tenet', 'coda'],
  hidden: [],
}

export const DEFAULT_VOID_TRADER_CONFIG: VoidTraderConfig = {
  autoResizeHeight: true,
  activeH: 144,
  awayH: 40,
  hideCosmetics: false,
}

export const DEFAULT_CIRCUIT_CONFIG: CircuitConfig = {
  autoCollapseWhenDone: true,
  expandedH: 120,
  collapsedH: 32,
}

export const DEFAULT_ARCHIMEDEA_CONFIG: ArchimedeaConfig = {
  autoCollapseWhenDone: true,
  expandedH: 184,
  collapsedH: 32,
  showModifierSummary: true,
}

export const DEFAULT_CALENDAR_1999_CONFIG: Calendar1999Config = {
  showEmbeddedBounties: false,
  layoutDirection: 'vertical',
  compactH: 136,
  expandedH: 248,
}

export const OPEN_WORLD_META_LIST: ReadonlyArray<{
  id: OpenWorldId
  label: string
}> = [
  { id: 'cetus', label: '夜灵平野' },
  { id: 'vallis', label: '奥布山谷' },
  { id: 'cambion', label: '魔胎之境' },
  { id: 'duviri', label: '双衍王境' },
  { id: 'zariman', label: '扎里曼' },
]

export const DEFAULT_OPEN_WORLD_ORDER: readonly OpenWorldId[] = [
  'cetus',
  'vallis',
  'cambion',
  'duviri',
  'zariman',
]

export const ALL_FISSURE_CATEGORIES: readonly FissureCategory[] = [
  'normal',
  'steel-path',
  'void-storm',
]

export const ARBITRATION_UPCOMING_COUNT_OPTIONS: readonly ArbitrationUpcomingCount[] =
  [0, 3, 6, 9, 12]

export const COMMON_FISSURE_MISSION_TYPES: readonly string[] = [
  '捕获',
  '歼灭',
  '中断',
  '虚空级联',
  '虚空洪流',
  '虚空覆涌',
  '元素转换',
  '生存',
  '防御',
  '移动防御',
  '救援',
  '破坏',
  '间谍',
  '拦截',
  '挖掘',
  '前哨战',
  '爆发',
  '奥菲斯',
]

export const DEFAULT_CARD_VISIBILITY: Record<CardId, boolean> = {
  openWorlds: true,
  fissures: true,
  areaBounties: true,
  fornaxBounties: true,
  plainBounties: true,
  arbitration: true,
  alerts: true,
  invasions: true,
  archimedea: true,
  circuit: true,
  vendorWeapons: true,
  archonHunt: true,
  incursions: true,
  sortie: true,
  syndicates: true,
  nightwave: true,
  steelPath: true,
  calendar1999: true,
  clanInitiative: true,
  voidTrader: true,
}

export const DEFAULT_OPEN_WORLD_VISIBILITY: Record<OpenWorldId, boolean> = {
  cetus: true,
  vallis: true,
  cambion: true,
  duviri: true,
  zariman: true,
}

export const DEFAULT_FISSURE_PREFS: FissureFilterPrefs = {
  activeTab: 'normal',
  selectedTier: 'ALL',
  selectedMission: 'ALL',
  visibleCategories: ['normal', 'steel-path', 'void-storm'],
  defaultTab: 'normal',
  defaultTier: 'ALL',
  defaultMission: 'ALL',
  highlightedMissions: [],
}

/**
 * 桌面 12 列双页独立默认布局（实时信息 6 张 + 长期信息 7 张，每页各自从 y = 0 起算；4px 步进，pixelHeight = 4 * h - 16）：
 *
 * 【实时信息】
 * - 第 1 行 (y:0,   h:168 / 656px)：世界状态(6×168) + 虚空裂缝(6×168)
 * - 第 2 行 (y:168, h:216 / 848px)：区域赏金(12×216)
 * - 第 3 行 (y:384, h:160 / 624px)：熔城赏金(12×160)
 * - 第 4 行 (y:544, h:208 / 816px)：平原赏金(12×208)
 * - 第 5 行 (y:752, h:120 / 464px)：仲裁(3×120，右侧预留给 Phase 2 警报 3 + 入侵 6)
 *
 * 【长期信息】
 * - 第 1 行 (y:0,   h:184 / 720px)：科研(12×184，全清自动收缩为 12×32 / 112px)
 * - 第 2 行 (y:184, h:120 / 464px)：无尽回廊(6×120) + 武器兑换(6×120)
 * - 第 3 行 (y:304, h:120 / 464px)：执刑官猎杀(3×120) + 钢铁侵袭(3×120) + 突击(3×120，右侧预留给 Phase 2 集团任务 3)
 * - 第 4 行 (y:424, h:144 / 560px)：虚空商人(12×144，离开时自动收缩为 12×40 / 144px)
 */
const DEFAULT_12COL_LAYOUT: BreakpointLayoutMap = {
  // ===== 实时信息 =====
  openWorlds: {
    i: 'openWorlds',
    x: 0,
    y: 0,
    w: 6,
    h: 168,
    minW: 4,
    maxW: 6,
    minH: 44,
  },
  fissures: {
    i: 'fissures',
    x: 6,
    y: 0,
    w: 3,
    h: 168,
    minW: 3,
    maxW: 12,
    minH: 48,
  },
  arbitration: {
    i: 'arbitration',
    x: 9,
    y: 0,
    w: 3,
    h: 168,
    minW: 3,
    maxW: 6,
    minH: 28,
  },
  areaBounties: {
    i: 'areaBounties',
    x: 0,
    y: 168,
    w: 12,
    h: 216,
    minW: 4,
    maxW: 12,
    minH: 48,
  },
  fornaxBounties: {
    i: 'fornaxBounties',
    x: 0,
    y: 384,
    w: 12,
    h: 160,
    minW: 4,
    maxW: 12,
    minH: 48,
  },
  plainBounties: {
    i: 'plainBounties',
    x: 0,
    y: 544,
    w: 12,
    h: 208,
    minW: 4,
    maxW: 12,
    minH: 48,
  },
  alerts: {
    i: 'alerts',
    x: 0,
    y: 752,
    w: 6,
    h: 120,
    minW: 3,
    maxW: 6,
    minH: 28,
  },
  invasions: {
    i: 'invasions',
    x: 6,
    y: 752,
    w: 6,
    h: 120,
    minW: 4,
    maxW: 12,
    minH: 44,
  },

  // ===== 长期信息 =====
  archimedea: {
    i: 'archimedea',
    x: 0,
    y: 0,
    w: 12,
    h: 184,
    minW: 4,
    maxW: 12,
    minH: 28,
  },
  circuit: {
    i: 'circuit',
    x: 0,
    y: 184,
    w: 6,
    h: 120,
    minW: 2,
    maxW: 12,
    minH: 28,
  },
  vendorWeapons: {
    i: 'vendorWeapons',
    x: 6,
    y: 184,
    w: 6,
    h: 120,
    minW: 4,
    maxW: 12,
    minH: 44,
  },
  archonHunt: {
    i: 'archonHunt',
    x: 0,
    y: 304,
    w: 3,
    h: 120,
    minW: 3,
    maxW: 12,
    minH: 28,
  },
  incursions: {
    i: 'incursions',
    x: 3,
    y: 304,
    w: 3,
    h: 120,
    minW: 3,
    maxW: 6,
    minH: 44,
  },
  sortie: {
    i: 'sortie',
    x: 6,
    y: 304,
    w: 3,
    h: 120,
    minW: 3,
    maxW: 6,
    minH: 44,
  },
  steelPath: {
    i: 'steelPath',
    x: 9,
    y: 304,
    w: 3,
    h: 120,
    minW: 3,
    maxW: 12,
    minH: 40,
  },
  nightwave: {
    i: 'nightwave',
    x: 0,
    y: 424,
    w: 6,
    h: 144,
    minW: 4,
    maxW: 12,
    minH: 44,
  },
  syndicates: {
    i: 'syndicates',
    x: 6,
    y: 424,
    w: 6,
    h: 144,
    minW: 3,
    maxW: 12,
    minH: 44,
  },
  calendar1999: {
    i: 'calendar1999',
    x: 0,
    y: 568,
    w: 12,
    h: 136,
    minW: 4,
    maxW: 12,
    minH: 44,
  },
  clanInitiative: {
    i: 'clanInitiative',
    x: 0,
    y: 704,
    w: 12,
    h: 64,
    minW: 4,
    maxW: 12,
    minH: 36,
  },
  voidTrader: {
    i: 'voidTrader',
    x: 0,
    y: 768,
    w: 12,
    h: 144,
    minW: 4,
    maxW: 12,
    minH: 28,
  },
}

const DEFAULT_SM_LAYOUT: BreakpointLayoutMap = {
  // ===== 实时信息 =====
  openWorlds: {
    i: 'openWorlds',
    x: 0,
    y: 0,
    w: 2,
    h: 168,
    minW: 1,
    maxW: 2,
    minH: 44,
  },
  fissures: {
    i: 'fissures',
    x: 0,
    y: 168,
    w: 2,
    h: 168,
    minW: 2,
    maxW: 2,
    minH: 48,
  },
  areaBounties: {
    i: 'areaBounties',
    x: 0,
    y: 336,
    w: 2,
    h: 216,
    minW: 1,
    maxW: 2,
    minH: 48,
  },
  fornaxBounties: {
    i: 'fornaxBounties',
    x: 0,
    y: 552,
    w: 2,
    h: 160,
    minW: 1,
    maxW: 2,
    minH: 48,
  },
  plainBounties: {
    i: 'plainBounties',
    x: 0,
    y: 712,
    w: 2,
    h: 208,
    minW: 1,
    maxW: 2,
    minH: 48,
  },
  arbitration: {
    i: 'arbitration',
    x: 0,
    y: 920,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 28,
  },
  alerts: {
    i: 'alerts',
    x: 1,
    y: 920,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 28,
  },
  invasions: {
    i: 'invasions',
    x: 0,
    y: 1040,
    w: 2,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 44,
  },

  // ===== 长期信息 =====
  archimedea: {
    i: 'archimedea',
    x: 0,
    y: 0,
    w: 2,
    h: 184,
    minW: 1,
    maxW: 2,
    minH: 28,
  },
  circuit: {
    i: 'circuit',
    x: 0,
    y: 184,
    w: 2,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 28,
  },
  vendorWeapons: {
    i: 'vendorWeapons',
    x: 0,
    y: 304,
    w: 2,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 44,
  },
  archonHunt: {
    i: 'archonHunt',
    x: 0,
    y: 424,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 28,
  },
  incursions: {
    i: 'incursions',
    x: 1,
    y: 424,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 44,
  },
  sortie: {
    i: 'sortie',
    x: 0,
    y: 544,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 44,
  },
  steelPath: {
    i: 'steelPath',
    x: 1,
    y: 544,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 2,
    minH: 40,
  },
  nightwave: {
    i: 'nightwave',
    x: 0,
    y: 664,
    w: 2,
    h: 144,
    minW: 1,
    maxW: 2,
    minH: 44,
  },
  syndicates: {
    i: 'syndicates',
    x: 0,
    y: 808,
    w: 2,
    h: 144,
    minW: 1,
    maxW: 2,
    minH: 44,
  },
  calendar1999: {
    i: 'calendar1999',
    x: 0,
    y: 952,
    w: 2,
    h: 136,
    minW: 1,
    maxW: 2,
    minH: 44,
  },
  clanInitiative: {
    i: 'clanInitiative',
    x: 0,
    y: 1088,
    w: 2,
    h: 64,
    minW: 1,
    maxW: 2,
    minH: 36,
  },
  voidTrader: {
    i: 'voidTrader',
    x: 0,
    y: 1152,
    w: 2,
    h: 128,
    minW: 1,
    maxW: 2,
    minH: 28,
  },
}

const DEFAULT_XS_LAYOUT: BreakpointLayoutMap = {
  // ===== 实时信息 =====
  openWorlds: {
    i: 'openWorlds',
    x: 0,
    y: 0,
    w: 1,
    h: 168,
    minW: 1,
    maxW: 1,
    minH: 44,
  },
  fissures: {
    i: 'fissures',
    x: 0,
    y: 168,
    w: 1,
    h: 168,
    minW: 1,
    maxW: 1,
    minH: 48,
  },
  areaBounties: {
    i: 'areaBounties',
    x: 0,
    y: 336,
    w: 1,
    h: 216,
    minW: 1,
    maxW: 1,
    minH: 48,
  },
  fornaxBounties: {
    i: 'fornaxBounties',
    x: 0,
    y: 552,
    w: 1,
    h: 160,
    minW: 1,
    maxW: 1,
    minH: 48,
  },
  plainBounties: {
    i: 'plainBounties',
    x: 0,
    y: 712,
    w: 1,
    h: 208,
    minW: 1,
    maxW: 1,
    minH: 48,
  },
  arbitration: {
    i: 'arbitration',
    x: 0,
    y: 920,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 28,
  },
  alerts: {
    i: 'alerts',
    x: 0,
    y: 1040,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 28,
  },
  invasions: {
    i: 'invasions',
    x: 0,
    y: 1160,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 44,
  },

  // ===== 长期信息 =====
  archimedea: {
    i: 'archimedea',
    x: 0,
    y: 0,
    w: 1,
    h: 184,
    minW: 1,
    maxW: 1,
    minH: 28,
  },
  circuit: {
    i: 'circuit',
    x: 0,
    y: 184,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 28,
  },
  vendorWeapons: {
    i: 'vendorWeapons',
    x: 0,
    y: 304,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 44,
  },
  archonHunt: {
    i: 'archonHunt',
    x: 0,
    y: 424,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 28,
  },
  incursions: {
    i: 'incursions',
    x: 0,
    y: 544,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 44,
  },
  sortie: {
    i: 'sortie',
    x: 0,
    y: 664,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 44,
  },
  steelPath: {
    i: 'steelPath',
    x: 0,
    y: 784,
    w: 1,
    h: 120,
    minW: 1,
    maxW: 1,
    minH: 40,
  },
  nightwave: {
    i: 'nightwave',
    x: 0,
    y: 904,
    w: 1,
    h: 144,
    minW: 1,
    maxW: 1,
    minH: 44,
  },
  syndicates: {
    i: 'syndicates',
    x: 0,
    y: 1048,
    w: 1,
    h: 144,
    minW: 1,
    maxW: 1,
    minH: 44,
  },
  calendar1999: {
    i: 'calendar1999',
    x: 0,
    y: 1192,
    w: 1,
    h: 136,
    minW: 1,
    maxW: 1,
    minH: 44,
  },
  clanInitiative: {
    i: 'clanInitiative',
    x: 0,
    y: 1328,
    w: 1,
    h: 64,
    minW: 1,
    maxW: 1,
    minH: 36,
  },
  voidTrader: {
    i: 'voidTrader',
    x: 0,
    y: 1392,
    w: 1,
    h: 128,
    minW: 1,
    maxW: 1,
    minH: 28,
  },
}

export const DEFAULT_LAYOUTS: AllBreakpointLayouts = {
  lg: DEFAULT_12COL_LAYOUT,
  md: DEFAULT_12COL_LAYOUT,
  sm: DEFAULT_SM_LAYOUT,
  xs: DEFAULT_XS_LAYOUT,
}

export function isCardId(id: string): id is CardId {
  return (CARD_IDS as readonly string[]).includes(id)
}

export function isGridBreakpoint(bp: string): bp is GridBreakpoint {
  return (GRID_BREAKPOINT_KEYS as readonly string[]).includes(bp)
}

export function inferBreakpointFromWidth(width: number): GridBreakpoint {
  if (width >= GRID_BREAKPOINTS.lg) return 'lg'
  if (width >= GRID_BREAKPOINTS.md) return 'md'
  if (width >= GRID_BREAKPOINTS.sm) return 'sm'
  return 'xs'
}

/**
 * 统一的动态子模块列宽引擎（基于 12 列网格体系）：
 * 根据大模块当前网格宽度 gridW 与当前启用的子模块数量 visibleCount，
 * 计算子模块网格列数 cols 与单个子模块分配到的等效宽度单位 subSpan。
 */
export function resolveAggregateSubGrid(
  kind: 'three' | 'two',
  gridW: number,
  visibleCount: number,
  isGridMode: boolean,
): { cols: 1 | 2 | 3; subSpan: number } {
  const safeCount = Math.max(1, visibleCount)
  if (!isGridMode) {
    return { cols: 1, subSpan: 4 }
  }

  let cols: 1 | 2 | 3 = 1
  if (kind === 'three') {
    if (gridW >= 10) {
      cols = Math.min(safeCount, 3) as 1 | 2 | 3
    } else if (gridW >= 6) {
      cols = Math.min(safeCount, 2) as 1 | 2
    } else {
      cols = 1
    }
  } else {
    if (gridW >= 8) {
      cols = Math.min(safeCount, 2) as 1 | 2
    } else {
      cols = 1
    }
  }

  return {
    cols,
    subSpan: gridW / cols,
  }
}

function clampInt(
  val: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback
  return Math.min(max, Math.max(min, Math.round(val)))
}

export interface CardRowGroup {
  id: string
  cardIds: CardId[]
  groupY: number
}

/**
 * 按当前断点布局坐标将可见卡片聚合为视觉行（共享于同行对齐浏览态与左侧常驻目录栏）：
 * - 先按 (y, x) 排序；
 * - 若相邻卡片与当前行首卡 y 差值 <= ROW_GROUP_Y_TOLERANCE 且同行总列宽 <= cols，归入同一行；
 * - 行内卡片按 x 从左到右升序排列，保证浏览态与编辑态行序严格一致。
 */
export function groupCardsIntoRows(
  cardIds: readonly CardId[],
  layoutMap: BreakpointLayoutMap,
  cols: number,
): CardRowGroup[] {
  const sorted = [...cardIds].sort((a, b) => {
    const itemA = layoutMap[a]
    const itemB = layoutMap[b]
    if (itemA.y !== itemB.y) return itemA.y - itemB.y
    return itemA.x - itemB.x
  })

  const rows: Array<CardRowGroup & { usedCols: number }> = []
  for (const cardId of sorted) {
    const item = layoutMap[cardId]
    const cardW = Math.max(1, Math.min(cols, item.w))
    const last = rows[rows.length - 1]
    if (
      last &&
      Math.abs(item.y - last.groupY) <= ROW_GROUP_Y_TOLERANCE &&
      last.usedCols + cardW <= cols
    ) {
      last.cardIds.push(cardId)
      last.usedCols += cardW
    } else {
      rows.push({
        id: cardId,
        cardIds: [cardId],
        groupY: item.y,
        usedCols: cardW,
      })
    }
  }

  return rows.map(({ id, cardIds: rowCardIds, groupY }) => ({
    id,
    cardIds: [...rowCardIds].sort((a, b) => layoutMap[a].x - layoutMap[b].x),
    groupY,
  }))
}

export function sanitizeSingleLayoutItem(
  candidate: Partial<SavedCardLayout> | undefined | null,
  fallback: SavedCardLayout,
  cols: number,
  maxY: number = GRID_MAX_Y,
): SavedCardLayout {
  const minW = Math.min(fallback.minW, cols)
  const maxW = Math.max(minW, Math.min(fallback.maxW, cols))
  const minH = fallback.minH
  const w = clampInt(candidate?.w, minW, maxW, fallback.w)
  const h =
    typeof candidate?.h === 'number' && Number.isFinite(candidate.h)
      ? Math.max(minH, Math.round(candidate.h))
      : fallback.h
  const x = clampInt(candidate?.x, 0, Math.max(0, cols - w), fallback.x)
  const y = clampInt(candidate?.y, 0, maxY, fallback.y)

  return {
    i: fallback.i,
    x,
    y,
    w,
    h,
    minW,
    maxW,
    minH,
  }
}

function cloneBreakpointMap(map: BreakpointLayoutMap): BreakpointLayoutMap {
  return {
    openWorlds: { ...map.openWorlds },
    fissures: { ...map.fissures },
    areaBounties: { ...map.areaBounties },
    fornaxBounties: { ...map.fornaxBounties },
    plainBounties: { ...map.plainBounties },
    arbitration: { ...map.arbitration },
    alerts: { ...map.alerts },
    invasions: { ...map.invasions },
    archimedea: { ...map.archimedea },
    circuit: { ...map.circuit },
    vendorWeapons: { ...map.vendorWeapons },
    archonHunt: { ...map.archonHunt },
    incursions: { ...map.incursions },
    sortie: { ...map.sortie },
    syndicates: { ...map.syndicates },
    nightwave: { ...map.nightwave },
    steelPath: { ...map.steelPath },
    calendar1999: { ...map.calendar1999 },
    clanInitiative: { ...map.clanInitiative },
    voidTrader: { ...map.voidTrader },
  }
}

export function cloneDefaultLayouts(): AllBreakpointLayouts {
  return {
    lg: cloneBreakpointMap(DEFAULT_LAYOUTS.lg),
    md: cloneBreakpointMap(DEFAULT_LAYOUTS.md),
    sm: cloneBreakpointMap(DEFAULT_LAYOUTS.sm),
    xs: cloneBreakpointMap(DEFAULT_LAYOUTS.xs),
  }
}

type DesktopRowSpec = ReadonlyArray<readonly [CardId, number]>

type PerPageRowSpecs = Record<DashboardPageId, readonly DesktopRowSpec[]>

const BUILTIN_DESKTOP_ROW_SPECS: Record<BuiltInScenePresetId, PerPageRowSpecs> =
  {
    default: {
      realtime: [
        [
          ['openWorlds', 6],
          ['fissures', 3],
          ['arbitration', 3],
        ],
        [['areaBounties', 12]],
        [['fornaxBounties', 12]],
        [['plainBounties', 12]],
        [
          ['alerts', 6],
          ['invasions', 6],
        ],
      ],
      longterm: [
        [['archimedea', 12]],
        [
          ['circuit', 6],
          ['vendorWeapons', 6],
        ],
        [
          ['archonHunt', 3],
          ['incursions', 3],
          ['sortie', 3],
          ['steelPath', 3],
        ],
        [
          ['nightwave', 6],
          ['syndicates', 6],
        ],
        [['calendar1999', 12]],
        [['clanInitiative', 12]],
        [['voidTrader', 12]],
      ],
    },
    weekly: {
      realtime: [
        [
          ['openWorlds', 6],
          ['fissures', 3],
          ['arbitration', 3],
        ],
        [
          ['alerts', 6],
          ['invasions', 6],
        ],
        [['areaBounties', 12]],
        [['fornaxBounties', 12]],
        [['plainBounties', 12]],
      ],
      longterm: [
        [['archimedea', 12]],
        [
          ['circuit', 6],
          ['vendorWeapons', 6],
        ],
        [
          ['archonHunt', 3],
          ['incursions', 3],
          ['sortie', 3],
          ['steelPath', 3],
        ],
        [
          ['nightwave', 6],
          ['syndicates', 6],
        ],
        [['calendar1999', 12]],
        [['clanInitiative', 12]],
        [['voidTrader', 12]],
      ],
    },
    daily: {
      realtime: [
        [
          ['openWorlds', 6],
          ['fissures', 3],
          ['arbitration', 3],
        ],
        [
          ['alerts', 6],
          ['invasions', 6],
        ],
        [['areaBounties', 12]],
        [['fornaxBounties', 12]],
        [['plainBounties', 12]],
      ],
      longterm: [
        [
          ['incursions', 3],
          ['sortie', 3],
          ['steelPath', 3],
          ['archonHunt', 3],
        ],
        [
          ['nightwave', 6],
          ['syndicates', 6],
        ],
        [['calendar1999', 12]],
        [['clanInitiative', 12]],
        [['voidTrader', 12]],
        [
          ['vendorWeapons', 6],
          ['circuit', 6],
        ],
        [['archimedea', 12]],
      ],
    },
  }

const BUILTIN_SM_ROW_SPECS: Record<BuiltInScenePresetId, PerPageRowSpecs> = {
  default: {
    realtime: [
      [['openWorlds', 2]],
      [['fissures', 2]],
      [['areaBounties', 2]],
      [['fornaxBounties', 2]],
      [['plainBounties', 2]],
      [
        ['arbitration', 1],
        ['alerts', 1],
      ],
      [['invasions', 2]],
    ],
    longterm: [
      [['archimedea', 2]],
      [['circuit', 2]],
      [['vendorWeapons', 2]],
      [
        ['archonHunt', 1],
        ['incursions', 1],
      ],
      [
        ['sortie', 1],
        ['steelPath', 1],
      ],
      [['nightwave', 2]],
      [['syndicates', 2]],
      [['calendar1999', 2]],
      [['clanInitiative', 2]],
      [['voidTrader', 2]],
    ],
  },
  weekly: {
    realtime: [
      [['openWorlds', 2]],
      [['fissures', 2]],
      [
        ['arbitration', 1],
        ['alerts', 1],
      ],
      [['invasions', 2]],
      [['areaBounties', 2]],
      [['fornaxBounties', 2]],
      [['plainBounties', 2]],
    ],
    longterm: [
      [['archimedea', 2]],
      [['circuit', 2]],
      [['vendorWeapons', 2]],
      [
        ['archonHunt', 1],
        ['incursions', 1],
      ],
      [
        ['sortie', 1],
        ['steelPath', 1],
      ],
      [['nightwave', 2]],
      [['syndicates', 2]],
      [['calendar1999', 2]],
      [['clanInitiative', 2]],
      [['voidTrader', 2]],
    ],
  },
  daily: {
    realtime: [
      [['openWorlds', 2]],
      [['fissures', 2]],
      [
        ['arbitration', 1],
        ['alerts', 1],
      ],
      [['invasions', 2]],
      [['areaBounties', 2]],
      [['fornaxBounties', 2]],
      [['plainBounties', 2]],
    ],
    longterm: [
      [
        ['incursions', 1],
        ['sortie', 1],
      ],
      [
        ['steelPath', 1],
        ['archonHunt', 1],
      ],
      [['nightwave', 2]],
      [['syndicates', 2]],
      [['calendar1999', 2]],
      [['clanInitiative', 2]],
      [['voidTrader', 2]],
      [['vendorWeapons', 2]],
      [['circuit', 2]],
      [['archimedea', 2]],
    ],
  },
}

const BUILTIN_XS_ORDER: Record<
  BuiltInScenePresetId,
  Record<DashboardPageId, readonly CardId[]>
> = {
  default: {
    realtime: [
      'openWorlds',
      'fissures',
      'areaBounties',
      'fornaxBounties',
      'plainBounties',
      'arbitration',
      'alerts',
      'invasions',
    ],
    longterm: [
      'archimedea',
      'circuit',
      'vendorWeapons',
      'archonHunt',
      'incursions',
      'sortie',
      'steelPath',
      'nightwave',
      'syndicates',
      'calendar1999',
      'clanInitiative',
      'voidTrader',
    ],
  },
  weekly: {
    realtime: [
      'openWorlds',
      'fissures',
      'arbitration',
      'alerts',
      'invasions',
      'areaBounties',
      'fornaxBounties',
      'plainBounties',
    ],
    longterm: [
      'archimedea',
      'circuit',
      'vendorWeapons',
      'archonHunt',
      'incursions',
      'sortie',
      'steelPath',
      'nightwave',
      'syndicates',
      'calendar1999',
      'clanInitiative',
      'voidTrader',
    ],
  },
  daily: {
    realtime: [
      'openWorlds',
      'fissures',
      'arbitration',
      'alerts',
      'invasions',
      'areaBounties',
      'fornaxBounties',
      'plainBounties',
    ],
    longterm: [
      'incursions',
      'sortie',
      'steelPath',
      'archonHunt',
      'nightwave',
      'syndicates',
      'calendar1999',
      'clanInitiative',
      'voidTrader',
      'vendorWeapons',
      'circuit',
      'archimedea',
    ],
  },
}

const DYNAMIC_HEIGHT_CARDS: ReadonlySet<CardId> = new Set([
  'voidTrader',
  'archimedea',
  'circuit',
  'calendar1999',
])

function resolvePresetCardHeight(
  bp: GridBreakpoint,
  cardId: CardId,
  currentLayouts?: AllBreakpointLayouts | null,
): number {
  const def = DEFAULT_LAYOUTS[bp][cardId]
  if (!DYNAMIC_HEIGHT_CARDS.has(cardId) || !currentLayouts) {
    return def.h
  }
  const curH = currentLayouts[bp]?.[cardId]?.h
  if (typeof curH === 'number' && Number.isFinite(curH)) {
    return Math.max(def.minH, Math.round(curH))
  }
  return def.h
}

function buildBreakpointFromPerPageRows(
  bp: 'lg' | 'md' | 'sm',
  perPageRows: PerPageRowSpecs,
  currentLayouts?: AllBreakpointLayouts | null,
): BreakpointLayoutMap {
  const defaults = DEFAULT_LAYOUTS[bp]
  const map = cloneBreakpointMap(defaults)

  ;(['realtime', 'longterm'] as const).forEach((pageId) => {
    let cursorY = 0
    for (const row of perPageRows[pageId]) {
      let cursorX = 0
      let rowMaxH = 0
      for (const [cardId, w] of row) {
        const def = defaults[cardId]
        const h = resolvePresetCardHeight(bp, cardId, currentLayouts)
        map[cardId] = {
          ...def,
          x: cursorX,
          y: cursorY,
          w,
          h,
        }
        cursorX += w
        rowMaxH = Math.max(rowMaxH, h)
      }
      cursorY += rowMaxH
    }
  })

  return map
}

/**
 * 动态生成 3 套内置场景预设的双页全断点无重叠紧凑布局：
 * - 自动尊重 voidTrader / archimedea / circuit 当前实际的展开/收缩高度；
 * - 实时信息与长期信息两页各自从 y = 0 起算，自上而下精准重算 lg / md / sm / xs 坐标。
 */
export function buildBuiltInScenePresetLayouts(
  presetId: BuiltInScenePresetId,
  currentLayouts?: AllBreakpointLayouts | null,
): AllBreakpointLayouts {
  const desktopRows = BUILTIN_DESKTOP_ROW_SPECS[presetId]
  const smRows = BUILTIN_SM_ROW_SPECS[presetId]
  const xsOrder = BUILTIN_XS_ORDER[presetId]

  const xsDefaults = DEFAULT_LAYOUTS.xs
  const xsMap = cloneBreakpointMap(xsDefaults)
  ;(['realtime', 'longterm'] as const).forEach((pageId) => {
    let xsY = 0
    for (const cardId of xsOrder[pageId]) {
      const def = xsDefaults[cardId]
      const h = resolvePresetCardHeight('xs', cardId, currentLayouts)
      xsMap[cardId] = {
        ...def,
        x: 0,
        y: xsY,
        w: 1,
        h,
      }
      xsY += h
    }
  })

  return {
    lg: buildBreakpointFromPerPageRows('lg', desktopRows, currentLayouts),
    md: buildBreakpointFromPerPageRows('md', desktopRows, currentLayouts),
    sm: buildBreakpointFromPerPageRows('sm', smRows, currentLayouts),
    xs: xsMap,
  }
}

export function isBuiltInScenePresetId(
  val: unknown,
): val is BuiltInScenePresetId {
  return val === 'default' || val === 'weekly' || val === 'daily'
}

function rectsOverlap(a: SavedCardLayout, b: SavedCardLayout): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  )
}

export function sanitizeAllLayouts(raw: unknown): AllBreakpointLayouts {
  const fresh = cloneDefaultLayouts()
  if (!raw || typeof raw !== 'object') return fresh

  const record = raw as Partial<
    Record<GridBreakpoint, Record<string, Partial<SavedCardLayout>>>
  >

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const bpRaw = record[bp]
    const cols = GRID_COLS[bp]
    if (!bpRaw || typeof bpRaw !== 'object') return

    ;(['realtime', 'longterm'] as const).forEach((pageId) => {
      const pageIds = PAGE_CARD_IDS[pageId]
      const existingCardIds: CardId[] = []
      const missingCardIds: CardId[] = []

      pageIds.forEach((cardId) => {
        if (bpRaw[cardId] && typeof bpRaw[cardId] === 'object') {
          existingCardIds.push(cardId)
          fresh[bp][cardId] = sanitizeSingleLayoutItem(
            bpRaw[cardId],
            DEFAULT_LAYOUTS[bp][cardId],
            cols,
          )
        } else {
          missingCardIds.push(cardId)
          fresh[bp][cardId] = { ...DEFAULT_LAYOUTS[bp][cardId] }
        }
      })

      if (existingCardIds.length > 0 && missingCardIds.length > 0) {
        const existingPlaced = existingCardIds.map((id) => fresh[bp][id])
        const existingMaxBottomY = existingPlaced.reduce(
          (maxY, p) => Math.max(maxY, p.y + p.h),
          0,
        )
        const minMissingDefaultY = missingCardIds.reduce(
          (minY, id) => Math.min(minY, DEFAULT_LAYOUTS[bp][id].y),
          Number.POSITIVE_INFINITY,
        )

        for (const missingId of missingCardIds) {
          const defaultItem = DEFAULT_LAYOUTS[bp][missingId]
          const relativeY = defaultItem.y - minMissingDefaultY
          fresh[bp][missingId] = {
            ...defaultItem,
            y: Math.min(GRID_MAX_Y, existingMaxBottomY + relativeY),
          }
        }
      }
    })
  })

  return fresh
}

/**
 * 重新启用已隐藏卡片时的安全坐标恢复与碰撞消解
 */
export function resolveRestoredCardLayout(
  currentMap: BreakpointLayoutMap,
  restoredId: CardId,
  nextVisibility: Record<CardId, boolean>,
  breakpoint: GridBreakpoint,
): BreakpointLayoutMap {
  const cols = GRID_COLS[breakpoint]
  const defaults = DEFAULT_LAYOUTS[breakpoint]
  const restored = sanitizeSingleLayoutItem(
    currentMap[restoredId],
    defaults[restoredId],
    cols,
  )

  const pageCardIds = PAGE_CARD_IDS[getCardPage(restoredId)]
  const otherVisible = pageCardIds
    .filter((id) => id !== restoredId && nextVisibility[id])
    .map((id) => sanitizeSingleLayoutItem(currentMap[id], defaults[id], cols))
    .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))

  const hasDirectCollision = otherVisible.some((item) =>
    rectsOverlap(restored, item),
  )

  const nextMap: BreakpointLayoutMap = {
    ...currentMap,
    [restoredId]: restored,
  }

  if (!hasDirectCollision) {
    return nextMap
  }

  const placed: SavedCardLayout[] = [restored]

  for (const candidate of otherVisible) {
    const adjusted: SavedCardLayout = { ...candidate }
    let guard = 0
    while (placed.some((p) => rectsOverlap(adjusted, p)) && guard < 100) {
      let nextY = adjusted.y + 1
      for (const p of placed) {
        if (rectsOverlap(adjusted, p)) {
          nextY = Math.max(nextY, p.y + p.h)
        }
      }
      adjusted.y = nextY
      guard += 1
    }
    placed.push(adjusted)
    nextMap[adjusted.i] = adjusted
  }

  return nextMap
}

/**
 * 当一次性恢复全部卡片显示时，确保所有 10 张卡片在视口边界内且彼此无重叠
 */
export function resolveAllVisibleLayouts(
  currentLayouts: AllBreakpointLayouts,
): AllBreakpointLayouts {
  const nextVisibility = { ...DEFAULT_CARD_VISIBILITY }
  const result = sanitizeAllLayouts(currentLayouts)

  GRID_BREAKPOINT_KEYS.forEach((bp) => {
    const cols = GRID_COLS[bp]
    const defaults = DEFAULT_LAYOUTS[bp]

    ;(['realtime', 'longterm'] as const).forEach((pageId) => {
      const sorted = PAGE_CARD_IDS[pageId]
        .map((id) =>
          sanitizeSingleLayoutItem(result[bp][id], defaults[id], cols),
        )
        .sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x))

      const placed: SavedCardLayout[] = []
      for (const item of sorted) {
        const adjusted = { ...item }
        let guard = 0
        while (placed.some((p) => rectsOverlap(adjusted, p)) && guard < 100) {
          let nextY = adjusted.y + 1
          for (const p of placed) {
            if (rectsOverlap(adjusted, p)) {
              nextY = Math.max(nextY, p.y + p.h)
            }
          }
          adjusted.y = nextY
          guard += 1
        }
        placed.push(adjusted)
        if (nextVisibility[adjusted.i]) {
          result[bp][adjusted.i] = adjusted
        }
      }
    })
  })

  return result
}
