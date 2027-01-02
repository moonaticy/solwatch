/**
 * 熔城赏金（Tau Fornax：终绽休息室 / 万生巢 90-BF / 长者锈园）纯数据解析层
 *
 * 实盘机制：
 * - worldState.php -> SyndicateMissions 中仅包含 `TauFornaxSyndicate` 的周期（Activation / Expiry）与 Seed；
 * - 具体 3 枢纽 × 4 阶位 = 12 条赏金由本地确定性引擎 `resolveFornaxBountyCycleFromWorldState()` 直接推算；
 * - 敌方等级严格以 JobManifest 的 `70–75` 至 `100–105` 为准（不采用 PC 掉落表 HTML 中偏低的旧表头等级）；
 * - 掉落表按阶位 `0..3` 绑定对应枢纽的 Tier A–D 官方掉落表，挑战与掉落物名称 100% 官中离线兜底。
 */

import {
  FORNAX_BOUNTY_REWARD_TABLES,
  FORNAX_CHALLENGE_FALLBACK_ZH,
  FORNAX_HIGHLIGHT_REWARD_ITEMS,
  type FornaxRewardFallbackEntry,
} from '../../data/fornaxBountiesFallback'
import { sanitizeGameMarkup } from '../../i18n/zh-CN'
import type {
  BountyRewardItem,
  BountyRewardRarity,
  ExportChallengesMap,
  FornaxBountiesData,
  FornaxBountyHubData,
  FornaxBountyHubId,
  FornaxBountyItem,
  FornaxManifestKey,
  RawFornaxBountyCycle,
  RawOracleBountyEntry,
} from '../../types/endgame'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type { RawSyndicateMission, RawWorldState } from './types'

interface FornaxHubConfig {
  id: FornaxBountyHubId
  manifestKey: FornaxManifestKey
  name: string
  regionLabel: string
  rewardTablePaths: readonly [string, string, string, string]
}

const FORNAX_HUB_CONFIGS: readonly FornaxHubConfig[] = [
  {
    id: 'casino',
    manifestKey: 'TauCasinoJobManifest',
    name: '终绽休息室',
    regionLabel: '熔城',
    rewardTablePaths: [
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierABountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierBBountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierCBountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierDBountyRewards',
    ],
  },
  {
    id: 'docks',
    manifestKey: 'TauDocksJobManifest',
    name: '万生巢 90-BF',
    regionLabel: '熔城',
    rewardTablePaths: [
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierABountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierBBountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierCBountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierDBountyRewards',
    ],
  },
  {
    id: 'junkyard',
    manifestKey: 'TauJunkyardJobManifest',
    name: '长者锈园',
    regionLabel: '熔城',
    rewardTablePaths: [
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierABountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierBBountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierCBountyRewards',
      '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierDBountyRewards',
    ],
  },
]

/** 熔城 4 阶赏金等级（严格以 JobManifest base 70-75 + enemyLevelModifier 0/10/20/30 为准） */
const FORNAX_TIER_LEVEL_RANGES: readonly (readonly [number, number])[] = [
  [70, 75],
  [80, 85],
  [90, 95],
  [100, 105],
]

/** 熔城 4 阶基础声望与钢铁之路声望 */
const FORNAX_NORMAL_STANDING = [1000, 2000, 3000, 4000] as const
const FORNAX_STEEL_STANDING = [1500, 3000, 4500, 6000] as const

const RARITY_ORDER: Record<BountyRewardRarity, number> = {
  rare: 0,
  uncommon: 1,
  common: 2,
}

function selectFornaxSyndicateWindow(
  syndicates: readonly RawSyndicateMission[],
  nowMs: number,
): { activationMs: number | null; expiryMs: number | null } {
  const candidates = syndicates.filter((s) => s?.Tag === 'TauFornaxSyndicate')
  if (candidates.length === 0) {
    return { activationMs: null, expiryMs: null }
  }
  const active = candidates.find((s) => {
    const act = parseMongoDateMs(s.Activation)
    const exp = parseMongoDateMs(s.Expiry)
    return act !== null && exp !== null && nowMs >= act && nowMs < exp
  })
  const chosen = active ?? candidates[0]
  return {
    activationMs: parseMongoDateMs(chosen.Activation),
    expiryMs: parseMongoDateMs(chosen.Expiry),
  }
}

