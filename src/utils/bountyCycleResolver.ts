/**
 * 区域赏金（扎里曼 / 解剖圣所 / 1999）本地确定性推算引擎
 *
 * 严格 1:1 复刻 browse.wf `bounty-cycle.pluto` 的 64 位 LCG PRNG、Fisher-Yates 洗牌与挑战抽取顺序，
 * 直接基于官方 `worldState.php` 推算与原 `oracle.browse.wf/bounty-cycle` 100% 一致的数据结构，
 * 彻底消除对第三方实时赏金接口的强依赖。
 */

import entratiLabsJobManifest from '../data/bounties/EntratiLabsJobManifest.json'
import tauCasinoJobManifest from '../data/bounties/TauCasinoJobManifest.json'
import tauDocksJobManifest from '../data/bounties/TauDocksJobManifest.json'
import tauJunkyardJobManifest from '../data/bounties/TauJunkyardJobManifest.json'
import wf1999JobManifest from '../data/bounties/WF1999JobManifest.json'
import zarimanJobManifest from '../data/bounties/ZarimanJobManifest.json'
import type { RawSyndicateMission, RawWorldState } from '../services/parsers/types'
import type {
  RawFornaxBountyCycle,
  RawOracleBountyCycle,
  RawOracleBountyEntry,
} from '../types/endgame'
import { parseMongoDateMs } from './time'

export interface JobManifestChallengeGroup {
  Node: string
  LevelKey?: string
  CheckFaction: number
  Faction?: string
  challenges: readonly string[]
}

export interface JobManifestDifficultyTier {
  enemyLevelModifier?: number
  xpAmount?: number
  chemistryAmount?: number
  rewards?: string
  endless?: number
  challenges: readonly JobManifestChallengeGroup[]
}

export interface JobManifestData {
  ChallengeMissionNodes: readonly string[]
  ChallengeMissionDifficultyTiers: readonly JobManifestDifficultyTier[]
  HardModeRewards?: string
  XpItemType?: string
}

export interface JobManifestFile {
  parent?: string
  data: JobManifestData
}

const MASK_64 = 0xffffffffffffffffn
const MUL = 0x5851f42d4c957f2dn
const INC = 0x14057b7ef767814fn

const PROTOFRAME_ALLY_PREFIX = '/Lotus/Types/Gameplay/1999Wf/ProtoframeAllies/'

/** 1999 赏金固定同伴列表（顺序不可改动，否则将影响 PRNG 洗牌结果） */
export const HEX_BOUNTY_AGENTS: readonly string[] = [
  `${PROTOFRAME_ALLY_PREFIX}AmirAllyAgent`,
  `${PROTOFRAME_ALLY_PREFIX}AoiAllyAgent`,
  `${PROTOFRAME_ALLY_PREFIX}ArthurAllyAgent`,
  `${PROTOFRAME_ALLY_PREFIX}EleanorAllyAgent`,
  `${PROTOFRAME_ALLY_PREFIX}LettieAllyAgent`,
  `${PROTOFRAME_ALLY_PREFIX}QuincyAllyAgent`,
]

const NODE_EXCLUDED_AGENT_MAP: Readonly<Record<string, string>> = {
  SolNode856: `${PROTOFRAME_ALLY_PREFIX}ArthurAllyAgent`,
  SolNode852: `${PROTOFRAME_ALLY_PREFIX}LettieAllyAgent`,
  SolNode851: `${PROTOFRAME_ALLY_PREFIX}AmirAllyAgent`,
  SolNode850: `${PROTOFRAME_ALLY_PREFIX}EleanorAllyAgent`,
  SolNode853: `${PROTOFRAME_ALLY_PREFIX}AoiAllyAgent`,
  SolNode854: `${PROTOFRAME_ALLY_PREFIX}QuincyAllyAgent`,
}

const CHALLENGE_NORM_TOKENS = ['Easy', 'VeryHard', 'Hard', 'Challenge'] as const

