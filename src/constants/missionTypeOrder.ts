/**
 * 全站唯一「好任务优先」任务类型排序真源与平原赏金任务归类映射
 *
 * 固定置顶顺序：歼灭 → 捕获 → 救援 → 防御 → 生存 → 其余任务类型
 * 全站所有任务类型选择器（虚空裂缝筛选/默认/高亮、三大赏金大/子栏筛选与高亮、
 * 设置抽屉提醒规则编辑器）统一消费本模块，避免各处顺序打架。
 */

import type { OpenWorldBountyJob } from '../types/endgame'

export const PRIORITY_MISSION_TYPE_LABELS: readonly string[] = [
  '歼灭',
  '捕获',
  '救援',
  '防御',
  '生存',
]

const PRIORITY_MISSION_RANK = new Map<string, number>(
  PRIORITY_MISSION_TYPE_LABELS.map((label, idx) => [label, idx]),
)

/**
 * 查询某任务类型中文标签的置顶顺位；非置顶项返回 -1
 */
export function getPriorityMissionRank(label: string): number {
  return PRIORITY_MISSION_RANK.get(label.trim()) ?? -1
}

/**
 * 统一比较两个任务类型中文标签：
 * 1. 置顶 5 项（歼灭 → 捕获 → 救援 → 防御 → 生存）永远按固定顺序排在最前；
 * 2. 若传入 activeSet，非置顶项优先排当前活跃任务；
 * 3. 其余按简体中文 localeCompare('zh-CN') 稳定排序。
 */
export function compareMissionTypeLabels(
  a: string,
  b: string,
  activeSet?: ReadonlySet<string>,
): number {
  const rankA = getPriorityMissionRank(a)
  const rankB = getPriorityMissionRank(b)
  if (rankA !== -1 && rankB !== -1) {
    return rankA - rankB
  }
  if (rankA !== -1) return -1
  if (rankB !== -1) return 1

  if (activeSet) {
    const aActive = activeSet.has(a) ? 0 : 1
    const bActive = activeSet.has(b) ? 0 : 1
    if (aActive !== bActive) return aActive - bActive
  }

  return a.localeCompare(b, 'zh-CN')
}

/**
 * 对任务类型字符串列表去重并按全站统一顺序排序
 */
export function sortMissionTypeLabels(
  labels: Iterable<string>,
  activeSet?: ReadonlySet<string>,
): string[] {
  const unique = new Set<string>()
  for (const raw of labels) {
    const trimmed = raw.trim()
    if (trimmed) unique.add(trimmed)
  }
  return Array.from(unique).sort((a, b) =>
    compareMissionTypeLabels(a, b, activeSet),
  )
}

/**
 * 对包含 label 字段的任务选项对象数组按全站统一顺序排序（如提醒规则编辑器）
 */
export function sortMissionTypeOptions<T extends { readonly label: string }>(
  options: readonly T[],
  activeLabels?: ReadonlySet<string>,
): T[] {
  return [...options].sort((a, b) =>
    compareMissionTypeLabels(a.label, b.label, activeLabels),
  )
}

/**
 * 平原赏金（夜灵平野 / 奥布山谷 / 魔胎之境）多阶段合约 → 语义任务归类标签
 *
 * 原则：
 * - 优先依据原始 `jobType` 路径精确归类，离线或兜底态再依据中文标题关键词匹配；
 * - 明确对应传统任务模式的合约归入 `歼灭 / 捕获 / 救援 / 防御 / 刺杀 / 挖掘 / 破坏 / 间谍`；
 * - 无法硬套传统任务类型的多阶段合约保留清晰语义归类（如 `隔离库 / 解放据点 / 伏击 / 净化 / 物资回收 / 资源搜集 / 协助幸存者`），
 *   兜底归为 `综合合约`，绝不强行误标。
 */
