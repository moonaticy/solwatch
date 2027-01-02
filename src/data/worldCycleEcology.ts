/**
 * M7.3a：三大开放世界（夜灵平野 / 奥布山谷 / 魔胎之境）周期限定生态情报数据模块
 *
 * 原则：
 * - 仅收录周期限定或强周期偏好的鱼类与保育动物，避免堆砌全天杂鱼稀释信息密度。
 * - 所有鱼类、鱼饵与保育动物名称均已对照国际服官方 dict.zh.json 核准，并保留 dictKey 供运行时动态解析优先命中。
 * - 结构清晰独立，便于后续版本更新或手动微调。
 */

import type { ZhDictMap } from '../services/api/staticCache'
import type { CycleTone, OpenWorldId } from '../services/parsers/types'
import { MS_PER_HOUR } from '../utils/time'

export type EcologyWorldId = Extract<OpenWorldId, 'cetus' | 'vallis' | 'cambion'>

export type EcologyCycleKey = 'day' | 'night' | 'warm' | 'cold' | 'fass' | 'vome'

export interface EcologyFishItem {
  id: string
  /** 国际服官方 dict.zh.json 键名（运行时优先查词典） */
  dictKey?: string
  /** 核准后的官方简中名称 */
  name: string
  /** 水域位置（湖泊 / 池塘 / 海洋 / 洞穴 / 地表） */
  habitat: string
  /** 专属鱼饵或残留物（可选，不填则无需专属鱼饵） */
  bait?: string
  /** 鱼饵 dict.zh.json 键名（可选） */
  baitDictKey?: string
}

export interface EcologyAnimalItem {
  id: string
  dictKey?: string
  name: string
  /** 出现时机或捕捉要点提示 */
  hint: string
}

export interface WorldCycleEcologyPhase {
  cycleKey: EcologyCycleKey
  cycleLabel: string
  nextCycleKey: EcologyCycleKey
  nextCycleLabel: string
  fish: readonly EcologyFishItem[]
  animals: readonly EcologyAnimalItem[]
  /** 无周期限定动物时的简短保育说明（如奥布山谷全周期可用回声诱饵呼叫） */
  animalNote?: string
}

export const WORLD_CYCLE_ECOLOGY: Record<
  EcologyWorldId,
  Partial<Record<EcologyCycleKey, WorldCycleEcologyPhase>>
