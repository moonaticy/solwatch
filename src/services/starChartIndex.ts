/**
 * 动态星图“星球 → 节点”二级联动索引与任务类型内部稳定 Key 归一化服务（M4.5）
 *
 * 设计约束：
 * 1. 100% 动态提取自 M1/M2 已单次缓存的 ExportRegions.json 与 dicts/zh.json，严禁手工硬编码节点列表。
 * 2. 涵盖全部常规星图（SolNode*、火星 SettlementNode*、黑暗地带 ClanNode*、扎里曼号、解剖圣所、1999 霍瓦尼亚、TauNode* 等）
 *    以及虚空风暴比邻星区域（CrewBattleNode*）。
 * 3. 自动剔除中继站（HUB）、星际接合点（Junction）、武形秘仪（PvpNode）、氏族道场（Dojo）、
 *    历史活动残留节点（EventNode）与自由探索漫游图，确保下拉列表干净准确。
 * 4. 界面统一展示官方简体中文，底层匹配统一使用稳定内部 Key（planetKey / nodeKey / MissionTypeKey）。
 */

import { getFallbackExportRegions } from '../data/starChartFallback'
import {
  PLANET_MAP,
  RELAY_NODE_MAP,
  isInternalNodePlaceholder,
  lookupFallbackNodeName,
  stripLotusPath,
  translateMissionType,
  translatePlanet,
} from '../i18n/zh-CN'
import {
  getExportRegionsCached,
  getStoredExportRegions,
  getZhDictCached,
  type ExportRegionNode,
  type ExportRegionsMap,
  type ZhDictMap,
} from './api/staticCache'

export type MissionTypeKey =
  | 'MT_CAPTURE'
  | 'MT_EXTERMINATION'
  | 'MT_VOID_CASCADE'
  | 'MT_ARTIFACT'
  | 'MT_SURVIVAL'
  | 'MT_DEFENSE'
  | 'MT_CORRUPTION'
  | 'MT_ARMAGEDDON'
  | 'MT_ALCHEMY'
  | 'MT_MOBILE_DEFENSE'
  | 'MT_RESCUE'
  | 'MT_SABOTAGE'
  | 'MT_INTEL'
  | 'MT_TERRITORY'
  | 'MT_EXCAVATE'
  | 'MT_HIVE'
  | 'MT_RETRIEVAL'
  | 'MT_EVACUATION'
  | 'MT_PURIFY'
  | 'MT_ASSAULT'
  | 'MT_SHRINE_DEFENSE'
  | 'MT_ASCENSION'
  | 'MT_ENDLESS_CAPTURE'
  | 'MT_SKIRMISH'
  | 'MT_VOLATILE'
  | 'MT_ORPHIX'
  | 'MT_ASSASSINATION'
  | 'MT_ARENA'

export interface MissionTypeDefinition {
  key: MissionTypeKey
  label: string
  /** 是否在虚空裂缝 / 虚空风暴中常见或可选 */
  fissureAvailable: boolean
  /** 是否在整点仲裁任务池中可选 */
  arbitrationAvailable: boolean
  /** 内部代码、英文名、词典路径后缀及中文译名变体别名 */
  aliases: readonly string[]
}

