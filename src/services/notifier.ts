/**
 * 解耦的跨端通知与音频服务（Web / Tauri 2.0 桌面端双端适配）
 *
 * 架构边界：
 * 1. 桌面弹窗：
 *    - 纯 Web 端：沿用浏览器原生 Notification API，清晰处理 default / granted / denied / unsupported 四态；
 *    - Tauri 桌面端：不依赖 WebView Notification 或 tauri-plugin-notification JS shim，
 *      而是通过 Rust 原生命令 `get_desktop_notification_status` / `send_desktop_notification`（Windows HKCU AUMID + WinRT Toast）发送系统通知，
 *      并对未内置新命令的旧版外壳（如 v0.1.0）自动优雅降级为仅提示音。
 * 2. 内置极简提示音：基于 Web Audio API 零外部依赖合成 3 种清爽短提示音（清脆叮咚 / 双音脉冲 / 柔和提示）。
 * 3. 自定义音效与音量控制：支持 0-100% 音量与一键静音，自动从独立 IndexedDB 读取自定义音频，
 *    并完整捕获浏览器的自动播放拦截异常（NotAllowedError），绝不因未交互播音而导致通知或界面崩溃。
 */

import { invokeTauriCommand, isTauriDesktop } from './api/httpClient'
import { getCustomAudioPlayableUrl } from './customAudioStorage'

export type NotifierPermissionState = NotificationPermission | 'unsupported'

export type DesktopNotificationCapability =
  | 'web'
  | 'desktop-probing'
  | 'desktop-native-ready'
  | 'desktop-legacy-shell'
  | 'desktop-unsupported'

export interface DesktopNotificationStatusResponse {
  supported: boolean
  ready: boolean
  permission: string
  platform: string
  aumid: string
  aumidRegistered: boolean
  message?: string | null
}

export interface NotificationCapabilitySnapshot {
  isDesktop: boolean
  mode: DesktopNotificationCapability
  permission: NotifierPermissionState
  message?: string | null
}

export interface DesktopNotificationSendResult {
  sent: boolean
  error?: string
}

export type SoundPresetId = 'chime' | 'pulse' | 'soft' | 'custom'

export interface SoundPresetMeta {
  id: SoundPresetId
  label: string
  description: string
}

export const SOUND_PRESET_LIST: readonly SoundPresetMeta[] = [
  {
    id: 'chime',
    label: '清脆叮咚',
    description: '明亮通透的双音上行轻响（默认）',
  },
  {
    id: 'pulse',
    label: '双音脉冲',
    description: '干脆利落的科技感短促双连音',
  },
  {
    id: 'soft',
    label: '柔和提示',
    description: '温润低打扰的轻柔五度双音',
  },
  {
    id: 'custom',
    label: '自定义音效',
    description: '播放您上传的本地短音效（≤ 500KB）',
  },
]

export interface DesktopNotificationPayload {
  title: string
  body: string
  tag?: string
}

export interface SoundPlayOptions {
  preset: SoundPresetId
  volume: number // 0 - 100
  muted: boolean
}

export type SoundPlayOutcomeReason =
  | 'ok'
  | 'muted'
  | 'autoplay-blocked'
  | 'fallback-to-chime'
  | 'unsupported'
  | 'error'

export interface SoundPlayResult {
  played: boolean
  reason: SoundPlayOutcomeReason
}

export interface DispatchAlertResult {
  notificationSent: boolean
  notificationError?: string
  permission: NotifierPermissionState
  capability: NotificationCapabilitySnapshot
  soundResult: SoundPlayResult
}

/**
 * 跨端通知平台适配器接口（V3 Tauri 2.0 只需实现并调用 registerPlatformAdapter 替换）
 */
export interface NotifierPlatformAdapter {
  getPermission: () => NotifierPermissionState
  requestPermission: () => Promise<NotifierPermissionState>
  sendDesktopNotification: (
    payload: DesktopNotificationPayload,
  ) => Promise<boolean>
}