> = {
  cetus: {
    night: {
      cycleKey: 'night',
      cycleLabel: '夜晚',
      nextCycleKey: 'day',
      nextCycleLabel: '白昼',
      fish: [
        {
          id: 'cetus-mortus',
          dictKey: '/Lotus/Language/Fish/DayUncommonFishB',
          name: '摩图斯肺鱼',
          habitat: '池塘',
        },
        {
          id: 'cetus-norg',
          dictKey: '/Lotus/Language/Fish/NightRareFishA',
          name: '诺格',
          habitat: '湖泊',
          bait: '诺格鱼饵',
          baitDictKey: '/Lotus/Language/Fish/NightRareFishBaitA',
        },
        {
          id: 'cetus-cuthol',
          dictKey: '/Lotus/Language/Fish/NightRareFishB',
          name: '克苏尔',
          habitat: '池塘',
          bait: '克苏尔鱼饵',
          baitDictKey: '/Lotus/Language/Fish/NightRareFishBaitB',
        },
        {
          id: 'cetus-glappid',
          dictKey: '/Lotus/Language/Fish/NightLegendaryFishA',
          name: '盖拉佩德',
          habitat: '海洋',
          bait: '盖拉佩德鱼饵',
          baitDictKey: '/Lotus/Language/Fish/NightLegendaryFishBait',
        },
      ],
      animals: [
        {
          id: 'cetus-vasca',
          dictKey: '/Lotus/Language/Pets/VampireKavatName',
          name: '噬血型库娃',
          hint: '夜晚专属 · 野外巡游 / 可感染库娃',
        },
      ],
    },
    day: {
      cycleKey: 'day',
      cycleLabel: '白昼',
      nextCycleKey: 'night',
      nextCycleLabel: '夜晚',
      fish: [
        {
          id: 'cetus-mawfish',
          dictKey: '/Lotus/Language/Fish/DayCommonFishA',
          name: '喉鱼',
          habitat: '湖泊',
        },
        {
          id: 'cetus-yogwun',
          dictKey: '/Lotus/Language/Fish/DayCommonFishC',
          name: '约格温',
          habitat: '池塘',
        },
        {
          id: 'cetus-khutkhut',
          dictKey: '/Lotus/Language/Fish/DayCommonFishB',
          name: '库特-库特',
          habitat: '池塘',
        },
        {
          id: 'cetus-tralok',
          dictKey: '/Lotus/Language/Fish/DayUncommonFishA',
          name: '塔洛',
          habitat: '海洋',
        },
      ],
      animals: [
        {
          id: 'cetus-kuaka',
          name: '库阿卡',
          hint: '白昼野外活跃',
        },
        {
          id: 'cetus-condroc',
          name: '秃鹰',
          hint: '白昼野外活跃',
        },
      ],
    },
  },

  vallis: {
    warm: {
      cycleKey: 'warm',
      cycleLabel: '温暖',
      nextCycleKey: 'cold',
      nextCycleLabel: '寒冷',
      fish: [
        {
          id: 'vallis-longwinder',
          dictKey: '/Lotus/Language/SolarisVenus/SolarisWarmRareFishA',
          name: '长型环绕者',
          habitat: '湖泊',
          bait: '长型环绕者鱼饵',
          baitDictKey: '/Lotus/Language/SolarisVenus/LakeContaminantTierB',
        },
        {
          id: 'vallis-charamote',
          dictKey: '/Lotus/Language/SolarisVenus/OrokinBothRareFishA',
          name: '重筑虾',
          habitat: '洞穴',
          bait: '重筑虾鱼饵',
          baitDictKey: '/Lotus/Language/SolarisVenus/CaveContaminantTierB',
        },
        {
          id: 'vallis-brickie',
          dictKey: '/Lotus/Language/SolarisVenus/CorpusWarmCommonFishB',
          name: '砖瓦匠',
          habitat: '池塘',
        },
        {
          id: 'vallis-eyeeye',
          dictKey: '/Lotus/Language/SolarisVenus/CorpusCoolUncommonFishA',
          name: '目—目',
          habitat: '池塘',
        },
        {
          id: 'vallis-kriller',
          dictKey: '/Lotus/Language/SolarisVenus/CorpusWarmUncommonFishA',
          name: '磷虾杀手',
          habitat: '湖泊',
        },
        {
          id: 'vallis-echowinder',
          dictKey: '/Lotus/Language/SolarisVenus/CorpusWarmCommonFishA',
          name: '回声环绕者',
          habitat: '湖泊',
        },
      ],
      animals: [],
      animalNote: '山谷保育动物全周期可用回声诱饵呼叫（不限冷暖）',
    },
    cold: {
      cycleKey: 'cold',
      cycleLabel: '寒冷',
      nextCycleKey: 'warm',
      nextCycleLabel: '温暖',
      fish: [
        {
          id: 'vallis-tromyzon',
          dictKey: '/Lotus/Language/SolarisVenus/OrokinCoolRareFishA',
          name: '多目鳗',
          habitat: '池塘',
          bait: '多目鳗鱼饵',
          baitDictKey: '/Lotus/Language/SolarisVenus/PondContaminantTierB',
        },
        {
          id: 'vallis-tink',
          dictKey: '/Lotus/Language/SolarisVenus/SolarisCoolCommonFishA',
          name: '修补机',
          habitat: '池塘',
        },
        {
          id: 'vallis-scrubber',
          dictKey: '/Lotus/Language/SolarisVenus/SolarisBothCommonFishA',
          name: '洗涤者',
          habitat: '洞穴',
        },
        {
          id: 'vallis-mirewinder',
          dictKey: '/Lotus/Language/SolarisVenus/CorpusBothUncommonFishA',
          name: '污泥环绕者',
          habitat: '洞穴',
        },
        {
          id: 'vallis-sapcaddy',
          dictKey: '/Lotus/Language/SolarisVenus/CorpusCoolCommonFishA',
          name: '液集者',
          habitat: '湖泊',
        },
        {
          id: 'vallis-recaster',
          dictKey: '/Lotus/Language/SolarisVenus/SolarisCoolUncommonFishA',
          name: '续播机',
          habitat: '池塘',
        },
      ],
      animals: [],
      animalNote: '山谷保育动物全周期可用回声诱饵呼叫（不限冷暖）',
    },
  },

  cambion: {
    fass: {
      cycleKey: 'fass',
      cycleLabel: 'Fass',
      nextCycleKey: 'vome',
      nextCycleLabel: 'Vome',
      fish: [
        {
          id: 'cambion-ostimyr',
          dictKey: '/Lotus/Language/InfestedMicroplanet/FishHybridUncommonA',
          name: '奥斯蒂剑鱼',
          habitat: '地表',
          bait: '“混乱”残留物',
          baitDictKey: '/Lotus/Language/Fish/DiemosInfestedFishBaitA',
        },
        {
          id: 'cambion-flagellocanth',
          dictKey: '/Lotus/Language/InfestedMicroplanet/FishInfestedRareA',
          name: '须腔棘鱼',
          habitat: '地表',
          bait: '处理过的“混乱”残留物',
          baitDictKey: '/Lotus/Language/Fish/DiemosInfestedFishBaitB',
        },
      ],
      animals: [
        {
          id: 'cambion-panzer',
          dictKey: '/Lotus/Language/InfestedMicroplanet/InfestedCritterRareName',
          name: '铁甲狐帕菲拉',
          hint: 'Fass 周期高发',
        },
        {
          id: 'cambion-sly',
          dictKey: '/Lotus/Language/InfestedMicroplanet/InfestedCritterCommonName',
          name: '狡黠狐帕菲拉',
          hint: 'Fass 周期活跃',
        },
        {
          id: 'cambion-pharaoh',
          dictKey: '/Lotus/Language/InfestedMicroplanet/InfestedPredatorUncommonName',
          name: '法老扑猎达赛',
          hint: 'Fass 周期高发',
        },
      ],
    },
    vome: {
      cycleKey: 'vome',
      cycleLabel: 'Vome',
      nextCycleKey: 'fass',
      nextCycleLabel: 'Fass',
      fish: [
        {
          id: 'cambion-glutinox',
          dictKey: '/Lotus/Language/InfestedMicroplanet/FishInfestedUncommonA',
          name: '狍鸮胶蛳',
          habitat: '地表',
          bait: '“混乱”残留物',
          baitDictKey: '/Lotus/Language/Fish/DiemosInfestedFishBaitA',
        },
        {
          id: 'cambion-aquapulmo',
          dictKey: '/Lotus/Language/InfestedMicroplanet/FishHybridRareA',
          name: '水肺',
          habitat: '地表',
          bait: '处理过的“混乱”残留物',
          baitDictKey: '/Lotus/Language/Fish/DiemosInfestedFishBaitB',
        },
        {
          id: 'cambion-lobotriscid',
          dictKey: '/Lotus/Language/InfestedMicroplanet/FishInfestedCommonE',
          name: '额叶鲤',
          habitat: '地表',
        },
        {
          id: 'cambion-myxostomata',
          dictKey: '/Lotus/Language/InfestedMicroplanet/FishOrokinLegendaryA',
          name: '独角米索鳎',
          habitat: '洞穴',
          bait: '处理过的“秩序”残留物',
          baitDictKey: '/Lotus/Language/Fish/DiemosOrokinFishBaitB',
        },
      ],
      animals: [
        {
          id: 'cambion-crescent',
          dictKey: '/Lotus/Language/InfestedMicroplanet/InfestedCritterUncommonName',
          name: '月刃狐帕菲拉',
          hint: 'Vome 周期高发',
        },
        {
          id: 'cambion-medjay',
          dictKey: '/Lotus/Language/InfestedMicroplanet/InfestedPredatorRareName',
          name: '守卫扑猎达赛',
          hint: 'Vome 周期高发',
        },
        {
          id: 'cambion-vizier',
          dictKey: '/Lotus/Language/InfestedMicroplanet/InfestedPredatorCommonName',
          name: '宰相扑猎达赛',
          hint: 'Vome 周期活跃',
        },
      ],
    },
  },
}

