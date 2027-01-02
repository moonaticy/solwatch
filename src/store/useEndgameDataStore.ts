/**
 * M6 阶段 2：10 张新模块纯数据层 Zustand Store
 * 集中挂载清洗后的双科研、每周双轨（无尽回廊 / 沉沦之地）、三大区域赏金与三大平原赏金视图模型，
 * 供阶段 3 卡片 UI 直接按切片订阅，与现有 6 张主卡状态零耦合、零回归。
 */

import { create } from 'zustand'
import type {
  ArchimedeaPairData,
  ArchonHuntData,
  AreaBountiesData,
  CircuitData,
  DescendiaData,
  FornaxBountiesData,
  OpenWorldBountiesData,
} from '../types/endgame'
import {
  getNextWeeklyResetMs,
  getWeeklyCycleStartMs,
} from '../utils/weeklyReset'

export interface EndgameParseErrors {
  archimedea: string | null
  archonHunt: string | null
  circuit: string | null
  areaBounties: string | null
  openWorldBounties: string | null
  fornaxBounties: string | null
}

const EMPTY_ENDGAME_PARSE_ERRORS: EndgameParseErrors = {
  archimedea: null,
  archonHunt: null,
  circuit: null,
  areaBounties: null,
  openWorldBounties: null,
  fornaxBounties: null,
}

export interface EndgameDataSnapshot {
  archimedea: ArchimedeaPairData
  archonHunt: ArchonHuntData | null
  circuit: CircuitData
  descendia: DescendiaData
  areaBounties: AreaBountiesData
  openWorldBounties: OpenWorldBountiesData
  fornaxBounties: FornaxBountiesData
  isInitialLoading: boolean
  worldStateError: string | null
  bountyCycleError: string | null
  parseErrors: EndgameParseErrors
  lastUpdatedMs: number | null
}

export interface EndgameDataStoreState extends EndgameDataSnapshot {
  syncEndgameSnapshot: (
    snapshot: Omit<EndgameDataSnapshot, 'descendia'> & {
      descendia?: DescendiaData
    },
  ) => void
}

function createInitialSnapshot(nowMs: number): EndgameDataSnapshot {
  const weekStartMs = getWeeklyCycleStartMs(nowMs)
  const weekEndMs = getNextWeeklyResetMs(nowMs)

  return {
    archimedea: {
      deep: null,
      temporal: null,
    },
    archonHunt: null,
    circuit: {
      activationMs: weekStartMs,
      expiryMs: weekEndMs,
      normalWarframes: [],
      steelPathIncarnons: [],
      normalWarframeKeys: [],
      steelPathIncarnonKeys: [],
      source: 'schedule',
    },
    descendia: {
      activationMs: weekStartMs,
      expiryMs: weekEndMs,
      totalFloors: 21,
      floors: [],
      checkpoints: [],
      source: 'fallback',
      hasOfficialDictCoverage: false,
    },
    areaBounties: {
      zariman: {
        id: 'zariman',
        tag: 'ZarimanSyndicate',
        name: '扎里曼',
        regionLabel: '扎里曼',
        activeFaction: null,
        activationMs: null,
        expiryMs: null,
        items: [],
        source: 'fallback',
      },
      sanctum: {
        id: 'sanctum',
        tag: 'EntratiLabSyndicate',
        name: '解剖圣所',
        regionLabel: '火卫二',
        activeFaction: null,
        activationMs: null,
        expiryMs: null,
        items: [],
        source: 'fallback',
      },
      hex1999: {
        id: 'hex1999',
        tag: 'HexSyndicate',
        name: '1999',
        regionLabel: '霍瓦尼亚（1999）',
        activeFaction: null,
        activationMs: null,
        expiryMs: null,
        items: [],
        source: 'fallback',
      },
      expiryMs: null,
      rotation: null,
      vaultRotation: null,
    },
    openWorldBounties: {
      cetus: {
        id: 'cetus',
        tag: 'CetusSyndicate',
        name: '夜灵平野',
        regionLabel: '地球',
        activationMs: null,
        expiryMs: null,
        rotation: null,
        vaultRotation: null,
        normalJobs: [],
        steelPathJobs: [],
        specialJobs: [],
        allJobs: [],
        featuredRewards: [],
        source: 'fallback',
      },
      vallis: {
        id: 'vallis',
        tag: 'SolarisSyndicate',
        name: '奥布山谷',
        regionLabel: '金星',
        activationMs: null,
        expiryMs: null,
        rotation: null,
        vaultRotation: null,
        normalJobs: [],
        steelPathJobs: [],
        specialJobs: [],
        allJobs: [],
        featuredRewards: [],
        source: 'fallback',
      },
      cambion: {
        id: 'cambion',
        tag: 'EntratiSyndicate',
        name: '魔胎之境',
        regionLabel: '火卫二',
        activationMs: null,
        expiryMs: null,
        rotation: null,
        vaultRotation: null,
        normalJobs: [],
        steelPathJobs: [],
        specialJobs: [],
        allJobs: [],
        featuredRewards: [],
        source: 'fallback',
      },
    },
    fornaxBounties: {
      casino: {
        id: 'casino',
        manifestKey: 'TauCasinoJobManifest',
        tag: 'TauFornaxSyndicate',
        name: '终绽休息室',
        regionLabel: '熔城',
        activationMs: null,
        expiryMs: null,
        items: [],
        source: 'fallback',
      },
      docks: {
        id: 'docks',
        manifestKey: 'TauDocksJobManifest',
        tag: 'TauFornaxSyndicate',
        name: '万生巢 90-BF',
        regionLabel: '熔城',
        activationMs: null,
        expiryMs: null,
        items: [],
        source: 'fallback',
      },
      junkyard: {
        id: 'junkyard',
        manifestKey: 'TauJunkyardJobManifest',
        tag: 'TauFornaxSyndicate',
        name: '长者锈园',
        regionLabel: '熔城',
        activationMs: null,
        expiryMs: null,
        items: [],
        source: 'fallback',
      },
      activationMs: null,
      expiryMs: null,
      seed: null,
    },
    isInitialLoading: true,
    worldStateError: null,
    bountyCycleError: null,
    parseErrors: EMPTY_ENDGAME_PARSE_ERRORS,
    lastUpdatedMs: null,
  }
}

export const useEndgameDataStore = create<EndgameDataStoreState>()((set) => ({
  ...createInitialSnapshot(Date.now()),

  syncEndgameSnapshot: (snapshot) => set(snapshot),
}))
