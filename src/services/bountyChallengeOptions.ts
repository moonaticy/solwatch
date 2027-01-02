/**
 * M7.2b：区域赏金挑战条件与平原赏金目标奖励的动态提取与数字归一化工具
 *
 * 1. 动态数字归一化（normalizeChallengeTemplate）：
 *    将随阶位变动的具体数值（如「击杀 100 名敌人」「在 6 分钟内完成任务」「收集 3 个氩烯罐」「摧毁 16 个重型炮兵的弱点」）
 *    归一化为稳定的中文模板（「击杀敌人」「在限定时间内完成任务」「收集氩烯罐」「摧毁重型炮兵的弱点」），
 *    既用于下拉选项去重展示，也用于提醒引擎跨阶位精准匹配。
 * 2. 区域归类：
 *    综合 ExportChallenges.json + dict.zh.json 清洗结果、当前实盘 bounty-cycle 列表与静态中文兜底，
 *    按「扎里曼 / 解剖圣所 / 1999」分区域输出不重复的中文挑战列表。
 */

import { FORNAX_CHALLENGE_FALLBACK_ZH } from '../data/fornaxBountiesFallback'
import { sanitizeGameMarkup } from '../i18n/zh-CN'
import type {
  AreaBountyFilterArea,
  PlainBountyFilterPlain,
} from '../types/alerts'
import type {
  AreaBountiesData,
  ExportChallengesMap,
  FornaxBountiesData,
  OpenWorldBountiesData,
} from '../types/endgame'
import type { ZhDictMap } from './api/staticCache'

export type ConcreteAreaKey = Exclude<AreaBountyFilterArea, 'any'>
export type ExtendedBountyChallengeAreaKey = ConcreteAreaKey | 'fornax'

export interface BountySelectCandidate {
  value: string
  label: string
  keywords?: string
  group?: string
}

/**
 * 常见中文赏金挑战兜底词表（按区域归类，字典尚未就绪或离线时确保下拉列表完整可用）
 */
export const FALLBACK_AREA_CHALLENGES: Record<
  ConcreteAreaKey,
  readonly string[]
> = {
  zariman: [
    '在限定时间内完成任务',
    '唤醒并击败虚空天使',
    '找到并开启梅利卡控制台',
    '在不倒地的情况下完成任务',
    '找到扎里曼羽翎',
    '在不触发警报的情况下完成任务',
    '在未让防御目标护盾耗尽的情况下完成任务',
    '在携带虚空残余的情况下完成任务',
    '以指挥官身份击杀敌人',
    '通过近战击杀敌人',
    '通过技能击杀敌人',
    '通过爆头击杀敌人',
    '摧毁虚空容器',
    '拾取虚空能量球',
    '完成额外虚空裂缝封堵',
    '在不损失生命值的情况下完成任务',
  ],
  sanctum: [
    '击败虚空魔典',
    '找到声骸',
    '在不倒地的情况下完成任务',
    '在限定时间内完成任务',
    '激活低语石碑',
    '摧毁解剖圣所容器',
    '击杀卓越者',
    '击杀敌人',
    '摧毁重型炮兵的弱点',
    '以技能击杀敌人',
    '以近战击杀敌人',
    '在空中击杀敌人',
    '关闭虚空裂隙',
    '使用元素容器击杀敌人',
  ],
  hex: [
    '在限定时间内完成任务',
    '击杀科腐者',
    '击杀炽蛇军',
    '摧毁炽蛇军载具或弱点',
    '在地面或高处击杀敌人',
    '以技能击杀敌人',
    '以近战击杀敌人',
    '以爆头击杀敌人',
    '找到并打开技术腐坏保险箱',
    '摧毁霍瓦尼亚容器',
    '收集氩烯罐',
    '在不倒地的情况下完成任务',
    '施放战甲技能',
    '完成杀毒赏金',
  ],
}

const PLAIN_REWARD_PRESETS: Record<
  Exclude<PlainBountyFilterPlain, 'any'>,
  readonly { value: string; label: string; keywords?: string }[]
