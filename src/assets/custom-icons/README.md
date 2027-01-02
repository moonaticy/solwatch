# 自定义图标资产目录（`src/assets/custom-icons/`）

将任意自定义图片文件直接放入本目录，并以**下表中的槽位 ID** 命名（不含扩展名），Vite 将在开发与构建阶段自动扫描并热替换全站对应图标（主卡顶栏、收缩极简条、设置抽屉磁贴、碎纸机待命区及对应弹窗），无需修改任何代码。

## 命名与格式规范

- **支持格式**：`.svg` > `.webp` > `.png`（同名文件存在多格式时按此优先级生效）。
- **高质量平滑渲染（默认关闭像素风）**：全站默认采用浏览器高质量平滑插值渲染（`pixelated: false`），不限制整数倍像素缩放。**优先推荐透明底 `.svg`**，或 **`@2x / @3x`（`64×64` / `96×96`）透明底 `.webp` / `.png`**。仅当某资产明确为像素画风格时，可在 `src/components/icons/iconRegistry.ts` 的 `GAME_ICON_OVERRIDES` 中单独开启 `pixelated: true`。
- **双态容器与纵横比保护**：
  - 所有图标槽位均强制 `object-contain`，异形/狭长图标不会拉伸变形；
  - 13 张主卡模块槽位命中自定义图片后，容器自动切换为**中性纯净底**（无有色叠底防串色）并放大图标占比（标准卡 `26px`、窄卡 `22px`、收缩条 `20px`）；
  - 若目录为空或图片加载失败，将零裂图自动回退至内置矢量图标与默认语义微色容器。
- **示例**：放入 `module-open-worlds.svg` 即可同步替换「世界状态」主卡、设置抽屉磁贴与碎纸机待命区图标；放入 `relic-lith.webp` 即可替换古纪遗物图标。

## 全部 32 个标准槽位 ID

| 分类 | 槽位 ID | 对应模块 / 位置 | 默认渲染尺寸（矢量 / 自定义图） |
| :--- | :--- | :--- | :--- |
| **主卡模块（13）** | `module-open-worlds` | 世界状态（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-fissures` | 虚空裂缝（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-area-bounties` | 区域赏金（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-fornax-bounties` | 熔城赏金（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-plain-bounties` | 平原赏金（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-archimedea` | 科研（主卡 / 收缩条 / 磁贴 / 待命区） | `20px` / `26px`（收缩条 `16 / 20px`） |
| | `module-circuit` | 无尽回廊（主卡 / 收缩条 / 磁贴 / 待命区） | `20px` / `26px`（收缩条 `16 / 20px`） |
| | `module-arbitration` | 仲裁（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-incursions` | 钢铁侵袭（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-baro` | 虚空商人 - Baro Ki'Teer（主卡 / 弹窗 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-vendor` | 武器数值轮换（主卡 / 图鉴弹窗 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-archon` | 执刑官猎杀（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| | `module-sortie` | 突击（主卡 / 磁贴 / 待命区） | `20px` / `26px`（窄卡 `18 / 22px`） |
| **遗物（6）** | `relic-lith` | 虚空裂缝列表 · 古纪（Lith） | `20×20` |
| | `relic-meso` | 虚空裂缝列表 · 前纪（Meso） | `20×20` |
| | `relic-neo` | 虚空裂缝列表 · 中纪（Neo） | `20×20` |
| | `relic-axi` | 虚空裂缝列表 · 后纪（Axi） | `20×20` |
| | `relic-requiem` | 虚空裂缝列表 · 安魂（Requiem） | `20×20` |
| | `relic-omnia` | 虚空裂缝列表 · 全能（Omnia） | `20×20` |
| **周常打卡（4）** | `deep-archimedea` | 科研卡片 · 深层科研（标题 & 极简打卡条） | `14–16px` |
| | `temporal-archimedea` | 科研卡片 · 时光科研（标题 & 极简打卡条） | `14–16px` |
| | `circuit-normal` | 无尽回廊 · 普通轨道（标题 & 打卡态） | `14–16px` |
| | `circuit-steel` | 无尽回廊 · 钢铁轨道（标题 & 打卡态） | `14–16px` |
| **赏金子模块（9）** | `bounty-zariman` | 区域赏金 · 扎里曼 | `14px` |
| | `bounty-sanctum` | 区域赏金 · 解剖圣所 | `14px` |
| | `bounty-hex` | 区域赏金 · 1999 | `14px` |
| | `bounty-fornax-casino` | 熔城赏金 · 终绽休息室 | `14px` |
| | `bounty-fornax-docks` | 熔城赏金 · 万生巢 90-BF | `14px` |
| | `bounty-fornax-junkyard` | 熔城赏金 · 长者锈园 | `14px` |
| | `plain-cetus` | 平原赏金 · 夜灵平野 | `14px` |
| | `plain-vallis` | 平原赏金 · 奥布山谷 | `14px` |
| | `plain-deimos` | 平原赏金 · 魔胎之境 | `14px` |
