/**
 * 虚空裂缝「模式 + 纪元 → 星域」联动过滤规则配置表
 * 独立集中维护，方便日后游戏版本更新（新增星域或调整裂缝池）时快速扩展。
 */

import type { VoidTierCode } from '../i18n/zh-CN'
import type { FissureCategory } from '../services/parsers/types'

/** 虚空裂缝下拉框中直接隐藏的无常规裂缝星域（双衍王境 / 圣殿 / 霍瓦尼亚 / 天王星比邻星） */
export const EXCLUDED_FISSURE_PLANET_KEYS: readonly string[] = [
  'Duviri',
  'RelayStationSanctuary',
  'Hollvania',
  'UranusProxima',
]

/** 虚空风暴仅有效的 6 个比邻星 */
export const VALID_PROXIMA_PLANET_KEYS: readonly string[] = [
  'EarthProxima',
  'VenusProxima',
  'SaturnProxima',
  'NeptuneProxima',
  'PlutoProxima',
  'VeilProxima',
]

/** 虚空风暴模式下禁用的遗物纪元（安魂 / 全能） */
export const VOID_STORM_DISABLED_TIERS: readonly VoidTierCode[] = [
  'VoidT5',
  'VoidT6',
]

export interface TierPlanetRule {
  regular: readonly string[]
  proxima: readonly string[]
}

/**
 * 各遗物纪元允许出现的常规星图与九重天比邻星（使用 starChartIndex.ts 中的稳定 planetKey）
 */
export const FISSURE_TIER_PLANET_RULES: Record<VoidTierCode, TierPlanetRule> = {
  // 古纪
  VoidT1: {
    regular: ['Earth', 'Venus', 'Mercury', 'Mars', 'Phobos', 'Deimos', 'Ceres', 'Void'],
    proxima: ['EarthProxima', 'VenusProxima'],
  },
  // 前纪
  VoidT2: {
    regular: ['Mars', 'Phobos', 'Deimos', 'Ceres', 'Jupiter', 'Europa', 'Saturn', 'Void'],
    proxima: ['VenusProxima', 'SaturnProxima', 'NeptuneProxima'],
  },
  // 中纪
  VoidT3: {
    regular: ['Deimos', 'Jupiter', 'Europa', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'Void', 'Lua'],
    proxima: ['SaturnProxima', 'NeptuneProxima', 'PlutoProxima'],
  },
  // 后纪
  VoidT4: {
    regular: ['Uranus', 'Neptune', 'Pluto', 'Eris', 'Sedna', 'Void', 'Lua'],
    proxima: ['PlutoProxima', 'VeilProxima'],
  },
  // 安魂
  VoidT5: {
    regular: ['KuvaFortress'],
    proxima: [],
  },
  // 全能
  VoidT6: {
    regular: ['Lua', 'Deimos', 'Zariman', 'TauRegion'],
    proxima: [],
  },
}

const EXCLUDED_SET = new Set<string>(EXCLUDED_FISSURE_PLANET_KEYS)
const VALID_PROXIMA_SET = new Set<string>(VALID_PROXIMA_PLANET_KEYS)

/**
 * 判断某个星域是否允许在当前「裂缝模式 + 遗物纪元」组合下显示
 */
export function isPlanetAllowedForFissure(
  planetKey: string,
  isProxima: boolean,
  mode: FissureCategory | 'ANY',
  tierCode: VoidTierCode | 'ANY',
): boolean {
  if (EXCLUDED_SET.has(planetKey)) {
    return false
  }

  // 模式隔离：普通/钢铁隐藏所有比邻星；虚空风暴仅保留 6 个有效比邻星
  if (mode === 'normal' || mode === 'steel-path') {
    if (isProxima) return false
  } else if (mode === 'void-storm') {
    if (!isProxima || !VALID_PROXIMA_SET.has(planetKey)) return false
  } else if (isProxima && !VALID_PROXIMA_SET.has(planetKey)) {
    return false
  }

  // 纪元收窄
  if (tierCode !== 'ANY') {
    const rule = FISSURE_TIER_PLANET_RULES[tierCode]
    if (isProxima) {
      return rule.proxima.includes(planetKey)
    }
    return rule.regular.includes(planetKey)
  }

  return true
}
