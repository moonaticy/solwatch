import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
} from 'react'
import { Check, Palette, Pencil, Plus, Trash2 } from 'lucide-react'
import { AnimatedCopyIcon } from '../icons/AnimatedToolIcons'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  PALETTE_PRESETS,
  PALETTE_PRESET_MAP,
  inferBasePresetId,
  isBuiltinPaletteId,
  isValidHexColor,
  normalizeHexColor,
  resolveActivePaletteTokens,
  type CustomPalette,
  type PaletteSeeds,
  type ThemeStyleOptions,
} from '../../theme/palettes'
import { GlideSelect, type GlideSelectOption } from '../ui/GlideSelect'

interface ThemePaletteSectionProps {
  isDrawerOpen: boolean
  onColorInteract?: () => void
}

type SeedFieldKey = 'bgColor' | 'structureColor' | 'accentColor'

const SEED_FIELD_META: ReadonlyArray<{
  key: SeedFieldKey
  label: string
}> = [
  { key: 'bgColor', label: '背景基调' },
  { key: 'structureColor', label: '主交互色' },
  { key: 'accentColor', label: '点睛辅色' },
]

const FIXED_STYLE_OPTIONS: ThemeStyleOptions = {
  paletteMood: 'crisp',
  surfaceTint: 'subtle',
  semanticToneMode: 'vivid',
}

function PaletteDots({
  bg,
  primary,
  highlight,
}: {
  bg: string
  primary: string
  highlight: string
}) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center gap-1"
    >
      <span
        className="h-3.5 w-3.5 rounded-full ring-1 ring-black/14 dark:ring-white/22"
        style={{ backgroundColor: bg }}
      />
      <span
        className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10 dark:ring-white/15"
        style={{ backgroundColor: primary }}
      />
      <span
        className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10 dark:ring-white/15"
        style={{ backgroundColor: highlight }}
      />
    </span>
  )
}

