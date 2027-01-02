/**
 * 虚空裂缝与九重天虚空风暴双数组拆分解析层
 * 硬性规范：
 * 1. ActiveMissions 中 Hard === true 为钢铁之路裂缝，缺失 Hard 或 false 为普通星图裂缝（纪元字段 Modifier）。
 * 2. VoidStorms 独立解析为九重天虚空风暴（纪元字段 ActiveMissionTier）。
 * 3. 完整支持 VoidT1（古纪）~ VoidT6（全能）共 6 个纪元，绝不遗漏全能裂缝。
 * 4. 严格过滤 expiryMs <= nowMs 的过期僵尸裂缝。
 */

import { translateMissionType, translateVoidTier } from '../../i18n/zh-CN'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type {
  FissureCategory,
  FissureItem,
  FissuresData,
  RawWorldState,
} from './types'

function sortFissures(items: FissureItem[]): FissureItem[] {
  return [...items].sort((a, b) => {
    if (a.tierOrder !== b.tierOrder) {
      return a.tierOrder - b.tierOrder
    }
    return a.expiryMs - b.expiryMs
  })
}

export function parseFissures(
  worldState: RawWorldState | null | undefined,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
): FissuresData {
  const normal: FissureItem[] = []
  const steelPath: FissureItem[] = []
  const voidStorms: FissureItem[] = []

  const activeMissions = Array.isArray(worldState?.ActiveMissions)
    ? worldState.ActiveMissions
    : []

  activeMissions.forEach((raw, idx) => {
    const expiryMs = parseMongoDateMs(raw?.Expiry)
    // 自动过滤僵尸裂缝
    if (expiryMs === null || expiryMs <= nowMs) {
      return
    }

    const activationMs = parseMongoDateMs(raw?.Activation)
    const isSteelPath = raw?.Hard === true
    const category: FissureCategory = isSteelPath ? 'steel-path' : 'normal'
    const tierMeta = translateVoidTier(raw?.Modifier)
    const nodeInfo = resolveNodeInfo(
      raw?.Node,
      exportRegions,
      zhDict,
      raw?.Region,
    )
    const missionType = raw?.MissionType
      ? translateMissionType(raw.MissionType, zhDict)
      : nodeInfo.missionType

    const item: FissureItem = {
      id: raw?._id?.$oid ?? `${category}-${raw?.Node ?? 'node'}-${idx}`,
      category,
      tierCode: tierMeta.code,
      tierName: tierMeta.name,
      tierOrder: tierMeta.order,
      missionType,
      nodeCode: nodeInfo.nodeCode,
      nodeName: nodeInfo.nodeName,
      planetName: nodeInfo.planetName,
      faction: nodeInfo.faction,
      activationMs,
      expiryMs,
    }

    if (isSteelPath) {
      steelPath.push(item)
    } else {
      normal.push(item)
    }
  })

  const rawStorms = Array.isArray(worldState?.VoidStorms)
    ? worldState.VoidStorms
    : []

  rawStorms.forEach((raw, idx) => {
    const expiryMs = parseMongoDateMs(raw?.Expiry)
    // 自动过滤僵尸虚空风暴
    if (expiryMs === null || expiryMs <= nowMs) {
      return
    }

    const activationMs = parseMongoDateMs(raw?.Activation)
    const tierMeta = translateVoidTier(raw?.ActiveMissionTier)
    const nodeInfo = resolveNodeInfo(raw?.Node, exportRegions, zhDict)
    const missionType = raw?.MissionType
      ? translateMissionType(raw.MissionType, zhDict)
      : nodeInfo.missionType !== '未知任务'
        ? nodeInfo.missionType
        : '前哨战'

    voidStorms.push({
      id: raw?._id?.$oid ?? `storm-${raw?.Node ?? 'node'}-${idx}`,
      category: 'void-storm',
      tierCode: tierMeta.code,
      tierName: tierMeta.name,
      tierOrder: tierMeta.order,
      missionType,
      nodeCode: nodeInfo.nodeCode,
      nodeName: nodeInfo.nodeName,
      planetName: nodeInfo.planetName,
      faction: nodeInfo.faction,
      activationMs,
      expiryMs,
    })
  })

  return {
    normal: sortFissures(normal),
    steelPath: sortFissures(steelPath),
    voidStorms: sortFissures(voidStorms),
  }
}
