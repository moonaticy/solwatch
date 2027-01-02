/**
 * 双科研（深层科研 Deep Archimedea / 时光科研 Temporal Archimedea）纯数据解析层
 * 数据源：worldState.php -> Conquests[]（CT_LAB / CT_HEX）
 * 词典优先级：远端 merged zhDict → 内置官方简中词库 ARCHIMEDEA_DICT_FALLBACK_ZH → CONQUEST_FALLBACK_ZH → 展示原始可读 Key（标记 isUnmapped）
 */

import { ARCHIMEDEA_DICT_FALLBACK_ZH } from '../../data/archimedeaDictFallback'
import {
  CONQUEST_FALLBACK_ZH,
  CONQUEST_RISK_TAG_ALIAS,
  CONQUEST_VARIABLE_TAG_ALIAS,
  CONQUEST_VARIABLE_VAL_REPLACEMENTS,
} from '../../i18n/endgame-zh-CN'
import {
  sanitizeGameMarkup,
  translateFaction,
  translateMissionType,
} from '../../i18n/zh-CN'
import type {
  ArchimedeaData,
  ArchimedeaKind,
  ArchimedeaMission,
  ArchimedeaModifier,
  ArchimedeaPairData,
  RawConquest,
} from '../../types/endgame'
import { parseMongoDateMs } from '../../utils/time'
import type { ZhDictMap } from '../api/staticCache'
import type { RawWorldState } from './types'

function lookupConquestEntry(
  zhDict: ZhDictMap | null,
  nameKey: string,
  descKey: string,
  rawTag: string,
  valReplacement?: string,
): ArchimedeaModifier {
  const dictName = zhDict?.[nameKey] ?? ARCHIMEDEA_DICT_FALLBACK_ZH[nameKey]
  const dictDesc = zhDict?.[descKey] ?? ARCHIMEDEA_DICT_FALLBACK_ZH[descKey]

  if (dictName) {
    let cleanedDesc = dictDesc ?? ''
    if (valReplacement && cleanedDesc) {
      cleanedDesc = cleanedDesc.replace(/\|val\|/gi, valReplacement)
    }
    return {
      id: rawTag,
      name: sanitizeGameMarkup(dictName),
      description: sanitizeGameMarkup(cleanedDesc),
    }
  }

  const fallbackHit = CONQUEST_FALLBACK_ZH[rawTag]
  if (fallbackHit) {
    return {
      id: rawTag,
      name: fallbackHit.name,
      description: fallbackHit.description,
    }
  }

  // 未收录的新版本词条绝不退化为笼统占位词，直接展示清晰可读的原始 Key 并标记 isUnmapped
  const readableKey = rawTag.trim() || 'UnknownModifier'
  return {
    id: readableKey,
    name: readableKey,
    description: '',
    isUnmapped: true,
  }
}

function resolveDeviation(
  rawTag: string | undefined,
  kind: ArchimedeaKind,
  zhDict: ZhDictMap | null,
): ArchimedeaModifier {
  if (!rawTag) {
    return { id: 'unknown', name: '标准偏差', description: '' }
  }
  const prefix = kind === 'temporal' ? 'HexConquest' : 'LabConquest'
  return lookupConquestEntry(
    zhDict,
    `/Lotus/Language/Conquest/MissionVariant_${prefix}_${rawTag}`,
    `/Lotus/Language/Conquest/MissionVariant_${prefix}_${rawTag}_Desc`,
    rawTag,
  )
}

function resolveRisk(
  rawTag: string,
  zhDict: ZhDictMap | null,
): ArchimedeaModifier {
  const locTag = CONQUEST_RISK_TAG_ALIAS[rawTag] ?? rawTag
  return lookupConquestEntry(
    zhDict,
    `/Lotus/Language/Conquest/Condition_${locTag}`,
    `/Lotus/Language/Conquest/Condition_${locTag}_Desc`,
    rawTag,
  )
}

function resolvePersonalModifier(
  rawTag: string,
  zhDict: ZhDictMap | null,
): ArchimedeaModifier {
  const locTag = CONQUEST_VARIABLE_TAG_ALIAS[rawTag] ?? rawTag
  const valReplacement = CONQUEST_VARIABLE_VAL_REPLACEMENTS[locTag]
  return lookupConquestEntry(
    zhDict,
    `/Lotus/Language/Conquest/PersonalMod_${locTag}`,
    `/Lotus/Language/Conquest/PersonalMod_${locTag}_Desc`,
    rawTag,
    valReplacement,
  )
}

