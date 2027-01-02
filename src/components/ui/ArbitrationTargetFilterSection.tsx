import { useMemo, useState } from 'react'
import { Plus, RotateCcw, Sparkles, X } from 'lucide-react'
import { sortMissionTypeLabels } from '../../constants/missionTypeOrder'
import type { ArbitrationFilterTarget } from '../../store/defaultLayouts'
import {
  formatArbitrationTargetLabel,
  getArbitrationTargetSignature,
  isValidArbitrationTarget,
  type ArbitrationFilterOptions,
  type ArbitrationFilterTargetDraft,
} from '../../utils/arbitrationFilter'
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect'

export interface ArbitrationTargetFilterSectionProps {
  targets: readonly ArbitrationFilterTarget[]
  options: ArbitrationFilterOptions
  onAddTarget: (draft: ArbitrationFilterTargetDraft) => void
  onToggleTarget: (id: string) => void
  onRemoveTarget: (id: string) => void
  onClearTargets: () => void
  /** compact 用于卡片右上角设置浮层；modal 用于多日排期总览弹窗 */
  variant?: 'compact' | 'modal'
}

const ANY_VALUE = '__ANY__'

export function ArbitrationTargetFilterSection({
  targets,
  options,
  onAddTarget,
  onToggleTarget,
  onRemoveTarget,
  onClearTargets,
  variant = 'compact',
}: ArbitrationTargetFilterSectionProps) {
  const [selectedPlanet, setSelectedPlanet] = useState<string>(ANY_VALUE)
  const [selectedMission, setSelectedMission] = useState<string>(ANY_VALUE)
  const [selectedNodeCode, setSelectedNodeCode] = useState<string>(ANY_VALUE)
  const [selectedFaction, setSelectedFaction] = useState<string>(ANY_VALUE)

  const enabledCount = useMemo(
    () => targets.filter((t) => t.enabled).length,
    [targets],
  )

  const hasNodeCatalog = options.nodes.length > 0

  // 按顺序联动：星球 → 任务 → 节点 → 阵营
  const planetSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: ANY_VALUE, label: '星球：不限' },
      ...options.planets.map((p) => ({ value: p, label: p })),
    ],
    [options.planets],
  )

  const availableMissionTypes = useMemo(() => {
    if (!hasNodeCatalog) return options.missionTypes
    const set = new Set<string>()
    for (const node of options.nodes) {
      if (selectedPlanet !== ANY_VALUE && node.planetName !== selectedPlanet) {
        continue
      }
      if (selectedFaction !== ANY_VALUE && node.faction !== selectedFaction) {
        continue
      }
      if (node.missionType) set.add(node.missionType)
    }
    return set.size > 0 ? sortMissionTypeLabels(set) : options.missionTypes
  }, [
    hasNodeCatalog,
    options.missionTypes,
    options.nodes,
    selectedFaction,
    selectedPlanet,
  ])

  const missionSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: ANY_VALUE, label: '任务：不限' },
      ...availableMissionTypes.map((m) => ({ value: m, label: m })),
    ],
    [availableMissionTypes],
  )

  const availableNodes = useMemo(() => {
    if (!hasNodeCatalog) return []
    return options.nodes.filter((node) => {
      if (selectedPlanet !== ANY_VALUE && node.planetName !== selectedPlanet) {
        return false
      }
      if (
        selectedMission !== ANY_VALUE &&
        node.missionType !== selectedMission
      ) {
        return false
      }
      if (selectedFaction !== ANY_VALUE && node.faction !== selectedFaction) {
        return false
      }
      return true
    })
  }, [
    hasNodeCatalog,
    options.nodes,
    selectedFaction,
    selectedMission,
    selectedPlanet,
  ])

  const nodeSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: ANY_VALUE, label: '节点：不限' },
      ...availableNodes.map((node) => ({
        value: node.nodeCode,
        label:
          selectedPlanet !== ANY_VALUE
            ? `${node.nodeName}（${node.missionType} · ${node.faction}）`
            : `${node.planetName} · ${node.nodeName}（${node.missionType}）`,
        keywords: node.keywords,
        group: selectedPlanet !== ANY_VALUE ? undefined : node.planetName,
      })),
    ],
    [availableNodes, selectedPlanet],
  )

  const availableFactions = useMemo(() => {
    if (!hasNodeCatalog) return options.factions
    const set = new Set<string>()
    for (const node of options.nodes) {
      if (selectedPlanet !== ANY_VALUE && node.planetName !== selectedPlanet) {
        continue
      }
      if (
        selectedMission !== ANY_VALUE &&
        node.missionType !== selectedMission
      ) {
        continue
      }
      if (
        selectedNodeCode !== ANY_VALUE &&
        node.nodeCode !== selectedNodeCode
      ) {
        continue
      }
      if (node.faction) set.add(node.faction)
    }
    return set.size > 0
      ? Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'))
      : options.factions
  }, [
    hasNodeCatalog,
    options.factions,
    options.nodes,
    selectedMission,
    selectedNodeCode,
    selectedPlanet,
  ])

  const factionSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: ANY_VALUE, label: '阵营：不限' },
      ...availableFactions.map((f) => ({ value: f, label: f })),
    ],
    [availableFactions],
  )

  const selectedNodeObj = useMemo(
    () =>
      selectedNodeCode !== ANY_VALUE
        ? options.nodes.find((n) => n.nodeCode === selectedNodeCode) ?? null
        : null,
    [options.nodes, selectedNodeCode],
  )

  const handlePlanetChange = (nextPlanet: string) => {
    setSelectedPlanet(nextPlanet)
    if (nextPlanet === ANY_VALUE) return

    if (
      selectedNodeObj &&
      selectedNodeObj.planetName !== nextPlanet
    ) {
      setSelectedNodeCode(ANY_VALUE)
    }

    if (hasNodeCatalog) {
      const planetNodes = options.nodes.filter(
        (n) => n.planetName === nextPlanet,
      )
      if (
        selectedMission !== ANY_VALUE &&
        !planetNodes.some((n) => n.missionType === selectedMission)
      ) {
        setSelectedMission(ANY_VALUE)
      }
      if (
        selectedFaction !== ANY_VALUE &&
        !planetNodes.some((n) => n.faction === selectedFaction)
      ) {
        setSelectedFaction(ANY_VALUE)
      }
    }
  }

  const handleMissionChange = (nextMission: string) => {
    setSelectedMission(nextMission)
    if (nextMission === ANY_VALUE) return

    if (selectedNodeObj && selectedNodeObj.missionType !== nextMission) {
      setSelectedNodeCode(ANY_VALUE)
    }

    if (hasNodeCatalog && selectedFaction !== ANY_VALUE) {
      const compatible = options.nodes.some(
        (n) =>
          (selectedPlanet === ANY_VALUE || n.planetName === selectedPlanet) &&
          n.missionType === nextMission &&
          n.faction === selectedFaction,
      )
      if (!compatible) {
        setSelectedFaction(ANY_VALUE)
      }
    }
  }

  const handleNodeChange = (nextNodeCode: string) => {
    setSelectedNodeCode(nextNodeCode)
    if (nextNodeCode === ANY_VALUE) return
    const found = options.nodes.find((n) => n.nodeCode === nextNodeCode)
    if (found) {
      setSelectedPlanet(found.planetName)
      setSelectedMission(found.missionType)
      setSelectedFaction(found.faction)
    }
  }

  const handleFactionChange = (nextFaction: string) => {
    setSelectedFaction(nextFaction)
    if (nextFaction === ANY_VALUE) return

    if (selectedNodeObj && selectedNodeObj.faction !== nextFaction) {
      setSelectedNodeCode(ANY_VALUE)
    }
  }

  const draftTarget = useMemo<ArbitrationFilterTargetDraft>(() => {
    if (selectedNodeObj) {
      return {
        planetName: selectedNodeObj.planetName,
        nodeCode: selectedNodeObj.nodeCode,
        nodeName: selectedNodeObj.nodeName,
      }
    }
    return {
      ...(selectedPlanet !== ANY_VALUE ? { planetName: selectedPlanet } : {}),
      ...(selectedMission !== ANY_VALUE ? { missionType: selectedMission } : {}),
      ...(selectedFaction !== ANY_VALUE ? { faction: selectedFaction } : {}),
    }
  }, [selectedFaction, selectedMission, selectedNodeObj, selectedPlanet])

  const canAddDraft = isValidArbitrationTarget(draftTarget)
  const draftPreviewLabel = canAddDraft
    ? formatArbitrationTargetLabel(draftTarget)
    : null

  const draftAlreadyExistsEnabled = useMemo(() => {
    if (!canAddDraft) return false
    const sig = getArbitrationTargetSignature(draftTarget)
    return targets.some(
      (t) => t.enabled && getArbitrationTargetSignature(t) === sig,
    )
  }, [canAddDraft, draftTarget, targets])

  const handleSubmitDraft = () => {
    if (!canAddDraft) return
    onAddTarget(draftTarget)
    setSelectedPlanet(ANY_VALUE)
    setSelectedMission(ANY_VALUE)
    setSelectedNodeCode(ANY_VALUE)
    setSelectedFaction(ANY_VALUE)
  }

  const isCompact = variant === 'compact'

  return (
    <div className="space-y-2.5">
      {/* 标题行 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles
            className="h-3.5 w-3.5 shrink-0 text-[var(--highlight-text)]"
            aria-hidden="true"
          />
          <span className="wf-body font-semibold text-[var(--text-primary)]">
            目标关注
          </span>
          {targets.length > 0 && (
            <span className="wf-micro rounded-full bg-[var(--highlight-soft)] px-1.5 py-0.5 text-[var(--highlight-text)] tabular-nums">
              {enabledCount}/{targets.length}
            </span>
          )}
        </div>

        {targets.length > 0 && (
          <button
            type="button"
            onClick={onClearTargets}
            title="清空全部关注目标"
            className="wf-meta inline-flex h-6 cursor-pointer items-center gap-1 rounded-full px-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>清空</span>
          </button>
        )}
      </div>

      {/* 四维按序横排筛选：星球 → 任务 → 节点 → 阵营，一次添加组合目标 */}
      {isCompact ? (
        <div className="space-y-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2">
          <div className="grid grid-cols-2 gap-1.5">
            <SearchableSelect
              size="sm"
              value={selectedPlanet}
              options={planetSelectOptions}
              onChange={handlePlanetChange}
              placeholder="星球"
              ariaLabel="选择目标星球"
              popoverClassName="min-w-[168px]"
            />
            <SearchableSelect
              size="sm"
              value={selectedMission}
              options={missionSelectOptions}
              onChange={handleMissionChange}
              placeholder="任务"
              ariaLabel="选择目标任务类型"
              popoverAlign="end"
              popoverClassName="min-w-[168px]"
            />
            <SearchableSelect
              size="sm"
              value={selectedNodeCode}
              options={nodeSelectOptions}
              onChange={handleNodeChange}
              placeholder="节点"
              ariaLabel="选择目标节点"
              disabled={!hasNodeCatalog}
              popoverClassName="min-w-[230px]"
            />
            <SearchableSelect
              size="sm"
              value={selectedFaction}
              options={factionSelectOptions}
              onChange={handleFactionChange}
              placeholder="阵营"
              ariaLabel="选择目标阵营"
              popoverAlign="end"
              popoverClassName="min-w-[168px]"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="wf-meta min-w-0 truncate text-[var(--text-secondary)]">
              {draftPreviewLabel
                ? `组合：${draftPreviewLabel}`
                : '选择星球/任务/节点/阵营'}
            </span>
            <button
              type="button"
              disabled={!canAddDraft || draftAlreadyExistsEnabled}
              onClick={handleSubmitDraft}
              className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-item)] bg-[var(--accent-solid)] px-2.5 font-semibold text-[var(--accent-on-solid)] transition-colors hover:bg-[var(--accent-solid-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{draftAlreadyExistsEnabled ? '已添加' : '添加目标'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2">
          <div className="grid grid-cols-2 items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.95fr)_auto]">
            <SearchableSelect
              size="sm"
              value={selectedPlanet}
              options={planetSelectOptions}
              onChange={handlePlanetChange}
              placeholder="星球"
              ariaLabel="选择目标星球"
            />
            <SearchableSelect
              size="sm"
              value={selectedMission}
              options={missionSelectOptions}
              onChange={handleMissionChange}
              placeholder="任务"
              ariaLabel="选择目标任务类型"
            />
            <SearchableSelect
              size="sm"
              value={selectedNodeCode}
              options={nodeSelectOptions}
              onChange={handleNodeChange}
              placeholder="节点"
              ariaLabel="选择目标节点"
              disabled={!hasNodeCatalog}
              popoverClassName="min-w-[220px]"
            />
            <SearchableSelect
              size="sm"
              value={selectedFaction}
              options={factionSelectOptions}
              onChange={handleFactionChange}
              placeholder="阵营"
              ariaLabel="选择目标阵营"
              popoverAlign="end"
            />
            <button
              type="button"
              disabled={!canAddDraft || draftAlreadyExistsEnabled}
              onClick={handleSubmitDraft}
              title={
                draftPreviewLabel
                  ? `添加组合目标：${draftPreviewLabel}`
                  : '请先选择至少一项条件'
              }
              className="wf-meta col-span-2 inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-item)] bg-[var(--accent-solid)] px-2.5 font-semibold text-[var(--accent-on-solid)] transition-colors hover:bg-[var(--accent-solid-hover)] disabled:cursor-not-allowed disabled:opacity-45 sm:col-span-1"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {draftAlreadyExistsEnabled
                  ? '已添加'
                  : draftPreviewLabel
                    ? `添加 · ${draftPreviewLabel}`
                    : '添加目标'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 已添加目标列表（点击独立开关，多目标取并集） */}
      {targets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {targets.map((target) => {
            const label = formatArbitrationTargetLabel(target)
            return (
              <div
                key={target.id}
                className={`inline-flex max-w-full items-center gap-1 rounded-full border pl-2.5 pr-1 py-0.5 transition-colors ${
                  target.enabled
                    ? 'border-[var(--highlight-border)] bg-[var(--highlight-soft)] text-[var(--highlight-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-muted)]'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={target.enabled}
                  onClick={() => onToggleTarget(target.id)}
                  title={
                    target.enabled
                      ? `点击停用「${label}」`
                      : `点击启用「${label}」`
                  }
                  className={`wf-meta min-w-0 cursor-pointer truncate font-semibold ${
                    target.enabled ? '' : 'line-through opacity-75'
                  }`}
                >
                  {label}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveTarget(target.id)}
                  aria-label={`移除目标 ${label}`}
                  className="inline-flex h-4.5 w-4.5 shrink-0 cursor-pointer items-center justify-center rounded-full text-current opacity-70 transition-opacity hover:bg-black/[0.08] hover:opacity-100 dark:hover:bg-white/[0.12]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
