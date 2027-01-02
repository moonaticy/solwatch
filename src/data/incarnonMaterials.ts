/**
 * M7.5d：钢铁之路无尽回廊全部 45 把灵化之源（A–I 组）安装材料静态表
 *
 * 数据来源（100% 官方导出表核验，零运行时网络请求）：
 * - browse.wf/warframe-public-export-plus/ExportRecipes.json
 *   （/Lotus/Types/Items/MiscItems/IncarnonAdapters/UnlockerBlueprints/*IncarnonBlueprint）
 * - browse.wf/warframe-public-export-plus/ExportResources.json
 * - browse.wf/warframe-public-export-plus/dict.zh.json（Warframe 国际服官方简中译名）
 *
 * 注：苦栓（Pathos Clamp / DuviriDragonDropItem）已固定置顶并标记 isClamp: true。
 */

import { normalizeCircuitKey } from './circuitRotations'

export interface IncarnonMaterialItem {
  /** 官方国际服简中材料名（与 dict.zh.json 1:1 对齐） */
  name: string
  /** 所需数量 */
  count: number
  /** 是否为核心周常/双衍王境 Boss 掉落材料（苦栓） */
  isClamp?: boolean
}

export const INCARNON_MATERIALS_MAP: Readonly<
  Record<string, readonly IncarnonMaterialItem[]>
> = {
  // ==================== A 组 ====================
  braton: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '塔苏摩萃取物', count: 60 },
  ],
  lato: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '珍珠母石', count: 100 },
  ],
  skana: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '慧泉嫩芽', count: 80 },
  ],
  paris: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '日精灵瘦果', count: 60 },
  ],
  kunai: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '延凡草', count: 80 },
  ],

  // ==================== B 组 ====================
  boar: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '塔苏摩萃取物', count: 60 },
  ],
  gammacor: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '肉麦', count: 70 },
    { name: '哀灵精华', count: 80 },
  ],
  angstrum: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '肉麦', count: 70 },
    { name: '哀灵精华', count: 80 },
  ],
  gorgon: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '塔苏摩萃取物', count: 60 },
  ],
  anku: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '肉麦', count: 70 },
    { name: '律光鳞', count: 300 },
  ],

  // ==================== C 组 ====================
  bo: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '福烁草', count: 80 },
  ],
  latron: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '喉兽尖牙', count: 20 },
  ],
  furis: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '哀灵精华', count: 80 },
  ],
  furax: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '律光鳞', count: 300 },
  ],
  strun: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '塔苏摩萃取物', count: 60 },
  ],

  // ==================== D 组 ====================
  lex: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '慧珠', count: 150 },
  ],
  magistar: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '龙涎石', count: 150 },
  ],
  boltor: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '日精灵瘦果', count: 60 },
  ],
  bronco: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '珍珠母石', count: 100 },
  ],
  ceramicdagger: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '慧泉嫩芽', count: 80 },
  ],

  // ==================== E 组 ====================
  torid: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '喉兽尖牙', count: 20 },
  ],
  dualtoxocyst: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '延凡草', count: 80 },
  ],
  dualichor: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '福烁草', count: 80 },
  ],
  miter: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '塔苏摩萃取物', count: 60 },
  ],
  atomos: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '哀灵精华', count: 80 },
  ],

  // ==================== F 组 ====================
  ackandbrunt: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '律光鳞', count: 300 },
  ],
  soma: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '日精灵瘦果', count: 60 },
  ],
  vasto: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '慧珠', count: 150 },
  ],
  namisolo: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '龙涎石', count: 150 },
  ],
  burston: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '喉兽尖牙', count: 20 },
  ],

  // ==================== G 组 ====================
  zylok: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '珍珠母石', count: 100 },
  ],
  sibear: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '慧泉嫩芽', count: 80 },
  ],
  dread: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '密印髓质', count: 60 },
    { name: '塔苏摩萃取物', count: 60 },
  ],
  despair: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '瑶丛', count: 70 },
    { name: '日精灵瘦果', count: 60 },
  ],
  hate: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '喉兽尖牙', count: 20 },
  ],

  // ==================== H 组 ====================
  dera: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '延凡草', count: 80 },
    { name: '肉麦', count: 70 },
  ],
  sybaris: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '肉麦', count: 70 },
    { name: '慧珠', count: 150 },
  ],
  cestra: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '福烁草', count: 80 },
    { name: '慧珠', count: 150 },
  ],
  sicarus: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '珍珠母石', count: 100 },
    { name: '龙涎石', count: 150 },
  ],
  okina: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '喉兽尖牙', count: 20 },
    { name: '哀灵精华', count: 80 },
  ],

  // ==================== I 组 ====================
  vectis: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '延凡草', count: 80 },
    { name: '慧珠', count: 150 },
  ],
  stug: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '塔苏摩萃取物', count: 60 },
    { name: '龙涎石', count: 150 },
  ],
  ballistica: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '福烁草', count: 80 },
    { name: '日精灵瘦果', count: 60 },
  ],
  destreza: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '龙旋根', count: 70 },
    { name: '密印髓质', count: 60 },
  ],
  obex: [
    { name: '苦栓', count: 20, isClamp: true },
    { name: '珍珠母石', count: 100 },
    { name: '哀灵精华', count: 80 },
  ],
}

/** 按规范英文武器 Key 获取安装材料列表（未收录返回 null） */
export function getIncarnonMaterials(
  rawKey: string,
): readonly IncarnonMaterialItem[] | null {
  if (!rawKey) return null
  return INCARNON_MATERIALS_MAP[normalizeCircuitKey(rawKey)] ?? null
}
