/**
 * Warframe 国际服官方简体中文术语与内部代码兜底词典
 * 覆盖：虚空纪元（含 VoidT6 全能）、任务类型（MT_*）、派系（FC_*）、星球与比邻星、
 * 中继站（*HUB）、每日突击头目（SORTIE_BOSS_*）与突击环境词条（SORTIE_MODIFIER_*）。
 */

export type VoidTierCode =
  | 'VoidT1'
  | 'VoidT2'
  | 'VoidT3'
  | 'VoidT4'
  | 'VoidT5'
  | 'VoidT6'

export interface VoidTierMeta {
  code: VoidTierCode
  name: string
  order: number
}

export const VOID_TIER_MAP: Record<VoidTierCode, VoidTierMeta> = {
  VoidT1: { code: 'VoidT1', name: '古纪', order: 1 },
  VoidT2: { code: 'VoidT2', name: '前纪', order: 2 },
  VoidT3: { code: 'VoidT3', name: '中纪', order: 3 },
  VoidT4: { code: 'VoidT4', name: '后纪', order: 4 },
  VoidT5: { code: 'VoidT5', name: '安魂', order: 5 },
  VoidT6: { code: 'VoidT6', name: '全能', order: 6 },
}

export const VOID_TIER_LIST: VoidTierMeta[] = [
  VOID_TIER_MAP.VoidT1,
  VOID_TIER_MAP.VoidT2,
  VOID_TIER_MAP.VoidT3,
  VOID_TIER_MAP.VoidT4,
  VOID_TIER_MAP.VoidT5,
  VOID_TIER_MAP.VoidT6,
]

export const MISSION_TYPE_MAP: Record<string, string> = {
  MT_ASSASSINATION: '刺杀',
  MT_EXTERMINATION: '歼灭',
  MT_ENDLESS_EXTERMINATION: '歼灭',
  MT_SURVIVAL: '生存',
  MT_RESCUE: '救援',
  MT_SABOTAGE: '破坏',
  MT_CAPTURE: '捕获',
  MT_ENDLESS_CAPTURE: '传承种收割',
  MT_LEGACYTE_HARVEST: '传承种收割',
  MT_INTEL: '间谍',
  MT_SPY: '间谍',
  MT_DEFENSE: '防御',
  MT_MOBILE_DEFENSE: '移动防御',
  MT_TERRITORY: '拦截',
  MT_EXCAVATE: '挖掘',
  MT_HIVE: '清巢',
  MT_RETRIEVAL: '劫持',
  MT_EVACUATION: '叛逃',
  MT_ASSAULT: '强袭',
  MT_ARTIFACT: '中断',
  MT_CORRUPTION: '虚空洪流',
  MT_VOID_CASCADE: '虚空级联',
  MT_ARMAGEDDON: '虚空覆涌',
  MT_ALCHEMY: '元素转换',
  MT_ASCENSION: '扬升',
  MT_SHRINE_DEFENSE: '祭坛防御',
  MT_OFFERING: '祭坛防御',
  MT_CONVOY_DEFENSE: '车队防御',
  MT_ENGINEER_DEFENSE: '工程师防御',
  MT_HARVEST: '收割',
  MT_NETRACELL: '衰退室',
  MT_ARENA: '竞技场',
  MT_LANDSCAPE: '自由探索',
  MT_RAILJACK: '前哨战',
  MT_CREWBATTLE: '前哨战',
  MT_SKIRMISH: '前哨战',
  MT_VOLATILE: '爆发',
  MT_ORPHIX: '奥菲斯',
  // 常见英文任务名兜底
  Assassination: '刺杀',
  Exterminate: '歼灭',
  Extermination: '歼灭',
  Survival: '生存',
  Rescue: '救援',
  Sabotage: '破坏',
  Capture: '捕获',
  Spy: '间谍',
  Defense: '防御',
  'Mobile Defense': '移动防御',
  Interception: '拦截',
  Excavation: '挖掘',
  Hive: '清巢',
  'Hive Sabotage': '清巢',
  Hijack: '劫持',
  Defection: '叛逃',
  Assault: '强袭',
  Disruption: '中断',
  'Void Flood': '虚空洪流',
  'Void Cascade': '虚空级联',
  'Void Armageddon': '虚空覆涌',
  Alchemy: '元素转换',
  Ascension: '扬升',
  'Shrine Defense': '祭坛防御',
  'Convoy Defense': '车队防御',
  Convoy: '车队防御',
  'Engineer Defense': '工程师防御',
  Harvest: '收割',
  Skirmish: '前哨战',
  Volatile: '爆发',
  Orphix: '奥菲斯',
  'Orphix Venom': '奥菲斯',
  'Free Flight': '自由飞行',
  FreeFlight: '自由飞行',
  'Railjack Skirmish': '前哨战',
  'Railjack Survival': '生存',
  'Railjack Defense': '防御',
  'Railjack Spy': '间谍',
  'Railjack Exterminate': '歼灭',
  'Railjack Extermination': '歼灭',
  'Railjack Volatile': '爆发',
  'Railjack Orphix': '奥菲斯',
  Crossfire: '多方交战',
  'Crossfire Exterminate': '多方交战歼灭',
  Mayhem: '作乱',
  Racket: '黑产',
  MT_MAYHEM: '作乱',
  MT_RACKET: '黑产',
  MT_PURSUIT: '追击',
  MT_PURIFY: '净化',
  MT_RUSH: '突袭',
  MT_VOID_ECLIPSE: '虚空蚀',
  MT_DUAL_DEFENSE: '镜像防御',
  MT_STAGE_DEFENSE: '舞台防御',
  MT_SANCTUARY_ONSLAUGHT: '圣殿突袭',
  MT_PVP: '武形秘仪',
  MT_RACE: '对战',
  Pursuit: '追击',
  Purify: '净化',
  Railjack: '航道星舰',
  VoidEclipse: '虚空蚀',
  'Void Eclipse': '虚空蚀',
  Rush: '突袭',
  DualDefense: '镜像防御',
  MirrorDefense: '镜像防御',
  'Mirror Defense': '镜像防御',
  StageDefense: '舞台防御',
  'Stage Defense': '舞台防御',
  ConjunctionSurvival: '联结生存',
  'Conjunction Survival': '联结生存',
  Onslaught: '圣殿突袭',
  Conclave: '武形秘仪',
  Faceoff: '对战',
  MissionName_Pursuit: '追击',
  MissionName_Railjack: '航道星舰',
  MissionName_Purify: '净化',
  MissionName_VoidEclipse: '虚空蚀',
  MissionName_Rush: '突袭',
  '/Lotus/Language/Missions/MissionName_Pursuit': '追击',
  '/Lotus/Language/Missions/MissionName_Railjack': '航道星舰',
  '/Lotus/Language/Missions/MissionName_Purify': '净化',
  '/Lotus/Language/Missions/MissionName_VoidEclipse': '虚空蚀',
}

