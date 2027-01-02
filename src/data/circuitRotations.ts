/**
 * M7.5b：无尽回廊（The Circuit）全周期轮换表、动态实盘锚定引擎与实战元数据
 *
 * - 普通回廊战甲轮换：11 周（A–K 组，每组 3 甲，共 33 战甲）
 * - 钢铁回廊灵化之源轮换：9 周（A–I 组，每组 5 把，共 45 把武器，含第 9 组 Vectis / Stug / Ballistica / Destreza / Obex）
 * - 动态实盘锚定：以 worldState.php 当前周实盘列表做集合交集定位 currentIndex，绝不依赖易漂移的写死历法基准
 * - 官中译名铁律：全部复用 endgame-zh-CN.ts / dict.zh.json 现有译名管线，严禁将 Prime 译为「高阶」或「圣装」
 */

import {
  INCARNON_WEAPON_ZH_MAP,
  translateCircuitWarframe,
  translateIncarnonWeapon,
} from '../i18n/endgame-zh-CN'
import { getStoredZhDict, type ZhDictMap } from '../services/api/staticCache'
import { MS_PER_WEEK } from '../utils/weeklyReset'

export type CircuitTrack = 'normal' | 'steel'

export interface CircuitRotationWeek {
  /** 轮换分组字母（A..K 或 A..I） */
  group: string
  /** 0-based 轮换索引 */
  index: number
  /** 规范英文主键列表 */
  items: readonly string[]
}

/** 普通回廊 11 周战甲轮换（A–K，每组 3 甲） */
export const CIRCUIT_NORMAL_ROTATIONS: readonly CircuitRotationWeek[] = [
  { group: 'A', index: 0, items: ['Excalibur', 'Trinity', 'Ember'] },
  { group: 'B', index: 1, items: ['Loki', 'Mag', 'Rhino'] },
  { group: 'C', index: 2, items: ['Ash', 'Frost', 'Nyx'] },
  { group: 'D', index: 3, items: ['Saryn', 'Vauban', 'Nova'] },
  { group: 'E', index: 4, items: ['Nekros', 'Valkyr', 'Oberon'] },
  { group: 'F', index: 5, items: ['Hydroid', 'Mirage', 'Limbo'] },
  { group: 'G', index: 6, items: ['Mesa', 'Chroma', 'Atlas'] },
  { group: 'H', index: 7, items: ['Ivara', 'Inaros', 'Titania'] },
  { group: 'I', index: 8, items: ['Nidus', 'Octavia', 'Harrow'] },
  { group: 'J', index: 9, items: ['Gara', 'Khora', 'Revenant'] },
  { group: 'K', index: 10, items: ['Garuda', 'Baruuk', 'Hildryn'] },
] as const

/** 钢铁回廊 9 周灵化之源轮换（A–I，每组 5 把，共 45 把） */
export const CIRCUIT_STEEL_ROTATIONS: readonly CircuitRotationWeek[] = [
  { group: 'A', index: 0, items: ['Braton', 'Lato', 'Skana', 'Paris', 'Kunai'] },
  { group: 'B', index: 1, items: ['Boar', 'Gammacor', 'Angstrum', 'Gorgon', 'Anku'] },
  { group: 'C', index: 2, items: ['Bo', 'Latron', 'Furis', 'Furax', 'Strun'] },
  { group: 'D', index: 3, items: ['Lex', 'Magistar', 'Boltor', 'Bronco', 'Ceramic Dagger'] },
  { group: 'E', index: 4, items: ['Torid', 'Dual Toxocyst', 'Dual Ichor', 'Miter', 'Atomos'] },
  { group: 'F', index: 5, items: ['Ack & Brunt', 'Soma', 'Vasto', 'Nami Solo', 'Burston'] },
  { group: 'G', index: 6, items: ['Zylok', 'Sibear', 'Dread', 'Despair', 'Hate'] },
  { group: 'H', index: 7, items: ['Dera', 'Sybaris', 'Cestra', 'Sicarus', 'Okina'] },
  { group: 'I', index: 8, items: ['Vectis', 'Stug', 'Ballistica', 'Destreza', 'Obex'] },
] as const

/** 普通战甲「本体难刷」推荐优先级集合 */
export const HARD_TO_FARM_WARFRAME_KEYS: readonly string[] = [
  'Ash',
  'Khora',
  'Harrow',
  'Hildryn',
  'Nidus',
  'Trinity',
  'Ivara',
  'Mesa',
] as const

/**
 * 归一化回廊条目键名（兼容 worldState 的 CeramicDagger / AckAndBrunt 与标准写法 Ceramic Dagger / Ack & Brunt）
 */
