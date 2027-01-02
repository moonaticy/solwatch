/**
 * 警报与入侵高频奖励兜底简中词表与高价值判定工具
 * 仅在 browse.wf 实时物品解析器与 dict.zh.json 尚未命中时生效，杜绝界面漏出 /Lotus/... 原始路径。
 */

import { humanizeItemTypeFallback, sanitizeGameMarkup } from '../i18n/zh-CN'
import type { ZhDictMap } from '../services/api/staticCache'

function normalizeItemPath(raw: string): string {
  return raw
    .trim()
    .replace(/^\/Lotus\/StoreItems\//i, '/Lotus/')
}

/** 精确路径（去除 /StoreItems/ 后）→ 简中名称 */
export const INVASION_REWARD_EXACT_FALLBACK: Record<string, string> = {
  // 高频集团入侵材料
  '/Lotus/Types/Items/Research/EnergyComponent': '费德隆',
  '/Lotus/Types/Items/Research/ChemComponent': '爆燃喷射器',
  '/Lotus/Types/Items/Research/BioComponent': '突变原聚合物',
  '/Lotus/Types/Items/MiscItems/Alertium': '泥炭萃取物',
  '/Lotus/Types/Items/MiscItems/ArgonCrystal': '氩结晶',
  '/Lotus/Types/Items/MiscItems/ControlModule': '控制模块',
  '/Lotus/Types/Items/MiscItems/Gallium': '镓',
  '/Lotus/Types/Items/MiscItems/Morphics': '非晶态合金',
  '/Lotus/Types/Items/MiscItems/NeuralSensor': '神经传感器',
  '/Lotus/Types/Items/MiscItems/Neurode': '神经元',
  '/Lotus/Types/Items/MiscItems/OrokinCell': '奥罗金电池',
  '/Lotus/Types/Items/MiscItems/OxiumAlloy': '奥席金属',
  '/Lotus/Types/Items/MiscItems/Tellurium': '碲',
  '/Lotus/Types/Items/MiscItems/Kuva': '赤毒',
  '/Lotus/Types/Items/MiscItems/Endo': '内融核心',
  '/Lotus/Types/Items/MiscItems/VoidTraces': '虚空光体',
  '/Lotus/Types/Items/MiscItems/KavatGene': '库娃遗传密码',
  '/Lotus/Types/Items/MiscItems/InfestedAladCoordinate': '异融 Alad V 导航坐标',
  '/Lotus/Types/Items/MiscItems/Forma': 'Forma',

  // 高价值蓝图与连接器
  '/Lotus/Types/Recipes/Components/OrokinReactorBlueprint': '奥罗金反应堆 蓝图',
  '/Lotus/Types/Recipes/Components/OrokinCatalystBlueprint': '奥罗金催化剂 蓝图',
  '/Lotus/Types/Recipes/Components/FormaBlueprint': 'Forma 蓝图',
  '/Lotus/Types/Recipes/Components/UtilityUnlockerBlueprint': '特殊功能槽连接器 蓝图',
  '/Lotus/Types/Recipes/Components/WeaponUtilityUnlockerBlueprint': '武器特殊功能槽连接器 蓝图',
  '/Lotus/Types/Items/MiscItems/OrokinReactor': '奥罗金反应堆',
  '/Lotus/Types/Items/MiscItems/OrokinCatalyst': '奥罗金催化剂',
  '/Lotus/Types/Items/MiscItems/UtilityUnlocker': '特殊功能槽连接器',
  '/Lotus/Types/Items/MiscItems/WeaponUtilityUnlocker': '武器特殊功能槽连接器',
  '/Lotus/Types/Items/MiscItems/RivenMod': '裂罅 Mod',

  // 幽灵 / 破坏者系列常见武器蓝图与部件
  '/Lotus/Types/Recipes/Weapons/WraithStrunBlueprint': '斯特朗 亡魂 蓝图',
  '/Lotus/Types/Recipes/Weapons/WraithTwinVipersBlueprint': '双子蝰蛇 亡魂 蓝图',
  '/Lotus/Types/Recipes/Weapons/WraithLatronBlueprint': '拉特昂 亡魂 蓝图',
  '/Lotus/Types/Recipes/Weapons/WraithKarakBlueprint': '卡拉克 亡魂 蓝图',
  '/Lotus/Types/Recipes/Weapons/WraithVulkarBlueprint': '火神 亡魂 蓝图',
  '/Lotus/Types/Recipes/Weapons/WraithViperBlueprint': '蝰蛇 亡魂 蓝图',
  '/Lotus/Types/Recipes/Weapons/WraithMacheteBlueprint': '大砍刀 亡魂 蓝图',
  '/Lotus/Types/Recipes/Weapons/VandalDeraBlueprint': '德拉 破坏者 蓝图',
  '/Lotus/Types/Recipes/Weapons/VandalSnipetronBlueprint': '狙击特昂 破坏者 蓝图',
  '/Lotus/Types/Recipes/Weapons/VandalOpticorBlueprint': '奥堤克光子枪 破坏者 蓝图',
  '/Lotus/Types/Recipes/Weapons/VandalProvaBlueprint': '普罗沃 破坏者 蓝图',
  '/Lotus/Types/Recipes/Weapons/VandalSupraBlueprint': '苏普拉 破坏者 蓝图',
  '/Lotus/Types/Recipes/Weapons/SheevBlueprint': '希芙 蓝图',
}

/** 武器名关键词（用于幽灵/破坏者部件模糊兜底） */
const INVASION_WEAPON_NAME_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/Strun.*Wraith|Wraith.*Strun/i, '斯特朗 亡魂'],
  [/TwinVipers.*Wraith|Wraith.*TwinVipers/i, '双子蝰蛇 亡魂'],
  [/Latron.*Wraith|Wraith.*Latron/i, '拉特昂 亡魂'],
  [/Karak.*Wraith|Wraith.*Karak/i, '卡拉克 亡魂'],
  [/Vulkar.*Wraith|Wraith.*Vulkar/i, '火神 亡魂'],
  [/Viper.*Wraith|Wraith.*Viper/i, '蝰蛇 亡魂'],
  [/Dera.*Vandal|Vandal.*Dera/i, '德拉 破坏者'],
  [/Snipetron.*Vandal|Vandal.*Snipetron/i, '狙击特昂 破坏者'],
  [/Opticor.*Vandal|Vandal.*Opticor/i, '奥堤克光子枪 破坏者'],
  [/Prova.*Vandal|Vandal.*Prova/i, '普罗沃 破坏者'],
  [/Sheev/i, '希芙'],
]

