/**
 * 信条（艾尔戈·格拉斯）与终幕（埃莉诺）武器商店静态核准目录、元素规范与 4 天轮换引擎
 *
 * - 全部 19 把商店武器（信条 5 把 + 终幕 14 把，Batch A / B 各 7 把）与官方 ExportWeapons.json / dict.zh.json 1:1 核准；
 * - 运行时优先读取 dict.zh.json 动态词典，缺失时回退至本目录核准官方简中译名；
 * - 兼容 coda.json 中的内部类名（如 1999InfSporePistolWeapon / InfLichHammerWeapon / 1999InfShotgunWeapon）
 *   以及标准英文名与 CamelCase 写法。
 */

import { MS_PER_DAY } from '../utils/time'
import type { ZhDictMap } from '../services/api/staticCache'

export type VendorId = 'tenet' | 'coda'
export type CodaBatchId = 'A' | 'B'

export type ValenceElementId =
  | 'Impact'
  | 'Heat'
  | 'Cold'
  | 'Electricity'
  | 'Toxin'
  | 'Magnetic'
  | 'Radiation'

export type ValenceTier = 'low' | 'normal' | 'high' | 'max'

export interface ValenceElementMeta {
  id: ValenceElementId
  labelZh: string
  shortZh: string
  /** M11-Phase 1 编辑级游戏语义色键（供 data-sem-tone 使用） */
  semTone: 'warm' | 'sky' | 'indigo' | 'emerald' | 'silver' | 'steel' | 'amber'
  /** 编辑级语义微色点类 */
  dotClass: string
  /** 编辑级语义文字类 */
  textClass: string
}

export interface VendorWeaponMeta {
  /** 规范英文 Key（作为永久已满 60% 图鉴存储主键） */
  key: string
  vendor: VendorId
  /** 终幕武器专属批次（A / B 批各 7 把） */
  batch?: CodaBatchId
  /** 官方 dict.zh.json 键名（运行时优先命中） */
  dictKey: string
  /** 核准官方简中兜底译名 */
  fallbackZh: string
  /** 内部类名与常见别名（用于归一化 API 文本） */
  aliases: readonly string[]
}

export const VALENCE_HIGH_THRESHOLD = 52.8
export const VALENCE_NORMAL_THRESHOLD = 40.0
export const VALENCE_MAX_VALUE = 60.0

/** 4 天商店轮换步长（北京时间 08:00 = UTC 00:00 整点切换） */
export const VENDOR_ROTATION_PERIOD_MS = 4 * MS_PER_DAY

/**
 * 实盘核准轮换周期锚点（严格 UTC 00:00 / 北京时间 08:00）：
 * - 信条（艾尔戈·格拉斯）：2026-12-25T00:00:00Z ~ 2026-12-29T00:00:00Z 为一整轮（每 4 天轮换）
 * - 终幕（埃莉诺）：2026-12-26T00:00:00Z ~ 2026-12-30T00:00:00Z 为 Batch A（每 4 天 A/B 交替，与信条错开 1 天）
 */
export const TENET_ROTATION_ANCHOR_START_MS = Date.UTC(2026, 11, 25, 0, 0, 0)
export const CODA_BATCH_A_ANCHOR_START_MS = Date.UTC(2026, 11, 26, 0, 0, 0)

export const VALENCE_ELEMENTS: readonly ValenceElementMeta[] = [
  {
    id: 'Heat',
    labelZh: '火焰',
    shortZh: '火',
    semTone: 'warm',
    dotClass: 'wf-sem-dot',
    textClass: 'wf-sem-text',
  },
  {
    id: 'Cold',
    labelZh: '冰冻',
    shortZh: '冰',
    semTone: 'sky',
    dotClass: 'wf-sem-dot',
    textClass: 'wf-sem-text',
  },
  {
    id: 'Electricity',
    labelZh: '电击',
    shortZh: '电',
    semTone: 'indigo',
    dotClass: 'wf-sem-dot',
    textClass: 'wf-sem-text',
  },
  {
    id: 'Toxin',
    labelZh: '毒素',
    shortZh: '毒',
    semTone: 'emerald',
    dotClass: 'wf-sem-dot',
    textClass: 'wf-sem-text',
  },
  {
    id: 'Impact',
    labelZh: '冲击',
    shortZh: '冲',
    semTone: 'silver',
    dotClass: 'wf-sem-dot',
    textClass: 'wf-sem-text',
  },
  {
    id: 'Magnetic',
    labelZh: '磁力',
    shortZh: '磁',
    semTone: 'steel',
    dotClass: 'wf-sem-dot',
    textClass: 'wf-sem-text',
  },
  {
    id: 'Radiation',
    labelZh: '辐射',
    shortZh: '辐',
    semTone: 'amber',
    dotClass: 'wf-sem-dot',
    textClass: 'wf-sem-text',
  },
]

