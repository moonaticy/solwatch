/**
 * 四大开放世界周期独立解析层（严禁混用数据源与算法）
 *
 * 1. 夜灵平野：读取 SyndicateMissions 中 CetusSyndicate 的 Expiry（当前夜晚结束时刻），
 *    100 分钟白昼 + 50 分钟夜晚。剩余 > 50 分钟为白昼（距入夜 = 剩余 - 50 分钟）；<= 50 分钟为夜晚（距天亮 = 剩余）。
 * 2. 魔胎之境：与夜灵平野完全同步（白昼 -> Fass，夜晚 -> Vome），严禁读取 EntratiSyndicate。
 * 3. 奥布山谷：固定历史温暖起点锚点 2018-11-10T08:13:48Z，按 1600 秒周期（400 秒温暖 + 1200 秒寒冷）精确推算。
 * 4. 双衍王境：按每 2 小时整点切换、10 小时一轮推算，严格顺序：喜悦 → 愤怒 → 嫉妒 → 悲伤 → 恐惧。
 */

import { MS_PER_HOUR, MS_PER_MINUTE, MS_PER_SECOND, parseMongoDateMs } from '../../utils/time'
import type { CycleTone, OpenWorldCycleItem, RawWorldState } from './types'

const CETUS_DAY_MS = 100 * MS_PER_MINUTE // 6,000,000 ms
const CETUS_NIGHT_MS = 50 * MS_PER_MINUTE // 3,000,000 ms
const CETUS_TOTAL_MS = CETUS_DAY_MS + CETUS_NIGHT_MS // 9,000,000 ms

// 社区与 browse.wf 通用奥布山谷温暖起点锚点：2018-11-10 08:13:48 UTC
const VALLIS_WARM_EPOCH_MS = Date.UTC(2018, 10, 10, 8, 13, 48) // 1541837628000
const VALLIS_WARM_MS = 400 * MS_PER_SECOND // 400,000 ms (6m 40s)
const VALLIS_COLD_MS = 1200 * MS_PER_SECOND // 1,200,000 ms (20m)
const VALLIS_TOTAL_MS = VALLIS_WARM_MS + VALLIS_COLD_MS // 1,600,000 ms (26m 40s)

// 双衍王境喜悦起点整点锚点：2023-04-26 12:00:00 UTC（与国际服及 browse.wf 整点索引严格对齐）
const DUVIRI_JOY_EPOCH_MS = Date.UTC(2023, 3, 26, 12, 0, 0) // 1682510400000
const DUVIRI_MOOD_DURATION_MS = 2 * MS_PER_HOUR // 7,200,000 ms

const DUVIRI_MOODS: ReadonlyArray<{ label: string; tone: CycleTone }> = [
  { label: '喜悦', tone: 'gold' },
  { label: '愤怒', tone: 'crimson' },
  { label: '嫉妒', tone: 'emerald' },
  { label: '悲伤', tone: 'steel' },
  { label: '恐惧', tone: 'violet' },
]

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, value))
}

export function extractCetusNightExpiryMs(
  worldState: RawWorldState | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  const syndicates = worldState?.SyndicateMissions
  if (!Array.isArray(syndicates)) return null

  const candidates = syndicates.filter((item) => item?.Tag === 'CetusSyndicate')
  if (candidates.length === 0) return null

  // 优先精确匹配 Activation <= now < Expiry 的当前活跃周期
  const active = candidates.find((item) => {
    const act = parseMongoDateMs(item.Activation)
    const exp = parseMongoDateMs(item.Expiry)
    return act !== null && exp !== null && act <= nowMs && nowMs < exp
  })
  if (active) {
    return parseMongoDateMs(active.Expiry)
  }

  // 次选最早尚未过期的周期，最后回退至首条匹配项
  const upcoming = candidates
    .map((item) => parseMongoDateMs(item.Expiry))
    .filter((exp): exp is number => exp !== null && exp > nowMs)
    .sort((a, b) => a - b)
  if (upcoming.length > 0) {
    return upcoming[0]
  }

  return parseMongoDateMs(candidates[0]?.Expiry)
}

