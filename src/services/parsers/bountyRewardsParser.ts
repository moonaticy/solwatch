/**
 * M7.3a：赏金逐阶真实奖励池解析层
 *
 * 将 ExportRewards.json 中的 4 阶段平原赏金掉落表与单阶段区域赏金掉落表，
 * 结合 BOUNTY_REWARD_CATALOG + dict.zh.json + 按需动态解析的遗物名称，
 * 清洗为带稀有度分段（rare / uncommon / common）、百分比概率与核心限定标记的结构化奖励列表。
 */

import {
  BOUNTY_REWARD_CATALOG,
  type BountyRewardItemKind,
} from '../../data/bountyRewardCatalog'
import { getFallbackExportRewards } from '../../data/bountyRewardsFallback'
import { humanizeItemTypeFallback, sanitizeGameMarkup } from '../../i18n/zh-CN'
import type {
  AreaBountyId,
  BountyRewardItem,
  BountyRewardRarity,
  BountyRotation,
  ExportRewardsMap,
  OpenWorldBountyCategory,
  OpenWorldBountyId,
  RawExportRewardEntry,
} from '../../types/endgame'
import type { ZhDictMap } from '../api/staticCache'

const AREA_REWARD_TABLE_MAP: Record<AreaBountyId, readonly string[]> = {
  zariman: [
    '/Lotus/Types/Game/MissionDecks/ZarimanJobMissionRewards/TierATableRewards',
    '/Lotus/Types/Game/MissionDecks/ZarimanJobMissionRewards/TierBTableRewards',
    '/Lotus/Types/Game/MissionDecks/ZarimanJobMissionRewards/TierCTableARewards',
    '/Lotus/Types/Game/MissionDecks/ZarimanJobMissionRewards/TierDTableRewards',
    '/Lotus/Types/Game/MissionDecks/ZarimanJobMissionRewards/TierETableRewards',
  ],
  sanctum: [
    '/Lotus/Types/Game/MissionDecks/EntratiLabJobMissionReward/TierATableRewards',
    '/Lotus/Types/Game/MissionDecks/EntratiLabJobMissionReward/TierBTableRewards',
    '/Lotus/Types/Game/MissionDecks/EntratiLabJobMissionReward/TierCTableRewards',
    '/Lotus/Types/Game/MissionDecks/EntratiLabJobMissionReward/TierDTableRewards',
    '/Lotus/Types/Game/MissionDecks/EntratiLabJobMissionReward/TierETableRewards',
  ],
  hex1999: [
    '/Lotus/Types/Game/MissionDecks/1999MissionRewards/TierABountyRewards',
    '/Lotus/Types/Game/MissionDecks/1999MissionRewards/TierBBountyRewards',
    '/Lotus/Types/Game/MissionDecks/1999MissionRewards/TierCBountyRewards',
    '/Lotus/Types/Game/MissionDecks/1999MissionRewards/TierDBountyRewards',
    '/Lotus/Types/Game/MissionDecks/1999MissionRewards/TierEBountyRewards',
    '/Lotus/Types/Game/MissionDecks/1999MissionRewards/TierFBountyRewards',
  ],
}

const ANTIVIRUS_REWARD_TABLE =
  '/Lotus/Types/Game/MissionDecks/1999MissionRewards/InfestedLichBountyRewards'

const RARITY_ORDER: Record<BountyRewardRarity, number> = {
  rare: 0,
  uncommon: 1,
  common: 2,
}

const HIGHLIGHT_KIND_PRIORITY: Record<BountyRewardItemKind, number> = {
  warframe: 100,
  weapon: 95,
  antivirus: 92,
  arcane: 90,
  mod: 80,
  lens: 75,
  aya: 65,
  ayatan: 60,
  resource: 55,
  relic: 40,
  endo: 20,
  credits: 10,
  other: 10,
}

const RELIC_TIER_ZH_MAP: Record<string, string> = {
  T1: '古纪',
  T2: '前纪',
  T3: '中纪',
  T4: '后纪',
  T5: '安魂',
  T6: '全能',
}