function resolveConquestMissionType(
  rawMissionType: string | undefined,
  kind: ArchimedeaKind,
  zhDict: ZhDictMap | null,
): string {
  // 深层科研（解剖圣所）中的防御关卡实际为镜像防御（DualDefense）
  if (kind === 'deep' && rawMissionType === 'MT_DEFENSE') {
    const dual =
      zhDict?.['/Lotus/Language/Missions/MissionName_DualDefense'] ??
      ARCHIMEDEA_DICT_FALLBACK_ZH['/Lotus/Language/Missions/MissionName_DualDefense']
    return dual ? sanitizeGameMarkup(dual) : '镜像防御'
  }
  // 时光科研（霍瓦尼亚 1999）中的防御关卡实际为舞台防御（StageDefense）
  if (kind === 'temporal' && rawMissionType === 'MT_DEFENSE') {
    const stage =
      zhDict?.['/Lotus/Language/Missions/MissionName_StageDefense'] ??
      ARCHIMEDEA_DICT_FALLBACK_ZH['/Lotus/Language/Missions/MissionName_StageDefense']
    return stage ? sanitizeGameMarkup(stage) : '舞台防御'
  }
  return translateMissionType(rawMissionType, zhDict)
}

function parseSingleConquest(
  raw: RawConquest,
  kind: ArchimedeaKind,
  zhDict: ZhDictMap | null,
): ArchimedeaData {
  const titleKey =
    kind === 'temporal'
      ? '/Lotus/Language/1999Echoes/1999HexConquestNode'
      : '/Lotus/Language/Conquest/SolarMapLabConquestNode'
  const defaultTitle = kind === 'temporal' ? '时光科研' : '深层科研'
  const rawTitle = zhDict?.[titleKey] ?? ARCHIMEDEA_DICT_FALLBACK_ZH[titleKey]
  const title = rawTitle ? sanitizeGameMarkup(rawTitle) : defaultTitle

  const activationMs = parseMongoDateMs(raw.Activation)
  const expiryMs = parseMongoDateMs(raw.Expiry)

  const missions: ArchimedeaMission[] = (raw.Missions ?? []).map((m, idx) => {
    const normalDiff =
      m.difficulties?.find((d) => d.type === 'CD_NORMAL') ??
      m.difficulties?.[0]
    const hardDiff =
      m.difficulties?.find((d) => d.type === 'CD_HARD') ??
      m.difficulties?.[m.difficulties.length - 1]

    const deviationTag = hardDiff?.deviation ?? normalDiff?.deviation
    const normalRiskTags = normalDiff?.risks ?? []
    const eliteRiskTags = hardDiff?.risks ?? normalRiskTags

    return {
      stageIndex: idx + 1,
      missionType: resolveConquestMissionType(m.missionType, kind, zhDict),
      faction: translateFaction(m.faction, zhDict),
      deviation: resolveDeviation(deviationTag, kind, zhDict),
      normalRisks: normalRiskTags
        .filter((r): r is string => typeof r === 'string' && r.length > 0)
        .map((r) => resolveRisk(r, zhDict)),
      eliteRisks: eliteRiskTags
        .filter((r): r is string => typeof r === 'string' && r.length > 0)
        .map((r) => resolveRisk(r, zhDict)),
    }
  })

  const personalModifiers: ArchimedeaModifier[] = (raw.Variables ?? [])
    .filter((v): v is string => typeof v === 'string' && v.length > 0)
    .map((v) => resolvePersonalModifier(v, zhDict))

  return {
    kind,
    typeCode: raw.Type ?? (kind === 'temporal' ? 'CT_HEX' : 'CT_LAB'),
    title,
    activationMs,
    expiryMs,
    missions,
    personalModifiers,
    source: 'live',
  }
}

function selectActiveConquest(
  conquests: readonly RawConquest[],
  targetType: 'CT_LAB' | 'CT_HEX',
  nowMs: number,
): RawConquest | null {
  const matching = conquests.filter((c) => c?.Type === targetType)
  if (matching.length === 0) return null

  const active = matching.find((c) => {
    const act = parseMongoDateMs(c.Activation)
    const exp = parseMongoDateMs(c.Expiry)
    return act !== null && exp !== null && nowMs >= act && nowMs < exp
  })
  return active ?? matching[0]
}

export function parseArchimedea(
  worldState: RawWorldState | null | undefined,
  zhDict: ZhDictMap | null,
  nowMs: number,
): ArchimedeaPairData {
  const conquests = Array.isArray(worldState?.Conquests)
    ? worldState.Conquests
    : []

  const rawDeep = selectActiveConquest(conquests, 'CT_LAB', nowMs)
  const rawTemporal = selectActiveConquest(conquests, 'CT_HEX', nowMs)

  return {
    deep: rawDeep ? parseSingleConquest(rawDeep, 'deep', zhDict) : null,
    temporal: rawTemporal
      ? parseSingleConquest(rawTemporal, 'temporal', zhDict)
      : null,
  }
}
