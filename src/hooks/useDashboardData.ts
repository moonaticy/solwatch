import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchOracleArbitrationFallback,
  getArbysScheduleCached,
  getDataSourceHealth,
  getExportBountiesCached,
  getExportCalendarUpgradesCached,
  getExportChallengesCached,
  getExportNightwaveCached,
  getExportRegionsCached,
  getExportRewardsCached,
  getIncursionsScheduleCached,
  getStoredArbysSchedule,
  getStoredBaroItemNames,
  getStoredExportBounties,
  getStoredExportCalendarUpgrades,
  getStoredExportChallenges,
  getStoredExportNightwave,
  getStoredExportNightwaveRewards,
  getStoredExportRegions,
  getStoredExportRewards,
  getStoredIncursionsSchedule,
  getStoredRewardItemNames,
  getZhDictCached,
  hasPrimaryZhDict,
  resolveBountyRewardItemNames,
  resolveManifestItemNames,
  saveBaroLastManifest,
  subscribeExportBountiesLoaded,
  subscribeExportCalendarUpgradesLoaded,
  subscribeExportChallengesLoaded,
  subscribeExportNightwaveLoaded,
  subscribeExportNightwaveRewardsLoaded,
  subscribeExportRegionsLoaded,
  subscribeExportRewardsLoaded,
  subscribeZhDictLoaded,
  type ExportCalendarUpgradesMap,
  type ExportNightwaveMap,
  type ExportNightwaveRewardMeta,
  type ExportRegionsMap,
  type ParsedArbysSchedule,
  type ParsedIncursionsSchedule,
  type ZhDictMap,
} from '../services/api/staticCache'
import {
  fetchOfficialWorldState,
  readWorldStateSnapshot,
  saveWorldStateSnapshot,
} from '../services/api/worldStateApi'
import {
  resolveBountyCycleFromWorldState,
  resolveFornaxBountyCycleFromWorldState,
} from '../utils/bountyCycleResolver'
import {
  collectAlertRewardItemTypes,
  parseAlerts,
} from '../services/parsers/alertsParser'
import { parseArbitration } from '../services/parsers/arbitrationParser'
import { parseArchimedea } from '../services/parsers/archimedeaParser'
import { parseArchonHunt } from '../services/parsers/archonHuntParser'
import { parseAreaBounties } from '../services/parsers/areaBountiesParser'
import { collectUnmappedRewardTypesFromTables } from '../services/parsers/bountyRewardsParser'
import {
  collectCalendarRewardItemTypes,
  collectCalendarUpgradePaths,
  parseCalendar1999,
} from '../services/parsers/calendar1999Parser'
import {
  collectClanInitiativeRewardItemTypes,
  parseClanInitiative,
} from '../services/parsers/clanInitiativeParser'
import { parseFissures } from '../services/parsers/fissuresParser'
import { parseFornaxBounties } from '../services/parsers/fornaxBountiesParser'
import { parseIncursions } from '../services/parsers/incursionsParser'
import {
  collectInvasionRewardItemTypes,
  parseInvasions,
} from '../services/parsers/invasionsParser'
import { parseNightwave } from '../services/parsers/nightwaveParser'
import { parseOpenWorldBounties } from '../services/parsers/openWorldBountiesParser'
import { parseOpenWorlds } from '../services/parsers/openWorldsParser'
import { parseSortie } from '../services/parsers/sortieParser'
import { resolveSteelPathShop } from '../services/parsers/steelPathShopParser'
import { parseSyndicates } from '../services/parsers/syndicatesParser'
import type {
  AlertsData,
  ArbitrationData,
  Calendar1999Data,
  ClanInitiativeData,
  FissuresData,
  IncursionsData,
  InvasionsData,
  NightwaveData,
  OpenWorldCycleItem,
  RawWorldState,
  SortieData,
  SteelPathShopData,
  SyndicatesData,
  VoidTraderData,
} from '../services/parsers/types'
import {
  parseVoidTrader,
  selectActiveVoidTrader,
} from '../services/parsers/voidTraderParser'
import { parseCircuit } from '../services/parsers/weeklyTracksParser'
import {
  useEndgameDataStore,
  type EndgameParseErrors,
} from '../store/useEndgameDataStore'
import { useLayoutStore } from '../store/useLayoutStore'
import type {
  ExportBountiesMap,
  ExportChallengesMap,
  ExportRewardsMap,
  FornaxBountiesData,
} from '../types/endgame'
import {
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  parseMongoDateMs,
} from '../utils/time'

const POLL_INTERVAL_MS = 60_000
const MANUAL_REFRESH_COOLDOWN_MS = 10_000
const EXPIRY_AUTO_REFRESH_DELAY_MS = 5_000

export interface CardAsyncSlice<T> {
  data: T
  isLoading: boolean
  error: string | null
  onRetry: () => void
}

export interface DashboardDataState {
  lastSyncedAtMs: number | null
  /** 当前展示的 worldState 是否来自本地离线快照（离线快照态下禁止触发提醒评估） */
  isWorldStateSnapshot: boolean
  isRefreshingWorldState: boolean
  worldStateSyncWarning: string | null
  cooldownRemainingSec: number
  triggerManualRefresh: () => void
  retryBountyCycle: () => void
  openWorlds: CardAsyncSlice<OpenWorldCycleItem[]> & {
    cetusSyncError: string | null
  }
  fissures: CardAsyncSlice<FissuresData>
  alerts: CardAsyncSlice<AlertsData>
  invasions: CardAsyncSlice<InvasionsData>
  syndicates: CardAsyncSlice<SyndicatesData>
  nightwave: CardAsyncSlice<NightwaveData>
  steelPath: CardAsyncSlice<SteelPathShopData>
  calendar1999: CardAsyncSlice<Calendar1999Data>
  clanInitiative: CardAsyncSlice<ClanInitiativeData>
  arbitration: CardAsyncSlice<ArbitrationData>
  incursions: CardAsyncSlice<IncursionsData>
  sortie: CardAsyncSlice<SortieData | null>
  voidTrader: CardAsyncSlice<VoidTraderData | null>
  fornaxBounties: CardAsyncSlice<FornaxBountiesData>
}

