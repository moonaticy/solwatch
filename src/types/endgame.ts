/**
 * M6 阶段 2：10 张新模块（双科研 / 无尽回廊 & 沉沦之地 / 三大区域赏金 / 三大平原赏金）
 * 原始接口结构与清洗后标准中文视图模型（ViewModel）类型定义
 */

// ==================== 原始接口结构 ====================

export interface RawConquestDifficulty {
  type?: string // 'CD_NORMAL' | 'CD_HARD'
  deviation?: string
  risks?: string[]
}

export interface RawConquestMission {
  faction?: string
  missionType?: string
  difficulties?: RawConquestDifficulty[]
}

export interface RawConquest {
  Activation?: unknown
  Expiry?: unknown
  Type?: string // 'CT_LAB' | 'CT_HEX'
  Missions?: RawConquestMission[]
  Variables?: string[]
  RandomSeed?: number
}

export interface RawEndlessXpCategoryChoice {
  Category?: string // 'EXC_NORMAL' | 'EXC_HARD'
  Choices?: string[]
}

export interface RawEndlessXpScheduleEntry {
  Activation?: unknown
  Expiry?: unknown
  CategoryChoices?: RawEndlessXpCategoryChoice[]
}

export interface RawDescentChallenge {
  Index?: number
  Type?: string
  Challenge?: string
  Level?: string
  Specs?: string[]
  Auras?: string[]
}

export interface RawDescent {
  Activation?: unknown
  Expiry?: unknown
  RandSeed?: number
  Challenges?: RawDescentChallenge[]
}

export interface RawLiteSortieMission {
  missionType?: string
  node?: string
  MissionType?: string
  Node?: string
}

export interface RawLiteSortie {
  _id?: { $oid?: string }
  Activation?: unknown
  Expiry?: unknown
  Boss?: string
  Reward?: string
  Missions?: RawLiteSortieMission[]
}

export interface RawSyndicateJob {
  jobType?: string
  rewards?: string
  masteryReq?: number
  minEnemyLevel?: number
  maxEnemyLevel?: number
  xpAmounts?: number[]
  locationTag?: string
  isVault?: boolean
  endless?: boolean
}

export interface RawOracleBountyEntry {
  node?: string
  challenge?: string
  ally?: string
}

export interface RawOracleBountyCycle {
  expiry?: number
  rot?: string
  vaultRot?: string
  zarimanFaction?: string
  bounties?: Record<string, RawOracleBountyEntry[]>
}

export interface RawFornaxBountyCycle {
  activation?: number
  expiry?: number
  seed: number
  bounties: {
    casino: RawOracleBountyEntry[]
    docks: RawOracleBountyEntry[]
    junkyard: RawOracleBountyEntry[]
  }
}

export interface ExportBountyMeta {
  name?: string
  description?: string
  icon?: string
  stages?: string[]
}

export type ExportBountiesMap = Record<string, ExportBountyMeta>

export interface ExportChallengeMeta {
  name?: string
  description?: string
  requiredCount?: number
}

export type ExportChallengesMap = Record<string, ExportChallengeMeta>

export interface RawExportRewardEntry {
  type?: string
  itemCount?: number
  probability?: number
}

export type ExportRewardsMap = Record<string, RawExportRewardEntry[][]>

export type BountyRewardRarity = 'rare' | 'uncommon' | 'common'

export interface BountyRewardItem {
  id: string
  rawType: string
  name: string
  rarity: BountyRewardRarity
  /** 掉落百分比（如 12.99 代表 12.99%），缺失时为 null */
  chance: number | null
  /** 是否为高价值限定掉落（战甲/武器/专属 Mod/赋能/杀毒 Mod/阿耶等） */
  isHighlight: boolean
}

// ==================== 1. 双科研（深层科研 / 时光科研） ====================

export type ArchimedeaKind = 'deep' | 'temporal'

export type DataSourceOrigin = 'live' | 'schedule' | 'fallback'

export interface ArchimedeaModifier {
  id: string
  name: string
  description: string
  /** 为 true 表示远端词典与内置官中兜底库均未收录该词条，当前展示原始可读 Key */
  isUnmapped?: boolean
}

export interface ArchimedeaMission {
  stageIndex: number
  missionType: string
  faction: string
  deviation: ArchimedeaModifier
  /** 普通难度风险变量（通常为 1 条） */
  normalRisks: ArchimedeaModifier[]
  /** 精英难度风险变量（包含普通 + 额外精英词条，通常为 2 条） */
  eliteRisks: ArchimedeaModifier[]
}