> = {
  cetus: [
    { value: 'Caliban', label: 'Caliban 部件', keywords: 'Caliban 系统 机体 头部' },
    { value: '执刑官', label: '执刑官武器', keywords: '蝰首骨妖 赤炎流星 雷霆暴君' },
    { value: '合一众', label: '合一众赏金', keywords: 'Narmer 合一众' },
    { value: '钢铁', label: '钢铁之路赏金', keywords: 'Lv100 钢铁' },
  ],
  solaris: [
    { value: 'Caliban', label: 'Caliban 部件', keywords: 'Caliban 系统 机体 头部' },
    { value: '执刑官', label: '执刑官武器', keywords: '蝰首骨妖 赤炎流星 雷霆暴君' },
    { value: '合一众', label: '合一众赏金', keywords: 'Narmer 合一众' },
    { value: '钢铁', label: '钢铁之路赏金', keywords: 'Lv100 钢铁' },
  ],
  deimos: [
    { value: '孢丝', label: '孢丝感染枪部件', keywords: '孢丝感染枪 枪管 枪机 枪托' },
    { value: '隔离库', label: '隔离库赏金', keywords: '隔离库 Vault 室' },
    { value: '无尽', label: '无尽挖掘赏金', keywords: '无尽 Endless' },
    { value: '钢铁', label: '钢铁之路赏金', keywords: 'Lv100 钢铁' },
  ],
}

const AREA_GROUP_LABEL: Record<ConcreteAreaKey, string> = {
  zariman: '扎里曼',
  sanctum: '解剖圣所',
  hex: '1999',
}

/**
 * 将挑战描述中的动态数字归一化为稳定可读的中文模板：
 * - 「在 6 分钟内完成任务」->「在限定时间内完成任务」
 * - 「击杀 100 名敌人」->「击杀敌人」
 * - 「收集 3 个氩烯罐」->「收集氩烯罐」
 * - 「摧毁 16 个重型炮兵的弱点」->「摧毁重型炮兵的弱点」
 */
export function normalizeChallengeTemplate(raw: string): string {
  let text = sanitizeGameMarkup(raw)
    .replace(/\|COUNT\|/gi, ' 0 ')
    .replace(/\r?\n/g, ' ')
    .trim()

  if (!text) return ''

  // 1. 常见时间限制短语规范化
  text = text
    .replace(/在\s*(?:\d+(?:\.\d+)?)\s*(?:分钟|分|秒钟|秒)内/g, '在限定时间内')
    .replace(/(?:\d+(?:\.\d+)?)\s*(?:分钟|分|秒钟|秒)内/g, '限定时间内')

  // 2. 常见「数字 + 量词」移除，保留自然中文动宾结构（避免将「波次」拆成「次」）
  text = text.replace(
    /(?<![A-Za-z0-9-])\d+(?:\.\d+)?\s*(?:名|个|处|次|只|台|座|把|根|枚|份|件|波(?!次)|轮|层|组|点|米|秒|分钟|%)/g,
    '',
  )

  // 3. 移除剩余孤立数字（保留 1999、H-09 等专有名词编号）
  text = text.replace(/(?<![A-Za-z0-9-])(?!1999\b)\d+(?:\.\d+)?(?![A-Za-z0-9-])/g, '')

  // 4. 清理中文之间的冗余空格与尾标点
  text = text
    .replace(/([\u4e00-\u9fa5])\s+([\u4e00-\u9fa5])/g, '$1$2')
    .replace(/\s{2,}/g, ' ')
    .replace(/[。；;，,\s]+$/g, '')
    .trim()

  return text
}

/**
 * 根据 ExportChallenges.json 的路径特征归类到对应区域（含熔城 Tau / TauFornax / TauMafiaBounties）
 */
export function classifyChallengePath(
  path: string,
): ExtendedBountyChallengeAreaKey | null {
  const lower = path.toLowerCase()
  if (lower.includes('/zariman')) return 'zariman'
  if (
    lower.includes('/entratilab') ||
    lower.includes('/sanctum') ||
    lower.includes('/albrecht')
  ) {
    return 'sanctum'
  }
  if (
    lower.includes('/1999') ||
    lower.includes('/hex') ||
    lower.includes('/hollvania') ||
    lower.includes('/vania')
  ) {
    return 'hex'
  }
  if (
    lower.includes('/challenges/tau/') ||
    lower.includes('/taufornax') ||
    lower.includes('/taumafiabounties')
  ) {
    return 'fornax'
  }
  return null
}