export const MISSION_TYPE_DEFINITIONS: readonly MissionTypeDefinition[] = [
  {
    key: 'MT_CAPTURE',
    label: '捕获',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: ['MT_CAPTURE', 'Capture', 'MissionName_Capture', '捕获'],
  },
  {
    key: 'MT_EXTERMINATION',
    label: '歼灭',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_EXTERMINATION',
      'MT_ENDLESS_EXTERMINATION',
      'Exterminate',
      'Extermination',
      'Crossfire Exterminate',
      'Crossfire',
      'MissionName_Extermination',
      '歼灭',
      '多方交战歼灭',
      '多方交战',
    ],
  },
  {
    key: 'MT_VOID_CASCADE',
    label: '虚空级联',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_VOID_CASCADE',
      'Void Cascade',
      'VoidCascade',
      'MissionName_VoidCascade',
      '虚空级联',
    ],
  },
  {
    key: 'MT_ARTIFACT',
    label: '中断',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_ARTIFACT',
      'Disruption',
      'Artifact',
      'MissionName_Artifact',
      'MissionName_Disruption',
      '中断',
    ],
  },
  {
    key: 'MT_SURVIVAL',
    label: '生存',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_SURVIVAL',
      'Survival',
      'Conjunction Survival',
      'MissionName_Survival',
      '生存',
      '联结生存',
      '地狱净化',
    ],
  },
  {
    key: 'MT_DEFENSE',
    label: '防御',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_DEFENSE',
      'Defense',
      'Mirror Defense',
      'Stage Defense',
      'MissionName_Defense',
      'MissionName_MirrorDefense',
      '防御',
      '镜像防御',
      '舞台防御',
    ],
  },
  {
    key: 'MT_CORRUPTION',
    label: '虚空洪流',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_CORRUPTION',
      'Void Flood',
      'VoidFlood',
      'Corruption',
      'MissionName_Corruption',
      'MissionName_VoidFlood',
      '虚空洪流',
    ],
  },
  {
    key: 'MT_ARMAGEDDON',
    label: '虚空覆涌',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_ARMAGEDDON',
      'Void Armageddon',
      'VoidArmageddon',
      'Armageddon',
      'MissionName_Armageddon',
      'MissionName_VoidArmageddon',
      '虚空覆涌',
    ],
  },
  {
    key: 'MT_ALCHEMY',
    label: '元素转换',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_ALCHEMY',
      'Alchemy',
      'MissionName_Alchemy',
      '元素转换',
      '炼金',
    ],
  },
  {
    key: 'MT_TERRITORY',
    label: '拦截',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_TERRITORY',
      'Interception',
      'Territory',
      'MissionName_Territory',
      'MissionName_Interception',
      '拦截',
    ],
  },
  {
    key: 'MT_EXCAVATE',
    label: '挖掘',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_EXCAVATE',
      'Excavation',
      'Excavate',
      'MissionName_Excavate',
      'MissionName_Excavation',
      '挖掘',
    ],
  },
  {
    key: 'MT_MOBILE_DEFENSE',
    label: '移动防御',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_MOBILE_DEFENSE',
      'Mobile Defense',
      'MobileDefense',
      'MissionName_MobileDefense',
      '移动防御',
    ],
  },
  {
    key: 'MT_RESCUE',
    label: '救援',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: ['MT_RESCUE', 'Rescue', 'MissionName_Rescue', '救援'],
  },
  {
    key: 'MT_SABOTAGE',
    label: '破坏',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_SABOTAGE',
      'Sabotage',
      'Reactor Sabotage',
      'Void Sabotage',
      'MissionName_Sabotage',
      '破坏',
      '虚空破坏',
    ],
  },
  {
    key: 'MT_INTEL',
    label: '间谍',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_INTEL',
      'MT_SPY',
      'Spy',
      'Intel',
      'MissionName_Spy',
      'MissionName_Intel',
      '间谍',
    ],
  },
  {
    key: 'MT_HIVE',
    label: '清巢',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_HIVE',
      'Hive',
      'Hive Sabotage',
      'MissionName_Hive',
      '清巢',
      '清巢破坏',
      '异融者清巢',
    ],
  },
  {
    key: 'MT_RETRIEVAL',
    label: '劫持',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_RETRIEVAL',
      'Hijack',
      'Retrieval',
      'MissionName_Retrieval',
      'MissionName_Hijack',
      '劫持',
    ],
  },
  {
    key: 'MT_EVACUATION',
    label: '叛逃',
    fissureAvailable: false,
    arbitrationAvailable: true,
    aliases: [
      'MT_EVACUATION',
      'Defection',
      'Evacuation',
      'MissionName_Evacuation',
      'MissionName_Defection',
      '叛逃',
      '撤离',
    ],
  },
  {
    key: 'MT_PURIFY',
    label: 'Infested 资源回收',
    fissureAvailable: false,
    arbitrationAvailable: true,
    aliases: [
      'MT_PURIFY',
      'Infested Salvage',
      'Salvage',
      'Purify',
      'MissionName_Purify',
      'Infested 资源回收',
      '异融者资源回收',
      '资源回收',
      '异融者净化',
    ],
  },
  {
    key: 'MT_ASSAULT',
    label: '强袭',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: ['MT_ASSAULT', 'Assault', 'MissionName_Assault', '强袭'],
  },
  {
    key: 'MT_SHRINE_DEFENSE',
    label: '祭坛防御',
    fissureAvailable: true,
    arbitrationAvailable: true,
    aliases: [
      'MT_SHRINE_DEFENSE',
      'MT_OFFERING',
      'Shrine Defense',
      'ShrineDefense',
      'Offering',
      'MissionName_ShrineDefense',
      'MissionName_Offering',
      '祭坛防御',
      '神龛防御',
    ],
  },
  {
    key: 'MT_ASCENSION',
    label: '扬升',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: ['MT_ASCENSION', 'Ascension', 'MissionName_Ascension', '扬升', '飞升'],
  },
  {
    key: 'MT_ENDLESS_CAPTURE',
    label: '传承种收割',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_ENDLESS_CAPTURE',
      'MT_LEGACYTE_HARVEST',
      'Legacyte Harvest',
      'Endless Capture',
      'MissionName_EndlessCapture',
      'MissionName_LegacyteHarvest',
      '传承种收割',
      '无尽捕获',
    ],
  },
  {
    key: 'MT_SKIRMISH',
    label: '前哨战',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: [
      'MT_SKIRMISH',
      'MT_RAILJACK',
      'MT_CREWBATTLE',
      'Skirmish',
      'CrewBattle',
      'MissionName_Skirmish',
      'MissionName_CrewBattle',
      '前哨战',
      '遭遇战',
    ],
  },
  {
    key: 'MT_VOLATILE',
    label: '爆发',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: ['MT_VOLATILE', 'Volatile', 'MissionName_Volatile', '爆发', '动荡'],
  },
  {
    key: 'MT_ORPHIX',
    label: '奥菲斯',
    fissureAvailable: true,
    arbitrationAvailable: false,
    aliases: ['MT_ORPHIX', 'Orphix', 'MissionName_Orphix', '奥菲斯'],
  },
  {
    key: 'MT_ASSASSINATION',
    label: '刺杀',
    fissureAvailable: false,
    arbitrationAvailable: false,
    aliases: [
      'MT_ASSASSINATION',
      'Assassination',
      'MissionName_Assassination',
      '刺杀',
    ],
  },
  {
    key: 'MT_ARENA',
    label: '竞技场',
    fissureAvailable: false,
    arbitrationAvailable: false,
    aliases: [
      'MT_ARENA',
      'Arena',
      'Rathuum',
      'The Index',
      'MissionName_Arena',
      '竞技场',
      '指数之场',
    ],
  },
]

