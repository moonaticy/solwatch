/**
 * 仲裁多目标筛选与北京时间排期分组工具
 *
 * 规则约定：
 * - 单条目标（ArbitrationFilterTarget）内多个已填维度采用 AND（交集），如「防御 + Infested」或「谷神星 · Casta」；
 * - 多条已启用目标之间采用 OR（并集），支持同时启用多种目标；
 * - 全站时间口径严格使用北京时间（Asia/Shanghai / UTC+8）。
 */

import { sortMissionTypeLabels } from '../constants/missionTypeOrder'
import type { ArbitrationEntry } from '../services/parsers/types'
import { ARBITRATION_MISSION_OPTIONS } from '../services/starChartIndex'
import type { ArbitrationFilterTarget } from '../store/defaultLayouts'
import {
  formatBeijingHourMinute,
  formatBeijingMonthDay,
  isValidTimestampMs,
} from './time'

export interface ArbitrationFilterTargetDraft {
  missionType?: string
  faction?: string
  planetName?: string
  nodeCode?: string
  nodeName?: string
}

export interface ArbitrationNodeOption {
  nodeCode: string
  nodeName: string
  planetName: string
  missionType: string
  faction: string
  label: string
  keywords: string
}

export interface ArbitrationFilterOptions {
  missionTypes: string[]
  factions: string[]
  planets: string[]
  nodes: ArbitrationNodeOption[]
}

export interface ArbitrationDayGroup {
  dayKey: string
  heading: string
  subHeading: string
  entries: ArbitrationEntry[]
  matchedCount: number
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const

const beijingDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const beijingWeekdayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Shanghai',
  weekday: 'short',
})

const EN_WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

function cleanText(raw: string | undefined | null): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function normalizeArbitrationTargetDraft(
  draft: ArbitrationFilterTargetDraft,
): ArbitrationFilterTargetDraft {
  const missionType = cleanText(draft.missionType)
  const faction = cleanText(draft.faction)
  const planetName = cleanText(draft.planetName)
  const nodeCode = cleanText(draft.nodeCode)
  const nodeName = cleanText(draft.nodeName)

  return {
    ...(missionType ? { missionType } : {}),
    ...(faction ? { faction } : {}),
    ...(planetName ? { planetName } : {}),
    ...(nodeCode ? { nodeCode } : {}),
    ...(nodeName ? { nodeName } : {}),
  }
}

export function isValidArbitrationTarget(
  target: ArbitrationFilterTargetDraft,
): boolean {
  const norm = normalizeArbitrationTargetDraft(target)
  return Boolean(
    norm.missionType ||
      norm.faction ||
      norm.planetName ||
      norm.nodeCode ||
      norm.nodeName,
  )
}

export function getArbitrationTargetSignature(
  target: ArbitrationFilterTargetDraft,
): string {
  const norm = normalizeArbitrationTargetDraft(target)
  return [
    `m:${norm.missionType ?? ''}`,
    `f:${norm.faction ?? ''}`,
    `p:${norm.planetName ?? ''}`,
    `c:${norm.nodeCode ?? ''}`,
    `n:${norm.nodeName ?? ''}`,
  ].join('|')
}

export function formatArbitrationTargetLabel(
  target: ArbitrationFilterTargetDraft,
): string {
  const norm = normalizeArbitrationTargetDraft(target)

  // 1. 选定了具体节点：优先以「星球 · 节点」展示（附可选阵营/任务仅当需要区分）
  if (norm.nodeName) {
    const base = norm.planetName
      ? `${norm.planetName} · ${norm.nodeName}`
      : norm.nodeName
    const extra: string[] = []
    if (norm.missionType) extra.push(norm.missionType)
    if (norm.faction) extra.push(norm.faction)
    return extra.length > 0 ? `${base}（${extra.join(' · ')}）` : base
  }

  // 2. 星球 + 任务组合：紧凑直连（如「谷神星拦截」「赛德娜防御」）
  if (norm.planetName && norm.missionType) {
    const combo = `${norm.planetName}${norm.missionType}`
    return norm.faction ? `${combo} · ${norm.faction}` : combo
  }

  // 3. 其余单条件或双条件组合
  const parts: string[] = []
  if (norm.planetName) parts.push(norm.planetName)
  if (norm.missionType) parts.push(norm.missionType)
  if (norm.faction) parts.push(norm.faction)

  if (parts.length === 0 && norm.nodeCode) {
    parts.push(norm.nodeCode)
  }

  return parts.join(' · ') || '未命名目标'
}

export function matchesArbitrationTarget(
  entry: ArbitrationEntry,
  target: ArbitrationFilterTargetDraft,
): boolean {
  if (!isValidArbitrationTarget(target)) return false

  if (target.nodeCode) {
    if (entry.nodeCode !== target.nodeCode) {
      if (!target.nodeName || entry.nodeName !== target.nodeName) {
        return false
      }
    }
  } else if (target.nodeName && entry.nodeName !== target.nodeName) {
    return false
  }

  if (target.planetName && entry.planetName !== target.planetName) {
    return false
  }

  if (target.missionType && entry.missionType !== target.missionType) {
    return false
  }

  if (target.faction && entry.faction !== target.faction) {
    return false
  }

  return true
}

export function getActiveArbitrationTargets(
  targets: readonly ArbitrationFilterTarget[],
): ArbitrationFilterTarget[] {
  return targets.filter((t) => t.enabled && isValidArbitrationTarget(t))
}