export const FACTION_MAP: Record<string, string> = {
  FC_GRINEER: 'Grineer',
  FC_CORPUS: 'Corpus',
  FC_INFESTATION: 'Infested',
  FC_INFESTED: 'Infested',
  FC_CORRUPTED: '奥罗金',
  FC_OROKIN: '奥罗金',
  FC_SENTIENT: 'Sentient',
  FC_NARMER: '合一众',
  FC_MITW: '低语者',
  FC_MURMUR: '低语者',
  FC_SCALDRA: '炽蛇军',
  FC_TECHROT: '科腐者',
  FC_CROSSFIRE: '多方交战',
  FC_TENNO: 'Tenno',
  FC_DUVIRI: '双衍王境',
  Grineer: 'Grineer',
  Corpus: 'Corpus',
  Infested: 'Infested',
  Infestation: 'Infested',
  Orokin: '奥罗金',
  Corrupted: '奥罗金',
  Sentient: 'Sentient',
  Narmer: '合一众',
  'The Murmur': '低语者',
  Murmur: '低语者',
  Scaldra: '炽蛇军',
  Techrot: '科腐者',
  'Fornax Drowners': '熔城溺亡帮',
  'Sump Dazannah': '污沼派达扎纳',
  Crossfire: '多方交战',
}

export const PLANET_MAP: Record<string, string> = {
  Mercury: '水星',
  Venus: '金星',
  Earth: '地球',
  Lua: '月球',
  Moon: '月球',
  Mars: '火星',
  Phobos: '火卫一',
  Deimos: '火卫二',
  SolarMapDeimosName: '火卫二',
  'Solar Map Deimos Name': '火卫二',
  Ceres: '谷神星',
  Jupiter: '木星',
  Europa: '欧罗巴',
  Saturn: '土星',
  Uranus: '天王星',
  Neptune: '海王星',
  Pluto: '冥王星',
  Eris: '阋神星',
  Sedna: '赛德娜',
  Void: '虚空',
  'Kuva Fortress': '赤毒要塞',
  Fortress: '赤毒要塞',
  Zariman: '扎里曼',
  ZarimanRegionName: '扎里曼',
  'Zariman Region Name': '扎里曼',
  Veil: '面纱',
  'Höllvania': '霍瓦尼亚（1999）',
  Hollvania: '霍瓦尼亚（1999）',
  '1999MapName': '霍瓦尼亚（1999）',
  '1999Map Name': '霍瓦尼亚（1999）',
  TauRegion: 'Tau 星域',
  'Tau Region': 'Tau 星域',
  Fornax: '熔城',
  Perita: '佩里塔',
  RelayStationSanctuary: '圣殿（中继站）',
  'Relay Station Sanctuary': '圣殿（中继站）',
  Duviri: '双衍王境',
  'Earth Proxima': '地球比邻星',
  Earth_SPACE: '地球比邻星',
  'Venus Proxima': '金星比邻星',
  Venus_SPACE: '金星比邻星',
  'Saturn Proxima': '土星比邻星',
  Saturn_SPACE: '土星比邻星',
  'Uranus Proxima': '天王星比邻星',
  Uranus_SPACE: '天王星比邻星',
  'Neptune Proxima': '海王星比邻星',
  Neptune_SPACE: '海王星比邻星',
  'Pluto Proxima': '冥王星比邻星',
  Pluto_SPACE: '冥王星比邻星',
  'Veil Proxima': '面纱比邻星',
  DeepSpace_SPACE: '面纱比邻星',
  'Deep Space_SPACE': '面纱比邻星',
}