const MISSION_DEF_BY_KEY = new Map<MissionTypeKey, MissionTypeDefinition>(
  MISSION_TYPE_DEFINITIONS.map((def) => [def.key, def]),
)

const MISSION_ALIAS_LOOKUP = new Map<string, MissionTypeKey>()
for (const def of MISSION_TYPE_DEFINITIONS) {
  MISSION_ALIAS_LOOKUP.set(def.key.toLowerCase(), def.key)
  MISSION_ALIAS_LOOKUP.set(def.label.toLowerCase(), def.key)
  for (const alias of def.aliases) {
    MISSION_ALIAS_LOOKUP.set(alias.trim().toLowerCase(), def.key)
  }
}

export const FISSURE_MISSION_OPTIONS: readonly MissionTypeDefinition[] =
  MISSION_TYPE_DEFINITIONS.filter((def) => def.fissureAvailable)

export const ARBITRATION_MISSION_OPTIONS: readonly MissionTypeDefinition[] =
  MISSION_TYPE_DEFINITIONS.filter((def) => def.arbitrationAvailable)

export function isValidMissionTypeKey(val: unknown): val is MissionTypeKey {
  return typeof val === 'string' && MISSION_DEF_BY_KEY.has(val as MissionTypeKey)
}

export function getMissionTypeLabel(key: MissionTypeKey): string {
  return MISSION_DEF_BY_KEY.get(key)?.label ?? key
}

/**
 * 将官方枚举、ExportRegions 词条路径（/Lotus/.../MissionName_*）或简中任务译名
 * 统一归一化为稳定的 MissionTypeKey，消除词典微差导致的漏报。
 */
export function resolveMissionTypeKey(
  rawOrTranslated: string | undefined | null,
  rawMissionPath?: string | undefined | null,
): MissionTypeKey | null {
  const candidates = [rawOrTranslated, rawMissionPath]

  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue
    const trimmed = raw.trim()
    if (!trimmed) continue

    const direct = MISSION_ALIAS_LOOKUP.get(trimmed.toLowerCase())
    if (direct) return direct

    // 提取 /Lotus/Language/.../MissionName_Capture 末尾片段继续匹配
    const lastSeg = trimmed.split('/').pop()
    if (lastSeg) {
      const bySeg = MISSION_ALIAS_LOOKUP.get(lastSeg.toLowerCase())
      if (bySeg) return bySeg

      const stripped = lastSeg.replace(/^MissionName_/i, '').toLowerCase()
      const byStripped = MISSION_ALIAS_LOOKUP.get(stripped)
      if (byStripped) return byStripped
    }
  }

  // 复合中文名称语义回退（例如特殊词缀变体）
  if (rawOrTranslated && typeof rawOrTranslated === 'string') {
    const text = rawOrTranslated.trim()
    if (text.includes('虚空级联')) return 'MT_VOID_CASCADE'
    if (text.includes('虚空洪流')) return 'MT_CORRUPTION'
    if (text.includes('虚空覆涌')) return 'MT_ARMAGEDDON'
    if (text.includes('元素转换') || text.includes('炼金')) return 'MT_ALCHEMY'
    if (text.includes('传承种')) return 'MT_ENDLESS_CAPTURE'
    if (text.includes('祭坛防御') || text.includes('神龛防御')) {
      return 'MT_SHRINE_DEFENSE'
    }
    if (text.includes('移动防御')) return 'MT_MOBILE_DEFENSE'
    if (text.includes('防御')) return 'MT_DEFENSE'
    if (text.includes('生存')) return 'MT_SURVIVAL'
    if (text.includes('中断')) return 'MT_ARTIFACT'
    if (text.includes('拦截')) return 'MT_TERRITORY'
    if (text.includes('挖掘')) return 'MT_EXCAVATE'
    if (text.includes('捕获')) return 'MT_CAPTURE'
    if (text.includes('歼灭')) return 'MT_EXTERMINATION'
    if (text.includes('救援')) return 'MT_RESCUE'
    if (text.includes('清巢')) return 'MT_HIVE'
    if (text.includes('破坏')) return 'MT_SABOTAGE'
    if (text.includes('间谍')) return 'MT_INTEL'
    if (text.includes('劫持')) return 'MT_RETRIEVAL'
    if (text.includes('叛逃')) return 'MT_EVACUATION'
    if (text.includes('资源回收')) return 'MT_PURIFY'
    if (text.includes('前哨战') || text.includes('遭遇战')) return 'MT_SKIRMISH'
    if (text.includes('奥菲斯')) return 'MT_ORPHIX'
    if (text.includes('爆发')) return 'MT_VOLATILE'
    if (text.includes('扬升')) return 'MT_ASCENSION'
    if (text.includes('强袭')) return 'MT_ASSAULT'
    if (text.includes('刺杀')) return 'MT_ASSASSINATION'
  }

  return null
}