function formatStanding(amount: number): string {
  return `${amount.toLocaleString('zh-CN')} 声望`
}

function resolveFornaxChallengeText(
  challengePath: string | undefined,
  exportChallenges: ExportChallengesMap | null,
  zhDict: ZhDictMap | null,
): { name: string; description: string } {
  if (!challengePath) {
    return { name: '赏金挑战', description: '完成当前赏金附加目标' }
  }

  const staticFallback = FORNAX_CHALLENGE_FALLBACK_ZH[challengePath]
  const meta = exportChallenges?.[challengePath]

  const rawName =
    (meta?.name && zhDict?.[meta.name]) ||
    (staticFallback?.nameKey && zhDict?.[staticFallback.nameKey]) ||
    undefined
  const rawDesc =
    (meta?.description && zhDict?.[meta.description]) ||
    (staticFallback?.descKey && zhDict?.[staticFallback.descKey]) ||
    undefined

  const requiredCount =
    typeof meta?.requiredCount === 'number' && Number.isFinite(meta.requiredCount)
      ? meta.requiredCount
      : staticFallback?.requiredCount

  const name = rawName
    ? sanitizeGameMarkup(rawName)
    : (staticFallback?.name ?? '赏金挑战')

  let description = ''
  if (rawDesc) {
    const lines = rawDesc
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    const mainLine = lines.length > 0 ? lines[lines.length - 1] : rawDesc
    const withCount =
      typeof requiredCount === 'number' && Number.isFinite(requiredCount)
        ? mainLine.split('|COUNT|').join(String(requiredCount))
        : mainLine
    description = sanitizeGameMarkup(withCount)
  }

  if (!description) {
    description = staticFallback?.description ?? name
  }

  return { name, description }
}

function formatFornaxRewardLabel(entry: FornaxRewardFallbackEntry): {
  fullName: string
  shortName: string
} {
  const shortName = entry.zhName
  const fullName =
    entry.count > 1
      ? `×${entry.count.toLocaleString('zh-CN')} ${entry.zhName}`
      : entry.zhName
  return { fullName, shortName }
}

function parseFornaxRewardTable(tablePath: string): {
  rewards: BountyRewardItem[]
  coreRewards: BountyRewardItem[]
} {
  const rawEntries = FORNAX_BOUNTY_REWARD_TABLES[tablePath]
  if (!rawEntries || rawEntries.length === 0) {
    return { rewards: [], coreRewards: [] }
  }

  const enriched = rawEntries.map((entry, idx) => {
    const { fullName, shortName } = formatFornaxRewardLabel(entry)
    return {
      id: `${tablePath}::${idx}::${entry.enName}#${entry.count}`,
      rawType: entry.enName,
      name: fullName,
      shortLabel: shortName,
      rarity: entry.rarity,
      chance: entry.chance,
      isHighlight: FORNAX_HIGHLIGHT_REWARD_ITEMS.has(entry.zhName),
      originalOrder: idx,
    }
  })

  enriched.sort((a, b) => {
    const rDiff = RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]
    if (rDiff !== 0) return rDiff
    if (a.isHighlight !== b.isHighlight) return a.isHighlight ? -1 : 1
    return a.originalOrder - b.originalOrder
  })

  const seenCore = new Set<string>()
  const coreRewards: BountyRewardItem[] = []
  const pushCore = (item: (typeof enriched)[number]) => {
    if (seenCore.has(item.shortLabel)) return
    seenCore.add(item.shortLabel)
    coreRewards.push({
      id: item.id,
      rawType: item.rawType,
      name: item.shortLabel,
      rarity: item.rarity,
      chance: item.chance,
      isHighlight: item.isHighlight,
    })
  }

  for (const item of enriched) {
    if (item.isHighlight) {
      pushCore(item)
      if (coreRewards.length >= 4) break
    }
  }

  if (coreRewards.length < 3) {
    for (const item of enriched) {
      if (!item.isHighlight) {
        pushCore(item)
        if (coreRewards.length >= 3) break
      }
    }
  }

  const rewards: BountyRewardItem[] = enriched.map((item) => ({
    id: item.id,
    rawType: item.rawType,
    name: item.name,
    rarity: item.rarity,
    chance: item.chance,
    isHighlight: item.isHighlight,
  }))

  return { rewards, coreRewards }
}