const webNotificationAdapter: NotifierPlatformAdapter = {
  getPermission(): NotifierPermissionState {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported'
    }
    return Notification.permission
  },

  async requestPermission(): Promise<NotifierPermissionState> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported'
    }
    try {
      const result = await Notification.requestPermission()
      return result
    } catch {
      return Notification.permission
    }
  },

  async sendDesktopNotification(
    payload: DesktopNotificationPayload,
  ): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false
    }
    if (Notification.permission !== 'granted') {
      return false
    }

    try {
      const instance = new Notification(payload.title, {
        body: payload.body,
        tag: payload.tag,
        // 由本服务的 Web Audio / 自定义音频统一接管提示音与静音控制，避免叠加系统自带叮咚声
        silent: true,
      })

      instance.onclick = () => {
        try {
          window.focus()
          instance.close()
        } catch {
          // 忽略部分浏览器窗口聚焦限制
        }
      }

      return true
    } catch (err) {
      console.warn('[notifier] 桌面通知发送失败，已安全降级:', err)
      return false
    }
  },
}

let activeAdapter: NotifierPlatformAdapter = webNotificationAdapter
let hasCustomAdapter = false
let sharedAudioContext: AudioContext | null = null

let cachedDesktopCapability: NotificationCapabilitySnapshot = {
  isDesktop: true,
  mode: 'desktop-probing',
  permission: 'unsupported',
  message: null,
}
let desktopProbePromise: Promise<NotificationCapabilitySnapshot> | null = null
let hasCompletedDesktopProbe = false

function extractErrorMessage(err: unknown): string {
  if (typeof err === 'string') return err
  if (err instanceof Error && err.message) return err.message
  try {
    return String(err)
  } catch {
    return '未知错误'
  }
}

function getWebCapabilitySnapshot(): NotificationCapabilitySnapshot {
  return {
    isDesktop: false,
    mode: 'web',
    permission: activeAdapter.getPermission(),
    message: null,
  }
}

async function probeDesktopCapability(
  forceRefresh = false,
): Promise<NotificationCapabilitySnapshot> {
  if (!isTauriDesktop()) {
    return getWebCapabilitySnapshot()
  }

  if (!forceRefresh && hasCompletedDesktopProbe) {
    return cachedDesktopCapability
  }

  if (!forceRefresh && desktopProbePromise) {
    return desktopProbePromise
  }

  const probe = invokeTauriCommand<DesktopNotificationStatusResponse>(
    'get_desktop_notification_status',
  )
    .then((status): NotificationCapabilitySnapshot => {
      if (status && status.supported && status.ready) {
        cachedDesktopCapability = {
          isDesktop: true,
          mode: 'desktop-native-ready',
          permission: 'granted',
          message: status.message ?? null,
        }
      } else {
        cachedDesktopCapability = {
          isDesktop: true,
          mode: 'desktop-unsupported',
          permission: 'unsupported',
          message: status?.message ?? '当前桌面端平台暂不支持原生系统通知',
        }
      }
      hasCompletedDesktopProbe = true
      return cachedDesktopCapability
    })
    .catch((err): NotificationCapabilitySnapshot => {
      const msg = extractErrorMessage(err)
      console.info(
        '[notifier] 桌面端原生通知探活未命中（可能为旧版客户端外壳），已降级为仅提示音:',
        msg,
      )
      cachedDesktopCapability = {
        isDesktop: true,
        mode: 'desktop-legacy-shell',
        permission: 'unsupported',
        message: msg,
      }
      hasCompletedDesktopProbe = true
      return cachedDesktopCapability
    })
    .finally(() => {
      if (desktopProbePromise === probe) {
        desktopProbePromise = null
      }
    })

  desktopProbePromise = probe
  return probe
}

// 桌面端启动时后台静默探活，提前完成 HKCU AUMID 自注册与新旧外壳判定
if (isTauriDesktop()) {
  void probeDesktopCapability(false)
}

function clampVolumeUnit(volumePercent: number): number {
  if (!Number.isFinite(volumePercent)) return 0.7
  return Math.min(1, Math.max(0, volumePercent / 100))
}

function isAutoplayBlockedError(err: unknown): boolean {
  if (!err) return false
  if (err instanceof DOMException && err.name === 'NotAllowedError') {
    return true
  }
  if (err instanceof Error) {
    return (
      err.name === 'NotAllowedError' ||
      /notallowed|user gesture|interact/i.test(err.message)
    )
  }
  return false
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
    return sharedAudioContext
  }

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext

  if (!AudioCtx) {
    return null
  }

  try {
    sharedAudioContext = new AudioCtx()
    return sharedAudioContext
  } catch {
    return null
  }
}

interface SynthNoteSpec {
  freqHz: number
  startOffsetSec: number
  attackSec: number
  durationSec: number
  peakGain: number
  type: OscillatorType
}

