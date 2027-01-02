/**
 * 警报（Alerts）实时数据解析器
 */

import {
  isHighValueReward,
  resolveAlertOrInvasionItemName,
} from '../../data/invasionRewardFallbacks'
import {
  sanitizeGameMarkup,
  stripLotusPath,
  translateFaction,
  translateMissionType,
} from '../../i18n/zh-CN'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type {
  AlertItem,
  AlertsData,
  RawMissionReward,
  RawWorldState,
  RewardEntry,
} from './types'

const ALERT_DESC_FALLBACKS: ReadonlyArray<readonly [RegExp, string]> = [
  [/GiftOfTheLotus/i, 'Lotus 的馈赠'],
  [/TennoUnited/i, 'Tenno 联合警报'],
  [/WeekendWar/i, '周末特别警报'],
  [/TacticalAlert/i, '战术警报'],
  [/Nightmare/i, '噩梦警报'],
]

function translateAlertDesc(
  rawDesc: string | undefined,
  zhDict: ZhDictMap | null,
): string {
  if (!rawDesc || !rawDesc.trim()) return '警报任务'
  const trimmed = rawDesc.trim()

  if (zhDict) {
    const direct = zhDict[trimmed]
    if (direct && !direct.includes('/Lotus/')) {
      return sanitizeGameMarkup(direct) || '警报任务'
    }
    const lowerTarget = trimmed.toLowerCase()
    for (const [k, v] of Object.entries(zhDict)) {
      if (k.toLowerCase() === lowerTarget && v && !v.includes('/Lotus/')) {
        return sanitizeGameMarkup(v) || '警报任务'
      }
    }
  }

  for (const [re, label] of ALERT_DESC_FALLBACKS) {
    if (re.test(trimmed)) return label
  }

  if (trimmed.includes('/Lotus/')) {
    const seg = stripLotusPath(trimmed)
      .replace(/Desc$/i, '')
      .replace(/Alert$/i, '')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .trim()
    return seg || '警报任务'
  }

  return sanitizeGameMarkup(trimmed) || '警报任务'
}

export function extractRewardEntries(
  rawReward: RawMissionReward | unknown[] | undefined,
  resolvedItemNames: Readonly<Record<string, string>>,
  zhDict: ZhDictMap | null,
): { credits: number; rewards: RewardEntry[] } {
  if (!rawReward || Array.isArray(rawReward) || typeof rawReward !== 'object') {
    return { credits: 0, rewards: [] }
  }

  const credits =
    typeof rawReward.credits === 'number' && Number.isFinite(rawReward.credits)
      ? Math.max(0, Math.trunc(rawReward.credits))
      : 0

  const rewards: RewardEntry[] = []

  if (Array.isArray(rawReward.countedItems)) {
    for (const ci of rawReward.countedItems) {
      if (!ci || typeof ci.ItemType !== 'string' || !ci.ItemType.trim()) continue
      const name = resolveAlertOrInvasionItemName(
        ci.ItemType,
        resolvedItemNames,
        zhDict,
      )
      const count =
        typeof ci.ItemCount === 'number' && Number.isFinite(ci.ItemCount)
          ? Math.max(1, Math.trunc(ci.ItemCount))
          : 1
      rewards.push({
        itemType: ci.ItemType,
        name,
        count,
        isHighValue: isHighValueReward(ci.ItemType, name),
      })
    }
  }

  if (Array.isArray(rawReward.items)) {
    for (const itemType of rawReward.items) {
      if (typeof itemType !== 'string' || !itemType.trim()) continue
      const name = resolveAlertOrInvasionItemName(
        itemType,
        resolvedItemNames,
        zhDict,
      )
      rewards.push({
        itemType,
        name,
        count: 1,
        isHighValue: isHighValueReward(itemType, name),
      })
    }
  }

  return { credits, rewards }
}

/** 收集活跃警报中的所有待解析物品路径 */
export function collectAlertRewardItemTypes(
  worldState: RawWorldState | null,
): string[] {
  if (!Array.isArray(worldState?.Alerts)) return []
  const types = new Set<string>()
  for (const alert of worldState.Alerts) {
    const rw = alert?.MissionInfo?.missionReward
    if (!rw || typeof rw !== 'object') continue
    if (Array.isArray(rw.items)) {
      for (const t of rw.items) {
        if (typeof t === 'string' && t.trim()) types.add(t.trim())
      }
    }
    if (Array.isArray(rw.countedItems)) {
      for (const ci of rw.countedItems) {
        if (typeof ci?.ItemType === 'string' && ci.ItemType.trim()) {
          types.add(ci.ItemType.trim())
        }
      }
    }
  }
  return Array.from(types)
}

export function parseAlerts(
  worldState: RawWorldState | null,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  resolvedItemNames: Readonly<Record<string, string>>,
  nowMs: number,
): AlertsData {
  if (!worldState || !Array.isArray(worldState.Alerts)) {
    return { items: [] }
  }

  const items: AlertItem[] = []

  for (let idx = 0; idx < worldState.Alerts.length; idx += 1) {
    const raw = worldState.Alerts[idx]
    if (!raw || typeof raw !== 'object') continue

    const expiryMs = parseMongoDateMs(raw.Expiry)
    if (expiryMs === null || expiryMs <= nowMs) continue

    const activationMs = parseMongoDateMs(raw.Activation)
    const info = raw.MissionInfo ?? {}
    const nodeCode = typeof info.location === 'string' ? info.location : ''
    const nodeInfo = resolveNodeInfo(nodeCode, exportRegions, zhDict)

    const missionType = info.missionType
      ? translateMissionType(info.missionType, zhDict)
      : nodeInfo.missionType
    const faction = info.faction
      ? translateFaction(info.faction, zhDict)
      : nodeInfo.faction
    const description = translateAlertDesc(info.descText, zhDict)

    const minEnemyLevel =
      typeof info.minEnemyLevel === 'number' && Number.isFinite(info.minEnemyLevel)
        ? Math.trunc(info.minEnemyLevel)
        : (nodeInfo.minEnemyLevel ?? null)
    const maxEnemyLevel =
      typeof info.maxEnemyLevel === 'number' && Number.isFinite(info.maxEnemyLevel)
        ? Math.trunc(info.maxEnemyLevel)
        : (nodeInfo.maxEnemyLevel ?? null)

    const { credits, rewards } = extractRewardEntries(
      info.missionReward,
      resolvedItemNames,
      zhDict,
    )

    items.push({
      id: raw._id?.$oid ?? `alert-${nodeCode || idx}-${expiryMs}`,
      description,
      missionType,
      faction,
      nodeCode,
      nodeName: nodeInfo.nodeName,
      planetName: nodeInfo.planetName,
      minEnemyLevel,
      maxEnemyLevel,
      credits,
      rewards,
      activationMs,
      expiryMs,
      isArchwing: Boolean(info.archwingRequired),
      isNightmare: Boolean(info.nightmare),
    })
  }

  items.sort((a, b) => a.expiryMs - b.expiryMs)

  return { items }
}