export const RELAY_NODE_MAP: Record<string, { relayName: string; planetName: string }> = {
  MercuryHUB: { relayName: '拉万达中继站', planetName: '水星' },
  VenusHUB: { relayName: '维斯帕中继站', planetName: '金星' },
  EarthHUB: { relayName: '斯特拉达中继站', planetName: '地球' },
  MarsHUB: { relayName: '玛鲁的市集', planetName: '火星' },
  SaturnHUB: { relayName: '克罗尼亚中继站', planetName: '土星' },
  EuropaHUB: { relayName: '利昂诺夫中继站', planetName: '欧罗巴' },
  PlutoHUB: { relayName: '奥库斯中继站', planetName: '冥王星' },
  ErisHUB: { relayName: '库柏中继站', planetName: '阋神星' },
  EridaHUB: { relayName: '库柏中继站', planetName: '阋神星' },
  TradeHUB1: { relayName: 'TennoCon 专属中继站', planetName: '地球' },
  TennoConHUB: { relayName: 'TennoCon 专属中继站', planetName: '地球' },
}

/**
 * 虚空（Void）与月球（Lua）标准节点英文真名兜底映射表
 * 仅在简中词典（dict.zh.json / zh.json）缺失或返回内部占位 ID（如 VoidNode* / MoonNode*）时启用。
 */
export const NODE_NAME_FALLBACK_MAP: Record<string, string> = {
  // 虚空（Void）
  SolNode400: 'Teshub',
  SolNode401: 'Hepit',
  SolNode402: 'Taranis',
  SolNode403: 'Tiwaz',
  SolNode404: 'Stribog',
  SolNode405: 'Ani',
  SolNode406: 'Ukko',
  SolNode407: 'Oxomoco',
  SolNode408: 'Belenus',
  SolNode409: 'Mot',
  SolNode410: 'Aten',
  SolNode411: 'Marduk',
  SolNode412: 'Mithra',
  // 月球（Lua）
  SolNode300: 'Plato',
  SolNode301: 'Grimaldi',
  SolNode302: 'Tycho',
  SolNode304: 'Copernicus',
  SolNode305: 'Stöfler',
  SolNode306: 'Pavlov',
  SolNode307: 'Zeipel',
  SolNode308: 'Apollo',
  SolNode309: 'Yuvarium',
  SolNode310: 'Circulus',
}

/**
 * 上游 ExportRegions.json 暂未收录的新星域节点兜底元数据（如 Update 45 Tau 星系节点）
 * 数据核验来源：WFCD warframe-worldstate-data solNodes.json + 官方简中译名（熔城 / 佩里塔 / 巢溺者 / 污沼派达扎纳）
 */
export interface FallbackNodeMeta {
  nodeName: string
  planetName: string
  missionType: string
  faction: string
}

