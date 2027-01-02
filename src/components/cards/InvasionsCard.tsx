import { Monitor, Swords } from 'lucide-react'
import type {
  InvasionItem,
  InvasionsData,
  RewardEntry,
} from '../../services/parsers/types'
import { useLayoutStore } from '../../store/useLayoutStore'
import { PlanetIcon } from '../icons/PlanetIcon'
import { HideModuleButton } from './CardEditControls'
import { useCardLayout } from './CardLayoutContext'
import { CardShell } from './CardShell'

export interface InvasionsCardProps {
  data: InvasionsData
  isLoading: boolean
  error: string | null
  onRetry: () => void
  isEditMode?: boolean
  isGridMode?: boolean
}

function getFactionTone(rawFaction: string): string {
  if (rawFaction === 'FC_GRINEER') return 'crimson'
  if (rawFaction === 'FC_CORPUS') return 'steel'
  if (rawFaction === 'FC_INFESTATION') return 'emerald'
  return 'silver'
}

function getFactionBarColor(rawFaction: string): string {
  if (rawFaction === 'FC_GRINEER') return 'var(--sem-crimson)'
  if (rawFaction === 'FC_CORPUS') return 'var(--sem-steel)'
  if (rawFaction === 'FC_INFESTATION') return 'var(--sem-emerald)'
  return 'var(--accent)'
}

function formatRewardText(rw: RewardEntry): string {
  return rw.count > 1 ? `${rw.count}× ${rw.name}` : rw.name
}