const ZARIMAN_MANIFEST = zarimanJobManifest as unknown as JobManifestFile
const ENTRATI_LABS_MANIFEST = entratiLabsJobManifest as unknown as JobManifestFile
const WF1999_MANIFEST = wf1999JobManifest as unknown as JobManifestFile
const TAU_CASINO_MANIFEST = tauCasinoJobManifest as unknown as JobManifestFile
const TAU_DOCKS_MANIFEST = tauDocksJobManifest as unknown as JobManifestFile
const TAU_JUNKYARD_MANIFEST = tauJunkyardJobManifest as unknown as JobManifestFile

export interface BountyPrng {
  setSeed: (rawSeed: number | bigint) => void
  sri: (min: number, max: number) => number
  sst: <T>(arr: T[]) => void
}

/**
 * 64 位无符号整数 LCG PRNG（严格使用 BigInt 模拟 64 位无符号回绕）
 */
export function createBountyPrng(initialSeed: number | bigint = 0n): BountyPrng {
  let seed = BigInt.asUintN(64, BigInt(initialSeed))

  const setSeed = (rawSeed: number | bigint): void => {
    seed = BigInt.asUintN(64, BigInt(rawSeed))
  }

  const sri = (min: number, max: number): number => {
    const diff = max - min
    if (diff === 0) {
      return min
    }
    seed = (MUL * seed + INC) & MASK_64
    const hi = Number((seed >> 32n) & 0x3fffffffn)
    return min + (hi % (diff + 1))
  }

  const sst = <T>(arr: T[]): void => {
    for (let size = arr.length; size >= 2; size -= 1) {
      const randIdx = sri(0, size - 1)
      const tmp = arr[size - 1]
      arr[size - 1] = arr[randIdx]
      arr[randIdx] = tmp
    }
  }

  return { setSeed, sri, sst }
}

/**
 * 挑战路径归一化：取 `/` 分割最后一段，严格按 `['Easy', 'VeryHard', 'Hard', 'Challenge']`
 * 顺序查找首个命中子串并截取其左侧前缀（必须先查 VeryHard 再查 Hard）。
 */
export function getNormalisedChallengeName(path: string): string {
  const lastSegment = path.split('/').pop() ?? path
  for (const token of CHALLENGE_NORM_TOKENS) {
    const idx = lastSegment.indexOf(token)
    if (idx !== -1) {
      return lastSegment.slice(0, idx)
    }
  }
  return lastSegment
}

/**
 * 核心确定性赏金推算（禁止原地污染导入的静态 JSON）
 */
export function computeBounties(
  jobManifestData: JobManifestData,
  rawSeed: number | bigint,
  zarimanFaction: 'FC_GRINEER' | 'FC_CORPUS',
  agents?: readonly string[],
): RawOracleBountyEntry[] {
  const nodes = [...jobManifestData.ChallengeMissionNodes]
  const agentsCopy = agents ? [...agents] : undefined

  const prng = createBountyPrng(rawSeed)
  prng.setSeed(rawSeed)
  prng.sst(nodes)

  const lichNodes = agentsCopy
    ? ['SolNode852', 'SolNode850', 'SolNode854']
    : [...nodes]

  if (agentsCopy) {
    if (agentsCopy.length > 0 && agentsCopy.length < nodes.length) {
      const v105 = ['SolNode851', 'SolNode852', 'SolNode853', 'SolNode854']
      prng.sst(v105)
      while (agentsCopy.length < nodes.length && v105.length > 0) {
        const nodeToRemove = v105.shift()!
        const matchIdx = nodes.indexOf(nodeToRemove)
        if (matchIdx !== -1) {
          nodes.splice(matchIdx, 1)
        }
      }
    }

    prng.sst(agentsCopy)

    const limit = Math.min(agentsCopy.length, nodes.length)
    for (let i = 0; i < limit; i += 1) {
      if (agentsCopy[i] === NODE_EXCLUDED_AGENT_MAP[nodes[i]]) {
        const nextIdx = (i + 1) % agentsCopy.length
        const tmp = agentsCopy[i]
        agentsCopy[i] = agentsCopy[nextIdx]
        agentsCopy[nextIdx] = tmp
      }
    }
  }

  const bounties: RawOracleBountyEntry[] = []
  const seenNormalized = new Set<string>()
  const tiers = jobManifestData.ChallengeMissionDifficultyTiers

  for (let i = 0; i < tiers.length; i += 1) {
    const tier = tiers[i]
    const bounty: RawOracleBountyEntry = {}

    if (i < nodes.length) {
      bounty.node = nodes[i]
      if (agentsCopy) {
        bounty.ally = agentsCopy[i]
      }
    } else {
      bounty.node = lichNodes[prng.sri(0, lichNodes.length - 1)]
    }

    const interesting: string[] = []
    const uninteresting: string[] = []

    for (const entry of tier.challenges) {
      if (
        (entry.Node === '' || entry.Node === bounty.node) &&
        (entry.CheckFaction === 0 || zarimanFaction === entry.Faction)
      ) {
        for (const challengePath of entry.challenges) {
          const norm = getNormalisedChallengeName(challengePath)
          if (!seenNormalized.has(norm)) {
            interesting.push(challengePath)
          } else {
            uninteresting.push(challengePath)
          }
        }
      }
    }

    if (interesting.length > 0) {
      const picked = interesting[prng.sri(0, interesting.length - 1)]
      bounty.challenge = picked
      seenNormalized.add(getNormalisedChallengeName(picked))
    } else if (uninteresting.length > 0) {
      const picked = uninteresting[prng.sri(0, uninteresting.length - 1)]
      bounty.challenge = picked
      seenNormalized.add(getNormalisedChallengeName(picked))
    }

    bounties.push(bounty)
  }

  return bounties
}

