/**
 * 钢铁之路每日侵袭解析层
 * 复用内存缓存的 sp-incursions.txt 排期表，提取当日 5 个任务节点，
 * 并计算距次日北京时间 08:00（即下一个 UTC 00:00）的重置时间戳。
 */

import { getNextBeijing8amMs, MS_PER_DAY } from '../../utils/time'
import type {
  ExportRegionsMap,
  ParsedIncursionsSchedule,
  ZhDictMap,
} from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type { IncursionItem, IncursionsData } from './types'

export function parseIncursions(
  schedule: ParsedIncursionsSchedule | null,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
): IncursionsData {
  const todayUtcStartSec = Math.floor(nowMs / MS_PER_DAY) * 86400
  const resetExpiryMs = getNextBeijing8amMs(nowMs)
  const nodeCodes = schedule?.byDaySec.get(todayUtcStartSec) ?? []

  const items: IncursionItem[] = nodeCodes.slice(0, 5).map((nodeCode, index) => {
    const resolved = resolveNodeInfo(nodeCode, exportRegions, zhDict)
    const levelRangeText =
      typeof resolved.minEnemyLevel === 'number' &&
      typeof resolved.maxEnemyLevel === 'number'
        ? `Lv.${100 + resolved.minEnemyLevel}-${100 + resolved.maxEnemyLevel}`
        : null

    return {
      id: `${todayUtcStartSec}-${nodeCode}-${index}`,
      nodeCode,
      nodeName: resolved.nodeName,
      planetName: resolved.planetName,
      missionType: resolved.missionType,
      faction: resolved.faction,
      levelRangeText,
    }
  })

  return {
    items,
    resetExpiryMs,
  }
}