function computeCetusAndCambion(
  cetusNightExpiryMs: number | null,
  nowMs: number,
): { cetus: OpenWorldCycleItem; cambion: OpenWorldCycleItem } {
  if (cetusNightExpiryMs === null) {
    return {
      cetus: {
        id: 'cetus',
        name: '夜灵平野',
        regionLabel: '地球',
        stateLabel: '等待同步',
        nextStateLabel: '--',
        tone: 'slate',
        expiryMs: null,
        progressPercent: 0,
        isReady: false,
      },
      cambion: {
        id: 'cambion',
        name: '魔胎之境',
        regionLabel: '火卫二',
        stateLabel: '等待同步',
        nextStateLabel: '--',
        tone: 'slate',
        expiryMs: null,
        progressPercent: 0,
        isReady: false,
      },
    }
  }

  // 若本地时钟在下一轮 60s 轮询到达前刚跨过旧 Expiry，按 150 分钟固定周期顺延，避免停留在 00:00:00
  const cyclesPassed =
    nowMs >= cetusNightExpiryMs
      ? Math.floor((nowMs - cetusNightExpiryMs) / CETUS_TOTAL_MS) + 1
      : 0
  const effectiveNightEndMs = cetusNightExpiryMs + cyclesPassed * CETUS_TOTAL_MS
  const remainingMs = effectiveNightEndMs - nowMs

  const isDay = remainingMs > CETUS_NIGHT_MS

  if (isDay) {
    const toNightMs = remainingMs - CETUS_NIGHT_MS
    const targetExpiryMs = effectiveNightEndMs - CETUS_NIGHT_MS
    const progressPercent = clampPercent(
      ((CETUS_DAY_MS - toNightMs) / CETUS_DAY_MS) * 100,
    )

    return {
      cetus: {
        id: 'cetus',
        name: '夜灵平野',
        regionLabel: '地球',
        stateLabel: '白昼',
        nextStateLabel: '夜晚',
        tone: 'gold',
        expiryMs: targetExpiryMs,
        progressPercent,
        isReady: true,
      },
      cambion: {
        id: 'cambion',
        name: '魔胎之境',
        regionLabel: '火卫二',
        stateLabel: 'Fass',
        nextStateLabel: 'Vome',
        tone: 'crimson',
        expiryMs: targetExpiryMs,
        progressPercent,
        isReady: true,
      },
    }
  }

  const targetExpiryMs = effectiveNightEndMs
  const progressPercent = clampPercent(
    ((CETUS_NIGHT_MS - remainingMs) / CETUS_NIGHT_MS) * 100,
  )

  return {
    cetus: {
      id: 'cetus',
      name: '夜灵平野',
      regionLabel: '地球',
      stateLabel: '夜晚',
      nextStateLabel: '白昼',
      tone: 'steel',
      expiryMs: targetExpiryMs,
      progressPercent,
      isReady: true,
    },
    cambion: {
      id: 'cambion',
      name: '魔胎之境',
      regionLabel: '火卫二',
      stateLabel: 'Vome',
      nextStateLabel: 'Fass',
      tone: 'steel',
      expiryMs: targetExpiryMs,
      progressPercent,
      isReady: true,
    },
  }
}

function computeOrbVallis(nowMs: number): OpenWorldCycleItem {
  const offsetMs =
    (((nowMs - VALLIS_WARM_EPOCH_MS) % VALLIS_TOTAL_MS) + VALLIS_TOTAL_MS) %
    VALLIS_TOTAL_MS
  const cycleStartMs = nowMs - offsetMs

  if (offsetMs < VALLIS_WARM_MS) {
    return {
      id: 'vallis',
      name: '奥布山谷',
      regionLabel: '金星',
      stateLabel: '温暖',
      nextStateLabel: '寒冷',
      tone: 'gold',
      expiryMs: cycleStartMs + VALLIS_WARM_MS,
      progressPercent: clampPercent((offsetMs / VALLIS_WARM_MS) * 100),
      isReady: true,
    }
  }

  const coldElapsedMs = offsetMs - VALLIS_WARM_MS
  return {
    id: 'vallis',
    name: '奥布山谷',
    regionLabel: '金星',
    stateLabel: '寒冷',
    nextStateLabel: '温暖',
    tone: 'steel',
    expiryMs: cycleStartMs + VALLIS_TOTAL_MS,
    progressPercent: clampPercent((coldElapsedMs / VALLIS_COLD_MS) * 100),
    isReady: true,
  }
}

function computeDuviri(nowMs: number): OpenWorldCycleItem {
  const stepsSinceEpoch = Math.floor(
    (nowMs - DUVIRI_JOY_EPOCH_MS) / DUVIRI_MOOD_DURATION_MS,
  )
  const moodIndex = ((stepsSinceEpoch % 5) + 5) % 5
  const nextIndex = (moodIndex + 1) % 5

  const currentMood = DUVIRI_MOODS[moodIndex]
  const nextMood = DUVIRI_MOODS[nextIndex]

  const stepStartMs =
    DUVIRI_JOY_EPOCH_MS + stepsSinceEpoch * DUVIRI_MOOD_DURATION_MS
  const expiryMs = stepStartMs + DUVIRI_MOOD_DURATION_MS
  const progressPercent = clampPercent(
    ((nowMs - stepStartMs) / DUVIRI_MOOD_DURATION_MS) * 100,
  )

  return {
    id: 'duviri',
    name: '双衍王境',
    regionLabel: '双衍悖论',
    stateLabel: currentMood.label,
    nextStateLabel: nextMood.label,
    tone: currentMood.tone,
    expiryMs,
    progressPercent,
    isReady: true,
  }
}

export function parseOpenWorlds(
  worldState: RawWorldState | null | undefined,
  nowMs: number,
): OpenWorldCycleItem[] {
  const cetusNightExpiryMs = extractCetusNightExpiryMs(worldState, nowMs)
  const { cetus, cambion } = computeCetusAndCambion(cetusNightExpiryMs, nowMs)
  const vallis = computeOrbVallis(nowMs)
  const duviri = computeDuviri(nowMs)

  return [cetus, vallis, cambion, duviri]
}
