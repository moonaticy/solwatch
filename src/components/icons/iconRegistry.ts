/**
 * 统一图标注册中心与 Vite 自动扫描热替换机制（全量 32 个标准槽位）
 *
 * - 通过 import.meta.glob 扫描 src/assets/custom-icons/*.{png,webp,svg}，
 *   按不含扩展名的文件名自动匹配 32 个标准 GameIconId 槽位（6 遗物 + 4 周常 + 9 赏金子项 + 13 主卡模块）。
 * - 默认关闭像素锯齿强制渲染（pixelated: false），采用高质量平滑插值；
 *   仅在 GAME_ICON_OVERRIDES 或组件 props 显式指定 pixelated: true 时开启像素风。
 * - 目录为空时零报错返回空映射，由 <GameIcon /> 优雅回退至内置矢量占位或现有图标。
 */

import type { CardId } from '../../store/defaultLayouts'

export type RelicIconId =
  | 'relic-lith'
  | 'relic-meso'
  | 'relic-neo'
  | 'relic-axi'
  | 'relic-requiem'
  | 'relic-omnia'

export type WeeklyIconId =
  | 'deep-archimedea'
  | 'temporal-archimedea'
  | 'circuit-normal'
  | 'circuit-steel'

export type BountyIconId =
  | 'bounty-zariman'
  | 'bounty-sanctum'
  | 'bounty-hex'
  | 'bounty-fornax-casino'
  | 'bounty-fornax-docks'
  | 'bounty-fornax-junkyard'
  | 'plain-cetus'
  | 'plain-vallis'
  | 'plain-deimos'

export type PermanentModuleIconId =
  | 'module-open-worlds'
  | 'module-fissures'
  | 'module-area-bounties'
  | 'module-fornax-bounties'
  | 'module-plain-bounties'
  | 'module-archimedea'
  | 'module-circuit'
  | 'module-arbitration'
  | 'module-sortie'
  | 'module-incursions'
  | 'module-baro'
  | 'module-archon'
  | 'module-vendor'
  | 'module-alerts'
  | 'module-invasions'
  | 'module-syndicates'
  | 'module-nightwave'
  | 'module-steel-path'
  | 'module-calendar-1999'
  | 'module-clan-initiative'

export type ModuleIconId = PermanentModuleIconId

export type GameIconId =
  | RelicIconId
  | WeeklyIconId
  | BountyIconId
  | PermanentModuleIconId

/** 全站统一 CardId → ModuleIconId 唯一映射（主卡顶栏、收缩条、设置抽屉磁贴、碎纸机待命区共用） */
export const CARD_MODULE_ICON_ID: Record<CardId, ModuleIconId> = {
  openWorlds: 'module-open-worlds',
  fissures: 'module-fissures',
  areaBounties: 'module-area-bounties',
  fornaxBounties: 'module-fornax-bounties',
  plainBounties: 'module-plain-bounties',
  archimedea: 'module-archimedea',
  circuit: 'module-circuit',
  arbitration: 'module-arbitration',
  sortie: 'module-sortie',
  incursions: 'module-incursions',
  voidTrader: 'module-baro',
  vendorWeapons: 'module-vendor',
  archonHunt: 'module-archon',
  alerts: 'module-alerts',
  invasions: 'module-invasions',
  syndicates: 'module-syndicates',
  nightwave: 'module-nightwave',
  steelPath: 'module-steel-path',
  calendar1999: 'module-calendar-1999',
  clanInitiative: 'module-clan-initiative',
}

export interface GameIconMetaOverride {
  /** 是否开启像素画锐利渲染（默认 false，采用平滑高清插值；仅显式设为 true 时启用 pixelated） */
  pixelated?: boolean
  /** 视觉微调缩放倍率（默认 1） */
  scale?: number
}

export interface ResolvedCustomIcon {
  src: string
  ext: 'png' | 'webp' | 'svg'
  pixelated: boolean
  scale: number
}

/** 按槽位覆写自定义图标渲染参数（可按需针对个别像素画或异形资产微调） */
export const GAME_ICON_OVERRIDES: Partial<
  Record<GameIconId, GameIconMetaOverride>
> = {}

const RAW_CUSTOM_ICONS = import.meta.glob<string>(
  '/src/assets/custom-icons/*.{png,webp,svg}',
  {
    eager: true,
    import: 'default',
  },
)

const EXT_PRIORITY: Record<'png' | 'webp' | 'svg', number> = {
  svg: 3,
  webp: 2,
  png: 1,
}

const CUSTOM_ICON_MAP: Partial<Record<GameIconId, ResolvedCustomIcon>> = {}

for (const [filePath, assetUrl] of Object.entries(RAW_CUSTOM_ICONS)) {
  if (!assetUrl || typeof assetUrl !== 'string') continue
  const fileName = filePath.split('/').pop()
  if (!fileName) continue
  const match = fileName.match(/^([^.]+)\.(png|webp|svg)$/i)
  if (!match) continue

  const id = match[1] as GameIconId
  const ext = match[2].toLowerCase() as 'png' | 'webp' | 'svg'
  const existing = CUSTOM_ICON_MAP[id]
  if (existing && EXT_PRIORITY[existing.ext] > EXT_PRIORITY[ext]) {
    continue
  }

  const override = GAME_ICON_OVERRIDES[id]
  const defaultPixelated = false

  CUSTOM_ICON_MAP[id] = {
    src: assetUrl,
    ext,
    pixelated: override?.pixelated ?? defaultPixelated,
    scale: override?.scale ?? 1,
  }
}

export function resolveCustomGameIcon(
  id: GameIconId,
): ResolvedCustomIcon | null {
  return CUSTOM_ICON_MAP[id] ?? null
}

export function getRegisteredCustomIconIds(): GameIconId[] {
  return Object.keys(CUSTOM_ICON_MAP) as GameIconId[]
}
