/**
 * 仲裁排期解析层
 * 复用内存缓存的 arbys.txt 排期表、ExportRegions.json 与简中词典，
 * 计算当前整点仲裁及后续最多 30 天（720 场）预告（不在 60s 轮询中重复下载排期表），
 * 支撑卡片内多目标筛选（最多 36 场命中）与 3/7/14 天排期总览弹窗。
 */

import { MS_PER_HOUR } from '../../utils/time'
import type {
  ExportRegionsMap,
  ParsedArbysSchedule,
  ZhDictMap,
} from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type { ArbitrationData, ArbitrationEntry } from './types'

function buildArbitrationEntry(
  hourSec: number,
  nodeCode: string,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
): ArbitrationEntry {
  const hourStartMs = hourSec * 1000
  const expiryMs = hourStartMs + MS_PER_HOUR
  const resolved = resolveNodeInfo(nodeCode, exportRegions, zhDict)

  return {
    hourStartMs,
    expiryMs,
    nodeCode,
    nodeName: resolved.nodeName,
    planetName: resolved.planetName,
    missionType: resolved.missionType,
    faction: resolved.faction,
  }
}

export function parseArbitration(
  schedule: ParsedArbysSchedule | null,
  oracleFallbackNodeId: string | null,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
  /** 默认解析未来 30 天（720 小时），支撑多目标筛选回溯与 3/7/14 天排期总览 */
  maxUpcomingCount = 720,
): ArbitrationData {
  const currentHourSec = Math.floor(nowMs / MS_PER_HOUR) * 3600

  let current: ArbitrationEntry | null = null
  let usingOracleFallback = false
  const upcoming: ArbitrationEntry[] = []

  const scheduledCurrentNode = schedule?.byHourSec.get(currentHourSec)
  if (scheduledCurrentNode) {
    current = buildArbitrationEntry(
      currentHourSec,
      scheduledCurrentNode,
      exportRegions,
      zhDict,
    )
  } else if (oracleFallbackNodeId) {
    current = buildArbitrationEntry(
      currentHourSec,
      oracleFallbackNodeId,
      exportRegions,
      zhDict,
    )
    usingOracleFallback = true
  }

  for (let offset = 1; offset <= maxUpcomingCount; offset++) {
    const targetHourSec = currentHourSec + offset * 3600
    const nextNode = schedule?.byHourSec.get(targetHourSec)
    if (nextNode) {
      upcoming.push(
        buildArbitrationEntry(targetHourSec, nextNode, exportRegions, zhDict),
      )
    }
  }

  return {
    current,
    upcoming,
    usingOracleFallback,
  }
}
