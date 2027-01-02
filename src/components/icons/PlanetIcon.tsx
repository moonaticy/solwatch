export interface PlanetIconProps {
  /** 星球或特殊星域名称（如「地球」「土星比邻星」「双衍悖论」「虚空」等） */
  name: string
  className?: string
}

/**
 * 星球与特殊星域图标占位槽位。
 * 当前阶段暂时隐藏全部默认占位 SVG（待后续统一重绘或接入自定义图标资源），
 * 保留组件签名与调用点以便平滑恢复。
 */
export function PlanetIcon(_props: PlanetIconProps) {
  return null
}
