/**
 * 三大区域赏金（扎里曼 / 解剖圣所 / 1999）纯数据解析层
 *
 * 实盘机制：
 * - worldState.php -> SyndicateMissions 仅包含 ZarimanSyndicate / EntratiLabSyndicate / HexSyndicate
 *   的刷新周期（Activation / Expiry）与 Seed，不直接下发 Jobs；
 * - 具体赏金节点、挑战条件、1999 同行队友与扎里曼占领派系已通过本地确定性引擎 `bountyCycleResolver.ts`
 *   直接由 `worldState.php` 推算，彻底脱离第三方实时接口依赖；
 * - 节点名与挑战条件优先查 ExportRegions/ExportChallenges + dict.zh.json，缺失时无缝命中本地静态兜底表。
 */

import { AREA_BOUNTY_CHALLENGE_FALLBACK_ZH } from '../../data/bounties/areaBountyFallbacks'
import { translateHexAlly } from '../../i18n/endgame-zh-CN'
import { sanitizeGameMarkup, translateFaction } from '../../i18n/zh-CN'
import type {
  AreaBountiesData,
  AreaBountyHubData,
  AreaBountyId,
  AreaBountyItem,
  BountyRotation,
  ExportChallengesMap,
  ExportRewardsMap,
  RawOracleBountyCycle,
  RawOracleBountyEntry,
} from '../../types/endgame'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import {
  parseBountyRewardTable,
  resolveAreaBountyRewardTablePath,
} from './bountyRewardsParser'
import { resolveNodeInfo } from './nodeResolver'
import type { RawSyndicateMission, RawWorldState } from './types'

interface AreaHubConfig {
  id: AreaBountyId
  tag: 'ZarimanSyndicate' | 'EntratiLabSyndicate' | 'HexSyndicate'
  name: string
  regionLabel: string
  defaultLevelRanges: ReadonlyArray<readonly [number, number]>
}

const AREA_HUB_CONFIGS: readonly AreaHubConfig[] = [
  {
    id: 'zariman',
    tag: 'ZarimanSyndicate',
    name: '扎里曼',
    regionLabel: '扎里曼',
    defaultLevelRanges: [
      [50, 55],
      [60, 65],
      [70, 75],
      [90, 95],
      [110, 115],
    ],
  },
  {
    id: 'sanctum',
    tag: 'EntratiLabSyndicate',
    name: '解剖圣所',
    regionLabel: '火卫二',
    defaultLevelRanges: [
      [55, 60],
      [65, 70],
      [75, 80],
      [95, 100],
      [115, 120],
    ],
  },
  {
    id: 'hex1999',
    tag: 'HexSyndicate',
    name: '1999',
    regionLabel: '霍瓦尼亚（1999）',
    defaultLevelRanges: [
      [65, 70],
      [75, 80],
      [85, 90],
      [95, 100],
      [105, 110],
      [115, 120],
      [115, 120],
    ],
  },
]

function normalizeRotation(raw: string | undefined | null): BountyRotation | null {
  if (raw === 'A' || raw === 'B' || raw === 'C') return raw
  return null
}

