/**
 * 星图节点（SolNode / CrewBattleNode / HUB）统一简中解析工具
 * 结合 ExportRegions.json、dicts/zh.json 与本地 zh-CN.ts 兜底映射。
 */

import { lookupStarChartFallbackNode } from '../../data/starChartFallback'
import {
  RELAY_NODE_MAP,
  isInternalNodePlaceholder,
  lookupFallbackNodeMeta,
  lookupFallbackNodeName,
  stripLotusPath,
  translateFaction,
  translateMissionType,
  translatePlanet,
} from '../../i18n/zh-CN'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'

export interface ResolvedNodeInfo {
  nodeCode: string
  nodeName: string
  planetName: string
  missionType: string
  faction: string
  minEnemyLevel?: number
  maxEnemyLevel?: number
}

const FACTION_INDEX_FALLBACK: Record<number, string> = {
  0: 'Grineer',
  1: 'Corpus',
  2: 'Infested',
  3: '奥罗金',
  5: 'Sentient',
  6: '合一众',
  7: '低语者',
  8: '炽蛇军',
  9: '科腐者',
}

let cachedLowerDictRef: ZhDictMap | null = null
let cachedLowerDictMap: Map<string, string> | null = null

function getLowerDictMap(zhDict: ZhDictMap | null): Map<string, string> | null {
  if (!zhDict) return null
  if (zhDict === cachedLowerDictRef && cachedLowerDictMap) {
    return cachedLowerDictMap
  }
  const map = new Map<string, string>()
  for (const [k, v] of Object.entries(zhDict)) {
    if (typeof v === 'string' && v.trim()) {
      map.set(k.toLowerCase(), v.trim())
    }
  }
  cachedLowerDictRef = zhDict
  cachedLowerDictMap = map
  return map
}

function lookupDictText(
  zhDict: ZhDictMap | null,
  lowerDict: Map<string, string> | null,
  key: string | undefined | null,
): string | null {
  if (!key) return null
  const trimmed = key.trim()
  if (!trimmed) return null
  if (zhDict && zhDict[trimmed]) {
    return zhDict[trimmed].trim()
  }
  if (lowerDict) {
    const byLower = lowerDict.get(trimmed.toLowerCase())
    if (byLower) return byLower
  }
  return null
}

const warnedMissingNodes = new Set<string>()

function lookupNodeNameFromDict(
  zhDict: ZhDictMap | null,
  lowerDict: Map<string, string> | null,
  nodeCode: string,
  namePath: string | undefined,
  uniqueName: string | undefined,
): string | null {
  const candidates: Array<string | undefined | null> = [
    namePath,
    uniqueName,
    nodeCode,
  ]
  const suffix = namePath ? stripLotusPath(namePath) : ''
  if (suffix) {
    candidates.push(
      suffix,
      `/Lotus/Language/Locations/${suffix}`,
      `/Lotus/Language/SolarMap/${suffix}`,
      `/Lotus/Language/Missions/${suffix}`,
    )
  }

  for (const key of candidates) {
    const hit = lookupDictText(zhDict, lowerDict, key)
    if (hit && !isInternalNodePlaceholder(hit)) return hit
  }
  return null
}

function prettifyFallbackNodeName(raw: string): string {
  const seg = raw.includes('/') ? stripLotusPath(raw) : raw.trim()
  const crewMatch = seg.match(/^(?:[A-Za-z_]*?)Crew\s*Battle\s*Node\s*0*(\d+)$/i)
  if (crewMatch) {
    return `风暴航点 ${crewMatch[1]}`
  }
  return seg
}

