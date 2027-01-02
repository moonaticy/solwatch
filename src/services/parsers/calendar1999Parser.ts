/**
 * 1999 日历（KnownCalendarSeasons）解析器
 * - 解析当前季节、年份迭代、重置倒计时与下周季节预告；
 * - 完整解析 4 类日程：
 *   1) CET_CHALLENGE：经 ExportChallenges.json（/Calendar1999/）+ dict.zh.json 解析，先代入 |COUNT| 再清洗标记，并配简中兜底；
 *   2) CET_REWARD：二选一奖品（动态解析 + 简中组合包兜底）；
 *   3) CET_UPGRADE：三选一六人组覆写（优先动态表，缺失时命中 calendar1999Data 完整简中词表与效果说明）；
 *   4) 生日日程（空事件日 / CET_PLOT + 当季固定原型战甲生日补全）；
 * - 严禁界面漏出 /Lotus/... 原始路径或未翻译的英文驼峰名。
 */

import {
  getBirthdayByDayOfYear,
  getBirthdaysForSeason,
  humanizeCalendarChallengeFallbackZh,
  lookupCalendarUpgradeFallback,
} from '../../data/calendar1999Data'
import {
  isHighValueReward,
  resolveAlertOrInvasionItemName,
} from '../../data/invasionRewardFallbacks'
import { sanitizeGameMarkup, stripLotusPath } from '../../i18n/zh-CN'
import type { ExportChallengeMeta, ExportChallengesMap } from '../../types/endgame'
import { getNextBeijingMonday8amMs, parseMongoDateMs } from '../../utils/time'
import type {
  ExportCalendarUpgradeMeta,
  ExportCalendarUpgradesMap,
  ZhDictMap,
} from '../api/staticCache'
import type {
  Calendar1999Data,
  Calendar1999DayEntry,
  Calendar1999RewardOption,
  Calendar1999SeasonCode,
  Calendar1999UpgradeOption,
  RawCalendarSeason,
  RawWorldState,
} from './types'

interface SeasonMeta {
  code: Calendar1999SeasonCode
  label: string
  nextLabel: string
}

/** Warframe 1999 季节循环：冬（1–3月）→ 春（4–6月）→ 夏（7–9月）→ 秋（10–12月） */
const SEASON_META_MAP: Record<Calendar1999SeasonCode, SeasonMeta> = {
  CST_WINTER: {
    code: 'CST_WINTER',
    label: '冬季',
    nextLabel: '春季',
  },
  CST_SPRING: {
    code: 'CST_SPRING',
    label: '春季',
    nextLabel: '夏季',
  },
  CST_SUMMER: {
    code: 'CST_SUMMER',
    label: '夏季',
    nextLabel: '秋季',
  },
  CST_AUTUMN: {
    code: 'CST_AUTUMN',
    label: '秋季',
    nextLabel: '冬季',
  },
}

const MONTH_DAYS_1999: readonly number[] = [
  31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31,
]

function isCalendarSeasonCode(raw: unknown): raw is Calendar1999SeasonCode {
  return (
    raw === 'CST_SPRING' ||
    raw === 'CST_SUMMER' ||
    raw === 'CST_AUTUMN' ||
    raw === 'CST_WINTER'
  )
}