function selectActiveSyndicateWindow(
  syndicates: readonly RawSyndicateMission[],
  tag: string,
  nowMs: number,
): { activationMs: number | null; expiryMs: number | null } {
  const candidates = syndicates.filter((s) => s?.Tag === tag)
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

function resolveChallengeText(
  challengePath: string | undefined,
  exportChallenges: ExportChallengesMap | null,
  zhDict: ZhDictMap | null,
): { name: string; description: string } {
  if (!challengePath) {
    return { name: '赏金挑战', description: '完成当前赏金附加目标' }
  }

  const staticFallback = AREA_BOUNTY_CHALLENGE_FALLBACK_ZH[challengePath]
  const meta = exportChallenges?.[challengePath]
  const rawName = meta?.name ? zhDict?.[meta.name] : undefined
  const rawDesc = meta?.description ? zhDict?.[meta.description] : undefined

  const name = rawName
    ? sanitizeGameMarkup(rawName)
    : (staticFallback?.name ?? '赏金挑战')

  let description = ''
  if (rawDesc) {
    // 1999 赏金描述首行常包含 |OPEN_COLOR||ALLY|的赏金任务|CLOSE_COLOR|，取末行真实条件描述
    const lines = rawDesc
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    const mainLine = lines.length > 0 ? lines[lines.length - 1] : rawDesc
    const withCount =
      typeof meta?.requiredCount === 'number' && Number.isFinite(meta.requiredCount)
        ? mainLine.split('|COUNT|').join(String(meta.requiredCount))
        : mainLine
    description = sanitizeGameMarkup(withCount)
  }

  if (!description) {
    description = staticFallback?.description ?? name
  }

  return { name, description }
}

interface AreaStandingSpec {
  unit: '声望' | '虚空刺翎'
  normalByTier: readonly number[]
  steelByTier: readonly number[]
  antivirusNormal?: number
  antivirusSteel?: number
}

/** 各区域赏金确切阶位产出表（实盘 bounty-cycle 不下发声望/虚空刺翎字段时精准兜底） */
const AREA_STANDING_SPECS: Record<AreaBountyId, AreaStandingSpec> = {
  zariman: {
    unit: '虚空刺翎',
    normalByTier: [1, 2, 3, 4, 5],
    steelByTier: [2, 3, 5, 6, 8],
  },
  sanctum: {
    unit: '声望',
    normalByTier: [1000, 2000, 3000, 4000, 5000],
    steelByTier: [1500, 3000, 4500, 6000, 7500],
  },
  hex1999: {
    unit: '声望',
    normalByTier: [1000, 2000, 3000, 4000, 5000, 6000],
    steelByTier: [1500, 3000, 4500, 6000, 7500, 9000],
    antivirusNormal: 1000,
    antivirusSteel: 1500,
  },
}

function formatAreaStanding(amount: number, unit: '声望' | '虚空刺翎'): string {
  return `${amount.toLocaleString('zh-CN')} ${unit}`
}

function resolveAreaTierStanding(
  hubId: AreaBountyId,
  tierIndex: number,
  isAntivirus: boolean,
): {
  amount: number
  unit: '声望' | '虚空刺翎'
  text: string
  steelText: string
} {
  const spec = AREA_STANDING_SPECS[hubId]
  const normalAmount =
    isAntivirus && typeof spec.antivirusNormal === 'number'
      ? spec.antivirusNormal
      : (spec.normalByTier[tierIndex - 1] ??
        spec.normalByTier[spec.normalByTier.length - 1] ??
        1000)
  const steelAmount =
    isAntivirus && typeof spec.antivirusSteel === 'number'
      ? spec.antivirusSteel
      : (spec.steelByTier[tierIndex - 1] ??
        spec.steelByTier[spec.steelByTier.length - 1] ??
        Math.round(normalAmount * 1.5))

  return {
    amount: normalAmount,
    unit: spec.unit,
    text: formatAreaStanding(normalAmount, spec.unit),
    steelText: formatAreaStanding(steelAmount, spec.unit),
  }
}

function buildAreaHub(
  config: AreaHubConfig,
  entries: readonly RawOracleBountyEntry[] | undefined,
  syndicateWindow: { activationMs: number | null; expiryMs: number | null },
  bountyCycleExpiryMs: number | null,
  zarimanFaction: string | null,
  exportRegions: ExportRegionsMap | null,
  exportChallenges: ExportChallengesMap | null,
  exportRewards: ExportRewardsMap | null,
  dynamicRewardItemNames: Readonly<Record<string, string>> | null,
  zhDict: ZhDictMap | null,
): AreaBountyHubData {
  const expiryMs = bountyCycleExpiryMs ?? syndicateWindow.expiryMs
  const activeFaction = config.id === 'zariman' ? zarimanFaction : null

  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      id: config.id,
      tag: config.tag,
      name: config.name,
      regionLabel: config.regionLabel,
      activeFaction,
      activationMs: syndicateWindow.activationMs,
      expiryMs,
      items: [],
      source: 'fallback',
    }
  }

  const items: AreaBountyItem[] = entries.map((entry, idx) => {
    const nodeCode = entry.node ?? ''
    const resolved = resolveNodeInfo(nodeCode, exportRegions, zhDict)
    const { name: challengeName, description: challengeDescription } =
      resolveChallengeText(entry.challenge, exportChallenges, zhDict)
    const allyName =
      config.id === 'hex1999' ? translateHexAlly(entry.ally) : null
    const isAntivirus =
      config.id === 'hex1999' &&
      (Boolean(entry.challenge?.includes('/Lich/')) || !entry.ally)

    const fallbackLevel = config.defaultLevelRanges[idx]
    const minEnemyLevel = fallbackLevel?.[0] ?? resolved.minEnemyLevel ?? null
    const maxEnemyLevel = fallbackLevel?.[1] ?? resolved.maxEnemyLevel ?? null
    const levelRangeText =
      minEnemyLevel !== null && maxEnemyLevel !== null
        ? `Lv ${minEnemyLevel}-${maxEnemyLevel}`
        : null

    const faction =
      config.id === 'zariman' && activeFaction
        ? activeFaction
        : resolved.faction

    const tierIndex = idx + 1
    const standing = resolveAreaTierStanding(config.id, tierIndex, isAntivirus)
    const rewardTablePath = resolveAreaBountyRewardTablePath(
      config.id,
      tierIndex,
      isAntivirus,
    )
    const parsedRewards = parseBountyRewardTable(
      rewardTablePath,
      exportRewards,
      zhDict,
      dynamicRewardItemNames,
    )

    return {
      id: `${config.id}-${tierIndex}-${nodeCode}`,
      tierIndex,
      nodeCode,
      nodeName: resolved.nodeName,
      missionType: resolved.missionType,
      faction,
      minEnemyLevel,
      maxEnemyLevel,
      levelRangeText,
      challengeName,
      challengeDescription,
      allyName,
      isAntivirus,
      rewardStandingAmount: standing.amount,
      rewardStandingUnit: standing.unit,
      rewardStandingText: standing.text,
      steelPathStandingText: standing.steelText,
      rewardTablePath,
      rewards: parsedRewards.rewards,
      coreRewards: parsedRewards.coreRewards,
    }
  })

  return {
    id: config.id,
    tag: config.tag,
    name: config.name,
    regionLabel: config.regionLabel,
    activeFaction,
    activationMs: syndicateWindow.activationMs,
    expiryMs,
    items,
    source: 'live',
  }
}

