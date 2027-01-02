import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { Eye, Star } from 'lucide-react'
import { computeFloatingRect } from '../../utils/floatingPosition'
import {
  getTooltipHoverDelay,
  markTooltipClosed,
  markTooltipOpen,
} from '../../utils/tooltipWarmup'
import {
  BOUNTY_REWARD_CATALOG,
  type BountyRewardItemKind,
} from '../../data/bountyRewardCatalog'
import type {
  AreaBountyRewardDisplayMode,
  AreaBountySubFilter,
} from '../../store/defaultLayouts'
import type { BountyRewardItem, BountyRewardRarity } from '../../types/endgame'

export interface BountyRewardsInlineListProps {
  rewards: readonly BountyRewardItem[]
  /** 浮层标题（赏金名），悬停或点击右侧触发钮查看完整三档掉落表时展示 */
  title?: string
  /** 奖励显示模式：default（默认均衡）| important（仅重要奖励）| all（展开全部三档） */
  displayMode?: AreaBountyRewardDisplayMode
  /** 兼容旧参数：未传 displayMode 时，true 等价于 'all'，false 等价于 'default' */
  expandAll?: boolean
  /** 默认或重要模式下内联最多展示的奖励数（默认 3；扎里曼/圣所与魔胎高阶均衡排版传 5） */
  maxInlineCount?: number
  /** 默认或重要模式下是否允许奖励芯片自动换行多行排布（扎里曼/圣所与魔胎高阶均衡排版为 true） */
  wrapInline?: boolean
  /** wrapInline 为 true 时的最大视觉行数封顶（如 2，自动避免芯片或 +N 孤立掉到第 3 行） */
  maxInlineLines?: number
  showRare: boolean
  showUncommon: boolean
  showCommon: boolean
  /** 卡片内奖励名称筛选关键词（非空时置顶并高亮命中项） */
  highlightQuery?: string
  /** 子模块级自定义奖励筛选（加强/仅显示、屏蔽指定奖励、按类型屏蔽） */
  subFilter?: AreaBountySubFilter | null
  /** 禁用浮层（如编辑拖拽态） */
  disabled?: boolean
}

export const AREA_REWARD_KIND_LABELS: Record<BountyRewardItemKind, string> = {
  warframe: '战甲蓝图',
  weapon: '武器蓝图',
  antivirus: '杀毒 Mod',
  arcane: '赋能',
  mod: 'Mod',
  aya: '阿耶精华',
  ayatan: '阿耶檀识',
  lens: '专精晶体',
  relic: '虚空遗物',
  endo: '内融核心',
  credits: '星币',
  resource: '地区资源',
  other: '其他',
}

export const AREA_REWARD_KIND_ORDER: readonly BountyRewardItemKind[] = [
  'credits',
  'endo',
  'resource',
  'lens',
  'ayatan',
  'aya',
  'warframe',
  'weapon',
  'antivirus',
  'mod',
  'arcane',
  'relic',
  'other',
]

const RARITY_ROW_META: ReadonlyArray<{
  rarity: BountyRewardRarity
  label: string
  semTone: 'amber' | 'neutral' | 'warm'
}> = [
  {
    rarity: 'rare',
    label: '稀有',
    semTone: 'amber',
  },
  {
    rarity: 'uncommon',
    label: '罕见',
    semTone: 'neutral',
  },
  {
    rarity: 'common',
    label: '普通',
    semTone: 'warm',
  },
]

const RARITY_ORDER: Record<BountyRewardRarity, number> = {
  rare: 0,
  uncommon: 1,
  common: 2,
}

const RARITY_BONUS: Record<BountyRewardRarity, number> = {
  rare: 30,
  uncommon: 15,
  common: 0,
}

const FALLBACK_RARITY_BONUS: Record<BountyRewardRarity, number> = {
  rare: 60,
  uncommon: 30,
  common: 0,
}

const WARFRAME_NAME_RE = /(总图|头部神经光元|头部|机体|系统)/
const WEAPON_NAME_RE =
  /(枪管|枪机|枪托|机匣|刀刃|握柄|弓臂|弓弦|剑刃|连接器|饰物|锤头|枪刃|蓝图)/
const LOW_PRIORITY_RESOURCE_RE =
  /(内融核心|星币|艾弗旺样本|沥青布碎片|科腐者主板|科腐者几丁质)/
const QUANTITY_PREFIX_RE = /^×[\d,]+\s+/

function normalizeRewardPath(rawType: string): string {
  return rawType.replace('/Lotus/StoreItems/', '/Lotus/')
}

function stripQuantityPrefix(name: string): string {
  return name.replace(QUANTITY_PREFIX_RE, '').trim()
}

/**
 * 统一赏金奖励显示简写：将「头部神经光元」简写为「头部」，
 * 在单行精选芯片、展开全部奖励模式与完整三档掉落浮层中保持口径完全一致。
 */
export function formatBountyRewardName(name: string): string {
  return name.replace(/头部神经光元/g, '头部')
}

/**
 * 归一化奖励规范名（去除 ×数量 前缀并将「头部神经光元」统一简写为「头部」），
 * 便于跨阶位统一匹配同一奖励（例如不同数量的「内融核心」「星币」「实验性电弧继电器」）。
 */
export function getCanonicalBountyRewardName(rawName: string): string {
  return stripQuantityPrefix(formatBountyRewardName(rawName))
}

/**
 * 统一赏金奖励关键词匹配：
 * 去首尾空格、大小写不敏感，同时比对原始全称与简写后名称，
 * 确保输入「头部」「头部神经光元」「阿耶」「内融」或英文战甲名均能精准命中。
 */
export function matchesBountyRewardQuery(
  rawName: string,
  query: string,
): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return false
  if (rawName.toLowerCase().includes(q)) return true
  return formatBountyRewardName(rawName).toLowerCase().includes(q)
}

/**
 * 判断某条赏金的完整三档奖励池中是否包含至少 1 个匹配当前筛选关键词的奖励。
 */
export function bountyHasMatchingReward(
  rewards: readonly BountyRewardItem[],
  query: string,
): boolean {
  if (!query.trim()) return true
  return rewards.some((item) => matchesBountyRewardQuery(item.name, query))
}