const WEAPON_PART_SUFFIX_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/Blueprint$/i, '蓝图'],
  [/Barrel$/i, '枪管'],
  [/Receiver$/i, '枪机'],
  [/Stock$/i, '枪托'],
  [/Link$/i, '连接器'],
  [/Blade$/i, '刀刃'],
  [/Hilt$/i, '握柄'],
  [/Heatsink$/i, '散热器'],
]

/** 判断是否为高价值警报/入侵奖励（用于克制的语义高亮） */
export function isHighValueReward(itemType: string, displayName: string): boolean {
  const lowerPath = itemType.toLowerCase()
  const lowerName = displayName.toLowerCase()

  if (
    lowerPath.includes('orokinreactor') ||
    lowerPath.includes('orokincatalyst') ||
    lowerPath.includes('forma') ||
    lowerPath.includes('utilityunlocker') ||
    lowerPath.includes('riven') ||
    lowerPath.includes('wraith') ||
    lowerPath.includes('vandal') ||
    lowerPath.includes('sheev') ||
    lowerPath.includes('umbra') ||
    lowerPath.includes('archonshard')
  ) {
    return true
  }

  return (
    lowerName.includes('反应堆') ||
    lowerName.includes('催化剂') ||
    lowerName.includes('forma') ||
    lowerName.includes('特殊功能槽') ||
    lowerName.includes('裂罅') ||
    lowerName.includes('亡魂') ||
    lowerName.includes('破坏者') ||
    lowerName.includes('希芙') ||
    lowerName.includes('源力石')
  )
}

/**
 * 解析警报/入侵奖励物品简中名：
 * 1. 动态解析缓存（browse.wf / Baro 物品解析器）；
 * 2. 官方简中词典（zhDict）；
 * 3. 高频入侵/警报精确兜底词表；
 * 4. 幽灵/破坏者部件模糊拼接兜底；
 * 5. 最终可读化兜底（严禁返回 /Lotus/... 原始路径）。
 */
export function resolveAlertOrInvasionItemName(
  rawItemType: string,
  resolvedNames: Readonly<Record<string, string>>,
  zhDict: ZhDictMap | null,
): string {
  if (!rawItemType) return '未知奖励'
  const norm = normalizeItemPath(rawItemType)

  const dynamicHit = resolvedNames[rawItemType] ?? resolvedNames[norm]
  if (dynamicHit && !dynamicHit.includes('/Lotus/')) {
    return sanitizeGameMarkup(dynamicHit) || dynamicHit
  }

  const dictHit = zhDict?.[rawItemType] ?? zhDict?.[norm]
  if (dictHit && !dictHit.includes('/Lotus/')) {
    return sanitizeGameMarkup(dictHit) || dictHit
  }

  const exactFallback = INVASION_REWARD_EXACT_FALLBACK[norm]
  if (exactFallback) {
    return exactFallback
  }

  const lastSeg = norm.split('/').pop() ?? norm
  for (const [weaponRe, weaponZh] of INVASION_WEAPON_NAME_MAP) {
    if (weaponRe.test(lastSeg)) {
      for (const [partRe, partZh] of WEAPON_PART_SUFFIX_MAP) {
        if (partRe.test(lastSeg)) {
          return `${weaponZh} ${partZh}`
        }
      }
      return weaponZh
    }
  }

  // 常见资源关键词兜底
  if (/OrokinReactor/i.test(lastSeg)) {
    return /Blueprint/i.test(lastSeg) ? '奥罗金反应堆 蓝图' : '奥罗金反应堆'
  }
  if (/OrokinCatalyst/i.test(lastSeg)) {
    return /Blueprint/i.test(lastSeg) ? '奥罗金催化剂 蓝图' : '奥罗金催化剂'
  }
  if (/Forma/i.test(lastSeg)) {
    return /Blueprint/i.test(lastSeg) ? 'Forma 蓝图' : 'Forma'
  }
  if (/UtilityUnlocker/i.test(lastSeg)) {
    const isWeapon = /Weapon/i.test(lastSeg)
    const isBp = /Blueprint/i.test(lastSeg)
    return `${isWeapon ? '武器' : ''}特殊功能槽连接器${isBp ? ' 蓝图' : ''}`
  }
  if (/EnergyComponent/i.test(lastSeg)) return '费德隆'
  if (/ChemComponent/i.test(lastSeg)) return '爆燃喷射器'
  if (/BioComponent/i.test(lastSeg)) return '突变原聚合物'
  if (/MutagenMass/i.test(lastSeg)) return '突变原聚合物'
  if (/Fieldron/i.test(lastSeg)) return '费德隆'
  if (/DetoniteInjector/i.test(lastSeg)) return '爆燃喷射器'

  return humanizeItemTypeFallback(rawItemType)
}
