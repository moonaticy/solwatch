import { useEffect } from 'react'
import { flushSync } from 'react-dom'
import {
  LAYOUT_STORAGE_KEY,
  useLayoutStore,
  type ThemeMode,
} from '../store/useLayoutStore'
import {
  applyPaletteToDocument,
  type CustomPalette,
  type PaletteSeeds,
  type ThemeStyleOptions,
} from '../theme/palettes'

const THEME_TRANSITION_DURATION_MS = 380
const THEME_TRANSITION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

const FIXED_THEME_STYLE_OPTIONS: ThemeStyleOptions = {
  paletteMood: 'crisp',
  surfaceTint: 'subtle',
  semanticToneMode: 'vivid',
}

let lastAppliedThemeSig: string | null = null

function getSystemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
}

function buildThemeSignature(
  mode: ThemeMode,
  isDark: boolean,
  activePaletteId: string,
  customPalettes: readonly CustomPalette[],
  draftPaletteSeeds: PaletteSeeds | null,
  styleOptions?: ThemeStyleOptions,
): string {
  const customSig = customPalettes
    .map((p) => `${p.id}:${p.bgColor}:${p.structureColor}:${p.accentColor}`)
    .join(',')
  const draftSig = draftPaletteSeeds
    ? `${draftPaletteSeeds.bgColor}:${draftPaletteSeeds.structureColor}:${draftPaletteSeeds.accentColor}:${draftPaletteSeeds.basePresetId ?? ''}`
    : ''
  return `${mode}|${isDark ? 1 : 0}|${activePaletteId}|${styleOptions?.paletteMood ?? ''}|${styleOptions?.surfaceTint ?? ''}|${styleOptions?.semanticToneMode ?? ''}|${customSig}|${draftSig}`
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => {
    ready: Promise<void>
    finished: Promise<void>
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/**
 * 设置抽屉内零卡顿切换外观模式：
 * 跳过全屏 View Transitions 截屏与 flushSync 阻塞，让 RubberSegment 胶囊滑块保持 60fps 丝滑滑动，
 * 同时通过 .wf-theme-switching 单帧无残影切换明暗变量。
 */
export function applyThemeModeInstant(nextMode: ThemeMode): void {
  const state = useLayoutStore.getState()
  if (state.themeMode === nextMode) return
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    state.setThemeMode(nextMode)
    return
  }

  const systemPrefersDark = getSystemPrefersDark()
  const prevIsDark =
    state.themeMode === 'dark' ||
    (state.themeMode === 'system' && systemPrefersDark)
  const nextIsDark =
    nextMode === 'dark' || (nextMode === 'system' && systemPrefersDark)

  if (prevIsDark === nextIsDark) {
    state.setThemeMode(nextMode)
    return
  }

  const root = document.documentElement
  root.classList.add('wf-theme-switching')
  applyResolvedTheme(
    nextMode,
    state.activePaletteId,
    state.customPalettes,
    state.draftPaletteSeeds,
    systemPrefersDark,
    FIXED_THEME_STYLE_OPTIONS,
  )
  state.setThemeMode(nextMode)
  window.requestAnimationFrame(() => {
    root.classList.remove('wf-theme-switching')
  })
}

/**
 * M12：以触发按钮坐标为圆心执行明暗主题 View Transitions 圆形径向扩散（380ms），
 * 不支持 View Transitions、实际明暗未变或开启 prefers-reduced-motion 时通过 .wf-theme-switching 同帧零残影切换。
 */
export function transitionThemeMode(
  nextMode: ThemeMode,
  origin?: { x: number; y: number } | HTMLElement | null,
): void {
  const store = useLayoutStore.getState()
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    store.setThemeMode(nextMode)
    return
  }

  const systemPrefersDark = getSystemPrefersDark()
  const prevIsDark =
    store.themeMode === 'dark' ||
    (store.themeMode === 'system' && systemPrefersDark)
  const nextIsDark =
    nextMode === 'dark' || (nextMode === 'system' && systemPrefersDark)

  if (prevIsDark === nextIsDark) {
    store.setThemeMode(nextMode)
    return
  }

  const root = document.documentElement
  const applyNow = () => {
    const state = useLayoutStore.getState()
    applyThemeToDocument(
      nextMode,
      state.activePaletteId,
      state.customPalettes,
      state.draftPaletteSeeds,
      FIXED_THEME_STYLE_OPTIONS,
    )
    flushSync(() => {
      state.setThemeMode(nextMode)
    })
  }

  const doc = document as DocumentWithViewTransition
  if (prefersReducedMotion() || typeof doc.startViewTransition !== 'function') {
    root.classList.add('wf-theme-switching')
    applyNow()
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove('wf-theme-switching')
      })
    })
    return
  }

  let x = window.innerWidth / 2
  let y = window.innerHeight / 2
  if (origin instanceof HTMLElement) {
    const rect = origin.getBoundingClientRect()
    x = Math.round(rect.left + rect.width / 2)
    y = Math.round(rect.top + rect.height / 2)
  } else if (origin && typeof origin.x === 'number' && typeof origin.y === 'number') {
    x = Math.round(origin.x)
    y = Math.round(origin.y)
  }

  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  )

  // 临时禁用子元素 150ms 颜色过渡，确保新快照捕获 100% 最终态颜色、消除三层撕裂
  root.classList.add('wf-theme-switching')
  try {
    const transition = doc.startViewTransition(() => {
      applyNow()
    })

    transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${Math.ceil(maxRadius)}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: THEME_TRANSITION_DURATION_MS,
            easing: THEME_TRANSITION_EASING,
            pseudoElement: '::view-transition-new(root)',
          },
        )
      })
      .catch(() => {
        // 若被连续点击打断或浏览器跳过，安全静默回落
      })
      .finally(() => {
        window.requestAnimationFrame(() => {
          root.classList.remove('wf-theme-switching')
        })
      })

    transition.finished.finally(() => {
      root.classList.remove('wf-theme-switching')
    })
  } catch {
    applyNow()
    root.classList.remove('wf-theme-switching')
  }
}

