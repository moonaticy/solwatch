/**
 * 入侵（Invasions）与巨人战舰 / 利刃豺狼建造进度解析器
 * - 正确区分双阵营拉锯（Grineer vs Corpus）与 Infested 爆发单边清除进度；
 * - 兼容纯静态 Web 降级源（oracle.browse.wf/worldState.min.json 缺失 Invasions 字段）。
 */

import { sanitizeGameMarkup, translateFaction } from '../../i18n/zh-CN'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { extractRewardEntries } from './alertsParser'
import { resolveNodeInfo } from './nodeResolver'
import type {
  InvasionItem,
  InvasionsData,
  RawWorldState,
} from './types'

function clampPercent(val: number): number {
  if (!Number.isFinite(val)) return 0
  return Math.max(0, Math.min(100, val))
}

function translateInvasionLocTag(
  locTag: string | undefined,
  isInfestation: boolean,
  zhDict: ZhDictMap | null,
): string {
  if (locTag && zhDict) {
    const direct = zhDict[locTag]
    if (direct && !direct.includes('/Lotus/')) {
      return sanitizeGameMarkup(direct) || (isInfestation ? 'Infested 爆发' : '阵营入侵')
    }
  }
  return isInfestation ? 'Infested 爆发' : '阵营入侵'
}

/** 收集活跃入侵中的所有待解析奖励物品路径 */
export function collectInvasionRewardItemTypes(
  worldState: RawWorldState | null,
): string[] {
  if (!Array.isArray(worldState?.Invasions)) return []
  const types = new Set<string>()
  for (const inv of worldState.Invasions) {
    if (!inv || inv.Completed) continue
    const sides = [inv.AttackerReward, inv.DefenderReward]
    for (const rw of sides) {
      if (!rw || Array.isArray(rw) || typeof rw !== 'object') continue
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
  }
  return Array.from(types)
}

export function parseInvasions(
  worldState: RawWorldState | null,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  resolvedItemNames: Readonly<Record<string, string>>,
): InvasionsData {
  if (!worldState) {
    return {
      items: [],
      fomorianPct: null,
      razorbackPct: null,
      isUnsupportedSource: false,
    }
  }

  const isUnsupportedSource = !Array.isArray(worldState.Invasions)

  const fomorianPct =
    Array.isArray(worldState.ProjectPct) &&
    typeof worldState.ProjectPct[0] === 'number' &&
    Number.isFinite(worldState.ProjectPct[0])
      ? clampPercent(worldState.ProjectPct[0])
      : null

  const razorbackPct =
    Array.isArray(worldState.ProjectPct) &&
    typeof worldState.ProjectPct[1] === 'number' &&
    Number.isFinite(worldState.ProjectPct[1])
      ? clampPercent(worldState.ProjectPct[1])
      : null

  if (isUnsupportedSource) {
    return {
      items: [],
      fomorianPct,
      razorbackPct,
      isUnsupportedSource: true,
    }
  }

  const items: InvasionItem[] = []

  for (let idx = 0; idx < worldState.Invasions!.length; idx += 1) {
    const raw = worldState.Invasions![idx]
    if (!raw || typeof raw !== 'object' || raw.Completed === true) continue

    const nodeCode = typeof raw.Node === 'string' ? raw.Node : ''
    const nodeInfo = resolveNodeInfo(nodeCode, exportRegions, zhDict)

    const rawAttackerFaction = raw.Faction ?? ''
    const rawDefenderFaction = raw.DefenderFaction ?? ''
    const isInfestation =
      rawAttackerFaction === 'FC_INFESTATION' ||
      rawDefenderFaction === 'FC_INFESTATION' ||
      (typeof raw.LocTag === 'string' &&
        raw.LocTag.toLowerCase().includes('infestation'))

    const goal =
      typeof raw.Goal === 'number' && Number.isFinite(raw.Goal) && raw.Goal > 0
        ? raw.Goal
        : 0
    const count =
      typeof raw.Count === 'number' && Number.isFinite(raw.Count)
        ? raw.Count
        : 0

    let progressPercent: number
    if (goal <= 0) {
      progressPercent = isInfestation ? 0 : 50
    } else if (isInfestation) {
      // Infested 爆发：Count 从 0 递减至 -Goal，Tenno 清除进度 = (-Count / Goal) * 100
      progressPercent =
        count <= 0
          ? clampPercent((-count / goal) * 100)
          : clampPercent((count / goal) * 100)
    } else {
      // 双阵营拉锯：Count ∈ [-Goal, +Goal]，进攻方进度 = ((Count + Goal) / (2 * Goal)) * 100
      progressPercent = clampPercent(((count + goal) / (2 * goal)) * 100)
    }

    const attackerReward = extractRewardEntries(
      raw.AttackerReward,
      resolvedItemNames,
      zhDict,
    )
    const defenderReward = extractRewardEntries(
      raw.DefenderReward,
      resolvedItemNames,
      zhDict,
    )

    const hasHighValueReward =
      attackerReward.rewards.some((r) => r.isHighValue) ||
      defenderReward.rewards.some((r) => r.isHighValue)

    items.push({
      id: raw._id?.$oid ?? `inv-${nodeCode || idx}`,
      nodeCode,
      nodeName: nodeInfo.nodeName,
      planetName: nodeInfo.planetName,
      description: translateInvasionLocTag(raw.LocTag, isInfestation, zhDict),
      isInfestation,
      attacker: {
        faction: translateFaction(rawAttackerFaction, zhDict),
        rawFaction: rawAttackerFaction,
        rewards: attackerReward.rewards,
        credits: attackerReward.credits,
      },
      defender: {
        faction: translateFaction(rawDefenderFaction, zhDict),
        rawFaction: rawDefenderFaction,
        rewards: defenderReward.rewards,
        credits: defenderReward.credits,
      },
      progressPercent,
      count,
      goal,
      activationMs: parseMongoDateMs(raw.Activation),
      hasHighValueReward,
    })
  }

  // 高价值奖励（反应堆/催化剂/Forma/武器部件）优先排前，同级按星球与激活时间排序
  items.sort((a, b) => {
    if (a.hasHighValueReward !== b.hasHighValueReward) {
      return a.hasHighValueReward ? -1 : 1
    }
    const actA = a.activationMs ?? 0
    const actB = b.activationMs ?? 0
    return actB - actA
  })

  return {
    items,
    fomorianPct,
    razorbackPct,
    isUnsupportedSource: false,
  }
}
