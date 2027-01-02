/**
 * 无尽回廊（The Circuit）与三大区域赏金（扎里曼 / 1999 / 解剖圣所）专属占位几何 SVG 图标与角标暗纹
 *
 * 视觉规范：
 * - 零外部图片链接，全部采用精致几何内联 SVG，支持 currentColor 语义着色与任意尺寸无损缩放。
 * - 如后续需要替换为定制美术图标（如本地 .svg / .webp 资产），只需直接替换以下对应组件的返回值即可，
 *   全站（卡片标题栏、1×1 打卡徽章、2×1 横条态、设置抽屉磁贴与碎纸机待命区）将自动同步生效。
 */

export interface EndgameIconProps {
  className?: string
}

/**
 * 区域赏金聚合大模块占位几何图标：三核菱星 / 枢纽聚合徽章
 */
export function AreaBountiesGroupIcon({
  className = 'h-4 w-4',
}: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <polygon
        points="12,2.5 20.5,7.4 20.5,16.6 12,21.5 3.5,16.6 3.5,7.4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <polygon
        points="12,6.4 16.2,12 12,17.6 7.8,12"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  )
}

/**
 * 平原赏金聚合大模块占位几何图标：天体地平线 / 开放世界徽章
 */
export function PlainBountiesGroupIcon({
  className = 'h-4 w-4',
}: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="9"
        r="3.8"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M3 17.4L8.2 11.8L12.2 15.6L16 11L21 17.4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.5 20.2H19.5"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * 无尽回廊占位几何图标：双环星轨 / 无限螺旋徽章
 * （后续一键替换定制美术图入口：替换本组件内 <svg> 即可）
 */
export function CircuitIcon({ className = 'h-4 w-4' }: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* 外环螺旋双弧 */}
      <path
        d="M12 2.8A9.2 9.2 0 1 1 3.4 15.2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M12 21.2A9.2 9.2 0 0 1 3.9 7.6"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeDasharray="2.8 3.2"
      />
      {/* 内嵌棱晶回廊核心 */}
      <polygon
        points="12,6.4 17.2,12 12,17.6 6.8,12"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
      {/* 中心焦点 */}
      <circle cx="12" cy="12" r="1.8" fill="currentColor" />
    </svg>
  )
}

/**
 * 扎里曼赏金占位几何图标：双弧虚空菱晶徽章
 * （后续一键替换定制美术图入口：替换本组件内 <svg> 即可）
 */
export function ZarimanBountyIcon({ className = 'h-4 w-4' }: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M5.6 5.2A9.2 9.2 0 0 0 5.6 18.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M18.4 5.2A9.2 9.2 0 0 1 18.4 18.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <polygon
        points="12,3.4 16.4,12 12,20.6 7.6,12"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" />
    </svg>
  )
}

/**
 * 1999（霍瓦尼亚 / 六人组）赏金占位几何图标：六芒方框 / 复古脉冲终端徽章
 * （后续一键替换定制美术图入口：替换本组件内 <svg> 即可）
 */
