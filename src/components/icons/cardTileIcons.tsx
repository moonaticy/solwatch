import type { ReactNode } from 'react'
import type { CardId } from '../../store/defaultLayouts'
import { GameIcon } from './GameIcon'
import { CARD_MODULE_ICON_ID } from './iconRegistry'

/**
 * 全站共享主模块图标表（设置抽屉磁贴与碎纸机待命区共用，共 13 张主卡）：
 * 全部经由 CARD_MODULE_ICON_ID 统一消费 <GameIcon /> 源，替换单张自定义资产即可全站同步生效。
 */
export const CARD_TILE_ICONS: Record<CardId, ReactNode> = {
  openWorlds: <GameIcon id={CARD_MODULE_ICON_ID.openWorlds} size={18} />,
  fissures: <GameIcon id={CARD_MODULE_ICON_ID.fissures} size={18} />,
  areaBounties: <GameIcon id={CARD_MODULE_ICON_ID.areaBounties} size={18} />,
  fornaxBounties: (
    <GameIcon id={CARD_MODULE_ICON_ID.fornaxBounties} size={18} />
  ),
  plainBounties: <GameIcon id={CARD_MODULE_ICON_ID.plainBounties} size={18} />,
  archimedea: <GameIcon id={CARD_MODULE_ICON_ID.archimedea} size={18} />,
  arbitration: <GameIcon id={CARD_MODULE_ICON_ID.arbitration} size={18} />,
  sortie: <GameIcon id={CARD_MODULE_ICON_ID.sortie} size={18} />,
  incursions: <GameIcon id={CARD_MODULE_ICON_ID.incursions} size={18} />,
  voidTrader: <GameIcon id={CARD_MODULE_ICON_ID.voidTrader} size={18} />,
  vendorWeapons: <GameIcon id={CARD_MODULE_ICON_ID.vendorWeapons} size={18} />,
  circuit: <GameIcon id={CARD_MODULE_ICON_ID.circuit} size={18} />,
  archonHunt: <GameIcon id={CARD_MODULE_ICON_ID.archonHunt} size={18} />,
  alerts: <GameIcon id={CARD_MODULE_ICON_ID.alerts} size={18} />,
  invasions: <GameIcon id={CARD_MODULE_ICON_ID.invasions} size={18} />,
  syndicates: <GameIcon id={CARD_MODULE_ICON_ID.syndicates} size={18} />,
  nightwave: <GameIcon id={CARD_MODULE_ICON_ID.nightwave} size={18} />,
  steelPath: <GameIcon id={CARD_MODULE_ICON_ID.steelPath} size={18} />,
  calendar1999: <GameIcon id={CARD_MODULE_ICON_ID.calendar1999} size={18} />,
  clanInitiative: (
    <GameIcon id={CARD_MODULE_ICON_ID.clanInitiative} size={18} />
  ),
}