function buildFornaxHub(
  config: FornaxHubConfig,
  entries: readonly RawOracleBountyEntry[] | undefined,
  activationMs: number | null,
  expiryMs: number | null,
  exportRegions: ExportRegionsMap | null,
  exportChallenges: ExportChallengesMap | null,
  zhDict: ZhDictMap | null,
): FornaxBountyHubData {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      id: config.id,
      manifestKey: config.manifestKey,
      tag: 'TauFornaxSyndicate',
      name: config.name,
      regionLabel: config.regionLabel,
      activationMs,
      expiryMs,
      items: [],
      source: 'fallback',
    }
  }

  const items: FornaxBountyItem[] = entries.slice(0, 4).map((entry, idx) => {
    const nodeCode = entry.node ?? ''
    const resolved = resolveNodeInfo(nodeCode, exportRegions, zhDict)
    const challengePath = entry.challenge ?? ''
    const { name: challengeName, description: challengeDescription } =
      resolveFornaxChallengeText(challengePath, exportChallenges, zhDict)

    const [minEnemyLevel, maxEnemyLevel] =
      FORNAX_TIER_LEVEL_RANGES[idx] ?? FORNAX_TIER_LEVEL_RANGES[3]
    const levelRangeText = `Lv ${minEnemyLevel}-${maxEnemyLevel}`
    const tierIndex = idx + 1

    const normalStanding = FORNAX_NORMAL_STANDING[idx] ?? 4000
    const steelStanding = FORNAX_STEEL_STANDING[idx] ?? 6000
    const rewardTablePath =
      config.rewardTablePaths[idx] ?? config.rewardTablePaths[3]
    const { rewards, coreRewards } = parseFornaxRewardTable(rewardTablePath)

    const faction =
      resolved.faction && resolved.faction !== '未知派系'
        ? resolved.faction
        : '熔城溺亡帮'

    return {
      id: `fornax-${config.id}-${tierIndex}-${nodeCode}`,
      tierIndex,
      nodeCode,
      nodeName: resolved.nodeName,
      missionType: resolved.missionType,
      faction,
      hubId: config.id,
      hubName: config.name,
      minEnemyLevel,
      maxEnemyLevel,
      levelRangeText,
      challengePath,
      challengeName,
      challengeDescription,
      rewardStandingAmount: normalStanding,
      rewardStandingUnit: '声望',
      rewardStandingText: formatStanding(normalStanding),
      steelPathStandingText: formatStanding(steelStanding),
      rewardTablePath,
      rewards,
      coreRewards,
    }
  })

  return {
    id: config.id,
    manifestKey: config.manifestKey,
    tag: 'TauFornaxSyndicate',
    name: config.name,
    regionLabel: config.regionLabel,
    activationMs,
    expiryMs,
    items,
    source: 'live',
  }
}

export function parseFornaxBounties(
  worldState: RawWorldState | null | undefined,
  fornaxCycle: RawFornaxBountyCycle | null | undefined,
  exportRegions: ExportRegionsMap | null,
  exportChallenges: ExportChallengesMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
): FornaxBountiesData {
  const syndicates = Array.isArray(worldState?.SyndicateMissions)
    ? worldState.SyndicateMissions
    : []

  const windowInfo = selectFornaxSyndicateWindow(syndicates, nowMs)
  const activationMs =
    parseMongoDateMs(fornaxCycle?.activation) ?? windowInfo.activationMs
  const expiryMs =
    parseMongoDateMs(fornaxCycle?.expiry) ?? windowInfo.expiryMs

  const byId = {} as Record<FornaxBountyHubId, FornaxBountyHubData>
  for (const cfg of FORNAX_HUB_CONFIGS) {
    const entries = fornaxCycle?.bounties?.[cfg.id]
    byId[cfg.id] = buildFornaxHub(
      cfg,
      entries,
      activationMs,
      expiryMs,
      exportRegions,
      exportChallenges,
      zhDict,
    )
  }

  return {
    casino: byId.casino,
    docks: byId.docks,
    junkyard: byId.junkyard,
    activationMs,
    expiryMs,
    seed: typeof fornaxCycle?.seed === 'number' ? fornaxCycle.seed : null,
  }
}
