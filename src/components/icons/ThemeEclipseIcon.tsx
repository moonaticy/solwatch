// From Uiverse.io by Pradeepsaranbishnoi - https://uiverse.io/Pradeepsaranbishnoi/strong-treefrog-90
// MIT License, Copyright (c) Pradeepsaranbishnoi (Pradeep Saran)

import { useId } from 'react'

export interface ThemeEclipseIconProps {
  isDark: boolean
  size?: number
  className?: string
}

/**
 * 日食弯月变形主题图标（纯 React 状态驱动 + SVG <mask> 真透明镂空）
 * - 浅色态：#FF0080 -> #FF8C00（70%）暖色日轮；
 * - 深色态：#8983F7 -> #A3DAFB（70%）冷色弯月，右上角遮罩圆平滑缩放入场。
 */
export function ThemeEclipseIcon({
  isDark,
  size = 18,
  className = '',
}: ThemeEclipseIconProps) {
  const uid = useId().replace(/:/g, '')
  const maskId = `wf-eclipse-mask-${uid}`
  const sunGradId = `wf-eclipse-sun-${uid}`
  const moonGradId = `wf-eclipse-moon-${uid}`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      data-dark={isDark ? 'true' : 'false'}
      className={`wf-theme-eclipse-svg shrink-0 ${className}`.trim()}
    >
      <defs>
        {/* 40deg 渐变近似坐标：从左下 (x1, y1) 指向右上 (x2, y2) */}
        <linearGradient
          id={sunGradId}
          x1="18%"
          y1="88%"
          x2="82%"
          y2="12%"
        >
          <stop offset="0%" stopColor="#FF0080" />
          <stop offset="70%" stopColor="#FF8C00" />
        </linearGradient>

        <linearGradient
          id={moonGradId}
          x1="18%"
          y1="88%"
          x2="82%"
          y2="12%"
        >
          <stop offset="0%" stopColor="#8983F7" />
          <stop offset="70%" stopColor="#A3DAFB" />
        </linearGradient>

        {/* 真透明镂空遮罩：白底保留星体，黑圆随 isDark 从右上角平滑放大掏空成弯月 */}
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="#ffffff" />
          <circle
            cx="17.2"
            cy="7.2"
            r="7.4"
            fill="#000000"
            className="wf-theme-eclipse-cutout"
          />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        {/* 浅色日轮层 */}
        <circle
          cx="12"
          cy="12"
          r="9.2"
          fill={`url(#${sunGradId})`}
          className="wf-theme-eclipse-sun"
        />

        {/* 深色弯月层（保持优雅冷月渐变，通过 opacity 叠化过渡） */}
        <circle
          cx="12"
          cy="12"
          r="9.2"
          fill={`url(#${moonGradId})`}
          className="wf-theme-eclipse-moon"
        />
      </g>
    </svg>
  )
}