export function resolveNodeInfo(
  nodeCode: string | undefined | null,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  regionIndex?: number | null,
): ResolvedNodeInfo {
  if (!nodeCode) {
    return {
      nodeCode: '',
      nodeName: '未知节点',
      planetName: '未知星域',
      missionType: '未知任务',
      faction: '未知派系',
    }
  }

  const relayHit = RELAY_NODE_MAP[nodeCode]
  if (relayHit) {
    return {
      nodeCode,
      nodeName: relayHit.relayName,
      planetName: relayHit.planetName,
      missionType: '中继站',
      faction: 'Tenno',
    }
  }

  const starChartFallback = lookupStarChartFallbackNode(nodeCode)
  const fallbackMeta = lookupFallbackNodeMeta(nodeCode, regionIndex)
  const region = exportRegions?.[nodeCode]
  if (!region) {
    if (starChartFallback) {
      return {
        nodeCode,
        nodeName: starChartFallback.nodeName,
        planetName: starChartFallback.planetName,
        missionType: starChartFallback.missionType,
        faction: starChartFallback.faction,
        minEnemyLevel: starChartFallback.minEnemyLevel,
        maxEnemyLevel: starChartFallback.maxEnemyLevel,
      }
    }
    if (fallbackMeta) {
      return {
        nodeCode,
        nodeName: fallbackMeta.nodeName,
        planetName: fallbackMeta.planetName,
        missionType: fallbackMeta.missionType,
        faction: fallbackMeta.faction,
      }
    }
    return {
      nodeCode,
      nodeName:
        lookupFallbackNodeName(nodeCode) ?? prettifyFallbackNodeName(nodeCode),
      planetName: '未知星域',
      missionType: '未知任务',
      faction: '未知派系',
    }
  }

  const lowerDict = getLowerDictMap(zhDict)
  const dictNodeName = lookupNodeNameFromDict(
    zhDict,
    lowerDict,
    nodeCode,
    region.name,
    region.uniqueName,
  )

  if (
    !dictNodeName &&
    zhDict &&
    Object.keys(zhDict).length > 0 &&
    !warnedMissingNodes.has(nodeCode)
  ) {
    warnedMissingNodes.add(nodeCode)
    console.warn('[nodeResolver] 简中词典未命中节点:', {
      nodeCode,
      name: region.name,
      uniqueName: region.uniqueName,
      systemName: region.systemName,
    })
  }

  const fallbackRealName =
    starChartFallback?.nodeName ??
    lookupFallbackNodeName(nodeCode, region.name) ??
    fallbackMeta?.nodeName ??
    null
  const rawNameClean =
    region.name && !isInternalNodePlaceholder(region.name)
      ? prettifyFallbackNodeName(region.name)
      : null
  const nodeName =
    dictNodeName ??
    fallbackRealName ??
    rawNameClean ??
    prettifyFallbackNodeName(region.name || nodeCode)

  const resolvedPlanet = translatePlanet(region.systemName, zhDict)
  const planetName =
    resolvedPlanet === '未知星域'
      ? (starChartFallback?.planetName ?? fallbackMeta?.planetName ?? resolvedPlanet)
      : resolvedPlanet

  const resolvedMission = region.missionName
    ? translateMissionType(region.missionName, zhDict)
    : '未知任务'
  const missionType =
    resolvedMission === '未知任务'
      ? (starChartFallback?.missionType ?? fallbackMeta?.missionType ?? resolvedMission)
      : resolvedMission

  let faction = '未知派系'
  if (region.faction || region.factionName) {
    faction = translateFaction(region.faction ?? region.factionName, zhDict)
  } else if (
    typeof region.factionIndex === 'number' &&
    region.factionIndex in FACTION_INDEX_FALLBACK
  ) {
    faction = FACTION_INDEX_FALLBACK[region.factionIndex]
  }
  if (faction === '未知派系') {
    faction = starChartFallback?.faction ?? fallbackMeta?.faction ?? faction
  }

  return {
    nodeCode,
    nodeName,
    planetName,
    missionType,
    faction,
    minEnemyLevel: region.minEnemyLevel ?? starChartFallback?.minEnemyLevel,
    maxEnemyLevel: region.maxEnemyLevel ?? starChartFallback?.maxEnemyLevel,
  }
}

export function resolveRelayLocation(
  nodeCode: string | undefined | null,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
): { relayName: string; planetName: string } {
  if (!nodeCode) {
    return { relayName: '未知中继站', planetName: '未知星域' }
  }
  const direct = RELAY_NODE_MAP[nodeCode]
  if (direct) {
    return direct
  }
  const resolved = resolveNodeInfo(nodeCode, exportRegions, zhDict)
  return {
    relayName: resolved.nodeName,
    planetName: resolved.planetName,
  }
}
