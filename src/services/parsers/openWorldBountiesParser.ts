/**
 * 三大平原赏金（夜灵平野 / 奥布山谷 / 魔胎之境）纯数据解析层
 *
 * 实盘机制：
 * - worldState.php -> SyndicateMissions 中 CetusSyndicate / SolarisSyndicate / EntratiSyndicate
 *   各自包含当前周期与下一周期共 2 组记录，每组含完整 Jobs[]（1-5 阶普通 + Lv100 钢铁 + 合一众 / 隔离库）。
 * - 赏金中文标题通过 ExportBounties.json + dict.zh.json 100% 精准译出；
 *   奖励轮次（A/B/C）从 job.rewards 路径及本地推算引擎（bountyCycleResolver）解析并附带当期代表奖励。
 */

import { PLAIN_BOUNTY_TITLES_FALLBACK_ZH } from '../../data/plainBountiesFallback'
import {
  DEIMOS_VAULT_CHAMBER_ZH_MAP,
  resolveFeaturedRotationRewards,
} from '../../i18n/endgame-zh-CN'
import { sanitizeGameMarkup } from '../../i18n/zh-CN'
import type {
  BountyRotation,
  ExportBountiesMap,
  ExportRewardsMap,
  OpenWorldBountiesData,
  OpenWorldBountyCategory,
  OpenWorldBountyHubData,
  OpenWorldBountyId,
  OpenWorldBountyJob,
  RawOracleBountyCycle,
  RawSyndicateJob,
} from '../../types/endgame'
import { parseMongoDateMs } from '../../utils/time'
import type { ZhDictMap } from '../api/staticCache'
import {
  parseBountyRewardTable,
  resolveOpenWorldBountyRewardTablePath,
} from './bountyRewardsParser'
import type { RawSyndicateMission, RawWorldState } from './types'

interface OpenWorldHubConfig {
  id: OpenWorldBountyId
  tag: 'CetusSyndicate' | 'SolarisSyndicate' | 'EntratiSyndicate'
  name: string
  regionLabel: string
  standingUnit: '声望' | '母亲代币'
}

const OPEN_WORLD_HUB_CONFIGS: readonly OpenWorldHubConfig[] = [
  {
    id: 'cetus',
    tag: 'CetusSyndicate',
    name: '夜灵平野',
    regionLabel: '地球',
    standingUnit: '声望',
  },
  {
    id: 'vallis',
    tag: 'SolarisSyndicate',
    name: '奥布山谷',
    regionLabel: '金星',
    standingUnit: '声望',
  },
  {
    id: 'cambion',
    tag: 'EntratiSyndicate',
    name: '魔胎之境',
    regionLabel: '火卫二',
    standingUnit: '母亲代币',
  },
]

function normalizeRotation(raw: string | undefined | null): BountyRotation | null {
  if (raw === 'A' || raw === 'B' || raw === 'C') return raw
  return null
}

function extractRotationFromRewardPath(
  rewardsPath: string | undefined,
): BountyRotation | null {
  if (!rewardsPath) return null
  const match = rewardsPath.match(/Table([ABC])Rewards/i)
  if (!match) return null
  return normalizeRotation(match[1].toUpperCase())
}

function selectActiveOpenWorldSyndicate(
  syndicates: readonly RawSyndicateMission[],
  tag: string,
  nowMs: number,
): RawSyndicateMission | null {
  const candidates = syndicates.filter((s) => s?.Tag === tag)
  if (candidates.length === 0) return null

  const active = candidates.find((s) => {
    const act = parseMongoDateMs(s.Activation)
    const exp = parseMongoDateMs(s.Expiry)
    return act !== null && exp !== null && nowMs >= act && nowMs < exp
  })
  if (active) return active

  // 若本地时钟刚跨过旧周期，优先取未过期的最早一条
  const upcoming = candidates
    .filter((s) => {
      const exp = parseMongoDateMs(s.Expiry)
      return exp !== null && exp > nowMs
    })
    .sort((a, b) => {
      const expA = parseMongoDateMs(a.Expiry) ?? 0
      const expB = parseMongoDateMs(b.Expiry) ?? 0
      return expA - expB
    })
  return upcoming[0] ?? candidates[0]
}