/** KnownCalendarSeasons.Days[].day 为 1999 非闰年全年 1-indexed 第几天（1..365） */
function formatCalendarDateLabel(day: number): string {
  if (!Number.isFinite(day) || day <= 0) return '日程'
  const dayInt = Math.trunc(day)
  let remaining = dayInt
  for (let m = 1; m <= 12; m += 1) {
    const mDays = MONTH_DAYS_1999[m - 1] ?? 30
    if (remaining <= mDays) {
      return `${m}月${remaining}日`
    }
    remaining -= mDays
  }
  return `第 ${dayInt} 天`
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

function lookupChallengeMeta(
  exportChallenges: ExportChallengesMap | null,
  challengePath: string,
): ExportChallengeMeta | null {
  if (!exportChallenges || !challengePath) return null
  if (exportChallenges[challengePath]) return exportChallenges[challengePath]
  const lower = challengePath.toLowerCase()
  for (const [k, v] of Object.entries(exportChallenges)) {
    if (k.toLowerCase() === lower) return v
  }
  return null
}

function lookupUpgradeMeta(
  exportUpgrades: ExportCalendarUpgradesMap | null,
  upgradePath: string,
): ExportCalendarUpgradeMeta | null {
  if (!exportUpgrades || !upgradePath) return null
  if (exportUpgrades[upgradePath]) return exportUpgrades[upgradePath]
  const lower = upgradePath.toLowerCase()
  for (const [k, v] of Object.entries(exportUpgrades)) {
    if (k.toLowerCase() === lower) return v
  }
  return null
}

/** 1999 日历专属组合包与高频奖励简中兜底词表（按末段关键词匹配） */
const CALENDAR_REWARD_SEGMENT_FALLBACKS: ReadonlyArray<
  readonly [RegExp, string, boolean]
> = [
  [/CalendarMajorArtifactPack/i, '赋能助力：双重组合', true],
  [/CalendarArtifactPack/i, '赋能助力', true],
  [/CalendarArcanePack/i, '赋能助力', true],
  [/CalendarVosforPack/i, '荧尘储藏箱', false],
  [/CalendarRivenPack/i, '裂罅 Mod 组合包', true],
  [/CalendarRelicPack/i, '遗物组合包', false],
  [/CalendarEndoPack/i, '内融核心组合包', false],
  [/CalendarKuvaPack/i, '赤毒组合包', false],
  [/CalendarCreditPack/i, '星币组合包', false],
  [/CalendarBoosterPack/i, '加成组合包', true],
  [/CalendarAffinityBooster/i, '经验值加成', false],
  [/CalendarResourceBooster/i, '资源数量加成', false],
  [/CalendarResourceDropChanceBooster/i, '资源掉落几率加成', false],
  [/CalendarModDropChanceBooster/i, 'Mod 掉落几率加成', false],
  [/CalendarCreditBooster/i, '现金加成', false],
  [/Tauforged.*Crimson|Crimson.*Tauforged/i, '陶融深红执刑官源力石', true],
  [/Tauforged.*Amber|Amber.*Tauforged/i, '陶融琥珀执刑官源力石', true],
  [/Tauforged.*Azure|Azure.*Tauforged/i, '陶融蔚蓝执刑官源力石', true],
  [/ArchonCrystalOrange|Topaz.*Shard/i, '黄玉执刑官源力石', true],
  [/ArchonCrystalGreen|Emerald.*Shard/i, '翠绿执刑官源力石', true],
  [/ArchonCrystalViolet|Violet.*Shard/i, '紫晶执刑官源力石', true],
  [/ArchonShard.*Crimson|Crimson.*Shard|ArchonCrystalRed/i, '深红执刑官源力石', true],
  [/ArchonShard.*Amber|Amber.*Shard|ArchonCrystalYellow/i, '琥珀执刑官源力石', true],
  [/ArchonShard.*Azure|Azure.*Shard|ArchonCrystalBlue/i, '蔚蓝执刑官源力石', true],
  [/FormaAura|OmniForma/i, '全能 Forma', true],
  [/UmbraForma/i, 'Umbra Forma', true],
  [/StanceForma/i, '架式 Forma', true],
  [/PrimaryArcaneAdapter|WeaponPrimaryArcaneUnlocker/i, '主要武器赋能槽连接器', true],
  [/SecondaryArcaneAdapter|WeaponSecondaryArcaneUnlocker/i, '次要武器赋能槽连接器', true],
  [/MeleeArcaneAdapter|WeaponMeleeArcaneUnlocker/i, '近战武器赋能槽连接器', true],
  [/AmpArcaneAdapter/i, '增幅器赋能槽连接器', true],
  [/Vosfor/i, '荧尘', false],
  [/RivenCipher|RivenSilver/i, '裂罅破解器', true],
  [/Kuva/i, '赤毒', false],
  [/Endo/i, '内融核心', false],
]

export function resolveCalendarOrClanRewardName(
  rawItemType: string,
  resolvedNames: Readonly<Record<string, string>>,
  zhDict: ZhDictMap | null,
): { name: string; isHighValue: boolean } {
  if (!rawItemType) {
    return { name: '未知奖励', isHighValue: false }
  }

  const norm = rawItemType
    .trim()
    .replace(/^\/Lotus\/StoreItems\//i, '/Lotus/')

  const dynamicHit = resolvedNames[rawItemType] ?? resolvedNames[norm]
  if (dynamicHit && !dynamicHit.includes('/Lotus/')) {
    const clean = sanitizeGameMarkup(dynamicHit) || dynamicHit
    return {
      name: clean,
      isHighValue: isHighValueReward(rawItemType, clean),
    }
  }

  const dictHit = lookupDictText(zhDict, rawItemType) ?? lookupDictText(zhDict, norm)
  if (dictHit && !dictHit.includes('/Lotus/')) {
    const clean = sanitizeGameMarkup(dictHit) || dictHit
    return {
      name: clean,
      isHighValue: isHighValueReward(rawItemType, clean),
    }
  }

  const lastSeg = stripLotusPath(norm)
  for (const [pattern, zhName, highVal] of CALENDAR_REWARD_SEGMENT_FALLBACKS) {
    if (pattern.test(norm) || pattern.test(lastSeg)) {
      const isBp = /Blueprint$/i.test(lastSeg) && !zhName.includes('蓝图')
      const finalName = isBp ? `${zhName} 蓝图` : zhName
      return {
        name: finalName,
        isHighValue: highVal || isHighValueReward(rawItemType, finalName),
      }
    }
  }

  const fallbackName = resolveAlertOrInvasionItemName(
    rawItemType,
    resolvedNames,
    zhDict,
  )
  return {
    name: fallbackName,
    isHighValue: isHighValueReward(rawItemType, fallbackName),
  }
}

/** 收集 1999 日历中所有 CET_REWARD 物品路径，供动态物品译名解析器按需查表 */
export function collectCalendarRewardItemTypes(
  worldState: RawWorldState | null,
): string[] {
  const season = worldState?.KnownCalendarSeasons?.[0]
  if (!season || !Array.isArray(season.Days)) return []
  const set = new Set<string>()
  for (const day of season.Days) {
    if (!day || !Array.isArray(day.events)) continue
    for (const ev of day.events) {
      if (ev?.type === 'CET_REWARD' && typeof ev.reward === 'string' && ev.reward.trim()) {
        set.add(ev.reward.trim())
      }
    }
  }
  return Array.from(set)
}

/** 收集 1999 日历中所有 CET_UPGRADE 覆写路径，供 ExportUpgrades.json 裁剪保留 */
export function collectCalendarUpgradePaths(
  worldState: RawWorldState | null,
): string[] {
  const season = worldState?.KnownCalendarSeasons?.[0]
  if (!season || !Array.isArray(season.Days)) return []
  const set = new Set<string>()
  for (const day of season.Days) {
    if (!day || !Array.isArray(day.events)) continue
    for (const ev of day.events) {
      if (ev?.type === 'CET_UPGRADE' && typeof ev.upgrade === 'string' && ev.upgrade.trim()) {
        set.add(ev.upgrade.trim())
      }
    }
  }
  return Array.from(set)
}

export function parseCalendar1999(
  worldState: RawWorldState | null,
  exportChallenges: ExportChallengesMap | null,
  exportCalendarUpgrades: ExportCalendarUpgradesMap | null,
  zhDict: ZhDictMap | null,
  resolvedItemNames: Readonly<Record<string, string>>,
  nowMs: number,
): Calendar1999Data {
  if (!worldState) {
    return {
      seasonCode: null,
      seasonLabel: '1999',
      nextSeasonLabel: '',
      yearIteration: null,
      cycleKey: '',
      activationMs: null,
      expiryMs: null,
      days: [],
      isUnsupportedSource: false,
    }
  }

  const seasons = worldState.KnownCalendarSeasons
  if (!Array.isArray(seasons) || seasons.length === 0) {
    return {
      seasonCode: null,
      seasonLabel: '1999',
      nextSeasonLabel: '',
      yearIteration: null,
      cycleKey: '',
      activationMs: null,
      expiryMs: null,
      days: [],
      isUnsupportedSource: true,
    }
  }

  const activeSeason: RawCalendarSeason = seasons[0]
  const seasonCode = isCalendarSeasonCode(activeSeason.Season)
    ? activeSeason.Season
    : null
  const seasonMeta = seasonCode ? SEASON_META_MAP[seasonCode] : null
  const yearIteration =
    typeof activeSeason.YearIteration === 'number' &&
    Number.isFinite(activeSeason.YearIteration)
      ? Math.trunc(activeSeason.YearIteration)
      : null
  const activationMs = parseMongoDateMs(activeSeason.Activation)
  const expiryMs =
    parseMongoDateMs(activeSeason.Expiry) ?? getNextBeijingMonday8amMs(nowMs)
  const cycleKey = `${yearIteration ?? 'y'}-${seasonCode ?? 's'}-${activationMs ?? expiryMs}`

  const rawDays = Array.isArray(activeSeason.Days) ? activeSeason.Days : []
  const days: Calendar1999DayEntry[] = []
  const includedBirthdayDays = new Set<number>()

  for (let i = 0; i < rawDays.length; i += 1) {
    const rawDay = rawDays[i]
    if (!rawDay || typeof rawDay !== 'object') continue
    const dayNum =
      typeof rawDay.day === 'number' && Number.isFinite(rawDay.day)
        ? Math.trunc(rawDay.day)
        : i + 1
    const dateLabel = formatCalendarDateLabel(dayNum)
    const events = Array.isArray(rawDay.events) ? rawDay.events : []

    const challengeEv = events.find((e) => e?.type === 'CET_CHALLENGE')
    const rewardEvs = events.filter((e) => e?.type === 'CET_REWARD')
    const upgradeEvs = events.filter((e) => e?.type === 'CET_UPGRADE')

    if (
      challengeEv &&
      typeof challengeEv.challenge === 'string' &&
      challengeEv.challenge.trim()
    ) {
      const challengePath = challengeEv.challenge.trim()
      const meta = lookupChallengeMeta(exportChallenges, challengePath)
      const zhFallback = humanizeCalendarChallengeFallbackZh(challengePath)

      const rawTitle = meta?.name
        ? (lookupDictText(zhDict, meta.name) ?? meta.name)
        : null
      const title =
        rawTitle && !rawTitle.includes('/Lotus/')
          ? sanitizeGameMarkup(rawTitle)
          : zhFallback.title

      // 关键：先代入 |COUNT| / |VAL| 数值占位符，再执行 sanitizeGameMarkup，杜绝数值丢失
      const rawDesc = meta?.description
        ? (lookupDictText(zhDict, meta.description) ?? meta.description)
        : null
      const rawDescWithCount =
        rawDesc && !rawDesc.includes('/Lotus/')
          ? meta?.requiredCount !== undefined
            ? rawDesc.replace(/\|(?:COUNT|VAL)\|/gi, String(meta.requiredCount))
            : rawDesc
          : ''
      const description = rawDescWithCount
        ? sanitizeGameMarkup(rawDescWithCount)
        : zhFallback.description

      days.push({
        day: dayNum,
        dateLabel,
        kind: 'challenge',
        challenge: {
          id: `${dayNum}:${challengePath}`,
          challengePath,
          title,
          description,
        },
      })
      continue
    }

    if (rewardEvs.length > 0) {
      const rewards: Calendar1999RewardOption[] = []
      for (const ev of rewardEvs) {
        const rewardPath = typeof ev.reward === 'string' ? ev.reward.trim() : ''
        if (!rewardPath) continue
        const resolved = resolveCalendarOrClanRewardName(
          rewardPath,
          resolvedItemNames,
          zhDict,
        )
        rewards.push({
          itemType: rewardPath,
          name: resolved.name,
          count: 1,
          isHighValue: resolved.isHighValue,
        })
      }
      if (rewards.length > 0) {
        days.push({
          day: dayNum,
          dateLabel,
          kind: 'reward',
          rewards,
        })
      }
      continue
    }

    if (upgradeEvs.length > 0) {
      const upgrades: Calendar1999UpgradeOption[] = []
      for (const ev of upgradeEvs) {
        const upgradePath =
          typeof ev.upgrade === 'string' ? ev.upgrade.trim() : ''
        if (!upgradePath) continue
        const meta = lookupUpgradeMeta(exportCalendarUpgrades, upgradePath)
        const zhFallback = lookupCalendarUpgradeFallback(upgradePath)

        const rawName = meta?.name
          ? (lookupDictText(zhDict, meta.name) ?? meta.name)
          : null
        const name =
          rawName && !rawName.includes('/Lotus/')
            ? sanitizeGameMarkup(rawName)
            : zhFallback.name

        const descParts: string[] = []
        if (meta?.description) {
          const translated =
            lookupDictText(zhDict, meta.description) ?? meta.description
          if (translated && !translated.includes('/Lotus/')) {
            const clean = sanitizeGameMarkup(translated)
            if (clean) descParts.push(clean)
          }
        }
        if (Array.isArray(meta?.stats)) {
          for (const statKey of meta.stats) {
            const translated = lookupDictText(zhDict, statKey) ?? statKey
            if (translated && !translated.includes('/Lotus/')) {
              const clean = sanitizeGameMarkup(translated)
              if (clean && !descParts.includes(clean)) {
                descParts.push(clean)
              }
            }
          }
        }

        upgrades.push({
          upgradePath,
          name,
          description: descParts.join('；') || zhFallback.description,
          owner: zhFallback.owner,
        })
      }
      if (upgrades.length > 0) {
        days.push({
          day: dayNum,
          dateLabel,
          kind: 'upgrade',
          upgrades,
        })
      }
      continue
    }

    // 空事件日或剧情日：若命中原型战甲生日则渲染生日卡片
    const birthdayDef = getBirthdayByDayOfYear(dayNum)
    if (birthdayDef) {
      includedBirthdayDays.add(dayNum)
      days.push({
        day: dayNum,
        dateLabel: birthdayDef.dateLabel,
        kind: 'birthday',
        birthday: {
          name: birthdayDef.name,
          englishName: birthdayDef.englishName,
          warframe: birthdayDef.warframe,
          group: birthdayDef.group,
        },
      })
    }
  }

  // 补全本季固定生日（例如圆桌会成员生日若未在 Days[] 中单独占位）
  for (const b of getBirthdaysForSeason(seasonCode)) {
    if (includedBirthdayDays.has(b.dayOfYear)) continue
    days.push({
      day: b.dayOfYear,
      dateLabel: b.dateLabel,
      kind: 'birthday',
      birthday: {
        name: b.name,
        englishName: b.englishName,
        warframe: b.warframe,
        group: b.group,
      },
    })
  }

  days.sort((a, b) => a.day - b.day)

  return {
    seasonCode,
    seasonLabel: seasonMeta?.label ?? '当前季',
    nextSeasonLabel: seasonMeta?.nextLabel ?? '',
    yearIteration,
    cycleKey,
    activationMs,
    expiryMs,
    days,
    isUnsupportedSource: false,
  }
}
