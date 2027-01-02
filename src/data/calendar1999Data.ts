/**
 * 1999 日历专属本地化数据真源：
 * 1. 六人组 & 圆桌会成员全部 10 个固定生日（按 1999 非闰年 1..365 天精确对齐）；
 * 2. 六人组覆写（Hex Overrides / /Lotus/Upgrades/Calendar/*）简中名称、归属与效果说明词表
 *    （因 DE 官方 Public Export 的 ExportUpgrades.json 未导出 /Lotus/Upgrades/Calendar/* 节点，
 *    此处提供完整简中真源与兜底关键词翻译，杜绝英文原名或路径泄漏）；
 * 3. 1999 日历任务（Calendar1999）加载前兜底关键词汉化。
 */

import type { Calendar1999SeasonCode } from '../services/parsers/types'

export interface Calendar1999BirthdayDef {
  /** 1999 年内第几天（1..365，非闰年） */
  dayOfYear: number
  season: Calendar1999SeasonCode
  dateLabel: string
  name: string
  englishName: string
  warframe: string
  group: '六人组' | '圆桌会'
}

export const CALENDAR_1999_BIRTHDAYS: readonly Calendar1999BirthdayDef[] = [
  // 冬季（1–3 月）
  {
    dayOfYear: 1,
    season: 'CST_WINTER',
    dateLabel: '1月1日',
    name: '卡娅',
    englishName: 'Kaya',
    warframe: 'Nova',
    group: '圆桌会',
  },
  {
    dayOfYear: 45,
    season: 'CST_WINTER',
    dateLabel: '2月14日',
    name: '莱蒂',
    englishName: 'Lettie',
    warframe: 'Trinity',
    group: '六人组',
  },
  {
    dayOfYear: 74,
    season: 'CST_WINTER',
    dateLabel: '3月15日',
    name: '米涅瓦',
    englishName: 'Minerva',
    warframe: 'Saryn',
    group: '圆桌会',
  },
  // 春季（4–6 月）
  {
    dayOfYear: 143,
    season: 'CST_SPRING',
    dateLabel: '5月23日',
    name: '阿米尔',
    englishName: 'Amir',
    warframe: 'Volt',
    group: '六人组',
  },
  {
    dayOfYear: 166,
    season: 'CST_SPRING',
    dateLabel: '6月15日',
    name: '弗莱尔',
    englishName: 'Flare',
    warframe: 'Temple',
    group: '圆桌会',
  },
  // 夏季（7–9 月）
  {
    dayOfYear: 191,
    season: 'CST_SUMMER',
    dateLabel: '7月10日',
    name: '葵',
    englishName: 'Aoi',
    warframe: 'Mag',
    group: '六人组',
  },
  // 秋季（10–12 月）
  {
    dayOfYear: 306,
    season: 'CST_AUTUMN',
    dateLabel: '11月2日',
    name: '埃莉诺',
    englishName: 'Eleanor',
    warframe: 'Nyx',
    group: '六人组',
  },
  {
    dayOfYear: 307,
    season: 'CST_AUTUMN',
    dateLabel: '11月3日',
    name: '亚瑟',
    englishName: 'Arthur',
    warframe: 'Excalibur',
    group: '六人组',
  },
  {
    dayOfYear: 338,
    season: 'CST_AUTUMN',
    dateLabel: '12月4日',
    name: '昆西',
    englishName: 'Quincy',
    warframe: 'Cyte-09',
    group: '六人组',
  },
  {
    dayOfYear: 355,
    season: 'CST_AUTUMN',
    dateLabel: '12月21日',
    name: '维利米尔',
    englishName: 'Velimir',
    warframe: 'Frost',
    group: '圆桌会',
  },
]

export function getBirthdaysForSeason(
  season: Calendar1999SeasonCode | null,
): readonly Calendar1999BirthdayDef[] {
  if (!season) return []
  return CALENDAR_1999_BIRTHDAYS.filter((b) => b.season === season)
}

export function getBirthdayByDayOfYear(
  dayOfYear: number,
): Calendar1999BirthdayDef | null {
  return CALENDAR_1999_BIRTHDAYS.find((b) => b.dayOfYear === dayOfYear) ?? null
}

export interface Calendar1999UpgradeZhEntry {
  name: string
  description: string
  owner?: string
}

/**
 * 1999 六人组覆写（Hex Overrides）简中名称与效果说明（键为末段标识，不区分大小写匹配）
 */
