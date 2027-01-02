import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlertCircle,
  Check,
  GripVertical,
  Pencil,
  RefreshCw,
} from 'lucide-react'
import { AnimatedSlidersIcon } from '../icons/AnimatedToolIcons'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  CARD_MODULE_ICON_ID,
  type ModuleIconId,
} from '../icons/iconRegistry'
import { ModuleIconBox } from '../icons/ModuleIconBox'
import { CornerExpandMenu } from '../ui/CornerExpandMenu'
import { CardResetSizeButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'

export interface CardEditConfig {
  /** 编辑按钮无障碍说明 */
  label?: string
  /** 编辑按钮图标类型：默认 sliders（配置浮层），pencil（清单原地编辑） */
  icon?: 'sliders' | 'pencil'
  /** 卡内轻浮层标题 */
  popoverTitle?: string
  /** 模式 A：点击在卡内右上角弹出 Apple 风格轻浮层 */
  renderPopover?: (helpers: { close: () => void }) => ReactNode
  /** 模式 B：点击切换卡片原地编辑面板 */
  isInlineEditing?: boolean
  onInlineEditingChange?: (editing: boolean) => void
}

export interface CardShellProps {
  title: string
  /** 可选标题右侧紧贴微型徽章（如扎里曼当前占领派系、钢铁 +50% 标识） */
  titleExtra?: ReactNode
  subtitle?: string
  /** 主卡模块图标槽位 ID（优先使用双态 ModuleIconBox；未传时自动按当前 CardLayoutContext.cardId 推导） */
  iconId?: ModuleIconId
  /** 可选兜底图标节点 */
  icon?: ReactNode
  headerRight?: ReactNode
  editConfig?: CardEditConfig
  /** 可选卡片背景暗纹层（严格 pointer-events-none，贴合卡片圆角裁切且绝不遮挡交互或拖拽） */
  backgroundLayer?: ReactNode
  isLoading?: boolean
  /** 可选慢接口骨架态轻量提示文案（如「正在同步钢铁侵袭…」） */
  loadingHint?: string
  error?: string | null
  onRetry?: () => void
  isEditMode?: boolean
  isGridMode?: boolean
  /** 设为 true 时为默认 body 增加 flex flex-1 flex-col，兼顾弹性均衡测量与固定高滚动渐隐 */
  bodyFlexColumn?: boolean
  bodyClassName?: string
  className?: string
  children: ReactNode
}

function eventTouchesElement(
  event: Event,
  element: HTMLElement | null,
): boolean {
  if (!element) return false
  if (typeof event.composedPath === 'function') {
    const path = event.composedPath()
    if (path.includes(element)) return true
  }
  const target = event.target
  return target instanceof Node ? element.contains(target) : false
}

export function CardShell({
  title,
  titleExtra,
  subtitle,
  iconId,
  icon,
  headerRight,
  editConfig,
  backgroundLayer,
  isLoading = false,
  loadingHint,
  error = null,
  onRetry,
  isEditMode = false,
  isGridMode = false,
  bodyFlexColumn = false,
  bodyClassName,
  className = '',
  children,
}: CardShellProps) {
  const sectionRef = useRef<HTMLElement | null>(null)
  const editBtnRef = useRef<HTMLButtonElement | null>(null)

  const [isCornerMenuActive, setIsCornerMenuActive] = useState<boolean>(false)
  const [inlineEditHovered, setInlineEditHovered] = useState<boolean>(false)

  // 严格追踪首次「无数据骨架态 -> 真实内容态」切换，仅在首次就绪时触发一次淡入上浮
  const wasSkeletonLoadingRef = useRef<boolean>(isLoading)
  const hasShownContentRef = useRef<boolean>(!isLoading && !error)
  const [revealContent, setRevealContent] = useState<boolean>(false)

  useEffect(() => {
    if (isLoading) {
      wasSkeletonLoadingRef.current = true
      return
    }
    if (!error && !hasShownContentRef.current) {
      hasShownContentRef.current = true
      if (wasSkeletonLoadingRef.current) {
        setRevealContent(true)
      }
    }
  }, [isLoading, error])

  const globalEditMode = useLayoutStore((s) => s.isEditMode)
  const hideCardEditButtons = useLayoutStore((s) => s.hideCardEditButtons)
  const isSettingsOpen = useLayoutStore((s) => s.isSettingsOpen)
  const {
    cardId,
    widthTier,
    heightTier,
    isFixedGridHeight: ctxFixedGridHeight,
    isSizeModified,
    onResetSize,
  } = useCardLayout()
  const isFixedGridHeight = isGridMode && ctxFixedGridHeight
  const isMicroWidth = widthTier === 'micro'
  const isQuarterWidth = widthTier === 'quarter' || isMicroWidth
  const isCompactWidth = isQuarterWidth || widthTier === 'compact'
  const isShortHeight = heightTier === 's' && isFixedGridHeight
  const resolvedIconId = iconId ?? CARD_MODULE_ICON_ID[cardId]

  const showEditAffordance = isEditMode && isGridMode
  const showCardEditSlot = Boolean(editConfig) && !hideCardEditButtons
  const canShowCardEdit =
    showCardEditSlot && !isEditMode && !globalEditMode

  const hasPopoverMode = Boolean(editConfig?.renderPopover)
  const isInlineEditing = Boolean(editConfig?.isInlineEditing)
  const isInlineEditActive = canShowCardEdit && !hasPopoverMode && isInlineEditing

  const onInlineEditingChangeRef = useRef(editConfig?.onInlineEditingChange)
  onInlineEditingChangeRef.current = editConfig?.onInlineEditingChange

  // 进入全局编辑布局、开启「隐藏卡片编辑按钮」或打开设置抽屉时，自动收起原地编辑态并重置菜单激活态
  useEffect(() => {
    if (!canShowCardEdit || isSettingsOpen) {
      if (isInlineEditing) {
        onInlineEditingChangeRef.current?.(false)
      }
    }
    if (!canShowCardEdit && isCornerMenuActive) {
      setIsCornerMenuActive(false)
    }
  }, [canShowCardEdit, isSettingsOpen, isInlineEditing, isCornerMenuActive])

  // 模式 B（原地编辑）：支持点击外部或按 Esc 键关闭
  useEffect(() => {
    if (!isInlineEditActive) return

    const handlePointerDown = (event: PointerEvent) => {
      if (eventTouchesElement(event, sectionRef.current)) {
        return
      }
      onInlineEditingChangeRef.current?.(false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      onInlineEditingChangeRef.current?.(false)
      editBtnRef.current?.focus()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isInlineEditActive])

  const handleToggleInlineEdit = () => {
    if (!canShowCardEdit || !editConfig || hasPopoverMode) return
    editConfig.onInlineEditingChange?.(!isInlineEditing)
  }

  const isDefaultBodyScrollable = isFixedGridHeight && !bodyClassName
  const bodyScrollFadeRef = useScrollEdgeFade<HTMLDivElement>(
    isDefaultBodyScrollable,
  )

  const defaultBodyClass = isFixedGridHeight
    ? `${bodyFlexColumn ? 'flex flex-col ' : ''}overflow-x-hidden overflow-y-auto wf-scroll-area wf-scroll-fade${showEditAffordance ? '' : ' pr-1'}`
    : bodyFlexColumn
      ? 'flex flex-col'
      : ''

  const renderInlineEditIcon = () => {
    if (isInlineEditing) {
      return <Check className="h-3.5 w-3.5" />
    }
    if (editConfig?.icon === 'pencil') {
      return <Pencil className="h-3.5 w-3.5" />
    }
    return (
      <AnimatedSlidersIcon
        size={14}
        strokeWidth={1.75}
        active={inlineEditHovered}
      />
    )
  }

  return (
    <section
      ref={sectionRef}
      data-corner-menu-active={isCornerMenuActive ? 'true' : undefined}
      className={`relative flex flex-col rounded-[var(--radius-card)] bg-[var(--bg-card)] transition-colors ${
        isShortHeight
          ? isQuarterWidth
            ? 'p-3'
            : 'px-4 py-3'
          : isQuarterWidth
            ? 'px-3 py-4'
            : 'p-4'
      } ${
        isGridMode
          ? isCornerMenuActive
            ? `z-40 h-full overflow-visible ${isFixedGridHeight ? 'min-h-0' : ''}`
            : `h-full overflow-clip ${isFixedGridHeight ? 'min-h-0' : ''}`
          : isCornerMenuActive
            ? 'z-40'
            : ''
      } ${
        showEditAffordance
          ? 'wf-card-editable cursor-grab select-none border border-[var(--border-strong)] shadow-[var(--shadow-card)] active:cursor-grabbing'
          : 'border border-[var(--border-subtle)] shadow-[var(--shadow-card)]'
      } ${className}`}
    >
      {/* 可选极简几何角标暗纹层（严格置底、20px 同心圆角裁切、零交互阻挡） */}
      {backgroundLayer && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-clip rounded-[var(--radius-card)]"
        >
          {backgroundLayer}
        </div>
      )}

      <div
        className={`wf-card-header relative flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] ${
          isCornerMenuActive ? 'z-30' : 'z-10'
        } ${
          isShortHeight ? 'min-h-[30px] pb-2' : 'min-h-[34px] pb-2.5'
        }`}
      >
        {showEditAffordance ? (
          <div
            className={`flex min-w-0 flex-1 items-center ${
              isCompactWidth ? 'gap-1.5' : 'gap-2'
            }`}
            title="按住卡片任意位置拖动调整位置"
          >
            <ModuleIconBox
              iconId={resolvedIconId}
              fallbackIcon={icon}
              size="regular"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2
                  title={title}
                  className={`wf-title-card truncate text-[var(--text-primary)] ${
                    isMicroWidth
                      ? '!text-[15px]'
                      : isCompactWidth
                        ? ''
                        : 'shrink-0 whitespace-nowrap'
                  }`}
                >
                  {title}
                </h2>
                {isSizeModified && onResetSize ? (
                  <CardResetSizeButton
                    widthTier={widthTier}
                    onReset={onResetSize}
                    className="wf-edit-pill-in"
                  />
                ) : (
                  !isCompactWidth && (
                    <span className="wf-edit-pill-in wf-micro hidden shrink-0 items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[var(--accent-text)] sm:inline-flex">
                      <GripVertical
                        className="h-3 w-3 shrink-0 opacity-80"
                        aria-hidden="true"
                      />
                      <span>可拖动</span>
                    </span>
                  )
                )}
              </div>
              {subtitle && (
                <p className="wf-body truncate text-[var(--text-secondary)]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div
            className={`flex min-w-0 flex-1 items-center ${
              isCompactWidth ? 'gap-1.5' : 'gap-2'
            }`}
          >
            <ModuleIconBox
              iconId={resolvedIconId}
              fallbackIcon={icon}
              size="regular"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2
                  title={title}
                  className={`wf-title-card truncate text-[var(--text-primary)] ${
                    isMicroWidth
                      ? '!text-[15px]'
                      : isCompactWidth
                        ? ''
                        : 'shrink-0 whitespace-nowrap'
                  }`}
                >
                  {title}
                </h2>
                {titleExtra}
              </div>
              {subtitle && (
                <p className="wf-body truncate text-[var(--text-secondary)]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
        )}

        {(headerRight || showCardEditSlot) && (
          <div
            className={`flex shrink-0 items-center gap-1.5 ${
              showEditAffordance ? 'pointer-events-none select-none' : ''
            }`}
            data-no-drag={showEditAffordance ? undefined : 'true'}
          >
            {headerRight}
            {canShowCardEdit ? (
              hasPopoverMode && editConfig?.renderPopover ? (
                <CornerExpandMenu
                  title={editConfig.popoverTitle ?? `${title}设置`}
                  ariaLabel={editConfig.label ?? `${title}卡片设置`}
                  forceClose={isSettingsOpen || !canShowCardEdit}
                  onActiveChange={setIsCornerMenuActive}
                  renderContent={editConfig.renderPopover}
                />
              ) : (
                <button
                  ref={editBtnRef}
                  type="button"
                  onClick={handleToggleInlineEdit}
                  onMouseEnter={() => setInlineEditHovered(true)}
                  onMouseLeave={() => setInlineEditHovered(false)}
                  aria-expanded={isInlineEditActive}
                  aria-label={editConfig?.label ?? `${title}卡片设置`}
                  title={editConfig?.label ?? `${title}设置`}
                  className={`inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-item)] border transition-[opacity,color,background-color,border-color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                    isInlineEditActive
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] opacity-100 ring-2 ring-[var(--accent-ring)]'
                      : 'border-transparent bg-transparent text-[var(--text-secondary)] opacity-60 hover:border-[var(--border-subtle)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] hover:opacity-100'
                  }`}
                >
                  {renderInlineEditIcon()}
                </button>
              )
            ) : (
              showCardEditSlot && (
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-item)] border border-transparent text-[var(--text-secondary)] opacity-45"
                >
                  {editConfig?.icon === 'pencil' ? (
                    <Pencil className="h-3.5 w-3.5" />
                  ) : (
                    <AnimatedSlidersIcon size={14} strokeWidth={1.75} />
                  )}
                </span>
              )
            )}
          </div>
        )}
      </div>

      <div
        ref={bodyScrollFadeRef}
        className={`relative z-10 flex-1 ${
          isShortHeight ? 'mt-2' : 'mt-3'
        } ${
          isFixedGridHeight ? 'min-h-0' : ''
        } ${
          showEditAffordance ? 'pointer-events-none select-none' : ''
        } ${bodyClassName ?? defaultBodyClass}`}
      >
        {isLoading ? (
          <div className="space-y-3 py-2" aria-busy="true">
            {loadingHint && (
              <p className="wf-meta text-center text-[var(--text-muted)]">
                {loadingHint}
              </p>
            )}
            <div className="wf-skeleton h-12 rounded-[var(--radius-item)]" />
            <div className="wf-skeleton h-12 rounded-[var(--radius-item)]" />
            <div className="wf-skeleton h-12 rounded-[var(--radius-item)]" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-4 text-[var(--status-danger-text)]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger-dot)]" />
              <div className="space-y-1">
                <p className="wf-title-item">数据拉取失败</p>
                <p className="wf-body text-[var(--status-danger-text)]">
                  {error}
                </p>
              </div>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="wf-body inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--status-danger-border)] bg-[var(--bg-card)] px-3.5 py-1.5 font-semibold text-[var(--status-danger-text)] transition hover:bg-[var(--status-danger-bg-hover)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                点击重试
              </button>
            )}
          </div>
        ) : revealContent ? (
          <div
            className={`wf-content-fade-up min-h-0 ${
              bodyClassName ? 'flex h-full flex-1 flex-col' : 'h-full'
            }`}
          >
            {children}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  )
}
