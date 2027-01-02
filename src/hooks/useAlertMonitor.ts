import { useEffect, useRef, useState } from 'react'
import { evaluateAlertRules } from '../services/alertEngine'
import {
  readCachedVendorRotation,
  subscribeVendorRotationUpdated,
} from '../services/api/vendorRotationApi'
import { notifier } from '../services/notifier'
import {
  countActiveAlertEntries,
  getRuntimeDedupLock,
  useAlertStore,
} from '../store/useAlertStore'
import { useEndgameDataStore } from '../store/useEndgameDataStore'
import { useTodoStore } from '../store/useTodoStore'
import type { WeeklyCompletionStatus } from '../types/alerts'
import { getBeijingDailyCycleStartMs } from '../utils/time'
import { readBaroWishlistSummary } from './useBaroWishlist'
import {
  getCircuitMasteredData,
  useCircuitTracker,
} from './useCircuitTracker'
import type { DashboardDataState } from './useDashboardData'
import { useStarChartIndex } from './useStarChartIndex'
import {
  getVendorMaxedData,
  useVendorMaxedTracker,
} from './useVendorMaxedTracker'
import {
  WEEKLY_CHECK_UPDATED_EVENT,
  readWeeklyCompletionStatus,
} from './useWeeklyCheck'

const PRUNE_CHECK_INTERVAL_MS = 60_000
const ALERT_EVAL_INTERVAL_MS = 10_000
const MAX_INDIVIDUAL_BANNERS_PER_BATCH = 3

const EMPTY_WEEKLY_COMPLETION: WeeklyCompletionStatus = {
  deepArchimedea: false,
  temporalArchimedea: false,
  circuitNormal: false,
  circuitSteel: false,
  archonHunt: false,
}

/**
 * 后台动态规则提醒实时监听与分发桥接 Hook（M4.5 / M8.0-a 节流止血）
 *
 * 关键保护：
 * 1. 同时校验模块级同步 Set 去重锁（getRuntimeDedupLock）与 Store 最新同步快照 notifiedEvents，
 *    在 React 19 <StrictMode> 开发态双次挂载或高频更新下绝不连弹双窗、绝不双响。
 * 2. 同一事件命中多条启用规则时，引擎已按唯一 dedupId 合并为单条通知并标注全部命中的规则名称。
 * 3. 同批次命中多个不同事件时，提示音仅播放 1 次；弹窗超过 3 条时自动折叠汇总防刷屏。
 * 4. 评估按 10 秒时间桶或实时数据/规则变化触发，按需读取 localStorage，彻底消除每秒同步读盘与全量评估。
 * 5. 每 60 秒低开销巡检并清理超过 24 小时的历史过期去重 ID。
 */
