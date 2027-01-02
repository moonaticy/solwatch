/**
 * M6 新模块（双科研、无尽回廊、沉沦之地、区域/平原赏金）简中术语与安全兜底词典
 *
 * 原则：
 * 1. 优先查官方 dict.zh.json + oracle zh.json（merged zhDict）。
 * 2. 对官方词典缺失或内部键名不一致的条目（如 EMPBlackHole / DullBlades / InfectedWounds / Descents DT_* / Incarnon 武器），
 *    提供完整准确的简中译名映射，严禁任何 /Lotus/...、DT_*、MT_* 或未清洗内部路径裸露。
 */

import { sanitizeGameMarkup, stripLotusPath } from './zh-CN'
import type { BountyRotation } from '../types/endgame'

// ==================== 1. 双科研（Conquests）键名修正与兜底 ====================

/** worldState.php Conquests risks 内部标签 -> oracle zh.json Condition_<key> 映射修正 */
export const CONQUEST_RISK_TAG_ALIAS: Record<string, string> = {
  EMPBlackHole: 'MagneticHounds',
}

/** worldState.php Conquests Variables 内部标签 -> oracle zh.json PersonalMod_<key> 映射修正 */
export const CONQUEST_VARIABLE_TAG_ALIAS: Record<string, string> = {
  DullBlades: 'ComboCountChance',
  Undersupplied: 'MaxAmmo',
}

/** PersonalMod 描述中 |val| 占位符的实际数值替换 */
export const CONQUEST_VARIABLE_VAL_REPLACEMENTS: Record<string, string> = {
  ShieldDelay: '500',
  TimeDilation: '50',
  RangeDebuff: '50',
  AoeDebuff: '3',
}

/** 官方词典（含 oracle zh.json）暂缺的新增科研词条兜底简中表 */
export const CONQUEST_FALLBACK_ZH: Record<string, { name: string; description: string }> = {
  InfectedWounds: {
    name: '伤口感染',
    description: '受到生命值伤害时附加毒素异常状态，并降低恢复效率。',
  },
  RangeDebuff: {
    name: '咫尺之限',
    description: '技能范围减少 50%。',
  },
  DullBlades: {
    name: '钝重兵刃',
    description: '近战连击数几率减少 50%。',
  },
  Undersupplied: {
    name: '补给短缺',
    description: '所有武器的弹药最大值减少 75%。',
  },
  EMPBlackHole: {
    name: '迷人弧犬',
    description: '当暴戾弧犬发起攻击时，它们会将战甲拉向自己。',
  },
}

// ==================== 2. 无尽回廊（Circuit）战甲与灵化之源武器词表 ====================

/** 全部 45 把钢铁无尽回廊灵化之源武器官方简中名映射（键名不区分大小写/空格） */
export const INCARNON_WEAPON_ZH_MAP: Record<string, string> = {
  braton: '布莱顿',
  lato: '拉托',
  skana: '空刃',
  paris: '帕里斯',
  kunai: '苦无',
  bo: '玻之武杖',
  latron: '拉特昂',
  furis: '盗贼',
  furax: '弗拉克斯',
  strun: '斯特朗',
  lex: '雷克斯',
  magistar: '执法者',
  boltor: '螺钉步枪',
  bronco: '野马',
  ceramicdagger: '陶瓷匕首',
  torid: '托里德',
  dualtoxocyst: '毒囊双枪',
  dualichor: '恶脓双斧',
  miter: '米特尔',
  atomos: '原子矿融炮',
  ackandbrunt: '认知 & 冲击',
  'ack&brunt': '认知 & 冲击',
  soma: '月神',
  vasto: '瓦斯托',
  namisolo: '海波单剑',
  burston: '伯斯顿',
  zylok: '席尔火枪',
  sibear: '西伯利亚冰锤',
  dread: '恐惧',
  despair: '绝望',
  hate: '憎恨',
  dera: '德拉',
  sybaris: '席芭莉丝',
  cestra: '锡斯特',
  sicarus: '暗杀者',
  okina: '翁',
  vectis: '守望者',
  stug: '史特克',
  ballistica: '布里斯提卡',
  destreza: '技巧之剑',
  obex: '奥比克斯',
  boar: '野猪',
  gammacor: '咖玛腕甲枪',
  angstrum: '安格斯壮',
  gorgon: '蛇发女妖',
  anku: '夺魂死神',
}

/** 11 周普通回廊战甲固定周期表（与 browse.wf EPOCH = 2024-12-16T00:00:00Z 对齐，仅作实时字段缺失时的兜底） */
export const CIRCUIT_SCHEDULE_EPOCH_MS = 1734307200 * 1000