export const VALENCE_ELEMENT_MAP: Record<ValenceElementId, ValenceElementMeta> =
  VALENCE_ELEMENTS.reduce(
    (acc, item) => {
      acc[item.id] = item
      return acc
    },
    {} as Record<ValenceElementId, ValenceElementMeta>,
  )

const ELEMENT_ALIAS_MAP: Record<string, ValenceElementId> = {
  impact: 'Impact',
  heat: 'Heat',
  fire: 'Heat',
  cold: 'Cold',
  freeze: 'Cold',
  ice: 'Cold',
  electricity: 'Electricity',
  electric: 'Electricity',
  toxin: 'Toxin',
  poison: 'Toxin',
  magnetic: 'Magnetic',
  radiation: 'Radiation',
}

export function normalizeValenceElement(raw: unknown): ValenceElementId | null {
  if (typeof raw !== 'string') return null
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^dt_/, '')
    .replace(/[^a-z]/g, '')
  return ELEMENT_ALIAS_MAP[cleaned] ?? null
}

/**
 * 信条商店（艾尔戈·格拉斯）固定 5 把武器
 */
export const TENET_VENDOR_WEAPONS: readonly VendorWeaponMeta[] = [
  {
    key: 'Tenet Ferrox',
    vendor: 'tenet',
    dictKey: '/Lotus/Language/Weapons/CrpBEFerroxName',
    fallbackZh: '信条·铁晶磁轨炮',
    aliases: ['TenetFerrox', 'CrpBEFerrox', 'Ferrox'],
  },
  {
    key: 'Tenet Grigori',
    vendor: 'tenet',
    dictKey: '/Lotus/Language/Weapons/CrpBriefcaseScytheName',
    fallbackZh: '信条·格里高利',
    aliases: ['TenetGrigori', 'CrpBriefcaseScythe', 'Grigori'],
  },
  {
    key: 'Tenet Livia',
    vendor: 'tenet',
    dictKey: '/Lotus/Language/Weapons/CrpBriefcase2HKatanaName',
    fallbackZh: '信条·莉薇娅',
    aliases: ['TenetLivia', 'CrpBriefcase2HKatana', 'Livia'],
  },
  {
    key: 'Tenet Exec',
    vendor: 'tenet',
    dictKey: '/Lotus/Language/Weapons/CrpBigSlashName',
    fallbackZh: '信条·枢密',
    aliases: ['TenetExec', 'CrpBigSlash', 'Exec'],
  },
  {
    key: 'Tenet Agendus',
    vendor: 'tenet',
    dictKey: '/Lotus/Language/Weapons/CrpHammerShieldName',
    fallbackZh: '信条·集议',
    aliases: ['TenetAgendus', 'CrpHammerShield', 'Agendus'],
  },
]

/**
 * 终幕商店（埃莉诺）核心 14 把武器（Batch A: 7 把，Batch B: 7 把）
 */
