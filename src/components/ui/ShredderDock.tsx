/**
 * M6 阶段 3.2d：碎纸片立体形态升级（不等宽段切 + 3D 翻滚折光）& 侧栏极简提示文案
 *
 * - 极简纯色悬浮面板 + 顶部唯一单行提示「拖动至此处移除」（拖近竖向碎纸线时同步转为 --accent）
 * - 不等宽纵切（6px ~ 13px，总和严格等于 H）+ 交错段切（1~3 段不等长，总和严格等于 W），
 *   卡片喂入竖线时右侧片段率先脱缝、中左片段错落接力飞出。
 * - 伪 3D 轴向螺旋翻滚（phi / phiVel / twistRate）：
 *   逐 SLIVER = 2 切片透视压窄、正反面切换（正面真实快照 / 背面素净纸背）与轻量折角明暗叠色（零 shadowBlur）。
 * - 保留三段非线性物理节奏（~0.92s - 1.04s）：
 *   阶段 A 利落咬合急抽 → 阶段 B 递增风力急加速 + C/S/翻滚差异化姿态甩出屏幕 → 50ms 停顿 →
 *   阶段 C 错峰高速飞入 + 阻尼弹簧微弧线收拢，phi 归向最近 2π 正面平展态，像素级无缝拼合交接。
 */

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { ArrowRightToLine, RotateCcw } from 'lucide-react'
import {
  CARD_META_LIST,
  PAGE_CARD_IDS,
  type CardId,
  type CardMeta,
} from '../../store/defaultLayouts'
import { useLayoutStore } from '../../store/useLayoutStore'
import { CARD_TILE_ICONS } from '../icons/cardTileIcons'
import './ShredderDock.css'

// ==================== 三段非线性物理常量（总耗时 ~0.92s - 1.04s） ====================
const TUG = 2.65
const TUG_DECAY = 0.1
const OVER = 64
const SLIVER = 2
const DEG = Math.PI / 180
const TAU = Math.PI * 2

const DOCK_WIDTH = 216
const INSET = 12
const HINT_TOP_CLEARANCE = 42
const FEED_SPEED = 540
const PAUSE_DURATION = 0.05
const REASSEMBLE_OMEGA = 19
const REASSEMBLE_ZETA = 0.92
const REASSEMBLE_MAX_SEC = 0.64

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v))
const ease = (from: number, to: number, dt: number, tau: number): number =>
  from + (to - from) * (1 - Math.exp(-dt / tau))
const smooth = (t: number): number => {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}
const pick = (lo: number, hi: number): number =>
  lo + Math.random() * (hi - lo)
const side = (): number => (Math.random() < 0.5 ? -1 : 1)
const wrapPi = (angle: number): number => {
  const wrapped = ((angle + Math.PI) % TAU + TAU) % TAU - Math.PI
  return wrapped
}
const isReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

/** 解析阻尼弹簧积分器 */
const spring = (
  p: number,
  v: number,
  target: number,
  dt: number,
  omega: number,
  zeta = REASSEMBLE_ZETA,
): [number, number] => {
  const x0 = p - target
  const decay = Math.exp(-zeta * omega * dt)
  if (zeta < 1) {
    const wd = omega * Math.sqrt(1 - zeta * zeta)
    const c = Math.cos(wd * dt)
    const s = Math.sin(wd * dt)
    const b = (v + zeta * omega * x0) / wd
    const nextX = (x0 * c + b * s) * decay
    const nextV =
      ((b * wd - x0 * zeta * omega) * c - (x0 * wd + b * zeta * omega) * s) *
      decay
    return [target + nextX, nextV]
  }
  const term = v + omega * x0
  return [
    target + (x0 + term * dt) * decay,
    (v - omega * term * dt) * decay,
  ]
}

interface SnapshotResult {
  tex: HTMLCanvasElement
  scale: number
}

const dataUrlCache = new Map<string, Promise<string>>()

const fetchDataUrl = (src: string): Promise<string> => {
  if (!src || src.startsWith('data:')) return Promise.resolve(src)
  const hit = dataUrlCache.get(src)
  if (hit) return hit
  const job = fetch(src, { mode: 'cors' })
    .then((res) => res.blob())
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result ?? ''))
          reader.onerror = () => reject(reader.error)
          reader.readAsDataURL(blob)
        }),
    )
  dataUrlCache.set(src, job)
  job.catch(() => dataUrlCache.delete(src))
  return job
}

