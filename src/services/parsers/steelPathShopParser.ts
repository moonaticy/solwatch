/**
 * 钢铁之路商店（Teshin 每周轮换）纯本地确定性推算引擎
 * 零网络依赖，纯 Web 与桌面端均 100% 满血可用。
 */

import {
  getBeijingWeeklyCycleStartMs,
  getNextBeijingMonday8amMs,
} from '../../utils/time'
import type { SteelPathShopData, SteelPathShopItem } from './types'

/** 基准锚点：2020-11-16T00:00:00Z（北京时间周一 08:00） */
export const STEEL_PATH_ANCHOR_UTC_SEC = 1_605_484_800

/** 实盘校准偏移量（保留具名常量便于日后维护） */
export const STEEL_PATH_ROTATION_OFFSET = 0

const SECONDS_PER_WEEK = 7 * 24 * 60 * 60

/** 8 周固定轮换序列（价格单位：钢铁精华） */
export const STEEL_PATH_ROTATION_SCHEDULE: readonly SteelPathShopItem[] = [
  { index: 0, name: 'Umbra Forma 蓝图', cost: 150 },
  { index: 1, name: '50,000 赤毒', cost: 55 },
  { index: 2, name: '组合枪裂罅 Mod', cost: 75 },
  { index: 3, name: '3× Forma 组合包', cost: 75 },
  { index: 4, name: 'Zaw 裂罅 Mod', cost: 75 },
  { index: 5, name: '30,000 内融核心', cost: 40 },
  { index: 6, name: '步枪裂罅 Mod', cost: 75 },
  { index: 7, name: '霰弹枪裂罅 Mod', cost: 75 },
]

export function resolveSteelPathShop(nowMs: number): SteelPathShopData {
  const weekStartMs = getBeijingWeeklyCycleStartMs(nowMs)
  const nextResetMs = getNextBeijingMonday8amMs(nowMs)
  const weekStartSec = Math.floor(weekStartMs / 1000)
  const weeksSinceAnchor = Math.floor(
    (weekStartSec - STEEL_PATH_ANCHOR_UTC_SEC) / SECONDS_PER_WEEK,
  )

  const total = STEEL_PATH_ROTATION_SCHEDULE.length
  const currentIndex =
    (((weeksSinceAnchor + STEEL_PATH_ROTATION_OFFSET) % total) + total) % total
  const nextIndex = (currentIndex + 1) % total

  return {
    current: STEEL_PATH_ROTATION_SCHEDULE[currentIndex],
    next: STEEL_PATH_ROTATION_SCHEDULE[nextIndex],
    schedule: [...STEEL_PATH_ROTATION_SCHEDULE],
    currentIndex,
    weekStartMs,
    nextResetMs,
  }
}
