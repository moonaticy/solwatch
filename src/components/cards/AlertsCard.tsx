import { Clock, ShieldAlert } from 'lucide-react'
import type { AlertItem, AlertsData } from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { formatCountdown } from '../../utils/time'
import { PlanetIcon } from '../icons/PlanetIcon'
import { HideModuleButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface AlertsCardProps {
  data: AlertsData
  nowMs: number
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

function formatCredits(credits: number): string {
  if (credits >= 1000) {
    return `${credits.toLocaleString('zh-CN')} 星币`
  }
  return `${credits} 星币`
}

export function AlertsCard({
  data,
  nowMs,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: AlertsCardProps) {
  const { widthTier } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const renderAlertItem = (item: AlertItem) => {
    const countdown = formatCountdown(item.expiryMs, nowMs, {
      padHours: item.expiryMs - nowMs >= 10 * 3_600_000,
    })
    const levelText =
      item.minEnemyLevel !== null && item.maxEnemyLevel !== null
        ? `Lv.${item.minEnemyLevel}–${item.maxEnemyLevel}`
        : item.minEnemyLevel !== null
          ? `Lv.${item.minEnemyLevel}`
          : null

    return (
      <div
        key={item.id}
        className="rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 py-2 transition-colors hover:border-[var(--border-strong)]"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="wf-title-item truncate text-[var(--text-primary)]">
                {item.missionType}
              </span>
              {item.isArchwing && (
                <span className="wf-badge wf-sem-badge" data-sem-tone="sky">
                  Archwing
                </span>
              )}
              {item.isNightmare && (
                <span className="wf-badge wf-sem-badge" data-sem-tone="crimson">
                  噩梦
                </span>
              )}
            </div>
            {item.description && item.description !== '警报任务' && (
              <p className="wf-meta mt-0.5 truncate text-[var(--text-secondary)]">
                {item.description}
              </p>
            )}
          </div>

          <span className="wf-time-row inline-flex shrink-0 items-center gap-1 text-[var(--accent-text)]">
            {!isQuarterWidth && (
              <Clock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
            )}
            <span>{countdown}</span>
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[var(--text-secondary)]">
          <span className="wf-meta inline-flex min-w-0 items-center gap-1 truncate">
            <PlanetIcon name={item.planetName} />
            <span className="truncate">
              {item.planetName} · {item.nodeName}
            </span>
          </span>
          {levelText && <span className="wf-meta-tag">{levelText}</span>}
          {!isQuarterWidth && item.faction && (
            <span className="wf-meta-tag">{item.faction}</span>
          )}
        </div>

        {(item.rewards.length > 0 || item.credits > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {item.rewards.map((rw, idx) => (
              <span
                key={`${rw.itemType}-${idx}`}
                className={`wf-chip ${
                  rw.isHighValue
                    ? 'wf-chip-highlight'
                    : 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                }`}
              >
                {rw.count > 1 ? `${rw.count}× ${rw.name}` : rw.name}
              </span>
            ))}
            {item.credits > 0 && (
              <span className="wf-chip bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
                {formatCredits(item.credits)}
              </span>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <CardShell
      title="警报"
      titleExtra={
        data.items.length > 0 ? (
          <span className="wf-micro inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--accent-soft)] px-1.5 text-[var(--accent-text)]">
            {data.items.length}
          </span>
        ) : undefined
      }
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
      editConfig={{
        label: '警报卡片设置',
        popoverTitle: '警报设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <p className="wf-meta text-[var(--text-secondary)]">
              实时展示全星图限时警报与 Lotus 的馈赠活动。
            </p>
            <div className="border-t border-[var(--border-hairline)] pt-2">
              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('alerts', false)
                }}
              />
            </div>
          </div>
        ),
      }}
    >
      {data.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-5 text-center">
          <ShieldAlert
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前暂无活跃警报
          </p>
        </div>
      ) : (
        <div className="space-y-2">{data.items.map(renderAlertItem)}</div>
      )}
    </CardShell>
  )
}