export function resolveAreaBountyRewardTablePath(
  hubId: AreaBountyId,
  tierIndex: number,
  isAntivirus: boolean,
): string | null {
  if (hubId === 'hex1999' && isAntivirus) {
    return ANTIVIRUS_REWARD_TABLE
  }
  const tables = AREA_REWARD_TABLE_MAP[hubId]
  return tables[tierIndex - 1] ?? null
}

export function resolveOpenWorldBountyRewardTablePath(
  rawRewardsPath: string | undefined,
  hubId: OpenWorldBountyId,
  category: OpenWorldBountyCategory,
  tierIndex: number,
  rotation: BountyRotation | null,
): string | null {
  if (rawRewardsPath && rawRewardsPath.trim().length > 0) {
    return rawRewardsPath.trim()
  }
  const rot = rotation ?? 'A'
  if (category === 'narmer') {
    return `/Lotus/Types/Game/MissionDecks/EidolonJobMissionRewards/NarmerTable${rot}Rewards`
  }
  if (category === 'vault') {
    const tierChar = ['A', 'B', 'C'][Math.max(0, Math.min(2, tierIndex - 1))] ?? 'A'
    return `/Lotus/Types/Game/MissionDecks/DeimosMissionRewards/VaultBountyTier${tierChar}Table${rot}Rewards`
  }
  const tierChar =
    category === 'steel-path'
      ? 'E'
      : (['A', 'B', 'C', 'D', 'E'][Math.max(0, Math.min(4, tierIndex - 1))] ?? 'E')
  if (hubId === 'cetus') {
    return `/Lotus/Types/Game/MissionDecks/EidolonJobMissionRewards/Tier${tierChar}Table${rot}Rewards`
  }
  if (hubId === 'vallis') {
    return `/Lotus/Types/Game/MissionDecks/VenusJobMissionRewards/VenusTier${tierChar}Table${rot}Rewards`
  }
  if (tierChar === 'E') {
    return '/Lotus/Types/Game/MissionDecks/DeimosMissionRewards/TierETableARewards'
  }
  return `/Lotus/Types/Game/MissionDecks/DeimosMissionRewards/Tier${tierChar}Table${rot}Rewards`
}

function normalizeStoreItemPath(rawType: string): string {
  return rawType.replace('/Lotus/StoreItems/', '/Lotus/')
}

function formatFallbackRelicName(normPath: string): string | null {
  if (!normPath.includes('/Projections/')) return null
  const seg = normPath.split('/').pop() ?? ''
  const match = seg.match(/^(T[1-6])VoidProjection/i)
  if (!match) return '虚空遗物'
  const era = RELIC_TIER_ZH_MAP[match[1].toUpperCase()] ?? '虚空'
  return `${era}遗物`
}

