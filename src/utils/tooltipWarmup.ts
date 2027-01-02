/**
 * 全站悬浮气泡 / 赏金浮层共享悬停预热组（Tooltip Warmup Group）：
 * - 冷启动首次悬停等待 120ms，防止鼠标划过芯片/按钮时频繁闪窗；
 * - 任一浮层处于打开态或刚关闭 350ms 窗口内，滑向相邻浮层自动以 0ms 热切；
 * - 纯轻量时间戳协调，零 React 订阅开销、零全局重渲染。
 */

export const TOOLTIP_COLD_DELAY_MS = 120
export const TOOLTIP_WARMUP_WINDOW_MS = 350
export const TOOLTIP_EXIT_DURATION_MS = 90

const activeTooltips = new Set<string>()
let lastClosedAtMs = 0

export function isTooltipGroupWarm(nowMs = performance.now()): boolean {
  if (activeTooltips.size > 0) return true
  return lastClosedAtMs > 0 && nowMs - lastClosedAtMs <= TOOLTIP_WARMUP_WINDOW_MS
}

export function getTooltipHoverDelay(
  coldDelayMs: number = TOOLTIP_COLD_DELAY_MS,
): number {
  if (coldDelayMs <= 0) return 0
  return isTooltipGroupWarm() ? 0 : coldDelayMs
}

export function markTooltipOpen(id: string): void {
  activeTooltips.add(id)
}

export function markTooltipClosed(id: string): void {
  if (activeTooltips.delete(id) || activeTooltips.size === 0) {
    lastClosedAtMs = performance.now()
  }
}