export const NODE_META_FALLBACK_MAP: Record<string, FallbackNodeMeta> = {
  // 扎里曼区域赏金节点（5 个）
  SolNode230: {
    nodeName: '永视弧域',
    planetName: '扎里曼',
    missionType: '虚空洪流',
    faction: 'Grineer',
  },
  SolNode231: {
    nodeName: '哈拉科防线',
    planetName: '扎里曼',
    missionType: '歼灭',
    faction: 'Grineer',
  },
  SolNode232: {
    nodeName: '涂沃主厅',
    planetName: '扎里曼',
    missionType: '虚空覆涌',
    faction: 'Grineer',
  },
  SolNode233: {
    nodeName: '奥金工场',
    planetName: '扎里曼',
    missionType: '虚空决战',
    faction: 'Grineer',
  },
  SolNode235: {
    nodeName: '翠径',
    planetName: '扎里曼',
    missionType: '移动防御',
    faction: 'Grineer',
  },
  // 解剖圣所（火卫二英择谛实验室）区域赏金节点（6 个）
  SolNode715: {
    nodeName: '恶涌',
    planetName: '火卫二',
    missionType: '刺杀',
    faction: '低语者',
  },
  SolNode716: {
    nodeName: '孽杀',
    planetName: '火卫二',
    missionType: '歼灭',
    faction: '低语者',
  },
  SolNode717: {
    nodeName: '不灭之地',
    planetName: '火卫二',
    missionType: '生存',
    faction: '低语者',
  },
  SolNode718: {
    nodeName: '异化区',
    planetName: '火卫二',
    missionType: '元素转换',
    faction: '低语者',
  },
  SolNode719: {
    nodeName: '墓垒',
    planetName: '火卫二',
    missionType: '镜像防御',
    faction: '低语者',
  },
  SolNode721: {
    nodeName: '卫城区',
    planetName: '火卫二',
    missionType: '中断',
    faction: '低语者',
  },
  // 霍瓦尼亚（1999）区域赏金节点（7 个）
  SolNode850: {
    nodeName: '传承种收割',
    planetName: '霍瓦尼亚（1999）',
    missionType: '传承种收割',
    faction: '科腐者',
  },
  SolNode851: {
    nodeName: '地狱净化：炽蛇军',
    planetName: '霍瓦尼亚（1999）',
    missionType: '生存',
    faction: '炽蛇军',
  },
  SolNode852: {
    nodeName: '地狱净化：科腐者',
    planetName: '霍瓦尼亚（1999）',
    missionType: '生存',
    faction: '科腐者',
  },
  SolNode853: {
    nodeName: '歼灭：炽蛇军',
    planetName: '霍瓦尼亚（1999）',
    missionType: '歼灭',
    faction: '炽蛇军',
  },
  SolNode854: {
    nodeName: '歼灭：科腐者',
    planetName: '霍瓦尼亚（1999）',
    missionType: '歼灭',
    faction: '科腐者',
  },
  SolNode856: {
    nodeName: '刺杀：H-09 坦克',
    planetName: '霍瓦尼亚（1999）',
    missionType: '刺杀',
    faction: '炽蛇军',
  },
  SolNode858: {
    nodeName: '至日广场',
    planetName: '霍瓦尼亚（1999）',
    missionType: '防御',
    faction: '炽蛇军',
  },
  // Tau 星域节点（熔城 12 节点：6 星图可见 + 6 赏金镜像，及佩里塔节点）
  TauNode102: {
    nodeName: '刺杀（终绽休息室）',
    planetName: '熔城',
    missionType: '刺杀',
    faction: '熔城溺亡帮',
  },
  TauNode103: {
    nodeName: '刺杀（长者锈园）',
    planetName: '熔城',
    missionType: '刺杀',
    faction: '熔城溺亡帮',
  },
  TauNode104: {
    nodeName: '虚空覆涌（终绽休息室）',
    planetName: '熔城',
    missionType: '虚空覆涌',
    faction: '熔城溺亡帮',
  },
  TauNode105: {
    nodeName: '虚空覆涌（长者锈园）',
    planetName: '熔城',
    missionType: '虚空覆涌',
    faction: '熔城溺亡帮',
  },
  TauNode112: {
    nodeName: '作乱（终绽休息室）',
    planetName: '熔城',
    missionType: '作乱',
    faction: '熔城溺亡帮',
  },
  TauNode113: {
    nodeName: '作乱（万生巢 90-BF）',
    planetName: '熔城',
    missionType: '作乱',
    faction: '熔城溺亡帮',
  },
  TauNode120: {
    nodeName: '黑产（万生巢 90-BF）',
    planetName: '熔城',
    missionType: '黑产',
    faction: '熔城溺亡帮',
  },
  TauNode121: {
    nodeName: '黑产（长者锈园）',
    planetName: '熔城',
    missionType: '黑产',
    faction: '熔城溺亡帮',
  },
  TauNode122: {
    nodeName: '间谍（万生巢 90-BF）',
    planetName: '熔城',
    missionType: '间谍',
    faction: '熔城溺亡帮',
  },
  TauNode123: {
    nodeName: '间谍（长者锈园）',
    planetName: '熔城',
    missionType: '间谍',
    faction: '熔城溺亡帮',
  },
  TauNode124: {
    nodeName: '生存（终绽休息室）',
    planetName: '熔城',
    missionType: '生存',
    faction: '熔城溺亡帮',
  },
  TauNode125: {
    nodeName: '生存（万生巢 90-BF）',
    planetName: '熔城',
    missionType: '生存',
    faction: '熔城溺亡帮',
  },
  TauNode154: {
    nodeName: 'Silica',
    planetName: '佩里塔',
    missionType: '工程师防御',
    faction: '污沼派达扎纳',
  },
  TauNode155: {
    nodeName: 'Coral',
    planetName: '佩里塔',
    missionType: '防御',
    faction: '污沼派达扎纳',
  },
  TauNode156: {
    nodeName: 'Basalt',
    planetName: '佩里塔',
    missionType: '车队防御',
    faction: '污沼派达扎纳',
  },
}

/** 未知 TauNode* 按 WorldState Region 编号进行星域与派系安全兜底 */
export const TAU_REGION_FALLBACK_MAP: Record<
  number,
  { planetName: string; faction: string }
> = {
  26: { planetName: '熔城', faction: '熔城溺亡帮' },
  27: { planetName: '佩里塔', faction: '污沼派达扎纳' },
}

export function lookupFallbackNodeMeta(
  nodeCode: string | undefined | null,
  regionIndex?: number | null,
): FallbackNodeMeta | null {
  if (!nodeCode) return null
  const trimmed = nodeCode.trim()
  const direct = NODE_META_FALLBACK_MAP[trimmed]
  if (direct) return direct
  if (
    /^TauNode\d+$/i.test(trimmed) &&
    typeof regionIndex === 'number' &&
    regionIndex in TAU_REGION_FALLBACK_MAP
  ) {
    const regionMeta = TAU_REGION_FALLBACK_MAP[regionIndex]
    return {
      nodeName: trimmed,
      planetName: regionMeta.planetName,
      missionType: '未知任务',
      faction: regionMeta.faction,
    }
  }
  return null
}

const INTERNAL_NODE_ID_REGEX =
  /^(?:Sol|Void|Moon|Tau|Settlement|CrewBattle|Clan|Pvp|Event)\s*Node\s*\d+$/i

export function isInternalNodePlaceholder(raw: string | undefined | null): boolean {
  if (!raw) return true
  const trimmed = raw.trim()
  if (!trimmed) return true
  if (trimmed.includes('/Lotus/')) return true
  const seg = stripLotusPath(trimmed)
  return INTERNAL_NODE_ID_REGEX.test(trimmed) || INTERNAL_NODE_ID_REGEX.test(seg)
}

