import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getBeijingDailyCycleStartMs } from '../utils/time'
import { safeLocalStorage } from './safeStorage'

/**
 * 保留历史持久化键名，确保无缝兼容已有浏览器的钢铁侵袭每日打卡记录（零丢今日勾选）
 */
export const WEEKLY_TODOS_STORAGE_KEY = 'wf-status-hub-weekly-todos-v1'

export interface ArchivedNightwaveChallenge {
  id: string
  tier: 'elite' | 'weekly'
  standing: number
  title: string
  description: string
  expiryMs: number | null
}

const MAX_NIGHTWAVE_ARCHIVE = 24

function sanitizeIncursionCheckedIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const unique = new Set<string>()
  for (const item of raw) {
    if (typeof item === 'string' && item.trim().length > 0) {
      unique.add(item.trim())
    }
  }
  return Array.from(unique)
}

function sanitizeNightwaveArchive(raw: unknown): ArchivedNightwaveChallenge[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: ArchivedNightwaveChallenge[] = []
  for (const item of raw) {
    if (result.length >= MAX_NIGHTWAVE_ARCHIVE) break
    if (!item || typeof item !== 'object') continue
    const rec = item as Partial<ArchivedNightwaveChallenge>
    const id = typeof rec.id === 'string' ? rec.id.trim() : ''
    const title = typeof rec.title === 'string' ? rec.title.trim() : ''
    if (!id || !title || seen.has(id)) continue
    seen.add(id)
    const tier = rec.tier === 'elite' ? 'elite' : 'weekly'
    const standing =
      typeof rec.standing === 'number' && Number.isFinite(rec.standing)
        ? Math.trunc(rec.standing)
        : tier === 'elite'
          ? 7000
          : 4500
    result.push({
      id,
      tier,
      standing,
      title,
      description: typeof rec.description === 'string' ? rec.description : '',
      expiryMs:
        typeof rec.expiryMs === 'number' && Number.isFinite(rec.expiryMs)
          ? rec.expiryMs
          : null,
    })
  }
  return result
}

function sanitizeRecoveredSlotStanding(
  raw: unknown,
): Record<string, 4500 | 7000> {
  const result: Record<string, 4500 | 7000> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === 4500 || v === 7000) {
      result[k] = v
    }
  }
  return result
}

function sanitizeClanThresholds(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  const unique = new Set<number>()
  for (const item of raw) {
    if (typeof item === 'number' && Number.isFinite(item) && item > 0) {
      unique.add(Math.trunc(item))
    }
  }
  return Array.from(unique)
}

interface PersistedTodoSlice {
  incursionDailyCycleStartMs: number
  incursionCheckedIds: string[]
  nightwaveCheckedIds: string[]
  nightwaveCurrentStanding: number
  nightwaveWeeklyArchive: ArchivedNightwaveChallenge[]
  nightwaveRecoveredSlotStanding: Record<string, 4500 | 7000>
  calendar1999CycleKey: string
  calendar1999CheckedIds: string[]
  clanInitiativeWeekCount: number | null
  clanInitiativeCheckedThresholds: number[]
}

export interface TodoStoreState extends PersistedTodoSlice {
  /** 实时校对北京时间每日 08:00 周期，跨日自动清空过期钢铁侵袭勾选记录 */
  syncResetCycles: (nowMs: number) => void
  toggleIncursionChecked: (incursionId: string, nowMs: number) => void
  resetDailyIncursionChecks: (nowMs: number) => void
  toggleNightwaveChecked: (challengeId: string) => void
  pruneNightwaveChecked: (validIds: readonly string[]) => void
  resetNightwaveChecks: () => void
  setNightwaveCurrentStanding: (standing: number) => void
  recordNightwaveWeeklyArchive: (
    items: readonly ArchivedNightwaveChallenge[],
  ) => void
  toggleNightwaveRecoveredSlotStanding: (
    slotId: string,
    defaultStanding: 4500 | 7000,
  ) => void
  toggleCalendar1999Checked: (challengeId: string, cycleKey: string) => void
  resetCalendar1999Checks: (cycleKey: string) => void
  toggleClanInitiativeChecked: (threshold: number, weekCount: number) => void
  resetClanInitiativeChecks: (weekCount: number) => void
}

