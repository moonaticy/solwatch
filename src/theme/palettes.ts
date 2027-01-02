/**
 * M11-Phase 1 下一代 OKLCH 配色与编辑级游戏语义色引擎（零外部依赖）
 * - 88% 纯净同色相 4 阶中性表面（--bg-canvas / --bg-card / --bg-panel / --bg-panel-hover），
 *   浅色模式严格保持 OKLCH 明度单调（L_card > L_panel ≈ L_canvas > L_panel_hover），压暗保色度不发脏；
 * - 深色模式解除饱和度死锁，深林绿/午夜蓝等深色种子完整保留深邃氛围；
 * - 全量文本、实心主色与悬停态采用 OKLCH 保色相二分对比度求解器（高明黄区间压暗自动微偏暖琥珀 H - 12° 避开泥巴色）；
 * - 8 组编辑级游戏语义色 + 3 组低饱和状态语义色 + 3 项克制可控风格参数（paletteMood / surfaceTint / semanticToneMode）；
 * - 向下 100% 兼容既有 3 色种子字段名（bgColor / structureColor / accentColor）与旧版存档。
 */

export type BuiltinPaletteId =
  | 'sakura'
  | 'sakuraTeal'
  | 'celadon'
  | 'xuan'
  | 'graphite'

/** 色彩风格映射：通透（crisp） / 莫兰迪（editorial） / 极简墨韵（mono） */
export type PaletteMood = 'crisp' | 'editorial' | 'mono'

/** 表面染色浓度：净白/纯黑（clean） / 轻韵（subtle，默认） / 浓郁（rich） */
export type SurfaceTint = 'clean' | 'subtle' | 'rich'

/** 语义色适配模式：经典辨识（vivid） / 主题融合（harmonized） / 极简低噪（minimal） */
export type SemanticToneMode = 'vivid' | 'harmonized' | 'minimal'

export interface ThemeStyleOptions {
  paletteMood?: PaletteMood
  surfaceTint?: SurfaceTint
  semanticToneMode?: SemanticToneMode | null
}

export const DEFAULT_PALETTE_ID: BuiltinPaletteId = 'sakura'
export const DEFAULT_PALETTE_MOOD: PaletteMood = 'crisp'
export const DEFAULT_SURFACE_TINT: SurfaceTint = 'subtle'
export const THEME_CACHE_STORAGE_KEY = 'wf-status-hub-theme-cache-v1'

export const BUILTIN_PALETTE_IDS: readonly BuiltinPaletteId[] = [
  'sakura',
  'sakuraTeal',
  'celadon',
  'xuan',
  'graphite',
]

export const PALETTE_MOOD_VALUES: readonly PaletteMood[] = [
  'crisp',
  'editorial',
  'mono',
]

export const SURFACE_TINT_VALUES: readonly SurfaceTint[] = [
  'clean',
  'subtle',
  'rich',
]

export const SEMANTIC_TONE_MODES: readonly SemanticToneMode[] = [
  'vivid',
  'harmonized',
  'minimal',
]

export function isPaletteMood(val: unknown): val is PaletteMood {
  return (
    typeof val === 'string' &&
    (PALETTE_MOOD_VALUES as readonly string[]).includes(val)
  )
}

export function isSurfaceTint(val: unknown): val is SurfaceTint {
  return (
    typeof val === 'string' &&
    (SURFACE_TINT_VALUES as readonly string[]).includes(val)
  )
}

export function isSemanticToneMode(val: unknown): val is SemanticToneMode {
  return (
    typeof val === 'string' &&
    (SEMANTIC_TONE_MODES as readonly string[]).includes(val)
  )
}

/**
 * 全站统一默认语义色适配模式为经典辨识（vivid）
 */
export function getRecommendedSemanticToneMode(
  _paletteId: string,
): SemanticToneMode {
  return 'vivid'
}

export function resolveEffectiveSemanticToneMode(
  paletteId: string,
  override: SemanticToneMode | null | undefined,
): SemanticToneMode {
  if (isSemanticToneMode(override)) {
    return override
  }
  return getRecommendedSemanticToneMode(paletteId)
}

export interface PaletteSeeds {
  /** 色号 1：背景基调（88% 纯净中性 4 阶表面） */
  bgColor: string
  /** 色号 2：主交互色（9% 按钮/开关/激活态/卡片图标） */
  structureColor: string
  /** 色号 3：点睛辅色（3% 印章级高价值游戏标签） */
  accentColor: string
  /** 可选：克隆自某内置预设的 ID，用于保留未改色区域的浅/深双态校准色值 */
  basePresetId?: BuiltinPaletteId
}

export interface CustomPalette extends PaletteSeeds {
  id: string
  name: string
}

export interface BuiltinPalettePreset extends PaletteSeeds {
  id: BuiltinPaletteId
  name: string
  overrides?: {
    light?: Partial<ResolvedThemeTokens>
    dark?: Partial<ResolvedThemeTokens>
  }
}

export type EditorialSemanticKey =
  | 'amber'
  | 'copper'
  | 'gold'
  | 'indigo'
  | 'warm'
  | 'sky'
  | 'emerald'
  | 'violet'
  | 'crimson'
  | 'steel'

export interface SemanticHueTokens {
  solid: string
  text: string
}

export interface StatusColorTokens {
  bg: string
  bgHover: string
  border: string
  text: string
  dot: string
}

export interface ResolvedThemeTokens {
  /* 88% 纯净中性 5 阶表面（L0 画布 / L1 主卡 / L2 子栏 / L3 嵌套条目 / 悬停） */
  bgCanvas: string
  bgCard: string
  bgPanel: string
  bgItem: string
  bgPanelHover: string
  bgHeader: string

  /* 文本与 3 阶中性发丝边框 */
  textPrimary: string
  textSecondary: string
  textMuted: string
  borderHairline: string
  borderSubtle: string
  borderStrong: string

  /* 9% 主交互色层（色号 2 派生） */
  accent: string
  accentSolid: string
  accentSolidHover: string
  accentHover: string
  accentText: string
  accentOnSolid: string
  accentSoft: string
  accentSoftHover: string
  accentBorder: string
  accentRing: string

  /* 3% 点睛辅色层（色号 3 派生，印章级高价值点缀） */
  highlight: string
  highlightText: string
  highlightSoft: string
  highlightBorder: string

  /* 中性滚动条 */
  scrollbarThumb: string
  scrollbarThumbHover: string

  /* 主题色温和声锚点（供 harmonized 模式 color-mix(in oklch, ...) 轻微色温靠拢） */
  themeHarmonyTint: string

  /* 8 组 OKLCH 校准的编辑级游戏语义色基础值 */
  semantics: Record<EditorialSemanticKey, SemanticHueTokens>

  /* 3 组独立低饱和状态语义色（严禁错绑 --accent-text） */
  statusWarning: StatusColorTokens
  statusDanger: StatusColorTokens
  statusSuccess: StatusColorTokens
}