export function resolveBountyRewardKind(
  item: BountyRewardItem,
): BountyRewardItemKind {
  const norm = normalizeRewardPath(item.rawType)
  const entry = BOUNTY_REWARD_CATALOG[norm]
  if (entry) return entry.kind
  if (norm.includes('/WarframeRecipes/') || norm.includes('/Powersuits/')) {
    return 'warframe'
  }
  if (norm.includes('/Recipes/Weapons/') || norm.includes('/WeaponParts/')) {
    return 'weapon'
  }
  if (norm.includes('/Immortal/Antivirus')) return 'antivirus'
  if (norm.includes('/CosmeticEnhancers/')) return 'arcane'
  if (norm.includes('/Upgrades/Mods/')) return 'mod'
  if (norm.includes('/Projections/')) return 'relic'

  const baseName = getCanonicalBountyRewardName(item.name)
  if (baseName.includes('星币')) return 'credits'
  if (baseName.includes('内融核心')) return 'endo'
  if (baseName.includes('阿耶精华')) return 'aya'
  if (baseName.includes('阿耶檀识')) return 'ayatan'
  if (baseName.includes('晶体')) return 'lens'
  if (baseName.includes('遗物')) return 'relic'
  if (baseName.includes('赋能')) return 'arcane'
  if (WARFRAME_NAME_RE.test(baseName)) return 'warframe'
  if (WEAPON_NAME_RE.test(baseName)) return 'weapon'
  return 'resource'
}

function resolveCatalogKind(item: BountyRewardItem): BountyRewardItemKind | null {
  const norm = normalizeRewardPath(item.rawType)
  const entry = BOUNTY_REWARD_CATALOG[norm]
  if (entry) return entry.kind
  if (norm.includes('/WarframeRecipes/') || norm.includes('/Powersuits/')) {
    return 'warframe'
  }
  if (norm.includes('/Recipes/Weapons/') || norm.includes('/WeaponParts/')) {
    return 'weapon'
  }
  if (norm.includes('/Immortal/Antivirus')) return 'antivirus'
  if (norm.includes('/CosmeticEnhancers/')) return 'arcane'
  if (norm.includes('/Upgrades/Mods/')) return 'mod'
  if (norm.includes('/Projections/')) return 'relic'
  return null
}

/** 判断某项奖励是否属于「重要奖励」（战甲/武器蓝图、杀毒Mod、赋能、稀有/普通Mod、阿耶精华、晶体、遗物、阿耶檀识、高价值特产） */
export function isImportantBountyReward(item: BountyRewardItem): boolean {
  return scoreImportantBountyReward(item) >= 360
}

/** 匹配单条自定义规则名称（优先比对去数量规范名，同时兼容全称关键词匹配） */
export function matchesBountyRewardRule(
  item: BountyRewardItem,
  ruleName: string,
): boolean {
  const target = getCanonicalBountyRewardName(ruleName).toLowerCase()
  if (!target) return false
  const canonical = getCanonicalBountyRewardName(item.name).toLowerCase()
  if (canonical === target) return true
  if (canonical.includes(target)) return true
  return item.name.toLowerCase().includes(target)
}

export function isBountyRewardFocused(
  item: BountyRewardItem,
  subFilter?: AreaBountySubFilter | null,
): boolean {
  if (!subFilter || subFilter.focusRewards.length === 0) return false
  return subFilter.focusRewards.some((target) =>
    matchesBountyRewardRule(item, target),
  )
}

export function isBountyRewardBlocked(
  item: BountyRewardItem,
  subFilter?: AreaBountySubFilter | null,
): boolean {
  if (!subFilter) return false
  // 显式关注的自定义奖励优先级高于按类型屏蔽，防止用户屏蔽大类后误伤自己关注的特产
  if (isBountyRewardFocused(item, subFilter)) return false
  if (
    subFilter.blockedRewards.length > 0 &&
    subFilter.blockedRewards.some((target) =>
      matchesBountyRewardRule(item, target),
    )
  ) {
    return true
  }
  if (subFilter.blockedKinds.length > 0) {
    const kind = resolveBountyRewardKind(item)
    if (subFilter.blockedKinds.includes(kind)) return true
  }
  return false
}

export function filterBountyRewardsBySubFilter(
  rewards: readonly BountyRewardItem[],
  subFilter?: AreaBountySubFilter | null,
): BountyRewardItem[] {
  if (!subFilter) return [...rewards]
  const unblocked = rewards.filter(
    (item) => !isBountyRewardBlocked(item, subFilter),
  )
  if (subFilter.focusRewards.length > 0 && subFilter.focusMode === 'only') {
    return unblocked.filter((item) => isBountyRewardFocused(item, subFilter))
  }
  return unblocked
}

export function bountyHasFocusedReward(
  rewards: readonly BountyRewardItem[],
  subFilter?: AreaBountySubFilter | null,
): boolean {
  if (!subFilter || subFilter.focusRewards.length === 0) return false
  return rewards.some((item) => isBountyRewardFocused(item, subFilter))
}

export function bountyMatchesSubFilter(
  rewards: readonly BountyRewardItem[],
  subFilter?: AreaBountySubFilter | null,
): boolean {
  if (!subFilter) return true
  if (subFilter.focusRewards.length > 0 && subFilter.focusMode === 'only') {
    return bountyHasFocusedReward(rewards, subFilter)
  }
  return true
}

export function countActiveSubFilterRules(
  subFilter?: AreaBountySubFilter | null,
): number {
  if (!subFilter) return 0
  return (
    subFilter.focusRewards.length +
    subFilter.blockedRewards.length +
    subFilter.blockedKinds.length
  )
}

/**
 * 区域赏金与平原赏金统一的重要奖励优先级打分函数：
 * 1. 战甲蓝图 / 部件（总图、头部神经光元/头部、机体、系统等）
 * 2. 武器蓝图 / 部件（枪管、枪机、枪托、机匣、刀刃、握柄、弓臂、弓弦、剑刃、蓝图等）
 * 3. 重要 Mod 与高价值稀有物（杀毒 Mod、赋能、稀有/套装/光环/双属性 Mod、阿耶精华、特殊晶体、遗物等）
 * 4. 常规资源降权（内融核心、星币、艾弗旺样本、沥青布碎片、科腐者主板/几丁质、普通矿石素材仅在不足 3 项时按 稀有 → 罕见 → 普通 兜底补齐）
 */