export function lookupFallbackNodeName(
  nodeCode: string | undefined | null,
  rawName?: string | undefined | null,
): string | null {
  if (nodeCode) {
    const direct = NODE_NAME_FALLBACK_MAP[nodeCode.trim()]
    if (direct) return direct
  }
  if (rawName) {
    const seg = stripLotusPath(rawName)
    const bySeg = NODE_NAME_FALLBACK_MAP[seg]
    if (bySeg) return bySeg
  }
  return null
}

export interface SortieBossInfo {
  name: string
  faction: string
}

export const SORTIE_BOSS_MAP: Record<string, SortieBossInfo> = {
  SORTIE_BOSS_VOR: { name: 'Captain Vor', faction: 'Grineer' },
  SORTIE_BOSS_KELA: { name: 'Kela De Thaym', faction: 'Grineer' },
  SORTIE_BOSS_KRIL: { name: 'Lieutenant Lech Kril', faction: 'Grineer' },
  SORTIE_BOSS_LECH_KRIL: { name: 'Lieutenant Lech Kril', faction: 'Grineer' },
  SORTIE_BOSS_VOR_KRIL: {
    name: 'Captain Vor & Lieutenant Lech Kril',
    faction: 'Grineer',
  },
  SORTIE_BOSS_RUK: { name: 'General Sargas Ruk', faction: 'Grineer' },
  SORTIE_BOSS_SARGAS_RUK: { name: 'General Sargas Ruk', faction: 'Grineer' },
  SORTIE_BOSS_TYL: { name: 'Tyl Regor', faction: 'Grineer' },
  SORTIE_BOSS_TYL_REGOR: { name: 'Tyl Regor', faction: 'Grineer' },
  SORTIE_BOSS_REGOR: { name: 'Tyl Regor', faction: 'Grineer' },
  SORTIE_BOSS_HEK: { name: 'Councilor Vay Hek', faction: 'Grineer' },
  SORTIE_BOSS_VAY_HEK: { name: 'Councilor Vay Hek', faction: 'Grineer' },
  SORTIE_BOSS_ADMIRAL: {
    name: 'Captain Vor & Lieutenant Lech Kril',
    faction: 'Grineer',
  },
  SORTIE_BOSS_JACKAL: { name: 'Jackal', faction: 'Corpus' },
  SORTIE_BOSS_ALAD: { name: 'Alad V', faction: 'Corpus' },
  SORTIE_BOSS_ALAD_V: { name: 'Alad V', faction: 'Corpus' },
  SORTIE_BOSS_AMBULAS: { name: 'Ambulas', faction: 'Corpus' },
  SORTIE_BOSS_HYENA: { name: 'Hyena Pack', faction: 'Corpus' },
  SORTIE_BOSS_NEF: { name: 'The Sergeant', faction: 'Corpus' },
  SORTIE_BOSS_NEF_ANYO: { name: 'The Sergeant', faction: 'Corpus' },
  SORTIE_BOSS_SERGEANT: { name: 'The Sergeant', faction: 'Corpus' },
  SORTIE_BOSS_RAPTOR: { name: 'Raptor', faction: 'Corpus' },
  SORTIE_BOSS_RAZORBACK: { name: 'Razorback', faction: 'Corpus' },
  SORTIE_BOSS_PHORID: { name: 'Phorid', faction: 'Infested' },
  SORTIE_BOSS_LEPHANTIS: { name: 'Lephantis', faction: 'Infested' },
  SORTIE_BOSS_INFALAD: { name: 'Mutalist Alad V', faction: 'Infested' },
  SORTIE_BOSS_MUTALIST_ALAD: { name: 'Mutalist Alad V', faction: 'Infested' },
  SORTIE_BOSS_ZEALOID: { name: 'Zealoid Prelate', faction: 'Infested' },
  SORTIE_BOSS_PRELATE: { name: 'Zealoid Prelate', faction: 'Infested' },
  SORTIE_BOSS_JORDAS: { name: 'Jordas Golem', faction: 'Infested' },
  SORTIE_BOSS_ROPA: { name: 'Ropalolyst', faction: 'Sentient' },
  SORTIE_BOSS_ROPALOLYST: { name: 'Ropalolyst', faction: 'Sentient' },
  SORTIE_BOSS_CORRUPTED_VOR: { name: 'Corrupted Vor', faction: '奥罗金' },
  SORTIE_BOSS_FRAGMENTED: { name: 'The Fragmented', faction: '低语者' },
}

