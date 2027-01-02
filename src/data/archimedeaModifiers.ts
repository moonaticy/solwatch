/**
 * 科研模块（深层科研 / 时光科研）高危词条元数据与精简描述清洗工具
 *
 * 覆盖深层科研（解剖圣所）与时光科研（霍瓦尼亚 1999，含 Update 44 新增词条）中
 * 最容易破坏配装循环的高危任务偏差、风险变量与个人修饰。
 * 未知的未来官方新增词条将平稳回退为普通中性词条，绝不抛错。
 */

export type HighRiskModifierCategory =
  | 'transference'
  | 'energy'
  | 'ability'
  | 'gearSurvival'
  | 'missionHazard'

export interface HighRiskModifierRule {
  category: HighRiskModifierCategory
  label: string
  /** 英文内部 Key / 官英关键词（匹配前自动忽略大小写、空格、下划线与连字符） */
  enPatterns: readonly string[]
  /** 官中名称关键词（大小写无关） */
  zhPatterns: readonly string[]
}

const HIGH_RISK_MODIFIER_RULES: readonly HighRiskModifierRule[] = [
  {
    category: 'transference',
    label: '传识/指挥官受限',
    enPatterns: [
      'transferencedistortion',
      'transferencestatic',
      'transference',
      'operatorlockout',
      'operatorless',
      'nooperator',
      'operator',
    ],
    zhPatterns: ['传识失真', '传识', '指挥官'],
  },
  {
    category: 'energy',
    label: '能量封锁与耗尽',
    enPatterns: [
      'energyexhaustion',
      'exhaustion',
      'energystarved',
      'constricted',
      'energydrain',
      'energystarvation',
      'energyreduction',
      'maxenergy',
    ],
    zhPatterns: ['能量耗尽', '能量缩减', '能量上限', '紧缩', '能量枯竭', '能量流失'],
  },
  {
    category: 'ability',
    label: '技能封锁与施法惩罚',
    enPatterns: [
      'powerless',
      'abilitylockout',
      'abilityoverload',
      'voidenergyoverload',
      'energyoverload',
      'framecurse',
      'abilitycurse',
      'noabilities',
      'sealedabilities',
    ],
    zhPatterns: ['无力', '50', '技能禁用', '技能过载', '技能超载', '战甲诅咒', '咒甲减益', '技能封锁'],
  },
  {
    category: 'gearSurvival',
    label: '装备/同伴/护甲/治疗限制',
    enPatterns: [
      'gearembargo',
      'gearless',
      'nogear',
      'nopets',
      'petless',
      'nocompanion',
      'nocompanions',
      'fracturedarmor',
      'armorless',
      'noarmor',
      'reducedarmor',
      'incurable',
      'withering',
      'nohealing',
    ],
    zhPatterns: [
      '装备禁令',
      '携带装备限制',
      '禁止携带',
      '禁止同伴',
      '破损护甲',
      '护甲',
      '无法治疗',
      '无法治愈',
      '不可治愈',
    ],
  },
  {
    category: 'missionHazard',
    label: '高危任务偏差与风险',
    enPatterns: [
      'vampyricliminus',
      'vampiricliminus',
      'voidaberration',
      'liminus',
      'heavywarfare',
      'disruptivesounds',
      'vamprock',
      'vampirerock',
      'myopicmunitions',
    ],
    zhPatterns: ['吸血阴魂', '吸血界影', '重型武器', '重装作战', '吸血摇滚', '近视弹药', '短视'],
  },
]

function normalizeAsciiCompact(input: string): string {
  return input.toLowerCase().replace(/[\s_-]+/g, '')
}

/**
 * 判定单个科研词条（英文内部 Key 或官方中文名称）是否属于高危拆配装词条。
 * - 大小写无关，同时兼容带空格英文名（如 "Transference Distortion"）与驼峰内部 Key（如 "TransferenceDistortion"）；
 * - 若未来官方新增未命中词条，平稳返回 false 回退为普通词条，绝不报错。
 */
export function isHighRiskArchimedeaModifier(
  keyOrName: string | null | undefined,
): boolean {
  if (typeof keyOrName !== 'string') return false
  const trimmed = keyOrName.trim()
  if (!trimmed) return false

  const lower = trimmed.toLowerCase()
  const compact = normalizeAsciiCompact(trimmed)

  for (const rule of HIGH_RISK_MODIFIER_RULES) {
    for (const en of rule.enPatterns) {
      if (compact.includes(en)) return true
    }
    for (const zh of rule.zhPatterns) {
      if (lower.includes(zh.toLowerCase())) return true
    }
  }

  return false
}

/**
 * 同时检查科研词条对象的 id（英文内部 Key）与 name（官中名）是否命中高危词条。
 */
export function isHighRiskModifierEntry(modifier: {
  id?: string | null
  name?: string | null
}): boolean {
  return (
    isHighRiskArchimedeaModifier(modifier.id) ||
    isHighRiskArchimedeaModifier(modifier.name)
  )
}

/**
 * 清洗科研词条官中描述中的富文本标签、颜色控制符与多余换行，
 * 输出适合卡片内单行紧凑直显的精简机制说明（完整原文仍交由 ModifierTooltip 悬停阅读）。
 */
export function formatConciseModifierDesc(desc?: string | null): string {
  if (typeof desc !== 'string') return ''
  const raw = desc.trim()
  if (!raw) return ''

  const cleaned = raw
    // 清除 Warframe 富文本尖括号控制符与图标标记（如 <DT_FIRE>、<COLOR_...>、<b>）
    .replace(/<[^>]+>/g, '')
    // 清除十六进制颜色前缀/控制符（如 ^#FF0000 或 [#FFFFFF]）
    .replace(/\^?#[0-9a-fA-F]{6}\b/g, '')
    // 清除残留未替换的占位符（如 |VAL|）
    .replace(/\|[A-Za-z0-9_]+\|/g, '')
    // 清除控制字符（保留常规换行用于下一步归并）
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    // 将显式换行归并为自然中文分隔，避免直接粘连两句话
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^[\s•·\-—]+/, '').trim())
    .filter((line) => line.length > 0)
    .join(' ')
    // 归并连续空白，去掉中文标点前后多余空格
    .replace(/\s+/g, ' ')
    .replace(/\s*([，。；：！？、])\s*/g, '$1')
    .trim()

  return cleaned
}