function findActiveSyndicateByTag(
  syndicates: readonly RawSyndicateMission[],
  tag: string,
  nowSec: number,
): RawSyndicateMission | null {
  let firstMatch: RawSyndicateMission | null = null
  for (const s of syndicates) {
    if (s?.Tag !== tag) continue
    if (!firstMatch) firstMatch = s
    const actMs = parseMongoDateMs(s.Activation)
    const expMs = parseMongoDateMs(s.Expiry)
    if (actMs !== null && expMs !== null) {
      const actSec = Math.floor(actMs / 1000)
      const expSec = Math.floor(expMs / 1000)
      if (actSec <= nowSec && nowSec < expSec) {
        return s
      }
    }
  }
  return firstMatch
}

function extractRotationLetter(
  rewardsPath: string | undefined,
): string | undefined {
  if (typeof rewardsPath !== 'string' || rewardsPath.length === 0) {
    return undefined
  }
  const tableRewardsMatch = rewardsPath.match(/Table([ABC])Rewards/i)
  if (tableRewardsMatch?.[1]) {
    return tableRewardsMatch[1].toUpperCase()
  }
  const genericTableMatch = rewardsPath.match(/Table([ABC])(?=[A-Z_]|$)/)
  if (genericTableMatch?.[1]) {
    return genericTableMatch[1].toUpperCase()
  }
  return undefined
}

/**
 * 从官方 `worldState.php` 确定性推算当前周期的区域赏金与平原轮换字母，
 * 输出与原 `oracle.browse.wf/bounty-cycle` 100% 一致的数据结构。
 */