function classifyJob(job: RawSyndicateJob): OpenWorldBountyCategory {
  if (job.isVault) return 'vault'
  if (job.jobType && job.jobType.includes('/Narmer/')) return 'narmer'
  if (typeof job.minEnemyLevel === 'number' && job.minEnemyLevel >= 100) {
    return 'steel-path'
  }
  return 'normal'
}

function resolveJobTitle(
  job: RawSyndicateJob,
  category: OpenWorldBountyCategory,
  vaultOrder: number,
  normalOrder: number,
  exportBounties: ExportBountiesMap | null,
  zhDict: ZhDictMap | null,
): string {
  if (category === 'vault') {
    const chamber = job.locationTag
      ? DEIMOS_VAULT_CHAMBER_ZH_MAP[job.locationTag]
      : null
    return chamber
      ? `隔离库 ${vaultOrder} 阶（${chamber}）`
      : `隔离库赏金 ${vaultOrder} 阶`
  }

  if (job.jobType) {
    const meta = exportBounties?.[job.jobType]
    if (meta?.name && zhDict?.[meta.name]) {
      return sanitizeGameMarkup(zhDict[meta.name])
    }
    const staticTitle = PLAIN_BOUNTY_TITLES_FALLBACK_ZH[job.jobType]
    if (staticTitle) {
      return staticTitle
    }
  }

  if (category === 'steel-path') return '钢铁之路赏金'
  if (category === 'narmer') return '合一众赏金'
  return `平原赏金 ${normalOrder} 阶`
}

