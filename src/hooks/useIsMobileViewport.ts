import { useEffect, useState } from 'react'
import { MOBILE_FLOW_BREAKPOINT_PX } from '../store/defaultLayouts'

/**
 * 监听视口宽度是否窄于 768px（手机竖屏单列防误触阈值）
 */
export function useIsMobileViewport(): boolean {
  const query = `(min-width: ${MOBILE_FLOW_BREAKPOINT_PX}px)`

  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return !window.matchMedia(query).matches
  })

  useEffect(() => {
    const mql = window.matchMedia(query)
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobile(!event.matches)
    }

    setIsMobile(!mql.matches)
    mql.addEventListener('change', handleChange)
    return () => {
      mql.removeEventListener('change', handleChange)
    }
  }, [query])

  return isMobile
}
