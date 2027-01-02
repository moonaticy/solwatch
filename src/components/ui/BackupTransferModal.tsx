import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from 'react'
import {
  AlertCircle,
  BellRing,
  Check,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  LayoutGrid,
  Palette,
  RefreshCw,
  Swords,
  Upload,
} from 'lucide-react'
import {
  useCircuitTracker,
  type CircuitMasteredImportMode,
} from '../../hooks/useCircuitTracker'
import {
  useVendorMaxedTracker,
  type VendorMaxedImportMode,
} from '../../hooks/useVendorMaxedTracker'
import { LAYOUT_SCHEMA_VERSION } from '../../store/defaultLayouts'
import {
  ALERT_STORAGE_VERSION,
  useAlertStore,
} from '../../store/useAlertStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  ALL_BACKUP_SECTIONS,
  BACKUP_SECTION_LABELS,
  MAX_BACKUP_FILE_BYTES,
  applyBackupSections,
  buildBackupPayload,
  exportBackupToFile,
  getCurrentBackupStats,
  parseBackupFile,
  type ApplyBackupResult,
  type BackupSectionKey,
  type BackupSummaryMap,
  type ParsedBackupData,
} from '../../utils/backupTransfer'
import {
  ElasticCheckboxIndicator,
  triggerElasticRowNudge,
} from '../cards/CardEditControls'
import { CircuitIcon } from '../icons/EndgameIcons'
import {
  AnimatedCopyIcon,
  AnimatedDownloadIcon,
  AnimatedUploadIcon,
} from '../icons/AnimatedToolIcons'
import { ModalShell } from './ModalShell'
import { RubberSegment, type RubberSegmentItem } from './RubberSegment'

export type BackupTransferMode = 'export' | 'import'

const BACKUP_MODE_ITEMS: readonly RubberSegmentItem<BackupTransferMode>[] = [
  {
    value: 'export',
    label: '导出备份',
    icon: <Download className="h-3.5 w-3.5" />,
  },
  {
    value: 'import',
    label: '导入恢复',
    icon: <Upload className="h-3.5 w-3.5" />,
  },
]

export interface BackupTransferModalProps {
  open: boolean
  initialMode: BackupTransferMode
  onClose: () => void
}

const SECTION_ICONS: Record<BackupSectionKey, ReactNode> = {
  layout: <LayoutGrid className="h-4 w-4" />,
  theme: <Palette className="h-4 w-4" />,
  alerts: <BellRing className="h-4 w-4" />,
  circuitMastered: <CircuitIcon className="h-4 w-4" />,
  vendorMaxed: <Swords className="h-4 w-4" />,
}

function renderSectionBadges(
  key: BackupSectionKey,
  summaries: BackupSummaryMap,
): ReactNode {
  if (key === 'layout' && summaries.layout) {
    const info = summaries.layout
    return (
      <>
        <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
          布局 v{info.schemaVersion}
        </span>
        {info.needsMigration && (
          <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
            无损升 v{LAYOUT_SCHEMA_VERSION}
          </span>
        )}
        {info.hiddenCount > 0 && (
          <span className="wf-meta-tag">隐藏 {info.hiddenCount} 项</span>
        )}
        {info.scenePresetCount > 0 && (
          <span className="wf-meta-tag">预设 {info.scenePresetCount} 套</span>
        )}
      </>
    )
  }

  if (key === 'theme' && summaries.theme) {
    const info = summaries.theme
    return (
      <>
        <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)]">
          {info.themeModeLabel}
        </span>
        <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)]">
          {info.paletteName}
        </span>
        <span className="wf-meta-tag">
          自定义配色 {info.customPaletteCount} 套
        </span>
      </>
    )
  }

  if (key === 'alerts' && summaries.alerts) {
    const info = summaries.alerts
    return (
      <>
        <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
          提醒规则 {info.ruleCount} 条
        </span>
        {info.needsMigration && (
          <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
            无损升 v{ALERT_STORAGE_VERSION}
          </span>
        )}
        {info.baroAlertEnabled && (
          <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
            虚空商人
          </span>
        )}
        {info.circuitWatchCount > 0 && (
          <span className="wf-badge bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] tabular-nums">
            回廊关注 {info.circuitWatchCount} 项
          </span>
        )}
        {info.hasDnd && (
          <span className="wf-badge bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]">
            免打扰
          </span>
        )}
        {info.hasQuietHours && (
          <span className="wf-meta-tag">定时勿扰</span>
        )}
        {info.hasCustomAudio && (
          <span className="wf-meta-tag">自定义提示音</span>
        )}
      </>
    )
  }

  if (key === 'circuitMastered' && summaries.circuitMastered) {
    const info = summaries.circuitMastered
    return (
      <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
        战甲 {info.warframeCount}/{info.warframeTotal} · 灵化{' '}
        {info.incarnonCount}/{info.incarnonTotal}
      </span>
    )
  }

  if (key === 'vendorMaxed' && summaries.vendorMaxed) {
    const info = summaries.vendorMaxed
    return (
      <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
        信条 {info.tenetCount}/{info.tenetTotal} · 终幕 {info.codaCount}/
        {info.codaTotal}
      </span>
    )
  }

  return null
}

