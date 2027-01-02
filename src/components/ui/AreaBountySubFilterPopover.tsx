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
import { EyeOff, RotateCcw, SlidersHorizontal, Star, X } from 'lucide-react'
import {
  BOUNTY_REWARD_CATALOG,
  type BountyRewardItemKind,
} from '../../data/bountyRewardCatalog'
import type {
  AreaBountySubId,
  BountyFocusMode,
  BountySubFilter,
  FornaxBountySubId,
  PlainBountySubId,
} from '../../store/defaultLayouts'
import type { BountyRewardItem } from '../../types/endgame'
import {
  AREA_REWARD_KIND_LABELS,
  AREA_REWARD_KIND_ORDER,
  countActiveSubFilterRules,
  getCanonicalBountyRewardName,
  resolveBountyRewardKind,
} from './BountyRewardsPopover'
import { RubberSegment, type RubberSegmentItem } from './RubberSegment'
import {
  SearchableSelect,
  type SearchableSelectOption,
} from './SearchableSelect'
import { SelectChip } from './SelectChip'

export type BountyFilterSubId =
  | AreaBountySubId
  | FornaxBountySubId
  | PlainBountySubId

export interface BountySubFilterExtraOptions {
  /** 当前子栏可用任务类型（已按全站统一好任务顺序排好） */
  missionOptions?: readonly string[]
  /** 当前生效的「仅显示任务」（含继承自总栏或子栏覆写） */
  selectedMissions?: readonly string[]
  /** 子栏是否已单独覆写总栏「仅显示任务」 */
  isMissionFilterOverridden?: boolean
  /** 子栏当前是否正继承总栏「仅显示任务」 */
  isMissionFilterInheriting?: boolean
  onToggleMission?: (mission: string) => void
  onRestoreInheritedMissionFilter?: () => void
  /** 当前生效的「高亮任务」（含继承自总栏或子栏覆写） */
  highlightedMissions?: readonly string[]
  /** 子栏是否已单独覆写总栏「高亮任务」 */
  isMissionHighlightOverridden?: boolean
  /** 子栏当前是否正继承总栏「高亮任务」 */
  isMissionHighlightInheriting?: boolean
  onToggleHighlightMission?: (mission: string) => void
  onRestoreInheritedMissionHighlight?: () => void
  /** 可选：当前子栏可用附加挑战名（熔城赏金专属） */
  challengeOptions?: readonly string[]
  /** 可选：已屏蔽的附加挑战名 */
  excludedChallenges?: readonly string[]
  onToggleExcludedChallenge?: (challenge: string) => void
}

export interface BountySubFilterPopoverProps {
  subId: BountyFilterSubId
  title: string
  items: ReadonlyArray<{ rewards: readonly BountyRewardItem[] }>
  filter: BountySubFilter
  onChange: (patch: Partial<BountySubFilter>) => void
  onReset: () => void
  disabled?: boolean
  /** 熔城赏金等子栏可选扩展任务类型与挑战筛选 */
  extraFilter?: BountySubFilterExtraOptions
}

export type AreaBountySubFilterPopoverProps = BountySubFilterPopoverProps

type MenuPhase = 'closed' | 'opening' | 'open' | 'closing'

interface MorphGeometry {
  startLeft: number
  startTop: number
  startW: number
  startH: number
  endLeft: number
  endTop: number
  targetW: number
  targetH: number
}

const FOCUS_MODE_ITEMS: readonly RubberSegmentItem<BountyFocusMode>[] = [
  { value: 'boost', label: '加强显示' },
  { value: 'only', label: '只显示该奖励' },
]

const PICKER_KIND_ORDER: readonly BountyRewardItemKind[] = [
  'warframe',
  'weapon',
  'antivirus',
  'arcane',
  'mod',
  'aya',
  'lens',
  'ayatan',
  'relic',
  'resource',
  'endo',
  'credits',
  'other',
]

const FALLBACK_KINDS_BY_SUB: Record<
  BountyFilterSubId,
  readonly BountyRewardItemKind[]
> = {
  zariman: [
    'credits',
    'endo',
    'resource',
    'lens',
    'ayatan',
    'aya',
    'warframe',
    'weapon',
  ],
  sanctum: [
    'credits',
    'endo',
    'resource',
    'lens',
    'ayatan',
    'aya',
    'warframe',
    'weapon',
  ],
  hex: [
    'credits',
    'endo',
    'resource',
    'lens',
    'aya',
    'warframe',
    'weapon',
    'antivirus',
  ],
  casino: ['warframe', 'aya', 'ayatan', 'endo', 'resource'],
  docks: ['warframe', 'aya', 'ayatan', 'endo', 'resource'],
  junkyard: ['warframe', 'aya', 'ayatan', 'endo', 'resource'],
  cetus: [
    'credits',
    'endo',
    'resource',
    'lens',
    'relic',
    'aya',
    'mod',
    'warframe',
    'weapon',
  ],
  solaris: [
    'credits',
    'endo',
    'resource',
    'lens',
    'relic',
    'aya',
    'mod',
    'warframe',
    'weapon',
  ],
  deimos: [
    'credits',
    'endo',
    'resource',
    'lens',
    'relic',
    'aya',
    'mod',
    'arcane',
    'warframe',
    'weapon',
  ],
}