// ==================== 星球与节点稳定索引构建 ====================

interface CanonicalPlanetMeta {
  planetKey: string
  zhName: string
  order: number
  isProxima: boolean
  aliases: readonly string[]
}

const CANONICAL_PLANETS: readonly CanonicalPlanetMeta[] = [
  { planetKey: 'Mercury', zhName: '水星', order: 1, isProxima: false, aliases: ['Mercury', '水星'] },
  { planetKey: 'Venus', zhName: '金星', order: 2, isProxima: false, aliases: ['Venus', '金星'] },
  { planetKey: 'Earth', zhName: '地球', order: 3, isProxima: false, aliases: ['Earth', '地球'] },
  { planetKey: 'Lua', zhName: '月球', order: 4, isProxima: false, aliases: ['Lua', 'Moon', '月球'] },
  { planetKey: 'Mars', zhName: '火星', order: 5, isProxima: false, aliases: ['Mars', '火星'] },
  { planetKey: 'Phobos', zhName: '火卫一', order: 6, isProxima: false, aliases: ['Phobos', '火卫一'] },
  {
    planetKey: 'Deimos',
    zhName: '火卫二',
    order: 7,
    isProxima: false,
    aliases: ['Deimos', 'SolarMapDeimosName', 'Solar Map Deimos Name', '火卫二'],
  },
  { planetKey: 'Ceres', zhName: '谷神星', order: 8, isProxima: false, aliases: ['Ceres', '谷神星'] },
  { planetKey: 'Jupiter', zhName: '木星', order: 9, isProxima: false, aliases: ['Jupiter', '木星'] },
  { planetKey: 'Europa', zhName: '欧罗巴', order: 10, isProxima: false, aliases: ['Europa', '欧罗巴'] },
  { planetKey: 'Saturn', zhName: '土星', order: 11, isProxima: false, aliases: ['Saturn', '土星'] },
  { planetKey: 'Uranus', zhName: '天王星', order: 12, isProxima: false, aliases: ['Uranus', '天王星'] },
  { planetKey: 'Neptune', zhName: '海王星', order: 13, isProxima: false, aliases: ['Neptune', '海王星'] },
  { planetKey: 'Pluto', zhName: '冥王星', order: 14, isProxima: false, aliases: ['Pluto', '冥王星'] },
  { planetKey: 'Eris', zhName: '阋神星', order: 15, isProxima: false, aliases: ['Eris', '阋神星'] },
  { planetKey: 'Sedna', zhName: '赛德娜', order: 16, isProxima: false, aliases: ['Sedna', '赛德娜'] },
  { planetKey: 'Void', zhName: '虚空', order: 17, isProxima: false, aliases: ['Void', '虚空'] },
  {
    planetKey: 'KuvaFortress',
    zhName: '赤毒要塞',
    order: 18,
    isProxima: false,
    aliases: ['Kuva Fortress', 'KuvaFortress', 'Fortress', '赤毒要塞'],
  },
  {
    planetKey: 'Zariman',
    zhName: '扎里曼',
    order: 19,
    isProxima: false,
    aliases: ['Zariman', 'ZarimanRegionName', 'Zariman Region Name', '扎里曼号', '扎里曼'],
  },
  {
    planetKey: 'Hollvania',
    zhName: '霍瓦尼亚（1999）',
    order: 20,
    isProxima: false,
    aliases: ['Höllvania', 'Hollvania', '1999MapName', '1999Map Name', '霍瓦尼亚', '霍瓦尼亚（1999）'],
  },
  {
    planetKey: 'TauRegion',
    zhName: 'Tau 星域',
    order: 21,
    isProxima: false,
    aliases: ['TauRegion', 'Tau Region', 'Tau', 'Tau 星域'],
  },
  {
    planetKey: 'Fornax',
    zhName: '熔城',
    order: 21.1,
    isProxima: false,
    aliases: ['Fornax', '熔城'],
  },
  {
    planetKey: 'Perita',
    zhName: '佩里塔',
    order: 21.2,
    isProxima: false,
    aliases: ['Perita', '佩里塔'],
  },
  {
    planetKey: 'Duviri',
    zhName: '双衍王境',
    order: 22,
    isProxima: false,
    aliases: ['Duviri', '双衍王境'],
  },
  {
    planetKey: 'RelayStationSanctuary',
    zhName: '圣殿（中继站）',
    order: 23,
    isProxima: false,
    aliases: ['RelayStationSanctuary', 'Relay Station Sanctuary', '圣殿（中继站）', '圣殿'],
  },
  // 九重天比邻星区域（VoidStorms）
  {
    planetKey: 'EarthProxima',
    zhName: '地球比邻星',
    order: 101,
    isProxima: true,
    aliases: ['Earth Proxima', 'EarthProxima', 'Earth_SPACE', '地球比邻星'],
  },
  {
    planetKey: 'VenusProxima',
    zhName: '金星比邻星',
    order: 102,
    isProxima: true,
    aliases: ['Venus Proxima', 'VenusProxima', 'Venus_SPACE', '金星比邻星'],
  },
  {
    planetKey: 'SaturnProxima',
    zhName: '土星比邻星',
    order: 103,
    isProxima: true,
    aliases: ['Saturn Proxima', 'SaturnProxima', 'Saturn_SPACE', '土星比邻星'],
  },
  {
    planetKey: 'UranusProxima',
    zhName: '天王星比邻星',
    order: 104,
    isProxima: true,
    aliases: ['Uranus Proxima', 'UranusProxima', 'Uranus_SPACE', '天王星比邻星'],
  },
  {
    planetKey: 'NeptuneProxima',
    zhName: '海王星比邻星',
    order: 105,
    isProxima: true,
    aliases: ['Neptune Proxima', 'NeptuneProxima', 'Neptune_SPACE', '海王星比邻星'],
  },
  {
    planetKey: 'PlutoProxima',
    zhName: '冥王星比邻星',
    order: 106,
    isProxima: true,
    aliases: ['Pluto Proxima', 'PlutoProxima', 'Pluto_SPACE', '冥王星比邻星'],
  },
  {
    planetKey: 'VeilProxima',
    zhName: '面纱比邻星',
    order: 107,
    isProxima: true,
    aliases: [
      'Veil Proxima',
      'VeilProxima',
      'Veil',
      'DeepSpace_SPACE',
      'Deep Space_SPACE',
      '面纱比邻星',
      '面纱',
    ],
  },
]