/**
 * M7.8 分项 JSON 配置备份与恢复原生居中模态框（.wf-center-dialog）：
 * - 原生 showModal() + closedby="any" + Safari 点击外部兜底 + Escape 独立关闭；
 * - 纯色不透明 bg-[var(--bg-card)]、严格 5 档同心圆角与 3 阶边框减法；
 * - 支持 4 分项自由勾选导出、拖拽/选择 JSON 预检解析、回廊图鉴合并/覆盖及 0ms 热应用。
 */
export function BackupTransferModal({
  open,
  initialMode,
  onClose,
}: BackupTransferModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map())

  const [mode, setMode] = useState<BackupTransferMode>(initialMode)

  // 导出态
  const [exportSelected, setExportSelected] = useState<BackupSectionKey[]>([
    ...ALL_BACKUP_SECTIONS,
  ])
  const [isExporting, setIsExporting] = useState(false)
  const [exportSuccessName, setExportSuccessName] = useState<string | null>(
    null,
  )
  const [isCopyingJson, setIsCopyingJson] = useState<boolean>(false)
  const [copiedJson, setCopiedJson] = useState<boolean>(false)
  const [hoveredFooterAction, setHoveredFooterAction] = useState<
    'copy' | 'download' | 'upload' | null
  >(null)
  const copyJsonTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyJsonTimerRef.current !== null) {
        window.clearTimeout(copyJsonTimerRef.current)
      }
    }
  }, [])

  // 导入态
  const [isDragging, setIsDragging] = useState(false)
  const [fileName, setFileName] = useState<string | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [parsedBackup, setParsedBackup] = useState<ParsedBackupData | null>(
    null,
  )
  const [importSelected, setImportSelected] = useState<BackupSectionKey[]>([])
  const [circuitMode, setCircuitMode] =
    useState<CircuitMasteredImportMode>('merge')
  const [vendorMaxedMode, setVendorMaxedMode] =
    useState<VendorMaxedImportMode>('merge')
  const [isApplying, setIsApplying] = useState(false)
  const [applyResult, setApplyResult] = useState<ApplyBackupResult | null>(null)

  // 订阅实时变化以刷新导出态微标
  const layoutVersion = useLayoutStore((s) => s.layoutSchemaVersion)
  const cardVisibility = useLayoutStore((s) => s.cardVisibility)
  const scenePresetsLen = useLayoutStore((s) => s.scenePresets.length)
  const themeMode = useLayoutStore((s) => s.themeMode)
  const activePaletteId = useLayoutStore((s) => s.activePaletteId)
  const customPalettesLen = useLayoutStore((s) => s.customPalettes.length)
  const alertRulesLen = useAlertStore((s) => s.rules.length)
  const alertBaro = useAlertStore((s) => s.baroAlert)
  const alertCircuit = useAlertStore((s) => s.circuitAlert)
  const alertQuiet = useAlertStore((s) => s.quietConfig)
  const alertAudioMeta = useAlertStore((s) => s.customAudioMeta)
  const circuitTracker = useCircuitTracker()
  const vendorMaxedTracker = useVendorMaxedTracker()

  const currentStats = useMemo(() => {
    void layoutVersion
    void cardVisibility
    void scenePresetsLen
    void themeMode
    void activePaletteId
    void customPalettesLen
    void alertRulesLen
    void alertBaro
    void alertCircuit
    void alertQuiet
    void alertAudioMeta
    void circuitTracker.masteredWarframes.size
    void circuitTracker.masteredIncarnons.size
    void vendorMaxedTracker.maxedTenet.size
    void vendorMaxedTracker.maxedCoda.size
    return getCurrentBackupStats()
  }, [
    layoutVersion,
    cardVisibility,
    scenePresetsLen,
    themeMode,
    activePaletteId,
    customPalettesLen,
    alertRulesLen,
    alertBaro,
    alertCircuit,
    alertQuiet,
    alertAudioMeta,
    circuitTracker.masteredWarframes.size,
    circuitTracker.masteredIncarnons.size,
    vendorMaxedTracker.maxedTenet.size,
    vendorMaxedTracker.maxedCoda.size,
  ])

  useEffect(() => {
    if (open) {
      setMode(initialMode)
      setExportSelected([...ALL_BACKUP_SECTIONS])
      setExportSuccessName(null)
      setIsDragging(false)
      setFileName(null)
      setParseError(null)
      setParsedBackup(null)
      setImportSelected([])
      setCircuitMode('merge')
      setVendorMaxedMode('merge')
      setApplyResult(null)
    }
  }, [open, initialMode])

  useEffect(() => {
    if (!exportSuccessName) return
    const timer = window.setTimeout(() => setExportSuccessName(null), 2400)
    return () => window.clearTimeout(timer)
  }, [exportSuccessName])

  const resetImportState = () => {
    setFileName(null)
    setParseError(null)
    setParsedBackup(null)
    setImportSelected([])
    setCircuitMode('merge')
    setVendorMaxedMode('merge')
    setApplyResult(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const toggleExportSection = (key: BackupSectionKey) => {
    setExportSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )
    triggerElasticRowNudge(rowRefs.current.get(`export:${key}`) ?? null)
  }

  const toggleImportSection = (key: BackupSectionKey) => {
    setImportSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )
    triggerElasticRowNudge(rowRefs.current.get(`import:${key}`) ?? null)
  }

  const handleToggleAllExport = () => {
    if (exportSelected.length === ALL_BACKUP_SECTIONS.length) {
      setExportSelected([])
    } else {
      setExportSelected([...ALL_BACKUP_SECTIONS])
    }
  }

  const handleToggleAllImport = () => {
    if (!parsedBackup) return
    if (importSelected.length === parsedBackup.availableSections.length) {
      setImportSelected([])
    } else {
      setImportSelected([...parsedBackup.availableSections])
    }
  }

  const handleExportDownload = async () => {
    if (exportSelected.length === 0 || isExporting) return
    setIsExporting(true)
    try {
      const { fileName: downloadedName } =
        await exportBackupToFile(exportSelected)
      setExportSuccessName(downloadedName)
    } finally {
      setIsExporting(false)
    }
  }

  const handleCopyJson = async () => {
    if (exportSelected.length === 0 || isCopyingJson) return
    setIsCopyingJson(true)
    try {
      const payload = await buildBackupPayload(exportSelected)
      const jsonText = JSON.stringify(payload, null, 2)
      let ok = false
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        try {
          await navigator.clipboard.writeText(jsonText)
          ok = true
        } catch {
          ok = false
        }
      }
      if (!ok && typeof document !== 'undefined') {
        const ta = document.createElement('textarea')
        ta.value = jsonText
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        try {
          ok = document.execCommand('copy')
        } catch {
          ok = false
        } finally {
          document.body.removeChild(ta)
        }
      }
      if (ok) {
        setCopiedJson(true)
        if (copyJsonTimerRef.current !== null) {
          window.clearTimeout(copyJsonTimerRef.current)
        }
        copyJsonTimerRef.current = window.setTimeout(() => {
          setCopiedJson(false)
          copyJsonTimerRef.current = null
        }, 1500)
      }
    } finally {
      setIsCopyingJson(false)
    }
  }

  const handleSelectedFile = async (file: File | null | undefined) => {
    if (!file) return
    setApplyResult(null)
    setParseError(null)
    setParsedBackup(null)
    setImportSelected([])
    setFileName(file.name)

    if (file.size <= 0) {
      setParseError('所选文件为空，请选择有效的 JSON 备份文件。')
      return
    }

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      const mb = (file.size / (1024 * 1024)).toFixed(1)
      setParseError(`文件体积超出 5MB 上限（当前 ${mb}MB）。`)
      return
    }

    try {
      const rawText = await file.text()
      const parsed = parseBackupFile(rawText)
      if (!parsed.ok) {
        setParseError(parsed.error)
        return
      }
      setParsedBackup(parsed.data)
      setImportSelected([...parsed.data.availableSections])
      setCircuitMode('merge')
      setVendorMaxedMode('merge')
    } catch {
      setParseError('读取备份文件失败，请重新选择文件。')
    }
  }

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    void handleSelectedFile(file)
    e.target.value = ''
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    const file = e.dataTransfer.files?.[0]
    void handleSelectedFile(file)
  }

  const handleConfirmImport = async () => {
    if (!parsedBackup || importSelected.length === 0 || isApplying) return
    setIsApplying(true)
    try {
      const result = await applyBackupSections(parsedBackup, importSelected, {
        circuitMasteredMode: circuitMode,
        vendorMaxedMode,
        themePaletteMode: 'merge',
      })
      setApplyResult(result)
    } finally {
      setIsApplying(false)
    }
  }

  const allExportChecked = exportSelected.length === ALL_BACKUP_SECTIONS.length
  const allImportChecked =
    parsedBackup !== null &&
    importSelected.length === parsedBackup.availableSections.length

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="数据备份"
      icon={<Database className="h-4 w-4" />}
      closeLabel="关闭数据备份弹窗"
      dialogClassName="!w-[min(560px,calc(100vw-2rem))] !max-w-[min(560px,calc(100vw-2rem))]"
      panelClassName="max-h-[min(84vh,740px)]"
      headerClassName="px-5 pb-3.5 pt-4"
      headerExtra={
        <RubberSegment<BackupTransferMode>
          items={BACKUP_MODE_ITEMS}
          value={mode}
          onChange={setMode}
          asTabs
          fullWidth
          equalSlots
          radius={999}
          inset={3}
          size="md"
          aria-label="备份操作模式"
          className="mt-3.5 [--rs-h:38px]"
        />
      }
      footer={
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-card)] px-5 py-3.5">
          {mode === 'export' ? (
            <>
              <button
                type="button"
                onClick={handleToggleAllExport}
                className="wf-body cursor-pointer font-semibold text-[var(--text-secondary)] transition hover:text-[var(--accent-text)]"
              >
                {allExportChecked ? '取消全选' : '全选'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exportSelected.length === 0 || isCopyingJson}
                  onClick={() => void handleCopyJson()}
                  onMouseEnter={() => setHoveredFooterAction('copy')}
                  onMouseLeave={() =>
                    setHoveredFooterAction((cur) => (cur === 'copy' ? null : cur))
                  }
                  className={`wf-body inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    copiedJson
                      ? 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <AnimatedCopyIcon
                    size={15}
                    strokeWidth={1.75}
                    copied={copiedJson}
                    active={hoveredFooterAction === 'copy'}
                  />
                  <span>{copiedJson ? '已复制' : '复制 JSON'}</span>
                </button>

                <button
                  type="button"
                  disabled={exportSelected.length === 0 || isExporting}
                  onClick={() => void handleExportDownload()}
                  onMouseEnter={() => setHoveredFooterAction('download')}
                  onMouseLeave={() =>
                    setHoveredFooterAction((cur) =>
                      cur === 'download' ? null : cur,
                    )
                  }
                  className={`wf-body inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-4 font-semibold shadow-2xs transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    exportSuccessName
                      ? 'bg-[var(--status-success-dot)] text-white'
                      : 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)] hover:bg-[var(--accent-solid-hover)]'
                  }`}
                >
                  {exportSuccessName ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>已下载备份</span>
                    </>
                  ) : (
                    <>
                      <AnimatedDownloadIcon
                        size={16}
                        strokeWidth={1.75}
                        active={hoveredFooterAction === 'download'}
                      />
                      <span>下载 JSON 备份</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : applyResult ? (
            <>
              <button
                type="button"
                onClick={resetImportState}
                className="wf-body cursor-pointer font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
              >
                继续导入
              </button>
              <button
                type="button"
                onClick={onClose}
                className="wf-body inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-5 font-semibold text-[var(--accent-on-solid)] shadow-2xs transition hover:bg-[var(--accent-solid-hover)]"
              >
                <Check className="h-4 w-4" />
                <span>完成</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={!parsedBackup}
                onClick={handleToggleAllImport}
                className="wf-body cursor-pointer font-semibold text-[var(--text-secondary)] transition hover:text-[var(--accent-text)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {allImportChecked ? '取消全选' : '全选'}
              </button>

              <button
                type="button"
                disabled={
                  !parsedBackup || importSelected.length === 0 || isApplying
                }
                onClick={() => void handleConfirmImport()}
                onMouseEnter={() => setHoveredFooterAction('upload')}
                onMouseLeave={() =>
                  setHoveredFooterAction((cur) => (cur === 'upload' ? null : cur))
                }
                className="wf-body inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-5 font-semibold text-[var(--accent-on-solid)] shadow-2xs transition hover:bg-[var(--accent-solid-hover)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <AnimatedUploadIcon
                  size={16}
                  strokeWidth={1.75}
                  active={hoveredFooterAction === 'upload'}
                />
                <span>确认导入</span>
              </button>
            </>
          )}
        </div>
      }
    >
      {/* 主体区 */}
      <div className="wf-scroll-area min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 py-4">
          {mode === 'export' ? (
            <div className="space-y-2.5">
              {ALL_BACKUP_SECTIONS.map((key) => {
                const checked = exportSelected.includes(key)
                const refKey = `export:${key}`
                return (
                  <label
                    key={key}
                    ref={(el) => {
                      if (el) {
                        rowRefs.current.set(refKey, el)
                      } else {
                        rowRefs.current.delete(refKey)
                      }
                    }}
                    className={`flex cursor-pointer select-none items-center gap-3 rounded-[var(--radius-panel)] border px-3.5 py-3 transition-colors ${
                      checked
                        ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_6%,var(--bg-panel))]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-panel-hover)]'
                    }`}
                  >
                    <ElasticCheckboxIndicator
                      checked={checked}
                      onChange={() => toggleExportSection(key)}
                      ariaLabel={`勾选导出${BACKUP_SECTION_LABELS[key]}`}
                    />

                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-item)] transition-colors ${
                        checked
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                      }`}
                    >
                      {SECTION_ICONS[key]}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="wf-body font-semibold text-[var(--text-primary)]">
                        {BACKUP_SECTION_LABELS[key]}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {renderSectionBadges(key, currentStats)}
                      </div>
                    </div>
                  </label>
                )
              })}
            </div>
          ) : applyResult ? (
            /* 导入完成结果摘要 */
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 rounded-[var(--radius-panel)] border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-4 py-3 text-[var(--status-success-text)]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div className="min-w-0">
                  <div className="wf-body font-semibold">导入完成</div>
                  <div className="wf-meta opacity-85">
                    已实时应用 {applyResult.appliedSections.length} 项配置
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {applyResult.appliedSections.map((key) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-[var(--accent)]">
                        {SECTION_ICONS[key]}
                      </span>
                      <span className="wf-body font-semibold text-[var(--text-primary)]">
                        {BACKUP_SECTION_LABELS[key]}
                      </span>
                    </div>
                    <span className="wf-meta text-[var(--text-secondary)] tabular-nums">
                      {applyResult.details[key]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* 导入选文件 / 预检勾选 */
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileInputChange}
                className="sr-only"
                aria-label="选择 JSON 备份文件"
              />

              {!parsedBackup ? (
                <>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        fileInputRef.current?.click()
                      }
                    }}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed px-5 py-9 text-center transition ${
                      isDragging
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-strong)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
                    }`}
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--accent)] ring-1 ring-[var(--border-hairline)]">
                      <FileJson className="h-5 w-5" />
                    </div>
                    <div className="wf-body font-semibold text-[var(--text-primary)]">
                      点击或拖拽 .json 备份文件
                    </div>
                    <div className="wf-meta text-[var(--text-muted)]">
                      上限 5MB
                    </div>
                  </div>

                  {parseError && (
                    <div className="flex items-start gap-2.5 rounded-[var(--radius-panel)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3.5 py-3 text-[var(--status-danger-text)]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="min-w-0 flex-1 space-y-1">
                        {fileName && (
                          <div className="wf-meta truncate font-mono opacity-80">
                            {fileName}
                          </div>
                        )}
                        <div className="wf-body font-semibold">{parseError}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="wf-meta shrink-0 cursor-pointer rounded-full bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-panel)]"
                      >
                        重选
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* 文件头信息条 */}
                  <div className="flex items-center justify-between gap-2 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FileJson className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                      <div className="min-w-0">
                        <div className="wf-body truncate font-semibold text-[var(--text-primary)]">
                          {fileName ?? '备份文件'}
                        </div>
                        <div className="wf-meta text-[var(--text-secondary)] tabular-nums">
                          {parsedBackup.exportedAtText}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={resetImportState}
                      className="wf-meta inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>重选</span>
                    </button>
                  </div>

                  {/* 可用分项列表 */}
                  <div className="space-y-2.5">
                    {parsedBackup.availableSections.map((key) => {
                      const checked = importSelected.includes(key)
                      const refKey = `import:${key}`
                      const showCircuitMode =
                        key === 'circuitMastered' && checked
                      const showVendorMaxedMode =
                        key === 'vendorMaxed' && checked

                      return (
                        <div
                          key={key}
                          ref={(el) => {
                            if (el) {
                              rowRefs.current.set(refKey, el)
                            } else {
                              rowRefs.current.delete(refKey)
                            }
                          }}
                          className={`rounded-[var(--radius-panel)] border transition-colors ${
                            checked
                              ? 'border-[var(--accent-border)] bg-[color-mix(in_srgb,var(--accent)_6%,var(--bg-panel))]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-panel-hover)]'
                          }`}
                        >
                          <label className="flex cursor-pointer select-none items-center gap-3 px-3.5 py-3">
                            <ElasticCheckboxIndicator
                              checked={checked}
                              onChange={() => toggleImportSection(key)}
                              ariaLabel={`勾选导入${BACKUP_SECTION_LABELS[key]}`}
                            />

                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-item)] transition-colors ${
                                checked
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                  : 'bg-[var(--bg-card)] text-[var(--text-muted)]'
                              }`}
                            >
                              {SECTION_ICONS[key]}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="wf-body font-semibold text-[var(--text-primary)]">
                                {BACKUP_SECTION_LABELS[key]}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {renderSectionBadges(
                                  key,
                                  parsedBackup.summaries,
                                )}
                              </div>
                            </div>
                          </label>

                          {/* 回廊永久图鉴合并/覆盖紧凑分段选择 */}
                          {showCircuitMode && (
                            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-3.5 py-2">
                              <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                                写入方式
                              </span>
                              <div
                                role="radiogroup"
                                aria-label="回廊图鉴导入方式"
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] p-0.5 ring-1 ring-[var(--border-hairline)]"
                              >
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={circuitMode === 'merge'}
                                  onClick={() => setCircuitMode('merge')}
                                  className={`wf-meta cursor-pointer rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                                    circuitMode === 'merge'
                                      ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  合并（推荐）
                                </button>
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={circuitMode === 'replace'}
                                  onClick={() => setCircuitMode('replace')}
                                  className={`wf-meta cursor-pointer rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                                    circuitMode === 'replace'
                                      ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  覆盖
                                </button>
                              </div>
                            </div>
                          )}

                          {/* 信条与终幕图鉴合并/覆盖紧凑分段选择 */}
                          {showVendorMaxedMode && (
                            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-3.5 py-2">
                              <span className="wf-meta font-semibold text-[var(--text-secondary)]">
                                写入方式
                              </span>
                              <div
                                role="radiogroup"
                                aria-label="信条与终幕图鉴导入方式"
                                className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] p-0.5 ring-1 ring-[var(--border-hairline)]"
                              >
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={vendorMaxedMode === 'merge'}
                                  onClick={() => setVendorMaxedMode('merge')}
                                  className={`wf-meta cursor-pointer rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                                    vendorMaxedMode === 'merge'
                                      ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  合并（推荐）
                                </button>
                                <button
                                  type="button"
                                  role="radio"
                                  aria-checked={vendorMaxedMode === 'replace'}
                                  onClick={() => setVendorMaxedMode('replace')}
                                  className={`wf-meta cursor-pointer rounded-full px-2.5 py-0.5 font-semibold transition-colors ${
                                    vendorMaxedMode === 'replace'
                                      ? 'bg-[var(--accent-solid)] text-[var(--accent-on-solid)]'
                                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  覆盖
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}
      </div>
    </ModalShell>
  )
}
