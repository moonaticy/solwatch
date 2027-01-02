import { useEffect, useState, type ReactNode } from 'react'
import { GameIcon } from './GameIcon'
import { resolveCustomGameIcon, type ModuleIconId } from './iconRegistry'

export type ModuleIconBoxSize = 'regular' | 'compact' | 'strip'

export interface ModuleIconBoxProps {
  /** 主卡模块槽位 ID（启用双态容器与统一主题主色轻 Duotone 徽章盒） */
  iconId?: ModuleIconId
  /** 兼容兜底图标（当未传 iconId 时渲染） */
  fallbackIcon?: ReactNode
  /** 盒体档位：regular(32×32) / compact(28×28) / strip(24×24) */
  size?: ModuleIconBoxSize
  className?: string
}

const BOX_SIZE_SPEC: Record<
  ModuleIconBoxSize,
  { boxClass: string; vectorPx: number; customPx: number }
> = {
  regular: {
    boxClass: 'h-8 w-8',
    vectorPx: 20,
    customPx: 26,
  },
  compact: {
    boxClass: 'h-7 w-7',
    vectorPx: 18,
    customPx: 22,
  },
  strip: {
    boxClass: 'h-6 w-6',
    vectorPx: 16,
    customPx: 20,
  },
}

/**
 * Bento v3.0 共享双态模块图标盒（CardShell 正常态/编辑态与全清收缩极简条共用）：
 * - 矢量默认态：全站 13 卡统一收口为当前主题主色（--accent），常规态呈 2-A 微光浅浮雕徽章盒，
 *   minimal 极简态自动联动 2-B 净底主色标，并带 160ms 悬停微反馈（兼容 prefers-reduced-motion）；
 * - 自定义图片直出态：命中 src/assets/custom-icons/<id>.{svg,webp,png} 时自动切至中性纯净底
 *   （零 --accent 叠底防串色）并放大图标占比（26 / 22 / 20px），加载异常时无缝回退矢量态。
 */
export function ModuleIconBox({
  iconId,
  fallbackIcon,
  size = 'regular',
  className = '',
}: ModuleIconBoxProps) {
  const customAsset = iconId ? resolveCustomGameIcon(iconId) : null
  const [imgFailed, setImgFailed] = useState<boolean>(false)

  useEffect(() => {
    setImgFailed(false)
  }, [customAsset?.src])

  const spec = BOX_SIZE_SPEC[size]
  const isCustomActive = Boolean(iconId && customAsset && !imgFailed)
  const isVectorActive = !isCustomActive

  const surfaceClass = isCustomActive
    ? 'bg-[var(--bg-panel)] ring-1 ring-[var(--border-hairline)]'
    : 'wf-module-icon-box'

  return (
    <div
      data-vector={isVectorActive ? 'true' : undefined}
      className={`flex shrink-0 items-center justify-center rounded-[var(--radius-item)] ${spec.boxClass} ${surfaceClass} ${className}`}
    >
      {iconId ? (
        <GameIcon
          id={iconId}
          size={isCustomActive ? spec.customPx : spec.vectorPx}
          fallback={fallbackIcon}
          onImageError={() => setImgFailed(true)}
        />
      ) : (
        fallbackIcon
      )}
    </div>
  )
}
