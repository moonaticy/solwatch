import { useState, type CSSProperties } from 'react'
import { motion, useReducedMotion } from 'motion/react'

export interface AnimatedToolIconProps {
  /** 图标尺寸（默认 14px，支持 Tailwind className 覆盖） */
  size?: number
  /** 由外部按钮 hover/active 态驱动的激活信号；未传时图标自身监听 pointerEnter/Leave */
  active?: boolean
  /** 统一校准至 1.75px 线宽与全站主卡矢量图标同源 */
  strokeWidth?: number
  className?: string
  style?: CSSProperties
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]
const EASE_SPRING: [number, number, number, number] = [0.34, 1.45, 0.64, 1]

function useHoverState(controlledActive?: boolean) {
  const [hovered, setHovered] = useState(false)
  const isActive = controlledActive !== undefined ? controlledActive : hovered
  const handlers =
    controlledActive !== undefined
      ? {}
      : {
          onMouseEnter: () => setHovered(true),
          onMouseLeave: () => setHovered(false),
        }
  return { isActive, handlers }
}

/**
 * lucide-animated 风格：SlidersHorizontalIcon
 * 常态完全静止；悬停时三根滑块微幅错位滑动，呈现控制中心精密手感。
 */
export function AnimatedSlidersIcon({
  size = 14,
  active,
  strokeWidth = 1.75,
  className = '',
  ...rest
}: AnimatedToolIconProps) {
  const reduced = useReducedMotion()
  const { isActive, handlers } = useHoverState(active)
  const animate = !reduced && isActive

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...handlers}
      {...rest}
    >
      {/* 上行滑杆 */}
      <line x1="3" y1="6" x2="21" y2="6" />
      <motion.circle
        cx="15"
        cy="6"
        r="2.25"
        fill="var(--bg-card)"
        initial={false}
        animate={{ cx: animate ? 10 : 15 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
      />

      {/* 中行滑杆 */}
      <line x1="3" y1="12" x2="21" y2="12" />
      <motion.circle
        cx="9"
        cy="12"
        r="2.25"
        fill="var(--bg-card)"
        initial={false}
        animate={{ cx: animate ? 14 : 9 }}
        transition={{ duration: 0.22, delay: animate ? 0.02 : 0, ease: EASE_OUT }}
      />

      {/* 下行滑杆 */}
      <line x1="3" y1="18" x2="21" y2="18" />
      <motion.circle
        cx="16"
        cy="18"
        r="2.25"
        fill="var(--bg-card)"
        initial={false}
        animate={{ cx: animate ? 11.5 : 16 }}
        transition={{ duration: 0.22, delay: animate ? 0.04 : 0, ease: EASE_OUT }}
      />
    </svg>
  )
}

/**
 * lucide-animated 风格：BellIcon
 * 悬停时铃体轻摆一拍、铃舌微随动，随后立即静止。
 */
export function AnimatedBellIcon({
  size = 14,
  active,
  strokeWidth = 1.75,
  className = '',
  style,
}: AnimatedToolIconProps) {
  const reduced = useReducedMotion()
  const { isActive, handlers } = useHoverState(active)
  const animate = !reduced && isActive

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ ...style, originX: 0.5, originY: 0.17 }}
      initial={false}
      animate={animate ? { rotate: [0, -11, 9, -4, 0] } : { rotate: 0 }}
      transition={{ duration: 0.38, ease: EASE_OUT }}
      {...handlers}
    >
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </motion.svg>
  )
}

/**
 * lucide-animated 风格：LockIcon
 * 悬停时锁梁微幅轻抬归位，传达「点击解锁/锁定」的机械触感。
 */
export function AnimatedLockIcon({
  size = 14,
  active,
  strokeWidth = 1.75,
  className = '',
  ...rest
}: AnimatedToolIconProps) {
  const reduced = useReducedMotion()
  const { isActive, handlers } = useHoverState(active)
  const animate = !reduced && isActive

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...handlers}
      {...rest}
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <motion.path
        d="M7 11V7a5 5 0 0 1 10 0v4"
        initial={false}
        animate={animate ? { y: -1.4 } : { y: 0 }}
        transition={{ duration: 0.2, ease: EASE_SPRING }}
      />
    </svg>
  )
}

/**
 * lucide-animated 风格：LayoutGridIcon
 * 悬停时 4 枚 Bento 方格做极轻的向外错峰张开，呼应「编辑布局」语义。
 */