const STATE_LABEL_TO_CYCLE_KEY: Record<string, EcologyCycleKey> = {
  白昼: 'day',
  夜晚: 'night',
  温暖: 'warm',
  寒冷: 'cold',
  Fass: 'fass',
  Vome: 'vome',
}

export function isEcologyWorldId(id: OpenWorldId): id is EcologyWorldId {
  return id === 'cetus' || id === 'vallis' || id === 'cambion'
}

export function resolveCycleKeyFromStateLabel(
  stateLabel: string,
): EcologyCycleKey | null {
  return STATE_LABEL_TO_CYCLE_KEY[stateLabel] ?? null
}

export function getWorldCycleEcologyPhase(
  worldId: OpenWorldId,
  cycleKey: EcologyCycleKey | null,
): WorldCycleEcologyPhase | null {
  if (!isEcologyWorldId(worldId) || !cycleKey) return null
  return WORLD_CYCLE_ECOLOGY[worldId]?.[cycleKey] ?? null
}

export function resolveEcologyTerm(
  fallback: string,
  dictKey: string | undefined,
  zhDict: ZhDictMap | null,
): string {
  if (dictKey && zhDict?.[dictKey]) {
    return zhDict[dictKey].trim() || fallback
  }
  return fallback
}

// ==================== 双衍王境 5 情绪与双浮岛开放规则 ====================