export function matchesAnyArbitrationTarget(
  entry: ArbitrationEntry,
  activeTargets: readonly ArbitrationFilterTarget[],
): boolean {
  if (activeTargets.length === 0) return false
  return activeTargets.some((target) => matchesArbitrationTarget(entry, target))
}

/**
 * 从当前已加载的仲裁排期条目中提取可用的任务类型、阵营、星球与具体节点选项。
 * 若排期尚未就绪，则以星图内置仲裁任务池兜底。
 */
export function extractArbitrationFilterOptions(
  entries: readonly ArbitrationEntry[],
): ArbitrationFilterOptions {
  const missionSet = new Set<string>()
  const factionSet = new Set<string>()
  const planetSet = new Set<string>()
  const nodeMap = new Map<string, ArbitrationNodeOption>()

  for (const entry of entries) {
    if (entry.missionType) missionSet.add(entry.missionType)
    if (entry.faction) factionSet.add(entry.faction)
    if (entry.planetName) planetSet.add(entry.planetName)

    if (entry.nodeCode && !nodeMap.has(entry.nodeCode)) {
      const label = `${entry.planetName} · ${entry.nodeName}`
      nodeMap.set(entry.nodeCode, {
        nodeCode: entry.nodeCode,
        nodeName: entry.nodeName,
        planetName: entry.planetName,
        missionType: entry.missionType,
        faction: entry.faction,
        label,
        keywords: `${entry.planetName} ${entry.nodeName} ${entry.missionType} ${entry.faction} ${entry.nodeCode}`,
      })
    }
  }

  if (missionSet.size === 0) {
    for (const opt of ARBITRATION_MISSION_OPTIONS) {
      missionSet.add(opt.label)
    }
  }

  const missionTypes = sortMissionTypeLabels(missionSet)
  const factions = Array.from(factionSet).sort((a, b) =>
    a.localeCompare(b, 'zh-CN'),
  )
  const planets = Array.from(planetSet).sort((a, b) =>
    a.localeCompare(b, 'zh-CN'),
  )
  const nodes = Array.from(nodeMap.values()).sort((a, b) => {
    const planetCmp = a.planetName.localeCompare(b.planetName, 'zh-CN')
    if (planetCmp !== 0) return planetCmp
    return a.nodeName.localeCompare(b.nodeName, 'zh-CN')
  })

  return { missionTypes, factions, planets, nodes }
}

/** 获取北京时间日历日键（YYYY-MM-DD） */
export function getBeijingDayKey(ms: number): string {
  if (!isValidTimestampMs(ms)) return '0000-00-00'
  return beijingDateKeyFormatter.format(new Date(ms))
}

/** 计算两个时间戳在北京时间下的日历日差值（target - base） */
export function getBeijingCalendarDayDiff(
  targetMs: number,
  baseMs: number,
): number {
  const toUtcDayNumber = (ms: number): number => {
    const key = getBeijingDayKey(ms)
    const [y, m, d] = key.split('-').map(Number)
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
  }
  return toUtcDayNumber(targetMs) - toUtcDayNumber(baseMs)
}

export function getBeijingWeekdayLabel(ms: number): string {
  if (!isValidTimestampMs(ms)) return ''
  const short = beijingWeekdayFormatter.format(new Date(ms))
  const idx = EN_WEEKDAY_TO_INDEX[short]
  return idx !== undefined ? WEEKDAY_LABELS[idx] : ''
}

/**
 * 格式化主卡「后续预告」时间胶囊：
 * - 当日（北京时间）：显示 `HH:mm`（如 `18:00`）
 * - 次日：显示 `明天 HH:mm`
 * - 更远日期：显示 `MM/DD HH:mm`
 */
export function formatArbitrationUpcomingTime(
  hourStartMs: number,
  nowMs: number,
): string {
  const hm = formatBeijingHourMinute(hourStartMs)
  const dayDiff = getBeijingCalendarDayDiff(hourStartMs, nowMs)
  if (dayDiff === 0) return hm
  if (dayDiff === 1) return `明天 ${hm}`
  return `${formatBeijingMonthDay(hourStartMs)} ${hm}`
}

/** 按北京时间自然日对排期条目分组 */
export function groupArbitrationEntriesByBeijingDay(
  entries: readonly ArbitrationEntry[],
  nowMs: number,
  activeTargets: readonly ArbitrationFilterTarget[],
): ArbitrationDayGroup[] {
  const groups = new Map<string, ArbitrationDayGroup>()

  for (const entry of entries) {
    const dayKey = getBeijingDayKey(entry.hourStartMs)
    let group = groups.get(dayKey)
    if (!group) {
      const dayDiff = getBeijingCalendarDayDiff(entry.hourStartMs, nowMs)
      const monthDay = formatBeijingMonthDay(entry.hourStartMs)
      const weekday = getBeijingWeekdayLabel(entry.hourStartMs)
      const relative =
        dayDiff === 0
          ? '今天'
          : dayDiff === 1
            ? '明天'
            : dayDiff === 2
              ? '后天'
              : weekday
      const heading =
        dayDiff >= 0 && dayDiff <= 2
          ? `${relative} · ${monthDay} ${weekday}`
          : `${monthDay} · ${weekday}`
      group = {
        dayKey,
        heading,
        subHeading: `${monthDay} ${weekday}`,
        entries: [],
        matchedCount: 0,
      }
      groups.set(dayKey, group)
    }
    group.entries.push(entry)
    if (
      activeTargets.length > 0 &&
      matchesAnyArbitrationTarget(entry, activeTargets)
    ) {
      group.matchedCount += 1
    }
  }

  return Array.from(groups.values())
}
