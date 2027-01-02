/**
 * 科研聚合模块（深层科研 / 时光科研）专属占位几何 SVG 图标
 *
 * 视觉规范：
 * - 零外部图片链接，采用几何内联 SVG，支持 currentColor 语义着色与任意尺寸无损缩放。
 */

export interface ArchimedeaIconProps {
  className?: string
}

/**
 * 科研聚合大模块占位几何图标：双轨星环与实验棱镜徽章
 */
export function ArchimedeaGroupIcon({
  className = 'h-4 w-4',
}: ArchimedeaIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <polygon
        points="12,2.4 20.2,7.2 20.2,16.8 12,21.6 3.8,16.8 3.8,7.2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12"
        r="4.5"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.55"
      />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  )
}
