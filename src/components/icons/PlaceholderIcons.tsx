import type { ComponentType, SVGProps } from 'react'
import { ArchimedeaGroupIcon } from './ArchimedeaIcons'
import {
  AreaBountiesGroupIcon,
  CircuitIcon,
  FornaxBountiesGroupIcon,
  FornaxCasinoBountyIcon,
  FornaxDocksBountyIcon,
  FornaxJunkyardBountyIcon,
  PlainBountiesGroupIcon,
} from './EndgameIcons'
import type { GameIconId } from './iconRegistry'

export interface PlaceholderIconProps extends SVGProps<SVGSVGElement> {
  size?: number
}

function SvgBase({
  size = 18,
  className,
  children,
  ...rest
}: PlaceholderIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...rest}
    >
      {children}
    </svg>
  )
}

/* ==================== 6 个遗物极简几何占位 SVG（统一菱卵轮廓 + 内核微调） ==================== */

/** 古纪（Lith）：遗物菱卵 + 底部单点内核 */
function RelicLithPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 2.5C8.6 5.2 6.5 8.5 6.5 12.2C6.5 16.5 9 19.6 12 21.5C15 19.6 17.5 16.5 17.5 12.2C17.5 8.5 15.4 5.2 12 2.5Z" />
      <path d="M8.5 14.5H15.5" strokeOpacity="0.65" />
      <circle cx="12" cy="11" r="1.4" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 前纪（Meso）：遗物菱卵 + 水平中带双纹 */
function RelicMesoPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 2.5C8.6 5.2 6.5 8.5 6.5 12.2C6.5 16.5 9 19.6 12 21.5C15 19.6 17.5 16.5 17.5 12.2C17.5 8.5 15.4 5.2 12 2.5Z" />
      <path d="M7.5 10.5H16.5" strokeOpacity="0.7" />
      <path d="M8 14H16" strokeOpacity="0.7" />
      <circle cx="12" cy="12.25" r="1.15" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 中纪（Neo）：遗物菱卵 + 倒三角核芯 */
function RelicNeoPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 2.5C8.6 5.2 6.5 8.5 6.5 12.2C6.5 16.5 9 19.6 12 21.5C15 19.6 17.5 16.5 17.5 12.2C17.5 8.5 15.4 5.2 12 2.5Z" />
      <path d="M9.2 10.2L12 15.5L14.8 10.2Z" />
      <path d="M12 6.5V8.3" strokeOpacity="0.65" />
    </SvgBase>
  )
}

/** 后纪（Axi）：遗物菱卵 + 菱形星核与纵轴 */
function RelicAxiPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 2.5C8.6 5.2 6.5 8.5 6.5 12.2C6.5 16.5 9 19.6 12 21.5C15 19.6 17.5 16.5 17.5 12.2C17.5 8.5 15.4 5.2 12 2.5Z" />
      <path d="M12 8L15 12L12 16L9 12Z" />
      <path d="M12 2.5V8M12 16V21.5" strokeOpacity="0.55" />
    </SvgBase>
  )
}

/** 安魂（Requiem）：遗物菱卵 + 斜裂虚空符印 */
function RelicRequiemPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 2.5C8.6 5.2 6.5 8.5 6.5 12.2C6.5 16.5 9 19.6 12 21.5C15 19.6 17.5 16.5 17.5 12.2C17.5 8.5 15.4 5.2 12 2.5Z" />
      <path d="M9.5 8.5L14.5 15.5" />
      <path d="M14.5 8.5L9.5 15.5" strokeOpacity="0.65" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 全能（Omnia）：遗物菱卵 + 四芒全能核环 */
function RelicOmniaPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 2.5C8.6 5.2 6.5 8.5 6.5 12.2C6.5 16.5 9 19.6 12 21.5C15 19.6 17.5 16.5 17.5 12.2C17.5 8.5 15.4 5.2 12 2.5Z" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M12 7.2V9.2M12 14.8V16.8M7.6 12H9.4M14.6 12H16.4" />
    </SvgBase>
  )
}

/* ==================== 4 个周常打卡极简几何占位 SVG ==================== */

/** 深层科研：双菱沙漏占位 */
function DeepArchimedeaPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M6.5 3.5H17.5" />
      <path d="M6.5 20.5H17.5" />
      <path d="M8 3.5L12 11.5L16 3.5" />
      <path d="M8 20.5L12 12.5L16 20.5" />
      <circle cx="12" cy="12" r="1.35" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 时光科研：极简表盘占位 */
function TemporalArchimedeaPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="8.25" />
      <path d="M12 7.5V12L15.2 14" />
      <path d="M12 3.75V5M20.25 12H19M12 20.25V19M3.75 12H5" strokeOpacity="0.55" />
    </SvgBase>
  )
}

/** 无尽回廊（普通）：莫比乌斯 / 无限回环占位 */
function CircuitNormalPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M7.8 8.5C5.6 8.5 4 10 4 12C4 14 5.6 15.5 7.8 15.5C10.4 15.5 13.6 8.5 16.2 8.5C18.4 8.5 20 10 20 12C20 14 18.4 15.5 16.2 15.5C13.6 15.5 10.4 8.5 7.8 8.5Z" />
    </SvgBase>
  )
}

/** 无尽回廊（钢铁）：回环叠菱星占位 */
function CircuitSteelPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path d="M7.6 9C5.6 9 4.2 10.3 4.2 12C4.2 13.7 5.6 15 7.6 15C10.1 15 13.9 9 16.4 9C18.4 9 19.8 10.3 19.8 12C19.8 13.7 18.4 15 16.4 15C13.9 15 10.1 9 7.6 9Z" />
      <path d="M12 4L14.4 7.6L12 11.2L9.6 7.6Z" fill="currentColor" fillOpacity="0.16" />
      <path d="M12 17.2V20" strokeOpacity="0.7" />
    </SvgBase>
  )
}

/* ==================== 常驻模块极简几何占位 SVG ==================== */

/** 执刑官猎杀：执刑官源力石切面菱晶徽记（1.75px 轻 Duotone） */
function ModuleArchonPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <polygon
        points="12,2.5 18.5,9.5 12,21.5 5.5,9.5"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <path d="M5.5 9.5H18.5" strokeOpacity="0.72" />
      <path d="M12 2.5L9.2 9.5L12 21.5L14.8 9.5Z" strokeOpacity="0.65" />
    </SvgBase>
  )
}

/** 武器数值轮换：交错双刃与效价菱核徽记（1.75px 轻 Duotone） */
function ModuleVendorPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <polygon
        points="12,7.4 16.6,12 12,16.6 7.4,12"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="none"
      />
      <path d="M5.5 18.5L17.5 6.5" />
      <path d="M13.5 5.5H18.5V10.5" />
      <path d="M18.5 18.5L6.5 6.5" strokeOpacity="0.75" />
      <path d="M10.5 5.5H5.5V10.5" strokeOpacity="0.75" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 世界状态：星际行星与经纬轨道徽记（1.75px 轻 Duotone） */
function ModuleOpenWorldsPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <circle
        cx="12"
        cy="12"
        r="8.5"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <ellipse cx="12" cy="12" rx="4" ry="8.5" strokeWidth="1.5" />
      <path d="M3.8 12H20.2" strokeWidth="1.5" />
    </SvgBase>
  )
}

/** 虚空裂缝：虚空烈焰与核心裂隙徽记（1.75px 轻 Duotone） */
function ModuleFissuresPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path
        d="M12.2 3C13.6 6.2 17.8 8.3 17.8 13.3C17.8 17.2 15.2 20 12 20C8.8 20 6.2 17.3 6.2 13.5C6.2 10.6 7.9 8.6 9.1 7.2C9.1 8.8 10 9.8 10.9 10.2C10.5 7.5 11 5.2 12.2 3Z"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <path
        d="M12 12.2C13.1 13.5 13.9 14.7 13.9 16.1C13.9 17.4 13 18.4 12 18.4C11 18.4 10.1 17.4 10.1 16.1C10.1 14.7 10.9 13.5 12 12.2Z"
        strokeWidth="1.5"
      />
    </SvgBase>
  )
}

function ModuleAreaBountiesPlaceholder({
  size = 18,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <AreaBountiesGroupIcon className="h-full w-full" />
    </span>
  )
}

function ModuleFornaxBountiesPlaceholder({
  size = 18,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <FornaxBountiesGroupIcon className="h-full w-full" />
    </span>
  )
}

function BountyFornaxCasinoPlaceholder({
  size = 14,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <FornaxCasinoBountyIcon className="h-full w-full" />
    </span>
  )
}