export const useTodoStore = create<TodoStoreState>()(
  persist(
    (set) => ({
      incursionDailyCycleStartMs: getBeijingDailyCycleStartMs(Date.now()),
      incursionCheckedIds: [],
      nightwaveCheckedIds: [],
      nightwaveCurrentStanding: 0,
      nightwaveWeeklyArchive: [],
      nightwaveRecoveredSlotStanding: {},
      calendar1999CycleKey: '',
      calendar1999CheckedIds: [],
      clanInitiativeWeekCount: null,
      clanInitiativeCheckedThresholds: [],

      syncResetCycles: (nowMs) =>
        set((state) => {
          const expectedDailyStart = getBeijingDailyCycleStartMs(nowMs)
          if (state.incursionDailyCycleStartMs === expectedDailyStart) {
            return state
          }
          return {
            incursionDailyCycleStartMs: expectedDailyStart,
            incursionCheckedIds: [],
          }
        }),

      toggleIncursionChecked: (incursionId, nowMs) =>
        set((state) => {
          const expectedDailyStart = getBeijingDailyCycleStartMs(nowMs)
          const baseIds =
            state.incursionDailyCycleStartMs !== expectedDailyStart
              ? []
              : state.incursionCheckedIds

          const exists = baseIds.includes(incursionId)
          return {
            incursionDailyCycleStartMs: expectedDailyStart,
            incursionCheckedIds: exists
              ? baseIds.filter((id) => id !== incursionId)
              : [...baseIds, incursionId],
          }
        }),

      resetDailyIncursionChecks: (nowMs) =>
        set({
          incursionDailyCycleStartMs: getBeijingDailyCycleStartMs(nowMs),
          incursionCheckedIds: [],
        }),

      toggleNightwaveChecked: (challengeId) =>
        set((state) => {
          const exists = state.nightwaveCheckedIds.includes(challengeId)
          return {
            nightwaveCheckedIds: exists
              ? state.nightwaveCheckedIds.filter((id) => id !== challengeId)
              : [...state.nightwaveCheckedIds, challengeId],
          }
        }),

      pruneNightwaveChecked: (validIds) =>
        set((state) => {
          if (state.nightwaveCheckedIds.length === 0 || validIds.length === 0) {
            return state
          }
          const validSet = new Set(validIds)
          const next = state.nightwaveCheckedIds.filter((id) => validSet.has(id))
          if (next.length === state.nightwaveCheckedIds.length) {
            return state
          }
          return { nightwaveCheckedIds: next }
        }),

      resetNightwaveChecks: () => set({ nightwaveCheckedIds: [] }),

      setNightwaveCurrentStanding: (standing) =>
        set({
          nightwaveCurrentStanding: Number.isFinite(standing)
            ? Math.max(0, Math.min(9_999_999, Math.trunc(standing)))
            : 0,
        }),

      recordNightwaveWeeklyArchive: (items) =>
        set((state) => {
          if (items.length === 0) return state
          const map = new Map<string, ArchivedNightwaveChallenge>()
          for (const existing of state.nightwaveWeeklyArchive) {
            map.set(existing.id, existing)
          }
          let changed = false
          for (const item of items) {
            const prev = map.get(item.id)
            if (
              !prev ||
              prev.title !== item.title ||
              prev.description !== item.description ||
              prev.standing !== item.standing
            ) {
              map.set(item.id, item)
              changed = true
            }
          }
          if (!changed) return state
          const merged = Array.from(map.values())
            .sort((a, b) => (b.expiryMs ?? 0) - (a.expiryMs ?? 0))
            .slice(0, MAX_NIGHTWAVE_ARCHIVE)
          return { nightwaveWeeklyArchive: merged }
        }),

      toggleNightwaveRecoveredSlotStanding: (slotId, defaultStanding) =>
        set((state) => {
          const current =
            state.nightwaveRecoveredSlotStanding[slotId] ?? defaultStanding
          return {
            nightwaveRecoveredSlotStanding: {
              ...state.nightwaveRecoveredSlotStanding,
              [slotId]: current === 7000 ? 4500 : 7000,
            },
          }
        }),

      toggleCalendar1999Checked: (challengeId, cycleKey) =>
        set((state) => {
          const baseIds =
            state.calendar1999CycleKey !== cycleKey
              ? []
              : state.calendar1999CheckedIds
          const exists = baseIds.includes(challengeId)
          return {
            calendar1999CycleKey: cycleKey,
            calendar1999CheckedIds: exists
              ? baseIds.filter((id) => id !== challengeId)
              : [...baseIds, challengeId],
          }
        }),

      resetCalendar1999Checks: (cycleKey) =>
        set({
          calendar1999CycleKey: cycleKey,
          calendar1999CheckedIds: [],
        }),

      toggleClanInitiativeChecked: (threshold, weekCount) =>
        set((state) => {
          const baseThresholds =
            state.clanInitiativeWeekCount !== weekCount
              ? []
              : state.clanInitiativeCheckedThresholds
          const exists = baseThresholds.includes(threshold)
          return {
            clanInitiativeWeekCount: weekCount,
            clanInitiativeCheckedThresholds: exists
              ? baseThresholds.filter((t) => t !== threshold)
              : [...baseThresholds, threshold],
          }
        }),

      resetClanInitiativeChecks: (weekCount) =>
        set({
          clanInitiativeWeekCount: weekCount,
          clanInitiativeCheckedThresholds: [],
        }),
    }),
    {
      name: WEEKLY_TODOS_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state): PersistedTodoSlice => ({
        incursionDailyCycleStartMs: state.incursionDailyCycleStartMs,
        incursionCheckedIds: state.incursionCheckedIds,
        nightwaveCheckedIds: state.nightwaveCheckedIds,
        nightwaveCurrentStanding: state.nightwaveCurrentStanding,
        nightwaveWeeklyArchive: state.nightwaveWeeklyArchive,
        nightwaveRecoveredSlotStanding: state.nightwaveRecoveredSlotStanding,
        calendar1999CycleKey: state.calendar1999CycleKey,
        calendar1999CheckedIds: state.calendar1999CheckedIds,
        clanInitiativeWeekCount: state.clanInitiativeWeekCount,
        clanInitiativeCheckedThresholds: state.clanInitiativeCheckedThresholds,
      }),
      merge: (persistedState, currentState) => {
        const expectedDailyStart = getBeijingDailyCycleStartMs(Date.now())

        const raw =
          persistedState && typeof persistedState === 'object'
            ? (persistedState as Partial<PersistedTodoSlice>)
            : {}

        const storedDailyStart =
          typeof raw.incursionDailyCycleStartMs === 'number' &&
          Number.isFinite(raw.incursionDailyCycleStartMs)
            ? raw.incursionDailyCycleStartMs
            : expectedDailyStart

        const incursionCheckedIds =
          storedDailyStart !== expectedDailyStart
            ? []
            : sanitizeIncursionCheckedIds(raw.incursionCheckedIds)

        const nightwaveCheckedIds = sanitizeIncursionCheckedIds(
          raw.nightwaveCheckedIds,
        )

        const nightwaveCurrentStanding =
          typeof raw.nightwaveCurrentStanding === 'number' &&
          Number.isFinite(raw.nightwaveCurrentStanding)
            ? Math.max(0, Math.min(9_999_999, Math.trunc(raw.nightwaveCurrentStanding)))
            : 0

        return {
          ...currentState,
          incursionDailyCycleStartMs: expectedDailyStart,
          incursionCheckedIds,
          nightwaveCheckedIds,
          nightwaveCurrentStanding,
          nightwaveWeeklyArchive: sanitizeNightwaveArchive(
            raw.nightwaveWeeklyArchive,
          ),
          nightwaveRecoveredSlotStanding: sanitizeRecoveredSlotStanding(
            raw.nightwaveRecoveredSlotStanding,
          ),
          calendar1999CycleKey:
            typeof raw.calendar1999CycleKey === 'string'
              ? raw.calendar1999CycleKey
              : '',
          calendar1999CheckedIds: sanitizeIncursionCheckedIds(
            raw.calendar1999CheckedIds,
          ),
          clanInitiativeWeekCount:
            typeof raw.clanInitiativeWeekCount === 'number' &&
            Number.isFinite(raw.clanInitiativeWeekCount)
              ? Math.trunc(raw.clanInitiativeWeekCount)
              : null,
          clanInitiativeCheckedThresholds: sanitizeClanThresholds(
            raw.clanInitiativeCheckedThresholds,
          ),
        }
      },
    },
  ),
)