export function useAlertMonitor(
  dashboard: DashboardDataState,
  nowMs: number,
): void {
  const rules = useAlertStore((s) => s.rules)
  const baroAlert = useAlertStore((s) => s.baroAlert)
  const circuitAlert = useAlertStore((s) => s.circuitAlert)
  const quietConfig = useAlertStore((s) => s.quietConfig)
  const notifiedEvents = useAlertStore((s) => s.notifiedEvents)

  const soundPreset = useAlertStore((s) => s.soundPreset)
  const volume = useAlertStore((s) => s.volume)
  const muted = useAlertStore((s) => s.muted)

  const circuit = useEndgameDataStore((s) => s.circuit)
  const areaBounties = useEndgameDataStore((s) => s.areaBounties)
  const fornaxBounties = useEndgameDataStore((s) => s.fornaxBounties)
  const openWorldBounties = useEndgameDataStore((s) => s.openWorldBounties)
  const isEndgameInitialLoading = useEndgameDataStore(
    (s) => s.isInitialLoading,
  )

  const incursionDailyCycleStartMs = useTodoStore(
    (s) => s.incursionDailyCycleStartMs,
  )
  const incursionCheckedIds = useTodoStore((s) => s.incursionCheckedIds)

  const circuitTracker = useCircuitTracker()
  const vendorMaxedTracker = useVendorMaxedTracker()
  const [weeklyCheckVersion, setWeeklyCheckVersion] = useState<number>(0)
  const [vendorRotationVersion, setVendorRotationVersion] = useState<number>(0)

  const { starChart } = useStarChartIndex(dashboard.lastSyncedAtMs)
  const lastPruneCheckRef = useRef<number>(0)
  const latestNowMsRef = useRef<number>(nowMs)
  latestNowMsRef.current = nowMs
  const latestOpenWorldsRef = useRef(dashboard.openWorlds.data)
  latestOpenWorldsRef.current = dashboard.openWorlds.data

  // 仅当开放世界周期状态或切换时刻变化时才触发即时评估，忽略每秒 progressPercent 刷新
  const openWorldsSignature = dashboard.openWorlds.data
    .map(
      (item) =>
        `${item.id}:${item.isReady ? 1 : 0}:${item.stateLabel}:${item.expiryMs ?? ''}`,
    )
    .join('|')

  const evalTimeBucketMs =
    Math.floor(nowMs / ALERT_EVAL_INTERVAL_MS) * ALERT_EVAL_INTERVAL_MS
  const pruneBucketMs =
    Math.floor(nowMs / PRUNE_CHECK_INTERVAL_MS) * PRUNE_CHECK_INTERVAL_MS

  // 监听同标签页与跨标签页周常打卡变更，确保周常催办即时同步最新勾选态
  useEffect(() => {
    if (typeof window === 'undefined') return
    const bump = () => setWeeklyCheckVersion((v) => v + 1)
    const handleStorage = (event: StorageEvent) => {
      if (event.key?.startsWith('wf-status-hub-weekly-check-v1:')) {
        bump()
      }
    }
    window.addEventListener(WEEKLY_CHECK_UPDATED_EVENT, bump)
    window.addEventListener('storage', handleStorage)
    const unsubVendor = subscribeVendorRotationUpdated(() =>
      setVendorRotationVersion((v) => v + 1),
    )
    return () => {
      window.removeEventListener(WEEKLY_CHECK_UPDATED_EVENT, bump)
      window.removeEventListener('storage', handleStorage)
      unsubVendor()
    }
  }, [])

  // 每 60 秒检查并自动清理超过 24 小时的历史去重 ID（无过期项时零写入）
  useEffect(() => {
    const currentNowMs = latestNowMsRef.current
    if (currentNowMs - lastPruneCheckRef.current < PRUNE_CHECK_INTERVAL_MS) {
      return
    }
    lastPruneCheckRef.current = currentNowMs
    useAlertStore.getState().pruneExpiredEvents(currentNowMs)
  }, [pruneBucketMs])

  // 按 10 秒时间桶或实时数据/规则变化触发精准合并去重提醒
  useEffect(() => {
    // 强护栏：离线快照态下必须完全跳过提醒评估与弹窗触发，严禁拿旧快照误报或污染提醒去重记录
    if (dashboard.isWorldStateSnapshot) {
      return
    }

    const hasAnyActiveAlert =
      countActiveAlertEntries({ rules, baroAlert, circuitAlert }) > 0
    if (!hasAnyActiveAlert) {
      return
    }

    const evalNowMs = latestNowMsRef.current
    const latestStore = useAlertStore.getState()
    const hasEnabledWeeklyRule = latestStore.rules.some(
      (rule) => rule.enabled && rule.category === 'weeklyTodo',
    )
    const weeklyCompletion = hasEnabledWeeklyRule
      ? readWeeklyCompletionStatus(evalNowMs)
      : EMPTY_WEEKLY_COMPLETION

    const voidTraderData = dashboard.voidTrader.data
    const needBaroWishlist =
      latestStore.baroAlert.enabled &&
      latestStore.baroAlert.notifyBeforeDeparture &&
      Boolean(voidTraderData?.isActive)
    const baroWishlistSummary = needBaroWishlist
      ? readBaroWishlistSummary(voidTraderData?.activationMs ?? null)
      : undefined
    const circuitMastered = getCircuitMasteredData()
    const vendorMaxed = getVendorMaxedData()
    const needVendorRotations = latestStore.rules.some(
      (rule) => rule.enabled && rule.category === 'vendorWeapon',
    )
    const vendorRotations = needVendorRotations
      ? {
          tenet: readCachedVendorRotation('tenet'),
          coda: readCachedVendorRotation('coda'),
        }
      : undefined
    const expectedDailyStartMs = getBeijingDailyCycleStartMs(evalNowMs)
    const activeIncursionCheckedIds =
      incursionDailyCycleStartMs === expectedDailyStartMs
        ? incursionCheckedIds
        : []

    const matched = evaluateAlertRules({
      nowMs: evalNowMs,
      openWorlds: latestOpenWorldsRef.current,
      fissures: dashboard.fissures.data,
      arbitration: dashboard.arbitration.data,
      isFissuresReady:
        !dashboard.fissures.isLoading && dashboard.fissures.error === null,
      isArbitrationReady:
        !dashboard.arbitration.isLoading &&
        dashboard.arbitration.error === null,
      voidTrader: voidTraderData,
      isVoidTraderReady:
        !dashboard.voidTrader.isLoading && dashboard.voidTrader.error === null,
      baroAlert: latestStore.baroAlert,
      baroWishlistSummary,
      circuit,
      circuitAlert: latestStore.circuitAlert,
      circuitMastered,
      areaBounties,
      fornaxBounties,
      openWorldBounties,
      vendorRotations,
      vendorMaxed,
      incursions: dashboard.incursions.data,
      isIncursionsReady:
        !dashboard.incursions.isLoading && dashboard.incursions.error === null,
      incursionCheckedIds: activeIncursionCheckedIds,
      sortie: dashboard.sortie.data,
      isSortieReady:
        !dashboard.sortie.isLoading && dashboard.sortie.error === null,
      isEndgameReady: !isEndgameInitialLoading,
      weeklyCompletion,
      rules: latestStore.rules,
      starChart,
      quietConfig,
      notifiedEvents: latestStore.notifiedEvents,
      runtimeDedupLock: getRuntimeDedupLock(),
    })

    if (matched.length === 0) {
      return
    }

    // 第一时间同步上锁（同步 Set + Zustand 持久化记录），再异步派发系统通知与提示音
    latestStore.markEventsNotified(
      matched.map((m) => m.dedupId),
      evalNowMs,
    )

    // 同批次无论命中几条不同事件，提示音仅清爽响铃 1 次；若命中规则配置了独立提示音则优先使用
    const effectiveSoundPreset =
      matched.find((m) => m.soundPreset)?.soundPreset ?? soundPreset
    void notifier.playSound({
      preset: effectiveSoundPreset,
      volume,
      muted,
    })

    if (matched.length <= MAX_INDIVIDUAL_BANNERS_PER_BATCH) {
      matched.forEach((event) => {
        void notifier.sendDesktopNotification({
          title: event.title,
          body: event.body,
          tag: event.dedupId,
        })
      })
    } else {
      const headItems = matched.slice(0, MAX_INDIVIDUAL_BANNERS_PER_BATCH - 1)
      const restItems = matched.slice(MAX_INDIVIDUAL_BANNERS_PER_BATCH - 1)

      headItems.forEach((event) => {
        void notifier.sendDesktopNotification({
          title: event.title,
          body: event.body,
          tag: event.dedupId,
        })
      })

      void notifier.sendDesktopNotification({
        title: `【组合提醒】另有 ${restItems.length} 项事件同时命中提醒规则`,
        body: restItems.map((item) => item.title).join('；'),
        tag: `wf-batch-summary-${evalNowMs}`,
      })
    }
  }, [
    dashboard.isWorldStateSnapshot,
    evalTimeBucketMs,
    openWorldsSignature,
    dashboard.fissures.data,
    dashboard.fissures.isLoading,
    dashboard.fissures.error,
    dashboard.arbitration.data,
    dashboard.arbitration.isLoading,
    dashboard.arbitration.error,
    dashboard.voidTrader.data,
    dashboard.voidTrader.isLoading,
    dashboard.voidTrader.error,
    dashboard.incursions.data,
    dashboard.incursions.isLoading,
    dashboard.incursions.error,
    dashboard.sortie.data,
    dashboard.sortie.isLoading,
    dashboard.sortie.error,
    circuit,
    areaBounties,
    fornaxBounties,
    openWorldBounties,
    isEndgameInitialLoading,
    incursionDailyCycleStartMs,
    incursionCheckedIds,
    weeklyCheckVersion,
    vendorRotationVersion,
    circuitTracker.masteredWarframes,
    circuitTracker.masteredIncarnons,
    vendorMaxedTracker.maxedTenet,
    vendorMaxedTracker.maxedCoda,
    rules,
    baroAlert,
    circuitAlert,
    starChart,
    quietConfig,
    // 依赖 notifiedEvents 以支持用户点击“清空记录并重检”后立即对场上活跃事件重新触发检测
    notifiedEvents,
    soundPreset,
    volume,
    muted,
  ])
}
