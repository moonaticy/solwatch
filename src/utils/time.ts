/**
 * 全局时间与基准工具函数
 * 强制规范：
 * 1. 安全解析 MongoDB 套娃时间戳 { "$date": { "$numberLong": "..." } }，严禁秒/毫秒混用，绝不产出 NaN 或 1970 年。
 * 2. 所有具体日期与时刻统一按北京时间（UTC+8, Asia/Shanghai）格式化。
 * 3. 倒计时严禁出现负数。
 */

const MIN_VALID_SEC = 1_000_000_000 // ~2001-09-09
const MAX_VALID_SEC = 9_999_999_999 // ~2286-11-20
const MIN_VALID_MS = 1_000_000_000_000
const MAX_VALID_MS = 9_999_999_999_999

export const MS_PER_SECOND = 1_000
export const MS_PER_MINUTE = 60_000
export const MS_PER_HOUR = 3_600_000
export const MS_PER_DAY = 86_400_000

const beijingClockFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

const beijingHourMinuteFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  hourCycle: 'h23',
  hour: '2-digit',
  minute: '2-digit',
})

const beijingFullDateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

const beijingMonthDayTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  hourCycle: 'h23',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

function normalizeNumericTimestampMs(num: number): number | null {
  if (!Number.isFinite(num) || num <= 0) {
    return null
  }
  if (num >= MIN_VALID_MS && num <= MAX_VALID_MS) {
    return Math.trunc(num)
  }
  if (num >= MIN_VALID_SEC && num <= MAX_VALID_SEC) {
    return Math.trunc(num * 1000)
  }
  return null
}

/**
 * 安全解析 Warframe 官方 WorldState 中的 MongoDB 套娃时间戳或常见时间格式，返回 UTC 毫秒时间戳。
 * 任何缺失、非法或越界（如 0 / 1970）值均安全返回 null。
 */
export function parseMongoDateMs(raw: unknown): number | null {
  if (raw === null || raw === undefined) {
    return null
  }

  if (typeof raw === 'number') {
    return normalizeNumericTimestampMs(raw)
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null
    if (/^\d+$/.test(trimmed)) {
      return normalizeNumericTimestampMs(Number(trimmed))
    }
    const parsedIso = Date.parse(trimmed)
    return normalizeNumericTimestampMs(parsedIso)
  }

  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>
    if ('$date' in record) {
      const dateField = record.$date
      if (
        dateField !== null &&
        typeof dateField === 'object' &&
        '$numberLong' in (dateField as Record<string, unknown>)
      ) {
        return parseMongoDateMs((dateField as Record<string, unknown>).$numberLong)
      }
      return parseMongoDateMs(dateField)
    }
    if ('$numberLong' in record) {
      return parseMongoDateMs(record.$numberLong)
    }
  }

  return null
}

/**
 * 专用于 browse.wf 排期表（arbys.txt / sp-incursions.txt）的秒级时间戳转毫秒函数。
 * 严格校验 10 位秒级区间，杜绝与毫秒混用。
 */
export function unixSecToMs(rawSec: string | number | null | undefined): number | null {
  if (rawSec === null || rawSec === undefined) return null
  const num = typeof rawSec === 'number' ? rawSec : Number(String(rawSec).trim())
  if (!Number.isFinite(num) || num < MIN_VALID_SEC || num > MAX_VALID_SEC) {
    return null
  }
  return Math.trunc(num * 1000)
}

export function isValidTimestampMs(ms: number | null | undefined): ms is number {
  return (
    typeof ms === 'number' &&
    Number.isFinite(ms) &&
    ms >= MIN_VALID_MS &&
    ms <= MAX_VALID_MS
  )
}

/**
 * 计算当前时刻所属的「北京时间每日 08:00 周期」起始 UTC 毫秒时间戳。
 * 北京时间固定为 UTC+8（无夏令时），每日北京时间 08:00:00 恒等于 UTC 当日 00:00:00。
 */
export function getBeijingDailyCycleStartMs(nowMs: number): number {
  return Math.floor(nowMs / MS_PER_DAY) * MS_PER_DAY
}

/**
 * 计算距当前时刻最近的下一个「北京时间 08:00:00」对应的 UTC 毫秒时间戳。
 * 北京时间固定为 UTC+8（无夏令时），每日北京时间 08:00:00 恒等于 UTC 当日/次日 00:00:00。
 */
export function getNextBeijing8amMs(nowMs: number): number {
  return (Math.floor(nowMs / MS_PER_DAY) + 1) * MS_PER_DAY
}

/**
 * 计算当前时刻所属的「北京时间每周一 08:00 周期」起始 UTC 毫秒时间戳。
 * 1970-01-01T00:00:00Z 为周四（北京时间周四 08:00），每周一北京时间 08:00:00 恒等于每周一 UTC 00:00:00。
 */