function buildOpenWorldHub(
  config: OpenWorldHubConfig,
  rawSyndicate: RawSyndicateMission | null,
  cycleRot: BountyRotation | null,
  cycleVaultRot: BountyRotation | null,
  exportBounties: ExportBountiesMap | null,
  exportRewards: ExportRewardsMap | null,
  dynamicRewardItemNames: Readonly<Record<string, string>> | null,
  zhDict: ZhDictMap | null,
): OpenWorldBountyHubData {
  if (!rawSyndicate || !Array.isArray(rawSyndicate.Jobs) || rawSyndicate.Jobs.length === 0) {
    return {
      id: config.id,
      tag: config.tag,
      name: config.name,
      regionLabel: config.regionLabel,
      activationMs: parseMongoDateMs(rawSyndicate?.Activation),
      expiryMs: parseMongoDateMs(rawSyndicate?.Expiry),
      rotation: cycleRot,
      vaultRotation: config.id === 'cambion' ? cycleVaultRot : null,
      normalJobs: [],
      steelPathJobs: [],
      specialJobs: [],
      allJobs: [],
      featuredRewards: resolveFeaturedRotationRewards(
        config.id === 'cambion' ? cycleVaultRot : cycleRot,
        zhDict,
        config.id === 'cambion',
      ),
      source: 'fallback',
    }
  }

  const normalJobs: OpenWorldBountyJob[] = []
  const steelPathJobs: OpenWorldBountyJob[] = []
  const specialJobs: OpenWorldBountyJob[] = []
  const allJobs: OpenWorldBountyJob[] = []

  let normalCounter = 0
  let vaultCounter = 0
  let detectedNormalRot: BountyRotation | null = cycleRot
  let detectedVaultRot: BountyRotation | null =
    config.id === 'cambion' ? cycleVaultRot : null

  rawSyndicate.Jobs.forEach((job, idx) => {
    const category = classifyJob(job)
    if (category === 'normal') normalCounter += 1
    if (category === 'vault') vaultCounter += 1

    const jobRot =
      extractRotationFromRewardPath(job.rewards) ??
      (category === 'vault' ? cycleVaultRot : cycleRot)
    if (category === 'normal' && !detectedNormalRot && jobRot) {
      detectedNormalRot = jobRot
    }
    if (category === 'vault' && !detectedVaultRot && jobRot) {
      detectedVaultRot = jobRot
    }

    const minEnemyLevel =
      typeof job.minEnemyLevel === 'number' && Number.isFinite(job.minEnemyLevel)
        ? job.minEnemyLevel
        : null
    const maxEnemyLevel =
      typeof job.maxEnemyLevel === 'number' && Number.isFinite(job.maxEnemyLevel)
        ? job.maxEnemyLevel
        : null
    const levelRangeText =
      minEnemyLevel !== null && maxEnemyLevel !== null
        ? minEnemyLevel === maxEnemyLevel
          ? `Lv ${minEnemyLevel}`
          : `Lv ${minEnemyLevel}-${maxEnemyLevel}`
        : null

    const xpList = Array.isArray(job.xpAmounts)
      ? job.xpAmounts.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
      : []
    const totalStanding = xpList.reduce((acc, n) => acc + n, 0)
    const stageCount = xpList.length > 0 ? xpList.length : category === 'normal' && normalCounter <= 2 ? 3 : 5

    const title = resolveJobTitle(
      job,
      category,
      vaultCounter,
      normalCounter,
      exportBounties,
      zhDict,
    )
    const locationLabel =
      category === 'vault' && job.locationTag
        ? (DEIMOS_VAULT_CHAMBER_ZH_MAP[job.locationTag] ?? '隔离库')
        : null
    const isEndless =
      Boolean(job.endless) ||
      Boolean(job.jobType?.includes('Endless')) ||
      title.includes('无尽')

    const tierIndex =
      category === 'normal'
        ? normalCounter
        : category === 'vault'
          ? vaultCounter
          : idx + 1

    const rewardTablePath = resolveOpenWorldBountyRewardTablePath(
      job.rewards,
      config.id,
      category,
      tierIndex,
      jobRot,
    )
    const parsedRewards = parseBountyRewardTable(
      rewardTablePath,
      exportRewards,
      zhDict,
      dynamicRewardItemNames,
    )

    const parsedJob: OpenWorldBountyJob = {
      id: `${config.id}-${idx}-${job.jobType ?? job.locationTag ?? category}`,
      tierIndex,
      category,
      jobType: job.jobType ?? null,
      title,
      minEnemyLevel,
      maxEnemyLevel,
      levelRangeText,
      stageCount,
      totalStanding,
      standingUnit: config.standingUnit,
      rotation: jobRot,
      locationLabel,
      isEndless,
      rewardTablePath,
      rewards: parsedRewards.rewards,
      coreRewards: parsedRewards.coreRewards,
    }

    allJobs.push(parsedJob)
    if (category === 'normal') {
      normalJobs.push(parsedJob)
    } else if (category === 'steel-path') {
      steelPathJobs.push(parsedJob)
    } else {
      specialJobs.push(parsedJob)
    }
  })

  const featuredRewards =
    config.id === 'cambion'
      ? resolveFeaturedRotationRewards(detectedVaultRot, zhDict, true)
      : resolveFeaturedRotationRewards(detectedNormalRot, zhDict, false)

  return {
    id: config.id,
    tag: config.tag,
    name: config.name,
    regionLabel: config.regionLabel,
    activationMs: parseMongoDateMs(rawSyndicate.Activation),
    expiryMs: parseMongoDateMs(rawSyndicate.Expiry),
    rotation: detectedNormalRot,
    vaultRotation: detectedVaultRot,
    normalJobs,
    steelPathJobs,
    specialJobs,
    allJobs,
    featuredRewards,
    source: 'live',
  }
}

export function parseOpenWorldBounties(
  worldState: RawWorldState | null | undefined,
  oracleBountyCycle: RawOracleBountyCycle | null | undefined,
  exportBounties: ExportBountiesMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
  exportRewards: ExportRewardsMap | null = null,
  dynamicRewardItemNames: Readonly<Record<string, string>> | null = null,
): OpenWorldBountiesData {
  const syndicates = Array.isArray(worldState?.SyndicateMissions)
    ? worldState.SyndicateMissions
    : []

  const cycleRot = normalizeRotation(oracleBountyCycle?.rot)
  const cycleVaultRot = normalizeRotation(oracleBountyCycle?.vaultRot)

  const byId = {} as Record<OpenWorldBountyId, OpenWorldBountyHubData>
  for (const cfg of OPEN_WORLD_HUB_CONFIGS) {
    const activeSyndicate = selectActiveOpenWorldSyndicate(
      syndicates,
      cfg.tag,
      nowMs,
    )
    byId[cfg.id] = buildOpenWorldHub(
      cfg,
      activeSyndicate,
      cycleRot,
      cycleVaultRot,
      exportBounties,
      exportRewards,
      dynamicRewardItemNames,
      zhDict,
    )
  }

  return {
    cetus: byId.cetus,
    vallis: byId.vallis,
    cambion: byId.cambion,
  }
}