const CALENDAR_UPGRADE_ZH_ENTRIES: Record<string, Calendar1999UpgradeZhEntry> =
  {
    // 能量与技能类
    EnergyRestoration: {
      name: '浓缩咖啡',
      description: '每秒持续恢复能量',
      owner: '阿米尔',
    },
    EnergyOrbToAbilityRange: {
      name: '能量增幅',
      description: '拾取能量球后提升技能范围',
      owner: '葵',
    },
    EnergyOrbToAbilityStrength: {
      name: '能量涌动',
      description: '拾取能量球后提升技能强度',
      owner: '葵',
    },
    EnergyOrbToAbilityDuration: {
      name: '能量延续',
      description: '拾取能量球后提升技能持续时间',
      owner: '葵',
    },
    SharedFreeAbilityEveryXCasts: {
      name: '节流共享',
      description: '每施放数次技能后，下一次技能免消耗并与队友共享',
      owner: '莱蒂',
    },
    FreeAbilityEveryXCasts: {
      name: '免费施法',
      description: '每施放数次技能后，下一次技能不消耗能量',
      owner: '莱蒂',
    },
    AbilityStrength: {
      name: '技能强度提升',
      description: '提升战甲技能强度',
    },
    AbilityEfficiency: {
      name: '技能效率提升',
      description: '提升战甲技能效率',
    },
    AbilityRange: {
      name: '技能范围提升',
      description: '提升战甲技能范围',
    },
    AbilityDuration: {
      name: '技能持续提升',
      description: '提升战甲技能持续时间',
    },
    CastSpeed: {
      name: '迅捷施法',
      description: '提升技能施放速度',
      owner: '阿米尔',
    },
    CastingSpeed: {
      name: '迅捷施法',
      description: '提升技能施放速度',
      owner: '阿米尔',
    },

    // 护盾、生命与防御类
    OvershieldCap: {
      name: '强化壁垒',
      description: '提高过载护盾上限，击杀敌人回复护盾',
      owner: '葵',
    },
    ShieldRecharge: {
      name: '护盾充能',
      description: '加快护盾充能速度并缩短充能延迟',
      owner: '葵',
    },
    ExplodingHealthOrbs: {
      name: '爆裂生命球',
      description: '拾取生命球时引爆周围敌人造成范围伤害',
      owner: '莱蒂',
    },
    HealthRestoration: {
      name: '生命复苏',
      description: '每秒持续恢复生命值',
      owner: '莱蒂',
    },
    HealthRegen: {
      name: '生命再生',
      description: '每秒持续恢复生命值',
      owner: '莱蒂',
    },
    ArmorBoost: {
      name: '重甲防护',
      description: '提升战甲护甲值',
      owner: '亚瑟',
    },
    DamageReduction: {
      name: '伤害减免',
      description: '降低受到的伤害',
    },
    RadiationProcOnTakeDamage: {
      name: '灵能反馈',
      description: '受到伤害时有几率释放辐射冲击波',
      owner: '埃莉诺',
    },
    StatusImmunity: {
      name: '异常免疫',
      description: '获得异常状态抵抗与净化效果',
      owner: '莱蒂',
    },
    ReviveSpeed: {
      name: '紧急救护',
      description: '大幅提升复活队友速度',
      owner: '莱蒂',
    },

    // 机动与跑酷类
    SpeedBuffsWhenAirborne: {
      name: '滞空加速',
      description: '在空中时获得移动、射速或攻击速度增益',
      owner: '阿米尔',
    },
    ParkourVelocity: {
      name: '跑酷加速',
      description: '提升跑酷与子弹跳速度',
      owner: '阿米尔',
    },
    SprintSpeed: {
      name: '疾跑加速',
      description: '提升冲刺移动速度',
      owner: '阿米尔',
    },
    BulletJumpElectricity: {
      name: '蓄电弹跳',
      description: '子弹跳落地后短时间附加电击伤害',
      owner: '阿米尔',
    },
    DynamoJump: {
      name: '蓄电弹跳',
      description: '子弹跳落地后短时间附加电击伤害',
      owner: '阿米尔',
    },

    // 近战与枪械输出类
    MeleeAttackSpeed: {
      name: '毫不留情',
      description: '提升近战攻击速度',
      owner: '亚瑟',
    },
    MeleeDamage: {
      name: '利刃强击',
      description: '提升近战武器伤害',
      owner: '亚瑟',
    },
    MeleeCritChance: {
      name: '近战暴击',
      description: '提升近战暴击几率',
      owner: '亚瑟',
    },
    MeleeCombo: {
      name: '连击延续',
      description: '提升近战连击计数与持续时间',
      owner: '亚瑟',
    },
    FireRate: {
      name: '急速倾泻',
      description: '提升武器射速',
      owner: '阿米尔',
    },
    ReloadSpeed: {
      name: '快速装填',
      description: '提升武器装填速度',
      owner: '昆西',
    },
    AmmoEfficiency: {
      name: '弹药效率',
      description: '提升武器弹药效率，降低弹药消耗',
      owner: '昆西',
    },
    Multishot: {
      name: '多重射击',
      description: '提升武器多重射击几率',
      owner: '昆西',
    },
    WeakpointDamage: {
      name: '弱点狙击',
      description: '提升命中敌人弱点时的伤害',
      owner: '昆西',
    },
    HeadshotDamage: {
      name: '精准爆头',
      description: '提升爆头伤害',
      owner: '昆西',
    },
    CritChance: {
      name: '致命一击',
      description: '提升武器暴击几率',
      owner: '昆西',
    },
    CritDamage: {
      name: '暴击增伤',
      description: '提升武器暴击伤害',
      owner: '昆西',
    },
    StatusChance: {
      name: '异常增幅',
      description: '提升触发几率',
      owner: '埃莉诺',
    },
    StatusDuration: {
      name: '异常延续',
      description: '延长异常状态持续时间',
      owner: '埃莉诺',
    },
    CorrosiveDamage: {
      name: '腐蚀附魔',
      description: '武器攻击附加腐蚀伤害',
    },
    MagneticDamage: {
      name: '磁力附魔',
      description: '武器攻击附加磁力伤害',
      owner: '葵',
    },
    ToxinDamage: {
      name: '毒素附魔',
      description: '武器攻击附加毒素伤害',
      owner: '埃莉诺',
    },
    HeatDamage: {
      name: '火焰附魔',
      description: '武器攻击附加火焰伤害',
    },
    ColdDamage: {
      name: '冰冻附魔',
      description: '武器攻击附加冰冻伤害',
    },
    ElectricityDamage: {
      name: '电击附魔',
      description: '武器攻击附加电击伤害',
      owner: '阿米尔',
    },
    RadiationDamage: {
      name: '辐射附魔',
      description: '武器攻击附加辐射伤害',
      owner: '埃莉诺',
    },
    ViralDamage: {
      name: '病毒附魔',
      description: '武器攻击附加病毒伤害',
    },
    BlastDamage: {
      name: '爆炸附魔',
      description: '武器攻击附加爆炸伤害',
    },
    GasDamage: {
      name: '毒气附魔',
      description: '武器攻击附加毒气伤害',
    },
  }