export interface ArchimedeaData {
  kind: ArchimedeaKind
  typeCode: string
  title: string
  activationMs: number | null
  expiryMs: number | null
  missions: ArchimedeaMission[]
  personalModifiers: ArchimedeaModifier[]
  source: DataSourceOrigin
}

export interface ArchimedeaPairData {
  deep: ArchimedeaData | null
  temporal: ArchimedeaData | null
}

// ==================== 2. 每周双轨（无尽回廊 / 沉沦之地） ====================

export interface CircuitData {
  activationMs: number
  expiryMs: number
  /** 普通模式本周 3 个可选战甲（中文/官方标准名） */
  normalWarframes: string[]
  /** 钢铁之路本周 5 个灵化之源武器（官方简中名） */
  steelPathIncarnons: string[]
  /** 普通模式本周原始英文规范 Key（与 normalWarframes 一一对应，供轮换锚定与持久化图鉴使用） */
  normalWarframeKeys: string[]
  /** 钢铁之路本周原始英文规范 Key（与 steelPathIncarnons 一一对应，供轮换锚定与持久化图鉴使用） */
  steelPathIncarnonKeys: string[]
  source: DataSourceOrigin
}

export interface DescendiaFloor {
  floorIndex: number
  typeCode: string
  missionType: string
  challengeCode: string
  challengeName: string
  auras: string[]
  /** 7 / 14 / 21 层关键节点（原型战甲房间/最终层） */
  isCheckpoint: boolean
  isBoss: boolean
  isProtoframe: boolean
}

export interface DescendiaData {
  activationMs: number
  expiryMs: number
  totalFloors: number
  floors: DescendiaFloor[]
  /** 关键里程碑层（7 / 14 / 21 层与 Boss 层） */
  checkpoints: DescendiaFloor[]
  source: DataSourceOrigin
  /** 标记官方词典是否已完整覆盖沉沦之地词条（当前实盘为本地中文词表兜底） */
  hasOfficialDictCoverage: boolean
}

// ==================== 2.5 执刑官猎杀（Archon Hunt / LiteSorties） ====================

export type ArchonShardColor = 'crimson' | 'amber' | 'azure'

export interface ArchonHuntMission {
  order: 1 | 2 | 3
  missionType: string
  node: string
  planet: string
  isShowdown: boolean
}

export interface ArchonHuntData {
  id: string
  bossKey: string
  bossName: string
  shardName: string
  shardColor: ArchonShardColor
  activationMs: number | null
  expiryMs: number | null
  missions: ArchonHuntMission[]
}

// ==================== 3. 区域赏金 3 处（扎里曼 / 解剖圣所 / 1999） ====================

export type AreaBountyId = 'zariman' | 'sanctum' | 'hex1999'

export type BountyRotation = 'A' | 'B' | 'C'

export interface AreaBountyItem {
  id: string
  tierIndex: number
  nodeCode: string
  nodeName: string
  missionType: string
  faction: string
  minEnemyLevel: number | null
  maxEnemyLevel: number | null
  levelRangeText: string | null
  challengeName: string
  challengeDescription: string
  /** 1999 专属：同行原型战甲队友中文名（如 亚瑟 / 埃莉诺） */
  allyName: string | null
  /** 1999 第 7 项：是否为杀毒赏金 */
  isAntivirus: boolean
  /** 赏金基础声望或虚空刺翎产出数值 */
  rewardStandingAmount: number
  rewardStandingUnit: '声望' | '虚空刺翎'
  rewardStandingText: string
  /** 钢铁之路对应声望 / 虚空刺翎附注文案 */
  steelPathStandingText: string
  /** 关联的 ExportRewards.json 掉落表键名 */
  rewardTablePath: string | null
  /** 该阶完整掉落物列表（按稀有度与概率排序） */
  rewards: BountyRewardItem[]
  /** 该阶精选 2-4 项核心高价值掉落（供卡内「显示核心奖励」开关展示） */
  coreRewards: BountyRewardItem[]
}

export interface AreaBountyHubData {
  id: AreaBountyId
  tag: 'ZarimanSyndicate' | 'EntratiLabSyndicate' | 'HexSyndicate'
  name: string
  regionLabel: string
  /** 扎里曼当前占领派系（Grineer / Corpus），其他区域为 null */
  activeFaction: string | null
  activationMs: number | null
  expiryMs: number | null
  items: AreaBountyItem[]
  source: DataSourceOrigin
}