export const PALETTE_PRESETS: readonly BuiltinPalettePreset[] = [
  {
    id: 'sakura',
    name: '樱落粉',
    bgColor: '#F5F5F7',
    structureColor: '#E63B70',
    accentColor: '#8E67A3',
    overrides: {
      light: {
        bgCanvas: '#F5F5F7',
        bgCard: '#FFFFFF',
        bgPanel: '#EFEFF3',
        bgItem: '#FFFFFF',
        bgPanelHover: '#E6E6EC',
        textPrimary: '#1D1D1F',
        textSecondary: '#64646A',
        textMuted: '#787880',
        accent: '#E63B70',
        accentSolid: '#D43264',
        accentSolidHover: '#BD2856',
        accentHover: '#C92C5D',
        accentText: '#BE2455',
        accentOnSolid: '#FFFFFF',
        highlight: '#8E67A3',
        highlightText: '#734C88',
      },
      dark: {
        bgCanvas: '#0A0A0D',
        bgCard: '#141418',
        bgPanel: '#1C1C22',
        bgItem: '#23242B',
        bgPanelHover: '#2A2B34',
        textPrimary: '#F5F5F7',
        textSecondary: '#B0B2BA',
        textMuted: '#8C8E98',
        accent: '#F472B6',
        /* 保留经典沉稳深玫红底 + 纯白字 */
        accentSolid: '#BA4C84',
        accentSolidHover: '#A63D73',
        accentHover: '#F994C8',
        accentText: '#F472B6',
        accentOnSolid: '#FFFFFF',
        highlight: '#C49AD8',
        highlightText: '#D2AEE3',
      },
    },
  },
  {
    id: 'sakuraTeal',
    name: '晴空蔚蓝',
    bgColor: '#F6F8FA',
    structureColor: '#4B79C6',
    accentColor: '#3D8B99',
    overrides: {
      light: {
        bgCanvas: '#F6F8FA',
        bgCard: '#FFFFFF',
        bgPanel: '#EEF2F7',
        bgItem: '#FFFFFF',
        bgPanelHover: '#E4EAF2',
        textPrimary: '#161B22',
        textSecondary: '#57606A',
        textMuted: '#6E7781',
        accent: '#4B79C6',
        accentSolid: '#3B68B5',
        accentSolidHover: '#2F58A0',
        accentHover: '#3562AE',
        accentText: '#2D5AA3',
        accentOnSolid: '#FFFFFF',
        highlight: '#3D8B99',
        highlightText: '#256975',
      },
      dark: {
        bgCanvas: '#090B0F',
        bgCard: '#12151C',
        bgPanel: '#1A1E28',
        bgItem: '#222734',
        bgPanelHover: '#2A3040',
        textPrimary: '#F0F3F8',
        textSecondary: '#A8B1C2',
        textMuted: '#858FA1',
        accent: '#7DA8EE',
        accentSolid: '#3A64A8',
        accentSolidHover: '#4672BA',
        accentHover: '#92B7F2',
        accentText: '#8BB4F2',
        accentOnSolid: '#FFFFFF',
        highlight: '#67B7C4',
        highlightText: '#85CCD7',
      },
    },
  },
  {
    id: 'celadon',
    name: '黛青紫韵',
    bgColor: '#EFF4F2',
    structureColor: '#4A746E',
    accentColor: '#8E67A3',
    overrides: {
      light: {
        bgCanvas: '#EFF4F2',
        bgCard: '#FBFDFC',
        bgPanel: '#E7EFEC',
        bgItem: '#FBFDFC',
        bgPanelHover: '#DCE7E3',
        textPrimary: '#1B2422',
        textSecondary: '#576662',
        textMuted: '#6F7E7A',
        accent: '#4A746E',
        accentSolid: '#4A746E',
        accentSolidHover: '#3C615C',
        accentHover: '#3C615C',
        accentText: '#3A615C',
        accentOnSolid: '#FFFFFF',
        highlight: '#8E67A3',
        highlightText: '#734C88',
      },
      dark: {
        bgCanvas: '#0A0E0D',
        bgCard: '#131918',
        bgPanel: '#1B2321',
        bgItem: '#232C2A',
        bgPanelHover: '#2B3634',
        textPrimary: '#F2F6F5',
        textSecondary: '#AAB8B4',
        textMuted: '#879692',
        accent: '#6FA89F',
        accentSolid: '#6FA89F',
        accentSolidHover: '#82B7AF',
        accentHover: '#87BBB3',
        accentText: '#7EB5AC',
        accentOnSolid: '#0F1A18',
        highlight: '#B898C8',
        highlightText: '#CAAED8',
      },
    },
  },
  {
    id: 'xuan',
    name: '绀青朱砂',
    bgColor: '#F6F3EC',
    structureColor: '#1E4663',
    accentColor: '#CC3B2E',
    overrides: {
      light: {
        bgCanvas: '#F6F3EC',
        bgCard: '#FDFCFA',
        bgPanel: '#EEEAE0',
        bgItem: '#FDFCFA',
        bgPanelHover: '#E4DFD2',
        textPrimary: '#1E1D1A',
        textSecondary: '#625F57',
        textMuted: '#78746B',
        accent: '#1E4663',
        accentSolid: '#1E4663',
        accentSolidHover: '#16364D',
        accentHover: '#16364D',
        accentText: '#1E4663',
        accentOnSolid: '#FFFFFF',
        highlight: '#CC3B2E',
        highlightText: '#B02C20',
      },
      dark: {
        bgCanvas: '#0A0D12',
        bgCard: '#121720',
        bgPanel: '#1A212E',
        bgItem: '#222B3B',
        bgPanelHover: '#2A3548',
        textPrimary: '#F3F5F8',
        textSecondary: '#A8B1BF',
        textMuted: '#8690A0',
        accent: '#649EC8',
        accentSolid: '#649EC8',
        accentSolidHover: '#78AED4',
        accentHover: '#7EB3D9',
        accentText: '#78AED4',
        accentOnSolid: '#0F1720',
        highlight: '#E36559',
        highlightText: '#EE8177',
      },
    },
  },
  {
    id: 'graphite',
    name: '极简石墨',
    bgColor: '#F5F5F7',
    structureColor: '#27272A',
    accentColor: '#636366',
    overrides: {
      light: {
        bgCanvas: '#F5F5F7',
        bgCard: '#FFFFFF',
        bgPanel: '#EFEFF3',
        bgItem: '#FFFFFF',
        bgPanelHover: '#E6E6EC',
        textPrimary: '#1D1D1F',
        textSecondary: '#64646A',
        textMuted: '#787880',
        accent: '#27272A',
        accentSolid: '#27272A',
        accentSolidHover: '#18181B',
        accentHover: '#18181B',
        accentText: '#27272A',
        accentOnSolid: '#FFFFFF',
        highlight: '#636366',
        highlightText: '#52525B',
      },
      dark: {
        bgCanvas: '#0A0A0D',
        bgCard: '#141418',
        bgPanel: '#1C1C22',
        bgItem: '#23242B',
        bgPanelHover: '#2A2B34',
        textPrimary: '#F5F5F7',
        textSecondary: '#B0B2BA',
        textMuted: '#8C8E98',
        /* M11-Phase 1：消除刺眼纯白眩光斑，改用克制高级的深岩灰实心 + 冷银微交互体系 */
        accent: '#B6B9C3',
        accentSolid: '#525663',
        accentSolidHover: '#616675',
        accentHover: '#CDD0D9',
        accentText: '#C8CBD4',
        accentOnSolid: '#FFFFFF',
        highlight: '#9CA0AB',
        highlightText: '#B4B8C2',
      },
    },
  },
]

export const PALETTE_PRESET_MAP: Record<BuiltinPaletteId, BuiltinPalettePreset> =
  Object.fromEntries(
    PALETTE_PRESETS.map((preset) => [preset.id, preset]),
  ) as Record<BuiltinPaletteId, BuiltinPalettePreset>

export function isBuiltinPaletteId(val: unknown): val is BuiltinPaletteId {
  return (
    typeof val === 'string' &&
    (BUILTIN_PALETTE_IDS as readonly string[]).includes(val)
  )
}

const HEX_6_RE = /^#?[0-9a-fA-F]{6}$/

export function isValidHexColor(raw: string): boolean {
  return HEX_6_RE.test(raw.trim())
}

export function normalizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback.toUpperCase()
  const trimmed = raw.trim()
  if (!HEX_6_RE.test(trimmed)) return fallback.toUpperCase()
  return (trimmed.startsWith('#') ? trimmed : `#${trimmed}`).toUpperCase()
}

export function sanitizePaletteSeeds(
  raw: Partial<PaletteSeeds> | null | undefined,
  fallback: PaletteSeeds = PALETTE_PRESET_MAP.sakura,
): PaletteSeeds {
  const basePresetId = isBuiltinPaletteId(raw?.basePresetId)
    ? raw.basePresetId
    : isBuiltinPaletteId(fallback.basePresetId)
      ? fallback.basePresetId
      : undefined
  const result: PaletteSeeds = {
    bgColor: normalizeHexColor(raw?.bgColor, fallback.bgColor),
    structureColor: normalizeHexColor(
      raw?.structureColor,
      fallback.structureColor,
    ),
    accentColor: normalizeHexColor(raw?.accentColor, fallback.accentColor),
  }
  if (basePresetId) {
    result.basePresetId = basePresetId
  }
  return result
}

/**
 * 推断自定义色板对应的基础内置预设 ID：
 * - 优先使用显式记录的 basePresetId；
 * - 兼容旧版存档：若三色种子与某内置预设完全一致，自动识别对应预设，消除漂移。
 */
export function inferBasePresetId(
  seeds: PaletteSeeds,
): BuiltinPaletteId | undefined {
  if (isBuiltinPaletteId(seeds.basePresetId)) {
    return seeds.basePresetId
  }
  const normalizedBg = normalizeHexColor(seeds.bgColor, seeds.bgColor)
  const normalizedStructure = normalizeHexColor(
    seeds.structureColor,
    seeds.structureColor,
  )
  const normalizedAccent = normalizeHexColor(
    seeds.accentColor,
    seeds.accentColor,
  )
  for (const preset of PALETTE_PRESETS) {
    if (
      normalizedBg === preset.bgColor.toUpperCase() &&
      normalizedStructure === preset.structureColor.toUpperCase() &&
      normalizedAccent === preset.accentColor.toUpperCase()
    ) {
      return preset.id
    }
  }
  return undefined
}