const PLANET_META_BY_KEY = new Map<string, CanonicalPlanetMeta>(
  CANONICAL_PLANETS.map((p) => [p.planetKey, p]),
)

const PLANET_ALIAS_LOOKUP = new Map<string, CanonicalPlanetMeta>()
for (const meta of CANONICAL_PLANETS) {
  PLANET_ALIAS_LOOKUP.set(meta.planetKey.toLowerCase(), meta)
  PLANET_ALIAS_LOOKUP.set(meta.zhName.toLowerCase(), meta)
  for (const alias of meta.aliases) {
    PLANET_ALIAS_LOOKUP.set(alias.toLowerCase(), meta)
  }
}

export function getCanonicalPlanetLabel(planetKey: string): string {
  const direct = PLANET_META_BY_KEY.get(planetKey)
  if (direct) return direct.zhName
  const seg = stripLotusPath(planetKey)
  const spaced = seg.replace(/([a-z])([A-Z])/g, '$1 $2')
  const byAlias =
    PLANET_ALIAS_LOOKUP.get(planetKey.trim().toLowerCase()) ??
    PLANET_ALIAS_LOOKUP.get(seg.toLowerCase()) ??
    PLANET_ALIAS_LOOKUP.get(spaced.toLowerCase())
  if (byAlias) return byAlias.zhName
  return PLANET_MAP[seg] ?? PLANET_MAP[spaced] ?? spaced
}

/**
 * 兜底清洗任意星球/节点展示名，确保 UI 与摘要中绝不出现 /Lotus/Language/... 原始路径
 */
export function formatLocationFallbackLabel(rawOrKey: string): string {
  const trimmed = rawOrKey.trim()
  if (!trimmed) return ''
  const mappedFallback = lookupFallbackNodeName(trimmed, trimmed)
  if (mappedFallback) return mappedFallback
  const seg = trimmed.includes('/') ? stripLotusPath(trimmed) : trimmed
  const crewMatch = seg.match(/^(?:[A-Za-z_]*?)Crew\s*Battle\s*Node\s*0*(\d+)$/i)
  if (crewMatch) {
    return `风暴航点 ${crewMatch[1]}`
  }
  if (trimmed.includes('/')) {
    return seg.replace(/([a-z])([A-Z])/g, '$1 $2') || trimmed
  }
  return trimmed
}

