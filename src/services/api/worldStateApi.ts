/**
 * Warframe 官方实时 WorldState 请求服务与离线精简快照存储
 * 1. 仅拉取轻量的 worldState.php JSON，供数据解析层（src/services/parsers/）与本地赏金推算引擎消费；
 * 2. 每次成功获取实时数据后，仅摘取实际消费的核心字段经 safeLocalStorage 落盘为最近有效快照，
 *    当刷新页面遭遇 api.warframe.com 瞬断时可降级渲染（并明确标记离线快照态，禁止触发提醒）。
 */

import { safeLocalStorage } from '../../store/safeStorage'
import type {
  RawSyndicateMission,
  RawVoidTrader,
  RawWorldState,
} from '../parsers/types'
import {
  API_ENDPOINTS,
  HAS_CUSTOM_WORLD_STATE_URL,
  OFFICIAL_WORLD_STATE_DIRECT_URL,
  fetchJsonWithTimeout,
} from './endpoints'
import { invokeTauriCommand, isTauriDesktop } from './httpClient'

/**
 * WorldState 传输层抽象：
 * - Web 端默认使用浏览器 fetch（走同域 Vercel Serverless Function 反代 / 本地 Vite 代理 / 兜底镜像）；
 * - 未来打包 Windows / Android 原生客户端时，只需调用 registerWorldStateTransport 注入原生 HTTP 实现，
 *   即可直接请求 OFFICIAL_WORLD_STATE_DIRECT_URL，无需改动解析层或业务组件。
 */
export type WorldStateTransport = (
  url: string,
  options?: { timeoutMs?: number; noStore?: boolean },
) => Promise<RawWorldState>

let customWorldStateTransport: WorldStateTransport | null = null

export function registerWorldStateTransport(
  transport: WorldStateTransport | null,
): void {
  customWorldStateTransport = transport
}

function requestWorldStateJson(
  url: string,
  options?: { timeoutMs?: number; noStore?: boolean },
): Promise<RawWorldState> {
  if (customWorldStateTransport) {
    return customWorldStateTransport(url, options)
  }
  return fetchJsonWithTimeout<RawWorldState>(url, options)
}

export const WORLD_STATE_SNAPSHOT_STORAGE_KEY =
  'wf-status-hub-worldstate-snapshot-v1'

const CONSUMED_SYNDICATE_TAGS = new Set<string>([
  'CetusSyndicate',
  'SolarisSyndicate',
  'EntratiSyndicate',
  'ZarimanSyndicate',
  'EntratiLabSyndicate',
  'HexSyndicate',
  'TauFornaxSyndicate',
  'SteelMeridianSyndicate',
  'ArbitersSyndicate',
  'CephalonSudaSyndicate',
  'PerrinSyndicate',
  'RedVeilSyndicate',
  'NewLokaSyndicate',
])

const BASE_SYNDICATE_TAGS = new Set<string>([
  'SteelMeridianSyndicate',
  'ArbitersSyndicate',
  'CephalonSudaSyndicate',
  'PerrinSyndicate',
  'RedVeilSyndicate',
  'NewLokaSyndicate',
])

export interface StoredWorldStateSnapshot {
  savedAt: number
  data: RawWorldState
}

/**
 * 仅保留面板实际消费的核心字段，剥离 Events / FlashSales / GlobalUpgrades / Invasions /
 * 非消费集团 Nodes[] 等大体积冗余字段，将 ~300KB 原始 JSON 压缩至 ~15–25KB 控制存储占用。
 */