export function AnimatedLayoutGridIcon({
  size = 14,
  active,
  strokeWidth = 1.75,
  className = '',
  ...rest
}: AnimatedToolIconProps) {
  const reduced = useReducedMotion()
  const { isActive, handlers } = useHoverState(active)
  const animate = !reduced && isActive

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...handlers}
      {...rest}
    >
      <motion.rect
        width="7"
        height="7"
        x="3"
        y="3"
        rx="1.5"
        initial={false}
        animate={animate ? { x: 2.3, y: 2.3 } : { x: 3, y: 3 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
      />
      <motion.rect
        width="7"
        height="7"
        x="14"
        y="3"
        rx="1.5"
        initial={false}
        animate={animate ? { x: 14.7, y: 2.3 } : { x: 14, y: 3 }}
        transition={{ duration: 0.2, delay: animate ? 0.02 : 0, ease: EASE_OUT }}
      />
      <motion.rect
        width="7"
        height="7"
        x="14"
        y="14"
        rx="1.5"
        initial={false}
        animate={animate ? { x: 14.7, y: 14.7 } : { x: 14, y: 14 }}
        transition={{ duration: 0.2, delay: animate ? 0.04 : 0, ease: EASE_OUT }}
      />
      <motion.rect
        width="7"
        height="7"
        x="3"
        y="14"
        rx="1.5"
        initial={false}
        animate={animate ? { x: 2.3, y: 14.7 } : { x: 3, y: 14 }}
        transition={{ duration: 0.2, delay: animate ? 0.06 : 0, ease: EASE_OUT }}
      />
    </svg>
  )
}

/**
 * lucide-animated 风格：DownloadIcon
 * 悬停时箭头轻探落入托盘，直观传达导出下载方向。
 */
export function AnimatedDownloadIcon({
  size = 14,
  active,
  strokeWidth = 1.75,
  className = '',
  ...rest
}: AnimatedToolIconProps) {
  const reduced = useReducedMotion()
  const { isActive, handlers } = useHoverState(active)
  const animate = !reduced && isActive

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...handlers}
      {...rest}
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <motion.g
        initial={false}
        animate={animate ? { y: 1.75 } : { y: 0 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
      >
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" x2="12" y1="15" y2="3" />
      </motion.g>
    </svg>
  )
}

/**
 * lucide-animated 风格：UploadIcon
 * 悬停时箭头轻盈上提，直观传达导入上传方向。
 */
export function AnimatedUploadIcon({
  size = 14,
  active,
  strokeWidth = 1.75,
  className = '',
  ...rest
}: AnimatedToolIconProps) {
  const reduced = useReducedMotion()
  const { isActive, handlers } = useHoverState(active)
  const animate = !reduced && isActive

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...handlers}
      {...rest}
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <motion.g
        initial={false}
        animate={animate ? { y: -1.75 } : { y: 0 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
      >
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" x2="12" y1="3" y2="15" />
      </motion.g>
    </svg>
  )
}

/**
 * animate-ui Copy Button + lucide-animated CopyIcon 融合原语：
 * - 未复制态：悬停时前层文档卡片轻错位；
 * - 复制成功态（copied=true）：复制图标缩隐，对勾弹性绘制微弹切入；复位时平滑回弹。
 */
export function AnimatedCopyIcon({
  size = 14,
  copied = false,
  active,
  strokeWidth = 1.75,
  className = '',
  ...rest
}: AnimatedToolIconProps & { copied?: boolean }) {
  const reduced = useReducedMotion()
  const { isActive, handlers } = useHoverState(active)
  const hoverShift = !reduced && !copied && isActive

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...handlers}
      {...rest}
    >
      {/* 复制双页图标层 */}
      <motion.g
        initial={false}
        animate={
          copied
            ? { opacity: 0, scale: reduced ? 1 : 0.65 }
            : { opacity: 1, scale: 1 }
        }
        transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
        style={{ originX: 0.5, originY: 0.5 }}
      >
        <motion.rect
          width="14"
          height="14"
          x="8"
          y="8"
          rx="2"
          ry="2"
          initial={false}
          animate={hoverShift ? { x: 9, y: 9 } : { x: 8, y: 8 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
        />
        <motion.path
          d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"
          initial={false}
          animate={hoverShift ? { x: -0.75, y: -0.75 } : { x: 0, y: 0 }}
          transition={{ duration: 0.18, ease: EASE_OUT }}
        />
      </motion.g>

      {/* 对勾确认层 */}
      <motion.path
        d="M5 13l4.5 4.5L19 7.5"
        initial={false}
        animate={
          copied
            ? {
                opacity: 1,
                pathLength: 1,
                scale: 1,
              }
            : {
                opacity: 0,
                pathLength: reduced ? 1 : 0.2,
                scale: reduced ? 1 : 0.72,
              }
        }
        transition={{
          duration: reduced ? 0 : 0.22,
          ease: copied ? EASE_SPRING : EASE_OUT,
        }}
        style={{ originX: 0.5, originY: 0.5 }}
      />
    </svg>
  )
}