const CALENDAR_UPGRADE_ZH_LOWER_MAP = new Map<
  string,
  Calendar1999UpgradeZhEntry
>(
  Object.entries(CALENDAR_UPGRADE_ZH_ENTRIES).map(([k, v]) => [
    k.toLowerCase(),
    v,
  ]),
)

const UPGRADE_TOKEN_ZH: ReadonlyArray<readonly [RegExp, string]> = [
  [/Overshield/gi, '过载护盾'],
  [/Shield/gi, '护盾'],
  [/HealthOrb/gi, '生命球'],
  [/EnergyOrb/gi, '能量球'],
  [/Health/gi, '生命'],
  [/Energy/gi, '能量'],
  [/Restoration|Regen/gi, '恢复'],
  [/AbilityRange/gi, '技能范围'],
  [/AbilityStrength/gi, '技能强度'],
  [/AbilityDuration/gi, '技能持续'],
  [/AbilityEfficiency/gi, '技能效率'],
  [/FreeAbility/gi, '免费技能'],
  [/Ability/gi, '技能'],
  [/MeleeAttackSpeed/gi, '近战攻速'],
  [/AttackSpeed/gi, '攻速'],
  [/FireRate/gi, '射速'],
  [/ReloadSpeed/gi, '装填速度'],
  [/Melee/gi, '近战'],
  [/Primary/gi, '主要武器'],
  [/Secondary/gi, '次要武器'],
  [/Exploding/gi, '爆裂'],
  [/Radiation/gi, '辐射'],
  [/Electricity|Electric/gi, '电击'],
  [/Corrosive/gi, '腐蚀'],
  [/Magnetic/gi, '磁力'],
  [/Toxin/gi, '毒素'],
  [/Viral/gi, '病毒'],
  [/Blast/gi, '爆炸'],
  [/Heat/gi, '火焰'],
  [/Cold/gi, '冰冻'],
  [/Gas/gi, '毒气'],
  [/Proc/gi, '触发'],
  [/OnTakeDamage/gi, '受击时'],
  [/OnKill/gi, '击杀时'],
  [/OnHeadshot/gi, '爆头时'],
  [/WhenAirborne|Airborne/gi, '滞空时'],
  [/SpeedBuffs|Speed/gi, '速度增益'],
  [/Weakpoint/gi, '弱点'],
  [/Headshot/gi, '爆头'],
  [/CritChance/gi, '暴击几率'],
  [/CritDamage/gi, '暴击伤害'],
  [/StatusChance/gi, '触发几率'],
  [/Damage/gi, '伤害'],
  [/Armor/gi, '护甲'],
  [/Ammo/gi, '弹药'],
  [/Cap/gi, '上限'],
  [/Shared/gi, '共享'],
  [/EveryXCasts/gi, '周期施法'],
  [/To/gi, '转'],
]