function applyResolvedTheme(
  mode: ThemeMode,
  activePaletteId: string,
  customPalettes: readonly CustomPalette[],
  draftPaletteSeeds: PaletteSeeds | null,
  systemPrefersDark: boolean,
  styleOptions?: ThemeStyleOptions,
): void {
  const isDark = mode === 'dark' || (mode === 'system' && systemPrefersDark)
  const sig = buildThemeSignature(
    mode,
    isDark,
    activePaletteId,
    customPalettes,
    draftPaletteSeeds,
    styleOptions,
  )
  if (sig === lastAppliedThemeSig) {
    return
  }
  lastAppliedThemeSig = sig

  const root = document.documentElement
  root.classList.toggle('dark', isDark)
  root.style.colorScheme = isDark ? 'dark' : 'light'
  applyPaletteToDocument(
    activePaletteId,
    customPalettes,
    isDark,
    draftPaletteSeeds,
    styleOptions,
  )

  const meta = document.querySelector('meta[name="color-scheme"]')
  if (meta) {
    meta.setAttribute(
      'content',
      mode === 'system' ? 'light dark' : isDark ? 'dark' : 'light',
    )
  }
}

/**
 * 立即将指定主题模式、配色与风格参数同步至 documentElement（.dark / color-scheme / data-semantic-tone / 全量 CSS 变量）
 * 并刷新 wf-status-hub-theme-cache-v1 防闪屏快照，供启动同步与配置导入 0ms 热应用共用。
 */
export function applyThemeToDocument(
  mode: ThemeMode,
  activePaletteId: string,
  customPalettes: readonly CustomPalette[],
  draftPaletteSeeds: PaletteSeeds | null = null,
  styleOptions?: ThemeStyleOptions,
): void {
  if (typeof document === 'undefined') return
  const systemPrefersDark =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  applyResolvedTheme(
    mode,
    activePaletteId,
    customPalettes,
    draftPaletteSeeds,
    systemPrefersDark,
    styleOptions,
  )
}

/**
 * 订阅全局 themeMode（浅色 / 深色 / 跟随系统）、多套 2+1 主题配色、3 项风格参数与实时预览草稿，
 * 实时同步 <html> 的 .dark 类、data-palette / data-semantic-tone 属性、语义 CSS 变量与多标签页状态。
 */
export function useThemeEffect(): void {
  const themeMode = useLayoutStore((s) => s.themeMode)
  const activePaletteId = useLayoutStore((s) => s.activePaletteId)
  const customPalettes = useLayoutStore((s) => s.customPalettes)
  const draftPaletteSeeds = useLayoutStore((s) => s.draftPaletteSeeds)

  useEffect(() => {
    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null

    const sync = () => {
      applyResolvedTheme(
        themeMode,
        activePaletteId,
        customPalettes,
        draftPaletteSeeds,
        mediaQuery?.matches ?? false,
        FIXED_THEME_STYLE_OPTIONS,
      )
    }

    sync()

    if (!mediaQuery || themeMode !== 'system') {
      return
    }

    const handleSystemChange = () => {
      sync()
    }

    mediaQuery.addEventListener('change', handleSystemChange)
    return () => {
      mediaQuery.removeEventListener('change', handleSystemChange)
    }
  }, [
    themeMode,
    activePaletteId,
    customPalettes,
    draftPaletteSeeds,
  ])

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === LAYOUT_STORAGE_KEY) {
        void useLayoutStore.persist.rehydrate()
      }
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])
}