export function resolvePlanetMeta(
  rawSystemName: string | undefined | null,
  translatedPlanetName: string,
  isCrewBattleNode: boolean,
  systemIndex?: number,
): {
  planetKey: string
  planetName: string
  order: number
  isProxima: boolean
} {
  // 若是九重天节点且系统名返回“面纱”等短名，优先对齐到对应比邻星
  if (isCrewBattleNode) {
    const proximaCandidate = `${translatedPlanetName.replace(/比邻星域?$/, '')}比邻星`
    const hitProxima = PLANET_ALIAS_LOOKUP.get(proximaCandidate.toLowerCase())
    if (hitProxima) {
      return {
        planetKey: hitProxima.planetKey,
        planetName: hitProxima.zhName,
        order: hitProxima.order,
        isProxima: true,
      }
    }
  }

  const byTranslated = PLANET_ALIAS_LOOKUP.get(translatedPlanetName.trim().toLowerCase())
  if (byTranslated) {
    return {
      planetKey: byTranslated.planetKey,
      planetName: byTranslated.zhName,
      order: byTranslated.order,
      isProxima: byTranslated.isProxima || isCrewBattleNode,
    }
  }

  if (rawSystemName) {
    const rawSeg = stripLotusPath(rawSystemName)
    const rawSpaced = rawSeg.replace(/([a-z])([A-Z])/g, '$1 $2')
    const byRaw =
      PLANET_ALIAS_LOOKUP.get(rawSystemName.trim().toLowerCase()) ??
      PLANET_ALIAS_LOOKUP.get(rawSeg.toLowerCase()) ??
      PLANET_ALIAS_LOOKUP.get(rawSpaced.toLowerCase())
    if (byRaw) {
      return {
        planetKey: byRaw.planetKey,
        planetName: byRaw.zhName,
        order: byRaw.order,
        isProxima: byRaw.isProxima || isCrewBattleNode,
      }
    }
  }

  const isProxima =
    isCrewBattleNode ||
    /proxima/i.test(rawSystemName ?? '') ||
    translatedPlanetName.includes('比邻星')

  const fallbackKey = rawSystemName?.trim()
    ? stripLotusPath(rawSystemName)
    : stripLotusPath(translatedPlanetName)
  const fallbackName = formatLocationFallbackLabel(
    translatedPlanetName.trim() || fallbackKey,
  )
  return {
    planetKey: fallbackKey,
    planetName: fallbackName,
    order: (isProxima ? 150 : 50) + (typeof systemIndex === 'number' ? systemIndex : 0),
    isProxima,
  }
}

export interface StarChartNodeOption {
  /** 稳定节点内部主键，例如 SolNode26 / SettlementNode1 / CrewBattleNode501 */
  nodeKey: string
  /** 节点官方简中名称（或英文节点原名，例如 Mantle） */
  nodeName: string
  /** 所属星球稳定 Key，例如 Earth / EarthProxima */
  planetKey: string
  /** 所属星球官方简中名称，例如 地球 / 地球比邻星 */
  planetName: string
  /** 默认任务类型稳定枚举（若可识别） */
  defaultMissionKey: MissionTypeKey | null
  /** 默认任务类型简中名称，例如 捕获 */
  defaultMissionName: string
  /** 下拉展示文本，例如 Mantle（捕获） */
  displayLabel: string
  /** 供前端快速检索的拼接小写文本（含中文名、默认任务名与节点代码） */
  searchTokens: string
  isProxima: boolean
}

export interface StarChartPlanetOption {
  /** 稳定星球内部 Key，例如 Earth / Zariman / VeilProxima */
  planetKey: string
  /** 星球官方简中名称 */
  planetName: string
  order: number
  isProxima: boolean
  nodes: readonly StarChartNodeOption[]
}

export interface StarChartIndex {
  planets: readonly StarChartPlanetOption[]
  regularPlanets: readonly StarChartPlanetOption[]
  proximaPlanets: readonly StarChartPlanetOption[]
  planetByKey: ReadonlyMap<string, StarChartPlanetOption>
  nodeByKey: ReadonlyMap<string, StarChartNodeOption>
  totalNodes: number
  /** 当前索引是否已经融合了 zh.json 简中词典（false 时 UI/Hook 会在词典到达后自动刷新） */
  hasZhDict: boolean
}

export const EMPTY_STAR_CHART_INDEX: StarChartIndex = {
  planets: [],
  regularPlanets: [],
  proximaPlanets: [],
  planetByKey: new Map(),
  nodeByKey: new Map(),
  totalNodes: 0,
  hasZhDict: false,
}

const VALID_PLAYABLE_NODE_KEY_REGEX =
  /^(SolNode|SettlementNode|CrewBattleNode|TauNode|ClanNode)\d+$/

