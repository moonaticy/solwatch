import { useMemo, useRef } from 'react'
import { CalendarClock, Star } from 'lucide-react'
import {
  ALL_CORE_VENDOR_WEAPONS,
  TENET_VENDOR_WEAPONS,
  VALENCE_ELEMENT_MAP,
  classifyValenceTier,
  formatValencePercent,
  getCodaWeaponsByBatch,
  getVendorCycleWindow,
  resolveActiveCodaBatch,
  resolveVendorWeaponZhName,
  type CodaBatchId,
  type VendorId,
  type VendorWeaponMeta,
} from '../../data/vendorWeapons'
import { useScrollEdgeFade } from '../../hooks/useScrollEdgeFade'
import type { VendorMaxedTrackerState } from '../../hooks/useVendorMaxedTracker'
import type { ZhDictMap } from '../../services/api/staticCache'
import type {
  VendorRotationItem,
  VendorRotationSnapshot,
} from '../../services/api/vendorRotationApi'
import { formatBeijingShortDateTime } from '../../utils/time'
import {
  ElasticCheckboxIndicator,
  triggerElasticRowNudge,
} from '../cards/CardEditControls'
import { GameIcon } from '../icons/GameIcon'
import { ModalShell } from './ModalShell'

export interface VendorCatalogModalProps {
  open: boolean
  onClose: () => void
  nowMs: number
  tenetSnapshot: VendorRotationSnapshot | null
  codaSnapshot: VendorRotationSnapshot | null
  zhDict: ZhDictMap | null
  dynamicWeaponNames: Readonly<Record<string, string>>
  tracker: VendorMaxedTrackerState
}

/**
 * 信条与终幕武器轮换预告与 60% 永久图鉴居中原生模态框（React.lazy 懒加载）：
 * - 遵循 Modern Web Guidance：原生 <dialog> + showModal() + closedby="any" + Safari 轻点遮罩兜底；
 * - 展示终幕 14 把武器（本期在售 / 下期预告，4 天后北京时间 08:00 换批）与信条 5 把武器总览；
 * - 全部 19 把武器支持直接勾选/取消「已满 60%」，与主卡 0ms 实时同步。
 */
