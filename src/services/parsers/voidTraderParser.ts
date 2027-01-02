/**
 * 虚空商人（VoidTraders / Baro Ki'Teer）解析层
 * 规范：
 * 1. 严格空值保护——未抵达时 Manifest 商品数组不存在，正常返回抵达倒计时与预计中继站。
 * 2. 抵达期间解析完整 Manifest、零体积规则分类（mod / weapon / utility / cosmetic）与实战价值排序。
 * 3. 绝不向界面裸露 /Lotus/... 原始内部路径。
 */

import { humanizeItemTypeFallback, sanitizeGameMarkup } from '../../i18n/zh-CN'
import { parseMongoDateMs } from '../../utils/time'
import type { ExportRegionsMap, ZhDictMap } from '../api/staticCache'
import { resolveRelayLocation } from './nodeResolver'
import type {
  BaroItemCategory,
  RawVoidTrader,
  RawWorldState,
  VoidTraderData,
  VoidTraderItem,
} from './types'

const CATEGORY_ORDER: Record<BaroItemCategory, number> = {
  mod: 0,
  weapon: 1,
  utility: 2,
  cosmetic: 3,
}

function normalizeBaroPath(itemType: string): string {
  return itemType
    .trim()
    .replace(/^\/Lotus\/StoreItems\//i, '/Lotus/')
    .replace('/StoreItems/', '/')
}

export function isBaroSurplusItem(itemType: string): boolean {
  return /barosurplus|voidsurplus/i.test(itemType)
}

/**
 * 零体积规则分类器：依据 ItemType 路径特征将商品精准归入 mod / weapon / utility / cosmetic
 */
export function classifyBaroItem(itemType: string): BaroItemCategory {
  const norm = normalizeBaroPath(itemType)
  const lower = norm.toLowerCase()

  // 1. Mod 类
  if (lower.includes('/upgrades/mods/') || lower.includes('/mods/')) {
    return 'mod'
  }

  // 2. 外观显式排除特征（防止武器外观、守护饰品、披饰等误入武器分类）
  const isCosmeticExplicit =
    lower.includes('/skins/') ||
    lower.includes('/attachments/') ||
    lower.includes('/helmets/') ||
    lower.includes('/shipdecos/') ||
    lower.includes('/decorations/') ||
    lower.includes('/avatarimages/') ||
    lower.includes('/glyphs/') ||
    lower.includes('/colorpickers/') ||
    lower.includes('/syandanas/') ||
    lower.includes('/armor/') ||
    lower.includes('/sigils/') ||
    lower.includes('/emotes/') ||
    lower.includes('/music/') ||
    lower.includes('/flavour/') ||
    lower.includes('/ephemera/') ||
    lower.includes('/sugatras/') ||
    lower.includes('/sentinelaccessories/') ||
    lower.includes('/accessories/') ||
    lower.includes('/scenes/') ||
    lower.includes('/photobooth') ||
    lower.includes('/noggles/')

  // 3. 武器 / 守护 / Archwing（排除外观与配饰）
  if (
    !isCosmeticExplicit &&
    (lower.includes('/weapons/') ||
      lower.includes('/sentinels/') ||
      lower.includes('/archwing/'))
  ) {
    return 'weapon'
  }

  // 4. 实用类（遗物、钥匙、加成、信标、消耗品、虚空余剩箱、杂项资源）
  if (
    !isCosmeticExplicit &&
    (lower.includes('/projections/') ||
      lower.includes('/keys/') ||
      lower.includes('/boosters/') ||
      lower.includes('/beacons/') ||
      lower.includes('/gear/') ||
      lower.includes('/restoratives/') ||
      lower.includes('/consumable') ||
      lower.includes('/barosurplus') ||
      lower.includes('surplus') ||
      lower.includes('/miscitems/') ||
      lower.includes('/resources/') ||
      lower.includes('/packages/'))
  ) {
    return 'utility'
  }

  // 5. 其余外观项
  return 'cosmetic'
}

export function sortBaroItems(items: readonly VoidTraderItem[]): VoidTraderItem[] {
  return [...items].sort((a, b) => {
    const catDiff = CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category]
    if (catDiff !== 0) return catDiff

    // utility 类别内：虚空余剩箱与 0 杜卡德特惠道具置顶于首位
    if (a.category === 'utility') {
      const aSpecial = Boolean(a.isSpecialOffer)
      const bSpecial = Boolean(b.isSpecialOffer)
      if (aSpecial !== bSpecial) return aSpecial ? -1 : 1
      if (aSpecial && bSpecial) {
        const aSurplus = isBaroSurplusItem(a.itemType)
        const bSurplus = isBaroSurplusItem(b.itemType)
        if (aSurplus !== bSurplus) return aSurplus ? -1 : 1
      }
    }

    if (b.ducats !== a.ducats) return b.ducats - a.ducats
    if (b.credits !== a.credits) return b.credits - a.credits
    return a.name.localeCompare(b.name, 'zh-CN')
  })
}

function isTennoConTrader(trader: RawVoidTrader): boolean {
  const node = typeof trader.Node === 'string' ? trader.Node : ''
  const character = typeof trader.Character === 'string' ? trader.Character : ''
  return /tennocon|tradehub/i.test(node) || /tennocon/i.test(character)
}

/**
 * 筛选当前应展示的虚空商人记录（兼容 TennoCon 期间双虚空商人并存）：
 * 1. 优先选择当前处于活跃窗口（Activation <= now < Expiry）且有商品列表的常规虚空商人；
 * 2. 若常规虚空商人未到访，则选择处于活跃窗口的任意虚空商人（如 TennoCon 专属中继站）；
 * 3. 若均未处于活跃窗口，优先选择最早即将到来的常规虚空商人，其次按未过期最早记录兜底。
 */