export function parseAreaBounties(
  worldState: RawWorldState | null | undefined,
  oracleBountyCycle: RawOracleBountyCycle | null | undefined,
  exportRegions: ExportRegionsMap | null,
  exportChallenges: ExportChallengesMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
  exportRewards: ExportRewardsMap | null = null,
  dynamicRewardItemNames: Readonly<Record<string, string>> | null = null,
): AreaBountiesData {
  const syndicates = Array.isArray(worldState?.SyndicateMissions)
    ? worldState.SyndicateMissions
    : []

  const cycleExpiryMs = parseMongoDateMs(oracleBountyCycle?.expiry)
  const rotation = normalizeRotation(oracleBountyCycle?.rot)
  const vaultRotation = normalizeRotation(oracleBountyCycle?.vaultRot)
  const zarimanFaction = oracleBountyCycle?.zarimanFaction
    ? translateFaction(oracleBountyCycle.zarimanFaction, zhDict)
    : null

  const byId = {} as Record<AreaBountyId, AreaBountyHubData>
  for (const cfg of AREA_HUB_CONFIGS) {
    const windowInfo = selectActiveSyndicateWindow(syndicates, cfg.tag, nowMs)
    const entries = oracleBountyCycle?.bounties?.[cfg.tag]
    byId[cfg.id] = buildAreaHub(
      cfg,
      entries,
      windowInfo,
      cycleExpiryMs,
      zarimanFaction,
      exportRegions,
      exportChallenges,
      exportRewards,
      dynamicRewardItemNames,
      zhDict,
    )
  }

  return {
    zariman: byId.zariman,
    sanctum: byId.sanctum,
    hex1999: byId.hex1999,
    expiryMs:
      cycleExpiryMs ??
      byId.zariman.expiryMs ??
      byId.sanctum.expiryMs ??
      byId.hex1999.expiryMs,
    rotation,
    vaultRotation,
  }
}