/** DOM 克隆计算样式 + SVG foreignObject 光栅化高分屏纹理 */
const snapshot = (
  node: HTMLElement,
  W: number,
  H: number,
): Promise<SnapshotResult> => {
  const clone = node.cloneNode(true) as HTMLElement
  const src = [node, ...Array.from(node.querySelectorAll('*'))]
  const dst = [clone, ...Array.from(clone.querySelectorAll('*'))]
  const images: Array<[HTMLImageElement, string]> = []

  for (let i = 0; i < src.length; i += 1) {
    const cs = getComputedStyle(src[i])
    const dstEl = dst[i] as HTMLElement
    const style = dstEl.style
    for (let j = 0; j < cs.length; j += 1) {
      const prop = cs[j]
      style.setProperty(prop, cs.getPropertyValue(prop))
    }
    if (dstEl.tagName === 'IMG') {
      const srcImg = src[i] as HTMLImageElement
      images.push([dstEl as HTMLImageElement, srcImg.currentSrc || srcImg.src])
    }
  }

  Object.assign(clone.style, {
    position: 'relative',
    inset: 'auto',
    margin: '0',
    transform: 'none',
    filter: 'none',
    transition: 'none',
    width: `${W}px`,
    height: `${H}px`,
  })
  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  const scale = Math.min(3, window.devicePixelRatio || 1)

  return Promise.all(
    images.map(async ([img, from]) => {
      img.removeAttribute('srcset')
      img.removeAttribute('loading')
      try {
        img.setAttribute('src', await fetchDataUrl(from))
      } catch {
        img.removeAttribute('src')
        img.style.background = 'rgba(127, 127, 127, 0.25)'
      }
    }),
  ).then(
    () =>
      new Promise<SnapshotResult>((resolve, reject) => {
        const markup = new XMLSerializer().serializeToString(clone)
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="${W}" height="${H}">${markup}</foreignObject></svg>`
        const img = new Image()
        img.onload = () => {
          const tex = document.createElement('canvas')
          tex.width = Math.ceil(W * scale)
          tex.height = Math.ceil(H * scale)
          const ctx = tex.getContext('2d')
          if (!ctx) {
            reject(new Error('snapshot-ctx'))
            return
          }
          ctx.drawImage(img, 0, 0, tex.width, tex.height)
          resolve({ tex, scale })
        }
        img.onerror = () => reject(new Error('snapshot'))
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
      }),
  )
}

/** flat() 纹理兜底 */
const flat = (W: number, H: number, fill: string): SnapshotResult => {
  const tex = document.createElement('canvas')
  tex.width = Math.max(1, Math.ceil(W))
  tex.height = Math.max(1, Math.ceil(H))
  const ctx = tex.getContext('2d')
  if (ctx) {
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, tex.width, tex.height)
  }
  return { tex, scale: 1 }
}

/** 不等宽纵切（每行严格 6px ~ 13px，总和严格等于 H） */
function buildUnevenRows(H: number): Array<{ sy: number; sh: number }> {
  const rows: Array<{ sy: number; sh: number }> = []
  let curY = 0
  while (curY < H) {
    const remaining = H - curY
    if (remaining <= 13) {
      rows.push({ sy: curY, sh: remaining })
      break
    }
    if (remaining <= 19) {
      const first = Math.floor(remaining / 2)
      rows.push({ sy: curY, sh: first })
      rows.push({ sy: curY + first, sh: remaining - first })
      break
    }
    const sh = Math.round(pick(6, 13))
    rows.push({ sy: curY, sh })
    curY += sh
  }
  return rows
}

/** 交错段切（每行 1~3 段不等长，约 25% 保留整条长飘带，总和严格等于 W） */
function buildCrossCutSegments(W: number): Array<{ sx: number; sw: number }> {
  const roll = Math.random()
  if (roll < 0.25 || W < 90) {
    return [{ sx: 0, sw: W }]
  }
  if (roll < 0.7 || W < 135) {
    const cut = clamp(Math.round(W * pick(0.28, 0.72)), 32, W - 32)
    return [
      { sx: 0, sw: cut },
      { sx: cut, sw: W - cut },
    ]
  }
  const c1 = clamp(Math.round(W * pick(0.22, 0.42)), 28, W - 64)
  const c2 = clamp(Math.round(W * pick(0.58, 0.78)), c1 + 28, W - 28)
  return [
    { sx: 0, sw: c1 },
    { sx: c1, sw: c2 - c1 },
    { sx: c2, sw: W - c2 },
  ]
}

type AeroPose = 'c-curl' | 's-wave' | 'tumble'

interface FeedJob {
  jobId: number
  cardId: CardId
  el: HTMLElement | null
  W: number
  H: number
  feedX: number
  dropTop: number
  v: number
  age: number
  tex: HTMLCanvasElement | null
  ts: number
  consumed: boolean
  stripsRemainingToDetach: number
  stage: 'shredding' | 'pause' | 'reassemble'
  pauseTimer: number
  reassembleAge: number
}

interface ShredPiece {
  feed: FeedJob
  rowIndex: number
  totalRows: number
  /** 在原卡片快照纹理中的精确源矩形 */
  sx: number
  sy: number
  sw: number
  sh: number
  phase: 'attached' | 'free' | 'offscreen' | 'reassemble'
  pose: AeroPose
  initCurl: number
  initAmp: number
  curl: number
  amp: number
  freq: number
  wave: number
  rA: number
  rB: number
  /** 伪 3D 轴向螺旋翻滚角、角速度与螺旋扭曲率 */
  phi: number
  phiVel: number
  twistRate: number
  targetTwistRate: number
  /** 2D 独立自转速度与目标倾角 */
  spinVel: number
  rest: number
  /** 阶段 B 差异化风力加速度与漂移 */
  windAccel: number
  freeAge: number
  splay: number
  /** 阶段 C 错峰延迟（0 ~ 82ms） */
  staggerDelay: number
  reassembleStarted: boolean
  core: number
  alpha: number
  tearLevel: number
  th: number
  ax: number
  ay: number
  vx: number
  vy: number
  pts: number[]
}

/** 90° 横向旋转版 shape()：沿 +x 方向按 SLIVER = 2 步进计算卷曲中心线与切角 */
const shapeHorizontal = (
  st: ShredPiece,
  len: number,
  time: number,
  tear: number,
): void => {
  const pts = st.pts
  pts.length = 0
  let x = st.ax
  let y = st.ay
  const steps = Math.ceil(len / SLIVER)
  const swingScale = st.pose === 's-wave' ? 1.35 : st.pose === 'c-curl' ? 0.95 : 0.75
  const swing = (2.8 + 7.4 * st.rA) * tear * swingScale
  const pace = time * (2.4 + st.rA * 2.8) + st.rA * TAU
  for (let j = 0; j <= steps; j += 1) {
    const d = Math.min(j * SLIVER, len)
    const a = st.th + st.curl * d + st.amp * Math.sin(d * st.freq + st.wave)
    const flutter = swing * Math.sin(d * 0.032 + pace)
    pts.push(x - flutter * Math.sin(a), y + flutter * Math.cos(a), a)
    const step = Math.min(SLIVER, len - d)
    x += Math.cos(a) * step
    y += Math.sin(a) * step
  }
}

const middleX = (pts: number[]): number => {
  if (pts.length === 0) return 0
  let sumX = 0
  for (let j = 0; j < pts.length; j += 3) sumX += pts[j]
  return (sumX * 3) / pts.length
}

const minPointX = (pts: number[]): number => {
  if (pts.length === 0) return 0
  let minX = pts[0]
  for (let j = 3; j < pts.length; j += 3) {
    if (pts[j] < minX) minX = pts[j]
  }
  return minX
}

/**
 * 90° 横向旋转 + 伪 3D 螺旋翻滚与折角光影绘制（严禁使用 shadowBlur，纯 drawImage + fillRect 保 60fps）
 */
const paintPieceHorizontal = (
  ctx: CanvasRenderingContext2D,
  st: ShredPiece,
  len: number,
  dpr: number,
  isDark: boolean,
  paperBackFill: string,
): void => {
  const { tex, ts } = st.feed
  if (!tex || len <= 0) return
  const pts = st.pts
  const baseH = st.sh * st.core
  const srcY = (st.sy + (st.sh - baseH) / 2) * ts
  const srcH = baseH * ts
  const u0 = st.sx + st.sw - len
  const backFill = paperBackFill || (isDark ? '#242426' : '#fafafc')
  const shadeMaxAlpha = isDark ? 0.36 : 0.22
  const lightMaxAlpha = isDark ? 0.14 : 0.22

  ctx.globalAlpha = st.alpha
  for (let j = 0; j + 3 < pts.length; j += 3) {
    const d = (j / 3) * SLIVER
    const wStep = Math.min(SLIVER, len - d)
    if (wStep <= 0) break

    const ca = Math.cos(pts[j + 2])
    const sa = Math.sin(pts[j + 2])
    const localPhi = st.phi + st.twistRate * d
    const cosVal = Math.cos(localPhi)
    const absCos = Math.abs(cosVal)
    const perspH = baseH * Math.max(0.16, absCos)
    const halfH = perspH / 2
    const drawW = wStep + 0.45

    ctx.setTransform(
      dpr * ca,
      dpr * sa,
      -dpr * sa,
      dpr * ca,
      dpr * pts[j],
      dpr * pts[j + 1],
    )

    if (cosVal >= 0) {
      ctx.drawImage(
        tex,
        (u0 + d) * ts,
        srcY,
        wStep * ts,
        srcH,
        0,
        -halfH,
        drawW,
        perspH,
      )
    } else {
      ctx.fillStyle = backFill
      ctx.fillRect(0, -halfH, drawW, perspH)
    }

    const edgeFactor = 1 - absCos
    if (edgeFactor > 0.06) {
      const isLitSide = Math.sin(localPhi) >= 0
      ctx.fillStyle = isLitSide
        ? `rgba(255, 255, 255, ${(edgeFactor * lightMaxAlpha).toFixed(3)})`
        : `rgba(15, 23, 42, ${(edgeFactor * shadeMaxAlpha).toFixed(3)})`
      ctx.fillRect(0, -halfH, drawW, perspH)
    }
  }
  ctx.globalAlpha = 1
}

export interface ShredderDockHandle {
  getSlitLeftX: () => number | null
  isPointInDropZone: (
    clientX: number,
    clientY: number,
    cardRightX?: number | null,
    allowCardEdgeTrigger?: boolean,
  ) => boolean
  setExternalHot: (hot: boolean) => void
  shredAndDock: (cardId: CardId, dropClientY?: number) => void
}

export interface ShredderDockProps {
  open: boolean
}

interface StagingCard {
  jobId: number
  cardId: CardId
  width: number
  initialTop: number
}

const CARD_META_BY_ID: Record<CardId, CardMeta> = Object.fromEntries(
  CARD_META_LIST.map((card) => [card.id, card]),
) as Record<CardId, CardMeta>

function MiniModuleTile({
  cardId,
  interactive = true,
  onClick,
  popIn = false,
}: {
  cardId: CardId
  interactive?: boolean
  onClick?: () => void
  popIn?: boolean
}) {
  const meta = CARD_META_BY_ID[cardId]

  const inner = (
    <div
      className={`flex w-full items-center justify-between gap-2 rounded-[var(--radius-item)] border px-2.5 py-2 text-left transition-colors ${
        interactive
          ? 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:border-[var(--accent-border)] hover:bg-[var(--bg-panel-hover)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-[var(--shadow-card)]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--accent)] ring-1 ring-[var(--border-hairline)]">
          {CARD_TILE_ICONS[cardId]}
        </span>
        <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
          {cardId === 'voidTrader' ? "Baro Ki'Teer" : meta.title}
        </span>
      </div>

      <span className="inline-flex h-6 shrink-0 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
        <RotateCcw className="h-3 w-3 text-[var(--accent)]" />
        恢复
      </span>
    </div>
  )

  if (!interactive) {
    return <div className="w-full">{inner}</div>
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`恢复显示${meta.title}`}
      className={`w-full cursor-pointer rounded-[var(--radius-panel)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
        popIn ? 'wf-standby-pop' : ''
      }`}
    >
      {inner}
    </button>
  )
}

export const ShredderDock = memo(
  forwardRef<ShredderDockHandle, ShredderDockProps>(function ShredderDock(
    { open },
    ref,
  ) {
    const activePage = useLayoutStore((s) => s.activePage)
    const cardVisibility = useLayoutStore((s) => s.cardVisibility)
    const setCardVisible = useLayoutStore((s) => s.setCardVisible)
    const pageCardIds = PAGE_CARD_IDS[activePage]

    const rootRef = useRef<HTMLDivElement | null>(null)
    const slitRef = useRef<HTMLDivElement | null>(null)
    const canvasRef = useRef<HTMLCanvasElement | null>(null)
    const standbyBodyRef = useRef<HTMLDivElement | null>(null)
    const stagingElsRef = useRef<Map<number, HTMLDivElement>>(new Map())
    const standbySlotElsRef = useRef<Map<CardId, HTMLDivElement>>(new Map())

    const [standbyOrder, setStandbyOrder] = useState<CardId[]>(() =>
      pageCardIds.filter((id) => !cardVisibility[id]),
    )
    const [stagingCards, setStagingCards] = useState<StagingCard[]>([])
    const [pendingIds, setPendingIds] = useState<CardId[]>([])
    const [recentlyPoppedIds, setRecentlyPoppedIds] = useState<CardId[]>([])
    const [renderedOpen, setRenderedOpen] = useState<boolean>(false)

    // 首次懒加载挂载即处于 open=true 时，经首帧 rAF 再点亮 data-open，保证右侧滑入动画丝滑完整
    useEffect(() => {
      if (!open) {
        setRenderedOpen(false)
        return
      }
      if (isReducedMotion()) {
        setRenderedOpen(true)
        return
      }
      let raf2 = 0
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setRenderedOpen(true)
        })
      })
      return () => {
        cancelAnimationFrame(raf1)
        if (raf2) cancelAnimationFrame(raf2)
      }
    }, [open])

    const jobSeqRef = useRef<number>(1)
    const simRef = useRef<{
      raf: number
      last: number
      t: number
      feeds: FeedJob[]
      pieces: ShredPiece[]
      dpr: number
      cw: number
      ch: number
      hot: boolean
    }>({
      raf: 0,
      last: 0,
      t: 0,
      feeds: [],
      pieces: [],
      dpr: 1,
      cw: 0,
      ch: 0,
      hot: false,
    })

    // 监听当前页与全局 cardVisibility，保持待命列表仅展示本页隐藏卡片且最新隐藏置顶
    useEffect(() => {
      const pageIdSet = new Set<CardId>(pageCardIds)
      setStandbyOrder((prev) => {
        const stillHidden = prev.filter(
          (id) => pageIdSet.has(id) && !cardVisibility[id],
        )
        const newlyHidden = pageCardIds.filter(
          (id) => !cardVisibility[id] && !stillHidden.includes(id),
        )
        const next = [...newlyHidden, ...stillHidden]
        if (
          next.length === prev.length &&
          next.every((id, idx) => id === prev[idx])
        ) {
          return prev
        }
        return next
      })

      const s = simRef.current
      for (let i = s.feeds.length - 1; i >= 0; i -= 1) {
        const f = s.feeds[i]
        if (cardVisibility[f.cardId] || !pageIdSet.has(f.cardId)) {
          s.pieces = s.pieces.filter((st) => st.feed !== f)
          s.feeds.splice(i, 1)
          setPendingIds((prev) => prev.filter((id) => id !== f.cardId))
          setStagingCards((prev) => prev.filter((c) => c.jobId !== f.jobId))
        }
      }
    }, [cardVisibility, pageCardIds])

    // 退出编辑态时清理在途动画，避免下次打开时有透明占位残留
    useEffect(() => {
      if (open) return
      const s = simRef.current
      if (s.raf) {
        cancelAnimationFrame(s.raf)
        s.raf = 0
      }
      s.feeds = []
      s.pieces = []
      s.hot = false
      setStagingCards([])
      setPendingIds([])
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (canvas && ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
      const slit = slitRef.current
      if (slit) {
        slit.removeAttribute('data-hot')
        slit.style.transform = ''
      }
      rootRef.current?.removeAttribute('data-hot')
    }, [open])

    const fitCanvas = useCallback(() => {
      const s = simRef.current
      const root = rootRef.current
      const canvas = canvasRef.current
      if (!root || !canvas) return
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      const cw = (root.offsetWidth || DOCK_WIDTH) + OVER
      const ch = Math.max(200, root.offsetHeight)
      if (cw === s.cw && ch === s.ch && dpr === s.dpr) return
      s.cw = cw
      s.ch = ch
      s.dpr = dpr
      canvas.width = Math.ceil(cw * dpr)
      canvas.height = Math.ceil(ch * dpr)
    }, [])

    useEffect(() => {
      const root = rootRef.current
      if (!root) return
      const ro = new ResizeObserver(fitCanvas)
      ro.observe(root)
      fitCanvas()
      return () => ro.disconnect()
    }, [fitCanvas, open])

    const updateSlitVisual = useCallback((pulling: boolean) => {
      const slit = slitRef.current
      const root = rootRef.current
      const s = simRef.current
      const hot = pulling || s.hot
      if (slit) {
        slit.toggleAttribute('data-hot', hot)
        slit.style.transform = pulling
          ? `translate(${Math.sin(s.t * 165) * 0.65}px, ${Math.cos(s.t * 108) * 0.35}px)`
          : ''
      }
      if (root) {
        root.toggleAttribute('data-hot', hot)
      }
    }, [])

    const completeJob = useCallback((job: FeedJob) => {
      setPendingIds((prev) => prev.filter((id) => id !== job.cardId))
      setStagingCards((prev) => prev.filter((c) => c.jobId !== job.jobId))
      setRecentlyPoppedIds((prev) =>
        prev.includes(job.cardId) ? prev : [...prev, job.cardId],
      )
      window.setTimeout(() => {
        setRecentlyPoppedIds((prev) => prev.filter((id) => id !== job.cardId))
      }, 200)
    }, [])

    const tickRef = useRef<(now: number) => void>(() => {})

    const runLoop = useCallback(() => {
      const s = simRef.current
      if (s.raf) return
      s.last = performance.now()
      const step = (now: number) => {
        try {
          tickRef.current(now)
        } catch (err) {
          s.raf = 0
          throw err
        }
      }
      s.raf = requestAnimationFrame(step)
    }, [])

    tickRef.current = (now: number) => {
      const s = simRef.current
      const root = rootRef.current
      const canvas = canvasRef.current
      if (!root || !canvas) {
        s.raf = 0
        return
      }
      fitCanvas()

      const dt = clamp((now - s.last) / 1000, 0, 0.05)
      s.last = now
      s.t += dt

      const rootRect = root.getBoundingClientRect()
      const rw = root.offsetWidth || DOCK_WIDTH
      const isDark = document.documentElement.classList.contains('dark')
      const paperBackFill = getComputedStyle(document.documentElement)
        .getPropertyValue('--bg-panel')
        .trim()

      let pulling = false

      // ==================== 阶段 A：利落咬合急抽进缝 ====================
      for (let i = s.feeds.length - 1; i >= 0; i -= 1) {
        const f = s.feeds[i]
        if (!f.consumed) {
          pulling = true
          if (f.tex) {
            f.age += dt
            f.v = FEED_SPEED * (1 + (TUG - 1) * Math.exp(-f.age / TUG_DECAY))
            f.feedX += f.v * dt
          }

          if (f.feedX >= f.W) {
            f.consumed = true
            if (f.el) {
              f.el.style.visibility = 'hidden'
            }
            setStagingCards((prev) => prev.filter((c) => c.jobId !== f.jobId))
          } else if (f.el) {
            const jitterY = Math.sin(s.t * 165) * 0.6
            f.el.style.transform = `translate3d(${f.feedX}px, ${f.dropTop + jitterY}px, 0)`
          }
        } else if (f.stripsRemainingToDetach > 0) {
          f.feedX += f.v * dt
        }
      }

      const ctx = canvas.getContext('2d')
      const dpr = s.dpr
      if (ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }

      let activePieces = false

      for (let i = s.pieces.length - 1; i >= 0; i -= 1) {
        const st = s.pieces[i]
        const f = st.feed
        let len = st.sw

        if (st.phase === 'attached') {
          // 交错段切脱缝：片段右缘先过竖线 x=0，左缘过竖线瞬间立即独立脱缝飞出
          const pieceRight = f.feedX - (f.W - (st.sx + st.sw))
          if (pieceRight <= 0) {
            activePieces = true
            continue
          }
          const pieceLeft = pieceRight - st.sw
          st.ay = f.dropTop + st.sy + st.sh / 2
          st.th = Math.sin(s.t * 7 + st.wave) * 0.025 * smooth(pieceRight / 48)
          st.phi = 0
          st.twistRate = 0

          if (pieceLeft >= 0) {
            st.phase = 'free'
            st.freeAge = 0
            st.ax = pieceLeft
            st.vx = 340 + st.rA * 240
            st.vy = pick(-56, 56)
            st.windAccel = 3100 + st.rA * 2100
            st.splay =
              (st.rA - 0.5) * (st.pose === 'tumble' ? 380 : 280)
            st.rest = side() * pick(0.2, 0.58)
            f.stripsRemainingToDetach -= 1
            len = st.sw
          } else {
            st.ax = 0
            len = pieceRight
          }
          st.core = 1
          st.tearLevel = 0
          st.alpha = 1
          shapeHorizontal(st, len, s.t, 0)
          if (ctx) paintPieceHorizontal(ctx, st, len, dpr, isDark, paperBackFill)
          activePieces = true
        } else if (st.phase === 'free') {
          // ==================== 阶段 B：递增风力急加速 + 3D 螺旋翻滚甩出 ====================
          st.freeAge += dt
          const tear = Math.pow(
            clamp(middleX(st.pts) / Math.max(120, rw), 0, 1),
            1.02,
          )
          st.tearLevel = tear
          const windBoost = 1 + 1.25 * st.freeAge
          st.vx += st.windAccel * windBoost * dt
          st.vy = ease(
            st.vy,
            st.splay * tear + (st.ay - (f.dropTop + f.H / 2)) * 0.55,
            dt,
            0.22,
          )
          st.ax += st.vx * dt
          st.ay += st.vy * dt

          // 3D 翻滚角推进与螺旋扭曲展开
          st.phi += st.phiVel * dt
          st.twistRate = ease(st.twistRate, st.targetTwistRate, dt, 0.12)

          // 2D 独立自转（短碎片自由翻飞，长飘带随风偏转）
          if (st.pose === 'tumble') {
            st.th += st.spinVel * dt
          } else {
            st.th += st.spinVel * 0.35 * dt
            st.th = ease(st.th, st.rest, dt, 0.3)
          }

          st.core = 1 - smooth(tear / 0.95) * (0.24 - st.rA * 0.06)
          st.alpha = 1 - 0.1 * smooth(tear)
          shapeHorizontal(st, st.sw, s.t, tear)

          if (minPointX(st.pts) >= rw + 28) {
            st.phase = 'offscreen'
          } else if (ctx) {
            paintPieceHorizontal(ctx, st, st.sw, dpr, isDark, paperBackFill)
          }
          activePieces = true
        } else if (st.phase === 'offscreen') {
          activePieces = true
        } else if (st.phase === 'reassemble') {
          // ==================== 阶段 C：错峰高速飞入 + 阻尼弹簧微弧线精准拼合 ====================
          if (f.reassembleAge < st.staggerDelay) {
            activePieces = true
            continue
          }

          const slotEl = standbySlotElsRef.current.get(f.cardId)
          let destLeft = INSET
          let destTop = HINT_TOP_CLEARANCE
          if (slotEl) {
            const slotRect = slotEl.getBoundingClientRect()
            destLeft = slotRect.left - rootRect.left
            destTop = slotRect.top - rootRect.top
          }
          const destAx = destLeft + st.sx
          const destAy = destTop + st.sy + st.sh / 2

          if (!st.reassembleStarted) {
            st.reassembleStarted = true
            const centered = st.rowIndex - (st.totalRows - 1) / 2
            const arcSign = centered === 0 ? side() : Math.sign(centered)
            st.ax = rw + 24 + st.rA * 36
            st.ay = destAy + centered * 16 + arcSign * pick(12, 26)
            st.vx = -1140 - st.rA * 320
            st.vy = arcSign * pick(110, 220)
            // 归一化至 [-π, π]，确保向最近的 2π 整数倍（0，正面平展态）平滑收敛
            st.th = clamp(wrapPi(st.th), -0.45, 0.45)
            st.phi = wrapPi(st.phi)
            if (Math.abs(st.phi) < 0.7) {
              st.phi = side() * pick(1.1, 2.2)
            }
            st.twistRate = st.targetTwistRate * 0.75
            st.curl = st.initCurl * 0.85
            st.amp = st.initAmp * 0.85
            st.tearLevel = 0.72
            st.core = 0.86
            st.alpha = 0.94
          }

          ;[st.ax, st.vx] = spring(
            st.ax,
            st.vx,
            destAx,
            dt,
            REASSEMBLE_OMEGA,
            REASSEMBLE_ZETA,
          )
          ;[st.ay, st.vy] = spring(
            st.ay,
            st.vy,
            destAy,
            dt,
            REASSEMBLE_OMEGA,
            REASSEMBLE_ZETA,
          )

          // 指数衰减同步拉直卷曲、波幅、倾角、螺旋扭曲与 3D 翻滚角（归零至正面平展态）
          st.th = ease(st.th, 0, dt, 0.075)
          st.phi = ease(st.phi, 0, dt, 0.075)
          st.twistRate = ease(st.twistRate, 0, dt, 0.075)
          st.curl = ease(st.curl, 0, dt, 0.075)
          st.amp = ease(st.amp, 0, dt, 0.075)
          st.tearLevel = ease(st.tearLevel, 0, dt, 0.07)
          st.core = ease(st.core, 1, dt, 0.07)
          st.alpha = ease(st.alpha, 1, dt, 0.065)
          shapeHorizontal(st, st.sw, s.t, st.tearLevel)

          if (ctx) {
            paintPieceHorizontal(ctx, st, st.sw, dpr, isDark, paperBackFill)
          }
          activePieces = true
        }
      }

      // 推进任务状态机：shredding -> pause (50ms) -> reassemble -> 零闪烁交接
      for (let i = s.feeds.length - 1; i >= 0; i -= 1) {
        const f = s.feeds[i]
        const jobPieces = s.pieces.filter((st) => st.feed === f)

        if (f.stage === 'shredding' && f.consumed) {
          const allOffscreen =
            jobPieces.length > 0 &&
            jobPieces.every((st) => st.phase === 'offscreen')
          if (allOffscreen) {
            f.stage = 'pause'
            f.pauseTimer = PAUSE_DURATION
          }
        } else if (f.stage === 'pause') {
          f.pauseTimer -= dt
          if (f.pauseTimer <= 0) {
            f.stage = 'reassemble'
            f.reassembleAge = 0
            jobPieces.forEach((st) => {
              st.phase = 'reassemble'
              st.reassembleStarted = false
              const rowRatio =
                st.totalRows > 1 ? st.rowIndex / (st.totalRows - 1) : 0
              const colRatio = f.W > 0 ? st.sx / f.W : 0
              // 0ms ~ 82ms 微小错峰延迟（按行列顺序叠加少量随机扰动）
              st.staggerDelay =
                rowRatio * 0.042 + colRatio * 0.018 + st.rB * 0.022
            })
          }
        } else if (f.stage === 'reassemble') {
          f.reassembleAge += dt
          const slotEl = standbySlotElsRef.current.get(f.cardId)
          let destLeft = INSET
          let destTop = HINT_TOP_CLEARANCE
          if (slotEl) {
            const slotRect = slotEl.getBoundingClientRect()
            destLeft = slotRect.left - rootRect.left
            destTop = slotRect.top - rootRect.top
          }

          const allSnapped = jobPieces.every((st) => {
            if (!st.reassembleStarted) return false
            const destAx = destLeft + st.sx
            const destAy = destTop + st.sy + st.sh / 2
            return (
              Math.abs(st.ax - destAx) < 0.75 &&
              Math.abs(st.ay - destAy) < 0.75 &&
              Math.abs(st.vx) < 18 &&
              Math.abs(st.vy) < 18 &&
              Math.abs(st.th) < 0.014 &&
              Math.abs(st.phi) < 0.035 &&
              Math.abs(st.twistRate) < 0.0005 &&
              Math.abs(st.core - 1) < 0.02
            )
          })

          if (
            (f.reassembleAge >= 0.24 && allSnapped) ||
            f.reassembleAge >= REASSEMBLE_MAX_SEC
          ) {
            s.pieces = s.pieces.filter((st) => st.feed !== f)
            s.feeds.splice(i, 1)
            completeJob(f)
          }
        }
      }

      updateSlitVisual(pulling)

      if (s.feeds.length > 0 || activePieces) {
        const step = (nextNow: number) => {
          try {
            tickRef.current(nextNow)
          } catch (err) {
            s.raf = 0
            throw err
          }
        }
        s.raf = requestAnimationFrame(step)
      } else {
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.clearRect(0, 0, canvas.width, canvas.height)
        }
        s.raf = 0
      }
    }

    const startShredJob = useCallback(
      (cardId: CardId, dropClientY?: number) => {
        setStandbyOrder((prev) => [
          cardId,
          ...prev.filter((id) => id !== cardId),
        ])

        if (isReducedMotion()) {
          setCardVisible(cardId, false)
          setRecentlyPoppedIds((prev) =>
            prev.includes(cardId) ? prev : [...prev, cardId],
          )
          window.setTimeout(() => {
            setRecentlyPoppedIds((prev) => prev.filter((id) => id !== cardId))
          }, 200)
          return
        }

        const root = rootRef.current
        const standbyBody = standbyBodyRef.current
        const rootRect = root?.getBoundingClientRect()
        const slotWidth = Math.max(
          150,
          Math.round(
            (standbyBody?.clientWidth ??
              (root?.offsetWidth || DOCK_WIDTH) - INSET * 2) - 2,
          ),
        )
        const estimatedH = 54
        const dockHeight = root?.offsetHeight || 520
        const minTop = HINT_TOP_CLEARANCE
        const maxTop = Math.max(minTop, dockHeight - estimatedH - INSET)
        const rawTop =
          rootRect && typeof dropClientY === 'number'
            ? dropClientY - rootRect.top - estimatedH / 2
            : Math.min(maxTop, dockHeight * 0.36)
        const initialTop = clamp(rawTop, minTop, maxTop)

        const jobId = jobSeqRef.current++
        setPendingIds((prev) =>
          prev.includes(cardId) ? prev : [...prev, cardId],
        )
        setCardVisible(cardId, false)
        setStagingCards((prev) => [
          ...prev,
          { jobId, cardId, width: slotWidth, initialTop },
        ])

        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            const el = stagingElsRef.current.get(jobId) ?? null
            const curRoot = rootRef.current
            if (!el || !curRoot) {
              setPendingIds((prev) => prev.filter((id) => id !== cardId))
              setStagingCards((prev) => prev.filter((c) => c.jobId !== jobId))
              return
            }

            const W = Math.max(120, Math.round(el.offsetWidth))
            const H = Math.max(44, Math.round(el.offsetHeight))
            const curRect = curRoot.getBoundingClientRect()
            const safeMaxTop = Math.max(minTop, curRoot.offsetHeight - H - INSET)
            const dropTop = clamp(
              typeof dropClientY === 'number'
                ? dropClientY - curRect.top - H / 2
                : initialTop,
              minTop,
              safeMaxTop,
            )

            const rows = buildUnevenRows(H)
            const pieceSpecs: Array<{
              rowIndex: number
              sx: number
              sy: number
              sw: number
              sh: number
            }> = []
            rows.forEach((row, rowIndex) => {
              const segs = buildCrossCutSegments(W)
              segs.forEach((seg) => {
                pieceSpecs.push({
                  rowIndex,
                  sx: seg.sx,
                  sy: row.sy,
                  sw: seg.sw,
                  sh: row.sh,
                })
              })
            })

            const face = el.firstElementChild as HTMLElement | null
            const fillColor = face
              ? getComputedStyle(face).backgroundColor
              : 'rgba(127, 127, 127, 0.35)'

            const job: FeedJob = {
              jobId,
              cardId,
              el,
              W,
              H,
              feedX: -4,
              dropTop,
              v: FEED_SPEED * TUG,
              age: 0,
              tex: null,
              ts: 1,
              consumed: false,
              stripsRemainingToDetach: pieceSpecs.length,
              stage: 'shredding',
              pauseTimer: 0,
              reassembleAge: 0,
            }

            let settled = false
            const useSnapshot = ({ tex, scale }: SnapshotResult) => {
              if (settled) return
              settled = true
              job.tex = tex
              job.ts = scale
              runLoop()
            }

            let snapPromise: Promise<SnapshotResult>
            try {
              snapPromise = snapshot(el, W, H)
            } catch {
              snapPromise = Promise.reject(new Error('snapshot'))
            }
            snapPromise.then(useSnapshot, () =>
              useSnapshot(flat(W, H, fillColor)),
            )
            window.setTimeout(
              () => useSnapshot(flat(W, H, fillColor)),
              320,
            )

            const s = simRef.current
            s.feeds.push(job)

            for (const spec of pieceSpecs) {
              // 按片段长度分配差异化空气动力学姿态：长飘带偏 C 型卷 / S 型波浪，中短碎片偏翻滚
              const isShort = spec.sw < W * 0.42
              const poseRoll = Math.random()
              const pose: AeroPose = isShort
                ? poseRoll < 0.55
                  ? 'tumble'
                  : poseRoll < 0.8
                    ? 'c-curl'
                    : 's-wave'
                : poseRoll < 0.48
                  ? 'c-curl'
                  : poseRoll < 0.88
                    ? 's-wave'
                    : 'tumble'

              // 按片段长度反比缩放曲率，确保长短碎片都呈舒展弯曲而不自缠死结
              const lenScale = clamp(160 / Math.max(48, spec.sw), 0.7, 2.2)
              const initCurl =
                pose === 'c-curl'
                  ? side() * pick(0.18, 0.36) * DEG * lenScale
                  : pose === 's-wave'
                    ? side() * pick(0.05, 0.13) * DEG * lenScale
                    : side() * pick(0.14, 0.3) * DEG * lenScale

              const initAmp =
                pose === 's-wave'
                  ? pick(4.6, 8.6) * DEG
                  : pose === 'tumble'
                    ? pick(2.4, 5.2) * DEG
                    : pick(1.4, 3.0) * DEG

              const freq =
                pose === 's-wave'
                  ? TAU / pick(42, 72)
                  : TAU / pick(64, 112)

              const phiVel =
                pose === 'tumble'
                  ? side() * pick(8.0, 14.5)
                  : side() * pick(4.5, 10.5)

              const targetTwistRate =
                pose === 's-wave'
                  ? side() * pick(0.012, 0.025)
                  : side() * pick(0.008, 0.02)

              const spinVel =
                pose === 'tumble'
                  ? side() * pick(2.4, 5.0)
                  : side() * pick(0.6, 1.8)

              s.pieces.push({
                feed: job,
                rowIndex: spec.rowIndex,
                totalRows: rows.length,
                sx: spec.sx,
                sy: spec.sy,
                sw: spec.sw,
                sh: spec.sh,
                phase: 'attached',
                pose,
                initCurl,
                initAmp,
                curl: initCurl,
                amp: initAmp,
                freq,
                wave: pick(0, TAU),
                rA: Math.random(),
                rB: Math.random(),
                phi: 0,
                phiVel,
                twistRate: 0,
                targetTwistRate,
                spinVel,
                rest: 0,
                windAccel: 3200,
                freeAge: 0,
                splay: 0,
                staggerDelay: 0,
                reassembleStarted: false,
                core: 1,
                alpha: 1,
                tearLevel: 0,
                th: 0,
                ax: 0,
                ay: dropTop + spec.sy + spec.sh / 2,
                vx: 0,
                vy: 0,
                pts: [],
              })
            }

            runLoop()
          })
        })
      },
      [runLoop, setCardVisible],
    )

    useImperativeHandle(
      ref,
      () => ({
        getSlitLeftX: () => {
          if (!open || !rootRef.current) return null
          return rootRef.current.getBoundingClientRect().left
        },
        isPointInDropZone: (
          clientX: number,
          clientY: number,
          cardRightX?: number | null,
          allowCardEdgeTrigger = false,
        ) => {
          if (!open || !rootRef.current) return false
          const rect = rootRef.current.getBoundingClientRect()
          if (clientY < rect.top - 12 || clientY > rect.bottom + 12) {
            return false
          }
          const pointerCrossed = clientX >= rect.left - 24
          const cardEdgeCrossed =
            allowCardEdgeTrigger &&
            typeof cardRightX === 'number' &&
            cardRightX >= rect.left + 20
          return pointerCrossed || cardEdgeCrossed
        },
        setExternalHot: (hot: boolean) => {
          const s = simRef.current
          if (s.hot === hot) return
          s.hot = hot
          updateSlitVisual(s.feeds.some((f) => !f.consumed))
        },
        shredAndDock: (cardId: CardId, dropClientY?: number) => {
          simRef.current.hot = false
          updateSlitVisual(true)
          startShredJob(cardId, dropClientY)
        },
      }),
      [open, startShredJob, updateSlitVisual],
    )

    useEffect(() => {
      const s = simRef.current
      return () => {
        cancelAnimationFrame(s.raf)
        s.raf = 0
      }
    }, [])

    return (
      <aside
        aria-label="编辑待命侧边栏"
        data-open={renderedOpen ? 'true' : 'false'}
        aria-hidden={!renderedOpen}
        className="wf-shredder-dock"
      >
        <div
          ref={rootRef}
          className="shredder"
          style={
            {
              '--sh-inset': `${INSET}px`,
              '--sh-over': `${OVER}px`,
            } as React.CSSProperties
          }
        >
          {/* 紧贴竖向碎纸线左侧的进纸预览舞台 */}
          <div className="shredder__feed-stage" aria-hidden="true">
            {stagingCards.map((entry) => (
              <div
                key={entry.jobId}
                ref={(el) => {
                  if (el) stagingElsRef.current.set(entry.jobId, el)
                  else stagingElsRef.current.delete(entry.jobId)
                }}
                className="shredder__feed-item"
                style={{
                  width: `${entry.width}px`,
                  transform: `translate3d(-4px, ${entry.initialTop}px, 0)`,
                }}
              >
                <MiniModuleTile cardId={entry.cardId} interactive={false} />
              </div>
            ))}
          </div>

          {/* 沿侧边栏整条左边界贯穿的极细竖向碎纸线 */}
          <div ref={slitRef} className="shredder__slit" aria-hidden="true" />

          {/* 覆盖全侧边栏（右侧留出 OVER 余量）的高分屏 Canvas */}
          <canvas
            ref={canvasRef}
            className="shredder__canvas"
            aria-hidden="true"
          />

          {/* 纯净待命区域：顶部仅一行极简提示文案，下方自然排列待命模块 */}
          <div className="shredder__standby">
            <p className="shredder__hint">拖动至此处移除</p>
            <div
              ref={standbyBodyRef}
              className="flex min-h-0 flex-1 flex-col"
            >
              {standbyOrder.length > 0 ? (
                <div className="shredder__standby-list wf-scroll-area">
                  {standbyOrder.map((cardId) => {
                    const isPending = pendingIds.includes(cardId)
                    const popIn = recentlyPoppedIds.includes(cardId)
                    return (
                      <div
                        key={cardId}
                        ref={(el) => {
                          if (el) standbySlotElsRef.current.set(cardId, el)
                          else standbySlotElsRef.current.delete(cardId)
                        }}
                        className={
                          isPending ? 'pointer-events-none opacity-0' : ''
                        }
                      >
                        <MiniModuleTile
                          cardId={cardId}
                          popIn={popIn}
                          onClick={() => setCardVisible(cardId, true)}
                        />
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="shredder__empty-guide flex flex-1 flex-col items-center justify-center gap-2 rounded-[var(--radius-panel)] border border-dashed px-3 text-center select-none"
                >
                  <ArrowRightToLine className="h-5 w-5 opacity-60" />
                  <span className="wf-meta">拖入卡片至此收纳</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </aside>
    )
  }),
)
