/**
 * 每周双轨纯数据解析层：
 * 1. 无尽回廊（The Circuit）：优先解析 worldState.php -> EndlessXpSchedule（兼容旧版 EndlessXpChoices），
 *    若实时字段暂缺则按官方固定 11 周战甲 / 9 周灵化之源周期推算兜底（source: 'schedule'）。
 * 2. 沉沦之地（Descendia）：实时解析 worldState.php -> Descents[]（含未来多周 21 层排期），
 *    结合本地审校简中词表输出 21 层任务类型、挑战词条、光环与 7/14/21 关键里程碑。
 */

import {
  CIRCUIT_HARD_WEEKLY_SCHEDULE,
  CIRCUIT_NORMAL_WEEKLY_SCHEDULE,
  CIRCUIT_SCHEDULE_EPOCH_MS,
  translateCircuitWarframe,
  translateDescentAura,
  translateDescentChallenge,
  translateDescentType,
  translateIncarnonWeapon,
} from '../../i18n/endgame-zh-CN'
import type {
  CircuitData,
  DescendiaData,
  DescendiaFloor,
  RawDescent,
  RawEndlessXpCategoryChoice,
  RawEndlessXpScheduleEntry,
} from '../../types/endgame'
import { parseMongoDateMs } from '../../utils/time'
import {
  MS_PER_WEEK,
  getNextWeeklyResetMs,
  getWeeklyCycleStartMs,
} from '../../utils/weeklyReset'
import type { ZhDictMap } from '../api/staticCache'
import type { RawWorldState } from './types'

function extractCircuitFromChoices(
  choices: readonly RawEndlessXpCategoryChoice[],
  zhDict: ZhDictMap | null,
): {
  normalWarframes: string[]
  steelPathIncarnons: string[]
  normalWarframeKeys: string[]
  steelPathIncarnonKeys: string[]
} {
  const normalEntry = choices.find((c) => c?.Category === 'EXC_NORMAL')
  const hardEntry = choices.find((c) => c?.Category === 'EXC_HARD')

  const normalWarframeKeys = (normalEntry?.Choices ?? [])
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim())

  const steelPathIncarnonKeys = (hardEntry?.Choices ?? [])
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .map((s) => s.trim())

  const normalWarframes = normalWarframeKeys.map((s) =>
    translateCircuitWarframe(s, zhDict),
  )

  const steelPathIncarnons = steelPathIncarnonKeys.map((s) =>
    translateIncarnonWeapon(s, zhDict),
  )

  return {
    normalWarframes,
    steelPathIncarnons,
    normalWarframeKeys,
    steelPathIncarnonKeys,
  }
}

function selectActiveCircuitSchedule(
  schedule: readonly RawEndlessXpScheduleEntry[],
  nowMs: number,
): RawEndlessXpScheduleEntry | null {
  if (schedule.length === 0) return null
  const active = schedule.find((entry) => {
    const act = parseMongoDateMs(entry?.Activation)
    const exp = parseMongoDateMs(entry?.Expiry)
    return act !== null && exp !== null && nowMs >= act && nowMs < exp
  })
  return active ?? schedule[0]
}

