import type { CycleTone, OpenWorldId } from '../../services/parsers/types'

/**
 * 开放世界单条目的暗夜右角柔光氛围层：
 * - 浅色模式（1-B）完全隐藏，确保 5 条世界托盘回归 100% 纯净哑光 --bg-panel，零茶渍感；
 * - 深色模式（深色 B）严格收束在最右侧 20–25% 区域（径向柔光轻衬倒计时，绝不污染左侧文字与生态芯片）。
 * 所有装饰层均严格设置 pointer-events-none 与 aria-hidden，绝不阻挡点击或整卡拖拽。
 */
export function WorldAmbientBackdrop({
  tone,
}: {
  worldId?: OpenWorldId
  tone: CycleTone
}) {
  return (
    <div
      aria-hidden="true"
      data-sem-tone={tone}
      className="wf-sem-ambient pointer-events-none absolute inset-y-0 right-0 z-0 hidden w-[30%] max-w-[180px] select-none dark:block"
    />
  )
}

/**
 * 突击卡片右下角：极简几何单色阵营线稿暗纹
 * 浅色透明度 0.08，深色透明度 0.14
 */
export function SortieFactionWatermark({
  faction,
  className,
}: {
  faction: string
  className?: string
}) {
  const normalized = faction.toLowerCase()
  const kind: 'grineer' | 'corpus' | 'infested' | 'other' =
    normalized.includes('grineer') || normalized.includes('克隆尼')
      ? 'grineer'
      : normalized.includes('corpus') || normalized.includes('科普斯')
        ? 'corpus'
        : normalized.includes('infest') || normalized.includes('感染')
          ? 'infested'
          : 'other'

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={
        className ??
        'pointer-events-none absolute right-2 bottom-2 z-0 h-28 w-28 select-none text-[var(--text-primary)] opacity-[0.075] dark:opacity-[0.13]'
      }
    >
      {kind === 'grineer' && (
        <>
          <path d="M60 16 A44 44 0 1 1 20 78" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M60 30 A30 30 0 1 1 32 72" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M40 44 L60 60 L80 44" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="60" y1="60" x2="60" y2="96" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="60" cy="36" r="3.5" fill="currentColor" />
        </>
      )}

      {kind === 'corpus' && (
        <>
          <polygon points="60,14 102,38 102,82 60,106 18,82 18,38" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="60,30 86,45 86,75 60,90 34,75 34,45" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="60" y1="14" x2="60" y2="30" stroke="currentColor" strokeWidth="1.8" />
          <line x1="60" y1="90" x2="60" y2="106" stroke="currentColor" strokeWidth="1.8" />
          <rect x="52" y="52" width="16" height="16" stroke="currentColor" strokeWidth="1.8" />
        </>
      )}

      {kind === 'infested' && (
        <>
          <path d="M60 14 C78 36 86 58 60 106 C34 58 42 36 60 14 Z" stroke="currentColor" strokeWidth="2" />
          <path d="M24 44 C42 52 54 66 60 90 C66 66 78 52 96 44" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="60" cy="48" r="7" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="44" cy="70" r="3" fill="currentColor" />
          <circle cx="76" cy="70" r="3" fill="currentColor" />
        </>
      )}

      {kind === 'other' && (
        <>
          <polygon points="60,14 104,60 60,106 16,60" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="60" cy="60" r="18" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="60" cy="60" r="5" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

/**
 * 虚空商人（Baro Ki'Teer）右侧背景：极简奥罗金菱形 / 虚空之印几何暗纹
 * 浅色透明度 0.08，深色透明度 0.14
 */
export function VoidTraderWatermark() {
  return (
    <svg
      viewBox="0 0 140 120"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute right-2 top-1/2 z-0 h-28 w-32 -translate-y-1/2 select-none text-[var(--accent)] opacity-[0.09] dark:opacity-[0.15]"
    >
      <polygon points="78,12 122,60 78,108 34,60" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      <polygon points="78,28 106,60 78,92 50,60" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <polygon points="78,44 91,60 78,76 65,60" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <line x1="78" y1="6" x2="78" y2="114" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 4" />
      <circle cx="24" cy="60" r="3" fill="currentColor" />
      <circle cx="130" cy="60" r="3" fill="currentColor" />
    </svg>
  )
}

/**
 * 仲裁当前主卡片角落：极简六边形仲裁徽记暗纹
 * 浅色透明度 0.10，深色透明度 0.16
 */
export function ArbitrationHexWatermark() {
  return (
    <svg
      viewBox="0 0 112 112"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute -right-2 -bottom-2 z-0 h-24 w-24 select-none text-[var(--accent)] opacity-[0.10] dark:opacity-[0.16]"
    >
      <polygon points="56,10 96,33 96,79 56,102 16,79 16,33" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round" />
      <polygon points="56,24 84,40 84,72 56,88 28,72 28,40" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <line x1="56" y1="18" x2="56" y2="94" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M42 46 L56 36 L70 46" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="56" cy="56" r="4" fill="currentColor" />
    </svg>
  )
}
