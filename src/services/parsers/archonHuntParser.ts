/**
 * 执刑官猎杀（Archon Hunt / worldState.php -> LiteSorties）解析层
 * 严格按 Warframe 国际服官方简体中文映射 3 位执刑官与对应源力石，
 * 3 阶段任务复用全站既有的 dict.zh.json + ExportRegions.json 星图解析与任务译名管线。
 */

import { translateMissionType } from '../../i18n/zh-CN'
import type {
  ArchonHuntData,
  ArchonHuntMission,
  ArchonShardColor,
} from '../../types/endgame'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type { RawWorldState } from './types'

interface ArchonBossMeta {
  bossName: string
  shardName: string
  shardColor: ArchonShardColor
}

const ARCHON_BOSS_MAP: Record<string, ArchonBossMeta> = {
  SORTIE_BOSS_AMAR: {
    bossName: '执刑官欺谋狼主',
    shardName: '深红执刑官源力石',
    shardColor: 'crimson',
  },
  SORTIE_BOSS_NIRA: {
    bossName: '执刑官混沌蛇主',
    shardName: '琥珀执刑官源力石',
    shardColor: 'amber',
  },
  SORTIE_BOSS_BOREAL: {
    bossName: '执刑官诡文枭主',
    shardName: '蔚蓝执刑官源力石',
    shardColor: 'azure',
  },
}

function resolveArchonBoss(rawBossKey: string | undefined | null): {
  bossKey: string
  bossName: string
  shardName: string
  shardColor: ArchonShardColor
} {
  const normalized = (rawBossKey ?? '').trim().toUpperCase()
  const direct = ARCHON_BOSS_MAP[normalized]
  if (direct) {
    return {
      bossKey: normalized,
      ...direct,
    }
  }

  if (normalized.includes('AMAR')) {
    return { bossKey: normalized, ...ARCHON_BOSS_MAP.SORTIE_BOSS_AMAR }
  }
  if (normalized.includes('NIRA')) {
    return { bossKey: normalized, ...ARCHON_BOSS_MAP.SORTIE_BOSS_NIRA }
  }
  if (normalized.includes('BOREAL')) {
    return { bossKey: normalized, ...ARCHON_BOSS_MAP.SORTIE_BOSS_BOREAL }
  }

  return {
    bossKey: normalized || 'UNKNOWN_ARCHON',
    bossName: '执刑官目标',
    shardName: '执刑官源力石',
    shardColor: 'crimson',
  }
}

export function parseArchonHunt(
  worldState: RawWorldState | null | undefined,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
): ArchonHuntData | null {
  const list = Array.isArray(worldState?.LiteSorties)
    ? worldState.LiteSorties
    : []
  if (list.length === 0) return null

  const active =
    list.find((entry) => {
      const exp = parseMongoDateMs(entry?.Expiry)
      return exp === null || exp > nowMs
    }) ?? list[0]

  if (!active) return null

  const activationMs = parseMongoDateMs(active.Activation)
  const expiryMs = parseMongoDateMs(active.Expiry)
  const bossMeta = resolveArchonBoss(active.Boss)

  const rawMissions = Array.isArray(active.Missions) ? active.Missions : []
  const missions: ArchonHuntMission[] = rawMissions
    .slice(0, 3)
    .map((mission, idx) => {
      const order = (idx + 1) as 1 | 2 | 3
      const rawNode = mission?.node ?? mission?.Node
      const rawMissionType = mission?.missionType ?? mission?.MissionType
      const nodeInfo = resolveNodeInfo(rawNode, exportRegions, zhDict)
      const missionType = rawMissionType
        ? translateMissionType(rawMissionType, zhDict)
        : nodeInfo.missionType

      return {
        order,
        missionType,
        node: nodeInfo.nodeName,
        planet: nodeInfo.planetName,
        isShowdown: order === 3,
      }
    })

  return {
    id: active._id?.$oid ?? `archon-${bossMeta.bossKey}-${expiryMs ?? 0}`,
    bossKey: bossMeta.bossKey,
    bossName: bossMeta.bossName,
    shardName: bossMeta.shardName,
    shardColor: bossMeta.shardColor,
    activationMs,
    expiryMs,
    missions,
  }
}
