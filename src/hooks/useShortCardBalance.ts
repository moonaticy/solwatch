import { useCallback, useEffect, useRef, useState } from 'react'

export interface ShortCardBalanceOptions {
  /** 仅在同行对齐浏览态且非独占整行时激活；自由拼图或独占整行自动退场 */
  enabled: boolean
  /** 纵向条目数（或网格行数） */
  itemCount: number
  /** 条目默认基础间距（px） */
  baseGapPx: number
  /** 条目间距硬上限（px，通常 12–14） */
  maxGapPx: number
  /** 单条上下内边距单侧增幅上限（px，通常 4–6） */
  maxItemPadYDeltaPx: number
  /** 允许激活均衡的最大同行高度落差（px，超出则判定为大幅自定义并自动退场） */
  maxSurplusPx?: number
  /** 可选：外层辅助呼吸总增幅上限（px，如横幅间距与面板内边距） */
  maxChromeDeltaPx?: number
  /** 可选：布局/配置切换键，变化时立即回落基础态重测，避免多列同步变化时多帧收敛 */
  resetKey?: string | number
}

export interface ShortCardBalanceState {
  isBalanced: boolean
  gapPx: number
  itemPadYDeltaPx: number
  chromeDeltaPx: number
}

export interface ShortCardBalanceResult extends ShortCardBalanceState {
  /** 挂在填满 CardShell body 的外层容器上（flex-1 flex flex-col） */
  containerRef: (node: HTMLDivElement | null) => void
  /** 挂在自然高度包裹内容的内层容器上（严禁设 flex-1） */
  contentRef: (node: HTMLDivElement | null) => void
}

const DEFAULT_MAX_SURPLUS_PX = 140
const HEADROOM_PX = 2
const SELF_RATCHET_EPSILON_PX = 0.75
const MIN_ACTIVATE_SURPLUS_PX = 3

function roundHalfPx(value: number): number {
  return Math.round(value * 2) / 2
}

function floorHalfPx(value: number): number {
  return Math.floor(value * 2 + 1e-6) / 2
}

function computeAppliedExtraPx(
  state: ShortCardBalanceState,
  itemCount: number,
  baseGapPx: number,
): number {
  if (!state.isBalanced || itemCount <= 0) return 0
  const gapCount = Math.max(0, itemCount - 1)
  return (
    gapCount * Math.max(0, state.gapPx - baseGapPx) +
    itemCount * 2 * Math.max(0, state.itemPadYDeltaPx) +
    Math.max(0, state.chromeDeltaPx)
  )
}

/**
 * 选项 3「跨卡片同排矮卡有上限温和弹性呼吸 + 大幅自定义自动退场」：
 * - 在 rowAlignMode 浏览态且与较高同伴同行时，按可用落差将多余高度柔和分散到
 *   条目间距（硬上限）、条目上下内边距（硬上限）与极微容器呼吸中；
 * - 严格保留 3px 顶部安全裕度 + 自锁回落检测，物理杜绝 ResizeObserver 振荡与自我撑高；
 * - 一旦切至自由拼图、独占整行或同行高度落差超过 maxSurplusPx，立即退场恢复标准紧凑。
 */