function BountyFornaxDocksPlaceholder({
  size = 14,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <FornaxDocksBountyIcon className="h-full w-full" />
    </span>
  )
}

function BountyFornaxJunkyardPlaceholder({
  size = 14,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <FornaxJunkyardBountyIcon className="h-full w-full" />
    </span>
  )
}

function ModulePlainBountiesPlaceholder({
  size = 18,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <PlainBountiesGroupIcon className="h-full w-full" />
    </span>
  )
}

function ModuleArchimedeaPlaceholder({
  size = 18,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <ArchimedeaGroupIcon className="h-full w-full" />
    </span>
  )
}

function ModuleCircuitPlaceholder({
  size = 18,
  className,
}: PlaceholderIconProps) {
  return (
    <span
      aria-hidden="true"
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-flex shrink-0 items-center justify-center ${className ?? ''}`}
    >
      <CircuitIcon className="h-full w-full" />
    </span>
  )
}

/** 仲裁：六方棱盾与警戒核心徽记（1.75px 轻 Duotone） */
function ModuleArbitrationPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path
        d="M12 2.8L19.2 6.2V12.2C19.2 16.5 16.2 19.6 12 21.2C7.8 19.6 4.8 16.5 4.8 12.2V6.2L12 2.8Z"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <path d="M12 8.2V12.6" />
      <circle cx="12" cy="15.8" r="1.15" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 突击：三阶准星靶环徽记（1.75px 轻 Duotone） */
function ModuleSortiePlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="8.4" />
      <circle
        cx="12"
        cy="12"
        r="4.5"
        fill="currentColor"
        fillOpacity="0.14"
        strokeWidth="1.55"
      />
      <circle cx="12" cy="12" r="1.45" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 钢铁侵袭：交错战刃与中枢菱盾徽记（1.75px 轻 Duotone） */
function ModuleIncursionsPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <polygon
        points="12,7.2 16.8,12 12,16.8 7.2,12"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="none"
      />
      <path d="M14.5 17.5L3.8 6.8V3.8H6.8L17.5 14.5" />
      <path d="M13 19L19 13" />
      <path d="M16 16L20 20" />
      <path d="M14.2 9.8L17.2 6.8V3.8H20.2V6.8L17.2 9.8" strokeOpacity="0.82" />
      <path d="M9.8 14.2L5 19" strokeOpacity="0.82" />
      <path d="M4 16L8 20" strokeOpacity="0.82" />
    </SvgBase>
  )
}

/** 虚空商人：虚空切面棱钻徽记（1.75px 轻 Duotone） */
function ModuleBaroPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <polygon
        points="6.5,3.8 17.5,3.8 21,9.5 12,20.2 3,9.5"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <path d="M3 9.5H21" strokeWidth="1.5" strokeOpacity="0.78" />
      <path d="M12 20.2L8.6 9.5L12 3.8L15.4 9.5L12 20.2Z" strokeWidth="1.5" strokeOpacity="0.72" />
    </SvgBase>
  )
}

/** 警报：星际预警三角棱标徽记（1.75px 轻 Duotone） */
function ModuleAlertsPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path
        d="M12 3.5L20.2 18.5H3.8L12 3.5Z"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <path d="M12 9.2V13.4" />
      <circle cx="12" cy="16" r="1.05" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 入侵：双阵营交锋对盾徽记（1.75px 轻 Duotone） */
function ModuleInvasionsPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <polygon
        points="12,3.5 19.5,8.5 12,20.5 4.5,8.5"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M12 3.5V20.5" strokeOpacity="0.75" />
      <path d="M7.5 10.5H16.5" strokeOpacity="0.75" />
    </SvgBase>
  )
}

/** 集团任务：六芒集团勋章徽记（1.75px 轻 Duotone） */
function ModuleSyndicatesPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <polygon
        points="12,3 19.2,7.2 19.2,16.8 12,21 4.8,16.8 4.8,7.2"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3V9M12 15V21" strokeOpacity="0.6" />
    </SvgBase>
  )
}

/** 午夜电波：声波电台频率徽记（1.75px 轻 Duotone） */
function ModuleNightwavePlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <circle
        cx="12"
        cy="12"
        r="2.4"
        fill="currentColor"
        fillOpacity="0.2"
      />
      <path d="M7.8 7.8C5.5 10.1 5.5 13.9 7.8 16.2" />
      <path d="M16.2 7.8C18.5 10.1 18.5 13.9 16.2 16.2" />
      <path d="M5 5C1.5 8.8 1.5 15.2 5 19" strokeOpacity="0.65" />
      <path d="M19 5C22.5 8.8 22.5 15.2 19 19" strokeOpacity="0.65" />
    </SvgBase>
  )
}

/** 钢铁之路商店：泰辛钢铁冠印徽记（1.75px 轻 Duotone） */
function ModuleSteelPathPlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path
        d="M4.5 16.5L6.5 7.5L12 11.5L17.5 7.5L19.5 16.5H4.5Z"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path d="M4.5 19.5H19.5" />
      <circle cx="12" cy="6.5" r="1.25" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

/** 1999 日历：霍瓦尼亚四季日历页徽记（1.75px 轻 Duotone） */
function ModuleCalendar1999Placeholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <rect
        x="3.75"
        y="5.25"
        width="16.5"
        height="15"
        rx="2.5"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path d="M3.75 9.75H20.25" />
      <path d="M8.25 3.25V6.25M15.75 3.25V6.25" />
      <circle cx="9" cy="14" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="15" cy="14" r="1.15" fill="currentColor" stroke="none" />
      <path d="M8.5 17.25H15.5" strokeOpacity="0.65" />
    </SvgBase>
  )
}

/** 氏族每周倡议：氏族星域旗徽记（1.75px 轻 Duotone） */
function ModuleClanInitiativePlaceholder(props: PlaceholderIconProps) {
  return (
    <SvgBase {...props}>
      <path
        d="M12 3.25L19 6.5V12.2C19 16.1 16 19.2 12 20.75C8 19.2 5 16.1 5 12.2V6.5L12 3.25Z"
        fill="currentColor"
        fillOpacity="0.13"
      />
      <path d="M12 7.75L14.2 11.75L12 15.75L9.8 11.75L12 7.75Z" />
    </SvgBase>
  )
}

export const PLACEHOLDER_ICON_MAP: Partial<
  Record<GameIconId, ComponentType<PlaceholderIconProps>>
> = {
  'relic-lith': RelicLithPlaceholder,
  'relic-meso': RelicMesoPlaceholder,
  'relic-neo': RelicNeoPlaceholder,
  'relic-axi': RelicAxiPlaceholder,
  'relic-requiem': RelicRequiemPlaceholder,
  'relic-omnia': RelicOmniaPlaceholder,
  'deep-archimedea': DeepArchimedeaPlaceholder,
  'temporal-archimedea': TemporalArchimedeaPlaceholder,
  'circuit-normal': CircuitNormalPlaceholder,
  'circuit-steel': CircuitSteelPlaceholder,
  'module-open-worlds': ModuleOpenWorldsPlaceholder,
  'module-fissures': ModuleFissuresPlaceholder,
  'module-area-bounties': ModuleAreaBountiesPlaceholder,
  'module-fornax-bounties': ModuleFornaxBountiesPlaceholder,
  'module-plain-bounties': ModulePlainBountiesPlaceholder,
  'module-archimedea': ModuleArchimedeaPlaceholder,
  'module-circuit': ModuleCircuitPlaceholder,
  'module-arbitration': ModuleArbitrationPlaceholder,
  'module-sortie': ModuleSortiePlaceholder,
  'module-incursions': ModuleIncursionsPlaceholder,
  'module-baro': ModuleBaroPlaceholder,
  'module-archon': ModuleArchonPlaceholder,
  'module-vendor': ModuleVendorPlaceholder,
  'module-alerts': ModuleAlertsPlaceholder,
  'module-invasions': ModuleInvasionsPlaceholder,
  'module-syndicates': ModuleSyndicatesPlaceholder,
  'module-nightwave': ModuleNightwavePlaceholder,
  'module-steel-path': ModuleSteelPathPlaceholder,
  'module-calendar-1999': ModuleCalendar1999Placeholder,
  'module-clan-initiative': ModuleClanInitiativePlaceholder,
  'bounty-fornax-casino': BountyFornaxCasinoPlaceholder,
  'bounty-fornax-docks': BountyFornaxDocksPlaceholder,
  'bounty-fornax-junkyard': BountyFornaxJunkyardPlaceholder,
}