export function HexBountyIcon({ className = 'h-4 w-4' }: EndgameIconProps) {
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
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <rect
        x="7.6"
        y="7.6"
        width="8.8"
        height="8.8"
        rx="2"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.45"
      />
      <path
        d="M9.6 12H11L11.8 10.1L12.9 13.9L13.6 12H14.6"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * 解剖圣所赏金占位几何图标：圣所双拱 / 熵能之眼徽章
 * （后续一键替换定制美术图入口：替换本组件内 <svg> 即可）
 */
export function SanctumBountyIcon({ className = 'h-4 w-4' }: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M3.2 12C5.6 7.5 8.6 5.5 12 5.5C15.4 5.5 18.4 7.5 20.8 12C18.4 16.5 15.4 18.5 12 18.5C8.6 18.5 5.6 16.5 3.2 12Z"
        fill="currentColor"
        fillOpacity="0.13"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12"
        r="3.2"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="12" r="1.25" fill="currentColor" />
      <line
        x1="12"
        y1="2.4"
        x2="12"
        y2="5.2"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <line
        x1="12"
        y1="18.8"
        x2="12"
        y2="21.6"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** 无尽回廊卡片右下角极简螺旋暗纹（pointer-events-none，零交互遮挡） */
export function CircuitWatermark() {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute -right-2 -bottom-2 z-0 h-28 w-28 select-none text-[var(--accent)] opacity-[0.065] dark:opacity-[0.11]"
    >
      <circle cx="60" cy="60" r="46" stroke="currentColor" strokeWidth="1.8" />
      <circle
        cx="60"
        cy="60"
        r="34"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeDasharray="5 5"
      />
      <polygon
        points="60,26 94,60 60,94 26,60"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="60" cy="60" r="4.5" fill="currentColor" />
    </svg>
  )
}

/**
 * 夜灵平野赏金占位几何图标：平野曦阳 / 地平线徽章
 * （后续一键替换定制美术图入口：替换本组件内 <svg> 即可）
 */
export function CetusBountyIcon({ className = 'h-4 w-4' }: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="10"
        r="4.2"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <path
        d="M12 2.8V4.4M17.2 5L16.1 6.1M6.8 5L7.9 6.1"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M3 16.2Q8.2 12.6 13.6 15.2T21 14.4"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M5 19.6Q12 16.8 19 19.6"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * 奥布山谷赏金占位几何图标：冰川棱峰 / 索拉里斯晶菱徽章
 * （后续一键替换定制美术图入口：替换本组件内 <svg> 即可）
 */
export function SolarisBountyIcon({ className = 'h-4 w-4' }: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M3.2 18.6L9 8.2L13 13.6L16.4 6.6L20.8 18.6H3.2Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <polygon
        points="12,2.6 13.8,4.8 12,7 10.2,4.8"
        fill="currentColor"
      />
    </svg>
  )
}

/**
 * 魔胎之境赏金占位几何图标：双龙星轨 / 隔离库环印徽章
 * （后续一键替换定制美术图入口：替换本组件内 <svg> 即可）
 */
export function DeimosBountyIcon({ className = 'h-4 w-4' }: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeWidth="1.65"
      />
      <circle
        cx="12"
        cy="12"
        r="4.2"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeDasharray="3 2.5"
      />
      <circle cx="12" cy="3.5" r="1.7" fill="currentColor" />
      <circle cx="12" cy="20.5" r="1.7" fill="currentColor" />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" />
    </svg>
  )
}

/**
 * 熔城赏金聚合大模块占位几何图标：熔炉棱盾 / 熔城星徽
 */
export function FornaxBountiesGroupIcon({
  className = 'h-4 w-4',
}: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2.6L19.6 6.8V14.2C19.6 17.8 16.5 20.3 12 21.6C7.5 20.3 4.4 17.8 4.4 14.2V6.8L12 2.6Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M12 7.2C13.7 9.4 15.1 11.2 15.1 13.3C15.1 15.1 13.7 16.5 12 16.5C10.3 16.5 8.9 15.1 8.9 13.3C8.9 11.2 10.3 9.4 12 7.2Z"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13.5" r="1.3" fill="currentColor" />
    </svg>
  )
}

/**
 * 熔城 · 终绽休息室（Casino）占位几何图标：霓虹方片筹码徽章
 */
export function FornaxCasinoBountyIcon({
  className = 'h-4 w-4',
}: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <polygon
        points="12,2.6 20.4,12 12,21.4 3.6,12"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <polygon
        points="12,7.2 16.2,12 12,16.8 7.8,12"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" />
    </svg>
  )
}

/**
 * 熔城 · 万生巢 90-BF（Docks）占位几何图标：泊位龙门 / 巢舱锚印徽章
 */
export function FornaxDocksBountyIcon({
  className = 'h-4 w-4',
}: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4.2 8.2L12 3.6L19.8 8.2V15.8L12 20.4L4.2 15.8V8.2Z"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M12 7.5V16.2M8.2 11.4H15.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M8.4 14.6C9.4 16 10.6 16.7 12 16.7C13.4 16.7 14.6 16 15.6 14.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="7.2" r="1.25" fill="currentColor" />
    </svg>
  )
}

/**
 * 熔城 · 长者锈园（Junkyard）占位几何图标：工业齿轮 / 废铁熔核徽章
 */
export function FornaxJunkyardBountyIcon({
  className = 'h-4 w-4',
}: EndgameIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle
        cx="12"
        cy="12"
        r="5.6"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="12" r="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M12 3V5.4M12 18.6V21M3 12H5.4M18.6 12H21M5.6 5.6L7.4 7.4M16.6 16.6L18.4 18.4M18.4 5.6L16.6 7.4M7.4 16.6L5.6 18.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}