function resolveRewardItemMeta(
  rawType: string,
  itemCount: number,
  zhDict: ZhDictMap | null,
  dynamicItemNames: Readonly<Record<string, string>> | null,
): {
  name: string
  shortLabel: string
  kind: BountyRewardItemKind
  isHighlight: boolean
  needsDynamicResolve: boolean
} {
  const norm = normalizeStoreItemPath(rawType)
  const count = Number.isFinite(itemCount) && itemCount > 0 ? Math.round(itemCount) : 1
  const catalogEntry = BOUNTY_REWARD_CATALOG[norm]

  if (catalogEntry) {
    if (catalogEntry.kind === 'endo') {
      const total = count * (catalogEntry.unitAmount ?? 50)
      const label = `×${total.toLocaleString('zh-CN')} 内融核心`
      return {
        name: label,
        shortLabel: label,
        kind: 'endo',
        isHighlight: false,
        needsDynamicResolve: false,
      }
    }

    if (catalogEntry.kind === 'credits') {
      const total = count * (catalogEntry.unitAmount ?? 1000)
      const label = `×${total.toLocaleString('zh-CN')} 星币`
      return {
        name: label,
        shortLabel: label,
        kind: 'credits',
        isHighlight: false,
        needsDynamicResolve: false,
      }
    }

    const baseRaw =
      (catalogEntry.langKey && zhDict?.[catalogEntry.langKey]) ||
      catalogEntry.fallback
    const cleanBase = sanitizeGameMarkup(baseRaw) || catalogEntry.fallback
    let fullBase = cleanBase
    if (catalogEntry.isBlueprint && !cleanBase.includes('蓝图')) {
      const bpTemplate = zhDict?.['/Lotus/Language/Items/BlueprintAndItem']
      fullBase = bpTemplate
        ? sanitizeGameMarkup(bpTemplate.split('|ITEM|').join(cleanBase))
        : `${cleanBase} 蓝图`
    }

    const displayName =
      count > 1 ? `×${count.toLocaleString('zh-CN')} ${fullBase}` : fullBase

    return {
      name: displayName,
      shortLabel: fullBase,
      kind: catalogEntry.kind,
      isHighlight: Boolean(catalogEntry.isHighlight),
      needsDynamicResolve: false,
    }
  }

  // 未命中静态目录（通常是当前轮换 Prime 遗物或未来版本新增物品）：优先查动态缓存
  const dynamicHit = dynamicItemNames?.[rawType] ?? dynamicItemNames?.[norm]
  const isRelic = norm.includes('/Projections/')
  const kind: BountyRewardItemKind = isRelic
    ? 'relic'
    : norm.includes('/WarframeRecipes/')
      ? 'warframe'
      : norm.includes('/Recipes/Weapons/') || norm.includes('/WeaponParts/')
        ? 'weapon'
        : norm.includes('/CosmeticEnhancers/')
          ? 'arcane'
          : norm.includes('/Immortal/Antivirus')
            ? 'antivirus'
            : norm.includes('/Upgrades/Mods/')
              ? 'mod'
              : 'other'

  const baseName =
    dynamicHit ??
    formatFallbackRelicName(norm) ??
    humanizeItemTypeFallback(rawType)
  const displayName =
    count > 1 ? `×${count.toLocaleString('zh-CN')} ${baseName}` : baseName

  const inferredHighlight =
    kind === 'warframe' ||
    kind === 'weapon' ||
    kind === 'arcane' ||
    kind === 'antivirus'

  return {
    name: displayName,
    shortLabel: baseName,
    kind,
    isHighlight: inferredHighlight,
    needsDynamicResolve: !dynamicHit,
  }
}

function roundChancePercent(prob: number | undefined): number | null {
  if (typeof prob !== 'number' || !Number.isFinite(prob) || prob <= 0) {
    return null
  }
  return Math.round(prob * 10000) / 100
}

function classifySingleStageRarity(
  entry: RawExportRewardEntry,
  index: number,
  total: number,
  kind: BountyRewardItemKind,
  allEqualProb: boolean,
): BountyRewardRarity {
  if (allEqualProb) {
    return kind === 'antivirus' || kind === 'warframe' || kind === 'weapon'
      ? 'rare'
      : 'uncommon'
  }
  const prob = entry.probability ?? 0
  // 区域赏金单阶段表尾部的低概率稀有掉落或主战甲/武器蓝图归为稀有（金）
  if (
    prob <= 0.085 ||
    (index >= total - 2 && (kind === 'weapon' || (kind === 'warframe' && index === total - 2)))
  ) {
    return 'rare'
  }
  // 高概率基础产出（星币 / 低阶核心 / 高级晶体 / 基础资源）归为常见（铜）
  if (
    prob >= 0.145 ||
    (index < Math.ceil(total * 0.35) &&
      (kind === 'credits' || kind === 'endo' || kind === 'lens' || kind === 'ayatan' || kind === 'resource'))
  ) {
    return 'common'
  }
  return 'uncommon'
}

interface ParsedRewardInternal extends BountyRewardItem {
  kind: BountyRewardItemKind
  shortLabel: string
  originalOrder: number
}