export function normalizeCircuitKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[\s_-]+/g, '')
}

const HARD_TO_FARM_SET: ReadonlySet<string> = new Set(
  HARD_TO_FARM_WARFRAME_KEYS.map(normalizeCircuitKey),
)

/** 全部 45 把灵化之源武器可用底胚变体简明提示表（按官中变体前缀标注） */
const INCARNON_VARIANT_HINT_MAP: Record<string, string> = {
  // A 组
  braton: 'Prime / 破坏者',
  lato: '破坏者 / Prime',
  skana: '棱晶 / Prime',
  paris: 'Prime',
  kunai: '原版 / MK1',
  // B 组
  boar: 'Prime',
  gammacor: '枢议',
  angstrum: '棱晶',
  gorgon: '棱晶 / 亡魂',
  anku: '原版',
  // C 组
  bo: 'Prime',
  latron: 'Prime / 亡魂',
  furis: '单持原版 / MK1',
  furax: '亡魂',
  strun: 'Prime / 亡魂',
  // D 组
  lex: 'Prime',
  magistar: '圣洁',
  boltor: 'Prime / 终极',
  bronco: 'Prime',
  ceramicdagger: '原版',
  // E 组
  torid: '原版',
  dualtoxocyst: '原版',
  dualichor: '原版',
  miter: '原版',
  atomos: '原版',
  // F 组
  ackandbrunt: '原版',
  soma: 'Prime',
  vasto: 'Prime',
  namisolo: '原版',
  burston: 'Prime',
  // G 组
  zylok: 'Prime',
  sibear: '原版',
  dread: '原版',
  despair: '原版',
  hate: '原版',
  // H 组
  dera: '破坏者',
  sybaris: 'Prime / Dex',
  cestra: '单持原版',
  sicarus: 'Prime',
  okina: 'Prime',
  // I 组
  vectis: 'Prime',
  stug: '原版',
  ballistica: 'Prime / 绯红',
  destreza: 'Prime',
  obex: '棱晶',
}

// 预建归一化索引 -> 规范英文主键 & 中文名反查表，保证实盘/展示/存储双向无损对齐
const NORMAL_CANONICAL_BY_NORM = new Map<string, string>()
for (const week of CIRCUIT_NORMAL_ROTATIONS) {
  for (const key of week.items) {
    NORMAL_CANONICAL_BY_NORM.set(normalizeCircuitKey(key), key)
  }
}

const STEEL_CANONICAL_BY_NORM = new Map<string, string>()
const STEEL_CANONICAL_BY_ZH = new Map<string, string>()
for (const week of CIRCUIT_STEEL_ROTATIONS) {
  for (const key of week.items) {
    const norm = normalizeCircuitKey(key)
    STEEL_CANONICAL_BY_NORM.set(norm, key)
    const zh = INCARNON_WEAPON_ZH_MAP[norm]
    if (zh) {
      STEEL_CANONICAL_BY_ZH.set(zh.trim().toLowerCase(), key)
    }
  }
}

export function getCircuitRotations(
  track: CircuitTrack,
): readonly CircuitRotationWeek[] {
  return track === 'steel'
    ? CIRCUIT_STEEL_ROTATIONS
    : CIRCUIT_NORMAL_ROTATIONS
}

export function getAllCircuitKeys(track: CircuitTrack): readonly string[] {
  return getCircuitRotations(track).flatMap((w) => w.items)
}

/**
 * 将任意实盘原始 Key 或中文名归一化解析为轮换表内的规范英文主键；
 * 若遇到未来官方新增未收录条目，原样返回 trim 后的字符串兜底。
 */
export function resolveCanonicalCircuitKey(
  track: CircuitTrack,
  raw: string,
): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  const norm = normalizeCircuitKey(trimmed)
  if (track === 'normal') {
    return NORMAL_CANONICAL_BY_NORM.get(norm) ?? trimmed
  }
  return (
    STEEL_CANONICAL_BY_NORM.get(norm) ??
    STEEL_CANONICAL_BY_ZH.get(trimmed.toLowerCase()) ??
    trimmed
  )
}

/** 通过现有官中译名管线解析展示名（战甲沿用官中名，灵化武器映射官中简中名） */
export function getCircuitItemDisplayName(
  track: CircuitTrack,
  rawKey: string,
  zhDict?: ZhDictMap | null,
): string {
  const dict = zhDict ?? getStoredZhDict()
  if (track === 'normal') {
    return translateCircuitWarframe(rawKey, dict)
  }
  return translateIncarnonWeapon(rawKey, dict)
}