// ==================== CornerExpandMenu 同款角落展开动效常量 ====================
const POPOVER_MAX_WIDTH = 324
const VIEWPORT_PADDING = 12
const RADIUS_CLOSED = 11
const RADIUS_OPEN = 16
const PANEL_OPEN_MS = 280
const CLOSE_SPEED_MULTIPLIER = 1.6
const PANEL_CLOSE_MS = Math.round(PANEL_OPEN_MS / CLOSE_SPEED_MULTIPLIER)
const CONTENT_DELAY_MS = 25
const CONTENT_DURATION_MS = 200
const CONTENT_SLIDE_PX = 10
const LABEL_FADE_END = 0.25
const CLOSE_ICON_START = 0.2
const CLOSE_ICON_SPAN = 0.45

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

function eventTouchesElement(
  event: Event,
  element: HTMLElement | null,
): boolean {
  if (!element) return false
  if (typeof event.composedPath === 'function') {
    if (event.composedPath().includes(element)) return true
  }
  const target = event.target
  return target instanceof Node ? element.contains(target) : false
}

function catalogMatchesSubId(path: string, subId: BountyFilterSubId): boolean {
  switch (subId) {
    case 'zariman':
      return (
        path.includes('/Zariman/') ||
        path.includes('Gyre') ||
        path.includes('DuviriHeavyScythe') ||
        path.includes('DuviriRifle')
      )
    case 'sanctum':
      return (
        path.includes('/EntratiLab/') ||
        path.includes('ConcreteFrame') ||
        path.includes('ConcreteArchgun')
      )
    case 'hex':
      return (
        path.includes('/1999Wf/') ||
        path.includes('/Immortal/Antivirus') ||
        path.includes('Cyte09') ||
        path.includes('LasSilencedPistol') ||
        path.includes('TnBeltFedRifle')
      )
    case 'cetus':
      return (
        path.includes('/Eidolon/') ||
        path.includes('/Ostron') ||
        path.includes('Glass') ||
        path.includes('Revenant') ||
        path.includes('Sentient') ||
        path.includes('FuraxWraith') ||
        path.includes('/Sets/Augur/') ||
        path.includes('/Sets/Gladiator/') ||
        path.includes('/Sets/Vigilante/') ||
        path.includes('Narmer') ||
        path.includes('/NewWar/Archon')
      )
    case 'solaris':
      return (
        path.includes('/Venus/') ||
        path.includes('/Solaris/') ||
        path.includes('Garuda') ||
        path.includes('/Sets/Mecha/') ||
        path.includes('/Sets/Synth/') ||
        path.includes('/Sets/Tek/') ||
        path.includes('Narmer') ||
        path.includes('/NewWar/Archon')
      )
    case 'deimos':
      return (
        path.includes('/InfestedMicroplanet/') ||
        path.includes('/Deimos/') ||
        path.includes('BrokenFrame') ||
        path.includes('Necromech') ||
        path.includes('InfSniperRifle') ||
        path.includes('InfWarFan') ||
        path.includes('/CosmeticEnhancers/') ||
        path.includes('/Sets/Ashen/') ||
        path.includes('/Sets/Boneblade/') ||
        path.includes('/Sets/Femur/')
      )
    case 'casino':
    case 'docks':
    case 'junkyard':
      return false
  }
}

interface RewardCandidate {
  name: string
  kind: BountyRewardItemKind
  keywords: string
}