export function compactWorldStateForSnapshot(
  raw: RawWorldState,
): RawWorldState {
  const compacted: RawWorldState = {}

  if (typeof raw.Time === 'number' && Number.isFinite(raw.Time)) {
    compacted.Time = raw.Time
  }
  if (typeof raw.BuildLabel === 'string' && raw.BuildLabel) {
    compacted.BuildLabel = raw.BuildLabel
  }

  if (Array.isArray(raw.SyndicateMissions)) {
    const slimSyndicates: RawSyndicateMission[] = []
    for (const s of raw.SyndicateMissions) {
      if (!s || typeof s !== 'object' || !s.Tag) continue
      if (!CONSUMED_SYNDICATE_TAGS.has(s.Tag)) continue
      const slim: RawSyndicateMission = {
        Tag: s.Tag,
      }
      if (typeof s.Seed === 'number' && Number.isFinite(s.Seed)) {
        slim.Seed = s.Seed
      }
      if (s.Activation !== undefined) slim.Activation = s.Activation
      if (s.Expiry !== undefined) slim.Expiry = s.Expiry
      if (BASE_SYNDICATE_TAGS.has(s.Tag) && Array.isArray(s.Nodes) && s.Nodes.length > 0) {
        slim.Nodes = s.Nodes.filter((n): n is string => typeof n === 'string' && n.length > 0)
      }
      if (Array.isArray(s.Jobs) && s.Jobs.length > 0) {
        slim.Jobs = s.Jobs.map((job) => ({
          jobType: job.jobType,
          rewards: job.rewards,
          minEnemyLevel: job.minEnemyLevel,
          maxEnemyLevel: job.maxEnemyLevel,
          xpAmounts: job.xpAmounts,
          isVault: job.isVault,
          locationTag: job.locationTag,
          endless: job.endless,
        }))
      }
      slimSyndicates.push(slim)
    }
    compacted.SyndicateMissions = slimSyndicates
  }

  if (Array.isArray(raw.ActiveMissions)) {
    compacted.ActiveMissions = raw.ActiveMissions.map((m) => ({
      _id: m._id,
      Region: m.Region,
      Activation: m.Activation,
      Expiry: m.Expiry,
      Node: m.Node,
      MissionType: m.MissionType,
      Modifier: m.Modifier,
      Hard: m.Hard,
    }))
  }

  if (Array.isArray(raw.VoidStorms)) {
    compacted.VoidStorms = raw.VoidStorms.map((s) => ({
      _id: s._id,
      Node: s.Node,
      Activation: s.Activation,
      Expiry: s.Expiry,
      ActiveMissionTier: s.ActiveMissionTier,
      MissionType: s.MissionType,
    }))
  }

  if (Array.isArray(raw.Sorties)) {
    compacted.Sorties = raw.Sorties.map((s) => ({
      _id: s._id,
      Activation: s.Activation,
      Expiry: s.Expiry,
      Boss: s.Boss,
      Variants: Array.isArray(s.Variants)
        ? s.Variants.map((v) => ({
            missionType: v.missionType,
            modifierType: v.modifierType,
            node: v.node,
          }))
        : undefined,
    }))
  }

  if (Array.isArray(raw.LiteSorties)) {
    compacted.LiteSorties = raw.LiteSorties.map((s) => ({
      _id: s._id,
      Activation: s.Activation,
      Expiry: s.Expiry,
      Boss: s.Boss,
      Missions: Array.isArray(s.Missions)
        ? s.Missions.map((m) => ({
            missionType: m.missionType,
            MissionType: m.MissionType,
            node: m.node,
            Node: m.Node,
          }))
        : undefined,
    }))
  }

  if (Array.isArray(raw.VoidTraders)) {
    compacted.VoidTraders = raw.VoidTraders.map(
      (t): RawVoidTrader => ({
        _id: t._id,
        Activation: t.Activation,
        Expiry: t.Expiry,
        Character: t.Character,
        Node: t.Node,
        Manifest: Array.isArray(t.Manifest)
          ? t.Manifest.map((item) => ({
              ItemType: item.ItemType,
              PrimePrice: item.PrimePrice,
              RegularPrice: item.RegularPrice,
            }))
          : undefined,
      }),
    )
  }

  if (Array.isArray(raw.Alerts)) {
    compacted.Alerts = raw.Alerts.map((a) => ({
      _id: a._id,
      Activation: a.Activation,
      Expiry: a.Expiry,
      Tag: a.Tag,
      ForceUnlock: a.ForceUnlock,
      MissionInfo: a.MissionInfo
        ? {
            descText: a.MissionInfo.descText,
            location: a.MissionInfo.location,
            missionType: a.MissionInfo.missionType,
            faction: a.MissionInfo.faction,
            missionReward: a.MissionInfo.missionReward,
            minEnemyLevel: a.MissionInfo.minEnemyLevel,
            maxEnemyLevel: a.MissionInfo.maxEnemyLevel,
            maxWaveNum: a.MissionInfo.maxWaveNum,
            nightmare: a.MissionInfo.nightmare,
            archwingRequired: a.MissionInfo.archwingRequired,
          }
        : undefined,
    }))
  }

  if (Array.isArray(raw.Invasions)) {
    compacted.Invasions = raw.Invasions.filter((inv) => inv && !inv.Completed).map(
      (inv) => ({
        _id: inv._id,
        Faction: inv.Faction,
        DefenderFaction: inv.DefenderFaction,
        Node: inv.Node,
        Count: inv.Count,
        Goal: inv.Goal,
        LocTag: inv.LocTag,
        Completed: inv.Completed,
        AttackerReward: inv.AttackerReward,
        DefenderReward: inv.DefenderReward,
        Activation: inv.Activation,
      }),
    )
  }

  if (Array.isArray(raw.ProjectPct)) {
    compacted.ProjectPct = raw.ProjectPct.filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n),
    )
  }

  if (raw.SeasonInfo && typeof raw.SeasonInfo === 'object') {
    compacted.SeasonInfo = {
      Activation: raw.SeasonInfo.Activation,
      Expiry: raw.SeasonInfo.Expiry,
      AffiliationTag: raw.SeasonInfo.AffiliationTag,
      Season: raw.SeasonInfo.Season,
      Phase: raw.SeasonInfo.Phase,
      ActiveChallenges: Array.isArray(raw.SeasonInfo.ActiveChallenges)
        ? raw.SeasonInfo.ActiveChallenges.map((c) => ({
            _id: c._id,
            Daily: c.Daily,
            Activation: c.Activation,
            Expiry: c.Expiry,
            Challenge: c.Challenge,
          }))
        : undefined,
    }
  }

  if (Array.isArray(raw.KnownCalendarSeasons)) {
    compacted.KnownCalendarSeasons = raw.KnownCalendarSeasons
  }

  if (Array.isArray(raw.WeeklyVaultBonusRewards)) {
    compacted.WeeklyVaultBonusRewards = raw.WeeklyVaultBonusRewards
  }

  if (Array.isArray(raw.Conquests)) {
    compacted.Conquests = raw.Conquests
  }

  if (Array.isArray(raw.EndlessXpSchedule)) {
    compacted.EndlessXpSchedule = raw.EndlessXpSchedule
  }

  if (Array.isArray(raw.EndlessXpChoices)) {
    compacted.EndlessXpChoices = raw.EndlessXpChoices
  }

  return compacted
}