function extractMainChallengeLine(rawDesc: string): string {
  const lines = rawDesc
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  return lines.length > 0 ? lines[lines.length - 1] : rawDesc
}

export interface AreaChallengeCatalog {
  byArea: Record<ConcreteAreaKey, string[]>
  counts: Record<ConcreteAreaKey, number>
}

/**
 * 综合实盘赏金、ExportChallenges + dict.zh 与静态兜底，生成按区域归类且已数字归一化去重的中文挑战列表
 */
export function buildAreaChallengeCatalog(
  exportChallenges: ExportChallengesMap | null,
  zhDict: ZhDictMap | null,
  areaBounties: AreaBountiesData | null,
): AreaChallengeCatalog {
  const sets: Record<ConcreteAreaKey, Set<string>> = {
    zariman: new Set<string>(),
    sanctum: new Set<string>(),
    hex: new Set<string>(),
  }

  const pushCandidate = (area: ConcreteAreaKey, raw: string | undefined) => {
    if (!raw) return
    const normalized = normalizeChallengeTemplate(raw)
    if (
      normalized.length >= 2 &&
      normalized !== '赏金挑战' &&
      normalized !== '完成当前赏金附加目标'
    ) {
      sets[area].add(normalized)
    }
  }

  // 1. 优先收录当前实盘赏金中的真实挑战（保证场上正在跑的挑战必然排在前列）
  if (areaBounties) {
    for (const item of areaBounties.zariman.items) {
      pushCandidate('zariman', item.challengeDescription || item.challengeName)
    }
    for (const item of areaBounties.sanctum.items) {
      pushCandidate('sanctum', item.challengeDescription || item.challengeName)
    }
    for (const item of areaBounties.hex1999.items) {
      pushCandidate('hex', item.challengeDescription || item.challengeName)
    }
  }

  // 2. 从 ExportChallenges.json + dict.zh.json 自动提取对应区域的官方中文挑战
  if (exportChallenges && zhDict) {
    for (const [path, meta] of Object.entries(exportChallenges)) {
      const area = classifyChallengePath(path)
      if (!area || area === 'fornax') continue
      const rawDesc = meta.description ? zhDict[meta.description] : undefined
      const rawName = meta.name ? zhDict[meta.name] : undefined
      if (rawDesc) {
        pushCandidate(area, extractMainChallengeLine(rawDesc))
      } else if (rawName) {
        pushCandidate(area, rawName)
      }
    }
  }

  // 3. 补入静态兜底词表（去重，确保字典加载前/离线时选项同样完整）
  for (const area of ['zariman', 'sanctum', 'hex'] as const) {
    for (const fallback of FALLBACK_AREA_CHALLENGES[area]) {
      pushCandidate(area, fallback)
    }
  }

  const byArea: Record<ConcreteAreaKey, string[]> = {
    zariman: Array.from(sets.zariman),
    sanctum: Array.from(sets.sanctum),
    hex: Array.from(sets.hex),
  }

  return {
    byArea,
    counts: {
      zariman: byArea.zariman.length,
      sanctum: byArea.sanctum.length,
      hex: byArea.hex.length,
    },
  }
}

/**
 * 提取熔城赏金（Tau Fornax）已数字归一化去重的中文挑战目录，供 Phase 2 子栏筛选与提醒规则消费
 */
export function buildFornaxChallengeCatalog(
  fornaxBounties: FornaxBountiesData | null,
  exportChallenges: ExportChallengesMap | null = null,
  zhDict: ZhDictMap | null = null,
): string[] {
  const set = new Set<string>()
  const pushCandidate = (raw: string | undefined) => {
    if (!raw) return
    const normalized = normalizeChallengeTemplate(raw)
    if (
      normalized.length >= 2 &&
      normalized !== '赏金挑战' &&
      normalized !== '完成当前赏金附加目标'
    ) {
      set.add(normalized)
    }
  }

  if (fornaxBounties) {
    for (const hub of [
      fornaxBounties.casino,
      fornaxBounties.docks,
      fornaxBounties.junkyard,
    ]) {
      for (const item of hub.items) {
        pushCandidate(item.challengeDescription || item.challengeName)
      }
    }
  }

  if (exportChallenges && zhDict) {
    for (const [path, meta] of Object.entries(exportChallenges)) {
      if (classifyChallengePath(path) !== 'fornax') continue
      const rawDesc = meta.description ? zhDict[meta.description] : undefined
      const rawName = meta.name ? zhDict[meta.name] : undefined
      if (rawDesc) {
        pushCandidate(extractMainChallengeLine(rawDesc))
      } else if (rawName) {
        pushCandidate(rawName)
      }
    }
  }

  for (const fallback of Object.values(FORNAX_CHALLENGE_FALLBACK_ZH)) {
    pushCandidate(fallback.description || fallback.name)
  }

  return Array.from(set)
}

