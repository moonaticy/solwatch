import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { getBeijingDailyCycleStartMs } from '../utils/time'
import { safeLocalStorage } from './safeStorage'

/**
 * 保留历史持久化键名，确保无缝兼容已有浏览器的钢铁侵袭每日打卡记录（零丢今日勾选）
 */
export const WEEKLY_TODOS_STORAGE_KEY = 'wf-status-hub-weekly-todos-v1'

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

interface PersistedTodoSlice {
  incursionDailyCycleStartMs: number
  incursionCheckedIds: string[]
  nightwaveCheckedIds: string[]
}

export interface TodoStoreState extends PersistedTodoSlice {
  /** 实时校对北京时间每日 08:00 周期，跨日自动清空过期钢铁侵袭勾选记录 */
  syncResetCycles: (nowMs: number) => void
  toggleIncursionChecked: (incursionId: string, nowMs: number) => void
  resetDailyIncursionChecks: (nowMs: number) => void
  toggleNightwaveChecked: (challengeId: string) => void
  pruneNightwaveChecked: (activeIds: readonly string[]) => void
  resetNightwaveChecks: () => void
}

export const useTodoStore = create<TodoStoreState>()(
  persist(
    (set) => ({
      incursionDailyCycleStartMs: getBeijingDailyCycleStartMs(Date.now()),
      incursionCheckedIds: [],
      nightwaveCheckedIds: [],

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

      pruneNightwaveChecked: (activeIds) =>
        set((state) => {
          if (state.nightwaveCheckedIds.length === 0 || activeIds.length === 0) {
            return state
          }
          const activeSet = new Set(activeIds)
          const next = state.nightwaveCheckedIds.filter((id) => activeSet.has(id))
          if (next.length === state.nightwaveCheckedIds.length) {
            return state
          }
          return { nightwaveCheckedIds: next }
        }),

      resetNightwaveChecks: () => set({ nightwaveCheckedIds: [] }),
    }),
    {
      name: WEEKLY_TODOS_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state): PersistedTodoSlice => ({
        incursionDailyCycleStartMs: state.incursionDailyCycleStartMs,
        incursionCheckedIds: state.incursionCheckedIds,
        nightwaveCheckedIds: state.nightwaveCheckedIds,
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

        return {
          ...currentState,
          incursionDailyCycleStartMs: expectedDailyStart,
          incursionCheckedIds,
          nightwaveCheckedIds,
        }
      },
    },
  ),
)
