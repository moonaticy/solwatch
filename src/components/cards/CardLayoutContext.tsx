import { createContext, useContext, type ReactNode } from 'react'
import { computeGridPixelHeight, type CardId } from '../../store/defaultLayouts'

/**
 * 桌面 12 列网格五档宽度语义规范：
 * - 'micro'   : <= 1/6 宽（w <= 2，极简徽章态）
 * - 'quarter' : 1/4 宽（w = 3，四分之一紧凑纵列规范，如仲裁/钢铁侵袭/执刑官猎杀/突击）
 * - 'compact' : 1/3 宽（w = 4..5，三分之一标准窄卡）
 * - 'regular' : 1/2 宽（w = 6..7，半宽主卡）
 * - 'wide'    : >= 2/3 宽至全宽（w = 8..12，宽景与聚合多栏）
 */
export type CardWidthTier = 'micro' | 'quarter' | 'compact' | 'regular' | 'wide'
export type CardHeightTier = 's' | 'm' | 'l' | 'xl'

export interface CardLayoutContextValue {
  cardId: CardId
  gridW: number
  gridCols: number
  gridH: number
  /** 当前卡片真实像素高（= 4 * gridH - 16） */
  pixelHeight: number
  minW: number
  maxW: number
  minH: number
  widthTier: CardWidthTier
  heightTier: CardHeightTier
  isGridMode: boolean
  /** 是否处于桌面「同行对齐」浏览态（原生 12 列 CSS Grid 按内容自然定高） */
  isRowAlignBrowse: boolean
  /** 同行对齐浏览态下当前行是否被用户手动锁定了行高 */
  hasPinnedRowHeight: boolean
  /** 当前卡片容器是否受固定像素高度约束（自由拼图 / 编辑态 / 同行锚定滚动卡 / 同行手动定高行） */
  isFixedGridHeight: boolean
  /** 是否允许内部矮卡自适应均衡（进编辑态与自由拼图几何阈值内保持开启） */
  allowShortCardBalance: boolean
  /** 内部矮卡自适应均衡最大允许落差（同行对齐 140px，自由拼图 110px） */
  shortCardBalanceMaxSurplusPx: number
  /** 同行对齐浏览态下是否以 relative + absolute inset-0 锚定同行兄弟高度（如虚空裂缝 / 仲裁 / 到访期虚空商人） */
  isAnchoredScrollCard: boolean
  /** 同行对齐浏览态下独占整行的长列表卡最大像素高（非空时应用内部 max-height 滚动） */
  soloScrollMaxHeightPx: number | null
  /** 当前卡片是否独占所在视觉行（浏览态与编辑态均实时计算） */
  isSoloInRow: boolean
  /** 当前卡片尺寸（宽或高）是否偏离默认值 */
  isSizeModified: boolean
  /** 一键还原当前卡片（或同行对齐整行高度）至默认尺寸 */
  onResetSize?: () => void
}

export function deriveWidthTier(
  gridW: number,
  gridCols: number = 12,
): CardWidthTier {
  if (gridCols >= 12) {
    if (gridW <= 2) return 'micro'
    if (gridW === 3) return 'quarter'
    if (gridW <= 5) return 'compact'
    if (gridW <= 7) return 'regular'
    return 'wide'
  }
  if (gridCols === 2) {
    return gridW <= 1 ? 'quarter' : 'compact'
  }
  return 'compact'
}

/**
 * 基于真实像素高度阈值判定形态档位：
 * - <= 150px → 's'（极简打卡条 / 徽章态，如 h=4 即 112px）
 * - <= 320px → 'm'（标准紧凑态，如 h=9 即 272px）
 * - <= 540px → 'l'（舒展态，如 h=16~17 即 496~528px）
 * - > 540px  → 'xl'（高全景展开态）
 */
export function deriveHeightTier(pixelHeight: number): CardHeightTier {
  if (pixelHeight <= 150) return 's'
  if (pixelHeight <= 320) return 'm'
  if (pixelHeight <= 540) return 'l'
  return 'xl'
}

const DEFAULT_CARD_LAYOUT_CONTEXT: CardLayoutContextValue = {
  cardId: 'openWorlds',
  gridW: 6,
  gridCols: 12,
  gridH: 168,
  pixelHeight: computeGridPixelHeight(168),
  minW: 4,
  maxW: 6,
  minH: 44,
  widthTier: 'regular',
  heightTier: deriveHeightTier(computeGridPixelHeight(168)),
  isGridMode: false,
  isRowAlignBrowse: false,
  hasPinnedRowHeight: false,
  isFixedGridHeight: false,
  allowShortCardBalance: false,
  shortCardBalanceMaxSurplusPx: 140,
  isAnchoredScrollCard: false,
  soloScrollMaxHeightPx: null,
  isSoloInRow: false,
  isSizeModified: false,
}

const CardLayoutContext = createContext<CardLayoutContextValue>(
  DEFAULT_CARD_LAYOUT_CONTEXT,
)

export function CardLayoutProvider({
  value,
  children,
}: {
  value: CardLayoutContextValue
  children: ReactNode
}) {
  return (
    <CardLayoutContext.Provider value={value}>
      {children}
    </CardLayoutContext.Provider>
  )
}

export function useCardLayout(): CardLayoutContextValue {
  return useContext(CardLayoutContext)
}