function safeParse<T>(fn: () => T, fallback: T): { value: T; parseError: string | null } {
  try {
    return { value: fn(), parseError: null }
  } catch (err) {
    return {
      value: fallback,
      parseError: err instanceof Error ? err.message : '数据解析异常',
    }
  }
}

export function useDashboardData(nowMs: number): DashboardDataState {
  // 静态单次缓存数据（星图字典优先同步读取本地 7 天有效缓存，首屏零闪烁；后台静默校验更新）
  const [zhDict, setZhDict] = useState<ZhDictMap | null>(null)
  const [exportRegions, setExportRegions] = useState<ExportRegionsMap | null>(
    () => getStoredExportRegions(),
  )
  const [exportBounties, setExportBounties] = useState<ExportBountiesMap | null>(
    () => getStoredExportBounties(),
  )
  const [exportChallenges, setExportChallenges] =
    useState<ExportChallengesMap | null>(() => getStoredExportChallenges())
  const [exportRewards, setExportRewards] =
    useState<ExportRewardsMap | null>(() => getStoredExportRewards())
  const [exportNightwave, setExportNightwave] =
    useState<ExportNightwaveMap | null>(() => getStoredExportNightwave())
  const [exportNightwaveRewards, setExportNightwaveRewards] = useState<
    ExportNightwaveRewardMeta[] | null
  >(() => getStoredExportNightwaveRewards())
  const [exportCalendarUpgrades, setExportCalendarUpgrades] =
    useState<ExportCalendarUpgradesMap | null>(() =>
      getStoredExportCalendarUpgrades(),
    )
  const [rewardItemNames, setRewardItemNames] = useState<
    Record<string, string>
  >(() => getStoredRewardItemNames())
  const hasExportRegionsRef = useRef<boolean>(exportRegions !== null)
  const hasExportBountiesRef = useRef<boolean>(exportBounties !== null)
  const hasExportChallengesRef = useRef<boolean>(exportChallenges !== null)
  const hasExportRewardsRef = useRef<boolean>(exportRewards !== null)
  const hasExportNightwaveRef = useRef<boolean>(exportNightwave !== null)
  const hasExportCalendarUpgradesRef = useRef<boolean>(
    exportCalendarUpgrades !== null,
  )
  const fetchedCalendarUpgradeSigRef = useRef<string>('')
  const requestedRewardTypesRef = useRef<Set<string>>(new Set())

  const [arbysSchedule, setArbysSchedule] = useState<ParsedArbysSchedule | null>(
    () => getStoredArbysSchedule(),
  )
  const [arbysLoading, setArbysLoading] = useState<boolean>(
    () => arbysSchedule === null,
  )
  const [arbysFetchError, setArbysFetchError] = useState<string | null>(null)
  const [oracleArbyNode, setOracleArbyNode] = useState<string | null>(null)
  const checkedOracleHourRef = useRef<number | null>(null)
  const hasArbysRef = useRef<boolean>(arbysSchedule !== null)

  const [incursionsSchedule, setIncursionsSchedule] =
    useState<ParsedIncursionsSchedule | null>(() =>
      getStoredIncursionsSchedule(),
    )
  const [incursionsLoading, setIncursionsLoading] = useState<boolean>(
    () => incursionsSchedule === null,
  )
  const [incursionsFetchError, setIncursionsFetchError] = useState<string | null>(
    null,
  )
  const hasIncursionsRef = useRef<boolean>(incursionsSchedule !== null)

  // 实时 WorldState 数据（每 60s 轮询一次；瞬断时降级展示最近精简快照并标记离线快照态）
  const [worldState, setWorldState] = useState<RawWorldState | null>(null)
  const [isWorldStateSnapshot, setIsWorldStateSnapshot] = useState<boolean>(false)
  const [worldStateInitialLoading, setWorldStateInitialLoading] = useState<boolean>(true)
  const [isRefreshingWorldState, setIsRefreshingWorldState] = useState<boolean>(false)
  const [worldStateFatalError, setWorldStateFatalError] = useState<string | null>(null)
  const [worldStateSyncWarning, setWorldStateSyncWarning] = useState<string | null>(null)
  const [lastSyncedAtMs, setLastSyncedAtMs] = useState<number | null>(null)
  const [manifestItemNames, setManifestItemNames] = useState<
    Record<string, string>
  >(() => getStoredBaroItemNames())

  // 手动刷新 10 秒冷却
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number>(0)

  const directOfficialSource = useLayoutStore((s) => s.directOfficialSource)
  const directOfficialSourceRef = useRef<boolean>(directOfficialSource)
  directOfficialSourceRef.current = directOfficialSource
  const prevDirectOfficialSourceRef = useRef<boolean>(directOfficialSource)

  const hasLiveWorldStateRef = useRef<boolean>(false)
  const zhDictRef = useRef<ZhDictMap | null>(null)
  const inFlightWorldStateRef = useRef<boolean>(false)
  const worldStateRequestSeqRef = useRef<number>(0)
  const handledExpiryThresholdRef = useRef<number>(0)

  const ensureBaseDictionaries = useCallback(async (forceReload = false) => {
    const health = getDataSourceHealth()
    const shouldReloadDict =
      forceReload && (!hasPrimaryZhDict() || health.oracle.status !== 'ok')
    const shouldReloadRegions =
      forceReload &&
      (!hasExportRegionsRef.current || health.regions.status !== 'ok')
    const shouldReloadRewards =
      forceReload &&
      (!hasExportRewardsRef.current || health.rewards.status !== 'ok')

    const [dictRes, regionsRes, bountiesRes, challengesRes, rewardsRes, nightwaveRes] =
      await Promise.allSettled([
        getZhDictCached(shouldReloadDict),
        getExportRegionsCached(shouldReloadRegions),
        getExportBountiesCached(forceReload && !hasExportBountiesRef.current),
        getExportChallengesCached(
          forceReload && !hasExportChallengesRef.current,
        ),
        getExportRewardsCached(shouldReloadRewards),
        getExportNightwaveCached(forceReload && !hasExportNightwaveRef.current),
      ])
    if (dictRes.status === 'fulfilled') {
      zhDictRef.current = dictRes.value
      setZhDict(dictRes.value)
    }
    if (regionsRes.status === 'fulfilled') {
      hasExportRegionsRef.current = true
      setExportRegions(regionsRes.value)
    }
    if (bountiesRes.status === 'fulfilled') {
      hasExportBountiesRef.current = true
      setExportBounties(bountiesRes.value)
    }
    if (challengesRes.status === 'fulfilled') {
      hasExportChallengesRef.current = true
      setExportChallenges(challengesRes.value)
    }
    if (rewardsRes.status === 'fulfilled') {
      hasExportRewardsRef.current = true
      setExportRewards(rewardsRes.value)
    }
    if (nightwaveRes.status === 'fulfilled') {
      hasExportNightwaveRef.current = true
      setExportNightwave(nightwaveRes.value)
    }
  }, [])

  // 订阅星图字典、简中词典及赏金静态表就绪广播：在无缓存首屏异步加载或后台自动重试成功后立即触发重绘
  useEffect(() => {
    const unsubRegions = subscribeExportRegionsLoaded((regions) => {
      hasExportRegionsRef.current = true
      setExportRegions(regions)
    })
    const unsubDict = subscribeZhDictLoaded((dict) => {
      zhDictRef.current = dict
      setZhDict(dict)
    })
    const unsubBounties = subscribeExportBountiesLoaded((bounties) => {
      hasExportBountiesRef.current = true
      setExportBounties(bounties)
    })
    const unsubChallenges = subscribeExportChallengesLoaded((challenges) => {
      hasExportChallengesRef.current = true
      setExportChallenges(challenges)
    })
    const unsubRewards = subscribeExportRewardsLoaded((rewards) => {
      hasExportRewardsRef.current = true
      setExportRewards(rewards)
    })
    const unsubNightwave = subscribeExportNightwaveLoaded((nw) => {
      hasExportNightwaveRef.current = true
      setExportNightwave(nw)
    })
    const unsubNightwaveRewards = subscribeExportNightwaveRewardsLoaded(
      (rewards) => {
        setExportNightwaveRewards(rewards)
      },
    )
    const unsubCalendarUpgrades = subscribeExportCalendarUpgradesLoaded(
      (upgrades) => {
        hasExportCalendarUpgradesRef.current = true
        setExportCalendarUpgrades(upgrades)
      },
    )
    return () => {
      unsubRegions()
      unsubDict()
      unsubBounties()
      unsubChallenges()
      unsubRewards()
      unsubNightwave()
      unsubNightwaveRewards()
      unsubCalendarUpgrades()
    }
  }, [])

  // 与基础词典完全并行加载，彻底解除对 ensureBaseDictionaries() 的前置串行阻塞；
  // 词典就绪后依赖上方订阅广播自动触发重绘。
  const loadArbys = useCallback(
    async (forceReload = false) => {
      if (!hasArbysRef.current) {
        setArbysLoading(true)
      }
      setArbysFetchError(null)
      if (forceReload && (!hasExportRegionsRef.current || !hasPrimaryZhDict())) {
        void ensureBaseDictionaries(false)
      }
      try {
        const schedule = await getArbysScheduleCached(forceReload)
        hasArbysRef.current = true
        setArbysSchedule(schedule)
        setArbysFetchError(null)
      } catch (err) {
        const message =
          err instanceof Error ? err.message : '仲裁排期表拉取失败'
        setArbysFetchError(message)
        if (hasArbysRef.current) {
          console.warn(
            '[arbitration] 后台刷新失败（若本地排期未耗尽将继续保留缓存）:',
            err,
          )
        }
      } finally {
        setArbysLoading(false)
      }
    },
    [ensureBaseDictionaries],
  )

  const loadIncursions = useCallback(
    async (forceReload = false) => {
      if (!hasIncursionsRef.current) {
        setIncursionsLoading(true)
      }
      setIncursionsFetchError(null)
      if (forceReload && (!hasExportRegionsRef.current || !hasPrimaryZhDict())) {
        void ensureBaseDictionaries(false)
      }
      try {
        const schedule = await getIncursionsScheduleCached(forceReload)
        hasIncursionsRef.current = true
        setIncursionsSchedule(schedule)
        setIncursionsFetchError(null)
      } catch (err) {
        const message =
          err instanceof Error ? err.message : '钢铁侵袭排期表拉取失败'
        setIncursionsFetchError(message)
        if (hasIncursionsRef.current) {
          console.warn(
            '[incursions] 后台刷新失败（若本地排期未耗尽将继续保留缓存）:',
            err,
          )
        }
      } finally {
        setIncursionsLoading(false)
      }
    },
    [ensureBaseDictionaries],
  )

  const refreshWorldState = useCallback(
    async (options?: { force?: boolean; directMode?: boolean }) => {
      const force = Boolean(options?.force)
      if (!force && inFlightWorldStateRef.current) return

      const requestSeq = ++worldStateRequestSeqRef.current
      const directMode =
        typeof options?.directMode === 'boolean'
          ? options.directMode
          : directOfficialSourceRef.current

      inFlightWorldStateRef.current = true
      setIsRefreshingWorldState(true)

      if (!hasLiveWorldStateRef.current) {
        setWorldStateInitialLoading(true)
      }

      try {
        const data = await fetchOfficialWorldState({ directMode })
        if (requestSeq !== worldStateRequestSeqRef.current) return

        const syncedAt = Date.now()
        hasLiveWorldStateRef.current = true
        setWorldState(data)
        setIsWorldStateSnapshot(false)
        setWorldStateFatalError(null)
        setWorldStateSyncWarning(null)
        setLastSyncedAtMs(syncedAt)
        saveWorldStateSnapshot(data, syncedAt)

        // 若虚空商人已抵达且携带商品列表，按需解析并缓存商品简中名（兼容 TennoCon 双商人并存）
        const activeTrader = selectActiveVoidTrader(data.VoidTraders, syncedAt)
        const manifest = activeTrader?.Manifest
        if (Array.isArray(manifest) && manifest.length > 0) {
          const itemTypes = manifest
            .map((m) => m?.ItemType)
            .filter((t): t is string => typeof t === 'string' && t.length > 0)
          if (itemTypes.length > 0) {
            void resolveManifestItemNames(itemTypes, zhDictRef.current).then((names) => {
              setManifestItemNames((prev) => ({ ...prev, ...names }))
            })
          }
        }
      } catch (err) {
        if (requestSeq !== worldStateRequestSeqRef.current) return

        const message = err instanceof Error ? err.message : '官方实时数据拉取失败'
        if (!hasLiveWorldStateRef.current) {
          const snapshot = readWorldStateSnapshot()
          if (snapshot) {
            setWorldState(snapshot.data)
            setIsWorldStateSnapshot(true)
            setLastSyncedAtMs(snapshot.savedAt)
            setWorldStateFatalError(null)
            setWorldStateSyncWarning(null)
          } else {
            setWorldStateFatalError(message)
          }
        } else {
          setWorldStateSyncWarning(`后台同步暂未连通（${message}），当前继续展示本地推算状态`)
        }
      } finally {
        if (requestSeq === worldStateRequestSeqRef.current) {
          inFlightWorldStateRef.current = false
          setWorldStateInitialLoading(false)
          setIsRefreshingWorldState(false)
        }
      }
    },
    [],
  )

  // 桌面端切换「直连官方源」后，立即触发一次带防竞态序号的强制刷新
  useEffect(() => {
    if (prevDirectOfficialSourceRef.current === directOfficialSource) return
    prevDirectOfficialSourceRef.current = directOfficialSource
    void refreshWorldState({ force: true, directMode: directOfficialSource })
  }, [directOfficialSource, refreshWorldState])

  // 当 zhDict 首次加载完成且虚空商人已有 Manifest 时，补刷一次商品中文名
  useEffect(() => {
    const activeTrader = selectActiveVoidTrader(
      worldState?.VoidTraders,
      Date.now(),
    )
    const manifest = activeTrader?.Manifest
    if (!zhDict || !Array.isArray(manifest) || manifest.length === 0) return
    const itemTypes = manifest
      .map((m) => m?.ItemType)
      .filter((t): t is string => typeof t === 'string' && t.length > 0)
    if (itemTypes.length === 0) return
    void resolveManifestItemNames(itemTypes, zhDict).then((names) => {
      setManifestItemNames((prev) => ({ ...prev, ...names }))
    })
  }, [zhDict, worldState])

  // 初始化并发加载（静态资源仅此一次；worldState 开启 60s 静默轮询；区域赏金基于 worldState 本地确定性推算）
  useEffect(() => {
    void ensureBaseDictionaries()
    void loadArbys(false)
    void loadIncursions(false)
    void refreshWorldState()

    const pollTimer = window.setInterval(() => {
      void refreshWorldState()
    }, POLL_INTERVAL_MS)

    return () => {
      window.clearInterval(pollTimer)
    }
  }, [
    ensureBaseDictionaries,
    loadArbys,
    loadIncursions,
    refreshWorldState,
  ])

  // 按周期粒度对齐时间桶，避免低频卡片每秒重建数据对象
  const minuteBucketMs = Math.floor(nowMs / MS_PER_MINUTE) * MS_PER_MINUTE
  const hourBucketMs = Math.floor(nowMs / MS_PER_HOUR) * MS_PER_HOUR
  const utcDayBucketMs = Math.floor(nowMs / MS_PER_DAY) * MS_PER_DAY

  // 若 arbys.txt 排期表恰好未覆盖当前整点，尝试一次轻量 oracle/arbitration 兜底
  const currentHourSec = Math.floor(hourBucketMs / 1000)
  useEffect(() => {
    if (!arbysSchedule) return
    if (arbysSchedule.byHourSec.has(currentHourSec)) return
    if (checkedOracleHourRef.current === currentHourSec) return

    checkedOracleHourRef.current = currentHourSec
    void fetchOracleArbitrationFallback().then((nodeId) => {
      if (nodeId) {
        setOracleArbyNode(nodeId)
      }
    })
  }, [arbysSchedule, currentHourSec])

  // 计算各张卡片数据：开放世界每秒更新进度，裂缝按到期阈值精准剔除，其余低频卡片按分钟/小时/日周期桶解析
  const openWorldsParsed = useMemo(
    () => safeParse(() => parseOpenWorlds(worldState, nowMs), []),
    [worldState, nowMs],
  )

  const fissureExpiries = useMemo(() => {
    const expiries: number[] = []
    if (Array.isArray(worldState?.ActiveMissions)) {
      for (const raw of worldState.ActiveMissions) {
        const ms = parseMongoDateMs(raw?.Expiry)
        if (ms !== null) expiries.push(ms)
      }
    }
    if (Array.isArray(worldState?.VoidStorms)) {
      for (const raw of worldState.VoidStorms) {
        const ms = parseMongoDateMs(raw?.Expiry)
        if (ms !== null) expiries.push(ms)
      }
    }
    expiries.sort((a, b) => a - b)
    return expiries
  }, [worldState])

  // 仅当有裂缝跨过到期时间戳时推进截断阈值，零延迟剔除过期项且避免每秒重建数组
  let fissureExpiryCutoffMs = 0
  for (let i = 0; i < fissureExpiries.length; i += 1) {
    if (fissureExpiries[i] <= nowMs) {
      fissureExpiryCutoffMs = fissureExpiries[i]
    } else {
      break
    }
  }

  const fissuresParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseFissures(
            worldState,
            exportRegions,
            zhDict,
            fissureExpiryCutoffMs,
          ),
        { normal: [], steelPath: [], voidStorms: [] },
      ),
    [worldState, exportRegions, zhDict, fissureExpiryCutoffMs],
  )

  const mergedItemNames = useMemo(
    () => ({ ...rewardItemNames, ...manifestItemNames }),
    [rewardItemNames, manifestItemNames],
  )

  const alertsParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseAlerts(
            worldState,
            exportRegions,
            zhDict,
            mergedItemNames,
            minuteBucketMs,
          ),
        { items: [] },
      ),
    [worldState, exportRegions, zhDict, mergedItemNames, minuteBucketMs],
  )

  const invasionsParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseInvasions(
            worldState,
            exportRegions,
            zhDict,
            mergedItemNames,
          ),
        {
          items: [],
          fomorianPct: null,
          razorbackPct: null,
          isUnsupportedSource: false,
        },
      ),
    [worldState, exportRegions, zhDict, mergedItemNames],
  )

  const syndicatesParsed = useMemo(
    () =>
      safeParse(
        () => parseSyndicates(worldState, exportRegions, zhDict, minuteBucketMs),
        {
          groups: [],
          expiryMs: null,
          isUnsupportedSource: false,
        },
      ),
    [worldState, exportRegions, zhDict, minuteBucketMs],
  )

  const nightwaveParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseNightwave(
            worldState,
            exportNightwave,
            zhDict,
            minuteBucketMs,
            exportNightwaveRewards,
          ),
        {
          season: null,
          phase: null,
          seasonLabel: '午夜电波',
          expiryMs: null,
          weeklyResetMs: null,
          challenges: [],
          rewards: [],
          prestigeRewardName: null,
          prestigeRewardCount: null,
          isUnsupportedSource: false,
        },
      ),
    [
      worldState,
      exportNightwave,
      exportNightwaveRewards,
      zhDict,
      minuteBucketMs,
    ],
  )

  const steelPathParsed = useMemo(
    () =>
      safeParse(
        () => resolveSteelPathShop(minuteBucketMs),
        resolveSteelPathShop(Date.now()),
      ),
    [minuteBucketMs],
  )

  const calendar1999Parsed = useMemo(
    () =>
      safeParse(
        () =>
          parseCalendar1999(
            worldState,
            exportChallenges,
            exportCalendarUpgrades,
            zhDict,
            mergedItemNames,
            minuteBucketMs,
          ),
        {
          seasonCode: null,
          seasonLabel: '1999',
          nextSeasonLabel: '',
          yearIteration: null,
          cycleKey: '',
          activationMs: null,
          expiryMs: null,
          days: [],
          isUnsupportedSource: false,
        },
      ),
    [
      worldState,
      exportChallenges,
      exportCalendarUpgrades,
      zhDict,
      mergedItemNames,
      minuteBucketMs,
    ],
  )

  const clanInitiativeParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseClanInitiative(
            worldState,
            zhDict,
            mergedItemNames,
            minuteBucketMs,
          ),
        {
          currentWeek: null,
          nextWeek: null,
          weeklyResetMs: minuteBucketMs,
          isUnsupportedSource: false,
        },
      ),
    [worldState, zhDict, mergedItemNames, minuteBucketMs],
  )

  // 仅当实时 WorldState 包含 1999 日历覆写路径且本地裁剪缓存尚未覆盖时，按需拉取并裁剪 ExportUpgrades.json
  useEffect(() => {
    if (!worldState) return
    const upgradePaths = collectCalendarUpgradePaths(worldState)
    if (upgradePaths.length === 0) return
    const cached = exportCalendarUpgrades
    const hasAll =
      cached !== null &&
      upgradePaths.every((p) => {
        if (cached[p]) return true
        const lower = p.toLowerCase()
        return Object.keys(cached).some((k) => k.toLowerCase() === lower)
      })
    if (hasAll) return
    const sig = [...upgradePaths].sort().join('|')
    if (fetchedCalendarUpgradeSigRef.current === sig) return
    fetchedCalendarUpgradeSigRef.current = sig
    void getExportCalendarUpgradesCached(
      hasExportCalendarUpgradesRef.current,
      upgradePaths,
    ).then((upgrades) => {
      hasExportCalendarUpgradesRef.current = true
      setExportCalendarUpgrades(upgrades)
    })
  }, [worldState, exportCalendarUpgrades])

  // 按需解析活跃警报、入侵、1999 日历与氏族每周倡议中尚未命中的物品译名，复用现有 browse.wf / reward 解析缓存
  useEffect(() => {
    if (!worldState) return
    const candidates = [
      ...collectAlertRewardItemTypes(worldState),
      ...collectInvasionRewardItemTypes(worldState),
      ...collectCalendarRewardItemTypes(worldState),
      ...collectClanInitiativeRewardItemTypes(worldState),
    ].filter(
      (t) =>
        !mergedItemNames[t] && !requestedRewardTypesRef.current.has(t),
    )
    if (candidates.length === 0) return
    candidates.forEach((t) => requestedRewardTypesRef.current.add(t))
    void resolveBountyRewardItemNames(candidates, zhDictRef.current).then(
      (names) => {
        setRewardItemNames((prev) => ({ ...prev, ...names }))
      },
    )
  }, [worldState, mergedItemNames])

  const arbitrationParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseArbitration(
            arbysSchedule,
            oracleArbyNode,
            exportRegions,
            zhDict,
            hourBucketMs,
          ),
        { current: null, upcoming: [], usingOracleFallback: false },
      ),
    [arbysSchedule, oracleArbyNode, exportRegions, zhDict, hourBucketMs],
  )

  const incursionsParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseIncursions(
            incursionsSchedule,
            exportRegions,
            zhDict,
            utcDayBucketMs,
          ),
        { items: [], resetExpiryMs: utcDayBucketMs + MS_PER_DAY },
      ),
    [incursionsSchedule, exportRegions, zhDict, utcDayBucketMs],
  )

  const sortieParsed = useMemo(
    () =>
      safeParse(
        () => parseSortie(worldState, exportRegions, zhDict, minuteBucketMs),
        null,
      ),
    [worldState, exportRegions, zhDict, minuteBucketMs],
  )

  const voidTraderParsed = useMemo(
    () =>
      safeParse(
        () =>
          parseVoidTrader(
            worldState,
            exportRegions,
            zhDict,
            manifestItemNames,
            minuteBucketMs,
          ),
        null,
      ),
    [worldState, exportRegions, zhDict, manifestItemNames, minuteBucketMs],
  )

  // 每当虚空商人拉取到非空实盘货单时，静默存档至 localStorage 供离开态离线回看
  const lastArchivedBaroSigRef = useRef<string>('')
  useEffect(() => {
    const vt = voidTraderParsed.value
    if (!vt || vt.items.length === 0) return
    const sig = `${vt.activationMs ?? ''}|${vt.expiryMs ?? ''}|${vt.location}|${vt.items.map((i) => `${i.id}:${i.name}`).join(',')}`
    if (sig === lastArchivedBaroSigRef.current) return
    lastArchivedBaroSigRef.current = sig
    saveBaroLastManifest({
      activationMs: vt.activationMs,
      expiryMs: vt.expiryMs,
      location: vt.location,
      savedAtMs: Date.now(),
      items: vt.items,
    })
  }, [voidTraderParsed.value])

  // ==================== M6 阶段 2：终局与赏金模块纯数据解析与 Zustand Store 同步 ====================
  // 复用上方分钟粒度桶对齐重算周期；沉沦之地（descendia）暂无 UI 消费，暂停每分钟解析（保留解析器与词表备用）
  const syncEndgameSnapshot = useEndgameDataStore((s) => s.syncEndgameSnapshot)

  // 直接基于官方 worldState.php 本地确定性推算当前周期的区域赏金与平原轮换字母
  const localBountyCycleResult = useMemo(
    () =>
      safeParse(
        () => resolveBountyCycleFromWorldState(worldState, minuteBucketMs),
        null,
      ),
    [worldState, minuteBucketMs],
  )
  const localBountyCycle = localBountyCycleResult.value

  // 直接基于官方 worldState.php 本地确定性推算当前周期的熔城三大枢纽赏金
  const localFornaxCycleResult = useMemo(
    () =>
      safeParse(
        () => resolveFornaxBountyCycleFromWorldState(worldState, minuteBucketMs),
        null,
      ),
    [worldState, minuteBucketMs],
  )
  const localFornaxCycle = localFornaxCycleResult.value

  const endgameParsedResult = useMemo(() => {
    const archimedeaRes = safeParse(
      () => parseArchimedea(worldState, zhDict, minuteBucketMs),
      { deep: null, temporal: null },
    )

    const archonHuntRes = safeParse(
      () => parseArchonHunt(worldState, exportRegions, zhDict, minuteBucketMs),
      null,
    )

    const circuitRes = safeParse(
      () => parseCircuit(worldState, zhDict, minuteBucketMs),
      parseCircuit(null, zhDict, minuteBucketMs),
    )

    const areaBountiesRes = safeParse(
      () =>
        parseAreaBounties(
          worldState,
          localBountyCycle,
          exportRegions,
          exportChallenges,
          zhDict,
          minuteBucketMs,
          exportRewards,
          rewardItemNames,
        ),
      parseAreaBounties(null, null, null, null, null, minuteBucketMs),
    )

    const openWorldBountiesRes = safeParse(
      () =>
        parseOpenWorldBounties(
          worldState,
          localBountyCycle,
          exportBounties,
          zhDict,
          minuteBucketMs,
          exportRewards,
          rewardItemNames,
        ),
      parseOpenWorldBounties(null, null, null, null, minuteBucketMs),
    )

    const fornaxBountiesRes = safeParse(
      () =>
        parseFornaxBounties(
          worldState,
          localFornaxCycle,
          exportRegions,
          exportChallenges,
          zhDict,
          minuteBucketMs,
        ),
      parseFornaxBounties(null, null, null, null, null, minuteBucketMs),
    )

    const parseErrors: EndgameParseErrors = {
      archimedea: archimedeaRes.parseError,
      archonHunt: archonHuntRes.parseError,
      circuit: circuitRes.parseError,
      areaBounties: areaBountiesRes.parseError ?? localBountyCycleResult.parseError,
      openWorldBounties: openWorldBountiesRes.parseError,
      fornaxBounties:
        fornaxBountiesRes.parseError ?? localFornaxCycleResult.parseError,
    }

    return {
      data: {
        archimedea: archimedeaRes.value,
        archonHunt: archonHuntRes.value,
        circuit: circuitRes.value,
        areaBounties: areaBountiesRes.value,
        openWorldBounties: openWorldBountiesRes.value,
        fornaxBounties: fornaxBountiesRes.value,
      },
      parseErrors,
    }
  }, [
    worldState,
    localBountyCycle,
    localBountyCycleResult.parseError,
    localFornaxCycle,
    localFornaxCycleResult.parseError,
    exportRegions,
    exportBounties,
    exportChallenges,
    exportRewards,
    rewardItemNames,
    zhDict,
    minuteBucketMs,
  ])

  const endgameParsed = endgameParsedResult.data
  const endgameParseErrors = endgameParsedResult.parseErrors

  // 不再静默吞掉 5 个终局/赏金解析器的 parseError，记录告警并生成轻量降级提示
  const endgameParseWarning = useMemo(() => {
    const failedModules: string[] = []
    if (endgameParseErrors.archimedea) failedModules.push('科研')
    if (endgameParseErrors.archonHunt) failedModules.push('执刑官猎杀')
    if (endgameParseErrors.circuit) failedModules.push('无尽回廊')
    if (endgameParseErrors.areaBounties) failedModules.push('区域赏金')
    if (endgameParseErrors.openWorldBounties) failedModules.push('平原赏金')
    if (endgameParseErrors.fornaxBounties) failedModules.push('熔城赏金')
    if (failedModules.length === 0) return null
    return `部分终局数据解析异常（${failedModules.join('、')}），已启用安全降级展示`
  }, [endgameParseErrors])

  useEffect(() => {
    const entries: Array<[string, string | null]> = [
      ['archimedea', endgameParseErrors.archimedea],
      ['archonHunt', endgameParseErrors.archonHunt],
      ['circuit', endgameParseErrors.circuit],
      ['areaBounties', endgameParseErrors.areaBounties],
      ['openWorldBounties', endgameParseErrors.openWorldBounties],
      ['fornaxBounties', endgameParseErrors.fornaxBounties],
    ]
    for (const [moduleName, errMsg] of entries) {
      if (errMsg) {
        console.warn(`[useDashboardData] ${moduleName} 解析异常，已降级:`, errMsg)
      }
    }
  }, [endgameParseErrors])

  // 按需解析当前活跃赏金中未命中静态目录的掉落项（主要是轮换 Prime 遗物），静默写入缓存
  useEffect(() => {
    if (!exportRewards) return
    const activeTablePaths: (string | null)[] = [
      ...endgameParsed.areaBounties.zariman.items.map((i) => i.rewardTablePath),
      ...endgameParsed.areaBounties.sanctum.items.map((i) => i.rewardTablePath),
      ...endgameParsed.areaBounties.hex1999.items.map((i) => i.rewardTablePath),
      ...endgameParsed.openWorldBounties.cetus.allJobs.map((j) => j.rewardTablePath),
      ...endgameParsed.openWorldBounties.vallis.allJobs.map((j) => j.rewardTablePath),
      ...endgameParsed.openWorldBounties.cambion.allJobs.map((j) => j.rewardTablePath),
    ]
    const unmapped = collectUnmappedRewardTypesFromTables(
      activeTablePaths,
      exportRewards,
      zhDict,
      rewardItemNames,
    ).filter((t) => !requestedRewardTypesRef.current.has(t))

    if (unmapped.length === 0) return
    unmapped.forEach((t) => requestedRewardTypesRef.current.add(t))
    void resolveBountyRewardItemNames(unmapped, zhDictRef.current).then((names) => {
      setRewardItemNames((prev) => ({ ...prev, ...names }))
    })
  }, [exportRewards, endgameParsed.areaBounties, endgameParsed.openWorldBounties, zhDict, rewardItemNames])

  useEffect(() => {
    syncEndgameSnapshot({
      ...endgameParsed,
      isInitialLoading: worldStateInitialLoading,
      worldStateError: worldStateFatalError,
      bountyCycleError: worldStateFatalError,
      parseErrors: endgameParseErrors,
      lastUpdatedMs: lastSyncedAtMs,
    })
  }, [
    syncEndgameSnapshot,
    endgameParsed,
    worldStateInitialLoading,
    worldStateFatalError,
    endgameParseErrors,
    lastSyncedAtMs,
  ])

  // 记录最近即将归零的实时事件时间戳；当倒计时归零后延迟 5 秒防抖自动刷新一次 worldState
  const nearestFutureExpiryMs = useMemo(() => {
    if (!lastSyncedAtMs || !worldState) return null
    const candidates: number[] = []

    const pushIfFuture = (ms: number | null | undefined) => {
      if (typeof ms === 'number' && ms > lastSyncedAtMs) {
        candidates.push(ms)
      }
    }

    openWorldsParsed.value.forEach((item) => {
      if (item.id === 'cetus') pushIfFuture(item.expiryMs)
    })
    fissuresParsed.value.normal.forEach((f) => pushIfFuture(f.expiryMs))
    fissuresParsed.value.steelPath.forEach((f) => pushIfFuture(f.expiryMs))
    fissuresParsed.value.voidStorms.forEach((f) => pushIfFuture(f.expiryMs))
    alertsParsed.value.items.forEach((a) => pushIfFuture(a.expiryMs))
    pushIfFuture(syndicatesParsed.value.expiryMs)
    pushIfFuture(nightwaveParsed.value.weeklyResetMs)
    pushIfFuture(calendar1999Parsed.value.expiryMs)
    pushIfFuture(clanInitiativeParsed.value.weeklyResetMs)
    pushIfFuture(sortieParsed.value?.expiryMs)
    pushIfFuture(voidTraderParsed.value?.targetCountdownMs)
    pushIfFuture(endgameParsed.archimedea.deep?.expiryMs)
    pushIfFuture(endgameParsed.archimedea.temporal?.expiryMs)
    pushIfFuture(endgameParsed.archonHunt?.expiryMs)
    pushIfFuture(endgameParsed.areaBounties.expiryMs)
    pushIfFuture(endgameParsed.fornaxBounties.expiryMs)
    pushIfFuture(endgameParsed.openWorldBounties.cetus.expiryMs)
    pushIfFuture(endgameParsed.openWorldBounties.vallis.expiryMs)
    pushIfFuture(endgameParsed.openWorldBounties.cambion.expiryMs)

    if (candidates.length === 0) return null
    return Math.min(...candidates)
  }, [
    lastSyncedAtMs,
    worldState,
    openWorldsParsed.value,
    fissuresParsed.value,
    alertsParsed.value,
    syndicatesParsed.value.expiryMs,
    nightwaveParsed.value.weeklyResetMs,
    calendar1999Parsed.value.expiryMs,
    clanInitiativeParsed.value.weeklyResetMs,
    sortieParsed.value,
    voidTraderParsed.value,
    endgameParsed.archimedea.deep?.expiryMs,
    endgameParsed.archimedea.temporal?.expiryMs,
    endgameParsed.archonHunt?.expiryMs,
    endgameParsed.areaBounties.expiryMs,
    endgameParsed.fornaxBounties.expiryMs,
    endgameParsed.openWorldBounties.cetus.expiryMs,
    endgameParsed.openWorldBounties.vallis.expiryMs,
    endgameParsed.openWorldBounties.cambion.expiryMs,
  ])

  useEffect(() => {
    if (
      isWorldStateSnapshot ||
      nearestFutureExpiryMs === null ||
      nowMs < nearestFutureExpiryMs ||
      handledExpiryThresholdRef.current >= nearestFutureExpiryMs
    ) {
      return
    }

    handledExpiryThresholdRef.current = nearestFutureExpiryMs
    const timer = window.setTimeout(() => {
      void refreshWorldState()
    }, EXPIRY_AUTO_REFRESH_DELAY_MS)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isWorldStateSnapshot, nearestFutureExpiryMs, nowMs, refreshWorldState])

  // 当本地排期表已耗尽（无当期整点/当日排期）且后台刷新失败时，严禁被既有缓存标志吞掉错误
  const effectiveArbysError = useMemo(() => {
    if (!arbysFetchError) return null
    if (!hasArbysRef.current) return arbysFetchError
    if (!arbysLoading && arbitrationParsed.value.current === null) {
      return `排期已过期，获取失败（${arbysFetchError}）`
    }
    return null
  }, [arbysFetchError, arbysLoading, arbitrationParsed.value.current])

  const effectiveIncursionsError = useMemo(() => {
    if (!incursionsFetchError) return null
    if (!hasIncursionsRef.current) return incursionsFetchError
    if (!incursionsLoading && incursionsParsed.value.items.length === 0) {
      return `排期已过期，获取失败（${incursionsFetchError}）`
    }
    return null
  }, [incursionsFetchError, incursionsLoading, incursionsParsed.value.items.length])

  const cooldownRemainingSec = Math.max(
    0,
    Math.ceil((cooldownUntilMs - nowMs) / 1000),
  )

  const triggerManualRefresh = useCallback(() => {
    const currentMs = Date.now()
    if (currentMs < cooldownUntilMs) return
    setCooldownUntilMs(currentMs + MANUAL_REFRESH_COOLDOWN_MS)

    requestedRewardTypesRef.current.clear()
    void ensureBaseDictionaries(true)
    void refreshWorldState()
    if (effectiveArbysError || arbitrationParsed.value.current === null) {
      void loadArbys(true)
    }
    if (effectiveIncursionsError || incursionsParsed.value.items.length === 0) {
      void loadIncursions(true)
    }
  }, [
    cooldownUntilMs,
    ensureBaseDictionaries,
    refreshWorldState,
    effectiveArbysError,
    arbitrationParsed.value.current,
    loadArbys,
    effectiveIncursionsError,
    incursionsParsed.value.items.length,
    loadIncursions,
  ])

  const retryWorldStateAndDicts = useCallback(() => {
    requestedRewardTypesRef.current.clear()
    void ensureBaseDictionaries(true)
    void refreshWorldState()
  }, [ensureBaseDictionaries, refreshWorldState])

  const retryBountyCycle = useCallback(() => {
    retryWorldStateAndDicts()
  }, [retryWorldStateAndDicts])

  return {
    lastSyncedAtMs,
    isWorldStateSnapshot,
    isRefreshingWorldState,
    worldStateSyncWarning: worldStateSyncWarning ?? endgameParseWarning,
    cooldownRemainingSec,
    triggerManualRefresh,
    retryBountyCycle,
    openWorlds: {
      data: openWorldsParsed.value,
      isLoading: worldStateInitialLoading && openWorldsParsed.value.length === 0,
      error: openWorldsParsed.parseError,
      cetusSyncError: worldStateFatalError,
      onRetry: retryWorldStateAndDicts,
    },
    fissures: {
      data: fissuresParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? fissuresParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    alerts: {
      data: alertsParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? alertsParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    invasions: {
      data: invasionsParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? invasionsParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    syndicates: {
      data: syndicatesParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? syndicatesParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    nightwave: {
      data: nightwaveParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? nightwaveParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    steelPath: {
      data: steelPathParsed.value,
      isLoading: false,
      error: steelPathParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    calendar1999: {
      data: calendar1999Parsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? calendar1999Parsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    clanInitiative: {
      data: clanInitiativeParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? clanInitiativeParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    arbitration: {
      data: arbitrationParsed.value,
      isLoading: arbysLoading,
      error: effectiveArbysError ?? arbitrationParsed.parseError,
      onRetry: () => void loadArbys(true),
    },
    incursions: {
      data: incursionsParsed.value,
      isLoading: incursionsLoading,
      error: effectiveIncursionsError ?? incursionsParsed.parseError,
      onRetry: () => void loadIncursions(true),
    },
    sortie: {
      data: sortieParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? sortieParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    voidTrader: {
      data: voidTraderParsed.value,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? voidTraderParsed.parseError,
      onRetry: retryWorldStateAndDicts,
    },
    fornaxBounties: {
      data: endgameParsed.fornaxBounties,
      isLoading: worldStateInitialLoading,
      error: worldStateFatalError ?? endgameParseErrors.fornaxBounties,
      onRetry: retryBountyCycle,
    },
  }
}
