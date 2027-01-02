/**
 * 通用每周重置周期判定工具（严格锁定北京时间 Asia/Shanghai 每周一 08:00:00）
 *
 * 换算原理：
 * - 北京时间固定为 UTC+8（无夏令时），每周一北京时间 08:00:00 恒等于每周一 UTC 00:00:00。
 * - 1970-01-01T00:00:00Z 为周四（北京时间周四 08:00），通过整数日索引偏移 +3 可精确对齐每周一边界。
 */

import {
  MS_PER_DAY,
  getBeijingWeeklyCycleStartMs,
  getNextBeijingMonday8amMs,
} from './time'

export const BEIJING_TIMEZONE = 'Asia/Shanghai' as const
export const MS_PER_WEEK = 7 * MS_PER_DAY

const beijingDateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BEIJING_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export interface WeeklyResetSnapshot {
  /** 当前周周期起始 UTC 毫秒时间戳（北京时间本周一 08:00:00） */
  cycleStartMs: number
  /** 下次周重置 UTC 毫秒时间戳（北京时间下周一 08:00:00） */
  nextResetMs: number
  /** 当前周周期稳定键（北京时间周一日期 YYYY-MM-DD） */
  cycleKey: string
  /** 距下次周重置剩余毫秒数（非负） */
  remainingMs: number
  /** 当前周已流逝进度百分比（0 ~ 100） */
  progressPercent: number
}

/** 获取当前时刻所属的「北京时间每周一 08:00 周期」起始 UTC 毫秒时间戳 */
export function getWeeklyCycleStartMs(nowMs: number): number {
  return getBeijingWeeklyCycleStartMs(nowMs)
}

/** 获取距当前时刻最近的下一个「北京时间周一 08:00」UTC 毫秒时间戳 */
export function getNextWeeklyResetMs(nowMs: number): number {
  return getNextBeijingMonday8amMs(nowMs)
}

/** 将周期起始时间戳格式化为北京时间周一日期键（YYYY-MM-DD） */
export function getWeeklyCycleKey(nowMs: number): string {
  const startMs = getWeeklyCycleStartMs(nowMs)
  return beijingDateKeyFormatter.format(new Date(startMs))
}

/** 判断已持久化的周期时间戳是否已过期（跨过北京时间周一 08:00） */
export function isWeeklyCycleExpired(
  storedCycleStartMs: number | null | undefined,
  nowMs: number,
): boolean {
  if (
    typeof storedCycleStartMs !== 'number' ||
    !Number.isFinite(storedCycleStartMs)
  ) {
    return true
  }
  return storedCycleStartMs !== getWeeklyCycleStartMs(nowMs)
}

/** 计算当前周周期的流逝进度百分比（0 ~ 100） */
export function getWeeklyCycleProgress(nowMs: number): number {
  const startMs = getWeeklyCycleStartMs(nowMs)
  const elapsed = nowMs - startMs
  const pct = (elapsed / MS_PER_WEEK) * 100
  if (!Number.isFinite(pct)) return 0
  return Math.min(100, Math.max(0, pct))
}

/** 一次性获取完整的北京时间每周重置状态快照 */
export function getWeeklyResetSnapshot(nowMs: number): WeeklyResetSnapshot {
  const cycleStartMs = getWeeklyCycleStartMs(nowMs)
  const nextResetMs = cycleStartMs + MS_PER_WEEK
  const remainingMs = Math.max(0, nextResetMs - nowMs)
  const progressPercent = getWeeklyCycleProgress(nowMs)

  return {
    cycleStartMs,
    nextResetMs,
    cycleKey: beijingDateKeyFormatter.format(new Date(cycleStartMs)),
    remainingMs,
    progressPercent,
  }
}