const SURFACE_OVERRIDE_KEYS: ReadonlyArray<keyof ResolvedThemeTokens> = [
  'bgCanvas',
  'bgCard',
  'bgPanel',
  'bgItem',
  'bgPanelHover',
  'bgHeader',
  'textPrimary',
  'textSecondary',
  'textMuted',
  'borderHairline',
  'borderSubtle',
  'borderStrong',
  'scrollbarThumb',
  'scrollbarThumbHover',
]

const ACCENT_OVERRIDE_KEYS: ReadonlyArray<keyof ResolvedThemeTokens> = [
  'accent',
  'accentSolid',
  'accentSolidHover',
  'accentHover',
  'accentText',
  'accentOnSolid',
  'accentSoft',
  'accentSoftHover',
  'accentBorder',
  'accentRing',
]

const HIGHLIGHT_OVERRIDE_KEYS: ReadonlyArray<keyof ResolvedThemeTokens> = [
  'highlight',
  'highlightText',
  'highlightSoft',
  'highlightBorder',
]

/**
 * 按三组种子色独立继承基础内置预设的浅/深校准 Token：
 * - 未改动全部 3 色时：100% 保留原预设全部浅/深覆盖值（与原预设 0 差异）；
 * - 仅改动其中 1 个色值时：其余未改动区域的表面/文字/主色/辅色严格保持原预设不漂移。
 */
export function extractScopedPresetOverrides(
  rawSeeds: PaletteSeeds,
  mode: 'light' | 'dark',
): Partial<ResolvedThemeTokens> | undefined {
  const seeds = sanitizePaletteSeeds(rawSeeds)
  const baseId = inferBasePresetId(seeds)
  if (!baseId) return undefined
  const preset = PALETTE_PRESET_MAP[baseId]
  const modeOverrides = preset.overrides?.[mode]
  if (!modeOverrides) return undefined

  const scoped: Partial<ResolvedThemeTokens> = {}
  let hasAny = false

  const copyKeys = (keys: ReadonlyArray<keyof ResolvedThemeTokens>) => {
    for (const key of keys) {
      const val = modeOverrides[key]
      if (val !== undefined) {
        ;(scoped as Record<string, unknown>)[key] = val
        hasAny = true
      }
    }
  }

  if (seeds.bgColor === preset.bgColor.toUpperCase()) {
    copyKeys(SURFACE_OVERRIDE_KEYS)
  }
  if (seeds.structureColor === preset.structureColor.toUpperCase()) {
    copyKeys(ACCENT_OVERRIDE_KEYS)
  }
  if (seeds.accentColor === preset.accentColor.toUpperCase()) {
    copyKeys(HIGHLIGHT_OVERRIDE_KEYS)
  }

  return hasAny ? scoped : undefined
}

// ============================================================================
// 纯 TS 轻量化 OKLab / OKLCH 色空间与色域映射求解器（Björn Ottosson 标准矩阵）
// ============================================================================

interface Rgb {
  r: number
  g: number
  b: number
}

export interface Oklch {
  /** 感知明度 [0, 1] */
  L: number
  /** 感知色度 [0, ~0.37] */
  C: number
  /** 感知色相角度 [0, 360) */
  H: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function normalizeHue(h: number): number {
  return ((h % 360) + 360) % 360
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '')
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  }
}

function rgbToHex({ r, g, b }: Rgb): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase()
}