function isNonPlayableNode(
  nodeKey: string,
  region: ExportRegionNode,
  nodeName: string,
  missionNameZh: string,
  isCrewBattleNode: boolean,
): boolean {
  if (!VALID_PLAYABLE_NODE_KEY_REGEX.test(nodeKey)) return true
  if (nodeKey in RELAY_NODE_MAP) return true

  const rawNamePath = region.name ?? ''
  const rawMissionPath = region.missionName ?? ''

  // 剔除中继站、城镇大厅、接合点、道场与九重天自由飞行节点
  if (
    /Junction|SolarRail|Hub|Dojo|FreeFlight/i.test(rawNamePath) ||
    /Junction|Hub|FreeFlight/i.test(rawMissionPath)
  ) {
    return true
  }

  if (
    nodeName.includes('接合点') ||
    nodeName.includes('中继站') ||
    nodeName === '自由飞行' ||
    nodeName === '自由航行' ||
    nodeName.toLowerCase() === 'free flight'
  ) {
    return true
  }

  // 常规星图节点必须具备有效任务类型，且排除开放世界自由漫游节点（裂缝/仲裁不会在自由漫游节点刷出）
  if (!isCrewBattleNode) {
    if (!region.missionName) return true
    if (
      missionNameZh === '未知任务' ||
      missionNameZh === '中继站' ||
      missionNameZh === '自由探索' ||
      /Landscape|FreeRoam/i.test(rawMissionPath)
    ) {
      return true
    }
  }

  return false
}

let lastRegionsRef: ExportRegionsMap | null = null
let lastDictRef: ZhDictMap | null = null
let lastBuiltIndex: StarChartIndex = EMPTY_STAR_CHART_INDEX
let lastLowerDictRef: ZhDictMap | null = null
let lastLowerDictMap: Map<string, string> | null = null

function getLowerDictMap(zhDict: ZhDictMap | null): Map<string, string> | null {
  if (!zhDict) return null
  if (zhDict === lastLowerDictRef && lastLowerDictMap) {
    return lastLowerDictMap
  }
  const map = new Map<string, string>()
  for (const [k, v] of Object.entries(zhDict)) {
    if (typeof v === 'string' && v.trim()) {
      map.set(k.toLowerCase(), v)
    }
  }
  lastLowerDictRef = zhDict
  lastLowerDictMap = map
  return map
}

function lookupZhText(
  rawKey: string | undefined | null,
  zhDict: ZhDictMap | null,
  lowerDict: Map<string, string> | null,
): string | null {
  if (!rawKey) return null
  const trimmed = rawKey.trim()
  if (!trimmed) return null
  if (zhDict && zhDict[trimmed]) {
    return zhDict[trimmed].trim()
  }
  if (lowerDict) {
    const byLower = lowerDict.get(trimmed.toLowerCase())
    if (byLower) return byLower.trim()
  }
  return null
}

/**
 * 从 ExportRegions.json 与 dicts/zh.json 构建带引用记忆化的星图二级索引
 */