export function resolvePlainBountyMissionTag(
  job: Pick<OpenWorldBountyJob, 'category' | 'title' | 'jobType'>,
): string {
  if (job.category === 'vault') return '隔离库'

  const jt = (job.jobType ?? '').trim()
  if (jt) {
    // 1. 夜灵平野（Eidolon）
    if (jt.includes('/Eidolon/')) {
      if (jt.endsWith('BountyExt')) return '歼灭'
      if (
        jt.endsWith('BountyCap') ||
        jt.endsWith('BountyCapOne') ||
        jt.endsWith('BountyCapTwo')
      ) {
        return '捕获'
      }
      if (jt.endsWith('BountyResc')) return '救援'
      if (jt.endsWith('BountyAss')) return '刺杀'
      if (jt.endsWith('BountySab')) return '破坏'
      if (jt.endsWith('BountyLib')) return '解放据点'
      if (jt.endsWith('BountyCache') || jt.endsWith('BountyTheft')) {
        return '物资回收'
      }
    }

    // 2. 奥布山谷（Venus / Solaris）
    if (jt.includes('/Venus/')) {
      if (jt.endsWith('Exterminate')) return '歼灭'
      if (jt.endsWith('Defense')) return '防御'
      if (jt.endsWith('Assassinate')) return '刺杀'
      if (jt.endsWith('Excavation')) return '挖掘'
      if (jt.endsWith('Spy')) return '间谍'
      if (jt.endsWith('Ambush')) return '伏击'
      if (jt.endsWith('Caches') || jt.endsWith('Recovery')) return '物资回收'
      if (jt.endsWith('Resource')) return '资源搜集'
    }

    // 3. 魔胎之境（InfestedMicroplanet / Deimos）
    if (jt.includes('/InfestedMicroplanet/')) {
      if (jt.includes('AreaDefense')) return '防御'
      if (jt.includes('Assassinate')) return '刺杀'
      if (jt.includes('Excavate')) return '挖掘'
      if (jt.includes('Purify')) return '净化'
      if (jt.includes('KeyPieces')) return '物资回收'
      if (jt.includes('Survivor')) return '协助幸存者'
    }
  }

  // 兜底：基于官方简中标题语义匹配
  const title = job.title.trim()
  if (title.includes('隔离库')) return '隔离库'
  if (title.includes('捕获')) return '捕获'
  if (title.includes('救援') || title.includes('营救')) return '救援'
  if (title.includes('宰杀') || title.includes('歼灭')) return '歼灭'
  if (title.includes('防御') || title.includes('重夺领地') || title.includes('岗哨')) {
    return '防御'
  }
  if (title.includes('刺杀')) return '刺杀'
  if (title.includes('破坏')) return '破坏'
  if (title.includes('挖掘') || title.includes('开采') || title.includes('考古')) {
    return '挖掘'
  }
  if (title.includes('间谍') || title.includes('特工的下落')) return '间谍'
  if (title.includes('伏击')) return '伏击'
  if (title.includes('据点')) return '解放据点'
  if (title.includes('回收') || title.includes('器物') || title.includes('遗物')) {
    return '物资回收'
  }

  return '综合合约'
}

/**
 * 判断某项子栏任务配置是否已覆盖总栏，并计算当前生效列表（子覆盖父，默认继承）
 */
export function resolveInheritedMissionList(
  parentList: readonly string[],
  childList: readonly string[] | null | undefined,
): {
  effective: readonly string[]
  isOverridden: boolean
  isInheritingParent: boolean
} {
  if (childList !== null && childList !== undefined) {
    return {
      effective: childList,
      isOverridden: true,
      isInheritingParent: false,
    }
  }
  return {
    effective: parentList,
    isOverridden: false,
    isInheritingParent: parentList.length > 0,
  }
}

/**
 * 赏金子栏「仅显示任务」继承计算：
 * - 子栏有勾选（length > 0）时，以子栏为准（已覆盖总栏）
 * - 子栏为空时，继承总栏临时筛选
 */
export function resolveInheritedMissionFilter(
  parentSelected: readonly string[],
  childSelected: readonly string[],
): {
  effective: readonly string[]
  isOverridden: boolean
  isInheritingParent: boolean
} {
  if (childSelected.length > 0) {
    return {
      effective: childSelected,
      isOverridden: true,
      isInheritingParent: false,
    }
  }
  return {
    effective: parentSelected,
    isOverridden: false,
    isInheritingParent: parentSelected.length > 0,
  }
}

export function toggleStringInList(
  list: readonly string[],
  value: string,
): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value]
}