export function parseCircuit(
  worldState: RawWorldState | null | undefined,
  zhDict: ZhDictMap | null,
  nowMs: number,
): CircuitData {
  const fallbackStartMs = getWeeklyCycleStartMs(nowMs)
  const fallbackExpiryMs = getNextWeeklyResetMs(nowMs)

  // 1. 优先读取实盘 EndlessXpSchedule
  const schedule = Array.isArray(worldState?.EndlessXpSchedule)
    ? worldState.EndlessXpSchedule
    : []
  const activeEntry = selectActiveCircuitSchedule(schedule, nowMs)
  if (activeEntry && Array.isArray(activeEntry.CategoryChoices)) {
    const {
      normalWarframes,
      steelPathIncarnons,
      normalWarframeKeys,
      steelPathIncarnonKeys,
    } = extractCircuitFromChoices(activeEntry.CategoryChoices, zhDict)
    if (normalWarframes.length > 0 || steelPathIncarnons.length > 0) {
      return {
        activationMs:
          parseMongoDateMs(activeEntry.Activation) ?? fallbackStartMs,
        expiryMs: parseMongoDateMs(activeEntry.Expiry) ?? fallbackExpiryMs,
        normalWarframes,
        steelPathIncarnons,
        normalWarframeKeys,
        steelPathIncarnonKeys,
        source: 'live',
      }
    }
  }

  // 2. 兼容历史 EndlessXpChoices 字段
  const legacyChoices = Array.isArray(worldState?.EndlessXpChoices)
    ? worldState.EndlessXpChoices
    : []
  if (legacyChoices.length > 0) {
    const {
      normalWarframes,
      steelPathIncarnons,
      normalWarframeKeys,
      steelPathIncarnonKeys,
    } = extractCircuitFromChoices(legacyChoices, zhDict)
    if (normalWarframes.length > 0 || steelPathIncarnons.length > 0) {
      return {
        activationMs: fallbackStartMs,
        expiryMs: fallbackExpiryMs,
        normalWarframes,
        steelPathIncarnons,
        normalWarframeKeys,
        steelPathIncarnonKeys,
        source: 'live',
      }
    }
  }

  // 3. 安全周期推算兜底（严格按北京时间周一 08:00 周重置边界）
  const rawWeekOffset = Math.floor(
    (fallbackStartMs - CIRCUIT_SCHEDULE_EPOCH_MS) / MS_PER_WEEK,
  )
  const normalLen = CIRCUIT_NORMAL_WEEKLY_SCHEDULE.length
  const hardLen = CIRCUIT_HARD_WEEKLY_SCHEDULE.length
  const normalIdx = ((rawWeekOffset % normalLen) + normalLen) % normalLen
  const hardIdx = ((rawWeekOffset % hardLen) + hardLen) % hardLen
  const normalKeys = [...CIRCUIT_NORMAL_WEEKLY_SCHEDULE[normalIdx]]
  const hardKeys = [...CIRCUIT_HARD_WEEKLY_SCHEDULE[hardIdx]]

  return {
    activationMs: fallbackStartMs,
    expiryMs: fallbackExpiryMs,
    normalWarframes: normalKeys.map((w) => translateCircuitWarframe(w, zhDict)),
    steelPathIncarnons: hardKeys.map((w) => translateIncarnonWeapon(w, zhDict)),
    normalWarframeKeys: normalKeys,
    steelPathIncarnonKeys: hardKeys,
    source: 'schedule',
  }
}

function selectActiveDescent(
  descents: readonly RawDescent[],
  nowMs: number,
): RawDescent | null {
  if (descents.length === 0) return null
  const active = descents.find((d) => {
    const act = parseMongoDateMs(d?.Activation)
    const exp = parseMongoDateMs(d?.Expiry)
    return act !== null && exp !== null && nowMs >= act && nowMs < exp
  })
  return active ?? descents[0]
}

export function parseDescendia(
  worldState: RawWorldState | null | undefined,
  nowMs: number,
): DescendiaData {
  const fallbackStartMs = getWeeklyCycleStartMs(nowMs)
  const fallbackExpiryMs = getNextWeeklyResetMs(nowMs)

  const descents = Array.isArray(worldState?.Descents)
    ? worldState.Descents
    : []
  const active = selectActiveDescent(descents, nowMs)

  if (!active || !Array.isArray(active.Challenges) || active.Challenges.length === 0) {
    return {
      activationMs: fallbackStartMs,
      expiryMs: fallbackExpiryMs,
      totalFloors: 21,
      floors: [],
      checkpoints: [],
      source: 'fallback',
      hasOfficialDictCoverage: false,
    }
  }

  const floors: DescendiaFloor[] = [...active.Challenges]
    .sort((a, b) => (a.Index ?? 0) - (b.Index ?? 0))
    .map((ch, idx) => {
      const floorIndex =
        typeof ch.Index === 'number' && Number.isFinite(ch.Index)
          ? ch.Index
          : idx + 1
      const typeCode = ch.Type ?? 'DT_UNIQUE'
      const challengeCode = ch.Challenge ?? ''
      const isProtoframe = typeCode === 'DT_PROTOFRAME'
      const isBoss = typeCode === 'DT_BOSS'
      const isCheckpoint =
        isProtoframe || floorIndex === 7 || floorIndex === 14 || floorIndex === 21

      const auras = (ch.Auras ?? [])
        .filter((a): a is string => typeof a === 'string' && a.length > 0)
        .map((a) => translateDescentAura(a))

      return {
        floorIndex,
        typeCode,
        missionType: translateDescentType(typeCode),
        challengeCode,
        challengeName: translateDescentChallenge(challengeCode),
        auras,
        isCheckpoint,
        isBoss,
        isProtoframe,
      }
    })

  const checkpoints = floors.filter((f) => f.isCheckpoint || f.isBoss)

  return {
    activationMs: parseMongoDateMs(active.Activation) ?? fallbackStartMs,
    expiryMs: parseMongoDateMs(active.Expiry) ?? fallbackExpiryMs,
    totalFloors: floors.length,
    floors,
    checkpoints,
    source: 'live',
    hasOfficialDictCoverage: false,
  }
}