export function scoreImportantBountyReward(item: BountyRewardItem): number {
  const kind = resolveCatalogKind(item)
  const baseName = stripQuantityPrefix(item.name)
  const rBonus = RARITY_BONUS[item.rarity]
  const fbBonus = FALLBACK_RARITY_BONUS[item.rarity]

  if (kind === 'credits' || baseName.includes('星币')) {
    return 20 + fbBonus
  }
  if (kind === 'endo' || baseName.includes('内融核心')) {
    return 70 + fbBonus
  }
  if (LOW_PRIORITY_RESOURCE_RE.test(baseName)) {
    return 100 + fbBonus
  }

  if (
    kind === 'warframe' ||
    (WARFRAME_NAME_RE.test(baseName) && kind !== 'weapon' && kind !== 'resource')
  ) {
    return 1000 + rBonus
  }

  const isLens = kind === 'lens' || baseName.includes('晶体')
  if (kind === 'weapon' || (!isLens && WEAPON_NAME_RE.test(baseName))) {
    return 850 + rBonus
  }

  if (kind === 'antivirus') return 760 + rBonus
  if (kind === 'arcane' || baseName.includes('赋能')) return 740 + rBonus

  if (kind === 'mod') {
    if (item.rarity === 'rare') return 710
    if (item.isHighlight) return 670 + rBonus
    return 600 + rBonus
  }

  if (kind === 'aya' || baseName.includes('阿耶精华')) return 640 + rBonus
  if (isLens) return 580 + rBonus
  if (kind === 'relic' || baseName.includes('遗物')) return 530 + rBonus
  if (kind === 'ayatan' || baseName.includes('阿耶檀识')) return 480 + rBonus

  if (item.isHighlight) {
    return 360 + rBonus
  }

  return 120 + fbBonus
}

/**
 * 统一筛选最多 N 个重要赏金奖励（默认 3 项）：
 * - 当存在 subFilter 关注项或非空 query 时，强制置顶关注项与命中项（去重后最多取 N 项，关注项绝不被裁切）；
 * - 若 onlyImportant 为 true，仅保留重要奖励（战甲/武器/杀毒/赋能/Mod/阿耶/晶体/遗物/阿耶檀识/限定特产）+ 关注/搜索命中项；
 * - 若命中项不足 N 项且非 onlyImportant，剩余空位按原有重要度打分补齐。
 */
export function selectImportantBountyRewards(
  rewards: readonly BountyRewardItem[],
  maxCount = 3,
  query = '',
  options?: {
    onlyImportant?: boolean
    subFilter?: AreaBountySubFilter | null
  },
): BountyRewardItem[] {
  if (rewards.length === 0 || maxCount <= 0) return []

  const hasQuery = query.trim().length > 0
  const onlyImportant = Boolean(options?.onlyImportant)
  const subFilter = options?.subFilter ?? null

  const ranked = rewards
    .map((item, idx) => {
      const focused = isBountyRewardFocused(item, subFilter)
      const matched = hasQuery ? matchesBountyRewardQuery(item.name, query) : false
      const score = scoreImportantBountyReward(item)
      return {
        item,
        idx,
        focused,
        matched,
        isHighlight: Boolean(item.isHighlight),
        score,
        dedupKey: stripQuantityPrefix(
          formatBountyRewardName(item.name),
        ).toLowerCase(),
      }
    })
    .filter((entry) => {
      if (!onlyImportant) return true
      return entry.focused || entry.matched || entry.score >= 360
    })
    .sort((a, b) => {
      if (a.focused !== b.focused) return a.focused ? -1 : 1
      if (a.matched !== b.matched) return a.matched ? -1 : 1
      if (a.isHighlight !== b.isHighlight) return a.isHighlight ? -1 : 1
      if (b.score !== a.score) return b.score - a.score
      const rDiff = RARITY_ORDER[a.item.rarity] - RARITY_ORDER[b.item.rarity]
      if (rDiff !== 0) return rDiff
      return a.idx - b.idx
    })

  const seen = new Set<string>()
  const selected: BountyRewardItem[] = []
  for (const entry of ranked) {
    if (seen.has(entry.dedupKey)) continue
    seen.add(entry.dedupKey)
    selected.push(entry.item)
    if (selected.length >= maxCount && !entry.focused) break
  }

  return selected
}

function formatChance(chance: number | null): string | null {
  if (chance === null || !Number.isFinite(chance)) return null
  return `${chance >= 10 ? chance.toFixed(1) : chance.toFixed(2)}%`
}

const MATCHED_CHIP_CLASS =
  'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)] ring-1 ring-inset ring-[var(--accent-border)]'

const BOOSTED_CHIP_CLASS =
  'bg-[var(--accent-solid)] font-semibold text-[var(--accent-on-solid)] shadow-2xs ring-1 ring-inset ring-[var(--accent-border)]'

// ==================== 纯垂直高初速阻尼动效常量 ====================

type PopoverMode = 'closed' | 'hover' | 'pinned'
type AnimDirection = 'open' | 'close'

interface VerticalGeometry {
  left: number
  width: number
  targetH: number
  placement: 'top' | 'bottom'
  /** placement === 'top' 时的固定底边；placement === 'bottom' 时的固定顶边 */
  anchorY: number
}

const VIEWPORT_PADDING = 12
const POPOVER_GAP_PX = 10
const TARGET_MAX_WIDTH = 304
const TARGET_MAX_HEIGHT = 520
const TARGET_MAX_VH_RATIO = 0.78
const OPEN_DURATION_MS = 240
const CLOSE_SPEED_MULTIPLIER = 1.6
const CLOSE_DURATION_MS = Math.round(OPEN_DURATION_MS / CLOSE_SPEED_MULTIPLIER)
const HOVER_OPEN_DELAY_MS = 100
const INLINE_OUTER_GAP_PX = 6
const INLINE_CHIP_GAP_PX = 4

function triggerPlusLabelExtraWidth(hiddenCount: number): number {
  if (hiddenCount <= 0) return 0
  return 4 + `+${hiddenCount}`.length * 7
}

interface SingleLineMeasureCache {
  sig: string
  rewardsLength: number
  chipWidths: number[]
  triggerWidthAtN: number
  hiddenAtN: number
  lastRowWidth: number
}