export const SORTIE_MODIFIER_MAP: Record<string, string> = {
  // 武器限制
  SORTIE_MODIFIER_RIFLE_ONLY: '武器限制：仅限突击步枪',
  SORTIE_MODIFIER_ASSAULT_RIFLE_ONLY: '武器限制：仅限突击步枪',
  SORTIE_MODIFIER_ASSAULT_ONLY: '武器限制：仅限突击步枪',
  SORTIE_MODIFIER_SHOTGUN_ONLY: '武器限制：仅限霰弹枪',
  SORTIE_MODIFIER_SNIPER_ONLY: '武器限制：仅限狙击枪',
  SORTIE_MODIFIER_BOW_ONLY: '武器限制：仅限弓箭',
  SORTIE_MODIFIER_SECONDARY_ONLY: '武器限制：仅限次要武器',
  SORTIE_MODIFIER_PISTOL_ONLY: '武器限制：仅限手枪',
  SORTIE_MODIFIER_MELEE_ONLY: '武器限制：仅限近战武器',
  // 防御/机制强化
  SORTIE_MODIFIER_ARMOR: '敌人护甲强化',
  SORTIE_MODIFIER_ENHANCED_ARMOR: '敌人护甲强化',
  SORTIE_MODIFIER_SHIELDS: '敌人护盾强化',
  SORTIE_MODIFIER_ENHANCED_SHIELDS: '敌人护盾强化',
  SORTIE_MODIFIER_SHIELD: '敌人护盾强化',
  SORTIE_MODIFIER_NO_SHIELDS: '护盾失效',
  SORTIE_MODIFIER_EXIMUS: '卓越者大本营',
  SORTIE_MODIFIER_EXTREMIS: '卓越者大本营',
  SORTIE_MODIFIER_LOW_ENERGY: '能量上限降低',
  // 敌人物理与元素强化
  SORTIE_MODIFIER_IMPACT: '敌人物理强化：冲击',
  SORTIE_MODIFIER_PHYSICAL_ENHANCEMENT_IMPACT: '敌人物理强化：冲击',
  SORTIE_MODIFIER_PUNCTURE: '敌人物理强化：穿刺',
  SORTIE_MODIFIER_PHYSICAL_ENHANCEMENT_PUNCTURE: '敌人物理强化：穿刺',
  SORTIE_MODIFIER_SLASH: '敌人物理强化：切割',
  SORTIE_MODIFIER_PHYSICAL_ENHANCEMENT_SLASH: '敌人物理强化：切割',
  SORTIE_MODIFIER_FIRE: '敌人元素强化：火焰',
  SORTIE_MODIFIER_HEAT: '敌人元素强化：火焰',
  SORTIE_MODIFIER_FREEZE: '敌人元素强化：冰冻',
  SORTIE_MODIFIER_ICE: '敌人元素强化：冰冻',
  SORTIE_MODIFIER_COLD: '敌人元素强化：冰冻',
  SORTIE_MODIFIER_ELECTRICITY: '敌人元素强化：电击',
  SORTIE_MODIFIER_ELECTRIC: '敌人元素强化：电击',
  SORTIE_MODIFIER_POISON: '敌人元素强化：毒素',
  SORTIE_MODIFIER_TOXIN: '敌人元素强化：毒素',
  SORTIE_MODIFIER_BLAST: '敌人元素强化：爆炸',
  SORTIE_MODIFIER_EXPLOSION: '敌人元素强化：爆炸',
  SORTIE_MODIFIER_CORROSIVE: '敌人元素强化：腐蚀',
  SORTIE_MODIFIER_GAS: '敌人元素强化：毒气',
  SORTIE_MODIFIER_MAGNETIC: '敌人元素强化：磁力',
  SORTIE_MODIFIER_RADIATION: '敌人元素强化：辐射',
  SORTIE_MODIFIER_RADIOACTIVE: '敌人元素强化：辐射',
  SORTIE_MODIFIER_VIRAL: '敌人元素强化：病毒',
  SORTIE_MODIFIER_VOID: '敌人元素强化：虚空',
  // 环境灾害
  SORTIE_MODIFIER_HAZARD_FIRE: '环境灾害：火灾蔓延',
  SORTIE_MODIFIER_HAZARD_ICE: '环境灾害：极寒低温',
  SORTIE_MODIFIER_HAZARD_FREEZE: '环境灾害：极寒低温',
  SORTIE_MODIFIER_HAZARD_COLD: '环境灾害：极寒低温',
  SORTIE_MODIFIER_HAZARD_CRYO: '环境灾害：极寒低温',
  SORTIE_MODIFIER_HAZARD_RADIATION: '环境灾害：辐射障壁',
  SORTIE_MODIFIER_HAZARD_MAGNETIC: '环境灾害：电磁异常',
  SORTIE_MODIFIER_HAZARD_FOG: '环境灾害：浓雾弥漫',
  SORTIE_MODIFIER_HAZARD_LOW_GRAVITY: '环境灾害：低重力环境',
}

export const ZH_CN_DICT: Record<string, string> = {
  cetus: '夜灵平野',
  vallis: '奥布山谷',
  cambion: '魔胎之境',
  duviri: '双衍王境',
}

const warnedMissingKeys = new Set<string>()

function warnMissingOnce(category: string, raw: string): void {
  const key = `${category}:${raw}`
  if (!warnedMissingKeys.has(key)) {
    warnedMissingKeys.add(key)
    console.warn(`[i18n:${category}] 未命中本地简中词表，已启用安全兜底:`, raw)
  }
}

/**
 * 清洗游戏内文本标签与占位符（如 <LOWER_IS_BETTER>、<DT_FIRE>、|VAL| 等），防止原样渲染到界面
 */