function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`
}

function srgbChannelToLinear(c255: number): number {
  const s = c255 / 255
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

function linearChannelToSrgb(lin: number): number {
  const clamped = clamp(lin, 0, 1)
  const s =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
  return s * 255
}

export function hexToOklch(hex: string): Oklch {
  const { r: r255, g: g255, b: b255 } = hexToRgb(hex)
  const r = srgbChannelToLinear(r255)
  const g = srgbChannelToLinear(g255)
  const b = srgbChannelToLinear(b255)

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b

  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_
  const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_

  const C = Math.hypot(a, b_)
  const H = C < 1e-6 ? 0 : normalizeHue((Math.atan2(b_, a) * 180) / Math.PI)

  return {
    L: clamp(L, 0, 1),
    C: Math.max(0, C),
    H,
  }
}

function oklabToLinearRgb(
  L: number,
  a: number,
  b: number,
): { r: number; g: number; b: number } {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b

  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_

  return {
    r: +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  }
}

function isInLinearSrgbGamut(rgb: { r: number; g: number; b: number }): boolean {
  const eps = 0.0005
  return (
    rgb.r >= -eps &&
    rgb.r <= 1 + eps &&
    rgb.g >= -eps &&
    rgb.g <= 1 + eps &&
    rgb.b >= -eps &&
    rgb.b <= 1 + eps
  )
}

/**
 * OKLCH → sRGB HEX（带精确保色相保明度色域裁剪：超色域时二分收敛 C，绝不通过单通道截断导致色相跑偏）
 */
export function oklchToHex(L: number, C: number, H: number): string {
  const safeL = clamp(L, 0, 1)
  const safeC = Math.max(0, C)
  const rad = (normalizeHue(H) * Math.PI) / 180
  const cosH = Math.cos(rad)
  const sinH = Math.sin(rad)

  if (safeL <= 0.0005) return '#000000'
  if (safeL >= 0.9995) return '#FFFFFF'

  const direct = oklabToLinearRgb(safeL, safeC * cosH, safeC * sinH)
  if (isInLinearSrgbGamut(direct)) {
    return rgbToHex({
      r: linearChannelToSrgb(direct.r),
      g: linearChannelToSrgb(direct.g),
      b: linearChannelToSrgb(direct.b),
    })
  }

  let lo = 0
  let hi = safeC
  for (let i = 0; i < 18; i += 1) {
    const mid = (lo + hi) / 2
    const test = oklabToLinearRgb(safeL, mid * cosH, mid * sinH)
    if (isInLinearSrgbGamut(test)) {
      lo = mid
    } else {
      hi = mid
    }
  }

  const fitted = oklabToLinearRgb(safeL, lo * cosH, lo * sinH)
  return rgbToHex({
    r: linearChannelToSrgb(fitted.r),
    g: linearChannelToSrgb(fitted.g),
    b: linearChannelToSrgb(fitted.b),
  })
}

/** OKLab 感知均匀插值（避免 sRGB 混色产生的灰暗中间带） */
function mixOklab(hexA: string, hexB: string, weightA: number): string {
  const w = clamp(weightA, 0, 1)
  const a = hexToOklch(hexA)
  const b = hexToOklch(hexB)
  const aRad = (a.H * Math.PI) / 180
  const bRad = (b.H * Math.PI) / 180

  const aLabA = a.C * Math.cos(aRad)
  const aLabB = a.C * Math.sin(aRad)
  const bLabA = b.C * Math.cos(bRad)
  const bLabB = b.C * Math.sin(bRad)

  const L = a.L * w + b.L * (1 - w)
  const labA = aLabA * w + bLabA * (1 - w)
  const labB = aLabB * w + bLabB * (1 - w)
  const C = Math.hypot(labA, labB)
  const H = C < 1e-6 ? a.H : normalizeHue((Math.atan2(labB, labA) * 180) / Math.PI)
  return oklchToHex(L, C, H)
}

/**
 * 高明黄区间压暗防泥巴色校准：
 * 当明黄（H ∈ [72°, 118°]，如 #FFD60A H≈96°）在浅色模式下被压暗时，
 * 随压暗幅度平滑向暖琥珀偏移最多 -12.5°（约 96° → 83.5°），彻底规避浑浊橄榄泥色。
 */
function calibrateHueForDarkening(
  hue: number,
  origL: number,
  targetL: number,
): number {
  if (targetL >= origL) return hue
  const h = normalizeHue(hue)
  const distFromYellow = Math.abs(h - 96)
  if (distFromYellow >= 24) return h
  const zoneWeight = 1 - distFromYellow / 24
  const dropWeight = clamp((origL - targetL) / 0.22, 0, 1)
  return normalizeHue(h - 12.5 * zoneWeight * dropWeight)
}

/** WCAG 2.1 相对亮度计算（0 ~ 1） */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  const toLinear = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

/** WCAG 2.1 对比度比值（1 ~ 21） */
export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA)
  const l2 = getRelativeLuminance(hexB)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

/** YIQ 感知亮度（0 ~ 255），贴合人眼对高饱和红/粉/蓝/紫的主观明暗判断 */
export function getPerceivedBrightness(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  return (r * 299 + g * 587 + b * 114) / 1000
}

const SOLID_TEXT_LIGHT = '#FFFFFF'
const SOLID_TEXT_DARK = '#18181B'
const SOLID_DARK_TEXT_YIQ_THRESHOLD = 186

/**
 * 根据实心背景的 YIQ 感知亮度自动选择反色字（#FFFFFF 或 #18181B）：
 * - 仅在浅黄、浅薄荷、浅米白、极淡粉等真正高明度浅底（YIQ > 186）上切换深色字；
 * - 常规饱和粉红、玫红、朱红、亮橙、钴蓝、紫色、翠绿等一律输出纯白 #FFFFFF。
 */
export function resolveOnSolidColor(bgHex: string): string {
  return getPerceivedBrightness(bgHex) > SOLID_DARK_TEXT_YIQ_THRESHOLD
    ? SOLID_TEXT_DARK
    : SOLID_TEXT_LIGHT
}

function compositeRgbaOverHex(rgbaStr: string, bgHex: string): string {
  const match = rgbaStr.match(
    /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)/,
  )
  if (!match) return bgHex
  const alpha =
    match[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(match[4])))
  const bg = hexToRgb(bgHex)
  return rgbToHex({
    r: Number(match[1]) * alpha + bg.r * (1 - alpha),
    g: Number(match[2]) * alpha + bg.g * (1 - alpha),
    b: Number(match[3]) * alpha + bg.b * (1 - alpha),
  })
}

/**
 * OKLCH 多表面保色相二分对比度求解器：
 * - 保持色相 H 与色度 C（高明黄压暗自动微偏暖琥珀避开橄榄泥色），
 *   仅沿 OKLCH 明度轴 L 搜索最小位移，保证 fgHex 在全部给定表面上均达到 >= minContrast。
 */
function ensureMultiSurfaceContrast(
  fgHex: string,
  surfaces: readonly string[],
  isDark: boolean,
  minContrast = 4.5,
): string {
  const passesAll = (candidate: string) =>
    surfaces.every((surface) => getContrastRatio(candidate, surface) >= minContrast)

  if (passesAll(fgHex)) {
    return fgHex
  }

  const orig = hexToOklch(fgHex)
  if (isDark) {
    let lo = orig.L
    let hi = 0.992
    let best = oklchToHex(hi, orig.C * 0.5, orig.H)
    if (!passesAll(best)) {
      best = '#FFFFFF'
    }
    for (let step = 0; step < 18; step += 1) {
      const mid = (lo + hi) / 2
      const candidate = oklchToHex(mid, orig.C, orig.H)
      if (passesAll(candidate)) {
        best = candidate
        hi = mid
      } else {
        lo = mid
      }
    }
    return passesAll(best) ? best : '#FFFFFF'
  }

  let lo = 0.08
  let hi = orig.L
  const darkAnchorH = calibrateHueForDarkening(orig.H, orig.L, lo)
  let best = oklchToHex(lo, orig.C, darkAnchorH)
  if (!passesAll(best)) {
    best = '#000000'
  }
  for (let step = 0; step < 18; step += 1) {
    const mid = (lo + hi) / 2
    const adjH = calibrateHueForDarkening(orig.H, orig.L, mid)
    const candidate = oklchToHex(mid, orig.C, adjH)
    if (passesAll(candidate)) {
      best = candidate
      lo = mid
    } else {
      hi = mid
    }
  }
  return passesAll(best) ? best : '#000000'
}

/**
 * 实心按钮背景对反色文字（onSolid）的 OKLCH 保色相对比度兜底（>= minContrast）
 */
function ensureSolidContrastAgainstText(
  bgHex: string,
  onSolidHex: string,
  minContrast = 4.5,
): string {
  if (getContrastRatio(bgHex, onSolidHex) >= minContrast) {
    return bgHex
  }
  const orig = hexToOklch(bgHex)
  const preferDarkText = getPerceivedBrightness(onSolidHex) < 128

  if (preferDarkText) {
    let lo = orig.L
    let hi = 0.99
    let best = oklchToHex(hi, orig.C, orig.H)
    for (let step = 0; step < 18; step += 1) {
      const mid = (lo + hi) / 2
      const candidate = oklchToHex(mid, orig.C, orig.H)
      if (getContrastRatio(candidate, onSolidHex) >= minContrast) {
        best = candidate
        hi = mid
      } else {
        lo = mid
      }
    }
    return getContrastRatio(best, onSolidHex) >= minContrast ? best : '#FFFFFF'
  }

  let lo = 0.14
  let hi = orig.L
  let best = oklchToHex(
    lo,
    orig.C,
    calibrateHueForDarkening(orig.H, orig.L, lo),
  )
  for (let step = 0; step < 18; step += 1) {
    const mid = (lo + hi) / 2
    const adjH = calibrateHueForDarkening(orig.H, orig.L, mid)
    const candidate = oklchToHex(mid, orig.C, adjH)
    if (getContrastRatio(candidate, onSolidHex) >= minContrast) {
      best = candidate
      lo = mid
    } else {
      hi = mid
    }
  }
  return getContrastRatio(best, onSolidHex) >= minContrast ? best : '#18181B'
}

function ensureSolidButtonContrast(
  baseHex: string,
  minContrast = 4.5,
): { solid: string; onSolid: string } {
  const onSolid = resolveOnSolidColor(baseHex)
  return {
    solid: ensureSolidContrastAgainstText(baseHex, onSolid, minContrast),
    onSolid,
  }
}

/**
 * 实心按钮悬停态 OKLCH 推导 + 强制 >= 4.5:1 复检
 */
function resolveSolidHoverColor(
  accentSolid: string,
  accentOnSolid: string,
  isDark: boolean,
  override?: string,
): string {
  if (override) {
    return ensureSolidContrastAgainstText(override, accentOnSolid, 4.5)
  }

  const solidLch = hexToOklch(accentSolid)
  const isDarkOnSolid = getPerceivedBrightness(accentOnSolid) < 128

  const shiftL = (deltaL: number) => {
    const nextL = clamp(solidLch.L + deltaL, 0.12, 0.97)
    const nextH =
      deltaL < 0
        ? calibrateHueForDarkening(solidLch.H, solidLch.L, nextL)
        : solidLch.H
    return oklchToHex(nextL, solidLch.C, nextH)
  }

  if (isDarkOnSolid) {
    const primary = isDark ? shiftL(0.055) : shiftL(-0.055)
    if (getContrastRatio(primary, accentOnSolid) >= 4.5) {
      return primary
    }
    const fallback = shiftL(0.06)
    return ensureSolidContrastAgainstText(fallback, accentOnSolid, 4.5)
  }

  if (isDark) {
    const lightened = shiftL(0.055)
    if (getContrastRatio(lightened, accentOnSolid) >= 4.5) {
      return lightened
    }
    const darkened = shiftL(-0.055)
    return ensureSolidContrastAgainstText(darkened, accentOnSolid, 4.5)
  }

  const darkened = shiftL(-0.06)
  return ensureSolidContrastAgainstText(darkened, accentOnSolid, 4.5)
}

/** 色彩风格对主色/辅色的 OKLCH 色度调谐 */
function applyMoodToAccentColor(
  hex: string,
  mood: PaletteMood,
  isDark: boolean,
): string {
  if (mood === 'crisp') return hex
  const lch = hexToOklch(hex)
  if (mood === 'editorial') {
    // 莫兰迪：收束高饱和度 28%，温和柔化明度尖刺，保留优雅纸感
    const nextC = lch.C * 0.68
    const nextL = isDark
      ? clamp(lch.L, 0.56, 0.78)
      : clamp(lch.L, 0.44, 0.62)
    return oklchToHex(nextL, nextC, lch.H)
  }
  // 极简墨韵（mono）：极低色度建筑感墨韵
  const monoC = Math.min(lch.C * 0.16, 0.014)
  const monoL = isDark ? clamp(lch.L, 0.62, 0.78) : clamp(lch.L, 0.24, 0.44)
  return oklchToHex(monoL, monoC, lch.H)
}

/** 表面染色浓度与风格对 4 阶中性表面的 OKLCH 调谐（仅在非默认或自定义路径生效） */
function modulateSurfaceColor(
  hex: string,
  seedHue: number,
  surfaceTint: SurfaceTint,
  mood: PaletteMood,
  isDark: boolean,
  isCard: boolean,
): string {
  if (surfaceTint === 'subtle' && mood === 'crisp') {
    return hex
  }
  const lch = hexToOklch(hex)
  const hue = lch.C >= 0.004 ? lch.H : seedHue

  let nextC = lch.C
  let nextL = lch.L

  if (mood === 'mono') {
    nextC = Math.min(lch.C * 0.12, 0.003)
  } else if (mood === 'editorial') {
    nextC = lch.C * 0.85
  }

  if (surfaceTint === 'clean') {
    nextC = Math.min(nextC * 0.16, 0.0035)
    if (!isDark && isCard) {
      nextL = Math.max(nextL, 0.996)
    } else if (isDark && !isCard) {
      nextL = Math.min(nextL, lch.L)
    }
  } else if (surfaceTint === 'rich' && mood !== 'mono') {
    const baseRichC = Math.max(nextC, isDark ? 0.014 : 0.012)
    nextC = clamp(baseRichC * 1.42, 0, isDark ? 0.038 : 0.046)
    if (!isDark && isCard) {
      nextC = Math.min(nextC, 0.022)
    }
  }

  return oklchToHex(nextL, nextC, hue)
}

// ============================================================================
// 8 组 OKLCH 校准的编辑级游戏语义色盘 + 3 组独立低饱和状态语义色
// ============================================================================

interface SemanticHueSpec {
  hue: number
  /** 可选：浅色模式文字专用色相（例如明金压暗时微调至 82° 彻底避开橄榄泥色） */
  lightTextHue?: number
  lightSolidL: number
  lightSolidC: number
  lightTextL: number
  lightTextC: number
  darkSolidL: number
  darkSolidC: number
  darkTextL: number
  darkTextC: number
}

/**
 * 相比 Tailwind 原生 500/400 降噪 ~20% 的温润编辑级游戏语义色盘：
 * 色相环按 18°(绯红) / 44°(赤铜) / 46°(橘橙) / 76°(琥珀) / 88°(明金) / 158°(翠绿) / 230°(天蓝) / 256°(钢蓝) / 276°(靛蓝) / 302°(紫罗兰)
 * 精确分层，确保古纪赤铜（低明红铜）与后纪明金（高明明金）在浅色、深色与主题融合模式下均一眼分明。
 */
const EDITORIAL_SEMANTIC_SPECS: Record<EditorialSemanticKey, SemanticHueSpec> =
  {
    amber: {
      hue: 76,
      lightSolidL: 0.74,
      lightSolidC: 0.168,
      lightTextL: 0.52,
      lightTextC: 0.148,
      darkSolidL: 0.77,
      darkSolidC: 0.12,
      darkTextL: 0.82,
      darkTextC: 0.11,
    },
    copper: {
      hue: 44,
      lightSolidL: 0.57,
      lightSolidC: 0.135,
      lightTextL: 0.43,
      lightTextC: 0.125,
      darkSolidL: 0.65,
      darkSolidC: 0.118,
      darkTextL: 0.73,
      darkTextC: 0.11,
    },
    gold: {
      hue: 86,
      lightTextHue: 76,
      lightSolidL: 0.82,
      lightSolidC: 0.172,
      lightTextL: 0.51,
      lightTextC: 0.145,
      darkSolidL: 0.84,
      darkSolidC: 0.145,
      darkTextL: 0.88,
      darkTextC: 0.132,
    },
    warm: {
      hue: 46,
      lightSolidL: 0.68,
      lightSolidC: 0.178,
      lightTextL: 0.5,
      lightTextC: 0.16,
      darkSolidL: 0.73,
      darkSolidC: 0.128,
      darkTextL: 0.79,
      darkTextC: 0.115,
    },
    crimson: {
      hue: 18,
      lightSolidL: 0.61,
      lightSolidC: 0.195,
      lightTextL: 0.48,
      lightTextC: 0.178,
      darkSolidL: 0.7,
      darkSolidC: 0.132,
      darkTextL: 0.77,
      darkTextC: 0.118,
    },
    emerald: {
      hue: 158,
      lightSolidL: 0.66,
      lightSolidC: 0.158,
      lightTextL: 0.47,
      lightTextC: 0.142,
      darkSolidL: 0.74,
      darkSolidC: 0.108,
      darkTextL: 0.8,
      darkTextC: 0.098,
    },
    sky: {
      hue: 230,
      lightSolidL: 0.66,
      lightSolidC: 0.152,
      lightTextL: 0.48,
      lightTextC: 0.138,
      darkSolidL: 0.76,
      darkSolidC: 0.104,
      darkTextL: 0.82,
      darkTextC: 0.094,
    },
    steel: {
      hue: 256,
      lightSolidL: 0.61,
      lightSolidC: 0.165,
      lightTextL: 0.46,
      lightTextC: 0.152,
      darkSolidL: 0.72,
      darkSolidC: 0.114,
      darkTextL: 0.79,
      darkTextC: 0.102,
    },
    indigo: {
      hue: 276,
      lightSolidL: 0.59,
      lightSolidC: 0.172,
      lightTextL: 0.46,
      lightTextC: 0.158,
      darkSolidL: 0.71,
      darkSolidC: 0.118,
      darkTextL: 0.78,
      darkTextC: 0.106,
    },
    violet: {
      hue: 302,
      lightSolidL: 0.61,
      lightSolidC: 0.178,
      lightTextL: 0.47,
      lightTextC: 0.162,
      darkSolidL: 0.72,
      darkSolidC: 0.118,
      darkTextL: 0.79,
      darkTextC: 0.106,
    },
  }

const EDITORIAL_SEMANTIC_KEYS: readonly EditorialSemanticKey[] = [
  'amber',
  'copper',
  'gold',
  'indigo',
  'warm',
  'sky',
  'emerald',
  'violet',
  'crimson',
  'steel',
]

function resolveEditorialSemantics(
  bgCard: string,
  bgPanel: string,
  isDark: boolean,
  mood: PaletteMood,
): {
  semantics: Record<EditorialSemanticKey, SemanticHueTokens>
  statusWarning: StatusColorTokens
  statusDanger: StatusColorTokens
  statusSuccess: StatusColorTokens
} {
  const chromaScale = mood === 'editorial' ? 0.84 : mood === 'mono' ? 0.72 : 1.0
  const surfaces = [bgCard, bgPanel] as const

  const semantics = {} as Record<EditorialSemanticKey, SemanticHueTokens>

  for (const key of EDITORIAL_SEMANTIC_KEYS) {
    const spec = EDITORIAL_SEMANTIC_SPECS[key]
    const rawSolid = oklchToHex(
      isDark ? spec.darkSolidL : spec.lightSolidL,
      (isDark ? spec.darkSolidC : spec.lightSolidC) * chromaScale,
      spec.hue,
    )
    const rawText = oklchToHex(
      isDark ? spec.darkTextL : spec.lightTextL,
      (isDark ? spec.darkTextC : spec.lightTextC) * chromaScale,
      !isDark && spec.lightTextHue !== undefined ? spec.lightTextHue : spec.hue,
    )
    const softBgOnCard = compositeRgbaOverHex(
      hexToRgba(rawSolid, 0.15),
      bgCard,
    )
    const softBgOnPanel = compositeRgbaOverHex(
      hexToRgba(rawSolid, 0.15),
      bgPanel,
    )
    const text = ensureMultiSurfaceContrast(
      rawText,
      [bgCard, bgPanel, softBgOnCard, softBgOnPanel],
      isDark,
      4.5,
    )
    semantics[key] = { solid: rawSolid, text }
  }

  const buildStatus = (
    hue: number,
    lightDotL: number,
    lightDotC: number,
    lightTextL: number,
    darkDotL: number,
    darkDotC: number,
    darkTextL: number,
  ): StatusColorTokens => {
    const dot = oklchToHex(
      isDark ? darkDotL : lightDotL,
      (isDark ? darkDotC : lightDotC) * (mood === 'mono' ? 0.82 : 1),
      hue,
    )
    const bgAlpha = isDark ? 0.14 : 0.1
    const bgHoverAlpha = isDark ? 0.2 : 0.16
    const borderAlpha = isDark ? 0.26 : 0.22
    const bg = hexToRgba(dot, bgAlpha)
    const bgHover = hexToRgba(dot, bgHoverAlpha)
    const border = hexToRgba(dot, borderAlpha)
    const bgOnCard = compositeRgbaOverHex(bg, bgCard)
    const bgOnPanel = compositeRgbaOverHex(bg, bgPanel)
    const rawText = oklchToHex(
      isDark ? darkTextL : lightTextL,
      (isDark ? darkDotC * 0.92 : lightDotC * 0.95) *
        (mood === 'mono' ? 0.82 : 1),
      hue,
    )
    const text = ensureMultiSurfaceContrast(
      rawText,
      [...surfaces, bgOnCard, bgOnPanel],
      isDark,
      4.5,
    )
    return { bg, bgHover, border, text, dot }
  }

  // 独立低饱和状态语义色：告警（温润赭琥珀）、危险（编辑深绯红）、成功（矿物松石绿）
  const statusWarning = buildStatus(72, 0.66, 0.105, 0.48, 0.76, 0.1, 0.82)
  const statusDanger = buildStatus(20, 0.58, 0.14, 0.46, 0.7, 0.125, 0.78)
  const statusSuccess = buildStatus(156, 0.6, 0.105, 0.44, 0.74, 0.1, 0.8)

  return { semantics, statusWarning, statusDanger, statusSuccess }
}

/**
 * 确定性 88% / 9% / 3% OKLCH 三色自动推导引擎
 * - 88% 中性 4 阶表面仅沿色号 1（bgColor）OKLCH 同色相明度阶梯派生，严禁异色或中性黑混色发脏；
 * - 9% 主交互色由色号 2（structureColor）在 OKLCH 空间校准派生（高明黄自动微偏暖琥珀避泥色）；
 * - 3% 点睛辅色由色号 3（accentColor）在 OKLCH 空间校准派生；
 * - 8 组编辑级游戏语义色 + 3 组状态语义色同步随当前背景做 >= 4.5:1 对比度兜底。
 */
export function resolveThemeTokens(
  rawSeeds: PaletteSeeds,
  mode: 'light' | 'dark',
  presetOverrides?: Partial<ResolvedThemeTokens>,
  styleOptions?: ThemeStyleOptions,
): ResolvedThemeTokens {
  const seeds = sanitizePaletteSeeds(rawSeeds)
  const isDark = mode === 'dark'
  const paletteMood: PaletteMood = isPaletteMood(styleOptions?.paletteMood)
    ? styleOptions.paletteMood
    : DEFAULT_PALETTE_MOOD
  const surfaceTint: SurfaceTint = isSurfaceTint(styleOptions?.surfaceTint)
    ? styleOptions.surfaceTint
    : DEFAULT_SURFACE_TINT

  const bgLch = hexToOklch(seeds.bgColor)
  const primaryLch = hexToOklch(seeds.structureColor)
  const highlightLch = hexToOklch(seeds.accentColor)

  const tintMultiplier =
    surfaceTint === 'clean' ? 0.18 : surfaceTint === 'rich' ? 1.38 : 1.0
  const moodSurfaceMultiplier =
    paletteMood === 'mono' ? 0.12 : paletteMood === 'editorial' ? 0.82 : 1.0
  const surfaceChromaFactor = tintMultiplier * moodSurfaceMultiplier

  let bgCanvas: string
  let bgCard: string
  let bgPanel: string
  let bgItem: string
  let bgPanelHover: string
  let textPrimary: string
  let textSecondary: string
  let textMuted: string
  let accent: string
  let highlight: string

  if (!isDark) {
    // 浅色 5 阶 OKLCH 清晰中性表面：L_card = L_item > L_canvas > L_panel > L_panel_hover
    const isLightSeed = bgLch.L >= 0.84
    const canvasL = isLightSeed ? clamp(bgLch.L, 0.924, 0.972) : 0.952
    const panelL = Math.max(0.908, canvasL - 0.018)
    const cardL = Math.min(0.996, Math.max(canvasL + 0.026, 0.986))
    const panelHoverL = Math.max(0.876, panelL - 0.024)

    const baseLightC = isLightSeed
      ? Math.min(bgLch.C, 0.038)
      : Math.min(bgLch.C * 0.55, 0.022)
    const effectiveC = clamp(baseLightC * surfaceChromaFactor, 0, 0.048)

    bgCanvas = oklchToHex(canvasL, effectiveC, bgLch.H)
    // 主卡与 L3 嵌套条目保持更净更亮，确保子栏（L2）形成清晰内陷托盘且不与画布（L0）同色穿透
    bgCard = oklchToHex(
      cardL,
      Math.min(effectiveC * 0.42, 0.018),
      bgLch.H,
    )
    bgItem = bgCard
    bgPanel = oklchToHex(panelL, effectiveC * 0.96, bgLch.H)
    // 压暗悬停态通过 OKLCH 降 L 并适度保/微提 C，暖米纸变温润烤纸绝不发灰发脏
    bgPanelHover = oklchToHex(
      panelHoverL,
      Math.min(effectiveC * 1.12, 0.052),
      bgLch.H,
    )

    // 主文字带极微背景/主交互墨韵，杜绝生硬纯黑
    const inkHue = bgLch.C >= 0.006 ? bgLch.H : primaryLch.H
    const inkC =
      paletteMood === 'mono'
        ? 0.002
        : bgLch.C >= 0.006
          ? Math.min(0.018, effectiveC * 0.48)
          : 0.006
    textPrimary = oklchToHex(0.22, inkC, inkHue)
    textSecondary = oklchToHex(0.47, inkC * 0.85, inkHue)
    textMuted = oklchToHex(0.55, inkC * 0.72, inkHue)

    // 9% 主交互色（浅色模式下高明度霓虹/明黄在 OKLCH 压实至清晰区间并保色相统一）
    if (primaryLch.L > 0.72) {
      const calibratedL = 0.62
      const calibratedH = calibrateHueForDarkening(
        primaryLch.H,
        primaryLch.L,
        calibratedL,
      )
      accent = oklchToHex(calibratedL, primaryLch.C, calibratedH)
    } else {
      accent = seeds.structureColor
    }

    // 3% 点睛辅色（同理避开浅色模式隐形亮黄与橄榄泥色）
    if (highlightLch.L > 0.72) {
      const calibratedL = 0.62
      const calibratedH = calibrateHueForDarkening(
        highlightLch.H,
        highlightLch.L,
        calibratedL,
      )
      highlight = oklchToHex(calibratedL, highlightLch.C, calibratedH)
    } else {
      highlight = seeds.accentColor
    }
  } else {
    // 深色 5 阶 OKLCH 单调抬升表面（L0 < L1 < L2 < L3 < Hover，彻底根治 L2->L3 明度倒挂）
    const hasSeedHue = bgLch.C >= 0.006
    const darkHue = hasSeedHue ? bgLch.H : 255
    const isDarkSeed = bgLch.L < 0.45

    // 若种子本身偏深且带色相（如 #0F241D），保留高雅的深邃色相饱和度（媲美手调绀青朱砂深色）
    const baseDarkC = !hasSeedHue
      ? 0.004
      : isDarkSeed
        ? clamp(bgLch.C * 0.9, 0.012, 0.033)
        : clamp(bgLch.C * 0.56, 0.008, 0.024)
    const effectiveDarkC = clamp(baseDarkC * surfaceChromaFactor, 0, 0.042)

    bgCanvas = oklchToHex(0.148, effectiveDarkC * 0.82, darkHue)
    bgCard = oklchToHex(0.194, effectiveDarkC * 0.92, darkHue)
    bgPanel = oklchToHex(0.232, effectiveDarkC * 1.0, darkHue)
    bgItem = oklchToHex(0.266, effectiveDarkC * 1.04, darkHue)
    bgPanelHover = oklchToHex(0.302, effectiveDarkC * 1.08, darkHue)

    const darkInkC =
      paletteMood === 'mono' ? 0.002 : Math.min(0.012, effectiveDarkC * 0.42)
    textPrimary = oklchToHex(0.956, darkInkC, darkHue)
    textSecondary = oklchToHex(0.768, darkInkC * 1.1, darkHue)
    textMuted = oklchToHex(0.652, darkInkC * 0.95, darkHue)

    // 深色主交互色自适应提亮（纯黑/深灰自动切换为克制冷银，杜绝纯白眩光）
    if (primaryLch.L < 0.34 && primaryLch.C < 0.025) {
      accent = '#B6B9C3'
    } else if (primaryLch.L < 0.66) {
      const liftedL = clamp(0.68 + (primaryLch.L - 0.3) * 0.16, 0.66, 0.78)
      const liftedC = clamp(Math.max(primaryLch.C, 0.065), 0.05, 0.16)
      accent = oklchToHex(liftedL, liftedC, primaryLch.H)
    } else {
      accent = seeds.structureColor
    }

    // 深色点睛辅色自适应提亮
    if (highlightLch.L < 0.34 && highlightLch.C < 0.025) {
      highlight = '#9CA0AB'
    } else if (highlightLch.L < 0.66) {
      const liftedL = clamp(0.7 + (highlightLch.L - 0.3) * 0.16, 0.68, 0.8)
      const liftedC = clamp(Math.max(highlightLch.C, 0.06), 0.045, 0.155)
      highlight = oklchToHex(liftedL, liftedC, highlightLch.H)
    } else {
      highlight = seeds.accentColor
    }
  }

  // 合入内置预设手调值，并叠加非默认的表面染色 / 风格映射微调
  const hasSurfaceMod = surfaceTint !== 'subtle' || paletteMood !== 'crisp'
  const seedHueForSurface = bgLch.C >= 0.005 ? bgLch.H : primaryLch.H

  const rawBgCanvas = presetOverrides?.bgCanvas ?? bgCanvas
  const rawBgCard = presetOverrides?.bgCard ?? bgCard
  const rawBgPanel = presetOverrides?.bgPanel ?? bgPanel
  const rawBgItem = presetOverrides?.bgItem ?? (isDark ? bgItem : rawBgCard)
  const rawBgPanelHover = presetOverrides?.bgPanelHover ?? bgPanelHover

  const baseBgCanvas =
    presetOverrides?.bgCanvas && hasSurfaceMod
      ? modulateSurfaceColor(
          rawBgCanvas,
          seedHueForSurface,
          surfaceTint,
          paletteMood,
          isDark,
          false,
        )
      : rawBgCanvas
  const baseBgCard =
    presetOverrides?.bgCard && hasSurfaceMod
      ? modulateSurfaceColor(
          rawBgCard,
          seedHueForSurface,
          surfaceTint,
          paletteMood,
          isDark,
          true,
        )
      : rawBgCard
  const baseBgPanel =
    presetOverrides?.bgPanel && hasSurfaceMod
      ? modulateSurfaceColor(
          rawBgPanel,
          seedHueForSurface,
          surfaceTint,
          paletteMood,
          isDark,
          false,
        )
      : rawBgPanel
  const baseBgItem =
    presetOverrides?.bgItem && hasSurfaceMod
      ? modulateSurfaceColor(
          rawBgItem,
          seedHueForSurface,
          surfaceTint,
          paletteMood,
          isDark,
          !isDark,
        )
      : rawBgItem
  const baseBgPanelHover =
    presetOverrides?.bgPanelHover && hasSurfaceMod
      ? modulateSurfaceColor(
          rawBgPanelHover,
          seedHueForSurface,
          surfaceTint,
          paletteMood,
          isDark,
          false,
        )
      : rawBgPanelHover

  const baseTextPrimary = presetOverrides?.textPrimary ?? textPrimary
  const baseTextSecondary = ensureMultiSurfaceContrast(
    presetOverrides?.textSecondary ?? textSecondary,
    [baseBgCard, baseBgPanel, baseBgItem],
    isDark,
    4.5,
  )
  const baseTextMuted = ensureMultiSurfaceContrast(
    presetOverrides?.textMuted ?? textMuted,
    [baseBgCard, baseBgPanel, baseBgItem],
    isDark,
    isDark ? 4.0 : 3.5,
  )

  // 风格映射作用于主交互色与点睛辅色（crisp 默认完全保留预设原值）
  const rawBaseAccent = presetOverrides?.accent ?? accent
  const rawBaseHighlight = presetOverrides?.highlight ?? highlight
  const baseAccent = applyMoodToAccentColor(rawBaseAccent, paletteMood, isDark)
  const baseHighlight = applyMoodToAccentColor(
    rawBaseHighlight,
    paletteMood,
    isDark,
  )

  const useAccentPresetOverrides = paletteMood === 'crisp'

  // 3 阶干净中性发丝边框（hairline 子容器/分隔线 / subtle 主卡/控件 / strong 交互强调）
  const borderHairline =
    presetOverrides?.borderHairline ??
    hexToRgba(baseTextPrimary, isDark ? 0.068 : 0.055)
  const borderSubtle =
    presetOverrides?.borderSubtle ??
    hexToRgba(baseTextPrimary, isDark ? 0.09 : 0.075)
  const borderStrong =
    presetOverrides?.borderStrong ??
    hexToRgba(baseTextPrimary, isDark ? 0.16 : 0.14)

  // 9% 主交互色派生 + OKLCH 对比度兜底（实心与悬停态双检 >= 4.5:1）
  const isMonoDarkSolid =
    isDark &&
    !useAccentPresetOverrides &&
    paletteMood === 'mono'
  const monoDarkSolidHex = isMonoDarkSolid
    ? oklchToHex(0.45, Math.min(hexToOklch(baseAccent).C, 0.015), hexToOklch(baseAccent).H)
    : '#525663'
  const computedSolid = isMonoDarkSolid
    ? { solid: monoDarkSolidHex, onSolid: '#FFFFFF' }
    : isDark && primaryLch.L < 0.34 && primaryLch.C < 0.025 && !presetOverrides?.accentSolid
      ? { solid: '#525663', onSolid: '#FFFFFF' }
      : ensureSolidButtonContrast(baseAccent, 4.5)

  const rawAccentSolid =
    (useAccentPresetOverrides ? presetOverrides?.accentSolid : undefined) ??
    computedSolid.solid
  const accentOnSolid =
    (useAccentPresetOverrides ? presetOverrides?.accentOnSolid : undefined) ??
    resolveOnSolidColor(rawAccentSolid)
  const accentSolid = ensureSolidContrastAgainstText(
    rawAccentSolid,
    accentOnSolid,
    4.5,
  )
  const accentSolidHover = resolveSolidHoverColor(
    accentSolid,
    accentOnSolid,
    isDark,
    useAccentPresetOverrides ? presetOverrides?.accentSolidHover : undefined,
  )

  const baseAccentLch = hexToOklch(baseAccent)
  const accentHover =
    (useAccentPresetOverrides ? presetOverrides?.accentHover : undefined) ??
    (isDark
      ? oklchToHex(
          Math.min(0.92, baseAccentLch.L + 0.055),
          baseAccentLch.C,
          baseAccentLch.H,
        )
      : oklchToHex(
          Math.max(0.24, baseAccentLch.L - 0.06),
          baseAccentLch.C,
          calibrateHueForDarkening(
            baseAccentLch.H,
            baseAccentLch.L,
            Math.max(0.24, baseAccentLch.L - 0.06),
          ),
        ))

  const accentSoft =
    (useAccentPresetOverrides ? presetOverrides?.accentSoft : undefined) ??
    hexToRgba(baseAccent, isDark ? 0.14 : 0.1)
  const accentSoftHover =
    (useAccentPresetOverrides ? presetOverrides?.accentSoftHover : undefined) ??
    hexToRgba(baseAccent, isDark ? 0.22 : 0.16)
  const accentBorder =
    (useAccentPresetOverrides ? presetOverrides?.accentBorder : undefined) ??
    hexToRgba(baseAccent, isDark ? 0.34 : 0.28)
  const accentRing =
    (useAccentPresetOverrides ? presetOverrides?.accentRing : undefined) ??
    hexToRgba(baseAccent, isDark ? 0.26 : 0.22)
  const accentSoftOnCard = compositeRgbaOverHex(accentSoft, baseBgCard)
  const accentSoftOnPanel = compositeRgbaOverHex(accentSoft, baseBgPanel)
  const accentText = ensureMultiSurfaceContrast(
    (useAccentPresetOverrides ? presetOverrides?.accentText : undefined) ??
      baseAccent,
    [baseBgCard, baseBgPanel, accentSoftOnCard, accentSoftOnPanel],
    isDark,
    4.5,
  )

  // 3% 点睛辅色派生（印章级克制轻底与高可读文字，同步校验 card / panel / item / highlight-soft）
  const highlightSoft =
    (useAccentPresetOverrides ? presetOverrides?.highlightSoft : undefined) ??
    hexToRgba(baseHighlight, isDark ? 0.11 : 0.075)
  const highlightBorder =
    (useAccentPresetOverrides ? presetOverrides?.highlightBorder : undefined) ??
    hexToRgba(baseHighlight, isDark ? 0.26 : 0.22)
  const highlightSoftOnCard = compositeRgbaOverHex(highlightSoft, baseBgCard)
  const highlightSoftOnPanel = compositeRgbaOverHex(highlightSoft, baseBgPanel)
  const highlightSoftOnItem = compositeRgbaOverHex(highlightSoft, baseBgItem)
  const highlightText = ensureMultiSurfaceContrast(
    (useAccentPresetOverrides ? presetOverrides?.highlightText : undefined) ??
      baseHighlight,
    [baseBgCard, baseBgPanel, baseBgItem, highlightSoftOnCard, highlightSoftOnPanel, highlightSoftOnItem],
    isDark,
    4.5,
  )

  // 主题色温和声锚点：由当前底色与极轻主色在 OKLab 中融合并限制色度，供 harmonized 模式安全靠拢 14–16%
  const harmonyRaw = hexToOklch(mixOklab(baseBgCanvas, baseAccent, 0.72))
  const themeHarmonyTint = oklchToHex(
    isDark ? clamp(harmonyRaw.L, 0.45, 0.62) : clamp(harmonyRaw.L, 0.54, 0.74),
    Math.min(harmonyRaw.C, 0.055),
    harmonyRaw.H,
  )

  const { semantics, statusWarning, statusDanger, statusSuccess } =
    resolveEditorialSemantics(baseBgCard, baseBgPanel, isDark, paletteMood)

  return {
    bgCanvas: baseBgCanvas,
    bgCard: baseBgCard,
    bgPanel: baseBgPanel,
    bgItem: baseBgItem,
    bgPanelHover: baseBgPanelHover,
    bgHeader: presetOverrides?.bgHeader ?? hexToRgba(baseBgCard, 0.88),

    textPrimary: baseTextPrimary,
    textSecondary: baseTextSecondary,
    textMuted: baseTextMuted,
    borderHairline,
    borderSubtle,
    borderStrong,

    accent: baseAccent,
    accentSolid,
    accentSolidHover,
    accentHover,
    accentText,
    accentOnSolid,
    accentSoft,
    accentSoftHover,
    accentBorder,
    accentRing,

    highlight: baseHighlight,
    highlightText,
    highlightSoft,
    highlightBorder,

    scrollbarThumb:
      presetOverrides?.scrollbarThumb ??
      hexToRgba(baseTextPrimary, isDark ? 0.22 : 0.18),
    scrollbarThumbHover:
      presetOverrides?.scrollbarThumbHover ??
      hexToRgba(baseTextPrimary, isDark ? 0.36 : 0.32),

    themeHarmonyTint,
    semantics,
    statusWarning,
    statusDanger,
    statusSuccess,
  }
}

/**
 * 解析当前生效配色（支持编辑态实时预览草稿 draftSeeds 与 3 项风格参数覆盖）
 */
export function resolveActivePaletteTokens(
  activePaletteId: string,
  customPalettes: readonly CustomPalette[],
  mode: 'light' | 'dark',
  draftSeeds?: PaletteSeeds | null,
  styleOptions?: ThemeStyleOptions,
): ResolvedThemeTokens {
  if (draftSeeds) {
    return resolveThemeTokens(
      draftSeeds,
      mode,
      extractScopedPresetOverrides(draftSeeds, mode),
      styleOptions,
    )
  }

  if (isBuiltinPaletteId(activePaletteId)) {
    const preset = PALETTE_PRESET_MAP[activePaletteId]
    return resolveThemeTokens(
      preset,
      mode,
      preset.overrides?.[mode],
      styleOptions,
    )
  }

  const custom = customPalettes.find((item) => item.id === activePaletteId)
  if (custom) {
    return resolveThemeTokens(
      custom,
      mode,
      extractScopedPresetOverrides(custom, mode),
      styleOptions,
    )
  }

  const fallback = PALETTE_PRESET_MAP[DEFAULT_PALETTE_ID]
  return resolveThemeTokens(
    fallback,
    mode,
    fallback.overrides?.[mode],
    styleOptions,
  )
}

/** 将 ResolvedThemeTokens 映射为全站标准 CSS 自定义属性字典 */
export function tokensToCssVarMap(
  tokens: ResolvedThemeTokens,
): Record<string, string> {
  const map: Record<string, string> = {
    '--bg-canvas': tokens.bgCanvas,
    '--bg-card': tokens.bgCard,
    '--bg-panel': tokens.bgPanel,
    '--bg-item': tokens.bgItem,
    '--bg-panel-hover': tokens.bgPanelHover,
    '--bg-header': tokens.bgHeader,

    '--text-primary': tokens.textPrimary,
    '--text-secondary': tokens.textSecondary,
    '--text-muted': tokens.textMuted,
    '--border-hairline': tokens.borderHairline,
    '--border-subtle': tokens.borderSubtle,
    '--border-strong': tokens.borderStrong,

    /* 9% 主交互色 */
    '--accent': tokens.accent,
    '--accent-solid': tokens.accentSolid,
    '--accent-solid-hover': tokens.accentSolidHover,
    '--accent-hover': tokens.accentHover,
    '--accent-text': tokens.accentText,
    '--accent-on-solid': tokens.accentOnSolid,
    '--accent-soft': tokens.accentSoft,
    '--accent-soft-hover': tokens.accentSoftHover,
    '--accent-border': tokens.accentBorder,
    '--accent-ring': tokens.accentRing,

    /* 3% 点睛辅色 */
    '--highlight': tokens.highlight,
    '--highlight-text': tokens.highlightText,
    '--highlight-soft': tokens.highlightSoft,
    '--highlight-border': tokens.highlightBorder,

    '--scrollbar-thumb': tokens.scrollbarThumb,
    '--scrollbar-thumb-hover': tokens.scrollbarThumbHover,

    /* 主题色温和声锚点 */
    '--theme-harmony-tint': tokens.themeHarmonyTint,

    /* 独立低饱和状态语义色 */
    '--status-warning-bg': tokens.statusWarning.bg,
    '--status-warning-bg-hover': tokens.statusWarning.bgHover,
    '--status-warning-border': tokens.statusWarning.border,
    '--status-warning-text': tokens.statusWarning.text,
    '--status-warning-dot': tokens.statusWarning.dot,

    '--status-danger-bg': tokens.statusDanger.bg,
    '--status-danger-bg-hover': tokens.statusDanger.bgHover,
    '--status-danger-border': tokens.statusDanger.border,
    '--status-danger-text': tokens.statusDanger.text,
    '--status-danger-dot': tokens.statusDanger.dot,

    '--status-success-bg': tokens.statusSuccess.bg,
    '--status-success-bg-hover': tokens.statusSuccess.bgHover,
    '--status-success-border': tokens.statusSuccess.border,
    '--status-success-text': tokens.statusSuccess.text,
    '--status-success-dot': tokens.statusSuccess.dot,
  }

  for (const key of EDITORIAL_SEMANTIC_KEYS) {
    const sem = tokens.semantics[key]
    map[`--sem-${key}-raw`] = sem.solid
    map[`--sem-${key}-text-raw`] = sem.text
  }

  return map
}

let pendingCacheWriteTimer: number | null = null

/**
 * 将解析后的语义 Token 写入 document.documentElement，并延迟空闲写入防闪屏首屏缓存（避免切换明暗帧阻塞）
 */
export function applyPaletteToDocument(
  activePaletteId: string,
  customPalettes: readonly CustomPalette[],
  isDark: boolean,
  draftSeeds?: PaletteSeeds | null,
  styleOptions?: ThemeStyleOptions,
): void {
  const root = document.documentElement
  const mode: 'light' | 'dark' = isDark ? 'dark' : 'light'
  const effectiveSemanticTone = resolveEffectiveSemanticToneMode(
    draftSeeds ? 'preview' : activePaletteId,
    styleOptions?.semanticToneMode,
  )
  const tokens = resolveActivePaletteTokens(
    activePaletteId,
    customPalettes,
    mode,
    draftSeeds,
    styleOptions,
  )
  const cssVars = tokensToCssVarMap(tokens)

  root.setAttribute('data-palette', draftSeeds ? 'preview' : activePaletteId)
  root.setAttribute('data-semantic-tone', effectiveSemanticTone)
  // 清理历史浏览器缓存可能遗留的已废弃背景别名内联变量
  root.style.removeProperty('--bg-surface')
  root.style.removeProperty('--bg-subtle')
  root.style.removeProperty('--bg-elevated')
  for (const [key, value] of Object.entries(cssVars)) {
    root.style.setProperty(key, value)
  }

  if (!draftSeeds && typeof window !== 'undefined') {
    if (pendingCacheWriteTimer !== null) {
      window.clearTimeout(pendingCacheWriteTimer)
    }
    const snapshotCustomPalettes = customPalettes
    const snapshotStyleOptions = styleOptions ? { ...styleOptions } : undefined
    pendingCacheWriteTimer = window.setTimeout(() => {
      pendingCacheWriteTimer = null
      try {
        const lightVars = isDark
          ? tokensToCssVarMap(
              resolveActivePaletteTokens(
                activePaletteId,
                snapshotCustomPalettes,
                'light',
                null,
                snapshotStyleOptions,
              ),
            )
          : cssVars
        const darkVars = isDark
          ? cssVars
          : tokensToCssVarMap(
              resolveActivePaletteTokens(
                activePaletteId,
                snapshotCustomPalettes,
                'dark',
                null,
                snapshotStyleOptions,
              ),
            )
        localStorage.setItem(
          THEME_CACHE_STORAGE_KEY,
          JSON.stringify({
            paletteId: activePaletteId,
            semanticToneMode: effectiveSemanticTone,
            light: lightVars,
            dark: darkVars,
          }),
        )
      } catch {
        // 忽略无痕模式或存储配额异常
      }
    }, 0)
  }
}