export const CIRCUIT_NORMAL_WEEKLY_SCHEDULE: ReadonlyArray<readonly string[]> = [
  ['Nidus', 'Octavia', 'Harrow'],
  ['Gara', 'Khora', 'Revenant'],
  ['Garuda', 'Baruuk', 'Hildryn'],
  ['Excalibur', 'Trinity', 'Ember'],
  ['Loki', 'Mag', 'Rhino'],
  ['Ash', 'Frost', 'Nyx'],
  ['Saryn', 'Vauban', 'Nova'],
  ['Nekros', 'Valkyr', 'Oberon'],
  ['Hydroid', 'Mirage', 'Limbo'],
  ['Mesa', 'Chroma', 'Atlas'],
  ['Ivara', 'Inaros', 'Titania'],
]

export const CIRCUIT_HARD_WEEKLY_SCHEDULE: ReadonlyArray<readonly string[]> = [
  ['Boar', 'Gammacor', 'Angstrum', 'Gorgon', 'Anku'],
  ['Bo', 'Latron', 'Furis', 'Furax', 'Strun'],
  ['Lex', 'Magistar', 'Boltor', 'Bronco', 'CeramicDagger'],
  ['Torid', 'DualToxocyst', 'DualIchor', 'Miter', 'Atomos'],
  ['AckAndBrunt', 'Soma', 'Vasto', 'NamiSolo', 'Burston'],
  ['Zylok', 'Sibear', 'Dread', 'Despair', 'Hate'],
  ['Dera', 'Sybaris', 'Cestra', 'Sicarus', 'Okina'],
  ['Vectis', 'Stug', 'Ballistica', 'Destreza', 'Obex'],
  ['Braton', 'Lato', 'Skana', 'Paris', 'Kunai'],
]

export function translateIncarnonWeapon(
  raw: string,
  zhDict?: Record<string, string> | null,
): string {
  const trimmed = raw.trim()
  if (!trimmed) return '未知灵化武器'
  const normalized = trimmed.toLowerCase().replace(/[\s_-]+/g, '')
  const direct = INCARNON_WEAPON_ZH_MAP[normalized]
  if (direct) return direct
  if (zhDict) {
    const bySuit = zhDict[`/Lotus/Language/Items/${trimmed}Name`]
    if (bySuit) return sanitizeGameMarkup(bySuit)
    const byWeapon = zhDict[`/Lotus/Language/Weapons/${trimmed}Name`]
    if (byWeapon) return sanitizeGameMarkup(byWeapon)
  }
  return trimmed
}

export function translateCircuitWarframe(
  raw: string,
  zhDict?: Record<string, string> | null,
): string {
  const trimmed = raw.trim()
  if (!trimmed) return '未知战甲'
  if (zhDict) {
    const bySuit = zhDict[`/Lotus/Language/Suits/${trimmed}Name`]
    if (bySuit) return sanitizeGameMarkup(bySuit)
  }
  return trimmed
}

// ==================== 3. 沉沦之地（Descents / Descendia）21 层词表 ====================

export const DESCENT_TYPE_ZH_MAP: Record<string, string> = {
  DT_INTERCEPTION: '拦截',
  DT_EXTERMINATE: '歼灭',
  DT_DEFENSE: '防御',
  DT_CAPTURE: '捕获',
  DT_ALCHEMY: '元素转换',
  DT_EXCAVATION: '挖掘',
  DT_NETRACELLS: '衰退室',
  DT_SHRINE_DEFENSE: '祭坛防御',
  DT_SABOTAGE_HIVE: '清巢破坏',
  DT_SABOTAGE_DEFENSE: '破坏防御',
  DT_INFESTED_SALVAGE: 'Infested 资源回收',
  DT_PRESURE_GAUGE: '压力计校准',
  DT_PRESSURE_GAUGE: '压力计校准',
  DT_BREAK_TARGETS: '摧毁目标',
  DT_COLLECTION: '物资收集',
  DT_RACE: '竞速试炼',
  DT_MIMICS: '拟态伏击',
  DT_LOOT: '宝藏房',
  DT_LOOT_CREATURES: '寻宝猎捕',
  DT_UNIQUE: '特殊试炼',
  DT_BOSS: '头目战',
  DT_PROTOFRAME: '原型战甲节点',
}

