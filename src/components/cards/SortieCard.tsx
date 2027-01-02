import { Clock } from 'lucide-react'
import { useShortCardBalance } from '../../hooks/useShortCardBalance'
import type { SortieData } from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatCountdown } from '../../utils/time'
import { PlanetIcon } from '../icons/PlanetIcon'
import { FlipSwitch } from '../ui/FlipSwitch'
import { HideModuleButton, QuickAddAlertButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface SortieCardProps {
  data: SortieData | null
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

export function SortieCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: SortieCardProps) {
  const {
    widthTier,
    heightTier,
    isRowAlignBrowse,
    hasPinnedRowHeight,
    allowShortCardBalance,
    shortCardBalanceMaxSurplusPx,
  } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'
  const isCompactWidth = isQuarterWidth || widthTier === 'compact'
  const isExpandedHeight =
    !isGridMode ||
    (isRowAlignBrowse && !hasPinnedRowHeight) ||
    heightTier === 'l' ||
    heightTier === 'xl'

  const balance = useShortCardBalance({
    enabled:
      allowShortCardBalance &&
      isCompactWidth &&
      isExpandedHeight &&
      Boolean(data) &&
      (data?.stages.length ?? 0) > 0,
    itemCount: data?.stages.length ?? 0,
    baseGapPx: 8,
    maxGapPx: 14,
    maxItemPadYDeltaPx: 4,
    maxSurplusPx: shortCardBalanceMaxSurplusPx,
    maxChromeDeltaPx: 6,
  })
  const baseStagePadY = 8

  const showLevelRange = useLayoutStore((s) => s.sortieShowLevelRange)
  const setSortieShowLevelRange = useLayoutStore(
    (s) => s.setSortieShowLevelRange,
  )
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  return (
    <CardShell
      title="突击"
      iconId="module-sortie"
      bodyFlexColumn={allowShortCardBalance || isRowAlignBrowse}
      headerRight={
        data?.expiryMs ? (
          <span
            title="每日突击刷新倒计时"
            className={`wf-header-timer ${
              isCompactWidth ? '!gap-1 !px-2 !text-[12px]' : ''
            }`}
          >
            {!isQuarterWidth && (
              <Clock
                className={`shrink-0 text-[var(--accent)] ${
                  isCompactWidth ? 'h-3 w-3' : 'h-3.5 w-3.5'
                }`}
                aria-hidden="true"
              />
            )}
            <span>
              {formatCountdown(data.expiryMs, nowMs, { padHours: true })}
            </span>
          </span>
        ) : undefined
      }
      editConfig={{
        label: '突击显示设置',
        popoverTitle: '突击设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
              <span className="wf-body font-semibold text-[var(--text-primary)]">
                显示敌人等级区间
              </span>
              <FlipSwitch
                size="sm"
                checked={showLevelRange}
                onChange={setSortieShowLevelRange}
                ariaLabel="显示敌人等级区间"
              />
            </div>

            <QuickAddAlertButton
              preset={{ category: 'sortie' }}
              onBeforeOpen={close}
            />

            <HideModuleButton
              onHide={() => {
                close()
                setCardVisible('sortie', false)
              }}
            />
          </div>
        ),
      }}
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
    >
      {!data ? (
        <div className="wf-body rounded-[var(--radius-panel)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-8 text-center text-[var(--text-secondary)]">
          暂无当前突击数据
        </div>
      ) : (
        <div
          ref={balance.containerRef}
          className={
            allowShortCardBalance || isRowAlignBrowse
              ? 'flex flex-1 flex-col'
              : undefined
          }
        >
          <div
            ref={balance.contentRef}
            style={
              isCompactWidth && isExpandedHeight
                ? { gap: `${10 + balance.chromeDeltaPx}px` }
                : undefined
            }
            className={`flex flex-col ${
              isCompactWidth && isExpandedHeight
                ? ''
                : isExpandedHeight
                  ? 'gap-2.5'
                  : 'gap-2'
            }`}
          >
            {/* 英文头目名与派系总览条 */}
            <div
              className={`flex shrink-0 items-center justify-between gap-2 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] ${
                isExpandedHeight
                  ? isQuarterWidth
                    ? 'px-2.5 py-2'
                    : isCompactWidth
                      ? 'px-3 py-2'
                      : 'px-3.5 py-2.5'
                  : 'px-3 py-1.5'
              }`}
            >
              <span className="wf-title-sub truncate text-[var(--text-primary)]">
                {data.bossName}
              </span>
              <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)]">
                {data.faction}
              </span>
            </div>

            {isCompactWidth ? (
              /* 窄卡 3 关纵列：同行对齐落差适中时按硬上限柔和均衡，大幅自定义自动退场保持顶部紧凑 */
              <div
                style={
                  isExpandedHeight
                    ? { gap: `${balance.gapPx}px` }
                    : undefined
                }
                className={`flex flex-col ${
                  isExpandedHeight ? '' : 'gap-1.5'
                }`}
              >
                {data.stages.map((stage) => (
                  <div
                    key={stage.stageIndex}
                    style={
                      isExpandedHeight && balance.isBalanced
                        ? {
                            paddingBlock: `${baseStagePadY + balance.itemPadYDeltaPx}px`,
                          }
                        : undefined
                    }
                    className={`rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] transition hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)] ${
                      isExpandedHeight
                        ? isQuarterWidth
                          ? 'max-h-[116px] px-2.5 py-2'
                          : 'max-h-[116px] px-3 py-2'
                        : 'px-2.5 py-1.5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="wf-micro inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)]">
                          {stage.stageIndex}
                        </span>
                        <span className="wf-title-item truncate text-[var(--text-primary)]">
                          {stage.missionType}
                        </span>
                      </div>
                      {showLevelRange && (
                        <span className="wf-meta-tag shrink-0">
                          {stage.levelRange}
                        </span>
                      )}
                    </div>

                    {isExpandedHeight && (
                      <p className="wf-body mt-1.5 flex items-center gap-1 truncate text-[var(--text-secondary)]">
                        <PlanetIcon name={stage.planetName} />
                        <span className="truncate">
                          {stage.planetName} · {stage.nodeName}
                        </span>
                      </p>
                    )}

                    <div className={isExpandedHeight ? 'mt-1.5' : 'mt-1'}>
                      <span
                        title={stage.modifierText}
                        className="wf-chip max-w-full truncate bg-[var(--bg-card)] text-[var(--text-primary)]"
                      >
                        {stage.modifierText}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* 半宽/宽态：3 关横向宽排，锁定单卡高度上限避免拉伸变形 */
              <div
                className={`grid grid-cols-3 ${
                  isExpandedHeight ? 'gap-3' : 'gap-2'
                }`}
              >
                {data.stages.map((stage) => (
                  <div
                    key={stage.stageIndex}
                    className={`flex max-h-[168px] flex-col justify-between rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] transition hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)] ${
                      isExpandedHeight ? 'p-3.5' : 'p-2.5'
                    }`}
                  >
                    <div className={isExpandedHeight ? 'space-y-2' : 'space-y-1'}>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="wf-micro inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--text-secondary)]">
                          {stage.stageIndex}
                        </span>
                        {showLevelRange && (
                          <span className="wf-meta-tag truncate">
                            {stage.levelRange}
                          </span>
                        )}
                      </div>

                      <p className="wf-title-item truncate text-[var(--text-primary)]">
                        {stage.missionType}
                      </p>

                      <p className="wf-body flex items-center gap-1 truncate text-[var(--text-secondary)]">
                        <PlanetIcon name={stage.planetName} />
                        <span className="truncate">
                          {stage.planetName} · {stage.nodeName}
                        </span>
                      </p>
                    </div>

                    <div className={isExpandedHeight ? 'mt-3' : 'mt-1.5'}>
                      <span className="wf-chip max-w-full truncate bg-[var(--bg-card)] text-[var(--text-primary)]">
                        {stage.modifierText}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </CardShell>
  )
}
