import { useEffect, useState, type ReactNode } from 'react'
import { resolveCustomGameIcon, type GameIconId } from './iconRegistry'
import { PLACEHOLDER_ICON_MAP } from './PlaceholderIcons'

export interface GameIconProps {
  id: GameIconId
  /** 渲染边长（px，默认 18） */
  size?: number
  className?: string
  /** 强制覆写像素画锐利模式（不传则遵循注册表默认规则，默认 false 平滑渲染） */
  pixelated?: boolean
  /** 当无自定义资产且注册表无内置占位 SVG 时的回退图标 */
  fallback?: ReactNode
  /** 是否为纯装饰性图标（默认 true，自动附加 aria-hidden="true"） */
  decorative?: boolean
  /** decorative=false 时的无障碍替代文本 */
  alt?: string
  /** 自定义图片加载失败时通知外层容器同步回退至矢量默认态 */
  onImageError?: () => void
}

/**
 * 统一游戏图标渲染组件：
 * 1. 若 src/assets/custom-icons/<id>.{png,webp,svg} 存在且加载正常，渲染 <img>（object-contain 保比例 + 高分屏平滑直出）；
 * 2. 若未放入自定义资产或图片加载异常（onError），零裂图回退至内置矢量占位 SVG 或 fallback 图标。
 */
export function GameIcon({
  id,
  size = 18,
  className = '',
  pixelated,
  fallback,
  decorative = true,
  alt = '',
  onImageError,
}: GameIconProps) {
  const customAsset = resolveCustomGameIcon(id)
  const [imgFailed, setImgFailed] = useState<boolean>(false)

  useEffect(() => {
    setImgFailed(false)
  }, [customAsset?.src])

  if (customAsset && !imgFailed) {
    const usePixelated = pixelated ?? customAsset.pixelated
    const scaleStyle =
      customAsset.scale !== 1
        ? { transform: `scale(${customAsset.scale})` }
        : undefined

    return (
      <img
        src={customAsset.src}
        alt={decorative ? '' : alt}
        aria-hidden={decorative ? true : undefined}
        width={size}
        height={size}
        draggable={false}
        onError={() => {
          setImgFailed(true)
          onImageError?.()
        }}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          ...scaleStyle,
        }}
        className={`inline-block shrink-0 select-none object-contain ${
          usePixelated ? 'wf-pixel-icon' : ''
        } ${className}`}
      />
    )
  }

  const PlaceholderSvg = PLACEHOLDER_ICON_MAP[id]
  if (PlaceholderSvg) {
    return (
      <PlaceholderSvg
        size={size}
        aria-hidden={decorative ? true : undefined}
        className={`inline-block shrink-0 ${className}`}
      />
    )
  }

  if (fallback) {
    return (
      <span
        aria-hidden={decorative ? true : undefined}
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
      >
        {fallback}
      </span>
    )
  }

  return null
}