/**
 * 为区域赏金「挑战条件」SearchableSelect 生成选项列表（首项为「不限」）
 */
export function buildAreaChallengeSelectOptions(
  area: AreaBountyFilterArea,
  catalog: AreaChallengeCatalog,
  currentValue: string,
): BountySelectCandidate[] {
  const list: BountySelectCandidate[] = [{ value: '', label: '不限' }]
  const seen = new Set<string>()

  const areasToInclude: ConcreteAreaKey[] =
    area === 'any' ? ['zariman', 'sanctum', 'hex'] : [area]
  const showGroup = area === 'any'

  for (const areaKey of areasToInclude) {
    for (const text of catalog.byArea[areaKey]) {
      const dedupKey = text.toLowerCase()
      if (seen.has(dedupKey)) continue
      seen.add(dedupKey)
      list.push({
        value: text,
        label: text,
        group: showGroup ? AREA_GROUP_LABEL[areaKey] : undefined,
      })
    }
  }

  // 兼容旧版自定义手打关键词：若当前值不在候选中，保留为可选项防丢失
  const trimmedCurrent = currentValue.trim()
  if (trimmedCurrent && !seen.has(trimmedCurrent.toLowerCase())) {
    list.splice(1, 0, {
      value: trimmedCurrent,
      label: `${trimmedCurrent}（自定义）`,
    })
  }

  return list
}

/**
 * 为平原赏金「目标奖励 / 关键词」SearchableSelect 生成按平原联动的选项列表（首项为「不限」）
 */
export function buildPlainRewardSelectOptions(
  plain: PlainBountyFilterPlain,
  openWorldBounties: OpenWorldBountiesData | null,
  currentValue: string,
): BountySelectCandidate[] {
  const list: BountySelectCandidate[] = [{ value: '', label: '不限' }]
  const seen = new Set<string>()

  const pushOption = (
    value: string,
    label: string,
    keywords?: string,
    group?: string,
  ) => {
    const trimmed = value.trim()
    if (!trimmed) return
    const key = trimmed.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    list.push({ value: trimmed, label, keywords, group })
  }

  const targetPlains: Array<Exclude<PlainBountyFilterPlain, 'any'>> =
    plain === 'any' ? ['cetus', 'solaris', 'deimos'] : [plain]

  // 1. 常见目标奖励 / 类型预设
  for (const p of targetPlains) {
    for (const preset of PLAIN_REWARD_PRESETS[p]) {
      pushOption(preset.value, preset.label, preset.keywords, '常用目标')
    }
  }

  // 2. 并入当前实盘赏金的代表奖励标签与赏金中文标题
  if (openWorldBounties) {
    const hubByPlain = {
      cetus: openWorldBounties.cetus,
      solaris: openWorldBounties.vallis,
      deimos: openWorldBounties.cambion,
    } as const

    for (const p of targetPlains) {
      const hub = hubByPlain[p]
      for (const reward of hub.featuredRewards) {
        pushOption(reward, reward, hub.name, '当期代表奖励')
      }
      for (const job of hub.allJobs) {
        pushOption(job.title, job.title, hub.name, '当期赏金标题')
      }
    }
  }

  // 3. 兼容旧版自定义手打关键词
  const trimmedCurrent = currentValue.trim()
  if (trimmedCurrent && !seen.has(trimmedCurrent.toLowerCase())) {
    list.splice(1, 0, {
      value: trimmedCurrent,
      label: `${trimmedCurrent}（自定义）`,
    })
  }

  return list
}