export function VendorCatalogModal({
  open,
  onClose,
  nowMs,
  tenetSnapshot,
  codaSnapshot,
  zhDict,
  dynamicWeaponNames,
  tracker,
}: VendorCatalogModalProps) {
  const itemRefs = useRef<Map<string, HTMLElement>>(new Map())
  const scrollFadeRef = useScrollEdgeFade<HTMLDivElement>(open)

  const liveTenetByKey = useMemo(() => {
    const map = new Map<string, VendorRotationItem>()
    for (const item of tenetSnapshot?.items ?? []) {
      map.set(item.key, item)
    }
    return map
  }, [tenetSnapshot])

  const liveCodaByKey = useMemo(() => {
    const map = new Map<string, VendorRotationItem>()
    for (const item of codaSnapshot?.items ?? []) {
      map.set(item.key, item)
    }
    return map
  }, [codaSnapshot])

  const activeCodaBatch: CodaBatchId = useMemo(() => {
    if (codaSnapshot && codaSnapshot.expiresAtMs > nowMs && codaSnapshot.codaBatch) {
      return codaSnapshot.codaBatch
    }
    if (codaSnapshot && codaSnapshot.expiresAtMs > nowMs) {
      return resolveActiveCodaBatch(
        codaSnapshot.items.map((item) => item.key),
        nowMs,
      )
    }
    return resolveActiveCodaBatch([], nowMs)
  }, [codaSnapshot, nowMs])

  const nextCodaBatch: CodaBatchId = activeCodaBatch === 'A' ? 'B' : 'A'

  const activeCodaWeapons = useMemo(
    () => getCodaWeaponsByBatch(activeCodaBatch),
    [activeCodaBatch],
  )
  const nextCodaWeapons = useMemo(
    () => getCodaWeaponsByBatch(nextCodaBatch),
    [nextCodaBatch],
  )

  const codaNextSwitchMs = useMemo(() => {
    if (codaSnapshot && codaSnapshot.expiresAtMs > nowMs) {
      return codaSnapshot.expiresAtMs
    }
    return getVendorCycleWindow('coda', nowMs).expiryMs
  }, [codaSnapshot, nowMs])

  const tenetNextSwitchMs = useMemo(() => {
    if (tenetSnapshot && tenetSnapshot.expiresAtMs > nowMs) {
      return tenetSnapshot.expiresAtMs
    }
    return getVendorCycleWindow('tenet', nowMs).expiryMs
  }, [tenetSnapshot, nowMs])

  const totalWeapons = ALL_CORE_VENDOR_WEAPONS.length // 19
  const maxedTenetCount = TENET_VENDOR_WEAPONS.filter((w) =>
    tracker.isMaxed('tenet', w.key),
  ).length
  const maxedCodaCount =
    activeCodaWeapons.filter((w) => tracker.isMaxed('coda', w.key)).length +
    nextCodaWeapons.filter((w) => tracker.isMaxed('coda', w.key)).length
  const totalMaxedCount = maxedTenetCount + maxedCodaCount

  const handleToggle = (vendor: VendorId, weaponKey: string) => {
    tracker.toggleMaxed(vendor, weaponKey)
    triggerElasticRowNudge(
      itemRefs.current.get(`${vendor}:${weaponKey}`) ?? null,
    )
  }

  const renderWeaponChip = (
    weapon: VendorWeaponMeta,
    liveItem?: VendorRotationItem,
  ) => {
    const isMaxed = tracker.isMaxed(weapon.vendor, weapon.key)
    const zhName = resolveVendorWeaponZhName(
      weapon.key,
      zhDict,
      dynamicWeaponNames,
    )
    const refKey = `${weapon.vendor}:${weapon.key}`
    const tier = liveItem ? classifyValenceTier(liveItem.percent1dp) : null
    const elementMeta = liveItem ? VALENCE_ELEMENT_MAP[liveItem.element] : null

    return (
      <label
        key={weapon.key}
        ref={(el) => {
          if (el) {
            itemRefs.current.set(refKey, el)
          } else {
            itemRefs.current.delete(refKey)
          }
        }}
        className={`flex min-h-[34px] cursor-pointer select-none items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-1.5 transition-colors ${
          isMaxed
            ? 'border-[var(--border-hairline)] bg-[var(--bg-card)] opacity-60 hover:opacity-85'
            : 'border-[var(--border-hairline)] bg-[var(--bg-card)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <ElasticCheckboxIndicator
            checked={isMaxed}
            onChange={() => handleToggle(weapon.vendor, weapon.key)}
            ariaLabel={`标记 ${zhName} 已满 60%`}
          />
          <span
            title={zhName}
            className={`wf-body truncate ${
              isMaxed
                ? 'font-normal text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/50'
                : 'font-semibold text-[var(--text-primary)]'
            }`}
          >
            {zhName}
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-1.5">
          {liveItem && elementMeta && (
            <>
              <span
                title={elementMeta.labelZh}
                data-sem-tone={isMaxed ? 'neutral' : elementMeta.semTone}
                className={`wf-badge wf-sem-badge min-w-[2.5rem] ${
                  isMaxed ? 'font-normal opacity-80' : ''
                }`}
              >
                {elementMeta.labelZh}
              </span>

              <span className="inline-flex w-[60px] shrink-0 items-center justify-end">
                {tier === 'max' && !isMaxed ? (
                  <span className="wf-meta inline-flex items-center gap-0.5 rounded-[var(--radius-chip)] bg-[var(--accent-solid)] px-1.5 py-0.5 font-semibold text-[var(--accent-on-solid)] tabular-nums">
                    <Star className="h-2.5 w-2.5 shrink-0 fill-current" />
                    <span>{formatValencePercent(liveItem.percent1dp)}</span>
                  </span>
                ) : tier === 'high' && !isMaxed ? (
                  <span className="wf-meta rounded-[var(--radius-chip)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-semibold text-[var(--accent-text)] tabular-nums">
                    {formatValencePercent(liveItem.percent1dp)}
                  </span>
                ) : (
                  <span
                    className={`wf-meta pr-1.5 tabular-nums ${
                      isMaxed || tier === 'low'
                        ? 'font-normal text-[var(--text-muted)]'
                        : 'font-semibold text-[var(--text-secondary)]'
                    }`}
                  >
                    {formatValencePercent(liveItem.percent1dp)}
                  </span>
                )}
              </span>
            </>
          )}
          {!liveItem && isMaxed && (
            <span className="wf-micro rounded-[var(--radius-chip)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-[var(--text-muted)]">
              60%
            </span>
          )}
        </span>
      </label>
    )
  }

  const renderBatchSummaryCard = (
    label: string,
    weapons: readonly VendorWeaponMeta[],
    vendor: VendorId,
  ) => {
    if (weapons.length % 2 === 0) return null
    const total = weapons.length
    const maxed = weapons.filter((w) => tracker.isMaxed(vendor, w.key)).length
    const remaining = total - maxed
    const pct = total > 0 ? Math.round((maxed / total) * 100) : 0

    return (
      <div
        aria-label={`${label}收集统计：已满 ${maxed} / ${total}`}
        className="hidden min-h-[34px] items-center justify-between gap-2.5 rounded-[var(--radius-item)] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)]/60 px-2.5 py-1.5 sm:flex"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="wf-meta shrink-0 text-[var(--text-secondary)]">
            {label}
          </span>
          <div className="h-[3px] w-14 shrink-0 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.12]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        <span className="wf-meta shrink-0 text-[var(--text-muted)] tabular-nums">
          {remaining === 0
            ? `已全满 ${total}/${total}`
            : `已满 ${maxed}/${total} · 待补 ${remaining}`}
        </span>
      </div>
    )
  }

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="信条与终幕图鉴"
      icon={<GameIcon id="module-vendor" size={16} />}
      closeLabel="关闭信条与终幕图鉴"
      dialogClassName="!w-[min(760px,calc(100vw-2rem))] !max-w-[min(760px,calc(100vw-2rem))]"
      panelClassName="max-h-[min(88vh,800px)]"
      headerClassName="px-5 py-3"
      headerBadge={
        <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
          已满 60% · {totalMaxedCount} / {totalWeapons}
        </span>
      }
    >
      {/* 主体区 */}
      <div
        ref={scrollFadeRef}
        className="wf-scroll-area wf-scroll-fade min-h-0 flex-1 space-y-3 overflow-x-hidden overflow-y-auto px-5 py-3"
      >
        {/* 埃莉诺 · 终幕武器 14 把（本期在售 + 下期预告） */}
        <section className="rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2">
              <h3 className="wf-title-sub text-[var(--text-primary)]">
                埃莉诺 · 终幕武器
              </h3>
                <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
                  {maxedCodaCount} / 14
                </span>
              </div>
              <span className="wf-meta inline-flex items-center gap-1 text-[var(--text-muted)] tabular-nums">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>下次换批 {formatBeijingShortDateTime(codaNextSwitchMs)}</span>
              </span>
            </div>

            <div className="space-y-2.5">
              {/* 本期在售 */}
              <div>
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="wf-badge bg-[var(--accent-soft)] text-[var(--accent-text)]">
                    本期在售 · {activeCodaBatch} 批
                  </span>
                  <span className="wf-meta-tag">
                    共 {activeCodaWeapons.length} 把
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {activeCodaWeapons.map((weapon) =>
                    renderWeaponChip(weapon, liveCodaByKey.get(weapon.key)),
                  )}
                  {renderBatchSummaryCard(
                    `${activeCodaBatch} 批统计`,
                    activeCodaWeapons,
                    'coda',
                  )}
                </div>
              </div>

              {/* 下期预告 */}
              <div className="border-t border-[var(--border-hairline)] pt-2.5">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)]">
                    下期预告 · {nextCodaBatch} 批
                  </span>
                  <span className="wf-meta-tag">
                    {formatBeijingShortDateTime(codaNextSwitchMs)} 上架 · 共{' '}
                    {nextCodaWeapons.length} 把
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {nextCodaWeapons.map((weapon) => renderWeaponChip(weapon))}
                  {renderBatchSummaryCard(
                    `${nextCodaBatch} 批统计`,
                    nextCodaWeapons,
                    'coda',
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 艾尔戈·格拉斯 · 信条武器 5 把总览 */}
          <section className="rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <div className="flex items-center gap-2">
                <h3 className="wf-title-sub text-[var(--text-primary)]">
                  艾尔戈·格拉斯 · 信条武器
                </h3>
                <span className="wf-badge bg-[var(--bg-card)] text-[var(--text-secondary)] tabular-nums">
                  {maxedTenetCount} / 5
                </span>
              </div>
              <span className="wf-meta inline-flex items-center gap-1 text-[var(--text-muted)] tabular-nums">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span>下次轮换 {formatBeijingShortDateTime(tenetNextSwitchMs)}</span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {TENET_VENDOR_WEAPONS.map((weapon) =>
                renderWeaponChip(weapon, liveTenetByKey.get(weapon.key)),
              )}
              {renderBatchSummaryCard('信条统计', TENET_VENDOR_WEAPONS, 'tenet')}
            </div>
          </section>
      </div>
    </ModalShell>
  )
}
