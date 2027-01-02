/**
 * 六大基础集团任务（Syndicate Missions）解析器
 * 过滤钢铁防线、均衡仲裁者、中枢苏达、佩兰数列、血色面纱、新世间。
 */

import { getNextBeijing8amMs, parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { resolveNodeInfo } from './nodeResolver'
import type {
  BaseSyndicateTag,
  RawWorldState,
  SyndicateGroupItem,
  SyndicateMissionNodeItem,
  SyndicatesData,
} from './types'

export interface BaseSyndicateMeta {
  tag: BaseSyndicateTag
  name: string
  shortName: string
}

export const BASE_SYNDICATE_LIST: readonly BaseSyndicateMeta[] = [
  { tag: 'SteelMeridianSyndicate', name: '钢铁防线', shortName: '钢铁' },
  { tag: 'ArbitersSyndicate', name: '均衡仲裁者', shortName: '仲裁' },
  { tag: 'CephalonSudaSyndicate', name: '中枢苏达', shortName: '苏达' },
  { tag: 'PerrinSyndicate', name: '佩兰数列', shortName: '佩兰' },
  { tag: 'RedVeilSyndicate', name: '血色面纱', shortName: '血色' },
  { tag: 'NewLokaSyndicate', name: '新世间', shortName: '新世间' },
]

export const BASE_SYNDICATE_TAG_SET = new Set<string>(
  BASE_SYNDICATE_LIST.map((s) => s.tag),
)

export const DEFAULT_WATCHED_SYNDICATES: readonly BaseSyndicateTag[] = [
  'SteelMeridianSyndicate',
  'ArbitersSyndicate',
  'CephalonSudaSyndicate',
]

export function isBaseSyndicateTag(val: unknown): val is BaseSyndicateTag {
  return typeof val === 'string' && BASE_SYNDICATE_TAG_SET.has(val)
}

export function parseSyndicates(
  worldState: RawWorldState | null,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  nowMs: number,
): SyndicatesData {
  if (!worldState) {
    return {
      groups: [],
      expiryMs: getNextBeijing8amMs(nowMs),
      isUnsupportedSource: false,
    }
  }

  const rawList = Array.isArray(worldState.SyndicateMissions)
    ? worldState.SyndicateMissions
    : []

  const rawByTag = new Map<string, (typeof rawList)[number]>()
  for (const entry of rawList) {
    if (entry && typeof entry.Tag === 'string' && BASE_SYNDICATE_TAG_SET.has(entry.Tag)) {
      rawByTag.set(entry.Tag, entry)
    }
  }

  if (rawByTag.size === 0) {
    return {
      groups: [],
      expiryMs: getNextBeijing8amMs(nowMs),
      isUnsupportedSource: true,
    }
  }

  const groups: SyndicateGroupItem[] = []
  let earliestExpiryMs: number | null = null

  for (const meta of BASE_SYNDICATE_LIST) {
    const raw = rawByTag.get(meta.tag)
    if (!raw) continue

    const activationMs = parseMongoDateMs(raw.Activation)
    const expiryMs = parseMongoDateMs(raw.Expiry)
    if (expiryMs !== null && expiryMs > nowMs) {
      if (earliestExpiryMs === null || expiryMs < earliestExpiryMs) {
        earliestExpiryMs = expiryMs
      }
    }

    const rawNodes = Array.isArray(raw.Nodes) ? raw.Nodes : []
    const missions: SyndicateMissionNodeItem[] = rawNodes
      .filter((code): code is string => typeof code === 'string' && code.length > 0)
      .map((nodeCode) => {
        const info = resolveNodeInfo(nodeCode, exportRegions, zhDict)
        return {
          nodeCode,
          nodeName: info.nodeName,
          planetName: info.planetName,
          missionType: info.missionType,
          faction: info.faction,
        }
      })

    groups.push({
      tag: meta.tag,
      name: meta.name,
      shortName: meta.shortName,
      activationMs,
      expiryMs,
      missions,
    })
  }

  return {
    groups,
    expiryMs: earliestExpiryMs ?? getNextBeijing8amMs(nowMs),
    isUnsupportedSource: false,
  }
}