export function saveWorldStateSnapshot(
  raw: RawWorldState,
  savedAt: number = Date.now(),
): void {
  if (typeof window === 'undefined' || !raw || typeof raw !== 'object') return
  try {
    const compacted = compactWorldStateForSnapshot(raw)
    const payload: StoredWorldStateSnapshot = {
      savedAt,
      data: compacted,
    }
    safeLocalStorage.setItem(
      WORLD_STATE_SNAPSHOT_STORAGE_KEY,
      JSON.stringify(payload),
    )
  } catch {
    // 忽略序列化或受限环境异常
  }
}

export function readWorldStateSnapshot(): StoredWorldStateSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = safeLocalStorage.getItem(WORLD_STATE_SNAPSHOT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredWorldStateSnapshot> | null
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      parsed.savedAt <= 0 ||
      !parsed.data ||
      typeof parsed.data !== 'object' ||
      Array.isArray(parsed.data)
    ) {
      return null
    }
    return {
      savedAt: Math.trunc(parsed.savedAt),
      data: parsed.data as RawWorldState,
    }
  } catch {
    return null
  }
}

export interface FetchWorldStateOptions {
  /** 仅 Tauri 桌面端生效：是否跳过系统代理直连官方源 */
  directMode?: boolean
}

export async function fetchOfficialWorldState(
  options?: FetchWorldStateOptions,
): Promise<RawWorldState> {
  const isDesktop = isTauriDesktop()

  // 若原生客户端注入了自定义 HTTP 传输层，则直连官方源，彻底绕过浏览器 CORS
  const primaryUrl = customWorldStateTransport
    ? OFFICIAL_WORLD_STATE_DIRECT_URL
    : API_ENDPOINTS.WORLD_STATE

  // Tauri 桌面端优先调用 Rust 原生 fetch_worldstate 命令（支持 403/代理异常自动切换无代理直连，
  // 或按用户设置直连官方源并带代理兜底）；
  // 生产 Web 优先请求主源（Netlify 同域下为 /api/worldstate，GitHub Pages 下为直连/自定义反代）；
  // 若主源失败，桌面端与生产 Web 均优雅降级至 oracle.browse.wf 精简镜像。
  try {
    let data: RawWorldState
    if (isDesktop && !customWorldStateTransport && !HAS_CUSTOM_WORLD_STATE_URL) {
      const text = await invokeTauriCommand<string>('fetch_worldstate', {
        directMode: Boolean(options?.directMode),
      })
      try {
        data = JSON.parse(text) as RawWorldState
      } catch {
        throw new Error('接口返回的数据格式不是有效 JSON')
      }
    } else {
      data = await requestWorldStateJson(primaryUrl, {
        timeoutMs: 15_000,
        noStore: true,
      })
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('官方 WorldState 返回内容为空')
    }

    return data
  } catch (primaryErr) {
    if (
      (!isDesktop && import.meta.env.DEV) ||
      HAS_CUSTOM_WORLD_STATE_URL ||
      customWorldStateTransport
    ) {
      throw primaryErr
    }

    const fallbackData = await requestWorldStateJson(
      API_ENDPOINTS.WORLD_STATE_CORS_FALLBACK,
      {
        timeoutMs: 15_000,
        noStore: true,
      },
    )

    if (!fallbackData || typeof fallbackData !== 'object' || Array.isArray(fallbackData)) {
      throw primaryErr
    }

    return fallbackData
  }
}