/** 判断战甲是否属于「本体难刷」高优推荐集合 */
export function isHardToFarmWarframe(rawKey: string): boolean {
  return HARD_TO_FARM_SET.has(normalizeCircuitKey(rawKey))
}

/** 获取灵化武器可用高阶底胚变体提示（无匹配返回 null） */
export function getIncarnonVariantHint(rawKey: string): string | null {
  return INCARNON_VARIANT_HINT_MAP[normalizeCircuitKey(rawKey)] ?? null
}

export interface AnchoredCircuitWeekScheduleItem {
  group: string
  index: number
  items: readonly string[]
  /** 距离回归的周数：0 = 本周，1 = 下周，N = N 周后；未锚定时为 null */
  weeksAway: number | null
  isCurrent: boolean
  isNext: boolean
  /** 精确北京时间回归时间戳（本周为 null，下周为 expiryMs，N 周后为 expiryMs + (N-1)*7d） */
  returnDateMs: number | null
}

export interface AnchoredCircuitRotation {
  track: CircuitTrack
  /** 是否成功在内置全周期轮换表中动态锚定本周 */
  matched: boolean
  totalWeeks: number
  currentIndex: number | null
  currentGroup: string | null
  nextWeekIndex: number | null
  nextWeekGroup: string | null
  /** 下周轮换规范英文键列表（未锚定时为空数组） */
  nextWeekItems: readonly string[]
  /** 下周生效精确时间戳（本周 expiryMs，即下周一 08:00 UTC+8） */
  nextWeekEffectiveMs: number
  /** 全周期日历条目（按 A..K / A..I 顺序排列） */
  schedule: readonly AnchoredCircuitWeekScheduleItem[]
}

/**
 * 动态实盘锚定函数：
 * 根据当前周实盘 worldState 列表通过集合交集动态定位 currentIndex，
 * 推算下周预告与全周期任意周次距离回归的周数及精确北京时间回归日期。
 */
export function anchorCircuitTrack(
  track: CircuitTrack,
  liveKeysOrNames: readonly string[],
  expiryMs: number,
): AnchoredCircuitRotation {
  const rotations = getCircuitRotations(track)
  const totalWeeks = rotations.length

  const liveNormSet = new Set<string>()
  for (const raw of liveKeysOrNames) {
    if (!raw || typeof raw !== 'string') continue
    const canonical = resolveCanonicalCircuitKey(track, raw)
    if (canonical) {
      liveNormSet.add(normalizeCircuitKey(canonical))
    }
  }

  let bestIdx: number | null = null
  let bestScore = 0

  if (liveNormSet.size > 0) {
    for (let i = 0; i < totalWeeks; i++) {
      const week = rotations[i]
      let score = 0
      for (const item of week.items) {
        if (liveNormSet.has(normalizeCircuitKey(item))) {
          score += 1
        }
      }
      if (score > bestScore) {
        bestScore = score
        bestIdx = i
      }
    }
  }

  // 至少命中半数以上（普通 3 甲 >= 2，钢铁 5 把 >= 3），防止未知新周误锚
  const minThreshold = track === 'steel' ? 3 : 2
  const matched =
    bestIdx !== null && bestScore >= Math.min(minThreshold, liveNormSet.size)
  const currentIndex = matched ? bestIdx : null

  const nextWeekIndex =
    currentIndex !== null ? (currentIndex + 1) % totalWeeks : null
  const currentWeek =
    currentIndex !== null ? rotations[currentIndex] : null
  const nextWeek =
    nextWeekIndex !== null ? rotations[nextWeekIndex] : null

  const schedule: AnchoredCircuitWeekScheduleItem[] = rotations.map((week) => {
    if (currentIndex === null) {
      return {
        group: week.group,
        index: week.index,
        items: week.items,
        weeksAway: null,
        isCurrent: false,
        isNext: false,
        returnDateMs: null,
      }
    }

    const weeksAway = (week.index - currentIndex + totalWeeks) % totalWeeks
    const isCurrent = weeksAway === 0
    const isNext = weeksAway === 1
    const returnDateMs = isCurrent
      ? null
      : expiryMs + (weeksAway - 1) * MS_PER_WEEK

    return {
      group: week.group,
      index: week.index,
      items: week.items,
      weeksAway,
      isCurrent,
      isNext,
      returnDateMs,
    }
  })

  return {
    track,
    matched,
    totalWeeks,
    currentIndex,
    currentGroup: currentWeek?.group ?? null,
    nextWeekIndex,
    nextWeekGroup: nextWeek?.group ?? null,
    nextWeekItems: nextWeek?.items ?? [],
    nextWeekEffectiveMs: expiryMs,
    schedule,
  }
}
