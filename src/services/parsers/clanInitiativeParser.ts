/**
 * 氏族每周倡议（WeeklyVaultBonusRewards）解析器
 * - 解析本周与下周全部记录（按 WeekCount 升序区分当前周与下一周）；
 * - 经 dict.zh.json 与 PLANET_MAP 转简中区域名；
 * - 解析 500 / 1000 / 1500 / 2000 四档积分门槛与奖励名称/数量，严禁漏出 /Lotus/... 路径。
 */

import { PLANET_MAP, sanitizeGameMarkup, stripLotusPath } from '../../i18n/zh-CN'
import { getNextBeijingMonday8amMs } from '../../utils/time'
import type { ZhDictMap } from '../api/staticCache'
import { resolveCalendarOrClanRewardName } from './calendar1999Parser'
import type {
  ClanInitiativeData,
  ClanInitiativeTierReward,
  ClanInitiativeWeekEntry,
  RawWeeklyVaultBonusReward,
  RawWorldState,
} from './types'

const REGION_SEGMENT_FALLBACKS: Record<string, string> = {
  Mercury: '水星',
  Venus: '金星',
  Earth: '地球',
  Lua: '月球',
  Mars: '火星',
  Phobos: '火卫一',
  Deimos: '火卫二',
  Ceres: '谷神星',
  Jupiter: '木星',
  Europa: '欧罗巴',
  Saturn: '土星',
  Uranus: '天王星',
  Neptune: '海王星',
  Pluto: '冥王星',
  Sedna: '赛德娜',
  Eris: '阋神星',
  Void: '虚空',
  KuvaFortress: '赤毒要塞',
  Zariman: '扎里曼',
  Hollvania: '霍瓦尼亚',
  Duviri: '双衍王境',
}

function lookupDictText(
  zhDict: ZhDictMap | null,
  key: string | undefined,
): string | null {
  if (!key || !zhDict) return null
  const trimmed = key.trim()
  if (!trimmed) return null
  if (zhDict[trimmed]) return zhDict[trimmed]
  const lower = trimmed.toLowerCase()
  for (const [k, v] of Object.entries(zhDict)) {
    if (k.toLowerCase() === lower) return v
  }
  return null
}

function resolveBonusRegionName(
  rawRegion: string | undefined,
  zhDict: ZhDictMap | null,
): string {
  if (!rawRegion || !rawRegion.trim()) return '未知区域'
  const trimmed = rawRegion.trim()

  const directDict = lookupDictText(zhDict, trimmed)
  if (directDict && !directDict.includes('/Lotus/')) {
    return sanitizeGameMarkup(directDict) || directDict
  }

  const solarMapKey = trimmed.startsWith('/Lotus/')
    ? trimmed
    : `/Lotus/Language/SolarMap/${trimmed}`
  const solarDict = lookupDictText(zhDict, solarMapKey)
  if (solarDict && !solarDict.includes('/Lotus/')) {
    return sanitizeGameMarkup(solarDict) || solarDict
  }

  const seg = stripLotusPath(trimmed)
  if (PLANET_MAP[trimmed]) return PLANET_MAP[trimmed]
  if (PLANET_MAP[seg]) return PLANET_MAP[seg]
  if (REGION_SEGMENT_FALLBACKS[trimmed]) return REGION_SEGMENT_FALLBACKS[trimmed]
  if (REGION_SEGMENT_FALLBACKS[seg]) return REGION_SEGMENT_FALLBACKS[seg]

  const lowerSeg = seg.toLowerCase()
  for (const [k, v] of Object.entries(REGION_SEGMENT_FALLBACKS)) {
    if (k.toLowerCase() === lowerSeg) return v
  }

  return seg || '未知区域'
}

function parseSingleWeekEntry(
  raw: RawWeeklyVaultBonusReward,
  zhDict: ZhDictMap | null,
  resolvedItemNames: Readonly<Record<string, string>>,
): ClanInitiativeWeekEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const weekCount =
    typeof raw.WeekCount === 'number' && Number.isFinite(raw.WeekCount)
      ? Math.trunc(raw.WeekCount)
      : -1
  const bonusRegionRaw =
    typeof raw.BonusRegion === 'string' ? raw.BonusRegion.trim() : ''
  const bonusRegionName = resolveBonusRegionName(bonusRegionRaw, zhDict)

  const rawRewards = Array.isArray(raw.Rewards) ? raw.Rewards : []
  const rewards: ClanInitiativeTierReward[] = []

  for (const r of rawRewards) {
    if (!r || typeof r !== 'object') continue
    const threshold =
      typeof r.PointThreshold === 'number' && Number.isFinite(r.PointThreshold)
        ? Math.trunc(r.PointThreshold)
        : 0
    const count =
      typeof r.ItemCount === 'number' && Number.isFinite(r.ItemCount)
        ? Math.max(1, Math.trunc(r.ItemCount))
        : 1
    const itemType = typeof r.Reward === 'string' ? r.Reward.trim() : ''
    if (!itemType || threshold <= 0) continue

    const resolved = resolveCalendarOrClanRewardName(
      itemType,
      resolvedItemNames,
      zhDict,
    )
    rewards.push({
      threshold,
      itemType,
      name: resolved.name,
      count,
      isHighValue: resolved.isHighValue,
    })
  }

  rewards.sort((a, b) => a.threshold - b.threshold)

  if (rewards.length === 0 && !bonusRegionRaw) return null

  return {
    weekCount,
    bonusRegionRaw,
    bonusRegionName,
    rewards,
  }
}

/** 收集氏族每周倡议中所有奖励物品路径，供动态物品译名解析器按需查表 */
export function collectClanInitiativeRewardItemTypes(
  worldState: RawWorldState | null,
): string[] {
  const list = worldState?.WeeklyVaultBonusRewards
  if (!Array.isArray(list)) return []
  const set = new Set<string>()
  for (const entry of list) {
    if (!entry || !Array.isArray(entry.Rewards)) continue
    for (const r of entry.Rewards) {
      if (typeof r?.Reward === 'string' && r.Reward.trim()) {
        set.add(r.Reward.trim())
      }
    }
  }
  return Array.from(set)
}

export function parseClanInitiative(
  worldState: RawWorldState | null,
  zhDict: ZhDictMap | null,
  resolvedItemNames: Readonly<Record<string, string>>,
  nowMs: number,
): ClanInitiativeData {
  const weeklyResetMs = getNextBeijingMonday8amMs(nowMs)

  if (!worldState) {
    return {
      currentWeek: null,
      nextWeek: null,
      weeklyResetMs,
      isUnsupportedSource: false,
    }
  }

  const rawList = worldState.WeeklyVaultBonusRewards
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return {
      currentWeek: null,
      nextWeek: null,
      weeklyResetMs,
      isUnsupportedSource: true,
    }
  }

  const parsedEntries: ClanInitiativeWeekEntry[] = []
  for (const item of rawList) {
    const entry = parseSingleWeekEntry(item, zhDict, resolvedItemNames)
    if (entry) parsedEntries.push(entry)
  }

  if (parsedEntries.length === 0) {
    return {
      currentWeek: null,
      nextWeek: null,
      weeklyResetMs,
      isUnsupportedSource: true,
    }
  }

  parsedEntries.sort((a, b) => a.weekCount - b.weekCount)

  return {
    currentWeek: parsedEntries[0] ?? null,
    nextWeek: parsedEntries[1] ?? null,
    weeklyResetMs,
    isUnsupportedSource: false,
  }
}