export interface AreaBountiesData {
  zariman: AreaBountyHubData
  sanctum: AreaBountyHubData
  hex1999: AreaBountyHubData
  expiryMs: number | null
  rotation: BountyRotation | null
  vaultRotation: BountyRotation | null
}

// ==================== 4. 平原赏金 3 处（夜灵平野 / 奥布山谷 / 魔胎之境） ====================

export type OpenWorldBountyId = 'cetus' | 'vallis' | 'cambion'

export type OpenWorldBountyCategory = 'normal' | 'steel-path' | 'narmer' | 'vault'

export interface OpenWorldBountyJob {
  id: string
  tierIndex: number
  category: OpenWorldBountyCategory
  /** 原始 jobType 路径（供平原赏金语义任务归类使用） */
  jobType?: string | null
  title: string
  minEnemyLevel: number | null
  maxEnemyLevel: number | null
  levelRangeText: string | null
  stageCount: number
  totalStanding: number
  standingUnit: '声望' | '母亲代币'
  rotation: BountyRotation | null
  locationLabel: string | null
  isEndless: boolean
  /** 关联的 ExportRewards.json 掉落表键名 */
  rewardTablePath: string | null
  /** 该阶完整掉落物列表（按稀有度与概率排序） */
  rewards: BountyRewardItem[]
  /** 该阶精选 2-4 项核心高价值掉落 */
  coreRewards: BountyRewardItem[]
}

export interface OpenWorldBountyHubData {
  id: OpenWorldBountyId
  tag: 'CetusSyndicate' | 'SolarisSyndicate' | 'EntratiSyndicate'
  name: string
  regionLabel: string
  activationMs: number | null
  expiryMs: number | null
  rotation: BountyRotation | null
  vaultRotation: BountyRotation | null
  /** 1–5 阶普通赏金 */
  normalJobs: OpenWorldBountyJob[]
  /** 钢铁之路赏金（Lv 100） */
  steelPathJobs: OpenWorldBountyJob[]
  /** 特殊赏金（合一众 / 魔胎之境隔离库 1–3 阶） */
  specialJobs: OpenWorldBountyJob[]
  allJobs: OpenWorldBountyJob[]
  /** 当前轮次代表性奖励（中文名） */
  featuredRewards: string[]
  source: DataSourceOrigin
}

export interface OpenWorldBountiesData {
  cetus: OpenWorldBountyHubData
  vallis: OpenWorldBountyHubData
  cambion: OpenWorldBountyHubData
}

// ==================== 5. 熔城赏金（Tau Fornax：终绽休息室 / 万生巢 90-BF / 长者锈园） ====================

export type FornaxBountyHubId = 'casino' | 'docks' | 'junkyard'

export type FornaxManifestKey =
  | 'TauCasinoJobManifest'
  | 'TauDocksJobManifest'
  | 'TauJunkyardJobManifest'

export interface FornaxBountyItem {
  id: string
  tierIndex: number
  nodeCode: string
  nodeName: string
  missionType: string
  faction: string
  hubId: FornaxBountyHubId
  hubName: string
  minEnemyLevel: number
  maxEnemyLevel: number
  levelRangeText: string
  challengePath: string
  challengeName: string
  challengeDescription: string
  /** 赏金基础声望产出数值（1000 / 2000 / 3000 / 4000） */
  rewardStandingAmount: number
  rewardStandingUnit: '声望'
  rewardStandingText: string
  /** 钢铁之路声望附注文案（1500 / 3000 / 4500 / 6000） */
  steelPathStandingText: string
  /** 关联的掉落表路径 */
  rewardTablePath: string
  /** 该阶完整掉落物列表（按稀有度与概率排序） */
  rewards: BountyRewardItem[]
  /** 该阶精选核心高价值掉落 */
  coreRewards: BountyRewardItem[]
}

export interface FornaxBountyHubData {
  id: FornaxBountyHubId
  manifestKey: FornaxManifestKey
  tag: 'TauFornaxSyndicate'
  name: string
  regionLabel: string
  activationMs: number | null
  expiryMs: number | null
  items: FornaxBountyItem[]
  source: DataSourceOrigin
}

export interface FornaxBountiesData {
  casino: FornaxBountyHubData
  docks: FornaxBountyHubData
  junkyard: FornaxBountyHubData
  activationMs: number | null
  expiryMs: number | null
  seed: number | null
}