export const CODA_VENDOR_WEAPONS: readonly VendorWeaponMeta[] = [
  // Batch A (7)
  {
    key: 'Coda Hema',
    vendor: 'coda',
    batch: 'A',
    dictKey: '/Lotus/Language/1999Echoes/CodaHemaName',
    fallbackZh: '终幕·血肢',
    aliases: ['CodaHema'],
  },
  {
    key: 'Coda Sporothrix',
    vendor: 'coda',
    batch: 'A',
    dictKey: '/Lotus/Language/1999Echoes/CodaSporothrixName',
    fallbackZh: '终幕·孢丝感染枪',
    aliases: ['CodaSporothrix'],
  },
  {
    key: 'Coda Catabolyst',
    vendor: 'coda',
    batch: 'A',
    dictKey: '/Lotus/Language/1999Echoes/CodaCatabolystName',
    fallbackZh: '终幕·异化者',
    aliases: ['CodaCatabolyst'],
  },
  {
    key: 'Coda Pox',
    vendor: 'coda',
    batch: 'A',
    dictKey: '/Lotus/Language/1999Echoes/CodaPoxName',
    fallbackZh: '终幕·脓痘',
    aliases: ['CodaPox'],
  },
  {
    key: 'Dual Coda Torxica',
    vendor: 'coda',
    batch: 'A',
    dictKey: '/Lotus/Language/1999Echoes/1999InfSporePistolWeaponName',
    fallbackZh: '终幕·孢蚀双枪',
    aliases: [
      'DualCodaTorxica',
      'CodaDualTorxica',
      'CodaTorxica',
      '1999InfSporePistolWeapon',
      '1999InfSporePistol',
    ],
  },
  {
    key: 'Coda Mire',
    vendor: 'coda',
    batch: 'A',
    dictKey: '/Lotus/Language/1999Echoes/CodaMireName',
    fallbackZh: '终幕·米尔',
    aliases: ['CodaMire'],
  },
  {
    key: 'Coda Motovore',
    vendor: 'coda',
    batch: 'A',
    dictKey: '/Lotus/Language/1999Echoes/InfLichHammerWeaponName',
    fallbackZh: '终幕·噬轮',
    aliases: ['CodaMotovore', 'InfLichHammerWeapon', 'InfLichHammer'],
  },
  // Batch B (7)
  {
    key: 'Coda Bassocyst',
    vendor: 'coda',
    batch: 'B',
    dictKey: '/Lotus/Language/1999Echoes/1999InfShotgunWeaponName',
    fallbackZh: '终幕·低音爆囊',
    aliases: ['CodaBassocyst', '1999InfShotgunWeapon', '1999InfShotgun'],
  },
  {
    key: 'Coda Synapse',
    vendor: 'coda',
    batch: 'B',
    dictKey: '/Lotus/Language/1999Echoes/CodaSynapseName',
    fallbackZh: '终幕·突触生化枪',
    aliases: ['CodaSynapse'],
  },
  {
    key: 'Coda Tysis',
    vendor: 'coda',
    batch: 'B',
    dictKey: '/Lotus/Language/1999Echoes/CodaTysisName',
    fallbackZh: '终幕·啐沫者',
    aliases: ['CodaTysis'],
  },
  {
    key: 'Coda Caustacyst',
    vendor: 'coda',
    batch: 'B',
    dictKey: '/Lotus/Language/1999Echoes/CodaCaustacystName',
    fallbackZh: '终幕·灼蚀变体镰',
    aliases: ['CodaCaustacyst'],
  },
  {
    key: 'Coda Hirudo',
    vendor: 'coda',
    batch: 'B',
    dictKey: '/Lotus/Language/1999Echoes/CodaHirudoName',
    fallbackZh: '终幕·蚂蟥',
    aliases: ['CodaHirudo'],
  },
  {
    key: 'Coda Pathocyst',
    vendor: 'coda',
    batch: 'B',
    dictKey: '/Lotus/Language/1999Echoes/CodaPathocystName',
    fallbackZh: '终幕·病囊飞刃',
    aliases: ['CodaPathocyst'],
  },
  {
    key: 'Coda Bubonico',
    vendor: 'coda',
    batch: 'B',
    dictKey: '/Lotus/Language/Weapons/CodaBubonicoCannonName',
    fallbackZh: '终幕·横痃重炮',
    aliases: ['CodaBubonico', 'CodaBubonicoCannon'],
  },
]

export const ALL_CORE_VENDOR_WEAPONS: readonly VendorWeaponMeta[] = [
  ...TENET_VENDOR_WEAPONS,
  ...CODA_VENDOR_WEAPONS,
]

const ALL_KNOWN_VENDOR_WEAPONS: readonly VendorWeaponMeta[] =
  ALL_CORE_VENDOR_WEAPONS

function normalizeWeaponLookupToken(raw: string): string {
  const lastSegment = raw.includes('/') ? (raw.split('/').pop() ?? raw) : raw
  return lastSegment
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
}

const WEAPON_LOOKUP_BY_TOKEN = new Map<string, VendorWeaponMeta>()
const WEAPON_BY_CANONICAL_KEY = new Map<string, VendorWeaponMeta>()

for (const meta of ALL_KNOWN_VENDOR_WEAPONS) {
  WEAPON_BY_CANONICAL_KEY.set(meta.key, meta)
  const tokens = [
    meta.key,
    meta.fallbackZh,
    meta.dictKey,
    ...meta.aliases,
  ]
  for (const token of tokens) {
    const norm = normalizeWeaponLookupToken(token)
    if (norm) {
      WEAPON_LOOKUP_BY_TOKEN.set(norm, meta)
    }
  }
}

export function getVendorWeaponMeta(rawNameOrKey: string): VendorWeaponMeta | null {
  if (!rawNameOrKey) return null
  const direct = WEAPON_BY_CANONICAL_KEY.get(rawNameOrKey)
  if (direct) return direct
  return WEAPON_LOOKUP_BY_TOKEN.get(normalizeWeaponLookupToken(rawNameOrKey)) ?? null
}

/**
 * 将 API 原始武器名归一化为规范英文 Key（未命中静态表时返回清洗后的原始名称，避免丢条目）
 */