export function InvasionsCard({
  data,
  isLoading,
  error,
  onRetry,
  isEditMode = false,
  isGridMode = false,
}: InvasionsCardProps) {
  const { widthTier } = useCardLayout()
  const isQuarterWidth = widthTier === 'micro' || widthTier === 'quarter'
  const isCompactWidth = isQuarterWidth || widthTier === 'compact'
  const setCardVisible = useLayoutStore((s) => s.setCardVisible)

  const hasConstructionPct =
    !data.isUnsupportedSource &&
    (data.fomorianPct !== null || data.razorbackPct !== null)

  const headerRight = hasConstructionPct ? (
    <div className="flex items-center gap-1.5">
      {data.fomorianPct !== null && (
        <span
          title="巨人战舰建造进度"
          className="wf-meta inline-flex h-6 items-center gap-1 rounded-full bg-[var(--bg-panel)] px-2 font-semibold text-[var(--text-secondary)] tabular-nums"
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--sem-crimson)' }}
            aria-hidden="true"
          />
          <span>{isCompactWidth ? '战舰' : '巨人战舰'}</span>
          <span className="text-[var(--text-primary)]">
            {data.fomorianPct.toFixed(0)}%
          </span>
        </span>
      )}
      {data.razorbackPct !== null && (
        <span
          title="利刃豺狼建造进度"
          className="wf-meta inline-flex h-6 items-center gap-1 rounded-full bg-[var(--bg-panel)] px-2 font-semibold text-[var(--text-secondary)] tabular-nums"
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--sem-steel)' }}
            aria-hidden="true"
          />
          <span>{isCompactWidth ? '豺狼' : '利刃豺狼'}</span>
          <span className="text-[var(--text-primary)]">
            {data.razorbackPct.toFixed(0)}%
          </span>
        </span>
      )}
    </div>
  ) : undefined

  const renderInvasionRow = (item: InvasionItem) => {
    const pctText = `${item.progressPercent.toFixed(1)}%`
    const defenderPct = Math.max(0, 100 - item.progressPercent)

    const attackerColor = getFactionBarColor(item.attacker.rawFaction)
    const defenderColor = getFactionBarColor(item.defender.rawFaction)

    return (
      <div
        key={item.id}
        className="rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2.5 transition-colors hover:border-[var(--border-strong)]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <PlanetIcon name={item.planetName} />
            <span className="wf-title-item truncate text-[var(--text-primary)]">
              {item.planetName} · {item.nodeName}
            </span>
            {item.isInfestation && (
              <span className="wf-badge wf-sem-badge shrink-0" data-sem-tone="emerald">
                爆发
              </span>
            )}
          </div>
          <span className="wf-time-row shrink-0 text-[var(--text-secondary)]">
            {item.isInfestation ? `已清除 ${pctText}` : pctText}
          </span>
        </div>

        {/* 双阵营奖励胶囊区 */}
        <div
          className={`mt-2 flex flex-wrap items-center justify-between gap-1.5 ${
            isCompactWidth ? 'flex-col items-stretch' : ''
          }`}
        >
          {item.isInfestation ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="wf-badge wf-sem-badge shrink-0"
                data-sem-tone={getFactionTone(item.defender.rawFaction)}
              >
                {item.defender.faction}
              </span>
              {item.defender.rewards.map((rw, idx) => (
                <span
                  key={`def-${rw.itemType}-${idx}`}
                  className={`wf-chip ${
                    rw.isHighValue
                      ? 'wf-chip-highlight'
                      : 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                  }`}
                >
                  {formatRewardText(rw)}
                </span>
              ))}
              {item.defender.rewards.length === 0 && item.defender.credits > 0 && (
                <span className="wf-chip bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
                  {item.defender.credits.toLocaleString('zh-CN')} 星币
                </span>
              )}
            </div>
          ) : (
            <>
              <div className="flex min-w-0 flex-wrap items-center gap-1">
                <span
                  className="wf-badge wf-sem-badge shrink-0"
                  data-sem-tone={getFactionTone(item.attacker.rawFaction)}
                >
                  {item.attacker.faction}
                </span>
                {item.attacker.rewards.map((rw, idx) => (
                  <span
                    key={`atk-${rw.itemType}-${idx}`}
                    className={`wf-chip ${
                      rw.isHighValue
                        ? 'wf-chip-highlight'
                        : 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                    }`}
                  >
                    {formatRewardText(rw)}
                  </span>
                ))}
              </div>

              <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
                {item.defender.rewards.map((rw, idx) => (
                  <span
                    key={`def-${rw.itemType}-${idx}`}
                    className={`wf-chip ${
                      rw.isHighValue
                        ? 'wf-chip-highlight'
                        : 'bg-[var(--bg-card)] text-[var(--text-primary)]'
                    }`}
                  >
                    {formatRewardText(rw)}
                  </span>
                ))}
                <span
                  className="wf-badge wf-sem-badge shrink-0"
                  data-sem-tone={getFactionTone(item.defender.rawFaction)}
                >
                  {item.defender.faction}
                </span>
              </div>
            </>
          )}
        </div>

        {/* 进度条：双阵营拉锯 vs Infested 单边清除 */}
        <div
          className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-card)]"
          role="progressbar"
          aria-valuenow={Math.round(item.progressPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={
            item.isInfestation
              ? `${item.nodeName} 爆发清除进度 ${pctText}`
              : `${item.nodeName} ${item.attacker.faction} 进度 ${pctText}`
          }
        >
          {item.isInfestation ? (
            <>
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${item.progressPercent}%`,
                  backgroundColor: defenderColor,
                }}
              />
              <div
                className="h-full flex-1 opacity-30"
                style={{ backgroundColor: 'var(--sem-emerald)' }}
              />
            </>
          ) : (
            <>
              <div
                className="h-full transition-[width] duration-300"
                style={{
                  width: `${item.progressPercent}%`,
                  backgroundColor: attackerColor,
                }}
              />
              <div
                className="h-full transition-[width] duration-300"
                style={{
                  width: `${defenderPct}%`,
                  backgroundColor: defenderColor,
                }}
              />
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <CardShell
      title="入侵"
      titleExtra={
        !data.isUnsupportedSource && data.items.length > 0 ? (
          <span className="wf-micro inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--accent-soft)] px-1.5 text-[var(--accent-text)]">
            {data.items.length}
          </span>
        ) : undefined
      }
      headerRight={headerRight}
      isLoading={isLoading}
      error={error}
      onRetry={onRetry}
      isEditMode={isEditMode}
      isGridMode={isGridMode}
      editConfig={{
        label: '入侵卡片设置',
        popoverTitle: '入侵设置',
        renderPopover: ({ close }) => (
          <div className="space-y-3">
            <p className="wf-meta text-[var(--text-secondary)]">
              自动过滤已结束入侵，并将反应堆、催化剂、Forma 与武器部件等高价值奖励置顶高亮。
            </p>
            <div className="border-t border-[var(--border-hairline)] pt-2">
              <HideModuleButton
                onHide={() => {
                  close()
                  setCardVisible('invasions', false)
                }}
              />
            </div>
          </div>
        ),
      }}
    >
      {data.isUnsupportedSource ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-center">
          <Monitor
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前纯网页环境暂不支持该实时源，使用桌面端可获取完整数据
          </p>
        </div>
      ) : data.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-center">
          <Swords
            className="h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="wf-body text-[var(--text-secondary)]">
            当前暂无进行中的阵营入侵
          </p>
        </div>
      ) : (
        <div className="space-y-2">{data.items.map(renderInvasionRow)}</div>
      )}
    </CardShell>
  )
}
