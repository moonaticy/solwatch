import { useCallback, useEffect, useState } from 'react'
import {
  subscribeExportRegionsLoaded,
  subscribeZhDictLoaded,
} from '../services/api/staticCache'
import {
  EMPTY_STAR_CHART_INDEX,
  loadStarChartIndexCached,
  type StarChartIndex,
} from '../services/starChartIndex'

export interface UseStarChartIndexResult {
  starChart: StarChartIndex
  isLoading: boolean
  error: string | null
  reload: () => void
}

/**
 * 订阅已缓存的星图“星球 → 节点”二级索引
 * 底层直接复用 staticCache.ts 中的单例 Promise，不会发起任何多余网络请求。
 * 若首次构建时 zh.json 简中词典尚未就绪，会在词典到达后自动响应式重建更新中文名称。
 */
export function useStarChartIndex(retrySignal?: unknown): UseStarChartIndexResult {
  const [starChart, setStarChart] = useState<StarChartIndex>(EMPTY_STAR_CHART_INDEX)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (forceReloadRegions = false) => {
    setIsLoading(true)
    setError(null)
    try {
      const built = await loadStarChartIndexCached(forceReloadRegions)
      setStarChart(built)
    } catch (err) {
      setError(err instanceof Error ? err.message : '星图节点索引加载失败')
    } finally {
      setIsLoading(false)
    }
  }, [])

  // 初始加载，或在尚未融合 zh.json 简中词典时随 retrySignal 自动补拉重建
  useEffect(() => {
    if (starChart.totalNodes > 0 && starChart.hasZhDict) return
    void load(false)
  }, [load, retrySignal, starChart.totalNodes, starChart.hasZhDict])

  // 监听 ExportRegions.json 与 zh.json 加载完成广播，就绪后立刻响应式重建星图索引
  useEffect(() => {
    const unsubDict = subscribeZhDictLoaded(() => {
      void load(false)
    })
    const unsubRegions = subscribeExportRegionsLoaded(() => {
      void load(false)
    })
    return () => {
      unsubDict()
      unsubRegions()
    }
  }, [load])

  return {
    starChart,
    isLoading: isLoading && starChart.totalNodes === 0,
    error: starChart.totalNodes > 0 ? null : error,
    reload: () => void load(true),
  }
}