export function getBeijingWeeklyCycleStartMs(nowMs: number): number {
  const utcDayIndex = Math.floor(nowMs / MS_PER_DAY)
  const weekIndex = Math.floor((utcDayIndex + 3) / 7)
  return (weekIndex * 7 - 3) * MS_PER_DAY
}

/**
 * 计算距当前时刻最近的下一个「北京时间周一 08:00:00」对应的 UTC 毫秒时间戳。
 */
export function getNextBeijingMonday8amMs(nowMs: number): number {
  return getBeijingWeeklyCycleStartMs(nowMs) + 7 * MS_PER_DAY
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export interface CountdownFormatOptions {
  /**
   * 是否保留小时十分位（前导零）：
   * - `true`（默认，用于 24h / 跨天周期）：输出 `HH:MM:SS` 或 `N天 HH:MM:SS`（如 `08:15:30`、`3天 06:12:40`）；
   * - `false`（用于最大周期仅个位数小时的模块）：`hours > 0` 输出 `H:MM:SS`（如 `1:16:56`），`hours === 0` 输出 `MM:SS`（如 `18:01`）。
   */
  padHours?: boolean
  /** 兼容旧参：当 `padHours` 未显式传入且 `compactHours` 为 true 时等同于 `padHours: false` */
  compactHours?: boolean
}

/**
 * 将目标到期毫秒时间戳格式化为本地剩余倒计时字符串。
 * 严禁返回负数；若已到期则返回 00:00:00（或 00:00），若时间戳无效则返回 --:--:--（或 --:--）。
 */
export function formatCountdown(
  targetMs: number | null | undefined,
  nowMs: number,
  options?: CountdownFormatOptions,
): string {
  const padHours =
    options?.padHours !== undefined
      ? options.padHours
      : options?.compactHours
        ? false
        : true

  if (!isValidTimestampMs(targetMs)) {
    return padHours ? '--:--:--' : '--:--'
  }

  const totalSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000))
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60

  if (days > 0) {
    return `${days}天 ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
  }

  if (!padHours) {
    if (hours === 0) {
      return `${pad2(minutes)}:${pad2(seconds)}`
    }
    return `${hours}:${pad2(minutes)}:${pad2(seconds)}`
  }

  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
}

/** 格式化为北京时间 HH:MM:SS（如 08:05:12） */
export function formatBeijingClock(ms: number | null | undefined): string {
  if (!isValidTimestampMs(ms)) return '--:--:--'
  return beijingClockFormatter.format(new Date(ms))
}

/** 格式化为北京时间 HH:MM（如 14:00） */
export function formatBeijingHourMinute(ms: number | null | undefined): string {
  if (!isValidTimestampMs(ms)) return '--:--'
  return beijingHourMinuteFormatter.format(new Date(ms))
}

/** 格式化为北京时间 MM月DD日 HH:MM（如 12月25日 21:00） */
export function formatBeijingDateTime(ms: number | null | undefined): string {
  if (!isValidTimestampMs(ms)) return '时间待定'
  const parts = beijingMonthDayTimeFormatter.formatToParts(new Date(ms))
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '--'
  return `${getPart('month')}月${getPart('day')}日 ${getPart('hour')}:${getPart('minute')}`
}

/** 格式化为北京时间 MM/DD HH:mm（如 12/25 21:00） */
export function formatBeijingShortDateTime(ms: number | null | undefined): string {
  if (!isValidTimestampMs(ms)) return '--/-- --:--'
  const parts = beijingMonthDayTimeFormatter.formatToParts(new Date(ms))
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '--'
  return `${getPart('month')}/${getPart('day')} ${getPart('hour')}:${getPart('minute')}`
}

/** 格式化为北京时间 MM/DD（如 12/25） */
export function formatBeijingMonthDay(ms: number | null | undefined): string {
  if (!isValidTimestampMs(ms)) return '--/--'
  const parts = beijingMonthDayTimeFormatter.formatToParts(new Date(ms))
  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '--'
  return `${getPart('month')}/${getPart('day')}`
}

function getBeijingFullParts(ms: number) {
  const parts = beijingFullDateTimeFormatter.formatToParts(new Date(ms))
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '00'
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  }
}

/** 格式化为备份文件头北京时间可读串：YYYY-MM-DD HH:mm:ss (UTC+8) */
export function formatBeijingBackupDateTime(
  ms: number | null | undefined,
): string {
  if (!isValidTimestampMs(ms)) return '--'
  const p = getBeijingFullParts(ms)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second} (UTC+8)`
}

/** 格式化为备份文件名北京时间戳：YYYYMMDD-HHmm（严格 UTC+8） */
export function formatBeijingBackupFilenameStamp(ms: number): string {
  const safeMs = isValidTimestampMs(ms) ? ms : Date.now()
  const p = getBeijingFullParts(safeMs)
  return `${p.year}${p.month}${p.day}-${p.hour}${p.minute}`
}