export function resolveBountyCycleFromWorldState(
  worldState: RawWorldState | null | undefined,
  nowMs: number = Date.now(),
): RawOracleBountyCycle | null {
  const syndicates = Array.isArray(worldState?.SyndicateMissions)
    ? worldState.SyndicateMissions
    : []
  if (syndicates.length === 0) {
    return null
  }

  const nowSec = Math.floor(nowMs / 1000)

  const hex = findActiveSyndicateByTag(syndicates, 'HexSyndicate', nowSec)
  const zariman = findActiveSyndicateByTag(syndicates, 'ZarimanSyndicate', nowSec)
  const entratiLab = findActiveSyndicateByTag(
    syndicates,
    'EntratiLabSyndicate',
    nowSec,
  )
  const cetus = findActiveSyndicateByTag(syndicates, 'CetusSyndicate', nowSec)
  const entrati = findActiveSyndicateByTag(syndicates, 'EntratiSyndicate', nowSec)

  // 首选 HexSyndicate 的 Seed 与 Expiry；若偶发缺失，按同周期 Zariman / EntratiLab 兜底
  const seedSource =
    (typeof hex?.Seed === 'number' && Number.isFinite(hex.Seed) ? hex : null) ??
    (typeof zariman?.Seed === 'number' && Number.isFinite(zariman.Seed)
      ? zariman
      : null) ??
    (typeof entratiLab?.Seed === 'number' && Number.isFinite(entratiLab.Seed)
      ? entratiLab
      : null)

  if (!seedSource || typeof seedSource.Seed !== 'number') {
    return null
  }

  const rawSeed = seedSource.Seed
  const expiry =
    parseMongoDateMs(hex?.Expiry) ??
    parseMongoDateMs(seedSource.Expiry) ??
    undefined
  const zarimanFaction: 'FC_GRINEER' | 'FC_CORPUS' =
    (BigInt(rawSeed) & 1n) === 0n ? 'FC_GRINEER' : 'FC_CORPUS'

  const cetusFirstRewards =
    Array.isArray(cetus?.Jobs) && cetus.Jobs.length > 0
      ? cetus.Jobs[0]?.rewards
      : undefined
  const entratiLastRewards =
    Array.isArray(entrati?.Jobs) && entrati.Jobs.length > 0
      ? entrati.Jobs[entrati.Jobs.length - 1]?.rewards
      : undefined

  const rot = extractRotationLetter(cetusFirstRewards)
  const vaultRot = extractRotationLetter(entratiLastRewards)

  return {
    expiry,
    rot,
    vaultRot,
    zarimanFaction,
    bounties: {
      ZarimanSyndicate: computeBounties(
        ZARIMAN_MANIFEST.data,
        rawSeed,
        zarimanFaction,
      ),
      EntratiLabSyndicate: computeBounties(
        ENTRATI_LABS_MANIFEST.data,
        rawSeed,
        zarimanFaction,
      ),
      HexSyndicate: computeBounties(
        WF1999_MANIFEST.data,
        rawSeed,
        zarimanFaction,
        HEX_BOUNTY_AGENTS,
      ),
    },
  }
}

/**
 * 从官方 `worldState.php` 读取 `TauFornaxSyndicate` 的 Seed 与 Expiry，
 * 复用 64 位 BigInt `computeBounties()` 独立推算熔城三大枢纽（终绽休息室 / 万生巢 90-BF / 长者锈园）
 * 共 3×4 = 12 条当期赏金（零新增运行时第三方接口请求）。
 */
export function resolveFornaxBountyCycleFromWorldState(
  worldState: RawWorldState | null | undefined,
  nowMs: number = Date.now(),
): RawFornaxBountyCycle | null {
  const syndicates = Array.isArray(worldState?.SyndicateMissions)
    ? worldState.SyndicateMissions
    : []
  if (syndicates.length === 0) {
    return null
  }

  const nowSec = Math.floor(nowMs / 1000)
  const fornax = findActiveSyndicateByTag(
    syndicates,
    'TauFornaxSyndicate',
    nowSec,
  )
  if (
    !fornax ||
    typeof fornax.Seed !== 'number' ||
    !Number.isFinite(fornax.Seed)
  ) {
    return null
  }

  const rawSeed = fornax.Seed
  const activation = parseMongoDateMs(fornax.Activation) ?? undefined
  const expiry = parseMongoDateMs(fornax.Expiry) ?? undefined
  // 熔城清单中所有 challenge 组均为 CheckFaction: 0，此处传入占位值不影响推算结果
  const placeholderFaction: 'FC_GRINEER' | 'FC_CORPUS' = 'FC_GRINEER'

  return {
    activation,
    expiry,
    seed: rawSeed,
    bounties: {
      casino: computeBounties(
        TAU_CASINO_MANIFEST.data,
        rawSeed,
        placeholderFaction,
      ),
      docks: computeBounties(
        TAU_DOCKS_MANIFEST.data,
        rawSeed,
        placeholderFaction,
      ),
      junkyard: computeBounties(
        TAU_JUNKYARD_MANIFEST.data,
        rawSeed,
        placeholderFaction,
      ),
    },
  }
}
