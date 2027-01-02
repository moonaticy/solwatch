import { useSyncExternalStore } from 'react'
import {
  getDataSourceHealth,
  subscribeDataSourceHealth,
  type DataSourceHealthSnapshot,
} from '../services/api/staticCache'

/**
 * 订阅外部静态数据源轻量健康状态（dict / regions / rewards / oracle）。
 * 正常态均为 idle / ok，仅在上游真正失败或降级时触发细粒度重渲染。
 */
export function useDataSourceHealth(): DataSourceHealthSnapshot {
  return useSyncExternalStore(
    subscribeDataSourceHealth,
    getDataSourceHealth,
    getDataSourceHealth,
  )
}
