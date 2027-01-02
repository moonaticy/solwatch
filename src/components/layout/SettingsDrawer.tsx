import {
  Suspense,
  lazy,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  BellRing,
  Check,
  Database,
  Download,
  ExternalLink,
  Layers,
  LayoutGrid,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import {
  AnimatedDownloadIcon,
  AnimatedUploadIcon,
} from '../icons/AnimatedToolIcons'
import { HoldButton } from '../ui/HoldButton'
import {
  BUILTIN_SCENE_PRESETS,
  CARD_GROUPS,
  CARD_META_LIST,
  MAX_CUSTOM_SCENE_PRESETS,
  type BuiltInScenePresetId,
  type CardId,
  type CardMeta,
} from '../../store/defaultLayouts'
import {
  countActiveAlertEntries,
  useAlertStore,
  type SettingsDrawerTab,
} from '../../store/useAlertStore'
import { transitionThemeMode } from '../../hooks/useThemeEffect'
import { isTauriDesktop } from '../../services/api/httpClient'
import { useHotUpdateStore } from '../../store/useHotUpdateStore'
import { useLayoutStore, type ThemeMode } from '../../store/useLayoutStore'
import { formatBeijingMonthDay } from '../../utils/time'
import { CARD_TILE_ICONS } from '../icons/cardTileIcons'
import {
  CARD_MODULE_ICON_ID,
  resolveCustomGameIcon,
} from '../icons/iconRegistry'
import type { BackupTransferMode } from '../ui/BackupTransferModal'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { FlipSwitch } from '../ui/FlipSwitch'
import { useDialogFocusRestore } from '../ui/ModalShell'
import {
  RubberSegment,
  type RubberSegmentItem,
} from '../ui/RubberSegment'
import { AlertSettingsPanel } from './AlertSettingsPanel'
import { ThemePaletteSection } from './ThemePaletteSection'

const LazyBackupTransferModal = lazy(() =>
  import('../ui/BackupTransferModal').then((m) => ({
    default: m.BackupTransferModal,
  })),
)

export interface SettingsDrawerProps {
  nowMs: number
}

const THEME_SEGMENT_ITEMS: readonly RubberSegmentItem<ThemeMode>[] = [
  { value: 'light', label: '浅色', icon: <Sun className="h-3.5 w-3.5" /> },
  { value: 'dark', label: '深色', icon: <Moon className="h-3.5 w-3.5" /> },
  {
    value: 'system',
    label: '跟随系统',
    icon: <Monitor className="h-3.5 w-3.5" />,
  },
]

const BUILTIN_SCENE_SEGMENT_ITEMS: readonly RubberSegmentItem<BuiltInScenePresetId>[] =
  BUILTIN_SCENE_PRESETS.map((preset) => ({
    value: preset.id,
    label: preset.label,
  }))

const CARD_META_BY_ID: Record<CardId, CardMeta> = Object.fromEntries(
  CARD_META_LIST.map((card) => [card.id, card]),
) as Record<CardId, CardMeta>

export function SettingsDrawer({ nowMs }: SettingsDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const sheetAnimRef = useRef<Animation | null>(null)
  const headingId = useId()
  const { captureTrigger, restoreFocus } = useDialogFocusRestore(dialogRef)
  const layoutTabId = useId()
  const alertsTabId = useId()
  const [resetSuccessTip, setResetSuccessTip] = useState<boolean>(false)
  const [isAddingPreset, setIsAddingPreset] = useState<boolean>(false)
  const [presetNameDraft, setPresetNameDraft] = useState<string>('')
  const [overwrittenPresetId, setOverwrittenPresetId] = useState<string | null>(
    null,
  )
  const [backupHover, setBackupHover] = useState<'export' | 'import' | null>(null)
  const [backupModalOpen, setBackupModalOpen] = useState<boolean>(false)
  const [hasOpenedBackupModal, setHasOpenedBackupModal] =
    useState<boolean>(false)
  const [backupModalMode, setBackupModalMode] =
    useState<BackupTransferMode>('export')
  const [pendingPresetConfirm, setPendingPresetConfirm] = useState<{
    action: 'overwrite' | 'delete'
    presetId: string
    presetName: string
    anchorRect: DOMRect | null
  } | null>(null)
  const [isDrawerClosing, setIsDrawerClosing] = useState<boolean>(false)
  const [isPreviewingColor, setIsPreviewingColor] = useState<boolean>(false)
  const presetInputRef = useRef<HTMLInputElement | null>(null)

  const themeMode = useLayoutStore((s) => s.themeMode)

  const hideCardEditButtons = useLayoutStore((s) => s.hideCardEditButtons)
  const setHideCardEditButtons = useLayoutStore((s) => s.setHideCardEditButtons)
  const showLeftToc = useLayoutStore((s) => s.showLeftToc)
  const setShowLeftToc = useLayoutStore((s) => s.setShowLeftToc)
  const rowAlignMode = useLayoutStore((s) => s.rowAlignMode)
  const setRowAlignMode = useLayoutStore((s) => s.setRowAlignMode)
  const directOfficialSource = useLayoutStore((s) => s.directOfficialSource)
  const setDirectOfficialSource = useLayoutStore(
    (s) => s.setDirectOfficialSource,
  )
  const hotUpdateShellVersion = useHotUpdateStore((s) => s.shellVersion)
  const hotUpdateShellAvailable = useHotUpdateStore(
    (s) => s.shellUpdateAvailable,
  )
  const hotUpdateLatestShellVersion = useHotUpdateStore(
    (s) => s.latestShellVersion,
  )
  const hotUpdateShellDownloadUrl = useHotUpdateStore((s) => s.shellDownloadUrl)
  const hotUpdateActiveVersion = useHotUpdateStore((s) => s.activeVersion)
  const hotUpdatePendingVersion = useHotUpdateStore((s) => s.pendingVersion)
  const hotUpdateRolledBackFrom = useHotUpdateStore((s) => s.rolledBackFrom)
  const hotUpdatePhase = useHotUpdateStore((s) => s.phase)
  const hotUpdateMessage = useHotUpdateStore((s) => s.statusMessage)
  const hotUpdateApplying = useHotUpdateStore((s) => s.isApplying)
  const checkAndStageUpdate = useHotUpdateStore((s) => s.checkAndStageUpdate)
  const applyPendingAndReload = useHotUpdateStore(
    (s) => s.applyPendingAndReload,
  )
  const openShellDownloadUrl = useHotUpdateStore((s) => s.openShellDownloadUrl)
  const openShellReleaseUrl = useHotUpdateStore((s) => s.openShellReleaseUrl)
  const isDesktopApp = isTauriDesktop()

  const isEditMode = useLayoutStore((s) => s.isEditMode)
  const setEditMode = useLayoutStore((s) => s.setEditMode)

  const isSettingsOpen = useLayoutStore((s) => s.isSettingsOpen)
  const setSettingsOpen = useLayoutStore((s) => s.setSettingsOpen)

  const scenePresets = useLayoutStore((s) => s.scenePresets)
  const activeScenePresetId = useLayoutStore((s) => s.activeScenePresetId)
  const applyBuiltInScenePreset = useLayoutStore(
    (s) => s.applyBuiltInScenePreset,
  )
  const saveScenePreset = useLayoutStore((s) => s.saveScenePreset)
  const applyScenePreset = useLayoutStore((s) => s.applyScenePreset)
  const overwriteScenePreset = useLayoutStore((s) => s.overwriteScenePreset)
  const deleteScenePreset = useLayoutStore((s) => s.deleteScenePreset)

  const settingsTab = useAlertStore((s) => s.settingsTab)
  const setSettingsTab = useAlertStore((s) => s.setSettingsTab)
  const activeRuleCount = useAlertStore((s) => countActiveAlertEntries(s))
  const dndEnabled = useAlertStore((s) => s.quietConfig.dndEnabled)

  const cardVisibility = useLayoutStore((s) => s.cardVisibility)
  const toggleCardVisible = useLayoutStore((s) => s.toggleCardVisible)
  const showAllCards = useLayoutStore((s) => s.showAllCards)

  const resetLayoutToDefault = useLayoutStore((s) => s.resetLayoutToDefault)

  // 同步 useLayoutEffect + Web Animations API 驱动纯净贝塞尔缓入/缓出（首帧即在画外起点，绝无闪跳/回弹）
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    const sheet = sheetRef.current
    if (!dialog || !sheet) return

    if (sheetAnimRef.current) {
      sheetAnimRef.current.cancel()
      sheetAnimRef.current = null
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (isSettingsOpen) {
      setIsDrawerClosing(false)
      dialog.dataset.state = 'open'
      if (!dialog.open) {
        captureTrigger()
        dialog.showModal()
      }
      if (!reducedMotion && typeof sheet.animate === 'function') {
        const anim = sheet.animate(
          [
            { transform: 'translate3d(100%, 0, 0)' },
            { transform: 'translate3d(0, 0, 0)' },
          ],
          {
            duration: 280,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          },
        )
        sheetAnimRef.current = anim
        anim.onfinish = () => {
          if (sheetAnimRef.current === anim) {
            sheetAnimRef.current = null
          }
        }
      }
      return
    }

    if (dialog.open) {
      dialog.dataset.state = 'closing'
      if (reducedMotion || typeof sheet.animate !== 'function') {
        setIsDrawerClosing(false)
        dialog.close()
        restoreFocus()
        return
      }
      setIsDrawerClosing(true)
      const anim = sheet.animate(
        [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: 'translate3d(100%, 0, 0)' },
        ],
        {
          duration: 220,
          easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
          fill: 'forwards',
        },
      )
      sheetAnimRef.current = anim
      anim.onfinish = () => {
        if (sheetAnimRef.current === anim) {
          sheetAnimRef.current = null
        }
        if (dialog.open) {
          dialog.close()
        }
        anim.cancel()
        setIsDrawerClosing(false)
        restoreFocus()
      }
    } else {
      dialog.dataset.state = 'closing'
      setIsDrawerClosing(false)
    }
  }, [isSettingsOpen, captureTrigger, restoreFocus])

  useEffect(() => {
    return () => {
      if (sheetAnimRef.current) {
        sheetAnimRef.current.cancel()
        sheetAnimRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!resetSuccessTip) return
    const timer = window.setTimeout(() => {
      setResetSuccessTip(false)
    }, 2400)
    return () => window.clearTimeout(timer)
  }, [resetSuccessTip])

  useEffect(() => {
    if (!overwrittenPresetId) return
    const timer = window.setTimeout(() => {
      setOverwrittenPresetId(null)
    }, 1600)
    return () => window.clearTimeout(timer)
  }, [overwrittenPresetId])

  useEffect(() => {
    if (!isSettingsOpen) {
      setIsAddingPreset(false)
      setPresetNameDraft('')
      setBackupModalOpen(false)
      setPendingPresetConfirm(null)
      setIsPreviewingColor(false)
    }
  }, [isSettingsOpen])

  useEffect(() => {
    if (settingsTab !== 'layout') {
      setIsPreviewingColor(false)
    }
  }, [settingsTab])

  useEffect(() => {
    if (isAddingPreset) {
      presetInputRef.current?.focus()
    }
  }, [isAddingPreset])

  const visibleCardCount = CARD_META_LIST.filter(
    (c) => cardVisibility[c.id],
  ).length

  const drawerTabItems = useMemo<RubberSegmentItem<SettingsDrawerTab>[]>(
    () => [
      {
        value: 'layout',
        id: layoutTabId,
        label: '页面布局',
        icon: <SlidersHorizontal className="h-3.5 w-3.5" />,
        badge: `${visibleCardCount}/${CARD_META_LIST.length}`,
      },
      {
        value: 'alerts',
        id: alertsTabId,
        label: '提醒设置',
        icon: <BellRing className="h-3.5 w-3.5" />,
        badge: dndEnabled
          ? '勿扰'
          : activeRuleCount > 0
            ? `${activeRuleCount} 条开启`
            : undefined,
        badgeTone: dndEnabled ? 'amber' : 'accent',
      },
    ],
    [layoutTabId, alertsTabId, visibleCardCount, dndEnabled, activeRuleCount],
  )

  const handleResetDefault = () => {
    resetLayoutToDefault()
    setResetSuccessTip(true)
  }

  const isPresetLimitReached = scenePresets.length >= MAX_CUSTOM_SCENE_PRESETS

  const handleSaveCustomPreset = () => {
    if (isPresetLimitReached) return
    const created = saveScenePreset(presetNameDraft)
    if (created) {
      setPresetNameDraft('')
      setIsAddingPreset(false)
    }
  }

  const handleConfirmPresetAction = () => {
    if (!pendingPresetConfirm) return
    if (pendingPresetConfirm.action === 'overwrite') {
      overwriteScenePreset(pendingPresetConfirm.presetId)
      setOverwrittenPresetId(pendingPresetConfirm.presetId)
    } else {
      deleteScenePreset(pendingPresetConfirm.presetId)
    }
    setPendingPresetConfirm(null)
  }

  const handleToggleLayoutEditFromDrawer = () => {
    if (isEditMode) {
      setEditMode(false)
    } else {
      setEditMode(true)
      setSettingsOpen(false)
    }
  }

  const openBackupModal = (targetMode: BackupTransferMode) => {
    setBackupModalMode(targetMode)
    setHasOpenedBackupModal(true)
    setBackupModalOpen(true)
  }

  const activeBuiltInPresetId: BuiltInScenePresetId | null = useMemo(
    () =>
      BUILTIN_SCENE_PRESETS.some((p) => p.id === activeScenePresetId)
        ? (activeScenePresetId as BuiltInScenePresetId)
        : null,
    [activeScenePresetId],
  )

  // 仅在抽屉打开或退场动画期间挂载内部重面板，完全关闭后自动卸载，避免后台每秒随倒计时无效重渲染
  const shouldMountDrawerContent = isSettingsOpen || isDrawerClosing

  return (
    <>
      <dialog
      ref={dialogRef}
      id="wf-settings-drawer"
      aria-labelledby={headingId}
      data-backdrop-clear={isPreviewingColor ? 'true' : undefined}
      className="wf-settings-dialog"
      onCancel={(event) => {
        event.preventDefault()
        setSettingsOpen(false)
      }}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = ''
        }
        setIsDrawerClosing(false)
        setSettingsOpen(false)
        restoreFocus()
      }}
    >
      {/* 点击左侧半透明空白区域即可轻点收起抽屉（Light Dismiss） */}
      <div
        className="flex h-full w-full justify-end"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setSettingsOpen(false)
          }
        }}
      >
        <div
          ref={sheetRef}
          className="wf-settings-sheet flex h-full w-full max-w-none flex-col overflow-hidden border-l-0 border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[var(--shadow-elevated)] sm:max-w-lg sm:rounded-l-[var(--radius-modal)] sm:border-l"
        >
          {/* 抽屉头部 */}
          <div className="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 pb-3 pt-4 sm:px-5">
            <div className="flex items-center justify-between gap-3 pb-3">
              <h2
                id={headingId}
                className="wf-title-card text-[var(--text-primary)]"
              >
                设置
              </h2>
              <button
                ref={closeBtnRef}
                type="button"
                data-dialog-close=""
                onClick={() => setSettingsOpen(false)}
                aria-label="关闭设置抽屉"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* 双标签页切换：页面布局 / 提醒设置（RubberSegment 弹性拖拽胶囊切换） */}
            <RubberSegment<SettingsDrawerTab>
              items={drawerTabItems}
              value={settingsTab}
              onChange={(nextTab) => setSettingsTab(nextTab)}
              asTabs
              fullWidth
              equalSlots
              radius={999}
              inset={3}
              size="md"
              aria-label="面板设置分区"
              className="[--rs-h:38px]"
            />
          </div>

          {/* 抽屉滚动内容区 */}
          <div className="wf-scroll-area flex-1 overflow-y-auto px-4 py-5 sm:px-5">
            {settingsTab === 'layout' ? (
              <div
                role="tabpanel"
                aria-labelledby={layoutTabId}
                className="space-y-5"
              >
                {/* 外观三态分段切换条（浅色 / 深色 / 跟随系统） */}
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Sun className="h-4 w-4 text-[var(--accent)]" />
                    <h3 className="wf-title-sub text-[var(--text-primary)]">
                      外观模式
                    </h3>
                  </div>

                  <RubberSegment<ThemeMode>
                    items={THEME_SEGMENT_ITEMS}
                    value={themeMode}
                    onChange={(nextMode) => {
                      setIsPreviewingColor(true)
                      const headerToggleBtn =
                        typeof document !== 'undefined'
                          ? document.querySelector<HTMLElement>(
                              '[data-theme-toggle-btn="true"]',
                            )
                          : null
                      transitionThemeMode(nextMode, headerToggleBtn)
                    }}
                    fullWidth
                    equalSlots
                    radius={999}
                    inset={3}
                    size="md"
                    aria-label="外观模式"
                    className="[--rs-h:38px]"
                  />
                </section>

                {/* 多套 2+1 主题配色选择与内联编辑器 */}
                {shouldMountDrawerContent && (
                  <ThemePaletteSection
                    isDrawerOpen={isSettingsOpen}
                    onColorInteract={() => setIsPreviewingColor(true)}
                  />
                )}

                {/* 界面开关：同行对齐、左侧目录栏 & 隐藏卡片编辑按钮 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <span className="wf-body block font-semibold text-[var(--text-primary)]">
                        同行对齐
                      </span>
                      <span className="wf-meta block text-[var(--text-secondary)]">
                        {rowAlignMode
                          ? '默认按内容自动贴合，也可拖底边同步调整整行高度'
                          : '自由拼图模式：编辑态开放 5 向 4px 精细调高'}
                      </span>
                    </div>
                    <FlipSwitch
                      size="md"
                      checked={rowAlignMode}
                      onChange={setRowAlignMode}
                      ariaLabel="同行对齐"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5">
                    <span className="wf-body font-semibold text-[var(--text-primary)]">
                      左侧目录栏
                    </span>
                    <FlipSwitch
                      size="md"
                      checked={showLeftToc}
                      onChange={setShowLeftToc}
                      ariaLabel="左侧目录栏"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5">
                    <span className="wf-body font-semibold text-[var(--text-primary)]">
                      隐藏卡片编辑按钮
                    </span>
                    <FlipSwitch
                      size="md"
                      checked={hideCardEditButtons}
                      onChange={setHideCardEditButtons}
                      ariaLabel="隐藏卡片编辑按钮"
                    />
                  </div>
                </div>

                <hr className="border-[var(--border-hairline)]" />

                {/* 场景预设（3 套内置 + 最多 5 套自定义快照） */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <LayoutGrid className="h-4 w-4 text-[var(--accent)]" />
                      <h3 className="wf-title-sub text-[var(--text-primary)]">
                        场景预设
                      </h3>
                      {scenePresets.length > 0 && (
                        <span className="wf-badge bg-[var(--bg-panel)] text-[var(--text-secondary)] tabular-nums">
                          {scenePresets.length}/{MAX_CUSTOM_SCENE_PRESETS}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 上排：3 枚内置场景一键切换胶囊（与顶栏 页面布局/提醒设置 同款 RubberSegment 弹性胶囊动画） */}
                  <RubberSegment<BuiltInScenePresetId>
                    items={BUILTIN_SCENE_SEGMENT_ITEMS}
                    value={activeBuiltInPresetId}
                    onChange={(nextId) => applyBuiltInScenePreset(nextId)}
                    fullWidth
                    equalSlots
                    radius={999}
                    inset={3}
                    size="md"
                    aria-label="内置场景预设"
                    className="[--rs-h:38px]"
                  />

                  {/* 下排：已保存的自定义快照列表 + 存为预设行内触发 */}
                  <div className="space-y-2 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5">
                    {scenePresets.length > 0 && (
                      <div className="space-y-1.5">
                        {scenePresets.map((preset) => {
                          const active = activeScenePresetId === preset.id
                          const justOverwritten =
                            overwrittenPresetId === preset.id
                          return (
                            <div
                              key={preset.id}
                              data-preset-row
                              className={`flex items-center gap-1.5 rounded-[var(--radius-item)] border px-2.5 py-1.5 transition ${
                                active
                                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => applyScenePreset(preset.id)}
                                className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 text-left"
                              >
                                <span
                                  className={`wf-body truncate ${
                                    active
                                      ? 'font-semibold text-[var(--accent-text)]'
                                      : 'font-normal text-[var(--text-primary)]'
                                  }`}
                                >
                                  {preset.name}
                                </span>
                                <span className="wf-meta shrink-0 text-[var(--text-muted)] tabular-nums">
                                  {formatBeijingMonthDay(preset.updatedAtMs)}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  const rowEl =
                                    e.currentTarget.closest<HTMLElement>(
                                      '[data-preset-row]',
                                    )
                                  setPendingPresetConfirm({
                                    action: 'overwrite',
                                    presetId: preset.id,
                                    presetName: preset.name,
                                    anchorRect: (
                                      rowEl ?? e.currentTarget
                                    ).getBoundingClientRect(),
                                  })
                                }}
                                title="用当前布局覆盖此预设"
                                className={`wf-meta shrink-0 cursor-pointer rounded-full px-2 py-0.5 font-semibold transition ${
                                  justOverwritten
                                    ? 'bg-[var(--status-success-bg)] text-[var(--status-success-text)]'
                                    : 'bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {justOverwritten ? '已更新' : '覆盖'}
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  const rowEl =
                                    e.currentTarget.closest<HTMLElement>(
                                      '[data-preset-row]',
                                    )
                                  setPendingPresetConfirm({
                                    action: 'delete',
                                    presetId: preset.id,
                                    presetName: preset.name,
                                    anchorRect: (
                                      rowEl ?? e.currentTarget
                                    ).getBoundingClientRect(),
                                  })
                                }}
                                aria-label={`删除场景预设 ${preset.name}`}
                                title="删除预设"
                                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger-text)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {isAddingPreset ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          ref={presetInputRef}
                          type="text"
                          maxLength={24}
                          value={presetNameDraft}
                          onChange={(e) => setPresetNameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleSaveCustomPreset()
                            } else if (e.key === 'Escape') {
                              e.preventDefault()
                              e.stopPropagation()
                              setIsAddingPreset(false)
                              setPresetNameDraft('')
                            }
                          }}
                          placeholder={`自定义场景 ${scenePresets.length + 1}`}
                          aria-label="自定义场景预设名称"
                          className="wf-body h-8 min-w-0 flex-1 rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-[var(--text-primary)] outline-none transition placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-ring)]"
                        />
                        <button
                          type="button"
                          onClick={handleSaveCustomPreset}
                          className="wf-meta inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-item)] bg-[var(--accent-solid)] px-3 font-semibold text-[var(--accent-on-solid)] transition hover:bg-[var(--accent-solid-hover)]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>保存</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingPreset(false)
                            setPresetNameDraft('')
                          }}
                          aria-label="取消新建预设"
                          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isPresetLimitReached}
                        onClick={() => {
                          setPresetNameDraft('')
                          setIsAddingPreset(true)
                        }}
                        className="wf-body flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-item)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-1.5 font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-[var(--border-strong)] disabled:hover:text-[var(--text-secondary)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>
                          {isPresetLimitReached
                            ? `已达上限 ${MAX_CUSTOM_SCENE_PRESETS}/${MAX_CUSTOM_SCENE_PRESETS}`
                            : '存为预设'}
                        </span>
                      </button>
                    )}
                  </div>
                </section>

                <hr className="border-[var(--border-hairline)]" />

                {/* 模块开关分组展示（实时信息 6 / 长期信息 7，共 13 卡） */}
                <section className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[var(--accent)]" />
                      <h3 className="wf-title-sub text-[var(--text-primary)]">
                        模块开关
                      </h3>
                      <span className="wf-badge bg-[var(--bg-panel)] text-[var(--text-secondary)] tabular-nums">
                        {visibleCardCount}/{CARD_META_LIST.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {visibleCardCount < CARD_META_LIST.length && (
                        <button
                          type="button"
                          onClick={() => showAllCards()}
                          className="wf-body cursor-pointer font-semibold text-[var(--accent-text)] hover:underline"
                        >
                          全部显示
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleLayoutEditFromDrawer}
                        aria-pressed={isEditMode}
                        className={`hidden h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold transition md:inline-flex ${
                          isEditMode
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] hover:bg-[var(--accent-soft-hover)]'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-primary)] hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]'
                        }`}
                      >
                        {isEditMode ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>完成编辑</span>
                          </>
                        ) : (
                          <>
                            <LayoutGrid className="h-3.5 w-3.5" />
                            <span>编辑布局</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {CARD_GROUPS.map((group) => (
                      <div key={group.id} className="space-y-2">
                        <h4 className="wf-meta font-semibold tracking-wide text-[var(--text-secondary)]">
                          {group.label}
                        </h4>
                        <div className="grid grid-cols-2 gap-2.5">
                          {group.cardIds.map((cardId) => {
                            const card = CARD_META_BY_ID[cardId]
                            const enabled = cardVisibility[card.id]
                            const hasCustomIcon = Boolean(
                              resolveCustomGameIcon(
                                CARD_MODULE_ICON_ID[card.id],
                              ),
                            )

                            return (
                              <button
                                key={card.id}
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                aria-label={`切换${card.title}显示状态`}
                                onClick={() => toggleCardVisible(card.id)}
                                className={`flex cursor-pointer flex-col justify-between rounded-[var(--radius-panel)] border p-3 text-left transition-colors ${
                                  enabled
                                    ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-panel-hover)]'
                                    : 'border-[var(--border-hairline)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
                                }`}
                              >
                                <div className="flex w-full items-center justify-between gap-2">
                                  <span
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                                      hasCustomIcon
                                        ? enabled
                                          ? 'bg-[var(--bg-card)] ring-1 ring-[var(--border-subtle)]'
                                          : 'bg-[var(--bg-panel)] opacity-65 ring-1 ring-[var(--border-hairline)]'
                                        : enabled
                                          ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)] shadow-2xs'
                                          : 'bg-[var(--bg-panel)] text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {CARD_TILE_ICONS[card.id]}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className={`h-2 w-2 shrink-0 rounded-full transition ${
                                      enabled
                                        ? 'bg-[var(--accent)] ring-3 ring-[var(--accent-soft-hover)]'
                                        : 'bg-[var(--border-strong)]'
                                    }`}
                                  />
                                </div>

                                <span
                                  className={`wf-body mt-2.5 block ${
                                    enabled
                                      ? 'font-semibold text-[var(--text-primary)]'
                                      : 'font-normal text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {card.title}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <hr className="border-[var(--border-hairline)]" />

                {/* 数据备份分组：分项 JSON 导出 / 导入恢复 */}
                <section className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-[var(--accent)]" />
                    <h3 className="wf-title-sub text-[var(--text-primary)]">
                      数据备份
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => openBackupModal('export')}
                      onMouseEnter={() => setBackupHover('export')}
                      onMouseLeave={() => setBackupHover((cur) => (cur === 'export' ? null : cur))}
                      className="wf-body flex cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2.5 font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                    >
                      <AnimatedDownloadIcon
                        size={14}
                        strokeWidth={1.75}
                        active={backupHover === 'export'}
                      />
                      <span>导出备份</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openBackupModal('import')}
                      onMouseEnter={() => setBackupHover('import')}
                      onMouseLeave={() => setBackupHover((cur) => (cur === 'import' ? null : cur))}
                      className="wf-body flex cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2.5 font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)]"
                    >
                      <AnimatedUploadIcon
                        size={14}
                        strokeWidth={1.75}
                        active={backupHover === 'import'}
                      />
                      <span>导入恢复</span>
                    </button>
                  </div>
                </section>

                {isDesktopApp && (
                  <>
                    <hr className="border-[var(--border-hairline)]" />

                    <div className="space-y-2.5">
                      <div
                        title="如果加载不出可以尝试切换"
                        className="flex items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5"
                      >
                        <span className="wf-body font-semibold text-[var(--text-primary)]">
                          直连官方源
                        </span>
                        <FlipSwitch
                          size="md"
                          checked={directOfficialSource}
                          onChange={setDirectOfficialSource}
                          title="如果加载不出可以尝试切换"
                          ariaLabel="直连官方源"
                        />
                      </div>

                      <div className="space-y-2.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="wf-meta text-[var(--text-secondary)]">
                                外壳版本
                              </span>
                              <span className="wf-meta font-semibold text-[var(--text-primary)] tabular-nums">
                                {hotUpdateShellVersion
                                  ? `v${hotUpdateShellVersion}`
                                  : '读取中…'}
                              </span>
                              {hotUpdateShellAvailable &&
                                hotUpdateLatestShellVersion && (
                                  <span className="wf-meta rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent-text)] tabular-nums">
                                    新版 v{hotUpdateLatestShellVersion}
                                  </span>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="wf-meta text-[var(--text-secondary)]">
                                前端版本
                              </span>
                              <span className="wf-meta truncate font-semibold text-[var(--text-primary)] tabular-nums">
                                {hotUpdateActiveVersion ?? '内置资源'}
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {hotUpdatePendingVersion && (
                              <button
                                type="button"
                                disabled={hotUpdateApplying}
                                onClick={() => void applyPendingAndReload()}
                                className="wf-meta inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-3 font-semibold text-[var(--accent-on-solid)] transition-colors duration-150 hover:bg-[var(--accent-solid-hover)] disabled:cursor-wait disabled:opacity-70"
                              >
                                <RefreshCw
                                  strokeWidth={1.75}
                                  className={`h-3.5 w-3.5 ${
                                    hotUpdateApplying
                                      ? 'motion-safe:animate-spin'
                                      : ''
                                  }`}
                                />
                                <span>刷新生效</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={
                                hotUpdatePhase === 'checking' ||
                                hotUpdatePhase === 'downloading'
                              }
                              onClick={() =>
                                void checkAndStageUpdate({ silent: false })
                              }
                              className="wf-meta inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:text-[var(--accent-text)] disabled:cursor-wait disabled:opacity-65"
                            >
                              <RefreshCw
                                strokeWidth={1.75}
                                className={`h-3.5 w-3.5 ${
                                  hotUpdatePhase === 'checking' ||
                                  hotUpdatePhase === 'downloading'
                                    ? 'motion-safe:animate-spin text-[var(--accent)]'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              />
                              <span>
                                {hotUpdatePhase === 'checking'
                                  ? '检查中…'
                                  : hotUpdatePhase === 'downloading'
                                    ? '下载中…'
                                    : '检查更新'}
                              </span>
                            </button>
                          </div>
                        </div>

                        {hotUpdateShellAvailable &&
                          hotUpdateLatestShellVersion &&
                          hotUpdateShellDownloadUrl && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2">
                              <span className="wf-meta min-w-0 font-semibold text-[var(--text-primary)]">
                                发现重大更新{' '}
                                <span className="text-[var(--accent-text)] tabular-nums">
                                  v{hotUpdateLatestShellVersion}
                                </span>
                                ，点击下载新版本。
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void openShellReleaseUrl()}
                                  className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--accent-text)] transition-colors duration-150 hover:bg-[var(--bg-panel)]"
                                >
                                  <ExternalLink
                                    strokeWidth={1.75}
                                    className="h-3 w-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>查看更新内容</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void openShellDownloadUrl()}
                                  className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-solid)] px-2.5 font-semibold text-[var(--accent-on-solid)] transition-colors duration-150 hover:bg-[var(--accent-solid-hover)]"
                                >
                                  <Download
                                    strokeWidth={1.75}
                                    className="h-3 w-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>下载新版本</span>
                                </button>
                              </div>
                            </div>
                          )}

                        {(hotUpdateMessage || hotUpdateRolledBackFrom) && (
                          <p
                            className={`wf-meta ${
                              hotUpdatePhase === 'error'
                                ? 'text-[var(--status-danger-text)]'
                                : hotUpdatePhase === 'shell_outdated'
                                  ? 'text-[var(--status-warning-text)]'
                                  : hotUpdatePhase === 'ready' ||
                                      hotUpdatePhase === 'up_to_date'
                                    ? 'text-[var(--status-success-text)]'
                                    : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {hotUpdateMessage ??
                              (hotUpdateRolledBackFrom
                                ? `已从异常版本 ${hotUpdateRolledBackFrom} 自动回滚`
                                : '')}
                          </p>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div role="tabpanel" aria-labelledby={alertsTabId}>
                {shouldMountDrawerContent && (
                  <AlertSettingsPanel nowMs={nowMs} isOpen={isSettingsOpen} />
                )}
              </div>
            )}
          </div>

          {/* 抽屉底部：仅在「页面布局」标签页展示恢复默认操作 */}
          {settingsTab === 'layout' && (
            <div className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)]/65 px-4 py-3.5 sm:px-5">
              <div className="flex flex-col gap-1.5">
                <HoldButton
                  onConfirm={handleResetDefault}
                  holdDurationMs={660}
                  tone="danger"
                  title="长按以将所有卡片坐标、尺寸和显隐恢复为初始推荐布局"
                  ariaLabel="长按恢复默认布局"
                  className="wf-body flex w-full cursor-pointer items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-2.5 font-semibold text-[var(--text-primary)] shadow-2xs transition-colors hover:border-[var(--status-danger-border)] hover:text-[var(--status-danger-text)]"
                >
                  {({ isHolding }) => (
                    <>
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                      <span>{isHolding ? '继续按住以确认恢复...' : '长按恢复默认布局'}</span>
                    </>
                  )}
                </HoldButton>
                {resetSuccessTip && (
                  <p className="wf-meta text-center">
                    <span className="inline-flex items-center gap-1 text-[var(--status-success-text)]">
                      <Check className="h-3.5 w-3.5" />
                      已将所有卡片坐标、尺寸和显隐恢复为初始推荐布局
                    </span>
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>

      {(hasOpenedBackupModal || backupModalOpen) &&
        (shouldMountDrawerContent || backupModalOpen) && (
          <Suspense fallback={null}>
            <LazyBackupTransferModal
              open={backupModalOpen}
              initialMode={backupModalMode}
              onClose={() => setBackupModalOpen(false)}
            />
          </Suspense>
        )}

      <ConfirmDialog
        open={pendingPresetConfirm !== null}
        title={
          pendingPresetConfirm?.action === 'overwrite'
            ? '覆盖场景预设'
            : '删除场景预设'
        }
        message={
          pendingPresetConfirm?.action === 'overwrite'
            ? `确定用当前布局与模块显隐覆盖「${pendingPresetConfirm.presetName}」吗？`
            : `确定删除场景预设「${pendingPresetConfirm?.presetName ?? ''}」吗？此操作无法撤销。`
        }
        confirmLabel={
          pendingPresetConfirm?.action === 'overwrite'
            ? '确认覆盖'
            : '确认删除'
        }
        anchorRect={pendingPresetConfirm?.anchorRect ?? null}
        onConfirm={handleConfirmPresetAction}
        onCancel={() => setPendingPresetConfirm(null)}
      />
    </>
  )
}