export function sanitizeGameMarkup(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\|[A-Z0-9_]+\|/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function translateVoidTier(raw: string | undefined | null): VoidTierMeta {
  if (raw === 'VoidT_Omnia') {
    return VOID_TIER_MAP.VoidT6
  }
  if (raw && raw in VOID_TIER_MAP) {
    return VOID_TIER_MAP[raw as VoidTierCode]
  }
  if (raw) {
    warnMissingOnce('voidTier', raw)
  }
  return { code: 'VoidT1', name: '未知纪元', order: 99 }
}

function matchMissionKeywordFallback(raw: string): string | null {
  const lower = raw.toLowerCase()
  if (lower.includes('voidcascade') || lower.includes('void cascade')) return '虚空级联'
  if (lower.includes('voidflood') || lower.includes('void flood') || lower.includes('corruption')) return '虚空洪流'
  if (lower.includes('voideclipse') || lower.includes('void eclipse')) return '虚空蚀'
  if (lower.includes('armageddon')) return '虚空覆涌'
  if (lower.includes('alchemy')) return '元素转换'
  if (lower.includes('legacyte') || lower.includes('endlesscapture')) return '传承种收割'
  if (lower.includes('shrinedefense') || lower.includes('offering')) return '祭坛防御'
  if (lower.includes('mirrordefense') || lower.includes('mirror defense') || lower.includes('dualdefense')) return '镜像防御'
  if (lower.includes('stagedefense') || lower.includes('stage defense')) return '舞台防御'
  if (lower.includes('mobiledefense') || lower.includes('mobile defense')) return '移动防御'
  if (lower.includes('convoy')) return '车队防御'
  if (lower.includes('engineerdefense') || lower.includes('engineer defense')) return '工程师防御'
  if (lower.includes('defense')) return '防御'
  if (lower.includes('conjunctionsurvival') || lower.includes('conjunction survival')) return '联结生存'
  if (lower.includes('survival')) return '生存'
  if (lower.includes('disruption') || lower.includes('artifact')) return '中断'
  if (lower.includes('interception') || lower.includes('territory')) return '拦截'
  if (lower.includes('excavat')) return '挖掘'
  if (lower.includes('capture')) return '捕获'
  if (lower.includes('exterminat')) return '歼灭'
  if (lower.includes('rescue')) return '救援'
  if (lower.includes('hive')) return '清巢'
  if (lower.includes('sabotage')) return '破坏'
  if (lower.includes('spy') || lower.includes('intel')) return '间谍'
  if (lower.includes('hijack') || lower.includes('retrieval')) return '劫持'
  if (lower.includes('defection') || lower.includes('evacuation')) return '叛逃'
  if (lower.includes('assault')) return '强袭'
  if (lower.includes('ascension')) return '扬升'
  if (lower.includes('pursuit')) return '追击'
  if (lower.includes('purify')) return '净化'
  if (lower.includes('rush')) return '突袭'
  if (lower.includes('skirmish') || lower.includes('crewbattle')) return '前哨战'
  if (lower.includes('volatile')) return '爆发'
  if (lower.includes('orphix')) return '奥菲斯'
  if (lower.includes('freeflight') || lower.includes('free flight')) return '自由飞行'
  if (lower.includes('assassination')) return '刺杀'
  return null
}

const CHINESE_CHAR_REGEX = /[\u4e00-\u9fa5]/

export function translateMissionType(
  raw: string | undefined | null,
  zhDict?: Record<string, string> | null,
): string {
  if (!raw) return '未知任务'
  const trimmed = raw.trim()
  if (!trimmed) return '未知任务'

  // 若传入字符串已包含中文（例如已被官方 dict.zh.json 翻译），直接原样返回，避免二次查英文表刷警告
  if (CHINESE_CHAR_REGEX.test(trimmed)) {
    return trimmed
  }

  const direct = MISSION_TYPE_MAP[trimmed] ?? MISSION_TYPE_MAP[trimmed.toUpperCase()]
  if (direct) return direct

  if (zhDict && zhDict[trimmed]) {
    const fromDict = zhDict[trimmed].trim()
    if (fromDict) {
      return MISSION_TYPE_MAP[fromDict] ?? fromDict
    }
  }

  // 若传入原始路径（如 /Lotus/Language/Missions/MissionName_Skirmish），剥离前缀后再查映射与关键词兜底
  const seg = stripLotusPath(trimmed)
  if (seg) {
    if (zhDict && zhDict[seg]) {
      const fromSegDict = zhDict[seg].trim()
      if (fromSegDict) return MISSION_TYPE_MAP[fromSegDict] ?? fromSegDict
    }
    const stripped = seg
      .replace(/^MissionName_/i, '')
      .replace(/^Railjack/i, '')
      .trim()
    const spaced = stripped.replace(/([a-z])([A-Z])/g, '$1 $2').trim()
    const bySeg =
      MISSION_TYPE_MAP[seg] ??
      MISSION_TYPE_MAP[stripped] ??
      MISSION_TYPE_MAP[spaced] ??
      MISSION_TYPE_MAP[stripped.toUpperCase()]
    if (bySeg) return bySeg

    const byKeyword = matchMissionKeywordFallback(stripped)
    if (byKeyword) return byKeyword
  }

  const byRawKeyword = matchMissionKeywordFallback(trimmed)
  if (byRawKeyword) return byRawKeyword

  warnMissingOnce('missionType', trimmed)
  if (/^[A-Z0-9_]+$/.test(trimmed) || trimmed.includes('/Lotus/')) {
    return '特殊任务'
  }
  return trimmed
}

export function translateFaction(
  raw: string | undefined | null,
  zhDict?: Record<string, string> | null,
): string {
  if (!raw) return '未知派系'
  const direct = FACTION_MAP[raw] ?? FACTION_MAP[raw.toUpperCase()]
  if (direct) return direct
  if (zhDict && zhDict[raw]) {
    const fromDict = zhDict[raw]
    return FACTION_MAP[fromDict] ?? fromDict
  }
  warnMissingOnce('faction', raw)
  if (/^[A-Z0-9_]+$/.test(raw)) {
    return '未知派系'
  }
  return raw
}

/**
 * 从 /Lotus/Language/Locations/Sedna 这类原始本地化路径中提取干净末段（如 Sedna）
 */
export function stripLotusPath(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (trimmed.includes('/')) {
    const seg = trimmed.split('/').filter(Boolean).pop() ?? ''
    return seg
  }
  return trimmed
}

export function translatePlanet(
  raw: string | undefined | null,
  zhDict?: Record<string, string> | null,
): string {
  if (!raw) return '未知星域'
  const trimmed = raw.trim()
  if (!trimmed) return '未知星域'

  if (zhDict && zhDict[trimmed]) {
    const fromDict = zhDict[trimmed]
    return PLANET_MAP[fromDict] ?? fromDict
  }

  const direct = PLANET_MAP[trimmed]
  if (direct) return direct

  // 若传入原始路径（如 /Lotus/Language/Locations/Sedna 或 KuvaFortress），剥离前缀后再查映射表
  const seg = stripLotusPath(trimmed)
  if (seg) {
    if (zhDict && zhDict[seg]) {
      const fromSegDict = zhDict[seg]
      return PLANET_MAP[fromSegDict] ?? fromSegDict
    }
    const spaced = seg.replace(/([a-z])([A-Z])/g, '$1 $2')
    const bySeg = PLANET_MAP[seg] ?? PLANET_MAP[spaced]
    if (bySeg) return bySeg
    return spaced
  }

  return trimmed
}

export function translateSortieBoss(
  rawBossCode: string | undefined | null,
  _zhDict?: Record<string, string> | null,
): SortieBossInfo {
  if (!rawBossCode) {
    return { name: 'Unknown Boss', faction: '突击目标' }
  }
  const normalized = rawBossCode.trim().toUpperCase()
  const hit = SORTIE_BOSS_MAP[normalized]
  if (hit) return hit

  // 头目名保持英文原样：剥离 SORTIE_BOSS_ 前缀并转为可读英文名
  const readableEnglish = normalized
    .replace(/^SORTIE_BOSS_/, '')
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ')

  warnMissingOnce('sortieBoss', rawBossCode)
  return { name: readableEnglish || rawBossCode.trim(), faction: '突击目标' }
}

export function translateSortieModifier(
  rawModifierCode: string | undefined | null,
  zhDict?: Record<string, string> | null,
): string {
  if (!rawModifierCode) return '常规作战环境'
  const normalized = rawModifierCode.trim().toUpperCase()
  const hit = SORTIE_MODIFIER_MAP[normalized]
  if (hit) return hit

  if (zhDict && zhDict[rawModifierCode]) {
    return zhDict[rawModifierCode]
  }

  warnMissingOnce('sortieModifier', rawModifierCode)
  if (normalized.includes('HAZARD')) return '环境灾害：特殊环境异常'
  if (normalized.includes('ONLY')) return '武器限制：指定武器类型'
  if (normalized.includes('EXIMUS')) return '卓越者大本营'
  return '特殊战场环境词条'
}

/**
 * 虚空商人商品内部路径兜底名称清洗（当远程物品元数据未命中时，避免直接裸露 /Lotus/StoreItems/... 路径）
 */
export function humanizeItemTypeFallback(itemType: string): string {
  const lastSegment = itemType.split('/').filter(Boolean).pop() ?? itemType
  const cleaned = lastSegment
    .replace(/^StoreItem/i, '')
    .replace(/^VoidTrader/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim()

  return cleaned
    .replace(/\bPrisma\b/gi, '棱晶')
    .replace(/\bVandal\b/gi, '破坏者')
    .replace(/\bWraith\b/gi, '亡魂')
    .replace(/\bBlueprint\b/gi, '蓝图')
    .replace(/\bSyandana\b/gi, '披饰')
    .replace(/\bEphemera\b/gi, '幻纹')
    .replace(/\bSugatra\b/gi, '坠饰')
    .replace(/\bArmor\b/gi, '护甲')
    .replace(/\bSkin\b/gi, '外观')
    .replace(/\bGlyph\b/gi, '浮印')
    .replace(/\bSigil\b/gi, '纹章')
    .replace(/\bEmote\b/gi, '表情动作')
    .replace(/\bDecoration\b/gi, '装饰物')
    .replace(/\bScene\b/gi, 'Captura 场景')
    .replace(/\bSentinel\b/gi, '守护')
    .replace(/\bKubrow\b/gi, '库狛')
    .replace(/\bKavat\b/gi, '库娃')
    .replace(/\bBeacon\b/gi, '信标')
    .replace(/\bBooster\b/gi, '加成')
    .replace(/\bNoggle\b/gi, '摇头娃娃')
    .replace(/\bPalette\b/gi, '调色板')
    .replace(/\bSpecter\b/gi, '魅影')
}

export function translateTerm(raw: string | undefined | null): string {
  if (!raw) return '未知'
  const hit = ZH_CN_DICT[raw.toLowerCase()]
  return hit ?? raw
}