export const DESCENT_CHALLENGE_ZH_MAP: Record<string, string> = {
  // 7 / 14 / 21 关键原型战甲节点
  Wisp: 'Wisp（第 7 层节点）',
  Harrow: 'Harrow（第 14 层节点）',
  Devil: '罗瑟 · 恶魔领主（第 21 层）',
  Uriel: '罗瑟 · 恶魔领主（第 21 层）',
  // Boss 层
  Octopede: '断肢接肢怪',
  Phorid: 'Phorid',
  '99TankP2': 'H-09 艾弗旺坦克',
  ArchonNira: '执行官 Nira',
  ArchonAmar: '执行官 Amar',
  ArchonBoreal: '执行官 Boreal',
  ArbitersNightmareLawyer: '仲裁仲裁官幻影',
  // 常规 / 特殊试炼与词条
  Sentients: 'Sentient 侵袭',
  HorseCombatOnly: '仅限凯骏骑战',
  ArbitrationDrones: '仲裁无人机护盾',
  BasicMimics: '拟态潜伏',
  SecuritySpin: '激光扫射阵列',
  JadeGuardian: '翠玉守卫强化',
  HardShell: '坚壳护甲',
  RangedArcadiaOnly: '远程自动街机弹幕',
  Sunlight: '灼日与暗影交替',
  Darkness: '深渊暗域',
  FireAndIce: '冰火双极强化',
  MineField: '高爆雷区',
  BasicLoot: '战利品宝库',
  BasicLootCreatures: '宝藏生物追猎',
  BasicRace: '限时竞速',
  BasicBreakTargets: '目标摧毁试炼',
  Manics: '狂躁 Grineer 突袭',
  VeryToxic: '剧毒侵蚀',
  UnseenFoes: '隐形强敌',
  BlitzLeech: '冲击吸能卓越者',
  SlipAndSlide: '极滑地面',
  HordeWeakpoints: '蜂群弱点强化',
  VoidAberration: '虚空界影追猎',
  ShockingLeech: '电击吸能强化',
  FreezeInShoot: '冰封狙击',
  GrenadesOnly: '仅限手雷作战',
  FieryTrailRollers: '烈焰滚轮群',
  NarmerPhobia: '合一众恐惧领域',
  HeavyWeaponsOnly: '仅限重型武器',
  PoisonGas: '毒气弥漫',
  Escapist: '逃逸增援',
  ToxicFire: '毒火混伤',
  PowerHouse: '能量增幅',
  GiantRealm: '巨化领域',
  NullifierOnly: '虚能罩大队',
  FieryTrail: '烈焰尾迹',
  FireChain: '火链封锁',
  SpikeCeiling: '尖刺坠顶',
  GlassMaker: '玻璃匠晶化',
  Juggernauts: '巨兽狂潮',
}

export const DESCENT_AURA_ZH_MAP: Record<string, string> = {
  CoHHorseAura: '凯骏骑战限定',
  DisableSelfReviveAura: '禁用自主复活',
  CoHArbitrationSupportAura: '仲裁无人机支援',
  CoHSecuritySpinAura: '旋转激光警戒',
  JadeGuardianEnhancementAura: '翠玉光束强化',
  HardShellEnhancementAura: '坚壳减伤护甲',
  CoHArcadeAutomataAura: '慢速球形弹幕',
  DarknessAura: '深渊暗域视野受限',
  SunlightAura: '炽烈日光灼烧',
  FireAndIceEnhancementAura: '冰火双重强化',
  CoHMineFieldAura: '密集地雷阵',
  CoHVoidAberrationAura: '虚空界影侵蚀',
  ToxicLeechEnhancementAura: '剧毒吸血光环',
  CoHUnseenFoesAura: '隐身敌人潜行',
  BlitzLeechEnhancementAura: '震荡吸血光环',
  CoHSlipAndSlideAura: '低摩擦滑行地面',
  GenericFortifiedFoesWeakpointAura: '非弱点高额减伤',
  ShockingLeechEnhancementAura: '电击吸能光环',
  FreezeNShootEnhancementAura: '冰封狙击强化',
  GrenadeSpawnAura: '手雷补给生成',
  GrenadesOnlyAura: '仅限手雷武器',
  FieryTrailAura: '烈焰路径灼烧',
  CoHNarmerPhobiaAura: '合一众恐惧光环',
  HeavyWeaponSpawnAura: '重型武器补给',
  HeavyWeaponsOnlyAura: '仅限重型武器',
  PoisonGasAura: '剧毒迷雾',
  CoHEscapistAura: '敌人高速逃逸',
  ToxicFireEnhancementAura: '毒火复合强化',
  PowerHouseEnhancementAura: '敌方能量增幅',
  GiantRealmAura: '巨型化强化',
  CoHSpikeOrbAura: '尖刺球体障碍',
  FireChainAura: '火焰锁链',
  GlassMakerAura: '玻璃化无敌护盾',
  CoHNemesisAura: '宿敌强袭',
}

export function translateDescentType(rawType: string | undefined | null): string {
  if (!rawType) return '试炼关卡'
  const key = rawType.trim().toUpperCase()
  return DESCENT_TYPE_ZH_MAP[key] ?? '特殊试炼'
}