export function buildStarChartIndex(
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
): StarChartIndex {
  if (!exportRegions) {
    return EMPTY_STAR_CHART_INDEX
  }
  const hasZhDict = Boolean(zhDict && Object.keys(zhDict).length > 0)
  if (
    exportRegions === lastRegionsRef &&
    zhDict === lastDictRef &&
    lastBuiltIndex.totalNodes > 0
  ) {
    return lastBuiltIndex
  }

  const lowerDict = getLowerDictMap(zhDict)
  const planetBuckets = new Map<
    string,
    {
      planetKey: string
      planetName: string
      order: number
      isProxima: boolean
      nodes: StarChartNodeOption[]
    }
  >()
  const nodeByKey = new Map<string, StarChartNodeOption>()

  for (const [nodeKey, region] of Object.entries(exportRegions)) {
    if (!region || typeof region !== 'object') continue
    if (!region.systemName || !region.name) continue

    const isCrewBattleNode = nodeKey.startsWith('CrewBattleNode')
    const dictPlanetHit = lookupZhText(region.systemName, zhDict, lowerDict)
    const translatedPlanet = dictPlanetHit
      ? translatePlanet(dictPlanetHit, zhDict)
      : translatePlanet(region.systemName, zhDict)
    if (!translatedPlanet || translatedPlanet === '未知星域') continue

    const candidateDictKeys = [
      region.name,
      stripLotusPath(region.name),
      region.uniqueName,
      nodeKey,
    ]
    let dictNodeHit: string | null = null
    for (const key of candidateDictKeys) {
      const hit = lookupZhText(key, zhDict, lowerDict)
      if (hit && !isInternalNodePlaceholder(hit)) {
        dictNodeHit = hit
        break
      }
    }
    const fallbackRealName = lookupFallbackNodeName(nodeKey, region.name)
    const cleanRawName =
      !isInternalNodePlaceholder(region.name)
        ? formatLocationFallbackLabel(region.name)
        : null
    const nodeName = (
      dictNodeHit ??
      fallbackRealName ??
      cleanRawName ??
      formatLocationFallbackLabel(region.name) ??
      formatLocationFallbackLabel(nodeKey)
    ).trim()
    if (!nodeName) continue

    const dictMissionHit = lookupZhText(region.missionName, zhDict, lowerDict)
    const rawMissionTranslated = region.missionName
      ? translateMissionType(dictMissionHit ?? region.missionName, zhDict)
      : isCrewBattleNode
        ? '前哨战'
        : '未知任务'

    if (
      isNonPlayableNode(
        nodeKey,
        region,
        nodeName,
        rawMissionTranslated,
        isCrewBattleNode,
      )
    ) {
      continue
    }

    const defaultMissionKey = resolveMissionTypeKey(
      rawMissionTranslated,
      region.missionName,
    )
    const defaultMissionName = defaultMissionKey
      ? getMissionTypeLabel(defaultMissionKey)
      : rawMissionTranslated

    const planetMeta = resolvePlanetMeta(
      region.systemName,
      translatedPlanet,
      isCrewBattleNode,
      region.systemIndex,
    )

    const displayLabel = `${nodeName}（${defaultMissionName}）`
    const nodeOption: StarChartNodeOption = {
      nodeKey,
      nodeName,
      planetKey: planetMeta.planetKey,
      planetName: planetMeta.planetName,
      defaultMissionKey,
      defaultMissionName,
      displayLabel,
      searchTokens: `${nodeName} ${defaultMissionName} ${nodeKey}`.toLowerCase(),
      isProxima: planetMeta.isProxima,
    }

    nodeByKey.set(nodeKey, nodeOption)

    let bucket = planetBuckets.get(planetMeta.planetKey)
    if (!bucket) {
      bucket = {
        planetKey: planetMeta.planetKey,
        planetName: planetMeta.planetName,
        order: planetMeta.order,
        isProxima: planetMeta.isProxima,
        nodes: [],
      }
      planetBuckets.set(planetMeta.planetKey, bucket)
    }
    bucket.nodes.push(nodeOption)
  }

  const planets: StarChartPlanetOption[] = Array.from(planetBuckets.values())
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order
      return a.planetName.localeCompare(b.planetName, 'zh-CN')
    })
    .map((bucket) => {
      // 若同一星球存在同名同任务节点（极罕见），附加节点编号区分以防下拉混淆
      const labelCounts = new Map<string, number>()
      for (const n of bucket.nodes) {
        labelCounts.set(n.displayLabel, (labelCounts.get(n.displayLabel) ?? 0) + 1)
      }

      const sortedNodes = [...bucket.nodes]
        .map((n) =>
          (labelCounts.get(n.displayLabel) ?? 0) > 1
            ? { ...n, displayLabel: `${n.displayLabel} [${n.nodeKey}]` }
            : n,
        )
        .sort((a, b) => a.nodeName.localeCompare(b.nodeName, 'zh-CN'))

      sortedNodes.forEach((n) => nodeByKey.set(n.nodeKey, n))

      return {
        planetKey: bucket.planetKey,
        planetName: bucket.planetName,
        order: bucket.order,
        isProxima: bucket.isProxima,
        nodes: sortedNodes,
      }
    })

  const planetByKey = new Map<string, StarChartPlanetOption>(
    planets.map((p) => [p.planetKey, p]),
  )

  const built: StarChartIndex = {
    planets,
    regularPlanets: planets.filter((p) => !p.isProxima),
    proximaPlanets: planets.filter((p) => p.isProxima),
    planetByKey,
    nodeByKey,
    totalNodes: nodeByKey.size,
    hasZhDict,
  }

  lastRegionsRef = exportRegions
  lastDictRef = zhDict
  lastBuiltIndex = built
  return built
}

/**
 * 异步获取或构建星图二级索引（直接复用 staticCache 内存单例 Promise，零额外请求）
 */
export async function loadStarChartIndexCached(
  forceReloadRegions = false,
): Promise<StarChartIndex> {
  const [regionsRes, dictRes] = await Promise.allSettled([
    getExportRegionsCached(forceReloadRegions),
    getZhDictCached(),
  ])

  const exportRegions =
    regionsRes.status === 'fulfilled'
      ? regionsRes.value
      : (getStoredExportRegions() ?? getFallbackExportRegions())
  const zhDict = dictRes.status === 'fulfilled' ? dictRes.value : null

  return buildStarChartIndex(exportRegions, zhDict)
}

/**
 * 根据实时事件的 nodeCode 与 planetName 还原其稳定的 planetKey
 */
export function resolveEventPlanetKey(
  nodeCode: string,
  planetName: string,
  index: StarChartIndex,
): string {
  const indexedNode = nodeCode ? index.nodeByKey.get(nodeCode) : undefined
  if (indexedNode) {
    return indexedNode.planetKey
  }
  const isCrewBattle = nodeCode.startsWith('CrewBattleNode')
  return resolvePlanetMeta(null, planetName, isCrewBattle).planetKey
}
