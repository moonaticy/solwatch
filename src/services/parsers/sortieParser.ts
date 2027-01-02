/**
 * 每日突击（Sorties）解析层
 * 硬性规范：必须将头目代码（SORTIE_BOSS_*）与环境词条代码（SORTIE_MODIFIER_*）
 * 通过简中字典及 src/i18n/zh-CN.ts 完整映射为规范简体中文，界面严禁出现全大写英文内部代号。
 */

import {
  translateMissionType,
  translateSortieBoss,
  translateSortieModifier,
} from '../../i18n/zh-CN'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type { RawWorldState, SortieData, SortieStageItem } from './types'

const STAGE_LEVEL_RANGES = ['Lv.50-60', 'Lv.65-80', 'Lv.80-100'] as const

export function parseSortie(
  worldState: RawWorldState | null | undefined,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
): SortieData | null {
  const sorties = Array.isArray(worldState?.Sorties) ? worldState.Sorties : []
  if (sorties.length === 0) return null

  const activeSortie =
    sorties.find((s) => {
      const exp = parseMongoDateMs(s?.Expiry)
      return exp === null || exp > nowMs
    }) ?? sorties[0]

  if (!activeSortie) return null

  const activationMs = parseMongoDateMs(activeSortie.Activation)
  const expiryMs = parseMongoDateMs(activeSortie.Expiry)
  const bossInfo = translateSortieBoss(activeSortie.Boss, zhDict)

  const variants = Array.isArray(activeSortie.Variants)
    ? activeSortie.Variants
    : []

  const stages: SortieStageItem[] = variants.map((variant, idx) => {
    const nodeInfo = resolveNodeInfo(variant?.node, exportRegions, zhDict)
    const missionType = variant?.missionType
      ? translateMissionType(variant.missionType, zhDict)
      : nodeInfo.missionType
    const modifierText = translateSortieModifier(variant?.modifierType, zhDict)

    return {
      stageIndex: idx + 1,
      levelRange: STAGE_LEVEL_RANGES[idx] ?? `阶段 ${idx + 1}`,
      missionType,
      nodeCode: nodeInfo.nodeCode,
      nodeName: nodeInfo.nodeName,
      planetName: nodeInfo.planetName,
      modifierText,
    }
  })

  return {
    id: activeSortie._id?.$oid ?? 'current-sortie',
    bossName: bossInfo.name,
    faction: bossInfo.faction,
    activationMs,
    expiryMs,
    stages,
  }
}
