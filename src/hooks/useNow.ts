import { useEffect, useState } from 'react'

/**
 * 全局共享的本地每秒时钟钩子（默认 1000ms 跳动一次）
 * 统一驱动顶部北京时间与全部卡片倒计时，避免每个子项各自创建定时器产生漂移。
 */
export function useNow(intervalMs = 1000): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  useEffect(() => {
    setNowMs(Date.now())
    const timer = window.setInterval(() => {
      setNowMs(Date.now())
    }, intervalMs)

    return () => {
      window.clearInterval(timer)
    }
  }, [intervalMs])

  return nowMs
}