export interface ParsedRewardPoolResult {
  rewards: BountyRewardItem[]
  coreRewards: BountyRewardItem[]
  unmappedTypes: string[]
}

export function parseBountyRewardTable(
  tablePath: string | null,
  exportRewards: ExportRewardsMap | null,
  zhDict: ZhDictMap | null,
  dynamicItemNames: Readonly<Record<string, string>> | null,
): ParsedRewardPoolResult {
  if (!tablePath) {
    return { rewards: [], coreRewards: [], unmappedTypes: [] }
  }
  const stages =
    exportRewards?.[tablePath] ?? getFallbackExportRewards()[tablePath]
  if (!Array.isArray(stages) || stages.length === 0) {
    return { rewards: [], coreRewards: [], unmappedTypes: [] }
  }

  const unmappedSet = new Set<string>()
  const internalItems: ParsedRewardInternal[] = []

  if (stages.length >= 3) {
    // 4 阶段平原赏金表：Stage[0]=常见、Stage[1]新增=罕见、Stage[2]新增=稀有；
    // 概率取终阶 Stage[3]（罕见/稀有）与首阶 Stage[0]（常见），精确还原游戏内三段稀有度。
    const rarityByKey = new Map<string, BountyRewardRarity>()
    const chanceByKey = new Map<string, number | null>()
    const entryByKey = new Map<string, RawExportRewardEntry>()
    const orderByKey = new Map<string, number>()
    let orderCounter = 0

    const recordStage = (
      stage: readonly RawExportRewardEntry[] | undefined,
      assignedRarity: BountyRewardRarity,
    ) => {
      if (!Array.isArray(stage)) return
      for (const entry of stage) {
        if (!entry?.type) continue
        const key = `${entry.type}#${entry.itemCount ?? 1}`
        if (!rarityByKey.has(key)) {
          rarityByKey.set(key, assignedRarity)
          entryByKey.set(key, entry)
          orderByKey.set(key, orderCounter++)
          chanceByKey.set(key, roundChancePercent(entry.probability))
        }
      }
    }

    recordStage(stages[0], 'common')
    recordStage(stages[1], 'uncommon')
    recordStage(stages[2], 'rare')

    // 若存在 Stage[3]（终阶奖励池），用终阶概率刷新罕见与稀有的峰值掉率
    const finalStage = stages[3]
    if (Array.isArray(finalStage)) {
      for (const entry of finalStage) {
        if (!entry?.type) continue
        const key = `${entry.type}#${entry.itemCount ?? 1}`
        const existingRarity = rarityByKey.get(key)
        if (existingRarity === 'rare' || existingRarity === 'uncommon') {
          chanceByKey.set(key, roundChancePercent(entry.probability))
        }
      }
    }

    for (const [key, entry] of entryByKey.entries()) {
      const rawType = entry.type!
      const count = entry.itemCount ?? 1
      const meta = resolveRewardItemMeta(rawType, count, zhDict, dynamicItemNames)
      if (meta.needsDynamicResolve) {
        unmappedSet.add(rawType)
      }
      internalItems.push({
        id: `${tablePath}::${key}`,
        rawType,
        name: meta.name,
        shortLabel: meta.shortLabel,
        rarity: rarityByKey.get(key) ?? 'common',
        chance: chanceByKey.get(key) ?? null,
        isHighlight: meta.isHighlight,
        kind: meta.kind,
        originalOrder: orderByKey.get(key) ?? 0,
      })
    }
  } else {
    // 单阶段区域赏金表（扎里曼 / 解剖圣所 / 1999 / 杀毒赏金）
    const stage = stages[0] ?? []
    const probs = stage
      .map((e) => e?.probability ?? 0)
      .filter((p) => Number.isFinite(p) && p > 0)
    const allEqualProb =
      probs.length > 1 && Math.max(...probs) - Math.min(...probs) < 0.002

    stage.forEach((entry, idx) => {
      if (!entry?.type) return
      const rawType = entry.type
      const count = entry.itemCount ?? 1
      const meta = resolveRewardItemMeta(rawType, count, zhDict, dynamicItemNames)
      if (meta.needsDynamicResolve) {
        unmappedSet.add(rawType)
      }
      const rarity = classifySingleStageRarity(
        entry,
        idx,
        stage.length,
        meta.kind,
        allEqualProb,
      )
      internalItems.push({
        id: `${tablePath}::${idx}::${rawType}#${count}`,
        rawType,
        name: meta.name,
        shortLabel: meta.shortLabel,
        rarity,
        chance: roundChancePercent(entry.probability),
        isHighlight: meta.isHighlight,
        kind: meta.kind,
        originalOrder: idx,
      })
    })
  }

  // 排序：稀有 -> 罕见 -> 常见；同档内高价值优先，其次保持清晰顺序
  internalItems.sort((a, b) => {
    const rDiff = RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]
    if (rDiff !== 0) return rDiff
    if (a.isHighlight !== b.isHighlight) return a.isHighlight ? -1 : 1
    return a.originalOrder - b.originalOrder
  })

  // 精选 3-4 项核心掉落：优先高价值限定（isHighlight，最多 4 项）；
  // 若该阶限定项不足 3 项，则按品类优先级补齐轮换遗物/高额内融核心等非限定核心项至 3 项（排除星币）。
  const sortCoreCandidates = (a: ParsedRewardInternal, b: ParsedRewardInternal) => {
    const pDiff = HIGHLIGHT_KIND_PRIORITY[b.kind] - HIGHLIGHT_KIND_PRIORITY[a.kind]
    if (pDiff !== 0) return pDiff
    const rDiff = RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]
    if (rDiff !== 0) return rDiff
    return a.originalOrder - b.originalOrder
  }

  const highlightCandidates = internalItems
    .filter((item) => item.isHighlight)
    .sort(sortCoreCandidates)

  const seenCoreLabels = new Set<string>()
  const coreRewards: BountyRewardItem[] = []
  const pushCoreItem = (item: ParsedRewardInternal) => {
    if (seenCoreLabels.has(item.shortLabel)) return
    seenCoreLabels.add(item.shortLabel)
    coreRewards.push({
      id: item.id,
      rawType: item.rawType,
      name: item.shortLabel,
      rarity: item.rarity,
      chance: item.chance,
      isHighlight: item.isHighlight,
    })
  }

  for (const item of highlightCandidates) {
    pushCoreItem(item)
    if (coreRewards.length >= 4) break
  }

  if (coreRewards.length < 3) {
    const secondaryCandidates = internalItems
      .filter(
        (item) =>
          !item.isHighlight &&
          item.kind !== 'credits' &&
          item.kind !== 'other',
      )
      .sort(sortCoreCandidates)

    for (const item of secondaryCandidates) {
      pushCoreItem(item)
      if (coreRewards.length >= 3) break
    }
  }

  const rewards: BountyRewardItem[] = internalItems.map((item) => ({
    id: item.id,
    rawType: item.rawType,
    name: item.name,
    rarity: item.rarity,
    chance: item.chance,
    isHighlight: item.isHighlight,
  }))

  return {
    rewards,
    coreRewards,
    unmappedTypes: Array.from(unmappedSet),
  }
}

export function collectUnmappedRewardTypesFromTables(
  tablePaths: readonly (string | null | undefined)[],
  exportRewards: ExportRewardsMap | null,
  zhDict: ZhDictMap | null,
  dynamicItemNames: Readonly<Record<string, string>> | null,
): string[] {
  if (!exportRewards) return []
  const missing = new Set<string>()
  for (const path of tablePaths) {
    if (!path) continue
    const parsed = parseBountyRewardTable(
      path,
      exportRewards,
      zhDict,
      dynamicItemNames,
    )
    for (const rawType of parsed.unmappedTypes) {
      missing.add(rawType)
    }
  }
  return Array.from(missing)
}