export function BountySubFilterPopover({
  subId,
  title,
  items,
  filter,
  onChange,
  onReset,
  disabled = false,
  extraFilter,
}: BountySubFilterPopoverProps) {
  const headingId = useId()
  const focusSelectId = useId()
  const blockSelectId = useId()

  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const pillGhostRef = useRef<HTMLSpanElement | null>(null)
  const closeIconRef = useRef<HTMLSpanElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const headerRef = useRef<HTMLDivElement | null>(null)
  const bodyRef = useRef<HTMLDivElement | null>(null)

  const [phase, setPhase] = useState<MenuPhase>('closed')
  const [lockedWidth, setLockedWidth] = useState<number>(POPOVER_MAX_WIDTH)

  const phaseRef = useRef<MenuPhase>('closed')
  const rafRef = useRef<number>(0)
  const progressRef = useRef<number>(0)
  const geomRef = useRef<MorphGeometry>({
    startLeft: 0,
    startTop: 0,
    startW: 54,
    startH: 22,
    endLeft: 0,
    endTop: 0,
    targetW: POPOVER_MAX_WIDTH,
    targetH: 300,
  })

  const isMounted = phase !== 'closed'
  const extraMissionCount = extraFilter?.isMissionFilterOverridden
    ? (extraFilter.selectedMissions?.length ?? 0)
    : 0
  const extraHighlightCount = extraFilter?.isMissionHighlightOverridden
    ? (extraFilter.highlightedMissions?.length ?? 0) > 0
      ? (extraFilter.highlightedMissions?.length ?? 0)
      : 1
    : 0
  const extraChallengeCount = extraFilter?.excludedChallenges?.length ?? 0
  const activeCount =
    countActiveSubFilterRules(filter) +
    extraMissionCount +
    extraHighlightCount +
    extraChallengeCount

  const setPhaseSync = useCallback((next: MenuPhase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const stopRaf = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  const activeSummaryTitle = useMemo(() => {
    if (activeCount === 0) {
      return extraFilter ? `筛选${title}任务与奖励` : `筛选${title}奖励`
    }
    const parts: string[] = []
    if (extraMissionCount > 0) {
      parts.push(`仅显示任务 ${extraMissionCount} 项`)
    }
    if (extraFilter?.isMissionHighlightOverridden) {
      const hLen = extraFilter.highlightedMissions?.length ?? 0
      parts.push(hLen > 0 ? `高亮任务 ${hLen} 项` : '已覆写关闭高亮')
    }
    if (extraChallengeCount > 0) {
      parts.push(`屏蔽挑战 ${extraChallengeCount} 项`)
    }
    if (filter.focusRewards.length > 0) {
      parts.push(
        `${filter.focusMode === 'only' ? '仅显示' : '加强'} ${filter.focusRewards.length} 项`,
      )
    }
    if (filter.blockedRewards.length > 0) {
      parts.push(`屏蔽 ${filter.blockedRewards.length} 项`)
    }
    if (filter.blockedKinds.length > 0) {
      parts.push(`屏蔽 ${filter.blockedKinds.length} 类`)
    }
    return `${title}筛选：${parts.join(' · ')}`
  }, [
    activeCount,
    extraChallengeCount,
    extraFilter,
    extraMissionCount,
    filter,
    title,
  ])

  // 提取当前子模块全部奖励候选（去重、去数量前缀、按类型分组，支持简称/全称/分类名搜索）
  const { candidates, availableKinds } = useMemo(() => {
    const byKey = new Map<string, RewardCandidate>()
    const kindSet = new Set<BountyRewardItemKind>()

    for (const bounty of items) {
      for (const reward of bounty.rewards) {
        const canonical = getCanonicalBountyRewardName(reward.name)
        if (!canonical) continue
        const kind = resolveBountyRewardKind(reward)
        kindSet.add(kind)
        const key = canonical.toLowerCase()
        const existing = byKey.get(key)
        const kindLabel = AREA_REWARD_KIND_LABELS[kind]
        const extraKeywords = `${reward.name} ${canonical} ${kindLabel}`
        if (!existing) {
          byKey.set(key, {
            name: canonical,
            kind,
            keywords: extraKeywords,
          })
        } else if (!existing.keywords.includes(reward.name)) {
          existing.keywords = `${existing.keywords} ${reward.name}`
        }
      }
    }

    // 若接口数据尚未就绪，从静态核准目录兜底该区域奖励，保证随时可配置
    if (byKey.size === 0) {
      for (const [path, entry] of Object.entries(BOUNTY_REWARD_CATALOG)) {
        const isShared =
          entry.kind === 'aya' ||
          entry.kind === 'ayatan' ||
          entry.kind === 'lens' ||
          entry.kind === 'endo' ||
          entry.kind === 'credits'
        if (!isShared && !catalogMatchesSubId(path, subId)) continue
        const rawLabel = entry.isBlueprint
          ? `${entry.fallback} 蓝图`
          : entry.fallback
        const canonical = getCanonicalBountyRewardName(rawLabel)
        const key = canonical.toLowerCase()
        if (byKey.has(key)) continue
        kindSet.add(entry.kind)
        byKey.set(key, {
          name: canonical,
          kind: entry.kind,
          keywords: `${rawLabel} ${canonical} ${AREA_REWARD_KIND_LABELS[entry.kind]}`,
        })
      }
    }

    const kindRank = new Map<BountyRewardItemKind, number>(
      PICKER_KIND_ORDER.map((k, idx) => [k, idx]),
    )
    const sortedCandidates = Array.from(byKey.values()).sort((a, b) => {
      const ka = kindRank.get(a.kind) ?? 99
      const kb = kindRank.get(b.kind) ?? 99
      if (ka !== kb) return ka - kb
      return a.name.localeCompare(b.name, 'zh-CN')
    })

    for (const blocked of filter.blockedKinds) {
      kindSet.add(blocked)
    }
    const orderedKinds =
      kindSet.size > 0
        ? AREA_REWARD_KIND_ORDER.filter((k) => kindSet.has(k))
        : [...FALLBACK_KINDS_BY_SUB[subId]]

    return {
      candidates: sortedCandidates,
      availableKinds: orderedKinds,
    }
  }, [items, subId, filter.blockedKinds])

  const focusLowerSet = useMemo(
    () => new Set(filter.focusRewards.map((item) => item.toLowerCase())),
    [filter.focusRewards],
  )
  const blockedLowerSet = useMemo(
    () => new Set(filter.blockedRewards.map((item) => item.toLowerCase())),
    [filter.blockedRewards],
  )

  const focusSelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      candidates
        .filter((c) => !focusLowerSet.has(c.name.toLowerCase()))
        .map((c) => ({
          value: c.name,
          label: c.name,
          keywords: c.keywords,
          group: AREA_REWARD_KIND_LABELS[c.kind],
        })),
    [candidates, focusLowerSet],
  )

  const blockSelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      candidates
        .filter((c) => !blockedLowerSet.has(c.name.toLowerCase()))
        .map((c) => ({
          value: c.name,
          label: c.name,
          keywords: c.keywords,
          group: AREA_REWARD_KIND_LABELS[c.kind],
        })),
    [candidates, blockedLowerSet],
  )

  const computeTargetWidth = useCallback((): number => {
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280
    return Math.round(
      Math.min(POPOVER_MAX_WIDTH, Math.max(256, viewportW - VIEWPORT_PADDING * 2)),
    )
  }, [])

  const measureGeometry = useCallback((): MorphGeometry => {
    const triggerEl = triggerRef.current
    const contentEl = contentRef.current
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800
    const targetW = computeTargetWidth()

    const tRect = triggerEl?.getBoundingClientRect()
    const startLeft = tRect ? Math.round(tRect.left) : VIEWPORT_PADDING
    const startTop = tRect ? Math.round(tRect.top) : VIEWPORT_PADDING
    const startW = tRect ? Math.max(24, Math.round(tRect.width)) : 54
    const startH = tRect ? Math.max(22, Math.round(tRect.height)) : 22
    const anchorRight = tRect ? Math.round(tRect.right) : startLeft + startW
    const anchorBottom = tRect ? Math.round(tRect.bottom) : startTop + startH

    const naturalH = contentEl
      ? Math.ceil(contentEl.scrollHeight) + 2
      : geomRef.current.targetH
    const maxH = Math.max(200, viewportH - VIEWPORT_PADDING * 2)
    const targetH = Math.round(Math.max(startH + 80, Math.min(maxH, naturalH)))

    // 与 CornerExpandMenu 一致：从按钮右上角向左下无缝展开；靠底边放不下时改为向上展开
    const rawEndLeft = anchorRight - targetW
    const endLeft = Math.round(
      Math.max(
        VIEWPORT_PADDING,
        Math.min(viewportW - targetW - VIEWPORT_PADDING, rawEndLeft),
      ),
    )

    const fitsDown = startTop + targetH <= viewportH - VIEWPORT_PADDING
    const spaceBelow = viewportH - startTop - VIEWPORT_PADDING
    const spaceAbove = anchorBottom - VIEWPORT_PADDING
    const expandUp = !fitsDown && spaceAbove > spaceBelow
    const rawEndTop = expandUp ? anchorBottom - targetH : startTop
    const endTop = Math.round(
      Math.max(
        VIEWPORT_PADDING,
        Math.min(viewportH - targetH - VIEWPORT_PADDING, rawEndTop),
      ),
    )

    const nextGeom: MorphGeometry = {
      startLeft,
      startTop,
      startW,
      startH,
      endLeft,
      endTop,
      targetW,
      targetH,
    }
    geomRef.current = nextGeom
    return nextGeom
  }, [computeTargetWidth])

  const applyVisualState = useCallback(
    (panelProgress: number, contentProgress: number, settledOpen: boolean) => {
      const p = clamp01(panelProgress)
      const c = clamp01(contentProgress)
      progressRef.current = p

      const g = geomRef.current
      const w = settledOpen
        ? g.targetW
        : Math.round(g.startW + (g.targetW - g.startW) * p)
      const h = settledOpen
        ? g.targetH
        : Math.round(g.startH + (g.targetH - g.startH) * p)
      const left = settledOpen
        ? g.endLeft
        : Math.round(g.startLeft + (g.endLeft - g.startLeft) * p)
      const top = settledOpen
        ? g.endTop
        : Math.round(g.startTop + (g.endTop - g.startTop) * p)
      const radius = settledOpen
        ? RADIUS_OPEN
        : RADIUS_CLOSED + (RADIUS_OPEN - RADIUS_CLOSED) * p

      const panel = panelRef.current
      if (panel) {
        panel.style.left = `${left}px`
        panel.style.top = `${top}px`
        panel.style.width = `${w}px`
        panel.style.height = settledOpen ? 'auto' : `${h}px`
        panel.style.borderRadius = `${radius.toFixed(2)}px`
        // 动画期裁切内部内容，静止展开态放开 overflow 使 SearchableSelect 下拉列表绝不裁切
        panel.style.overflow = settledOpen ? 'visible' : 'hidden'
        panel.style.willChange = settledOpen ? 'auto' : 'width, height, left, top'
      }

      const closeBtn = closeBtnRef.current
      if (closeBtn) {
        const inset = Math.round(6 * p)
        closeBtn.style.top = `${inset}px`
        closeBtn.style.right = `${inset}px`
      }

      // 触发按钮文字/图标在前 25% 快速淡隐微缩（与 CornerExpandMenu 双杠淡隐同款曲线）
      const labelFade = clamp01(p / LABEL_FADE_END)
      if (pillGhostRef.current) {
        pillGhostRef.current.style.opacity = (1 - labelFade).toFixed(3)
        pillGhostRef.current.style.transform =
          labelFade === 0 ? 'none' : `scale(${(1 - 0.12 * labelFade).toFixed(3)})`
      }

      // 关闭图标 × 从 20% 进度起平滑淡入至 65%
      if (closeIconRef.current) {
        const xOpacity = clamp01((p - CLOSE_ICON_START) / CLOSE_ICON_SPAN)
        const xScale = 0.78 + 0.22 * xOpacity
        closeIconRef.current.style.opacity = xOpacity.toFixed(3)
        closeIconRef.current.style.transform = settledOpen
          ? 'none'
          : `scale(${xScale.toFixed(3)})`
      }

      // 头部与正文水平微滑淡入，静止态彻底清除 transform 与 will-change 防 Windows 高分屏文字发糊
      const slideX = settledOpen ? 0 : Math.round((1 - c) * CONTENT_SLIDE_PX)
      const contentOpacity = settledOpen ? '1' : c.toFixed(3)
      const contentTransform =
        slideX === 0 ? 'none' : `translate3d(${slideX}px, 0, 0)`
      const contentWillChange = settledOpen ? 'auto' : 'transform, opacity'

      if (headerRef.current) {
        headerRef.current.style.transform = contentTransform
        headerRef.current.style.opacity = contentOpacity
        headerRef.current.style.willChange = contentWillChange
      }
      if (bodyRef.current) {
        bodyRef.current.style.transform = contentTransform
        bodyRef.current.style.opacity = contentOpacity
        bodyRef.current.style.willChange = contentWillChange
      }
    },
    [],
  )

  const runOpenAnimation = useCallback(() => {
    stopRaf()

    if (prefersReducedMotion()) {
      measureGeometry()
      applyVisualState(1, 1, true)
      setPhaseSync('open')
      return
    }

    const startTime = performance.now()
    const totalDuration = Math.max(
      PANEL_OPEN_MS,
      CONTENT_DELAY_MS + CONTENT_DURATION_MS,
    )

    const tick = (now: number) => {
      const elapsed = now - startTime
      const panelProgress = expo(clamp01(elapsed / PANEL_OPEN_MS))
      const contentT = clamp01(
        (elapsed - CONTENT_DELAY_MS) / CONTENT_DURATION_MS,
      )
      const contentProgress = expo(contentT)

      measureGeometry()
      const done = elapsed >= totalDuration
      applyVisualState(
        done ? 1 : panelProgress,
        done ? 1 : contentProgress,
        done,
      )

      if (!done) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = 0
        setPhaseSync('open')
      }
    }

    rafRef.current = requestAnimationFrame(tick)
  }, [stopRaf, measureGeometry, applyVisualState, setPhaseSync])

  const closeMenu = useCallback(
    (immediate = false, returnFocus = false) => {
      stopRaf()
      if (phaseRef.current === 'closed') return

      if (immediate || prefersReducedMotion()) {
        applyVisualState(0, 0, false)
        setPhaseSync('closed')
        if (returnFocus) triggerRef.current?.focus()
        return
      }

      // 收起前重新测量当前内容高度，保证添加/删除标签后仍能丝滑收回至触发按钮原位
      measureGeometry()
      setPhaseSync('closing')
      const startProgress = Math.max(progressRef.current, 0.01)
      const shrinkDuration = Math.max(
        60,
        Math.round(PANEL_CLOSE_MS * startProgress),
      )
      const startTime = performance.now()

      const tick = (now: number) => {
        const elapsed = now - startTime
        if (elapsed < shrinkDuration) {
          const t = clamp01(elapsed / shrinkDuration)
          const p = startProgress * (1 - expo(t))
          applyVisualState(p, p, false)
          rafRef.current = requestAnimationFrame(tick)
          return
        }

        rafRef.current = 0
        applyVisualState(0, 0, false)
        setPhaseSync('closed')
        if (returnFocus) triggerRef.current?.focus()
      }

      rafRef.current = requestAnimationFrame(tick)
    },
    [stopRaf, measureGeometry, applyVisualState, setPhaseSync],
  )

  const openMenu = useCallback(() => {
    if (phaseRef.current === 'opening' || phaseRef.current === 'open') return
    setLockedWidth(computeTargetWidth())
    setPhaseSync('opening')
  }, [computeTargetWidth, setPhaseSync])

  const handleToggle = useCallback(() => {
    if (phaseRef.current === 'open' || phaseRef.current === 'opening') {
      closeMenu(false, false)
    } else {
      openMenu()
    }
  }, [closeMenu, openMenu])

  useEffect(() => {
    if (disabled && phaseRef.current !== 'closed') {
      closeMenu(true, false)
    }
  }, [disabled, closeMenu])

  useEffect(() => {
    return () => {
      stopRaf()
    }
  }, [stopRaf])

  // 挂载原生 Top Layer 并启动 CornerExpandMenu 同款展开时间轴
  useLayoutEffect(() => {
    if (!isMounted) return
    const panel = panelRef.current
    if (!panel) return

    const useNative = supportsNativePopover()
    if (useNative) {
      try {
        if (!panel.matches(':popover-open')) {
          panel.showPopover()
        }
      } catch {
        // 降级为 Portal fixed z-[65]
      }
    }

    return () => {
      stopRaf()
      if (useNative) {
        try {
          if (panel.matches(':popover-open')) {
            panel.hidePopover()
          }
        } catch {
          // 忽略已卸载节点
        }
      }
    }
  }, [isMounted, stopRaf])

  useLayoutEffect(() => {
    if (phase !== 'opening') return
    measureGeometry()
    applyVisualState(0, 0, false)
    runOpenAnimation()
  }, [phase, measureGeometry, applyVisualState, runOpenAnimation])

  // 打开态下内容增减（添加/移除奖励标签）时自动重算高度与视口边界
  useEffect(() => {
    if (phase !== 'open') return
    const contentEl = contentRef.current
    if (!contentEl || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver(() => {
      measureGeometry()
      if (phaseRef.current === 'open') {
        applyVisualState(1, 1, true)
      }
    })
    observer.observe(contentEl)
    return () => observer.disconnect()
  }, [phase, measureGeometry, applyVisualState])

  // 外部点击、Esc 与滚动/缩放同步
  useEffect(() => {
    if (!isMounted) return

    const handlePointerDown = (event: PointerEvent) => {
      if (
        eventTouchesElement(event, triggerRef.current) ||
        eventTouchesElement(event, panelRef.current)
      ) {
        return
      }
      closeMenu(false, false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (panelRef.current?.querySelector('.wf-searchable-menu')) {
        return
      }
      event.preventDefault()
      closeMenu(false, true)
    }

    const handleScroll = (event: Event) => {
      if (eventTouchesElement(event, panelRef.current)) return
      if (phaseRef.current === 'open') {
        measureGeometry()
        applyVisualState(1, 1, true)
      }
    }

    const handleResize = () => {
      setLockedWidth(computeTargetWidth())
      if (phaseRef.current === 'open') {
        measureGeometry()
        applyVisualState(1, 1, true)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
    }
  }, [isMounted, closeMenu, measureGeometry, applyVisualState, computeTargetWidth])

  const handleAddFocusReward = (rewardName: string) => {
    const trimmed = rewardName.trim()
    if (!trimmed) return
    const lower = trimmed.toLowerCase()
    const nextFocus = filter.focusRewards.some(
      (item) => item.toLowerCase() === lower,
    )
      ? filter.focusRewards
      : [...filter.focusRewards, trimmed]
    const nextBlocked = filter.blockedRewards.filter(
      (item) => item.toLowerCase() !== lower,
    )
    onChange({
      focusRewards: nextFocus,
      blockedRewards: nextBlocked,
    })
  }

  const handleRemoveFocusReward = (rewardName: string) => {
    const lower = rewardName.toLowerCase()
    onChange({
      focusRewards: filter.focusRewards.filter(
        (item) => item.toLowerCase() !== lower,
      ),
    })
  }

  const handleAddBlockedReward = (rewardName: string) => {
    const trimmed = rewardName.trim()
    if (!trimmed) return
    const lower = trimmed.toLowerCase()
    const nextBlocked = filter.blockedRewards.some(
      (item) => item.toLowerCase() === lower,
    )
      ? filter.blockedRewards
      : [...filter.blockedRewards, trimmed]
    const nextFocus = filter.focusRewards.filter(
      (item) => item.toLowerCase() !== lower,
    )
    onChange({
      blockedRewards: nextBlocked,
      focusRewards: nextFocus,
    })
  }

  const handleRemoveBlockedReward = (rewardName: string) => {
    const lower = rewardName.toLowerCase()
    onChange({
      blockedRewards: filter.blockedRewards.filter(
        (item) => item.toLowerCase() !== lower,
      ),
    })
  }

  const handleToggleBlockedKind = (kind: BountyRewardItemKind) => {
    const exists = filter.blockedKinds.includes(kind)
    onChange({
      blockedKinds: exists
        ? filter.blockedKinds.filter((k) => k !== kind)
        : [...filter.blockedKinds, kind],
    })
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        data-no-drag={disabled ? undefined : 'true'}
        onClick={(e) => {
          e.stopPropagation()
          handleToggle()
        }}
        aria-expanded={phase === 'open' || phase === 'opening'}
        aria-haspopup="dialog"
        aria-label={activeSummaryTitle}
        title={activeSummaryTitle}
        className={`inline-flex h-[22px] shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 text-[11.5px] leading-none transition-colors disabled:cursor-default disabled:opacity-50 ${
          isMounted ? 'pointer-events-none opacity-0' : ''
        } ${
          activeCount > 0
            ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-soft-hover)]'
            : 'bg-[var(--bg-card)] font-normal text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <SlidersHorizontal className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>筛选</span>
        {activeCount > 0 && (
          <span className="wf-micro inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-solid)] px-1 text-[var(--accent-on-solid)]">
            {activeCount}
          </span>
        )}
      </button>

      {isMounted &&
        !disabled &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-labelledby={headingId}
            data-no-drag="true"
            data-phase={phase}
            {...(supportsNativePopover() ? { popover: 'manual' as const } : {})}
            className="fixed inset-auto z-[65] m-0 box-border border border-[var(--border-subtle)] bg-[var(--bg-card)] p-0 text-left text-[var(--text-primary)] shadow-[var(--shadow-elevated)]"
          >
            {/* 动画期按钮原态投影：在前 25% 进度快速淡隐，无缝衔接触发胶囊 */}
            <span
              ref={pillGhostRef}
              aria-hidden="true"
              className={`pointer-events-none absolute top-0 right-0 z-10 inline-flex h-[22px] items-center gap-1 px-2 text-[11.5px] leading-none whitespace-nowrap ${
                activeCount > 0
                  ? 'font-semibold text-[var(--accent-text)]'
                  : 'font-normal text-[var(--text-secondary)]'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3 shrink-0" />
              <span>筛选</span>
              {activeCount > 0 && (
                <span className="wf-micro inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--accent-solid)] px-1 text-[var(--accent-on-solid)]">
                  {activeCount}
                </span>
              )}
            </span>

            {/* 右上角关闭按钮（与 CornerExpandMenu 同款位姿与 20%→65% 淡入缩放） */}
            <button
              ref={closeBtnRef}
              type="button"
              onClick={() => closeMenu(false, true)}
              aria-label={`关闭${title}奖励筛选`}
              title={`关闭${title}奖励筛选`}
              className="absolute top-0 right-0 z-20 inline-flex h-[26px] w-[26px] cursor-pointer items-center justify-center rounded-[var(--radius-item)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
            >
              <span
                ref={closeIconRef}
                aria-hidden="true"
                className="inline-flex items-center justify-center"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            </button>

            {/* 锁死内容宽度防展开/收回期间折行抖动 */}
            <div
              ref={contentRef}
              style={{ width: `${lockedWidth}px` }}
              className="flex flex-col box-border"
            >
              {/* 顶栏 */}
              <div
                ref={headerRef}
                className="flex min-h-[38px] items-center justify-between gap-2 border-b border-[var(--border-hairline)] py-2 pl-3.5 pr-10"
              >
                <h3
                  id={headingId}
                  className="wf-body truncate font-bold text-[var(--text-primary)]"
                >
                  {title} · {extraFilter ? '任务与奖励筛选' : '奖励筛选'}
                </h3>
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={onReset}
                    className="wf-meta inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>重置</span>
                  </button>
                )}
              </div>

              {/* 表单主体 */}
              <div
                ref={bodyRef}
                className={`max-h-[min(72vh,520px)] space-y-3 overflow-y-auto p-3 wf-scroll-area ${
                  phase === 'closing' ? 'pointer-events-none' : ''
                }`}
              >
                {/* 0-A. 任务筛选（子覆盖父，默认继承总栏） */}
                {extraFilter?.missionOptions &&
                  extraFilter.missionOptions.length > 0 &&
                  extraFilter.onToggleMission && (
                    <div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="wf-meta font-semibold text-[var(--text-primary)]">
                          仅显示任务
                        </span>
                        <div className="flex items-center gap-1.5">
                          {extraFilter.isMissionFilterOverridden ? (
                            <button
                              type="button"
                              onClick={
                                extraFilter.onRestoreInheritedMissionFilter
                              }
                              className="wf-micro cursor-pointer rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft-hover)]"
                            >
                              已覆盖总栏 · 恢复继承
                            </button>
                          ) : extraFilter.isMissionFilterInheriting ? (
                            <span className="wf-micro rounded-full bg-[var(--bg-panel)] px-1.5 py-0.5 font-normal text-[var(--text-secondary)]">
                              继承总栏
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {extraFilter.missionOptions.map((mission) => {
                          const selected =
                            extraFilter.selectedMissions?.includes(mission) ??
                            false
                          return (
                            <SelectChip
                              key={`sub-filter-${mission}`}
                              size="sm"
                              selected={selected}
                              title={
                                selected
                                  ? `点击取消筛选「${mission}」`
                                  : `点击仅显示「${mission}」`
                              }
                              onClick={() =>
                                extraFilter.onToggleMission?.(mission)
                              }
                              className="!h-6 !px-2.5 !text-[11.5px]"
                            >
                              {mission}
                            </SelectChip>
                          )
                        })}
                      </div>
                    </div>
                  )}

                {/* 0-B. 高亮任务（子覆盖父，默认继承总栏） */}
                {extraFilter?.missionOptions &&
                  extraFilter.missionOptions.length > 0 &&
                  extraFilter.onToggleHighlightMission && (
                    <div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="wf-meta font-semibold text-[var(--text-primary)]">
                          高亮任务
                        </span>
                        <div className="flex items-center gap-1.5">
                          {extraFilter.isMissionHighlightOverridden ? (
                            <button
                              type="button"
                              onClick={
                                extraFilter.onRestoreInheritedMissionHighlight
                              }
                              className="wf-micro cursor-pointer rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-soft-hover)]"
                            >
                              已覆盖总栏 · 恢复继承
                            </button>
                          ) : extraFilter.isMissionHighlightInheriting ? (
                            <span className="wf-micro rounded-full bg-[var(--bg-panel)] px-1.5 py-0.5 font-normal text-[var(--text-secondary)]">
                              继承总栏
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {extraFilter.missionOptions.map((mission) => {
                          const active =
                            extraFilter.highlightedMissions?.includes(
                              mission,
                            ) ?? false
                          return (
                            <SelectChip
                              key={`sub-hl-${mission}`}
                              size="sm"
                              selected={active}
                              title={
                                active
                                  ? `点击取消高亮「${mission}」`
                                  : `点击高亮「${mission}」`
                              }
                              onClick={() =>
                                extraFilter.onToggleHighlightMission?.(mission)
                              }
                              className="!h-6 !px-2.5 !text-[11.5px]"
                            >
                              <span className="inline-flex items-center gap-1">
                                {active && (
                                  <Star
                                    className="h-2.5 w-2.5 shrink-0 fill-current"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{mission}</span>
                              </span>
                            </SelectChip>
                          )
                        })}
                      </div>
                    </div>
                  )}

                {extraFilter?.challengeOptions &&
                  extraFilter.challengeOptions.length > 0 &&
                  extraFilter.onToggleExcludedChallenge && (
                    <div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="wf-meta font-semibold text-[var(--text-primary)]">
                          屏蔽挑战
                        </span>
                        {extraChallengeCount > 0 && (
                          <span className="wf-micro text-[var(--accent-text)]">
                            已屏蔽 {extraChallengeCount} 项
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {extraFilter.challengeOptions.map((challenge) => {
                          const excluded =
                            extraFilter.excludedChallenges?.includes(
                              challenge,
                            ) ?? false
                          return (
                            <SelectChip
                              key={challenge}
                              size="sm"
                              selected={excluded}
                              title={
                                excluded
                                  ? `点击恢复显示「${challenge}」`
                                  : `点击屏蔽挑战「${challenge}」`
                              }
                              onClick={() =>
                                extraFilter.onToggleExcludedChallenge?.(
                                  challenge,
                                )
                              }
                              className="!h-6 !px-2.5 !text-[11.5px]"
                            >
                              {challenge}
                            </SelectChip>
                          )
                        })}
                      </div>
                    </div>
                  )}

                {/* 1. 自定义关注奖励（加强显示 / 只显示该奖励） */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={focusSelectId}
                      className="wf-meta font-semibold text-[var(--text-primary)]"
                    >
                      关注奖励
                    </label>
                    <RubberSegment<BountyFocusMode>
                      items={FOCUS_MODE_ITEMS}
                      value={filter.focusMode}
                      onChange={(nextMode) => onChange({ focusMode: nextMode })}
                      size="sm"
                      radius={999}
                      inset={2}
                      stretch={70}
                      squash={2}
                      equalSlots={false}
                      aria-label={`${title}关注奖励显示方式`}
                      className="[--rs-h:24px] [--rs-font:11px] [--rs-pad:8px]"
                    />
                  </div>

                  <SearchableSelect
                    id={focusSelectId}
                    size="sm"
                    value=""
                    options={focusSelectOptions}
                    onChange={handleAddFocusReward}
                    placeholder="搜索奖励以加强或单独显示..."
                    ariaLabel={`搜索${title}自定义关注奖励`}
                    emptyText="无匹配奖励"
                  />

                  {filter.focusRewards.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {filter.focusRewards.map((name) => (
                        <span
                          key={name}
                          className="wf-badge max-w-full gap-1 bg-[var(--accent-soft)] pl-2 pr-1 text-[var(--accent-text)]"
                        >
                          <Star
                            className="h-2.5 w-2.5 shrink-0 fill-current"
                            aria-hidden="true"
                          />
                          <span className="truncate">{name}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFocusReward(name)}
                            aria-label={`移除关注奖励：${name}`}
                            className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
                          >
                            <X className="h-2.5 w-2.5" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. 屏蔽指定奖励 */}
                <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5">
                  <label
                    htmlFor={blockSelectId}
                    className="block wf-meta font-semibold text-[var(--text-primary)]"
                  >
                    屏蔽奖励
                  </label>

                  <SearchableSelect
                    id={blockSelectId}
                    size="sm"
                    value=""
                    options={blockSelectOptions}
                    onChange={handleAddBlockedReward}
                    placeholder="搜索要屏蔽的奖励（可多选）..."
                    ariaLabel={`搜索要屏蔽的${title}奖励`}
                    emptyText="无匹配奖励"
                  />

                  {filter.blockedRewards.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {filter.blockedRewards.map((name) => (
                        <span
                          key={name}
                          className="wf-badge max-w-full gap-1 bg-[var(--bg-panel)] pl-2 pr-1 font-normal text-[var(--text-secondary)]"
                        >
                          <EyeOff
                            className="h-2.5 w-2.5 shrink-0 opacity-70"
                            aria-hidden="true"
                          />
                          <span className="truncate line-through">{name}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveBlockedReward(name)}
                            aria-label={`取消屏蔽奖励：${name}`}
                            className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]"
                          >
                            <X className="h-2.5 w-2.5" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. 按类型屏蔽奖励 */}
                <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="wf-meta font-semibold text-[var(--text-primary)]">
                      按类型屏蔽
                    </span>
                    {filter.blockedKinds.length > 0 && (
                      <span className="wf-micro text-[var(--accent-text)]">
                        已屏蔽 {filter.blockedKinds.length} 类
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {availableKinds.map((kind) => {
                      const isBlocked = filter.blockedKinds.includes(kind)
                      const label = AREA_REWARD_KIND_LABELS[kind]
                      return (
                        <SelectChip
                          key={kind}
                          size="sm"
                          selected={isBlocked}
                          title={
                            isBlocked
                              ? `点击取消屏蔽「${label}」`
                              : `点击屏蔽全部「${label}」`
                          }
                          onClick={() => handleToggleBlockedKind(kind)}
                          className="!h-6 !px-2.5 !text-[11.5px]"
                        >
                          {label}
                        </SelectChip>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

export const AreaBountySubFilterPopover = BountySubFilterPopover