export const ThemePaletteSection = memo(function ThemePaletteSection({
  isDrawerOpen,
  onColorInteract,
}: ThemePaletteSectionProps) {
  const nameInputId = useId()
  const templateSelectId = useId()

  const themeMode = useLayoutStore((s) => s.themeMode)
  const activePaletteId = useLayoutStore((s) => s.activePaletteId)
  const customPalettes = useLayoutStore((s) => s.customPalettes)
  const setActivePaletteId = useLayoutStore((s) => s.setActivePaletteId)
  const addCustomPalette = useLayoutStore((s) => s.addCustomPalette)
  const updateCustomPalette = useLayoutStore((s) => s.updateCustomPalette)
  const deleteCustomPalette = useLayoutStore((s) => s.deleteCustomPalette)
  const setDraftPaletteSeeds = useLayoutStore((s) => s.setDraftPaletteSeeds)

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  )

  // 编辑器状态：null=关闭，'new'=新建，string=编辑对应 customPalette.id
  const [editingTarget, setEditingTarget] = useState<string | null>(null)
  const [templateId, setTemplateId] = useState<string>('sakura')
  const [nameDraft, setNameDraft] = useState<string>('')
  const [copiedHexKey, setCopiedHexKey] = useState<SeedFieldKey | null>(null)
  const [hoveredCopyKey, setHoveredCopyKey] = useState<SeedFieldKey | null>(null)
  const copyHexTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyHexTimerRef.current !== null) {
        window.clearTimeout(copyHexTimerRef.current)
      }
    }
  }, [])

  const handleCopyHex = async (fieldKey: SeedFieldKey, hex: string) => {
    let ok = false
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      try {
        await navigator.clipboard.writeText(hex)
        ok = true
      } catch {
        ok = false
      }
    }
    if (!ok && typeof document !== 'undefined') {
      const ta = document.createElement('textarea')
      ta.value = hex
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
      setCopiedHexKey(fieldKey)
      if (copyHexTimerRef.current !== null) {
        window.clearTimeout(copyHexTimerRef.current)
      }
      copyHexTimerRef.current = window.setTimeout(() => {
        setCopiedHexKey((cur) => (cur === fieldKey ? null : cur))
        copyHexTimerRef.current = null
      }, 1500)
    }
  }
  const [seedsDraft, setSeedsDraft] = useState<PaletteSeeds>(() => ({
    bgColor: PALETTE_PRESET_MAP.sakura.bgColor,
    structureColor: PALETTE_PRESET_MAP.sakura.structureColor,
    accentColor: PALETTE_PRESET_MAP.sakura.accentColor,
    basePresetId: 'sakura',
  }))
  const [hexInputs, setHexInputs] = useState<Record<SeedFieldKey, string>>({
    bgColor: PALETTE_PRESET_MAP.sakura.bgColor.slice(1),
    structureColor: PALETTE_PRESET_MAP.sakura.structureColor.slice(1),
    accentColor: PALETTE_PRESET_MAP.sakura.accentColor.slice(1),
  })

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) =>
      setSystemPrefersDark(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // 抽屉关闭时自动退出编辑态并安全回滚实时预览草稿
  useEffect(() => {
    if (!isDrawerOpen && editingTarget !== null) {
      setEditingTarget(null)
      setDraftPaletteSeeds(null)
    }
  }, [isDrawerOpen, editingTarget, setDraftPaletteSeeds])

  // 组件卸载时确保清理草稿预览
  useEffect(() => {
    return () => {
      useLayoutStore.getState().setDraftPaletteSeeds(null)
    }
  }, [])

  const isPreviewDark =
    themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark)
  const previewMode: 'light' | 'dark' = isPreviewDark ? 'dark' : 'light'

  const swatchMap = useMemo(() => {
    const map = new Map<
      string,
      { bg: string; primary: string; highlight: string }
    >()
    for (const preset of PALETTE_PRESETS) {
      const resolved = resolveActivePaletteTokens(
        preset.id,
        customPalettes,
        previewMode,
        null,
        FIXED_STYLE_OPTIONS,
      )
      map.set(preset.id, {
        bg: resolved.bgCanvas,
        primary: resolved.accent,
        highlight: resolved.highlight,
      })
    }
    for (const palette of customPalettes) {
      const resolved = resolveActivePaletteTokens(
        palette.id,
        customPalettes,
        previewMode,
        null,
        FIXED_STYLE_OPTIONS,
      )
      map.set(palette.id, {
        bg: resolved.bgCanvas,
        primary: resolved.accent,
        highlight: resolved.highlight,
      })
    }
    return map
  }, [customPalettes, previewMode])

  const templateOptions = useMemo<GlideSelectOption<string>[]>(
    () => [
      ...PALETTE_PRESETS.map((preset) => ({
        value: preset.id,
        label: preset.name,
        tag: '预设',
      })),
      ...customPalettes.map((cp) => ({
        value: cp.id,
        label: cp.name,
        tag: '自定义',
      })),
    ],
    [customPalettes],
  )

  const getSeedsByPaletteId = (id: string): PaletteSeeds => {
    if (isBuiltinPaletteId(id)) {
      const p = PALETTE_PRESET_MAP[id]
      return {
        bgColor: p.bgColor,
        structureColor: p.structureColor,
        accentColor: p.accentColor,
        basePresetId: p.id,
      }
    }
    const custom = customPalettes.find((item) => item.id === id)
    if (custom) {
      const basePresetId = inferBasePresetId(custom)
      return {
        bgColor: custom.bgColor,
        structureColor: custom.structureColor,
        accentColor: custom.accentColor,
        ...(basePresetId ? { basePresetId } : {}),
      }
    }
    const fallback = PALETTE_PRESET_MAP.sakura
    return {
      bgColor: fallback.bgColor,
      structureColor: fallback.structureColor,
      accentColor: fallback.accentColor,
      basePresetId: fallback.id,
    }
  }

  const syncEditorSeeds = (next: PaletteSeeds) => {
    setSeedsDraft(next)
    setHexInputs({
      bgColor: next.bgColor.slice(1),
      structureColor: next.structureColor.slice(1),
      accentColor: next.accentColor.slice(1),
    })
    setDraftPaletteSeeds(next)
  }

  const openCreateEditor = () => {
    onColorInteract?.()
    const baseId = activePaletteId
    const baseSeeds = getSeedsByPaletteId(baseId)
    setEditingTarget('new')
    setTemplateId(baseId)
    setNameDraft(`自定义配色 ${customPalettes.length + 1}`)
    syncEditorSeeds(baseSeeds)
  }

  const openEditCustom = (palette: CustomPalette) => {
    onColorInteract?.()
    const basePresetId = inferBasePresetId(palette)
    setEditingTarget(palette.id)
    setTemplateId(palette.id)
    setNameDraft(palette.name)
    syncEditorSeeds({
      bgColor: palette.bgColor,
      structureColor: palette.structureColor,
      accentColor: palette.accentColor,
      ...(basePresetId ? { basePresetId } : {}),
    })
  }

  const handleCancelEditor = () => {
    setEditingTarget(null)
    setDraftPaletteSeeds(null)
  }

  const handleTemplateChange = (nextTemplateId: string) => {
    onColorInteract?.()
    setTemplateId(nextTemplateId)
    const nextSeeds = getSeedsByPaletteId(nextTemplateId)
    syncEditorSeeds(nextSeeds)
  }

  const handleColorPickerChange = (key: SeedFieldKey, rawValue: string) => {
    onColorInteract?.()
    const normalized = normalizeHexColor(rawValue, seedsDraft[key])
    const nextSeeds: PaletteSeeds = { ...seedsDraft, [key]: normalized }
    setSeedsDraft(nextSeeds)
    setHexInputs((prev) => ({ ...prev, [key]: normalized.slice(1) }))
    setDraftPaletteSeeds(nextSeeds)
  }

  const handleHexInputChange = (key: SeedFieldKey, rawValue: string) => {
    onColorInteract?.()
    const cleaned = rawValue
      .replace(/[^0-9a-fA-F]/g, '')
      .slice(0, 6)
      .toUpperCase()
    setHexInputs((prev) => ({ ...prev, [key]: cleaned }))
    if (isValidHexColor(cleaned)) {
      const nextSeeds: PaletteSeeds = { ...seedsDraft, [key]: `#${cleaned}` }
      setSeedsDraft(nextSeeds)
      setDraftPaletteSeeds(nextSeeds)
    }
  }

  const handleHexPaste = (
    key: SeedFieldKey,
    e: ClipboardEvent<HTMLInputElement>,
  ) => {
    const pasted = e.clipboardData.getData('text')
    if (!pasted) return
    const hexOnly = pasted.replace(/[^0-9a-fA-F]/g, '').toUpperCase()
    if (!hexOnly) return
    e.preventDefault()
    const expanded =
      hexOnly.length === 3
        ? hexOnly
            .split('')
            .map((ch) => ch + ch)
            .join('')
        : hexOnly.slice(0, 6)
    handleHexInputChange(key, expanded)
  }

  const handleHexInputBlur = (key: SeedFieldKey) => {
    if (!isValidHexColor(hexInputs[key])) {
      setHexInputs((prev) => ({ ...prev, [key]: seedsDraft[key].slice(1) }))
    }
  }

  const handleSaveEditor = () => {
    if (editingTarget === 'new') {
      const finalName =
        nameDraft.trim() || `自定义配色 ${customPalettes.length + 1}`
      addCustomPalette({
        name: finalName,
        ...seedsDraft,
      })
    } else if (editingTarget) {
      updateCustomPalette(editingTarget, {
        name: nameDraft.trim() || '自定义配色',
        ...seedsDraft,
      })
      setActivePaletteId(editingTarget)
    }
    setEditingTarget(null)
  }

  const handleSelectPalette = (id: string) => {
    onColorInteract?.()
    if (editingTarget !== null) {
      setEditingTarget(null)
    }
    setActivePaletteId(id)
  }

  const handleDeleteCustom = (id: string) => {
    if (editingTarget === id) {
      setEditingTarget(null)
    }
    deleteCustomPalette(id)
  }

  const isEditorOpen = editingTarget !== null

  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-2">
        <Palette className="h-4 w-4 text-[var(--accent)]" />
        <h3 className="wf-title-sub text-[var(--text-primary)]">
          主题配色
        </h3>
      </div>

      {/* 5 套内置预设 + 多套用户自定义配色 + 添加配色磁贴 */}
      <div
        role="radiogroup"
        aria-label="主题配色"
        className="grid grid-cols-2 gap-2"
      >
        {PALETTE_PRESETS.map((preset) => {
          const active = activePaletteId === preset.id && !isEditorOpen
          const swatch = swatchMap.get(preset.id)
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelectPalette(preset.id)}
              className={`flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] border px-2.5 py-2.5 text-left transition ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <PaletteDots
                bg={swatch?.bg ?? preset.bgColor}
                primary={swatch?.primary ?? preset.structureColor}
                highlight={swatch?.highlight ?? preset.accentColor}
              />
              <span
                className={`wf-body min-w-0 flex-1 truncate ${
                  active
                    ? 'font-semibold text-[var(--text-primary)]'
                    : 'font-normal text-[var(--text-secondary)]'
                }`}
              >
                {preset.name}
              </span>
            </button>
          )
        })}

        {customPalettes.map((palette) => {
          const active = activePaletteId === palette.id && !isEditorOpen
          const isBeingEdited = editingTarget === palette.id
          const swatch = swatchMap.get(palette.id)
          return (
            <div
              key={palette.id}
              className={`group relative flex items-center rounded-[var(--radius-item)] border transition ${
                active || isBeingEdited
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-ring)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelectPalette(palette.id)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] py-2.5 pl-2.5 pr-12 text-left"
              >
                <PaletteDots
                  bg={swatch?.bg ?? palette.bgColor}
                  primary={swatch?.primary ?? palette.structureColor}
                  highlight={swatch?.highlight ?? palette.accentColor}
                />
                <span
                  className={`wf-body min-w-0 flex-1 truncate ${
                    active || isBeingEdited
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'font-normal text-[var(--text-secondary)]'
                  }`}
                >
                  {palette.name}
                </span>
              </button>

              {/* 悬停或选中态露出极简编辑/删除圆钮 */}
              <div
                className={`absolute right-1.5 flex items-center gap-0.5 transition-opacity ${
                  active || isBeingEdited
                    ? 'opacity-100'
                    : 'opacity-0 focus-within:opacity-100 group-hover:opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openEditCustom(palette)}
                  aria-label={`编辑${palette.name}`}
                  title="编辑配色"
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-card)]/90 text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)] transition hover:text-[var(--accent)]"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCustom(palette.id)}
                  aria-label={`删除${palette.name}`}
                  title="删除配色"
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-card)]/90 text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)] transition hover:text-[var(--status-danger-text)]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          )
        })}

        {/* 末尾添加配色磁贴 */}
        <button
          type="button"
          onClick={openCreateEditor}
          aria-expanded={editingTarget === 'new'}
          className={`wf-body flex cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-item)] border border-dashed px-2.5 py-2.5 font-semibold transition ${
            editingTarget === 'new'
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>添加配色</span>
        </button>
      </div>

      {/* 抽屉内联配色编辑器（平滑展开，实时预览不遮挡背后看板） */}
      <div
        className="wf-collapse"
        data-open={isEditorOpen}
        aria-hidden={!isEditorOpen}
      >
        <div className="wf-collapse-inner">
          <div className="mt-1 space-y-3 rounded-[var(--radius-panel)] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3">
            {/* 1. 基础配色模板（GlideSelect） */}
            <div className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
              <label
                htmlFor={templateSelectId}
                className="wf-body font-semibold text-[var(--text-secondary)]"
              >
                基础模板
              </label>
              <GlideSelect<string>
                id={templateSelectId}
                size="sm"
                fullWidth
                value={templateId}
                options={templateOptions}
                onChange={handleTemplateChange}
                ariaLabel="选择基础配色模板"
              />
            </div>

            {/* 2. 配色名称 */}
            <div className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
              <label
                htmlFor={nameInputId}
                className="wf-body font-semibold text-[var(--text-secondary)]"
              >
                配色名称
              </label>
              <input
                id={nameInputId}
                name="customPaletteName"
                type="text"
                maxLength={24}
                value={nameDraft}
                tabIndex={isEditorOpen ? 0 : -1}
                placeholder="自定义配色"
                onChange={(e) => setNameDraft(e.target.value)}
                className="wf-body h-8 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-ring)]"
              />
            </div>

            {/* 3. 三色独立定制（背景基调 / 主交互色 / 点睛辅色） */}
            <div className="space-y-2 pt-0.5">
              {SEED_FIELD_META.map((field) => {
                const currentHex = seedsDraft[field.key]
                return (
                  <div
                    key={field.key}
                    className="grid grid-cols-[4.5rem_auto_1fr] items-center gap-2"
                  >
                    <span className="wf-body font-semibold text-[var(--text-primary)]">
                      {field.label}
                    </span>

                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border-strong)] shadow-2xs focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]"
                      style={{ backgroundColor: currentHex }}
                    >
                      <input
                        id={`custom-palette-color-${field.key}`}
                        name={`customPaletteColor_${field.key}`}
                        type="color"
                        value={currentHex}
                        aria-label={`选择${field.label}`}
                        tabIndex={isEditorOpen ? 0 : -1}
                        onChange={(e) =>
                          handleColorPickerChange(field.key, e.target.value)
                        }
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </label>

                    <div className="flex h-8 items-center rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-2.5 pr-1 focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--accent-ring)]">
                      <span className="wf-body select-none font-mono font-semibold text-[var(--text-muted)]">
                        #
                      </span>
                      <input
                        id={`custom-palette-hex-${field.key}`}
                        name={`customPaletteHex_${field.key}`}
                        type="text"
                        inputMode="text"
                        value={hexInputs[field.key]}
                        tabIndex={isEditorOpen ? 0 : -1}
                        aria-label={`${field.label} HEX 色值`}
                        onChange={(e) =>
                          handleHexInputChange(field.key, e.target.value)
                        }
                        onPaste={(e) => handleHexPaste(field.key, e)}
                        onBlur={() => handleHexInputBlur(field.key)}
                        className="wf-body min-w-0 flex-1 bg-transparent pl-1 font-mono font-semibold tracking-wider text-[var(--text-primary)] outline-none"
                      />
                      <button
                        type="button"
                        tabIndex={isEditorOpen ? 0 : -1}
                        onClick={() => void handleCopyHex(field.key, currentHex)}
                        onMouseEnter={() => setHoveredCopyKey(field.key)}
                        onMouseLeave={() =>
                          setHoveredCopyKey((cur) =>
                            cur === field.key ? null : cur,
                          )
                        }
                        title={
                          copiedHexKey === field.key
                            ? '已复制色值'
                            : `复制 ${currentHex}`
                        }
                        aria-label={
                          copiedHexKey === field.key
                            ? `已复制${field.label}色值`
                            : `复制${field.label} HEX 色值 ${currentHex}`
                        }
                        className={`inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-chip)] transition-colors ${
                          copiedHexKey === field.key
                            ? 'text-[var(--status-success-text)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <AnimatedCopyIcon
                          size={13}
                          strokeWidth={1.75}
                          copied={copiedHexKey === field.key}
                          active={hoveredCopyKey === field.key}
                        />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* 底部操作：取消安全回滚 / 保存配色 */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                tabIndex={isEditorOpen ? 0 : -1}
                onClick={handleCancelEditor}
                className="wf-body inline-flex h-8 cursor-pointer items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              >
                取消
              </button>
              <button
                type="button"
                tabIndex={isEditorOpen ? 0 : -1}
                onClick={handleSaveEditor}
                className="wf-body inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-solid)] px-4 font-semibold text-[var(--accent-on-solid)] shadow-2xs transition hover:bg-[var(--accent-solid-hover)]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>保存配色</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
})