function scheduleSynthNotes(
  ctx: AudioContext,
  notes: readonly SynthNoteSpec[],
  volumeUnit: number,
): void {
  const baseTime = ctx.currentTime + 0.005

  notes.forEach((note) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    osc.type = note.type
    osc.frequency.setValueAtTime(note.freqHz, baseTime + note.startOffsetSec)

    const noteStart = baseTime + note.startOffsetSec
    const attackEnd = noteStart + note.attackSec
    const noteEnd = noteStart + note.durationSec
    const targetPeak = Math.max(0.0002, note.peakGain * volumeUnit)

    gain.gain.setValueAtTime(0.0001, noteStart)
    gain.gain.linearRampToValueAtTime(targetPeak, attackEnd)
    gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd)

    osc.connect(gain)
    gain.connect(ctx.destination)

    osc.onended = () => {
      try {
        osc.disconnect()
        gain.disconnect()
      } catch {
        // 忽略
      }
    }

    osc.start(noteStart)
    osc.stop(noteEnd + 0.01)
  })
}

async function playBuiltinSynthSound(
  preset: Exclude<SoundPresetId, 'custom'>,
  volumeUnit: number,
): Promise<SoundPlayResult> {
  const ctx = getOrCreateAudioContext()
  if (!ctx) {
    return { played: false, reason: 'unsupported' }
  }

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }
    if (ctx.state !== 'running') {
      return { played: false, reason: 'autoplay-blocked' }
    }

    if (preset === 'chime') {
      // 清脆叮咚：C6 -> G6 明亮泛音
      scheduleSynthNotes(
        ctx,
        [
          {
            freqHz: 1046.5,
            startOffsetSec: 0,
            attackSec: 0.008,
            durationSec: 0.17,
            peakGain: 0.28,
            type: 'sine',
          },
          {
            freqHz: 1567.98,
            startOffsetSec: 0.105,
            attackSec: 0.008,
            durationSec: 0.25,
            peakGain: 0.3,
            type: 'sine',
          },
          {
            freqHz: 783.99,
            startOffsetSec: 0.105,
            attackSec: 0.01,
            durationSec: 0.22,
            peakGain: 0.08,
            type: 'triangle',
          },
        ],
        volumeUnit,
      )
    } else if (preset === 'pulse') {
      // 双音脉冲：A5 -> C#6 干脆科技感双脉冲
      scheduleSynthNotes(
        ctx,
        [
          {
            freqHz: 880,
            startOffsetSec: 0,
            attackSec: 0.006,
            durationSec: 0.08,
            peakGain: 0.26,
            type: 'sine',
          },
          {
            freqHz: 1760,
            startOffsetSec: 0,
            attackSec: 0.006,
            durationSec: 0.065,
            peakGain: 0.07,
            type: 'triangle',
          },
          {
            freqHz: 1108.73,
            startOffsetSec: 0.095,
            attackSec: 0.006,
            durationSec: 0.13,
            peakGain: 0.28,
            type: 'sine',
          },
        ],
        volumeUnit,
      )
    } else {
      // 柔和提示：E5 -> B5 温润渐起柔和双音
      scheduleSynthNotes(
        ctx,
        [
          {
            freqHz: 659.25,
            startOffsetSec: 0,
            attackSec: 0.022,
            durationSec: 0.24,
            peakGain: 0.22,
            type: 'sine',
          },
          {
            freqHz: 987.77,
            startOffsetSec: 0.125,
            attackSec: 0.024,
            durationSec: 0.3,
            peakGain: 0.22,
            type: 'sine',
          },
        ],
        volumeUnit,
      )
    }

    return { played: true, reason: 'ok' }
  } catch (err) {
    if (isAutoplayBlockedError(err)) {
      console.info(
        '[notifier] 浏览器暂未解锁自动播放，点击页面任意位置后即可恢复提示音。',
      )
      return { played: false, reason: 'autoplay-blocked' }
    }
    console.warn('[notifier] 内置提示音播放异常:', err)
    return { played: false, reason: 'error' }
  }
}