export function lookupCalendarUpgradeFallback(
  upgradePath: string,
): Calendar1999UpgradeZhEntry {
  const seg = upgradePath.split('/').pop() ?? upgradePath
  const direct = CALENDAR_UPGRADE_ZH_LOWER_MAP.get(seg.toLowerCase())
  if (direct) return direct

  // 兜底关键词合成简中，避免出现纯英文驼峰名
  let text = seg.replace(/^Calendar(?:Upgrade|Override)?/i, '')
  for (const [re, zh] of UPGRADE_TOKEN_ZH) {
    text = text.replace(re, zh)
  }
  const cleaned = text.replace(/[A-Za-z0-9_]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (cleaned) {
    return {
      name: cleaned,
      description: '霍瓦尼亚任务季节覆写增益',
    }
  }
  return {
    name: '季节覆写增益',
    description: '霍瓦尼亚任务专属增益',
  }
}

/**
 * 1999 日历任务（Calendar1999）在 ExportChallenges 尚未就绪时的兜底简中解析，
 * 正常情况下优先由 ExportChallenges.json + dict.zh.json 呈现 100% 官中标题与精确数量描述。
 */
export function humanizeCalendarChallengeFallbackZh(challengePath: string): {
  title: string
  description: string
} {
  const seg = challengePath.split('/').pop() ?? ''
  const lower = seg.toLowerCase()

  const diffLabel = lower.endsWith('hard')
    ? '（高难）'
    : lower.endsWith('medium')
      ? '（中等）'
      : lower.endsWith('easy')
        ? '（基础）'
        : ''

  if (lower.includes('killtank')) {
    return {
      title: `摧毁 H-09 艾弗旺坦克${diffLabel}`,
      description: '在霍瓦尼亚任务中摧毁 H-09 艾弗旺坦克',
    }
  }
  if (lower.includes('destroyprops') || lower.includes('breakcontainers')) {
    return {
      title: `破坏霍瓦尼亚容器${diffLabel}`,
      description: '在霍瓦尼亚任务中破坏储物容器与可破坏物件',
    }
  }
  if (lower.includes('openlockers')) {
    return {
      title: `开启储物柜${diffLabel}`,
      description: '在霍瓦尼亚任务中开启储物柜',
    }
  }
  if (lower.includes('kill')) {
    const enemy = lower.includes('techrot')
      ? '科腐者'
      : lower.includes('scaldra')
        ? '炽蛇军'
        : '敌人'
    const method = lower.includes('melee')
      ? '使用近战武器'
      : lower.includes('abilities') || lower.includes('ability')
        ? '使用战甲技能'
        : lower.includes('primary')
          ? '使用主要武器'
          : lower.includes('secondary')
            ? '使用次要武器'
            : lower.includes('headshot') || lower.includes('weakpoint')
              ? '命中弱点'
              : ''
    return {
      title: `${method ? `${method}击杀${enemy}` : `击杀${enemy}`}${diffLabel}`,
      description: `在霍瓦尼亚任务中${method}击杀${enemy}`,
    }
  }

  return {
    title: `1999 日历任务${diffLabel}`,
    description: '完成霍瓦尼亚 1999 日历待办挑战',
  }
}