export type DuviriMoodKey = 'joy' | 'anger' | 'envy' | 'sorrow' | 'fear'

export interface DuviriMoodInfo {
  key: DuviriMoodKey
  label: string
  englishLabel: string
  tone: CycleTone
  /** Kullervo 牢狱是否开放 */
  hasKullervoHold: boolean
  /** 言路书院是否开放 */
  hasArcharbor: boolean
  /** 奥罗龙与敌人核心元素倾向 */
  elementLabel: string
  /** 精简一句话特征说明 */
  summary: string
}

export const DUVIRI_MOOD_DURATION_MS = 2 * MS_PER_HOUR

/**
 * 双衍王境固定 5 情绪 10 小时循环（每段 2 小时）：
 * 喜悦 → 愤怒 → 嫉妒 → 悲伤 → 恐惧
 */
export const DUVIRI_MOOD_CYCLE: readonly DuviriMoodInfo[] = [
  {
    key: 'joy',
    label: '喜悦',
    englishLabel: 'Joy',
    tone: 'gold',
    hasKullervoHold: false,
    hasArcharbor: true,
    elementLabel: '虚空',
    summary: '虚空能量倾向，奥罗龙释放虚空光束；言路书院开放。',
  },
  {
    key: 'anger',
    label: '愤怒',
    englishLabel: 'Anger',
    tone: 'crimson',
    hasKullervoHold: true,
    hasArcharbor: false,
    elementLabel: '火焰',
    summary: '火焰元素倾向，敌人攻势更猛、奥罗龙喷吐烈焰；Kullervo 牢狱开放。',
  },
  {
    key: 'envy',
    label: '嫉妒',
    englishLabel: 'Envy',
    tone: 'emerald',
    hasKullervoHold: false,
    hasArcharbor: true,
    elementLabel: '毒素',
    summary: '毒素元素倾向，奥罗龙施放剧毒吐息；言路书院开放。',
  },
  {
    key: 'sorrow',
    label: '悲伤',
    englishLabel: 'Sorrow',
    tone: 'steel',
    hasKullervoHold: true,
    hasArcharbor: true,
    elementLabel: '冰冻',
    summary: '冰冻元素倾向，奥罗龙释放寒霜风暴；双浮岛同时开放。',
  },
  {
    key: 'fear',
    label: '恐惧',
    englishLabel: 'Fear',
    tone: 'violet',
    hasKullervoHold: true,
    hasArcharbor: false,
    elementLabel: '电击',
    summary: '电击元素倾向，奥罗龙释放雷电震击；Kullervo 牢狱开放。',
  },
]

export function getDuviriMoodByLabel(label: string): DuviriMoodInfo | null {
  return DUVIRI_MOOD_CYCLE.find((m) => m.label === label) ?? null
}

export function getNextDuviriMood(current: DuviriMoodInfo): DuviriMoodInfo {
  const idx = DUVIRI_MOOD_CYCLE.findIndex((m) => m.key === current.key)
  const nextIdx = idx >= 0 ? (idx + 1) % DUVIRI_MOOD_CYCLE.length : 0
  return DUVIRI_MOOD_CYCLE[nextIdx]
}

export interface DuviriMoodScheduleEntry {
  mood: DuviriMoodInfo
  stepsAhead: number
  isCurrent: boolean
  isNext: boolean
  startMs: number | null
  endMs: number | null
}

/**
 * 结合当前实盘情绪与到期时间戳，按 5 情绪 10 小时固定循环推算每种情绪的当前 / 下次起止时刻。
 */
export function buildDuviriMoodSchedule(
  currentMoodLabel: string,
  currentExpiryMs: number | null,
): DuviriMoodScheduleEntry[] {
  const currentIdx = DUVIRI_MOOD_CYCLE.findIndex(
    (m) => m.label === currentMoodLabel,
  )
  const safeCurrentIdx = currentIdx >= 0 ? currentIdx : 0

  return DUVIRI_MOOD_CYCLE.map((mood, idx) => {
    const stepsAhead =
      (idx - safeCurrentIdx + DUVIRI_MOOD_CYCLE.length) %
      DUVIRI_MOOD_CYCLE.length
    const startMs =
      currentExpiryMs !== null
        ? currentExpiryMs + (stepsAhead - 1) * DUVIRI_MOOD_DURATION_MS
        : null
    const endMs =
      currentExpiryMs !== null
        ? currentExpiryMs + stepsAhead * DUVIRI_MOOD_DURATION_MS
        : null

    return {
      mood,
      stepsAhead,
      isCurrent: stepsAhead === 0,
      isNext: stepsAhead === 1,
      startMs,
      endMs,
    }
  })
}