async function playCustomUploadedSound(
  volumeUnit: number,
): Promise<SoundPlayResult> {
  const playableUrl = await getCustomAudioPlayableUrl()
  if (!playableUrl) {
    // 若用户切到了自定义音效但尚未上传或已被清理，自动温和回退至内置清脆叮咚
    const fallback = await playBuiltinSynthSound('chime', volumeUnit)
    return fallback.played
      ? { played: true, reason: 'fallback-to-chime' }
      : fallback
  }

  try {
    const audio = new Audio(playableUrl)
    audio.volume = volumeUnit
    await audio.play()
    return { played: true, reason: 'ok' }
  } catch (err) {
    if (isAutoplayBlockedError(err)) {
      console.info(
        '[notifier] 浏览器拦截了未交互前的自定义提示音自动播放，桌面通知不受影响。',
      )
      return { played: false, reason: 'autoplay-blocked' }
    }
    console.warn('[notifier] 自定义音效播放失败，自动回退内置提示音:', err)
    const fallback = await playBuiltinSynthSound('chime', volumeUnit)
    return fallback.played
      ? { played: true, reason: 'fallback-to-chime' }
      : { played: false, reason: 'error' }
  }
}

export const notifier = {
  /**
   * 供自定义宿主环境注入平台通知适配器
   */
  registerPlatformAdapter(adapter: NotifierPlatformAdapter): void {
    activeAdapter = adapter
    hasCustomAdapter = true
  },

  isDesktopRuntime(): boolean {
    return isTauriDesktop()
  },

  /**
   * 同步获取当前通知能力快照（纯 Web 端即时返回浏览器状态，桌面端返回最近一次探活结果）
   */
  getCapability(): NotificationCapabilitySnapshot {
    if (hasCustomAdapter || !isTauriDesktop()) {
      return getWebCapabilitySnapshot()
    }
    return cachedDesktopCapability
  },

  /**
   * 异步探活并刷新通知能力（桌面端调用 Rust `get_desktop_notification_status`，旧壳安全降级）
   */
  async refreshCapability(
    forceRefresh = false,
  ): Promise<NotificationCapabilitySnapshot> {
    if (hasCustomAdapter || !isTauriDesktop()) {
      return getWebCapabilitySnapshot()
    }
    return probeDesktopCapability(forceRefresh)
  },

  getPermission(): NotifierPermissionState {
    if (hasCustomAdapter || !isTauriDesktop()) {
      return activeAdapter.getPermission()
    }
    return cachedDesktopCapability.permission
  },

  async requestPermission(): Promise<NotifierPermissionState> {
    if (hasCustomAdapter || !isTauriDesktop()) {
      return activeAdapter.requestPermission()
    }
    const capability = await probeDesktopCapability(true)
    return capability.permission
  },

  async sendDesktopNotificationDetailed(
    payload: DesktopNotificationPayload,
  ): Promise<DesktopNotificationSendResult> {
    if (hasCustomAdapter || !isTauriDesktop()) {
      const sent = await activeAdapter.sendDesktopNotification(payload)
      return { sent }
    }

    const capability = await probeDesktopCapability(false)
    if (capability.mode !== 'desktop-native-ready') {
      return { sent: false }
    }

    try {
      await invokeTauriCommand<void>('send_desktop_notification', {
        title: payload.title,
        body: payload.body,
      })
      return { sent: true }
    } catch (err) {
      const errorMsg = extractErrorMessage(err)
      console.warn('[notifier] 桌面端原生通知发送失败，已安全降级:', err)
      return { sent: false, error: errorMsg }
    }
  },

  async sendDesktopNotification(
    payload: DesktopNotificationPayload,
  ): Promise<boolean> {
    const result = await this.sendDesktopNotificationDetailed(payload)
    return result.sent
  },

  async playSound(options: SoundPlayOptions): Promise<SoundPlayResult> {
    const volumeUnit = clampVolumeUnit(options.volume)
    if (options.muted || volumeUnit <= 0) {
      return { played: false, reason: 'muted' }
    }

    if (options.preset === 'custom') {
      return playCustomUploadedSound(volumeUnit)
    }

    return playBuiltinSynthSound(options.preset, volumeUnit)
  },

  /**
   * 统一触发桌面弹窗与提示音（弹窗与播音彼此异常隔离，任一受限绝不拖垮另一方）
   */
  async dispatchAlert(
    payload: DesktopNotificationPayload,
    soundOptions: SoundPlayOptions,
  ): Promise<DispatchAlertResult> {
    const [sendResult, soundResult] = await Promise.all([
      this.sendDesktopNotificationDetailed(payload),
      this.playSound(soundOptions),
    ])
    const capability = this.getCapability()

    return {
      notificationSent: sendResult.sent,
      notificationError: sendResult.error,
      permission: capability.permission,
      capability,
      soundResult,
    }
  },
}
