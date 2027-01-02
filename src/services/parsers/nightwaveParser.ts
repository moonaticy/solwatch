/**
 * 午夜电波任务（Nightwave / SeasonInfo）解析器
 * 结合 ExportNightwave.json 与 dict.zh.json 渲染简中标题、具体要求与声望值，
 * 按精英每周（7000）/ 每周（4500）/ 每日（1000）分组排序。
 */

import {
  humanizeItemTypeFallback,
  sanitizeGameMarkup,
  stripLotusPath,
} from '../../i18n/zh-CN'
import { getNextBeijingMonday8amMs, parseMongoDateMs } from '../../utils/time'
import type {
  ExportNightwaveChallengeMeta,
  ExportNightwaveMap,
  ExportNightwaveRewardMeta,
  ZhDictMap,
} from '../api/staticCache'
import type {
  NightwaveChallengeItem,
  NightwaveChallengeTier,
  NightwaveData,
  NightwaveRewardTierItem,
  RawWorldState,
} from './types'

const TIER_SORT_ORDER: Record<NightwaveChallengeTier, number> = {
  elite: 0,
  weekly: 1,
  daily: 2,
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

function lookupNightwaveMeta(
  exportNightwave: ExportNightwaveMap | null,
  challengePath: string,
): ExportNightwaveChallengeMeta | null {
  if (!exportNightwave || !challengePath) return null
  if (exportNightwave[challengePath]) return exportNightwave[challengePath]
  const lower = challengePath.toLowerCase()
  for (const [k, v] of Object.entries(exportNightwave)) {
    if (k.toLowerCase() === lower) return v
  }
  return null
}

function humanizeChallengePath(path: string): string {
  const seg = stripLotusPath(path)
    .replace(/^Season(?:Daily|WeeklyHard|Weekly)/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
  return seg || '午夜电波挑战'
}

function formatSeasonLabel(
  affiliationTag: string | undefined,
  season: number | null,
  phase: number | null,
): string {
  if (affiliationTag && /Intermission/i.test(affiliationTag)) {
    const match = affiliationTag.match(/Intermission(\d+)/i)
    if (match) {
      return `诺拉的混选 Vol. ${match[1]}`
    }
    return '诺拉的混选'
  }
  if (season !== null) {
    return phase !== null
      ? `第 ${season + 1} 系列 · 阶段 ${phase + 1}`
      : `第 ${season + 1} 系列`
  }
  return '午夜电波'
}

export function parseNightwave(
  worldState: RawWorldState | null,
  exportNightwave: ExportNightwaveMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
  exportNightwaveRewards?: readonly ExportNightwaveRewardMeta[] | null,
): NightwaveData {
  if (!worldState) {
    return {
      season: null,
      phase: null,
      seasonLabel: '午夜电波',
      expiryMs: null,
      weeklyResetMs: getNextBeijingMonday8amMs(nowMs),
      challenges: [],
      rewards: [],
      prestigeRewardName: null,
      prestigeRewardCount: null,
      isUnsupportedSource: false,
    }
  }

  const info = worldState.SeasonInfo
  if (!info || typeof info !== 'object') {
    return {
      season: null,
      phase: null,
      seasonLabel: '午夜电波',
      expiryMs: null,
      weeklyResetMs: getNextBeijingMonday8amMs(nowMs),
      challenges: [],
      rewards: [],
      prestigeRewardName: null,
      prestigeRewardCount: null,
      isUnsupportedSource: true,
    }
  }

  const season =
    typeof info.Season === 'number' && Number.isFinite(info.Season)
      ? Math.trunc(info.Season)
      : null
  const phase =
    typeof info.Phase === 'number' && Number.isFinite(info.Phase)
      ? Math.trunc(info.Phase)
      : null
  const seasonExpiryMs = parseMongoDateMs(info.Expiry)
  const seasonLabel = formatSeasonLabel(info.AffiliationTag, season, phase)

  const rawChallenges = Array.isArray(info.ActiveChallenges)
    ? info.ActiveChallenges
    : []

  const challenges: NightwaveChallengeItem[] = []
  let earliestWeeklyExpiryMs: number | null = null

  for (let idx = 0; idx < rawChallenges.length; idx += 1) {
    const raw = rawChallenges[idx]
    if (!raw || typeof raw !== 'object') continue

    const challengePath =
      typeof raw.Challenge === 'string' ? raw.Challenge.trim() : ''
    if (!challengePath) continue

    const expiryMs = parseMongoDateMs(raw.Expiry)
    if (expiryMs !== null && expiryMs <= nowMs) continue

    const activationMs = parseMongoDateMs(raw.Activation)
    const meta = lookupNightwaveMeta(exportNightwave, challengePath)

    let tier: NightwaveChallengeTier
    let standing: number

    if (
      (typeof meta?.standing === 'number' && meta.standing >= 7000) ||
      challengePath.includes('/WeeklyHard/')
    ) {
      tier = 'elite'
      standing = meta?.standing ?? 7000
    } else if (
      raw.Daily === true ||
      meta?.standing === 1000 ||
      challengePath.includes('/Daily/')
    ) {
      tier = 'daily'
      standing = meta?.standing ?? 1000
    } else {
      tier = 'weekly'
      standing = meta?.standing ?? 4500
    }

    const isDaily = tier === 'daily'
    if (!isDaily && expiryMs !== null) {
      if (earliestWeeklyExpiryMs === null || expiryMs < earliestWeeklyExpiryMs) {
        earliestWeeklyExpiryMs = expiryMs
      }
    }

    const rawTitle = meta?.name
      ? (lookupDictText(zhDict, meta.name) ?? meta.name)
      : null
    const title =
      rawTitle && !rawTitle.includes('/Lotus/')
        ? sanitizeGameMarkup(rawTitle)
        : humanizeChallengePath(challengePath)

    const rawDesc = meta?.description
      ? (lookupDictText(zhDict, meta.description) ?? meta.description)
      : null
    const rawDescWithCount =
      rawDesc && !rawDesc.includes('/Lotus/')
        ? meta?.required !== undefined
          ? rawDesc.replace(/\|(?:COUNT|VAL)\|/gi, String(meta.required))
          : rawDesc
        : ''
    const description = rawDescWithCount
      ? sanitizeGameMarkup(rawDescWithCount)
      : ''

    challenges.push({
      id: raw._id?.$oid ?? `${challengePath}-${expiryMs ?? idx}`,
      challengePath,
      tier,
      standing,
      title,
      description,
      activationMs,
      expiryMs,
      isDaily,
    })
  }

  challenges.sort((a, b) => {
    const tierDiff = TIER_SORT_ORDER[a.tier] - TIER_SORT_ORDER[b.tier]
    if (tierDiff !== 0) return tierDiff
    const expA = a.expiryMs ?? Number.POSITIVE_INFINITY
    const expB = b.expiryMs ?? Number.POSITIVE_INFINITY
    if (expA !== expB) return expA - expB
    return a.title.localeCompare(b.title, 'zh-CN')
  })

  const rewards: NightwaveRewardTierItem[] = []
  let prestigeRewardName: string | null = null
  let prestigeRewardCount: number | null = null

  if (Array.isArray(exportNightwaveRewards) && exportNightwaveRewards.length > 0) {
    const resolveRewardEntry = (meta: ExportNightwaveRewardMeta) => {
      const rawName = meta.name
        ? (lookupDictText(zhDict, meta.name) ?? meta.name)
        : null
      const name =
        rawName && !rawName.includes('/Lotus/')
          ? sanitizeGameMarkup(rawName)
          : humanizeItemTypeFallback(meta.uniqueName)

      const rawDesc = meta.description
        ? (lookupDictText(zhDict, meta.description) ?? meta.description)
        : null
      const description =
        rawDesc && !rawDesc.includes('/Lotus/')
          ? sanitizeGameMarkup(rawDesc)
          : ''

      return {
        name,
        description,
        count: meta.itemCount && meta.itemCount > 0 ? meta.itemCount : 1,
      }
    }

    const coreCount = Math.min(exportNightwaveRewards.length, 30)
    for (let i = 0; i < coreCount; i += 1) {
      const meta = exportNightwaveRewards[i]
      const resolved = resolveRewardEntry(meta)
      rewards.push({
        rank: i + 1,
        uniqueName: meta.uniqueName,
        name: resolved.name,
        description: resolved.description,
        count: resolved.count,
      })
    }

    if (exportNightwaveRewards.length > 30) {
      const prestigeMeta = exportNightwaveRewards[30]
      const resolved = resolveRewardEntry(prestigeMeta)
      prestigeRewardName = resolved.name
      prestigeRewardCount = resolved.count
    }
  }

  return {
    season,
    phase,
    seasonLabel,
    expiryMs: seasonExpiryMs,
    weeklyResetMs: earliestWeeklyExpiryMs ?? getNextBeijingMonday8amMs(nowMs),
    challenges,
    rewards,
    prestigeRewardName,
    prestigeRewardCount,
    isUnsupportedSource: false,
  }
}