function computeSingleLineFitCount(
  rowWidth: number,
  chipWidths: readonly number[],
  triggerWidthAtN: number,
  hiddenAtN: number,
  totalRewardsCount: number,
): number {
  const n = chipWidths.length
  if (n <= 1 || rowWidth <= 0) return n

  const baseExtra = triggerPlusLabelExtraWidth(hiddenAtN)

  // 从大到小寻找可完整无截断放入的最大前缀数量 k（至少保留首枚，溢出项全部折叠计入 +N）
  for (let k = n; k >= 2; k -= 1) {
    const hiddenForK = Math.max(0, totalRewardsCount - k)
    const triggerW =
      triggerWidthAtN +
      Math.max(0, triggerPlusLabelExtraWidth(hiddenForK) - baseExtra)
    const available = rowWidth - triggerW - INLINE_OUTER_GAP_PX
    let used = 0
    for (let i = 0; i < k; i += 1) {
      used += chipWidths[i] + (i > 0 ? INLINE_CHIP_GAP_PX : 0)
    }
    if (used <= available) {
      return k
    }
  }
  return 1
}

function expo(n: number): number {
  return n === 1 ? 1 : 1 - Math.pow(2, -13 * n)
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    'popover' in HTMLElement.prototype
  )
}

function computeTargetWidth(): number {
  if (typeof window === 'undefined') return TARGET_MAX_WIDTH
  return Math.round(
    Math.min(TARGET_MAX_WIDTH, Math.max(220, window.innerWidth - VIEWPORT_PADDING * 2)),
  )
}

function computeMaxShellHeight(): number {
  if (typeof window === 'undefined') return TARGET_MAX_HEIGHT
  return Math.max(
    180,
    Math.min(TARGET_MAX_HEIGHT, Math.floor(window.innerHeight * TARGET_MAX_VH_RATIO)),
  )
}

/**
 * 赏金掉落展示组件：
 * - 默认（expandAll = false）：左侧静态展示最多 3 个重要奖励无框芯片（零 hover/click 误触），
 *   仅最右侧 rounded-full 胶囊按钮（Eye + +N）唤起完全不透明的完整三档掉落浮层；
 *   - 纯垂直上下高初速阻尼动效（expo 240ms 展开 / 1.6× 约 150ms 收回 / 水平全程锁死 0 斜移）；
 *   - 整像素对齐 + 静止态彻底卸除 transform / will-change，保障 Windows 高分屏 DirectWrite 锐利字体渲染；
 *   - 悬停预览态与任意收回过程中外层始终 pointer-events-none，物理杜绝乒乓闪烁。
 * - 展开模式（expandAll = true）：按 稀有 / 罕见 / 普通 分三行原地完整展示，同步高亮筛选命中项。
 */