export function selectActiveVoidTrader(
  traders: readonly RawVoidTrader[] | null | undefined,
  nowMs: number,
): RawVoidTrader | null {
  if (!Array.isArray(traders) || traders.length === 0) return null
  const valid = traders.filter(
    (t): t is RawVoidTrader => Boolean(t && typeof t === 'object'),
  )
  if (valid.length === 0) return null
  if (valid.length === 1) return valid[0]

  const isWithinWindow = (t: RawVoidTrader): boolean => {
    const act = parseMongoDateMs(t.Activation)
    const exp = parseMongoDateMs(t.Expiry)
    return act !== null && nowMs >= act && (exp === null || nowMs < exp)
  }

  const hasManifest = (t: RawVoidTrader): boolean =>
    Array.isArray(t.Manifest) && t.Manifest.length > 0

  const activeRegularWithManifest = valid.find(
    (t) => !isTennoConTrader(t) && isWithinWindow(t) && hasManifest(t),
  )
  if (activeRegularWithManifest) return activeRegularWithManifest

  const activeAnyWithManifest = valid.find(
    (t) => isWithinWindow(t) && hasManifest(t),
  )
  if (activeAnyWithManifest) return activeAnyWithManifest

  const activeRegular = valid.find(
    (t) => !isTennoConTrader(t) && isWithinWindow(t),
  )
  if (activeRegular) return activeRegular

  const activeAny = valid.find((t) => isWithinWindow(t))
  if (activeAny) return activeAny

  const sortBySoonestActivation = (list: RawVoidTrader[]) =>
    [...list].sort((a, b) => {
      const actA = parseMongoDateMs(a.Activation) ?? Number.MAX_SAFE_INTEGER
      const actB = parseMongoDateMs(b.Activation) ?? Number.MAX_SAFE_INTEGER
      return actA - actB
    })

  const upcomingRegular = valid.filter((t) => {
    if (isTennoConTrader(t)) return false
    const exp = parseMongoDateMs(t.Expiry)
    return exp === null || exp > nowMs
  })
  if (upcomingRegular.length > 0) {
    return sortBySoonestActivation(upcomingRegular)[0]
  }

  const upcomingAny = valid.filter((t) => {
    const exp = parseMongoDateMs(t.Expiry)
    return exp === null || exp > nowMs
  })
  if (upcomingAny.length > 0) {
    return sortBySoonestActivation(upcomingAny)[0]
  }

  return valid.find((t) => !isTennoConTrader(t)) ?? valid[0]
}

export function parseVoidTrader(
  worldState: RawWorldState | null | undefined,
  exportRegions: ExportRegionsMap | null,
  zhDict: ZhDictMap | null,
  resolvedManifestNames: Record<string, string>,
  nowMs: number,
): VoidTraderData | null {
  const trader = selectActiveVoidTrader(worldState?.VoidTraders, nowMs)
  if (!trader) return null

  const activationMs = parseMongoDateMs(trader.Activation)
  const expiryMs = parseMongoDateMs(trader.Expiry)
  const { relayName, planetName } = resolveRelayLocation(
    trader.Node,
    exportRegions,
    zhDict,
  )
  const location =
    planetName && planetName !== '未知星域'
      ? `${planetName} · ${relayName}`
      : relayName

  const rawManifest = Array.isArray(trader.Manifest) ? trader.Manifest : []
  const withinActiveWindow =
    activationMs !== null &&
    nowMs >= activationMs &&
    (expiryMs === null || nowMs < expiryMs)
  const isActive = withinActiveWindow && rawManifest.length > 0

  const seenIdCount = new Map<string, number>()

  const unsortedItems: VoidTraderItem[] = rawManifest.map((entry, idx) => {
    const rawType = typeof entry?.ItemType === 'string' ? entry.ItemType.trim() : ''
    const ducats =
      typeof entry?.PrimePrice === 'number' && Number.isFinite(entry.PrimePrice)
        ? Math.max(0, Math.round(entry.PrimePrice))
        : 0
    const credits =
      typeof entry?.RegularPrice === 'number' &&
      Number.isFinite(entry.RegularPrice)
        ? Math.max(0, Math.round(entry.RegularPrice))
        : 0

    const category = classifyBaroItem(rawType)
    const isSpecialOffer =
      isBaroSurplusItem(rawType) || (category === 'utility' && ducats === 0)

    const resolvedCandidate =
      (rawType && resolvedManifestNames[rawType]) ||
      (isBaroSurplusItem(rawType) ? '虚空余剩箱' : '')
    const safeName = sanitizeGameMarkup(
      resolvedCandidate && !resolvedCandidate.includes('/Lotus/')
        ? resolvedCandidate
        : rawType
          ? humanizeItemTypeFallback(rawType)
          : `未知商品 #${idx + 1}`,
    )

    const baseKey = rawType || `item-${idx}`
    const count = seenIdCount.get(baseKey) ?? 0
    seenIdCount.set(baseKey, count + 1)
    const id = count === 0 ? baseKey : `${baseKey}#${count}`

    return {
      id,
      itemType: rawType,
      rawItemType: rawType,
      name: safeName || `未知商品 #${idx + 1}`,
      category,
      ducats,
      credits,
      isSpecialOffer,
    }
  })

  const items = sortBaroItems(unsortedItems)

  return {
    characterName: "Baro Ki'Teer",
    isActive,
    location,
    relayName,
    planetName,
    activationMs,
    expiryMs,
    targetCountdownMs: isActive ? expiryMs : activationMs,
    items,
  }
}