export function translateDescentChallenge(rawChallenge: string | undefined | null): string {
  if (!rawChallenge) return '常规挑战'
  const trimmed = rawChallenge.trim()
  if (DESCENT_CHALLENGE_ZH_MAP[trimmed]) {
    return DESCENT_CHALLENGE_ZH_MAP[trimmed]
  }
  const stripped = trimmed.replace(/^NC_/, '')
  if (DESCENT_CHALLENGE_ZH_MAP[stripped]) {
    return DESCENT_CHALLENGE_ZH_MAP[stripped]
  }
  return '特殊挑战词条'
}

export function translateDescentAura(rawAuraPath: string): string {
  const seg = stripLotusPath(rawAuraPath)
  if (DESCENT_AURA_ZH_MAP[seg]) {
    return DESCENT_AURA_ZH_MAP[seg]
  }
  return '战场光环效果'
}

// ==================== 4. 区域与平原赏金（Hex 队友 / 隔离库 / 轮次奖励） ====================

export const HEX_ALLY_ZH_MAP: Record<string, string> = {
  '/Lotus/Types/Gameplay/1999Wf/ProtoframeAllies/AmirAllyAgent': '阿米尔',
  '/Lotus/Types/Gameplay/1999Wf/ProtoframeAllies/AoiAllyAgent': '碧',
  '/Lotus/Types/Gameplay/1999Wf/ProtoframeAllies/ArthurAllyAgent': '亚瑟',
  '/Lotus/Types/Gameplay/1999Wf/ProtoframeAllies/EleanorAllyAgent': '埃莉诺',
  '/Lotus/Types/Gameplay/1999Wf/ProtoframeAllies/LettieAllyAgent': '莱蒂',
  '/Lotus/Types/Gameplay/1999Wf/ProtoframeAllies/QuincyAllyAgent': '昆西',
}

export function translateHexAlly(rawAlly: string | undefined | null): string | null {
  if (!rawAlly) return null
  const direct = HEX_ALLY_ZH_MAP[rawAlly.trim()]
  if (direct) return direct
  const seg = stripLotusPath(rawAlly).replace(/AllyAgent$/i, '')
  const byName: Record<string, string> = {
    Amir: '阿米尔',
    Aoi: '碧',
    Arthur: '亚瑟',
    Eleanor: '埃莉诺',
    Lettie: '莱蒂',
    Quincy: '昆西',
  }
  return byName[seg] ?? null
}

export const DEIMOS_VAULT_CHAMBER_ZH_MAP: Record<string, string> = {
  ChamberA: 'A 室',
  ChamberB: 'B 室',
  ChamberC: 'C 室',
}

/** 轮次 A/B/C 合一众/平原特色奖励（键名对应 dict.zh.json） */
export const BOUNTY_ROTATION_FEATURED_KEYS: Record<BountyRotation, readonly { key: string; fallback: string }[]> = {
  A: [
    { key: '/Lotus/Language/Suits/SentientSystemsComponentName', fallback: 'Caliban 系统' },
    { key: '/Lotus/Language/Weapons/ArchonWhipName', fallback: '蝰首骨妖' },
  ],
  B: [
    { key: '/Lotus/Language/Suits/SentientChassisComponentName', fallback: 'Caliban 机体' },
    { key: '/Lotus/Language/Weapons/ArchonDualDaggersName', fallback: '赤炎流星' },
  ],
  C: [
    { key: '/Lotus/Language/Suits/SentientHelmetComponentName', fallback: 'Caliban 头部神经光元' },
    { key: '/Lotus/Language/Weapons/ArchonTridentName', fallback: '雷霆暴君' },
  ],
}

/** 魔胎之境隔离库轮次 A/B/C 特色奖励 */
export const VAULT_ROTATION_FEATURED_KEYS: Record<BountyRotation, readonly { key: string; fallback: string }[]> = {
  A: [{ key: '/Lotus/Language/Weapons/InfSniperRifleBarrel', fallback: '孢丝感染枪 枪管' }],
  B: [{ key: '/Lotus/Language/Weapons/InfSniperRifleReceiver', fallback: '孢丝感染枪 枪机' }],
  C: [{ key: '/Lotus/Language/Weapons/InfSniperRifleStock', fallback: '孢丝感染枪 枪托' }],
}

export function resolveFeaturedRotationRewards(
  rot: BountyRotation | null,
  zhDict: Record<string, string> | null,
  isVault = false,
): string[] {
  if (!rot) return []
  const entries = isVault
    ? VAULT_ROTATION_FEATURED_KEYS[rot]
    : BOUNTY_ROTATION_FEATURED_KEYS[rot]
  return entries.map(({ key, fallback }) => {
    const hit = zhDict?.[key]
    return hit ? sanitizeGameMarkup(hit) : fallback
  })
}