export function useShortCardBalance({
  enabled,
  itemCount,
  baseGapPx,
  maxGapPx,
  maxItemPadYDeltaPx,
  maxSurplusPx = DEFAULT_MAX_SURPLUS_PX,
  maxChromeDeltaPx = 0,
  resetKey,
}: ShortCardBalanceOptions): ShortCardBalanceResult {
  const [state, setState] = useState<ShortCardBalanceState>(() => ({
    isBalanced: false,
    gapPx: baseGapPx,
    itemPadYDeltaPx: 0,
    chromeDeltaPx: 0,
  }))

  const containerElRef = useRef<HTMLDivElement | null>(null)
  const contentElRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef<ShortCardBalanceState>(state)
  stateRef.current = state

  const optsRef = useRef({
    enabled,
    itemCount,
    baseGapPx,
    maxGapPx,
    maxItemPadYDeltaPx,
    maxSurplusPx,
    maxChromeDeltaPx,
  })
  optsRef.current = {
    enabled,
    itemCount,
    baseGapPx,
    maxGapPx,
    maxItemPadYDeltaPx,
    maxSurplusPx,
    maxChromeDeltaPx,
  }

  const updateStateIfChanged = useCallback((next: ShortCardBalanceState) => {
    setState((prev) => {
      if (
        prev.isBalanced === next.isBalanced &&
        prev.gapPx === next.gapPx &&
        prev.itemPadYDeltaPx === next.itemPadYDeltaPx &&
        prev.chromeDeltaPx === next.chromeDeltaPx
      ) {
        return prev
      }
      stateRef.current = next
      return next
    })
  }, [])

  const measureAndBalance = useCallback(() => {
    const {
      enabled: isEnabled,
      itemCount: count,
      baseGapPx: baseGap,
      maxGapPx: maxGap,
      maxItemPadYDeltaPx: maxPadY,
      maxSurplusPx: maxSurplus,
      maxChromeDeltaPx: maxChrome,
    } = optsRef.current

    const baseState: ShortCardBalanceState = {
      isBalanced: false,
      gapPx: baseGap,
      itemPadYDeltaPx: 0,
      chromeDeltaPx: 0,
    }

    if (!isEnabled || count <= 0) {
      updateStateIfChanged(baseState)
      return
    }

    const containerEl = containerElRef.current
    const contentEl = contentElRef.current
    if (!containerEl || !contentEl) return

    const availH = containerEl.clientHeight
    const contentH = contentEl.getBoundingClientRect().height
    if (availH <= 0 || contentH <= 0) return

    const appliedExtra = computeAppliedExtraPx(stateRef.current, count, baseGap)

    // 自锁防护：若当前处于扩张态且同伴已缩回导致自身内容贴顶行高，先回落至基础紧凑以重测真实同伴高度
    if (appliedExtra > 0 && availH - contentH < SELF_RATCHET_EPSILON_PX) {
      updateStateIfChanged(baseState)
      return
    }

    const naturalH = Math.max(0, contentH - appliedExtra)
    const surplus = availH - naturalH

    if (surplus <= MIN_ACTIVATE_SURPLUS_PX || surplus > maxSurplus) {
      updateStateIfChanged(baseState)
      return
    }

    const budget = Math.max(0, surplus - HEADROOM_PX)
    const gapCount = Math.max(0, count - 1)
    const gapDeltaMax = Math.max(0, maxGap - baseGap)
    const padDeltaMax = Math.max(0, maxPadY)
    const chromeDeltaMax = Math.max(0, maxChrome)

    const gapCap = gapCount * gapDeltaMax
    const padCap = count * 2 * padDeltaMax
    const totalCap = gapCap + padCap + chromeDeltaMax
    if (totalCap <= 0 || budget <= 0) {
      updateStateIfChanged(baseState)
      return
    }

    const ratio = Math.min(1, budget / totalCap)
    let gapDelta = floorHalfPx(gapDeltaMax * ratio)
    let padDelta = floorHalfPx(padDeltaMax * ratio)
    let chromeDelta = Math.floor(chromeDeltaMax * ratio)

    // 贪心吸收取整尾差（0.5px 步进），彻底消除跨 DPI/字体下的十几像素残余白边
    let spent = gapCount * gapDelta + count * 2 * padDelta + chromeDelta
    let rem = budget - spent

    let progressed = true
    while (progressed && rem >= 0.5) {
      progressed = false
      if (
        gapCount > 0 &&
        gapDelta + 0.5 <= gapDeltaMax + 1e-6 &&
        rem >= gapCount * 0.5
      ) {
        gapDelta = roundHalfPx(gapDelta + 0.5)
        rem -= gapCount * 0.5
        progressed = true
      }
      if (padDelta + 0.5 <= padDeltaMax + 1e-6 && rem >= count) {
        padDelta = roundHalfPx(padDelta + 0.5)
        rem -= count
        progressed = true
      }
      if (chromeDelta + 1 <= chromeDeltaMax && rem >= 1) {
        chromeDelta += 1
        rem -= 1
        progressed = true
      }
    }

    const nextApplied =
      gapCount * gapDelta + count * 2 * padDelta + chromeDelta
    if (nextApplied <= 0) {
      updateStateIfChanged(baseState)
      return
    }

    updateStateIfChanged({
      isBalanced: true,
      gapPx: roundHalfPx(baseGap + gapDelta),
      itemPadYDeltaPx: padDelta,
      chromeDeltaPx: chromeDelta,
    })
  }, [updateStateIfChanged])

  const observerRef = useRef<ResizeObserver | null>(null)
  const rafRef = useRef<number>(0)

  const scheduleMeasure = useCallback(() => {
    if (rafRef.current !== 0) return
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0
      measureAndBalance()
    })
  }, [measureAndBalance])

  const reconnectObserver = useCallback(() => {
    if (observerRef.current) {
      observerRef.current.disconnect()
      observerRef.current = null
    }
    if (!optsRef.current.enabled || typeof ResizeObserver === 'undefined') {
      return
    }
    const containerEl = containerElRef.current
    const contentEl = contentElRef.current
    if (!containerEl || !contentEl) return

    const ro = new ResizeObserver(scheduleMeasure)
    ro.observe(containerEl)
    ro.observe(contentEl)
    observerRef.current = ro
  }, [scheduleMeasure])

  const containerRef = useCallback(
    (node: HTMLDivElement | null) => {
      containerElRef.current = node
      reconnectObserver()
      if (node) scheduleMeasure()
    },
    [reconnectObserver, scheduleMeasure],
  )

  const contentRef = useCallback(
    (node: HTMLDivElement | null) => {
      contentElRef.current = node
      reconnectObserver()
      if (node) scheduleMeasure()
    },
    [reconnectObserver, scheduleMeasure],
  )

  const prevResetKeyRef = useRef<string | number | undefined>(resetKey)

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey
      updateStateIfChanged({
        isBalanced: false,
        gapPx: baseGapPx,
        itemPadYDeltaPx: 0,
        chromeDeltaPx: 0,
      })
    }
    reconnectObserver()
    scheduleMeasure()
    return () => {
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = 0
      }
      if (observerRef.current) {
        observerRef.current.disconnect()
        observerRef.current = null
      }
    }
  }, [
    enabled,
    itemCount,
    baseGapPx,
    maxGapPx,
    maxItemPadYDeltaPx,
    maxSurplusPx,
    maxChromeDeltaPx,
    resetKey,
    reconnectObserver,
    scheduleMeasure,
    updateStateIfChanged,
  ])

  return {
    ...state,
    containerRef,
    contentRef,
  }
}