export function resolveCanonicalVendorWeaponKey(
  vendor: VendorId,
  rawName: string,
): string {
  const trimmed = rawName.trim()
  if (!trimmed) return ''
  const hit = getVendorWeaponMeta(trimmed)
  if (hit && hit.vendor === vendor) {
    return hit.key
  }
  if (hit) {
    return hit.key
  }
  return trimmed
}

/**
 * 解析商店武器官方简中译名：
 * 1. 优先命中运行时 dict.zh.json（按官方 /Lotus/Language/... 键名）；
 * 2. 若词典尚未就绪或未收录，回退至核准官方简中静态译名；
 * 3. 未知新武器允许传入 ExportWeapons 动态解析名兜底，最后回退原名。
 */
export function resolveVendorWeaponZhName(
  rawNameOrKey: string,
  zhDict?: ZhDictMap | null,
  dynamicResolvedNames?: Readonly<Record<string, string>> | null,
): string {
  const meta = getVendorWeaponMeta(rawNameOrKey)
  if (meta) {
    const fromDict = zhDict?.[meta.dictKey]?.trim()
    if (fromDict) return fromDict
    return meta.fallbackZh
  }
  const dyn = dynamicResolvedNames?.[rawNameOrKey]?.trim()
  if (dyn) return dyn
  return rawNameOrKey.trim()
}

/**
 * 剥离主卡武器行内与子栏标题重复的「信条· / 终幕·」前缀（图鉴弹窗仍保留完整官方名）
 */
export function stripVendorWeaponPrefix(zhName: string): string {
  return zhName.replace(/^(?:信条|终幕)[·・\s]+/, '').trim() || zhName
}

export function getCoreVendorWeaponKeys(vendor: VendorId): string[] {
  return (vendor === 'tenet' ? TENET_VENDOR_WEAPONS : CODA_VENDOR_WEAPONS).map(
    (item) => item.key,
  )
}

export function getCodaWeaponsByBatch(batch: CodaBatchId): VendorWeaponMeta[] {
  return CODA_VENDOR_WEAPONS.filter((item) => item.batch === batch)
}

/**
 * 根据四舍五入至 1 位小数的加成百分比，判定 4 档效价视觉层级（按实战 52.8% 一融满 60% 机制）
 */
export function classifyValenceTier(percent1dp: number): ValenceTier {
  const rounded = Math.round(percent1dp * 10) / 10
  if (rounded >= VALENCE_MAX_VALUE) return 'max'
  if (rounded >= VALENCE_HIGH_THRESHOLD) return 'high'
  if (rounded >= VALENCE_NORMAL_THRESHOLD) return 'normal'
  return 'low'
}

export function formatValencePercent(percent1dp: number): string {
  const rounded = Math.round(percent1dp * 10) / 10
  return `${rounded.toFixed(1)}%`
}

/**
 * 计算给定时刻所属的 4 天商店轮换窗口（startMs, expiryMs）
 */
export function getVendorCycleWindow(
  vendor: VendorId,
  nowMs: number,
): { startMs: number; expiryMs: number; cycleIndex: number } {
  const anchor =
    vendor === 'tenet'
      ? TENET_ROTATION_ANCHOR_START_MS
      : CODA_BATCH_A_ANCHOR_START_MS
  const cycleIndex = Math.floor((nowMs - anchor) / VENDOR_ROTATION_PERIOD_MS)
  const startMs = anchor + cycleIndex * VENDOR_ROTATION_PERIOD_MS
  return {
    startMs,
    expiryMs: startMs + VENDOR_ROTATION_PERIOD_MS,
    cycleIndex,
  }
}

/**
 * 按 4 天周期锚点推算指定时刻的终幕武器在售批次（A 或 B）
 */
export function getScheduledCodaBatch(nowMs: number): CodaBatchId {
  const { cycleIndex } = getVendorCycleWindow('coda', nowMs)
  return Math.abs(cycleIndex) % 2 === 0 ? 'A' : 'B'
}

/**
 * 动态识别当前终幕在售批次：
 * - 若实盘在售列表与 Batch A / B 存在明确交集，直接以实盘交集锚定，彻底防漂移；
 * - 否则按 4 天周期锚点推算。
 */
export function resolveActiveCodaBatch(
  liveWeaponKeys: readonly string[],
  nowMs: number,
): CodaBatchId {
  if (liveWeaponKeys.length > 0) {
    let hitA = 0
    let hitB = 0
    for (const key of liveWeaponKeys) {
      const meta = getVendorWeaponMeta(key)
      if (meta?.vendor !== 'coda') continue
      if (meta.batch === 'A') hitA += 1
      else if (meta.batch === 'B') hitB += 1
    }
    if (hitA > hitB) return 'A'
    if (hitB > hitA) return 'B'
  }
  return getScheduledCodaBatch(nowMs)
}
