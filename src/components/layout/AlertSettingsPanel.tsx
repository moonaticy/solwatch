import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
} from 'react'
import {
  AlertTriangle,
  BellOff,
  BellRing,
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  Compass,
  Flame,
  Globe2,
  Layers,
  Mountain,
  Music,
  Pencil,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Star,
  Store,
  Swords,
  Target,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import {
  anchorCircuitTrack,
  getCircuitItemDisplayName,
  resolveCanonicalCircuitKey,
} from '../../data/circuitRotations'
import { useCircuitTracker } from '../../hooks/useCircuitTracker'
import { useStarChartIndex } from '../../hooks/useStarChartIndex'
import {
  ALERT_QUICK_TEMPLATES,
  buildRuleAutoSummary,
  buildRuleConditionTags,
  getBeijingTimeOfDay,
  getRuleDisplayName,
  isWithinBeijingQuietHours,
  parseHmToMinutes,
  type AlertEditorPreset,
  type AlertQuickTemplate,
  type AlertRule,
  type AlertRuleDraft,
  type BaroArrivalLeadMinutes,
  type BaroDepartureLeadHours,
} from '../../services/alertEngine'
import {
  clearCustomAudioFile,
  getStoredCustomAudioMeta,
  saveCustomAudioFile,
} from '../../services/customAudioStorage'
import {
  SOUND_PRESET_LIST,
  notifier,
  type NotificationCapabilitySnapshot,
  type SoundPresetId,
} from '../../services/notifier'
import { useAlertStore } from '../../store/useAlertStore'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { getNextBeijingMonday8amMs } from '../../utils/time'
import { AnimatedList } from '../ui/AnimatedList'
import { AutoHeight } from '../ui/AutoHeight'
import { FlipSwitch } from '../ui/FlipSwitch'
import { HoldButton } from '../ui/HoldButton'
import { GlideSelect, type GlideSelectOption } from '../ui/GlideSelect'
import { SelectChip } from '../ui/SelectChip'
import { AlertRuleEditor } from './AlertRuleEditor'

const LazyCircuitCalendarModal = lazy(() =>
  import('../ui/CircuitCalendarModal').then((m) => ({
    default: m.CircuitCalendarModal,
  })),
)

const BARO_ARRIVAL_LEAD_OPTIONS: ReadonlyArray<{
  value: BaroArrivalLeadMinutes
  label: string
}> = [
  { value: 0, label: '到达即提醒' },
  { value: 30, label: '提前30分' },
  { value: 60, label: '提前1小时' },
]

const BARO_DEPARTURE_LEAD_OPTIONS: ReadonlyArray<{
  value: BaroDepartureLeadHours
  label: string
}> = [
  { value: 1, label: '提前1小时' },
  { value: 3, label: '提前3小时' },
  { value: 6, label: '提前6小时' },
]

const SOUND_PRESET_TAGS: Record<SoundPresetId, string> = {
  chime: '默认',
  pulse: '科技',
  soft: '轻柔',
  custom: '本地',
}

const SOUND_PRESET_NAME_MAP: Record<SoundPresetId, string> = Object.fromEntries(
  SOUND_PRESET_LIST.map((item) => [item.id, item.label]),
) as Record<SoundPresetId, string>

const PER_ALERT_SOUND_OPTIONS: readonly GlideSelectOption<
  SoundPresetId | 'default'
>[] = [
  { value: 'default', label: '跟随全局默认', tag: '默认' },
  ...SOUND_PRESET_LIST.map((item) => ({
    value: item.id,
    label: item.label,
    tag: SOUND_PRESET_TAGS[item.id],
  })),
]

type QuietPresetId = 'night' | 'late-night' | 'noon' | 'workday' | 'custom'

const QUIET_PRESET_SPECS: ReadonlyArray<{
  id: Exclude<QuietPresetId, 'custom'>
  label: string
  start: string
  end: string
}> = [
  { id: 'night', label: '夜间休眠', start: '23:00', end: '08:00' },
  { id: 'late-night', label: '深夜静默', start: '00:00', end: '07:00' },
  { id: 'noon', label: '午休静默', start: '12:00', end: '14:00' },
  { id: 'workday', label: '工作时段', start: '09:00', end: '18:00' },
]

export interface AlertSettingsPanelProps {
  nowMs: number
  isOpen: boolean
}

function formatFileSizeKb(bytes: number): string {
  return `${Math.max(0.1, bytes / 1024).toFixed(1)} KB`
}

function isSameRuleCriteria(rule: AlertRule, draft: AlertRuleDraft): boolean {
  if (rule.category !== draft.category) return false
  if (rule.category === 'fissure' && draft.category === 'fissure') {
    return (
      rule.fissureMode === draft.fissureMode &&
      rule.tierCode === draft.tierCode &&
      rule.planetKey === draft.planetKey &&
      rule.nodeKey === draft.nodeKey &&
      rule.missionType === draft.missionType
    )
  }
  if (rule.category === 'arbitration' && draft.category === 'arbitration') {
    return (
      rule.planetKey === draft.planetKey &&
      rule.nodeKey === draft.nodeKey &&
      rule.missionType === draft.missionType &&
      (rule.faction ?? 'ANY') === (draft.faction ?? 'ANY')
    )
  }
  if (rule.category === 'openWorld' && draft.category === 'openWorld') {
    if (rule.worldId === 'duviri' && draft.worldId === 'duviri') {
      const rIslands = rule.duviriIslands ?? []
      const dIslands = draft.duviriIslands ?? []
      const rMoods = rule.duviriMoods ?? []
      const dMoods = draft.duviriMoods ?? []
      return (
        rule.leadMinutes === draft.leadMinutes &&
        rIslands.length === dIslands.length &&
        rIslands.every((i) => dIslands.includes(i)) &&
        rMoods.length === dMoods.length &&
        rMoods.every((m) => dMoods.includes(m))
      )
    }
    return (
      rule.worldId === draft.worldId &&
      rule.targetKey === draft.targetKey &&
      rule.leadMinutes === draft.leadMinutes
    )
  }
  if (rule.category === 'areaBounty' && draft.category === 'areaBounty') {
    const ruleExcluded = rule.excludedChallenges ?? []
    const draftExcluded = draft.excludedChallenges ?? []
    const sameExcluded =
      ruleExcluded.length === draftExcluded.length &&
      ruleExcluded.every((item) => draftExcluded.includes(item))
    return (
      rule.area === draft.area &&
      (rule.tier ?? 'any') === (draft.tier ?? 'any') &&
      rule.missionType === draft.missionType &&
      rule.challengeKeyword === draft.challengeKeyword &&
      sameExcluded &&
      rule.hexAlly === draft.hexAlly &&
      rule.onlyAntivirus === draft.onlyAntivirus &&
      (rule.rewardKeyword ?? '') === (draft.rewardKeyword ?? '')
    )
  }
  if (rule.category === 'fornaxBounty' && draft.category === 'fornaxBounty') {
    const ruleExcluded = rule.excludedChallenges ?? []
    const draftExcluded = draft.excludedChallenges ?? []
    const sameExcluded =
      ruleExcluded.length === draftExcluded.length &&
      ruleExcluded.every((item) => draftExcluded.includes(item))
    return (
      rule.hub === draft.hub &&
      (rule.tier ?? 'any') === (draft.tier ?? 'any') &&
      rule.missionType === draft.missionType &&
      rule.challengeKeyword === draft.challengeKeyword &&
      sameExcluded &&
      rule.rewardKeyword === draft.rewardKeyword
    )
  }
  if (rule.category === 'plainBounty' && draft.category === 'plainBounty') {
    return (
      rule.plain === draft.plain &&
      (rule.tier ?? 'any') === (draft.tier ?? 'any') &&
      rule.bountyRot === draft.bountyRot &&
      rule.vaultRot === draft.vaultRot &&
      (rule.missionType ?? 'any') === (draft.missionType ?? 'any') &&
      rule.rewardKeyword === draft.rewardKeyword
    )
  }
  if (rule.category === 'vendorWeapon' && draft.category === 'vendorWeapon') {
    return (
      rule.vendor === draft.vendor &&
      rule.weaponKey === draft.weaponKey &&
      rule.element === draft.element &&
      rule.minValence === draft.minValence &&
      rule.ignoreMaxed === draft.ignoreMaxed
    )
  }
  if (rule.category === 'incursion' && draft.category === 'incursion') {
    return (
      rule.missionType === draft.missionType &&
      rule.onlyUnchecked === draft.onlyUnchecked
    )
  }
  if (rule.category === 'sortie' && draft.category === 'sortie') {
    return (
      rule.excludedMissions.length === draft.excludedMissions.length &&
      rule.excludedMissions.every((m) => draft.excludedMissions.includes(m))
    )
  }
  if (rule.category === 'weeklyTodo' && draft.category === 'weeklyTodo') {
    return (
      rule.dayOfWeek === draft.dayOfWeek &&
      rule.time === draft.time &&
      rule.targets.length === draft.targets.length &&
      rule.targets.every((t) => draft.targets.includes(t))
    )
  }
  return false
}

function CategoryBadge({ category }: { category: AlertRule['category'] }) {
  const badgeClass =
    'wf-badge gap-1 bg-[var(--accent-soft)] text-[var(--accent-text)]'
  if (category === 'fissure') {
    return (
      <span className={badgeClass}>
        <Flame className="h-3 w-3" />
        裂缝
      </span>
    )
  }
  if (category === 'arbitration') {
    return (
      <span className={badgeClass}>
        <ShieldAlert className="h-3 w-3" />
        仲裁
      </span>
    )
  }
  if (category === 'openWorld') {
    return (
      <span className={badgeClass}>
        <Globe2 className="h-3 w-3" />
        世界状态
      </span>
    )
  }
  if (category === 'areaBounty') {
    return (
      <span className={badgeClass}>
        <Compass className="h-3 w-3" />
        区域赏金
      </span>
    )
  }
  if (category === 'fornaxBounty') {
    return (
      <span className={badgeClass}>
        <Layers className="h-3 w-3" />
        熔城赏金
      </span>
    )
  }
  if (category === 'plainBounty') {
    return (
      <span className={badgeClass}>
        <Mountain className="h-3 w-3" />
        平原赏金
      </span>
    )
  }
  if (category === 'vendorWeapon') {
    return (
      <span className={badgeClass}>
        <Swords className="h-3 w-3" />
        武器兑换
      </span>
    )
  }
  if (category === 'incursion') {
    return (
      <span className={badgeClass}>
        <ShieldAlert className="h-3 w-3" />
        钢铁侵袭
      </span>
    )
  }
  if (category === 'sortie') {
    return (
      <span className={badgeClass}>
        <Target className="h-3 w-3" />
        每日突击
      </span>
    )
  }
  return (
    <span className={badgeClass}>
      <CalendarClock className="h-3 w-3" />
      周常催办
    </span>
  )
}

export function AlertSettingsPanel({ nowMs, isOpen }: AlertSettingsPanelProps) {
  const volumeSliderId = useId()
  const soundPresetSelectId = useId()
  const quietPresetSelectId = useId()
  const quietStartId = useId()
  const quietEndId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const editorAnchorRef = useRef<HTMLDivElement | null>(null)

  const {
    starChart,
    isLoading: isStarChartLoading,
    error: starChartError,
    reload: reloadStarChart,
  } = useStarChartIndex(isOpen)

  const [capability, setCapability] = useState<NotificationCapabilitySnapshot>(
    () => notifier.getCapability(),
  )
  const permission = capability.permission
  const isDesktopRuntime = capability.isDesktop
  const [testFeedback, setTestFeedback] = useState<{
    tone: 'success' | 'warn'
    text: string
  } | null>(null)
  const [audioUploadNotice, setAudioUploadNotice] = useState<{
    tone: 'error' | 'success'
    text: string
  } | null>(null)
  const [isUploadingAudio, setIsUploadingAudio] = useState<boolean>(false)
  const [ruleActionFeedback, setRuleActionFeedback] = useState<string | null>(
    null,
  )

  // 编辑器展开状态：null = 收起；'create' = 新增；{ ruleId } = 编辑既有规则
  const [editorState, setEditorState] = useState<
    null | 'create' | { ruleId: string }
  >(null)
  const [createPreset, setCreatePreset] = useState<AlertEditorPreset | null>(
    null,
  )

  const pendingEditorPreset = useAlertStore((s) => s.pendingEditorPreset)
  const clearPendingEditorPreset = useAlertStore(
    (s) => s.clearPendingEditorPreset,
  )

  const soundPreset = useAlertStore((s) => s.soundPreset)
  const setSoundPreset = useAlertStore((s) => s.setSoundPreset)
  const volume = useAlertStore((s) => s.volume)
  const setVolume = useAlertStore((s) => s.setVolume)
  const muted = useAlertStore((s) => s.muted)
  const toggleMuted = useAlertStore((s) => s.toggleMuted)
  const customAudioMeta = useAlertStore((s) => s.customAudioMeta)
  const setCustomAudioMeta = useAlertStore((s) => s.setCustomAudioMeta)

  const quietConfig = useAlertStore((s) => s.quietConfig)
  const setDndEnabled = useAlertStore((s) => s.setDndEnabled)
  const setQuietHoursEnabled = useAlertStore((s) => s.setQuietHoursEnabled)
  const setQuietStart = useAlertStore((s) => s.setQuietStart)
  const setQuietEnd = useAlertStore((s) => s.setQuietEnd)

  const baroAlert = useAlertStore((s) => s.baroAlert)
  const updateBaroAlertConfig = useAlertStore((s) => s.updateBaroAlertConfig)

  const circuitAlert = useAlertStore((s) => s.circuitAlert)
  const toggleCircuitWatch = useAlertStore((s) => s.toggleCircuitWatch)
  const clearCircuitWatches = useAlertStore((s) => s.clearCircuitWatches)
  const updateCircuitAlertConfig = useAlertStore(
    (s) => s.updateCircuitAlertConfig,
  )

  const circuit = useEndgameDataStore((s) => s.circuit)
  const circuitTracker = useCircuitTracker()
  const [isCircuitCalendarOpen, setIsCircuitCalendarOpen] =
    useState<boolean>(false)
  const [hasOpenedCircuitCalendar, setHasOpenedCircuitCalendar] =
    useState<boolean>(false)

  useEffect(() => {
    if (isCircuitCalendarOpen && !hasOpenedCircuitCalendar) {
      setHasOpenedCircuitCalendar(true)
    }
  }, [isCircuitCalendarOpen, hasOpenedCircuitCalendar])

  const circuitResetMs =
    circuit.expiryMs > 0 ? circuit.expiryMs : getNextBeijingMonday8amMs(nowMs)

  const normalRotation = useMemo(() => {
    const rawKeys =
      circuit.normalWarframeKeys.length > 0
        ? circuit.normalWarframeKeys
        : circuit.normalWarframes
    return anchorCircuitTrack(
      'normal',
      rawKeys.map((k) => resolveCanonicalCircuitKey('normal', k)),
      circuitResetMs,
    )
  }, [circuit.normalWarframeKeys, circuit.normalWarframes, circuitResetMs])

  const steelRotation = useMemo(() => {
    const rawKeys =
      circuit.steelPathIncarnonKeys.length > 0
        ? circuit.steelPathIncarnonKeys
        : circuit.steelPathIncarnons
    return anchorCircuitTrack(
      'steel',
      rawKeys.map((k) => resolveCanonicalCircuitKey('steel', k)),
      circuitResetMs,
    )
  }, [circuit.steelPathIncarnonKeys, circuit.steelPathIncarnons, circuitResetMs])

  const totalCircuitWatched =
    circuitAlert.watchedWarframes.length + circuitAlert.watchedIncarnons.length

  const rules = useAlertStore((s) => s.rules)
  const addRule = useAlertStore((s) => s.addRule)
  const updateRule = useAlertStore((s) => s.updateRule)
  const removeRule = useAlertStore((s) => s.removeRule)
  const setRuleEnabled = useAlertStore((s) => s.setRuleEnabled)

  const editingRule = useMemo(() => {
    if (!editorState || editorState === 'create') return null
    return rules.find((r) => r.id === editorState.ruleId) ?? null
  }, [editorState, rules])

  const syncPermissionState = useCallback(() => {
    void notifier.refreshCapability(false).then((next) => {
      setCapability(next)
    })
  }, [])

  useEffect(() => {
    if (isOpen) {
      syncPermissionState()
    }
  }, [isOpen, syncPermissionState])

  useEffect(() => {
    if (isDesktopRuntime) return
    window.addEventListener('focus', syncPermissionState)
    return () => window.removeEventListener('focus', syncPermissionState)
  }, [isDesktopRuntime, syncPermissionState])

  useEffect(() => {
    let active = true
    void getStoredCustomAudioMeta().then((storedMeta) => {
      if (!active) return
      if (!storedMeta && customAudioMeta !== null) {
        setCustomAudioMeta(null)
      } else if (storedMeta && customAudioMeta === null) {
        setCustomAudioMeta(storedMeta)
      }
    })
    return () => {
      active = false
    }
  }, [customAudioMeta, setCustomAudioMeta])

  useEffect(() => {
    if (!testFeedback) return
    const timer = window.setTimeout(() => setTestFeedback(null), 5000)
    return () => window.clearTimeout(timer)
  }, [testFeedback])

  useEffect(() => {
    if (!ruleActionFeedback) return
    const timer = window.setTimeout(() => setRuleActionFeedback(null), 3200)
    return () => window.clearTimeout(timer)
  }, [ruleActionFeedback])

  const scrollEditorIntoView = useCallback(() => {
    window.requestAnimationFrame(() => {
      editorAnchorRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    })
  }, [])

  // 响应卡片栏内「添加提醒」快捷入口：自动展开编辑器并预选对应大类
  useEffect(() => {
    if (!isOpen || !pendingEditorPreset) return
    setCreatePreset(pendingEditorPreset)
    setEditorState('create')
    clearPendingEditorPreset()
    scrollEditorIntoView()
  }, [
    isOpen,
    pendingEditorPreset,
    clearPendingEditorPreset,
    scrollEditorIntoView,
  ])

  const handleOpenCreateEditor = () => {
    setCreatePreset(null)
    setEditorState('create')
    scrollEditorIntoView()
  }

  const handleOpenEditRule = (ruleId: string) => {
    setCreatePreset(null)
    setEditorState({ ruleId })
    scrollEditorIntoView()
  }

  const handleDeleteRule = (rule: AlertRule) => {
    const title = getRuleDisplayName(rule, starChart)
    removeRule(rule.id)
    if (
      editorState &&
      editorState !== 'create' &&
      editorState.ruleId === rule.id
    ) {
      setEditorState(null)
    }
    setRuleActionFeedback(`已删除规则「${title}」`)
  }

  const handleSaveEditorDraft = (draft: AlertRuleDraft) => {
    if (editingRule) {
      updateRule(editingRule.id, draft)
      const nextName =
        draft.label.trim() || buildRuleAutoSummary(draft, starChart)
      setRuleActionFeedback(`已保存规则修改：「${nextName}」`)
    } else {
      const created = addRule(draft)
      const nextName = getRuleDisplayName(created, starChart)
      setRuleActionFeedback(`已添加并启用提醒规则：「${nextName}」`)
    }
    setEditorState(null)
    setCreatePreset(null)
  }

  const handleSaveBatchDrafts = (
    drafts: readonly AlertRuleDraft[],
    sourceLabel: string,
  ) => {
    if (drafts.length === 0) return
    const addedNames: string[] = []
    let skippedCount = 0

    for (const draft of drafts) {
      const existingSame = rules.find((r) => isSameRuleCriteria(r, draft))
      if (existingSame) {
        if (!existingSame.enabled) {
          setRuleEnabled(existingSame.id, true)
        }
        skippedCount += 1
        continue
      }
      const created = addRule(draft)
      addedNames.push(getRuleDisplayName(created, starChart))
    }

    if (addedNames.length > 0 && skippedCount === 0) {
      setRuleActionFeedback(
        addedNames.length === 1
          ? `已从「${sourceLabel}」导入提醒：「${addedNames[0]}」`
          : `已从「${sourceLabel}」一键添加 ${addedNames.length} 条提醒`,
      )
    } else if (addedNames.length > 0 && skippedCount > 0) {
      setRuleActionFeedback(
        `已从「${sourceLabel}」添加 ${addedNames.length} 条新提醒（其余 ${skippedCount} 条已存在并保持开启）`,
      )
    } else {
      setRuleActionFeedback(
        `「${sourceLabel}」对应规则均已在列表中，已为您保持开启`,
      )
    }
    setEditorState(null)
    setCreatePreset(null)
  }

  const handleQuickAddTemplate = (tpl: AlertQuickTemplate) => {
    const addedNames: string[] = []
    let skippedCount = 0

    for (const draft of tpl.drafts) {
      const existingSame = rules.find((r) => isSameRuleCriteria(r, draft))
      if (existingSame) {
        if (!existingSame.enabled) {
          setRuleEnabled(existingSame.id, true)
        }
        skippedCount += 1
        continue
      }
      const created = addRule(draft)
      addedNames.push(getRuleDisplayName(created, starChart))
    }

    if (addedNames.length > 0 && skippedCount === 0) {
      setRuleActionFeedback(
        addedNames.length === 1
          ? `已添加快捷提醒：「${addedNames[0]}」`
          : `已一键添加 ${addedNames.length} 条提醒：${addedNames.join('、')}`,
      )
    } else if (addedNames.length > 0 && skippedCount > 0) {
      setRuleActionFeedback(
        `已添加 ${addedNames.length} 条新提醒（其余 ${skippedCount} 条已存在并保持开启）`,
      )
    } else {
      setRuleActionFeedback(`「${tpl.title}」对应的规则已在列表中，已为您保持开启`)
    }
  }

  const handleRequestPermission = async () => {
    const next = await notifier.requestPermission()
    setCapability(notifier.getCapability())
    if (isDesktopRuntime) return
    if (next === 'granted') {
      setTestFeedback({
        tone: 'success',
        text: '已成功获取桌面通知权限！现在可点击下方按钮发送测试通知。',
      })
    } else if (next === 'denied') {
      setTestFeedback({
        tone: 'warn',
        text: '浏览器已拒绝通知权限。请点击地址栏左侧图标，将「通知」手动改为允许。',
      })
    }
  }

  const handleSendTestAlert = async () => {
    const result = await notifier.dispatchAlert(
      {
        title: '【测试提醒】Solwatch - 观星台',
        body: '桌面弹窗通知与提示音工作正常！当游戏事件命中您的过滤规则时将立即推送。',
        tag: `wf-hub-test-${Date.now()}`,
      },
      {
        preset: soundPreset,
        volume,
        muted,
      },
    )
    setCapability(result.capability)

    const dndNote =
      quietConfig.dndEnabled ||
      (quietConfig.quietHoursEnabled &&
        isWithinBeijingQuietHours(
          nowMs,
          quietConfig.quietStart,
          quietConfig.quietEnd,
        ))
        ? '（注：当前处于免打扰状态，正式自动提醒已暂停，测试按钮不受影响）'
        : ''

    if (result.notificationSent && result.soundResult.played) {
      setTestFeedback({
        tone: 'success',
        text: `已弹出桌面通知并播放提示音！${dndNote}`,
      })
    } else if (result.notificationSent && result.soundResult.reason === 'muted') {
      setTestFeedback({
        tone: 'success',
        text: `已弹出桌面通知（当前处于静音状态，未播放提示音）。${dndNote}`,
      })
    } else if (result.capability.isDesktop) {
      if (result.capability.mode === 'desktop-legacy-shell') {
        setTestFeedback({
          tone: 'warn',
          text: result.soundResult.played
            ? `提示音已播放；当前桌面端外壳版本较低，仅支持提示音，请下载新版客户端开启系统通知。${dndNote}`
            : muted
              ? `当前桌面端外壳版本较低且已开启静音开关，请关闭静音试听提示音或下载新版客户端。${dndNote}`
              : `当前桌面端外壳版本较低，仅支持提示音，请下载新版客户端开启系统通知。${dndNote}`,
        })
      } else if (result.notificationError) {
        setTestFeedback({
          tone: 'warn',
          text: `${result.soundResult.played ? '提示音已播放，但' : ''}${result.notificationError}。${dndNote}`,
        })
      } else {
        setTestFeedback({
          tone: 'warn',
          text: result.soundResult.played
            ? `提示音已播放；当前桌面端暂不支持原生系统弹窗。${dndNote}`
            : `当前桌面端暂不支持原生系统弹窗${muted ? '，且已开启静音开关' : ''}。${dndNote}`,
        })
      }
    } else if (!result.notificationSent && result.soundResult.played) {
      const permTip =
        result.permission === 'default'
          ? '请先点击「申请通知权限」开启桌面弹窗'
          : result.permission === 'denied'
            ? '桌面通知权限被浏览器拒绝，仅播放了提示音'
            : '当前环境不支持桌面弹窗，已播放提示音'
      setTestFeedback({
        tone: 'warn',
        text: `提示音已播放；${permTip}。${dndNote}`,
      })
    } else {
      setTestFeedback({
        tone: 'warn',
        text: muted
          ? '桌面通知尚未授权，且当前开启了静音开关，请先授权或关闭静音后再试。'
          : '桌面通知尚未授权，请先点击上方「申请通知权限」按钮。',
      })
    }
  }

  const handlePreviewPreset = async (presetId: SoundPresetId) => {
    if (muted || volume === 0) {
      setAudioUploadNotice({
        tone: 'error',
        text: '当前已开启静音或音量为 0%，请先开启音量后再试听。',
      })
      return
    }
    setAudioUploadNotice(null)
    const res = await notifier.playSound({
      preset: presetId,
      volume,
      muted: false,
    })
    if (res.reason === 'fallback-to-chime' && presetId === 'custom') {
      setAudioUploadNotice({
        tone: 'error',
        text: '尚未上传自定义音效文件，已为您试听默认「清脆叮咚」。',
      })
    }
  }

  const handleAudioFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setIsUploadingAudio(true)
    setAudioUploadNotice(null)

    try {
      const meta = await saveCustomAudioFile(file)
      setCustomAudioMeta(meta)
      setSoundPreset('custom')
      setAudioUploadNotice({
        tone: 'success',
        text: `已保存自定义音效「${meta.fileName}」（${formatFileSizeKb(meta.sizeBytes)}），独立安全存储生效！`,
      })
      if (!muted && volume > 0) {
        await notifier.playSound({
          preset: 'custom',
          volume,
          muted: false,
        })
      }
    } catch (err) {
      setAudioUploadNotice({
        tone: 'error',
        text:
          err instanceof Error
            ? err.message
            : '自定义音效保存失败，请检查文件格式与大小。',
      })
    } finally {
      setIsUploadingAudio(false)
    }
  }

  const handleRemoveCustomAudio = async () => {
    await clearCustomAudioFile()
    setCustomAudioMeta(null)
    if (soundPreset === 'custom') {
      setSoundPreset('chime')
    }
    setAudioUploadNotice({
      tone: 'success',
      text: '已移除本地自定义音效，已切换回内置「清脆叮咚」。',
    })
  }

  const beijingNow = useMemo(() => getBeijingTimeOfDay(nowMs), [nowMs])
  const isCrossMidnight =
    parseHmToMinutes(quietConfig.quietStart, 23 * 60) >
    parseHmToMinutes(quietConfig.quietEnd, 8 * 60)
  const isCurrentlyInQuietWindow = useMemo(
    () =>
      isWithinBeijingQuietHours(
        nowMs,
        quietConfig.quietStart,
        quietConfig.quietEnd,
      ),
    [nowMs, quietConfig.quietStart, quietConfig.quietEnd],
  )

  const soundPresetOptions = useMemo<GlideSelectOption<SoundPresetId>[]>(
    () =>
      SOUND_PRESET_LIST.map((preset) => ({
        value: preset.id,
        label: preset.label,
        textValue: preset.label,
        tag:
          preset.id === 'custom'
            ? customAudioMeta
              ? '已上传'
              : '未上传'
            : SOUND_PRESET_TAGS[preset.id],
      })),
    [customAudioMeta],
  )

  const currentQuietPreset = useMemo<QuietPresetId>(() => {
    const matched = QUIET_PRESET_SPECS.find(
      (spec) =>
        spec.start === quietConfig.quietStart &&
        spec.end === quietConfig.quietEnd,
    )
    return matched ? matched.id : 'custom'
  }, [quietConfig.quietStart, quietConfig.quietEnd])

  const quietPresetOptions = useMemo<GlideSelectOption<QuietPresetId>[]>(
    () => [
      ...QUIET_PRESET_SPECS.map((spec) => ({
        value: spec.id as QuietPresetId,
        label: spec.label,
        textValue: spec.label,
        tag: `${spec.start}–${spec.end}`,
      })),
      {
        value: 'custom',
        label: '自定义时段',
        textValue: '自定义时段',
        tag: `${quietConfig.quietStart}–${quietConfig.quietEnd}`,
      },
    ],
    [quietConfig.quietStart, quietConfig.quietEnd],
  )

  const handleQuietPresetChange = (nextPreset: QuietPresetId) => {
    const spec = QUIET_PRESET_SPECS.find((item) => item.id === nextPreset)
    if (!spec) return
    setQuietStart(spec.start)
    setQuietEnd(spec.end)
  }

  const enabledRulesCount = useMemo(
    () => rules.filter((r) => r.enabled).length,
    [rules],
  )

  const existingCustomLabels = useMemo(() => {
    const labels: string[] = []
    const seen = new Set<string>()
    for (const rule of rules) {
      const trimmed = rule.label.trim()
      if (!trimmed) continue
      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      labels.push(trimmed)
    }
    return labels
  }, [rules])

  return (
    <div className="space-y-6">
      {/* 1. 置顶：通知权限诊断与一键测试专区 */}
      <section className="space-y-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="wf-title-sub text-[var(--text-primary)]">
              {isDesktopRuntime ? '系统通知' : '权限申请'}
            </h3>
          </div>

          {isDesktopRuntime ? (
            capability.mode === 'desktop-native-ready' ? (
              <span className="wf-badge gap-1 bg-[var(--status-success-bg)] text-[var(--status-success-text)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                系统通知已就绪（桌面端原生）
              </span>
            ) : capability.mode === 'desktop-legacy-shell' ? (
              <span className="wf-badge gap-1 bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]">
                <AlertTriangle className="h-3.5 w-3.5" />
                外壳版本较低（仅提示音）
              </span>
            ) : capability.mode === 'desktop-probing' ? (
              <span className="wf-badge gap-1 bg-[var(--bg-card)] text-[var(--text-secondary)]">
                检测系统通知状态...
              </span>
            ) : (
              <span className="wf-badge gap-1 bg-[var(--bg-card)] text-[var(--text-secondary)]">
                当前平台暂不支持原生弹窗
              </span>
            )
          ) : permission === 'granted' ? (
            <span className="wf-badge gap-1 bg-[var(--status-success-bg)] text-[var(--status-success-text)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              桌面通知已授权
            </span>
          ) : permission === 'denied' ? (
            <span className="wf-badge gap-1 bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]">
              <ShieldX className="h-3.5 w-3.5" />
              权限已被浏览器拒绝
            </span>
          ) : permission === 'default' ? (
            <span className="wf-badge gap-1 bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]">
              <AlertTriangle className="h-3.5 w-3.5" />
              尚未申请通知权限
            </span>
          ) : (
            <span className="wf-badge gap-1 bg-[var(--bg-card)] text-[var(--text-secondary)]">
              当前环境不支持弹窗
            </span>
          )}
        </div>

        {isDesktopRuntime && capability.mode === 'desktop-native-ready' && (
          <p className="wf-meta text-[var(--text-secondary)]">
            若未看到弹窗，请检查 Windows 设置 - 系统 - 通知 是否关闭了勿扰/专注助手
          </p>
        )}

        {isDesktopRuntime && capability.mode === 'desktop-legacy-shell' && (
          <p className="wf-body rounded-[var(--radius-item)] border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2 text-[var(--status-warning-text)]">
            当前桌面端外壳版本较低，仅支持提示音，请下载新版客户端开启系统通知
          </p>
        )}

        {!isDesktopRuntime && permission === 'denied' && (
          <p className="wf-body rounded-[var(--radius-item)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-[var(--status-danger-text)]">
            开启引导：请点击浏览器地址栏最左侧的「锁形 / 设置图标」，将
            <strong className="font-semibold"> 通知 </strong>
            改为「允许」，面板会自动识别生效。
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {!isDesktopRuntime && permission === 'default' && (
            <button
              type="button"
              onClick={() => void handleRequestPermission()}
              className="wf-body inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--bg-card)] px-3.5 py-2 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              申请通知权限
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSendTestAlert()}
            className="wf-body inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-4 py-2 font-semibold text-[var(--accent-on-solid)] shadow-2xs transition hover:bg-[var(--accent-solid-hover)]"
          >
            <BellRing className="h-3.5 w-3.5" />
            提醒测试
          </button>
        </div>

        {testFeedback && (
          <p
            role="status"
            className={`wf-body rounded-[var(--radius-item)] border px-3 py-2 ${
              testFeedback.tone === 'success'
                ? 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]'
                : 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]'
            }`}
          >
            {testFeedback.text}
          </p>
        )}
      </section>

      {/* 2. 提示音选择、本地音效上传（<=500KB）与音量静音控制 */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Music className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="wf-title-sub text-[var(--text-primary)]">
              提示音
            </h3>
          </div>

          <button
            type="button"
            aria-pressed={muted}
            aria-label={muted ? '已静音，点击开启提示音' : '声音开启，点击静音'}
            title={muted ? '已静音（点击开启）' : '声音开启（点击静音）'}
            onClick={toggleMuted}
            className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition ${
              muted
                ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg-hover)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--accent)] hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)]'
            }`}
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-3">
          <div className="wf-body mb-1 flex items-center justify-between">
            <label
              htmlFor={volumeSliderId}
              className="font-semibold text-[var(--text-primary)]"
            >
              音量
            </label>
            <span className="font-semibold text-[var(--accent-text)] tabular-nums">
              {muted ? '静音 (0%)' : `${volume}%`}
            </span>
          </div>
          <input
            id={volumeSliderId}
            type="range"
            min={0}
            max={100}
            step={1}
            disabled={muted}
            value={volume}
            aria-valuetext={muted ? '已静音' : `${volume}%`}
            onChange={(e) => setVolume(Number(e.target.value))}
            style={
              {
                '--slider-progress': `${volume}%`,
              } as CSSProperties
            }
            className="wf-range-slider"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={soundPresetSelectId}
            className="wf-meta block font-semibold text-[var(--text-secondary)]"
          >
            提示音效
          </label>
          <div className="flex items-center gap-2">
            <GlideSelect<SoundPresetId>
              id={soundPresetSelectId}
              options={soundPresetOptions}
              value={soundPreset}
              onChange={(nextPreset) => setSoundPreset(nextPreset)}
              accentColor="var(--accent)"
              radius={8}
              size="md"
              fullWidth
              ariaLabel="选择提醒提示音"
              className="flex-1"
            />
            <button
              type="button"
              onClick={() => void handlePreviewPreset(soundPreset)}
              title="试听当前选中的提示音"
              className="wf-body inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 font-semibold text-[var(--text-primary)] shadow-2xs transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
            >
              <Play className="h-3.5 w-3.5" />
              试听
            </button>
          </div>
        </div>

        <div className="rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/70 p-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"
            onChange={(e) => void handleAudioFileChange(e)}
            className="sr-only"
            aria-label="选择本地自定义提示音文件"
          />

          <div className="flex items-center justify-between gap-2">
            <p className="wf-body min-w-0 truncate font-semibold text-[var(--text-primary)]">
              本地音效
            </p>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={isUploadingAudio}
                onClick={() => fileInputRef.current?.click()}
                className="wf-body inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--accent-border)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Upload className="h-3.5 w-3.5" />
                {isUploadingAudio
                  ? '校验中...'
                  : customAudioMeta
                    ? '更换音频'
                    : '上传（≤500KB）'}
              </button>

              {customAudioMeta && (
                <button
                  type="button"
                  onClick={() => void handleRemoveCustomAudio()}
                  title="删除已上传的自定义音频"
                  aria-label="删除自定义音效"
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--status-danger-border)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-text)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {audioUploadNotice && (
            <p
              role={audioUploadNotice.tone === 'error' ? 'alert' : 'status'}
              className={`wf-body mt-2.5 rounded-[var(--radius-item)] border px-2.5 py-2 ${
                audioUploadNotice.tone === 'error'
                  ? 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
                  : 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]'
              }`}
            >
              {audioUploadNotice.text}
            </p>
          )}
        </div>
      </section>

      <hr className="border-[var(--border-hairline)]" />

      {/* 3. 全局勿扰与北京时间免打扰时段 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BellOff className="h-4 w-4 text-[var(--accent)]" />
          <h3 className="wf-title-sub text-[var(--text-primary)]">
            免打扰
          </h3>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5">
          <p className="wf-body font-semibold text-[var(--text-primary)]">
            全局勿扰
          </p>
          <FlipSwitch
            size="md"
            checked={quietConfig.dndEnabled}
            onChange={setDndEnabled}
            ariaLabel="切换全局勿扰"
          />
        </div>

        <div className="space-y-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <p className="wf-body font-semibold text-[var(--text-primary)]">
              定时勿扰
            </p>
            <FlipSwitch
              size="md"
              checked={quietConfig.quietHoursEnabled}
              onChange={setQuietHoursEnabled}
              ariaLabel="切换定时勿扰"
            />
          </div>

          {quietConfig.quietHoursEnabled && (
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
              <div className="space-y-1">
                <label
                  htmlFor={quietPresetSelectId}
                  className="wf-meta block font-semibold text-[var(--text-secondary)]"
                >
                  快捷免打扰时段
                </label>
                <GlideSelect<QuietPresetId>
                  id={quietPresetSelectId}
                  options={quietPresetOptions}
                  value={currentQuietPreset}
                  onChange={handleQuietPresetChange}
                  accentColor="var(--accent)"
                  radius={8}
                  size="sm"
                  fullWidth
                  ariaLabel="选择免打扰时段预设"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
                <div className="min-w-0">
                  <label
                    htmlFor={quietStartId}
                    className="wf-meta mb-1 block font-semibold text-[var(--text-secondary)]"
                  >
                    起始时刻（北京时间）
                  </label>
                  <input
                    id={quietStartId}
                    type="time"
                    value={quietConfig.quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                    className="wf-body min-w-0 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 font-semibold text-[var(--text-primary)] outline-none tabular-nums focus:border-[var(--accent)]"
                  />
                </div>
                <div className="min-w-0">
                  <label
                    htmlFor={quietEndId}
                    className="wf-meta mb-1 block font-semibold text-[var(--text-secondary)]"
                  >
                    结束时刻（北京时间）
                  </label>
                  <input
                    id={quietEndId}
                    type="time"
                    value={quietConfig.quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                    className="wf-body min-w-0 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 font-semibold text-[var(--text-primary)] outline-none tabular-nums focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="wf-meta flex flex-wrap items-center justify-between gap-1 rounded-[var(--radius-item)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[var(--text-secondary)] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[var(--accent)]" />
                  当前北京时间 {beijingNow.hmText}
                  {isCrossMidnight ? '（跨午夜至次日）' : ''}
                </span>
                <span
                  className={
                    isCurrentlyInQuietWindow
                      ? 'font-semibold text-[var(--status-warning-text)]'
                      : 'font-semibold text-[var(--status-success-text)]'
                  }
                >
                  {isCurrentlyInQuietWindow
                    ? '当前处于免打扰时段内'
                    : '当前处于正常提醒时段'}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      <hr className="border-[var(--border-hairline)]" />

      {/* 3.5 虚空商人提醒分区 */}
      <section className="space-y-2.5">
        <div className="rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Store className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="wf-title-sub text-[var(--text-primary)]">
                虚空商人
              </h3>
            </div>
            <FlipSwitch
              size="md"
              checked={baroAlert.enabled}
              onChange={(next) => updateBaroAlertConfig({ enabled: next })}
              ariaLabel="切换虚空商人提醒"
            />
          </div>

          {baroAlert.enabled && (
            <div className="mt-3 space-y-3 border-t border-[var(--border-hairline)] pt-3">
              {/* 到达提醒 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    到达提醒
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={baroAlert.notifyOnArrival}
                    onChange={(next) =>
                      updateBaroAlertConfig({ notifyOnArrival: next })
                    }
                    ariaLabel="切换虚空商人到达提醒"
                  />
                </div>
                {baroAlert.notifyOnArrival && (
                  <div className="flex flex-wrap gap-1.5">
                    {BARO_ARRIVAL_LEAD_OPTIONS.map((opt) => (
                      <SelectChip
                        key={opt.value}
                        size="sm"
                        selected={baroAlert.arrivalLeadMinutes === opt.value}
                        onClick={() =>
                          updateBaroAlertConfig({
                            arrivalLeadMinutes: opt.value,
                          })
                        }
                      >
                        {opt.label}
                      </SelectChip>
                    ))}
                  </div>
                )}
              </div>

              {/* 离去前提醒 */}
              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    离去前提醒
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={baroAlert.notifyBeforeDeparture}
                    onChange={(next) =>
                      updateBaroAlertConfig({ notifyBeforeDeparture: next })
                    }
                    ariaLabel="切换虚空商人离去前防忘提醒"
                  />
                </div>
                {baroAlert.notifyBeforeDeparture && (
                  <div className="flex flex-wrap gap-1.5">
                    {BARO_DEPARTURE_LEAD_OPTIONS.map((opt) => (
                      <SelectChip
                        key={opt.value}
                        size="sm"
                        selected={baroAlert.departureLeadHours === opt.value}
                        onClick={() =>
                          updateBaroAlertConfig({
                            departureLeadHours: opt.value,
                          })
                        }
                      >
                        {opt.label}
                      </SelectChip>
                    ))}
                  </div>
                )}
              </div>

              {/* 虚空商人独立提示音 */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                  独立提示音
                </span>
                <div className="flex items-center gap-1.5">
                  <GlideSelect<SoundPresetId | 'default'>
                    options={PER_ALERT_SOUND_OPTIONS}
                    value={baroAlert.soundPreset ?? 'default'}
                    onChange={(next) =>
                      updateBaroAlertConfig({
                        soundPreset: next === 'default' ? undefined : next,
                      })
                    }
                    accentColor="var(--accent)"
                    radius={8}
                    size="sm"
                    ariaLabel="选择虚空商人提醒独立提示音"
                    className="w-[152px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void handlePreviewPreset(
                        baroAlert.soundPreset ?? soundPreset,
                      )
                    }
                    title="试听当前提示音"
                    aria-label="试听虚空商人提示音"
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                  >
                    <Play className="h-3 w-3 fill-current" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3.6 无尽回廊关注提醒分区 */}
      <section className="space-y-2.5">
        <div className="rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="wf-title-sub text-[var(--text-primary)]">
                回廊关注
              </h3>
              {totalCircuitWatched > 0 && (
                <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
                  {totalCircuitWatched}
                </span>
              )}
            </div>
            <FlipSwitch
              size="md"
              checked={circuitAlert.enabled}
              onChange={(next) => updateCircuitAlertConfig({ enabled: next })}
              ariaLabel="切换无尽回廊关注提醒"
            />
          </div>

          <div className="mt-3 space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="wf-body font-semibold text-[var(--text-primary)]">
                  自动忽略已毕业
                </span>
                <FlipSwitch
                  size="sm"
                  checked={circuitAlert.ignoreMastered}
                  onChange={(next) =>
                    updateCircuitAlertConfig({ ignoreMastered: next })
                  }
                  ariaLabel="切换回廊关注自动忽略已毕业条目"
                />
              </div>

                {totalCircuitWatched > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsCircuitCalendarOpen(true)}
                    className="wf-meta inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                  >
                    <CalendarDays className="h-3 w-3" />
                    <span>回廊日历</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => clearCircuitWatches()}
                    className="wf-meta cursor-pointer rounded-full px-2 py-1 font-semibold text-[var(--text-muted)] transition hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-text)]"
                  >
                    清空
                  </button>
                </div>
              )}
            </div>

            {/* 回廊关注独立提示音 */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                独立提示音
              </span>
              <div className="flex items-center gap-1.5">
                <GlideSelect<SoundPresetId | 'default'>
                  options={PER_ALERT_SOUND_OPTIONS}
                  value={circuitAlert.soundPreset ?? 'default'}
                  onChange={(next) =>
                    updateCircuitAlertConfig({
                      soundPreset: next === 'default' ? undefined : next,
                    })
                  }
                  accentColor="var(--accent)"
                  radius={8}
                  size="sm"
                  ariaLabel="选择无尽回廊关注独立提示音"
                  className="w-[152px]"
                />
                <button
                  type="button"
                  onClick={() =>
                    void handlePreviewPreset(
                      circuitAlert.soundPreset ?? soundPreset,
                    )
                  }
                  title="试听当前提示音"
                  aria-label="试听回廊关注提示音"
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
                >
                  <Play className="h-3 w-3 fill-current" />
                </button>
              </div>
            </div>

            {totalCircuitWatched === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)]/60 px-3 py-2.5">
                <span className="wf-meta text-[var(--text-secondary)]">
                  暂无关注项，可前往回廊日历点亮星标
                </span>
                <button
                  type="button"
                  onClick={() => setIsCircuitCalendarOpen(true)}
                  className="wf-meta inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--bg-card)] px-3 py-1 font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent-soft)]"
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span>打开回廊日历</span>
                </button>
              </div>
            ) : (
              <div
                className={`space-y-2 transition-opacity ${
                  circuitAlert.enabled ? 'opacity-100' : 'opacity-60'
                }`}
              >
                {circuitAlert.watchedIncarnons.length > 0 && (
                  <div className="space-y-1">
                    <span className="wf-meta block font-semibold text-[var(--text-secondary)]">
                      钢铁灵化
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {circuitAlert.watchedIncarnons.map((key) => {
                        const displayName = getCircuitItemDisplayName(
                          'steel',
                          key,
                        )
                        const mastered = circuitTracker.isMastered('steel', key)
                        const ignored =
                          circuitAlert.ignoreMastered && mastered
                        return (
                          <span
                            key={`steel-${key}`}
                            title={
                              ignored ? `${displayName}（已毕业，自动忽略）` : displayName
                            }
                            className={`wf-chip gap-1 bg-[var(--bg-card)] pl-2 pr-1 text-[var(--text-primary)] ${
                              ignored ? 'opacity-55' : ''
                            }`}
                          >
                            <Star
                              size={11}
                              className="shrink-0 fill-current text-[var(--sem-amber)]"
                              aria-hidden="true"
                            />
                            <span>{displayName}</span>
                            <button
                              type="button"
                              onClick={() => toggleCircuitWatch('steel', key)}
                              aria-label={`移除关注 ${displayName}`}
                              className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}

                {circuitAlert.watchedWarframes.length > 0 && (
                  <div className="space-y-1">
                    <span className="wf-meta block font-semibold text-[var(--text-secondary)]">
                      普通战甲
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {circuitAlert.watchedWarframes.map((key) => {
                        const displayName = getCircuitItemDisplayName(
                          'normal',
                          key,
                        )
                        const mastered = circuitTracker.isMastered(
                          'normal',
                          key,
                        )
                        const ignored =
                          circuitAlert.ignoreMastered && mastered
                        return (
                          <span
                            key={`normal-${key}`}
                            title={
                              ignored ? `${displayName}（已毕业，自动忽略）` : displayName
                            }
                            className={`wf-chip gap-1 bg-[var(--bg-card)] pl-2 pr-1 text-[var(--text-primary)] ${
                              ignored ? 'opacity-55' : ''
                            }`}
                          >
                            <Star
                              size={11}
                              className="shrink-0 fill-current text-[var(--sem-amber)]"
                              aria-hidden="true"
                            />
                            <span>{displayName}</span>
                            <button
                              type="button"
                              onClick={() => toggleCircuitWatch('normal', key)}
                              aria-label={`移除关注 ${displayName}`}
                              className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <hr className="border-[var(--border-hairline)]" />

      {/* 4. 我的提醒列表 + 快捷添加 + 抽屉内嵌编辑表单 */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="wf-title-sub text-[var(--text-primary)]">
              我的提醒
            </h3>
            <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
              {enabledRulesCount}/{rules.length} 启用
            </span>
          </div>

          {editorState !== 'create' && (
            <button
              type="button"
              onClick={handleOpenCreateEditor}
              className="wf-body inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-4 py-2 font-semibold text-[var(--accent-on-solid)] shadow-2xs transition hover:bg-[var(--accent-solid-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              添加提醒
            </button>
          )}
        </div>

        {/* 快捷添加 */}
        <div className="rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
          <div className="wf-meta mb-2 flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>快捷添加</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALERT_QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                title={tpl.subtitle}
                onClick={() => handleQuickAddTemplate(tpl)}
                className="wf-body inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 font-semibold text-[var(--text-primary)] shadow-2xs transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
              >
                <Plus className="h-3 w-3 text-[var(--accent)]" />
                <span>{tpl.title}</span>
              </button>
            ))}
          </div>
        </div>

        {ruleActionFeedback && (
          <p
            role="status"
            className="wf-body inline-flex w-full items-center gap-1.5 rounded-[var(--radius-item)] border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 font-semibold text-[var(--status-success-text)]"
          >
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>{ruleActionFeedback}</span>
          </p>
        )}

        {/* 抽屉内嵌展开式表单锚点（新增或编辑时显示，M12.5 AutoHeight 平滑动态表单高度） */}
        <div ref={editorAnchorRef}>
          <AutoHeight enabled>
            {editorState !== null && (
              <AlertRuleEditor
                editingRule={editingRule}
                initialPreset={editorState === 'create' ? createPreset : null}
                existingCustomLabels={existingCustomLabels}
                starChart={starChart}
                isStarChartLoading={isStarChartLoading}
                starChartError={starChartError}
                onReloadStarChart={reloadStarChart}
                onSave={handleSaveEditorDraft}
                onSaveBatch={handleSaveBatchDrafts}
                onCancel={() => {
                  setEditorState(null)
                  setCreatePreset(null)
                }}
              />
            )}
          </AutoHeight>
        </div>

        {/* 规则卡片列表 */}
        {rules.length === 0 ? (
          <div className="rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/70 px-4 py-7 text-center">
            <p className="wf-body font-semibold text-[var(--text-primary)]">
              暂未添加任何提醒规则
            </p>
            <p className="wf-meta mt-1 text-[var(--text-secondary)]">
              点击上方「添加提醒」自由组合星球、节点与任务类型，或直接点选上方快捷添加一键开启
            </p>
          </div>
        ) : (
          <AnimatedList<AlertRule>
            items={rules}
            getItemKey={(rule) => rule.id}
            frame={false}
            unstyledItems
            displayScrollbar={false}
            animation="slide"
            stagger={0.03}
            fadeSize={28}
            maxHeight={380}
            radius={12}
            gap={8}
            selectOnHover
            clearOnLeave
            enableArrowNavigation={false}
            ariaLabel="已添加提醒规则列表"
            renderItem={(rule) => {
              const displayTitle = getRuleDisplayName(rule, starChart)
              const conditionTags = buildRuleConditionTags(rule, starChart)
              const isBeingEdited =
                editorState !== null &&
                editorState !== 'create' &&
                editorState.ruleId === rule.id

              return (
                <div
                  className={`rounded-[var(--radius-panel)] border px-3 py-2.5 transition-colors ${
                    isBeingEdited
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]'
                      : rule.enabled
                        ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-panel)]/55 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <CategoryBadge category={rule.category} />
                      <h4 className="wf-body min-w-0 break-words font-semibold text-[var(--text-primary)]">
                        {displayTitle}
                      </h4>
                    </div>

                    {/* 右侧操作区：独立启停开关 + 编辑 + 删除 */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <FlipSwitch
                        size="sm"
                        checked={rule.enabled}
                        onChange={(next) => setRuleEnabled(rule.id, next)}
                        ariaLabel={`切换规则「${displayTitle}」启用状态`}
                      />
                      <button
                        type="button"
                        onClick={() => handleOpenEditRule(rule.id)}
                        title="编辑"
                        aria-label={`编辑 ${displayTitle}`}
                        className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition ${
                          isBeingEdited
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <HoldButton
                        onConfirm={() => handleDeleteRule(rule)}
                        holdDurationMs={650}
                        tone="danger"
                        title="长按删除规则（防误触）"
                        ariaLabel={`长按删除 ${displayTitle}`}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:border-[var(--status-danger-border)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-text)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </HoldButton>
                    </div>
                  </div>

                  {(conditionTags.length > 0 || rule.soundPreset) && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {conditionTags.map((tag, idx) => (
                        <span
                          key={`${rule.id}-tag-${idx}`}
                          className="wf-chip bg-[var(--bg-card)] text-[var(--text-secondary)]"
                        >
                          {tag}
                        </span>
                      ))}
                      {rule.soundPreset && (
                        <span
                          title={`独立提示音：${SOUND_PRESET_NAME_MAP[rule.soundPreset] ?? rule.soundPreset}`}
                          className="wf-chip inline-flex items-center gap-1 bg-[var(--highlight-soft)] text-[var(--highlight-text)]"
                        >
                          <Music className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          <span>
                            {SOUND_PRESET_NAME_MAP[rule.soundPreset] ??
                              rule.soundPreset}
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )
            }}
          />
        )}
      </section>

      {(hasOpenedCircuitCalendar || isCircuitCalendarOpen) && (
        <Suspense fallback={null}>
          <LazyCircuitCalendarModal
            open={isCircuitCalendarOpen}
            onClose={() => setIsCircuitCalendarOpen(false)}
            initialTrack="steel"
            normalRotation={normalRotation}
            steelRotation={steelRotation}
            tracker={circuitTracker}
          />
        </Suspense>
      )}
    </div>
  )
}