export function BountyRewardsInlineList({
  rewards,
  title = '赏金掉落池',
  displayMode,
  expandAll = false,
  maxInlineCount = 3,
  wrapInline = false,
  maxInlineLines,
  showRare,
  showUncommon,
  showCommon,
  highlightQuery = '',
  subFilter = null,
  disabled = false,
}: BountyRewardsInlineListProps) {
  const effectiveMode: AreaBountyRewardDisplayMode =
    displayMode ?? (expandAll ? 'all' : 'default')
  const isAllMode = effectiveMode === 'all'
  const isImportantMode = effectiveMode === 'important'
  const popoverId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const wrapContainerRef = useRef<HTMLDivElement | null>(null)
  const singleLineChipsRef = useRef<HTMLDivElement | null>(null)
  const lastWrapWidthRef = useRef<number>(0)
  const singleLineCacheRef = useRef<SingleLineMeasureCache | null>(null)
  const shellRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const hoverTimerRef = useRef<number | null>(null)
  const rafRef = useRef<number>(0)

  // 动画连续状态全部存于 ref，彻底免疫父组件每秒倒计时重渲染的干扰
  const progressRef = useRef<number>(0)
  const directionRef = useRef<AnimDirection>('close')
  const modeRef = useRef<PopoverMode>('closed')
  const geomRef = useRef<VerticalGeometry>({
    left: 0,
    width: TARGET_MAX_WIDTH,
    targetH: 240,
    placement: 'top',
    anchorY: 260,
  })
  const needsMeasureRef = useRef<boolean>(false)

  const [mode, setMode] = useState<PopoverMode>('closed')
  const [isMounted, setIsMounted] = useState<boolean>(false)
  const [lockedWidth, setLockedWidth] = useState<number>(TARGET_MAX_WIDTH)
  const [maxBodyHeight, setMaxBodyHeight] = useState<number>(460)

  const isOpen = mode !== 'closed'
  const isPinned = mode === 'pinned'

  const trimmedQuery = highlightQuery.trim()
  const hasQuery = trimmedQuery.length > 0

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }, [])

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  const applyVisualState = useCallback((p: number, dir: AnimDirection) => {
    const progress = clamp01(p)
    progressRef.current = progress
    const isSettledOpen = progress >= 1

    const g = geomRef.current
    const curH = isSettledOpen ? g.targetH : Math.round(g.targetH * progress)
    const curTop =
      g.placement === 'top' ? g.anchorY - curH : g.anchorY

    const shell = shellRef.current
    if (shell) {
      shell.style.left = `${g.left}px`
      shell.style.top = `${curTop}px`
      shell.style.width = `${g.width}px`
      shell.style.height = `${curH}px`
      shell.style.opacity = isSettledOpen
        ? '1'
        : clamp01(progress / 0.22).toFixed(3)
      shell.style.transform = 'none'
      shell.style.willChange = isSettledOpen ? 'auto' : 'height, opacity'
    }

    const content = contentRef.current
    if (content) {
      if (isSettledOpen) {
        // 静止态彻底卸除 GPU 合成层，恢复 Windows DirectWrite 原生锐利字体渲染
        content.style.opacity = '1'
        content.style.transform = 'none'
        content.style.willChange = 'auto'
      } else {
        const contentOpacity =
          dir === 'open'
            ? clamp01((progress - 0.12) / 0.6)
            : clamp01((progress - 0.55) / 0.45)
        const sign = g.placement === 'top' ? 1 : -1
        const slideY = Math.round((1 - contentOpacity) * 6 * sign)

        content.style.opacity = contentOpacity.toFixed(3)
        content.style.transform = slideY === 0 ? 'none' : `translateY(${slideY}px)`
        content.style.willChange = 'transform, opacity'
      }
    }
  }, [])

  const measureGeometry = useCallback(() => {
    const triggerEl = triggerRef.current
    const contentEl = contentRef.current
    if (!triggerEl || !contentEl) return

    const tRect = triggerEl.getBoundingClientRect()
    const targetW = computeTargetWidth()
    const maxShellH = computeMaxShellHeight()
    const headerH = 40
    const nextMaxBody = Math.max(120, maxShellH - headerH)
    setMaxBodyHeight((prev) => (prev === nextMaxBody ? prev : nextMaxBody))

    const naturalH = Math.ceil(contentEl.scrollHeight) + 2
    const targetH = Math.round(
      Math.max(Math.ceil(tRect.height) + 40, Math.min(maxShellH, naturalH)),
    )

    const { left: endLeft, top, placement } = computeFloatingRect({
      anchorRect: tRect,
      floatingWidth: targetW,
      floatingHeight: targetH,
      preferredPlacement: 'top',
      flipStrategy: 'prefer-larger',
      align: 'center',
      gap: POPOVER_GAP_PX,
      viewportPadding: VIEWPORT_PADDING,
    })

    const anchorY = placement === 'top' ? top + targetH : top

    geomRef.current = {
      left: endLeft,
      width: targetW,
      targetH,
      placement,
      anchorY,
    }
  }, [])

  const animateTo = useCallback(
    (dir: AnimDirection) => {
      stopRaf()
      directionRef.current = dir

      if (prefersReducedMotion()) {
        if (dir === 'open') {
          applyVisualState(1, 'open')
        } else {
          applyVisualState(0, 'close')
          setIsMounted(false)
        }
        return
      }

      const startP = progressRef.current

      if (dir === 'open') {
        const remaining = Math.max(0, 1 - startP)
        if (remaining < 0.002) {
          applyVisualState(1, 'open')
          return
        }
        const duration = Math.max(45, Math.round(OPEN_DURATION_MS * remaining))
        const startTime = performance.now()

        const tick = (now: number) => {
          const t = clamp01((now - startTime) / duration)
          const p = startP + (1 - startP) * expo(t)
          applyVisualState(p, 'open')
          if (t < 1) {
            rafRef.current = requestAnimationFrame(tick)
          } else {
            rafRef.current = 0
            applyVisualState(1, 'open')
          }
        }
        rafRef.current = requestAnimationFrame(tick)
      } else {
        if (startP < 0.002) {
          applyVisualState(0, 'close')
          setIsMounted(false)
          return
        }
        const duration = Math.max(45, Math.round(CLOSE_DURATION_MS * startP))
        const startTime = performance.now()

        const tick = (now: number) => {
          const t = clamp01((now - startTime) / duration)
          const p = startP * (1 - expo(t))
          applyVisualState(p, 'close')
          if (t < 1) {
            rafRef.current = requestAnimationFrame(tick)
          } else {
            rafRef.current = 0
            applyVisualState(0, 'close')
            if (modeRef.current === 'closed') {
              setIsMounted(false)
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick)
      }
    },
    [stopRaf, applyVisualState],
  )

  const openInMode = useCallback(
    (nextMode: 'hover' | 'pinned') => {
      clearHoverTimer()
      const wasMounted = isMounted
      modeRef.current = nextMode
      setMode(nextMode)
      markTooltipOpen(popoverId)

      if (!wasMounted) {
        const nextW = computeTargetWidth()
        setLockedWidth(nextW)
        needsMeasureRef.current = true
        setIsMounted(true)
      } else {
        // 若正在收回途中再次触发打开，立即从当前 progress 平滑反向弹开
        animateTo('open')
      }
    },
    [clearHoverTimer, isMounted, animateTo, popoverId],
  )

  const closePopover = useCallback(
    (immediate = false) => {
      clearHoverTimer()
      modeRef.current = 'closed'
      setMode('closed')
      markTooltipClosed(popoverId)

      if (immediate) {
        stopRaf()
        progressRef.current = 0
        setIsMounted(false)
        return
      }
      if (isMounted) {
        animateTo('close')
      }
    },
    [clearHoverTimer, stopRaf, isMounted, animateTo, popoverId],
  )

  // 卸载清理定时器与 rAF
  useEffect(() => {
    return () => {
      clearHoverTimer()
      stopRaf()
      markTooltipClosed(popoverId)
    }
  }, [clearHoverTimer, stopRaf, popoverId])

  useEffect(() => {
    if (disabled && (isOpen || isMounted)) {
      closePopover(true)
    }
  }, [disabled, isOpen, isMounted, closePopover])

  // 仅在浮层首次挂载时开启原生 Top Layer、单次测量起止矩形并启动展开 rAF（彻底免疫父级每秒倒计时重渲染）
  useLayoutEffect(() => {
    if (!isMounted) return
    const shell = shellRef.current
    if (!shell) return

    const useNativeTopLayer = supportsNativePopover()
    if (useNativeTopLayer) {
      try {
        if (!shell.matches(':popover-open')) {
          shell.showPopover()
        }
      } catch {
        // 降级为 Portal fixed z-[70]
      }
    }

    if (needsMeasureRef.current) {
      needsMeasureRef.current = false
      measureGeometry()
      applyVisualState(0, 'open')
      animateTo('open')
    }

    return () => {
      stopRaf()
      if (useNativeTopLayer) {
        try {
          if (shell.matches(':popover-open')) {
            shell.hidePopover()
          }
        } catch {
          // 静默忽略已卸载节点
        }
      }
    }
  }, [isMounted, measureGeometry, applyVisualState, animateTo, stopRaf])

  // 打开期间监听 Esc、外部点击、外部滚动（过滤浮层内部滚动）与窗口尺寸变化
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closePopover(false)
      }
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (
        triggerRef.current?.contains(target) ||
        shellRef.current?.contains(target)
      ) {
        return
      }
      closePopover(false)
    }

    const handleScroll = (event: Event) => {
      const target = event.target
      if (target instanceof Node && shellRef.current?.contains(target)) {
        return
      }
      closePopover(false)
    }

    const handleResize = () => {
      const nextW = computeTargetWidth()
      setLockedWidth(nextW)
      measureGeometry()
      applyVisualState(progressRef.current, directionRef.current)
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
    }
  }, [isOpen, closePopover, measureGeometry, applyVisualState])

  const effectiveRewards = useMemo(
    () => filterBountyRewardsBySubFilter(rewards, subFilter),
    [rewards, subFilter],
  )

  const allGroupedRows = useMemo(() => {
    if (rewards.length === 0) return []
    const grouped: Record<BountyRewardRarity, BountyRewardItem[]> = {
      rare: [],
      uncommon: [],
      common: [],
    }
    for (const item of rewards) {
      grouped[item.rarity].push(item)
    }
    return RARITY_ROW_META.map((meta) => ({
      meta,
      items: grouped[meta.rarity],
    })).filter((row) => row.items.length > 0)
  }, [rewards])

  const filteredExpandedRows = useMemo(() => {
    if (!isAllMode || effectiveRewards.length === 0) return []
    const enabledMap: Record<BountyRewardRarity, boolean> = {
      rare: showRare,
      uncommon: showUncommon,
      common: showCommon,
    }
    const grouped: Record<BountyRewardRarity, BountyRewardItem[]> = {
      rare: [],
      uncommon: [],
      common: [],
    }
    for (const item of effectiveRewards) {
      grouped[item.rarity].push(item)
    }
    return RARITY_ROW_META.filter((meta) => enabledMap[meta.rarity])
      .map((meta) => {
        const list = grouped[meta.rarity]
        if (subFilter && subFilter.focusRewards.length > 0) {
          list.sort((a, b) => {
            const af = isBountyRewardFocused(a, subFilter)
            const bf = isBountyRewardFocused(b, subFilter)
            return af === bf ? 0 : af ? -1 : 1
          })
        }
        return { meta, items: list }
      })
      .filter((row) => row.items.length > 0)
  }, [
    isAllMode,
    effectiveRewards,
    showRare,
    showUncommon,
    showCommon,
    subFilter,
  ])

  const topRewards = useMemo(
    () =>
      isAllMode
        ? []
        : selectImportantBountyRewards(
            effectiveRewards,
            maxInlineCount,
            trimmedQuery,
            {
              onlyImportant: isImportantMode,
              subFilter,
            },
          ),
    [
      isAllMode,
      effectiveRewards,
      maxInlineCount,
      trimmedQuery,
      isImportantMode,
      subFilter,
    ],
  )

  const topRewardsSignature = useMemo(
    () =>
      topRewards
        .map((item) => {
          const name = formatBountyRewardName(item.name)
          const boosted = isBountyRewardFocused(item, subFilter) ? '1' : '0'
          const matched =
            hasQuery && matchesBountyRewardQuery(item.name, trimmedQuery)
              ? '1'
              : '0'
          const hl = item.isHighlight ? '1' : '0'
          return `${item.id}:${name}:${boosted}${matched}${hl}`
        })
        .join('|'),
    [topRewards, subFilter, hasQuery, trimmedQuery],
  )

  const [visibleInlineCount, setVisibleInlineCount] = useState<number>(
    () => topRewards.length,
  )

  const shouldEnforceMaxLines =
    !isAllMode &&
    wrapInline &&
    typeof maxInlineLines === 'number' &&
    maxInlineLines > 0 &&
    topRewards.length > 0

  const shouldFitSingleLine =
    !isAllMode && !wrapInline && topRewards.length > 1

  // 当候选奖励或排版模式变化时，清空单行宽度缓存并重置为完整上限，由下方 layoutEffect 在绘制前同步收敛
  useLayoutEffect(() => {
    singleLineCacheRef.current = null
    setVisibleInlineCount(topRewards.length)
  }, [
    topRewardsSignature,
    topRewards.length,
    rewards.length,
    wrapInline,
    maxInlineLines,
    isAllMode,
  ])

  // 单行模式：绘制前一次性测量全部候选芯片自然宽度并锁定缓存；同一签名与宽度下绝不重复触发 setState，彻底杜绝振荡
  useLayoutEffect(() => {
    if (!shouldFitSingleLine) return
    const rowEl = wrapContainerRef.current
    const chipsEl = singleLineChipsRef.current
    const triggerEl = triggerRef.current
    if (!rowEl || !chipsEl || !triggerEl) return

    const rowWidth = Math.round(rowEl.clientWidth)
    if (rowWidth <= 0) return

    const existing = singleLineCacheRef.current
    if (
      existing &&
      existing.sig === topRewardsSignature &&
      existing.rewardsLength === rewards.length &&
      existing.chipWidths.length === topRewards.length
    ) {
      if (Math.abs(existing.lastRowWidth - rowWidth) <= 1) {
        return
      }
      existing.lastRowWidth = rowWidth
      const nextFit = computeSingleLineFitCount(
        rowWidth,
        existing.chipWidths,
        existing.triggerWidthAtN,
        existing.hiddenAtN,
        rewards.length,
      )
      setVisibleInlineCount((prev) => (prev === nextFit ? prev : nextFit))
      return
    }

    if (visibleInlineCount !== topRewards.length) {
      setVisibleInlineCount(topRewards.length)
      return
    }

    const chipEls = Array.from(chipsEl.children) as HTMLElement[]
    if (chipEls.length !== topRewards.length) return

    const chipWidths = chipEls.map((el) =>
      Math.ceil(el.getBoundingClientRect().width),
    )
    const triggerWidthAtN = Math.ceil(triggerEl.getBoundingClientRect().width)
    const hiddenAtN = Math.max(0, rewards.length - topRewards.length)

    singleLineCacheRef.current = {
      sig: topRewardsSignature,
      rewardsLength: rewards.length,
      chipWidths,
      triggerWidthAtN,
      hiddenAtN,
      lastRowWidth: rowWidth,
    }

    const nextFit = computeSingleLineFitCount(
      rowWidth,
      chipWidths,
      triggerWidthAtN,
      hiddenAtN,
      rewards.length,
    )
    if (nextFit !== visibleInlineCount) {
      setVisibleInlineCount(nextFit)
    }
  }, [
    shouldFitSingleLine,
    topRewardsSignature,
    topRewards.length,
    rewards.length,
    visibleInlineCount,
  ])

  // 单行模式容器宽度变化（窗口缩放、目录显隐、卡片调宽）时直接复用自然宽度缓存重算，零闪烁零重绘循环
  useEffect(() => {
    if (!shouldFitSingleLine || typeof ResizeObserver === 'undefined') return
    const rowEl = wrapContainerRef.current
    if (!rowEl) return

    const ro = new ResizeObserver((entries) => {
      const nextWidth = Math.round(
        entries[0]?.contentRect.width ?? rowEl.clientWidth,
      )
      if (nextWidth <= 0) return

      const cache = singleLineCacheRef.current
      if (
        !cache ||
        cache.sig !== topRewardsSignature ||
        cache.rewardsLength !== rewards.length ||
        cache.chipWidths.length !== topRewards.length
      ) {
        setVisibleInlineCount(topRewards.length)
        return
      }

      if (Math.abs(nextWidth - cache.lastRowWidth) <= 1) {
        return
      }
      cache.lastRowWidth = nextWidth

      const nextFit = computeSingleLineFitCount(
        nextWidth,
        cache.chipWidths,
        cache.triggerWidthAtN,
        cache.hiddenAtN,
        cache.rewardsLength,
      )
      setVisibleInlineCount((prev) => (prev === nextFit ? prev : nextFit))
    })
    ro.observe(rowEl)
    return () => ro.disconnect()
  }, [shouldFitSingleLine, topRewardsSignature, topRewards.length, rewards.length])

  // 严格校验多行芯片 + 右侧 +N 按钮的视觉行数，超出 maxInlineLines 时同步收口一项，杜绝 +N 孤立掉到第 3 行
  useLayoutEffect(() => {
    if (!shouldEnforceMaxLines) return
    const container = wrapContainerRef.current
    if (!container) return

    const width = container.clientWidth
    if (width <= 0) return
    lastWrapWidthRef.current = width

    const children = Array.from(container.children) as HTMLElement[]
    if (children.length === 0) return

    const lineTops: number[] = []
    for (const child of children) {
      const top = child.offsetTop
      if (!lineTops.some((existing) => Math.abs(existing - top) <= 4)) {
        lineTops.push(top)
      }
    }

    if (lineTops.length > maxInlineLines && visibleInlineCount > 1) {
      setVisibleInlineCount((prev) => Math.max(1, prev - 1))
    }
  }, [
    shouldEnforceMaxLines,
    maxInlineLines,
    visibleInlineCount,
    topRewardsSignature,
  ])

  // 容器宽度变化（如窗口缩放或卡片调宽）时重新尝试铺满至 maxInlineLines
  useEffect(() => {
    if (!shouldEnforceMaxLines || typeof ResizeObserver === 'undefined') return
    const container = wrapContainerRef.current
    if (!container) return

    const ro = new ResizeObserver((entries) => {
      const nextWidth = Math.round(entries[0]?.contentRect.width ?? 0)
      if (nextWidth <= 0) return
      const prevWidth = lastWrapWidthRef.current
      if (Math.abs(nextWidth - prevWidth) <= 3) return
      lastWrapWidthRef.current = nextWidth
      if (nextWidth > prevWidth) {
        setVisibleInlineCount(topRewards.length)
      } else {
        const children = Array.from(container.children) as HTMLElement[]
        const lineTops: number[] = []
        for (const child of children) {
          const top = child.offsetTop
          if (!lineTops.some((existing) => Math.abs(existing - top) <= 4)) {
            lineTops.push(top)
          }
        }
        if (lineTops.length > (maxInlineLines ?? 2)) {
          setVisibleInlineCount((prev) => Math.max(1, prev - 1))
        }
      }
    })
    ro.observe(container)
    return () => ro.disconnect()
  }, [shouldEnforceMaxLines, maxInlineLines, topRewards.length])

  if (rewards.length === 0) return null

  if (isAllMode) {
    if (filteredExpandedRows.length === 0) return null
    return (
      <div className="mt-1 flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-1.5">
        {filteredExpandedRows.map(({ meta, items }) => (
          <div key={meta.rarity} className="flex items-start gap-1.5">
            <span
              data-sem-tone={meta.semTone}
              className="wf-sem-badge inline-flex h-[22px] min-w-[36px] shrink-0 items-center justify-center rounded-[var(--radius-chip)] border-0 px-1.5 text-[12px] font-semibold leading-none"
            >
              {meta.label}
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              {items.map((item) => {
                const displayName = formatBountyRewardName(item.name)
                const chanceText = formatChance(item.chance)
                const isBoosted = isBountyRewardFocused(item, subFilter)
                const isMatched =
                  hasQuery && matchesBountyRewardQuery(item.name, trimmedQuery)
                return (
                  <span
                    key={item.id}
                    title={
                      chanceText
                        ? `${displayName} · ${chanceText}`
                        : displayName
                    }
                    className={`wf-chip max-w-full ${
                      isBoosted || isMatched || item.isHighlight
                        ? 'shrink-0'
                        : ''
                    } ${
                      isBoosted
                        ? BOOSTED_CHIP_CLASS
                        : isMatched
                          ? MATCHED_CHIP_CLASS
                          : item.isHighlight
                            ? 'wf-chip-highlight'
                            : ''
                    }`}
                  >
                    {isBoosted && (
                      <Star
                        className="mr-1 h-2.5 w-2.5 shrink-0 fill-current"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">{displayName}</span>
                  </span>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    )
  }

  const effectiveVisibleRewards =
    shouldEnforceMaxLines || shouldFitSingleLine
      ? topRewards.slice(0, Math.min(visibleInlineCount, topRewards.length))
      : topRewards
  const hiddenCount = Math.max(0, rewards.length - effectiveVisibleRewards.length)
  const useMultiLine = wrapInline && effectiveVisibleRewards.length > 0

  const handleMouseEnter = () => {
    if (disabled) return
    clearHoverTimer()
    if (modeRef.current !== 'closed') return
    const delay = getTooltipHoverDelay(HOVER_OPEN_DELAY_MS)
    if (delay <= 0) {
      openInMode('hover')
      return
    }
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null
      if (modeRef.current === 'closed') {
        openInMode('hover')
      }
    }, delay)
  }

  const handleMouseLeave = () => {
    clearHoverTimer()
    if (modeRef.current === 'hover') {
      closePopover(false)
    }
  }

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return
    event.stopPropagation()
    clearHoverTimer()
    if (modeRef.current === 'pinned') {
      closePopover(false)
    } else {
      openInMode('pinned')
    }
  }

  const renderInlineChip = (
    item: BountyRewardItem,
    allowSingleFallbackTruncate: boolean,
  ) => {
    const displayName = formatBountyRewardName(item.name)
    const isBoosted = isBountyRewardFocused(item, subFilter)
    const isMatched =
      hasQuery && matchesBountyRewardQuery(item.name, trimmedQuery)
    const isPriority = isBoosted || isMatched || item.isHighlight
    return (
      <span
        key={item.id}
        title={allowSingleFallbackTruncate ? displayName : undefined}
        className={`wf-chip max-w-full ${
          allowSingleFallbackTruncate
            ? 'min-w-0 shrink'
            : isPriority || !useMultiLine
              ? 'shrink-0'
              : 'min-w-0'
        } ${
          isBoosted
            ? BOOSTED_CHIP_CLASS
            : isMatched
              ? MATCHED_CHIP_CLASS
              : item.isHighlight
                ? 'wf-chip-highlight'
                : ''
        }`}
      >
        {isBoosted && (
          <Star
            className="mr-1 h-2.5 w-2.5 shrink-0 fill-current"
            aria-hidden="true"
          />
        )}
        <span className="truncate">
          {displayName}
        </span>
      </span>
    )
  }

  const renderTriggerButton = () => (
    <button
      ref={triggerRef}
      type="button"
      disabled={disabled}
      data-no-drag={disabled ? undefined : 'true'}
      aria-expanded={isOpen}
      aria-describedby={isOpen ? popoverId : undefined}
      aria-label={
        hiddenCount > 0
          ? `+${hiddenCount} 查看全部奖励（共 ${rewards.length} 项）`
          : `查看全部奖励与掉落概率（共 ${rewards.length} 项）`
      }
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      className={`ml-auto inline-flex h-[22px] shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 text-[11px] font-semibold leading-none tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] disabled:cursor-default disabled:opacity-50 ${
        isOpen
          ? 'border-solid border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
          : 'border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-solid hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]'
      }`}
    >
      <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
      {hiddenCount > 0 && <span>+{hiddenCount}</span>}
    </button>
  )

  return (
    <div
      ref={wrapContainerRef}
      className={`mt-1 flex min-h-[22px] w-full items-center border-t border-[var(--border-hairline)] pt-1 ${
        useMultiLine
          ? 'flex-wrap gap-x-1 gap-y-1.5'
          : 'flex-nowrap gap-1.5 overflow-hidden'
      }`}
    >
      {useMultiLine ? (
        <>
          {effectiveVisibleRewards.map((item) => renderInlineChip(item, false))}
          {renderTriggerButton()}
        </>
      ) : (
        <>
          {/* 左侧静态奖励芯片区：单行按宽让位，多枚时每枚 shrink-0 完整显示，仅首枚极端超宽时允许兜底截断 */}
          <div
            ref={singleLineChipsRef}
            className="flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-hidden"
          >
            {effectiveVisibleRewards.length > 0 ? (
              effectiveVisibleRewards.map((item) =>
                renderInlineChip(item, effectiveVisibleRewards.length === 1),
              )
            ) : (
              <span className="wf-meta truncate text-[var(--text-muted)]">
                {isImportantMode ? '无重要奖励' : '已按筛选隐藏'}
              </span>
            )}
          </div>
          {/* 右侧唯一浮层触发热区：rounded-full 胶囊 + Eye 图标 + 其余件数 */}
          {renderTriggerButton()}
        </>
      )}

      {isMounted &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={shellRef}
            id={popoverId}
            role={isPinned ? 'dialog' : 'tooltip'}
            aria-label={isPinned ? title : undefined}
            {...(supportsNativePopover() ? { popover: 'manual' as const } : {})}
            className={`fixed inset-auto z-[70] m-0 box-border overflow-hidden rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0 text-left text-[var(--text-primary)] shadow-[var(--shadow-elevated)] ${
              isPinned ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            {/* 固定锁死宽度为 targetW，杜绝外壳垂直展开/收回期间内部文字折行抖动 */}
            <div
              ref={contentRef}
              style={{ width: `${lockedWidth}px` }}
              className="flex flex-col p-3"
            >
              <div className="mb-2 flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                <span className="truncate text-[14px] font-bold leading-[1.3] text-[var(--text-primary)]">
                  {title}
                </span>
                <span className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold leading-none text-[var(--accent-text)] tabular-nums">
                  共 {rewards.length} 项
                </span>
              </div>

              <div
                style={{ maxHeight: `${maxBodyHeight}px` }}
                className="wf-scroll-area space-y-2 overflow-x-hidden overflow-y-auto pr-0.5"
              >
                {allGroupedRows.map(({ meta, items }) => (
                  <div key={meta.rarity}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span
                        data-sem-tone={meta.semTone}
                        className="wf-sem-badge inline-flex h-[18px] items-center rounded-[var(--radius-chip)] px-1.5 text-[11px] font-semibold leading-none"
                      >
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {items.length} 项
                      </span>
                    </div>
                    <ul className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-[var(--radius-item)] bg-[var(--bg-panel)]">
                      {items.map((item) => {
                        const displayName = formatBountyRewardName(item.name)
                        const chanceText = formatChance(item.chance)
                        const isBoosted = isBountyRewardFocused(item, subFilter)
                        const isBlocked = isBountyRewardBlocked(item, subFilter)
                        const isMatched =
                          hasQuery &&
                          matchesBountyRewardQuery(item.name, trimmedQuery)
                        return (
                          <li
                            key={item.id}
                            className={`flex items-center justify-between gap-3 px-2.5 py-1.5 ${
                              isBoosted || isMatched
                                ? 'bg-[var(--accent-soft)]'
                                : ''
                            } ${isBlocked ? 'opacity-45' : ''}`}
                          >
                            <span
                              className={`flex min-w-0 flex-1 items-center gap-1 truncate text-[13px] leading-[1.35] ${
                                isBlocked
                                  ? 'line-through text-[var(--text-muted)]'
                                  : isBoosted || isMatched
                                    ? 'font-semibold text-[var(--accent-text)]'
                                    : item.isHighlight
                                      ? 'font-semibold text-[var(--highlight-text)]'
                                      : 'font-normal text-[var(--text-primary)]'
                              }`}
                            >
                              {isBoosted && (
                                <Star
                                  className="h-3 w-3 shrink-0 fill-current text-[var(--accent)]"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{displayName}</span>
                            </span>
                            {chanceText && (
                              <span className="shrink-0 text-[12px] font-semibold text-[var(--text-secondary)] tabular-nums">
                                {chanceText}
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
