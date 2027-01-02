# Moonrona Phase 2 & 2.5 完整开发与视觉调优交接文档

> **项目路径**：`G:\Agent\Gemini\warframe\Moonrona`  
> **覆盖范围**：Phase 2（5 个核心模块接入与双页布局）+ Phase 2.5（多轮视觉打磨、窄卡/半宽重排与 Bug 修复）  
> **基线约束**：未修改 `src-tauri/`；未删除 `scripts/sync-drive.mjs`；未执行 `git push`；保持 `localStorage` 主键 `wf-status-hub-layout-v1` 与 `wf-status-hub-weekly-todos-v1` 向下无损兼容。

---

## 一、Git 提交与当前工作区状态

### 已完成的本地提交（未 push）
1. `03d9874` — `feat(phase2): add alerts, invasions, syndicates, nightwave, and steel path shop cards`
   - 接入 5 张新主卡、快照白名单、`ExportNightwave.json` 缓存、奖励兜底词表、`LAYOUT_SCHEMA_VERSION: 33 → 34` 增量迁移与全站组件联动。
2. `a73d077` — `chore(phase2.5): refine syndicates 3x2 filter and rename steel path exchange with weekly caps`
   - 集团筛选改 3×2 左三/右三、条目补派系标签；钢铁商店更名并补全每周限购项。

### 当前工作区未提交改动（已通过 `npm run typecheck` 与 `npm run build`）
以下 12 个文件包含本轮后续多轮交互与视觉精修，**暂留工作区待人工终验后统一 `git commit`**：
- `src/components/cards/ArchonHuntCard.tsx`
- `src/components/cards/CircuitCard.tsx`
- `src/components/cards/NightwaveCard.tsx`
- `src/components/cards/SteelPathShopCard.tsx`
- `src/components/cards/SyndicatesCard.tsx`
- `src/components/cards/VendorWeaponsCard.tsx`
- `src/components/layout/DashboardGrid.tsx`
- `src/services/parsers/archonHuntParser.ts`
- `src/services/parsers/nightwaveParser.ts`
- `src/store/defaultLayouts.ts`
- `src/store/layoutMigrations.ts`
- `src/store/useTodoStore.ts`

---

## 二、数据层、静态词表与离线快照

1. **快照白名单扩展**（`src/services/api/worldStateApi.ts`）
   - `compactWorldStateForSnapshot()` 已放行：`Alerts`、未完成 `Invasions`、`ProjectPct`、六大基础集团 `SyndicateMissions`（保留 `Nodes[]`）、`SeasonInfo`；
   - 已提前放行 `KnownCalendarSeasons` 与 `WeeklyVaultBonusRewards` 为 **Phase 3** 铺路。
2. **`ExportNightwave.json` 静态缓存**（`src/services/api/endpoints.ts`、`src/services/api/staticCache.ts`）
   - 沿用 7 天 `localStorage` 持久化 + 内存单例模式（key：`wf-status-hub-export-nightwave-v1`），提供 `getStoredExportNightwave` / `getExportNightwaveCached` / `subscribeExportNightwaveLoaded`。
3. **警报/入侵奖励兜底词表**（`src/data/invasionRewardFallbacks.ts`）
   - 优先复用 `useDashboardData.ts` 中的 `browse.wf` 动态物品解析缓存与 `dict.zh.json`，对高频入侵与警报奖励（费德隆、爆燃喷射器、突变原聚合物、奥罗金反应堆/催化剂、Forma、特殊功能槽连接器、亡魂/破坏者武器部件等）提供兜底简中与高价值语义高亮判定，严禁界面漏出 `/Lotus/...`。
4. **纯静态 Web 环境降级口径**
   - `alerts` 与 `steelPath` 纯 Web 满血可用；
   - `invasions`、`syndicates`、`nightwave` 在纯静态 Web 降级至 `oracle.browse.wf/worldState.min.json` 缺失对应字段时，统一渲染克制哑光引导空态（`当前纯网页环境暂不支持该实时源，使用桌面端可获取完整数据`），绝无红框报错或崩溃。

---

## 三、双页布局（`v34`）与无损迁移

- **`LAYOUT_SCHEMA_VERSION = 34`**（`src/store/defaultLayouts.ts`），保持 `localStorage` 主键 `wf-status-hub-layout-v1` 不变。
- **实时信息页默认 12 列排布**：
  - 行 1–4：维持 Phase 1 不变（世界状态 + 虚空裂缝、区域赏金、熔城赏金、平原赏金）
  - **行 5**：`仲裁 (x=0, w=3)` + **`警报 (x=3, w=3)`** + **`入侵 (x=6, w=6)`**
- **长期信息页默认 12 列排布（经多轮视觉联调最终定型）**：
  - 行 1：`科研 (w=12)`
  - 行 2：`无尽回廊 (w=6)` + `武器兑换 (w=6)`
  - **行 3**：`执刑官猎杀 (x=0, w=3)` + `钢铁侵袭 (x=3, w=3)` + `突击 (x=6, w=3)` + **`钢铁精华兑换 (x=9, w=3)`**
  - **行 4**：**`午夜电波任务 (x=0, w=6)`** + **`集团任务 (x=6, w=6)`**
  - **行 5**：`虚空商人 (x=0, w=12)`
- **无损迁移**（`src/store/layoutMigrations.ts`）：
  - `migrateLayoutsV33ToV34` 仅检测原始存档缺失的 5 张新卡并按双页独立安全坐标注入，100% 保留老用户对既有 13 张卡片的自定义排版；通过 `resolvePerPageAntiOverlapOrder` 分页消解重叠。
  - `sourceVersion <= 32` 经 `v32 → v33` 直接构建最新双页坐标，`sourceVersion === 33` 执行 `v33 → v34`，杜绝二次下推。
- **全站组件联动**：已完整接入 `DashboardGrid`、`DashboardTocSidebar`、`ShredderDock`、`SettingsDrawer`、`iconRegistry` / `PlaceholderIcons` / `cardTileIcons`（5 个新主卡 1.75px 轻 Duotone 矢量图标）与 `backupTransfer.ts`（同步备份/导入 `watchedSyndicates`）。

---

## 四、各卡片最终实现与关键修复清单

### 1. 警报（`AlertsCard.tsx` / `alertsParser.ts`）
- 展示活跃任务说明（`descText` 汉化）、任务类型、Archwing/噩梦标、星球/节点、敌人等级、奖励芯片 + 星币与剩余倒计时；无活跃警报时紧凑空态。

### 2. 入侵（`InvasionsCard.tsx` / `invasionsParser.ts`）
- 过滤 `Completed !== true`；正确区分双阵营拉锯（`((Count + Goal) / (2 * Goal)) * 100`）与 Infested 爆发单边清除进度（`(-Count / Goal) * 100`）；高价值奖励置顶高亮；顶栏极简徽标展示 `ProjectPct`（巨人战舰 / 利刃豺狼）。

### 3. 执刑官猎杀（`ArchonHuntCard.tsx` / `archonHuntParser.ts`）
- 新增固定 3 周轮换推算 `getNextArchonBoss()`（欺谋狼主深红 → 混沌蛇主琥珀 → 诡文枭主蔚蓝）。
- 卡片底部新增与顶部本周 Boss 栏完全同款的 **下周 Boss 栏**，两者均调整为 **源力石在上、Boss 名在下**，右侧对齐 `打卡` / `下周`，自然补平同行四卡高度。
- **已修复抖动 Bug**：加入第 3 子块后外层间距由 1 个变为 2 个，原 `useShortCardBalance` 的 `chromeDeltaPx` 分配公式导致总增高超额引发 60fps 自锁振荡；现按 4 等分严格收敛（`2×pad + 2×gap <= chromeDeltaPx`），彻底根治。

### 4. 钢铁精华兑换（`SteelPathShopCard.tsx` / `steelPathShopParser.ts` / `DashboardGrid.tsx`）
- 纯本地确定性算法（`STEEL_PATH_ANCHOR_UTC_SEC = 1605484800`，`STEEL_PATH_ROTATION_OFFSET = 0`，8 周固定序列）。
- 标题定为 `钢铁精华兑换`（设置抽屉与目录保留 `钢铁精华兑换（Teshin）`），`quarter` 窄卡顶栏倒计时缩写为 `X天HH时`，彻底解决标题截断。
- 内部三段结构：
  1. **每周轮换**（独立小标题 + 旁侧 **`周历`** 切换按钮 + 单行打卡条）；
  2. **每周限购**（裂罅破解器 `20精华·限1`、10,000 赤毒 `15精华·限25`、遗物组合包 `15精华·限25`，复用 `useWeeklyCheck({ namespace: 'steelPath' })` 每周一 `08:00` 自动重置，已修复 `.wf-elastic-strike` 导致的文字粘连）；
  3. **常驻商品**（主要/次要武器赋能槽连接器 `15`、架式 Forma 蓝图 `10`、三轨幻纹 `3`、颅骨幻纹 `85`、禁卫护甲蓝图 4 件 `85`）。
- 已接入 `DashboardGrid` 的 `isLongListCard` 同行锚定滚动集合：在行 3 严格贴合左侧三卡高度并启用平滑滚动与 24px 边缘渐隐，绝不撑高整行。

### 5. 午夜电波任务（`NightwaveCard.tsx` / `nightwaveParser.ts` / `useTodoStore.ts`）
- **已修复描述数字丢失 Bug**：此前 `sanitizeGameMarkup` 先于 `|COUNT|` 替换执行导致数量被清空，现已调整为先代入 `meta.required` 再清洗标记。
- **最终排版**：去除外层三组灰框，统一 `grid-cols-2` 平铺；`精英每周` 简称为 `精英`，语义档位标（`精英` / `每周` / `每日`）前置任务名左侧；每日倒计时收口在右上角与 `+1,000` 同行。
- **保留行动（追赶机制）**：
  - 本地 `useTodoStore` 新增 `nightwaveWeeklyArchive` 自动归档本周见过的每周/精英行动，换周后过期未完成项自动转入「保留」列表；
  - 列表尾部固定补齐 **4 项保留行动**（2 行 × 2 列，精确填补与右侧 3 集团约 136px 的高度差），占位保留槽位支持点击右侧分值切换 `+4,500 / +7,000`；
  - 左上角绿色 **`保留`** 徽标挂载原生 Top Layer `FloatingTooltip`，悬停即时显示：`本周的每周行动与每周精英行动低于3个时，就可以挑战已保留的行动。`
- **底部积分计算器**：贴底展示 `当前积分（可输入并持久化） + 本周积分（勾选活跃/保留任务实时累加） = 总积分（满 10,000 自动标注 +N 级）` 及一键清空。

### 6. 集团任务（`SyndicatesCard.tsx` / `syndicatesParser.ts`）
- 关注集团 `watchedSyndicates` 持久化于 `useLayoutStore` 并接入 `backupTransfer.ts`。
- 筛选胶囊自适应：半宽/宽卡（`w ≥ 6`）采用 `grid-cols-6` 单行展示全部 6 集团（无勾选图标、选中态仅切底色与字色，全选 6 个也绝不换行溢出）；自定义缩窄至 1/4 或 1/3 宽（`w ≤ 5`）自动恢复 `grid-cols-3` 两行左三/右三排布。
- 内容区在半宽/宽卡采用「两模块两列 + 奇数末项通栏两列」排布；每个任务节点收口为单行两端对齐（左：加粗任务类型 + 派系微标，右：星球 · 节点名）。

### 7. 无尽回廊 & 武器兑换左下角总计栏（`CircuitCard.tsx` / `VendorWeaponsCard.tsx`）
- **无尽回廊**：左下角保持上下双行排布，文案保持 **`普通战甲`** / **`钢铁灵化`**，字号提升至 `.wf-title-item`（`15px / 700`）+ `16px / 700` 计数，与钢铁侵袭任务名视觉权重一致。
- **武器兑换**：左下角改为左右并排（`grid-cols-2`），`信条` / `终幕` 同步提升至 `.wf-title-item`（`15px / 700`）+ `16px / 700` 计数。

---

## 五、后续交接与 Phase 3 建议

1. **发版前收尾**：确认当前未提交的 12 个精修文件预览满意后，执行一次本地 `git commit`（如 `feat(phase2.5): polish archon, steel path, nightwave calculator, syndicates and progress bars`），按需再推送。
2. **Phase 3 衔接准备**：
   - `KnownCalendarSeasons`（1999 日历）与 `WeeklyVaultBonusRewards`（氏族每周倡议）已在 `worldStateApi.ts` 快照白名单放行；
   - 长期信息页行 5（`voidTrader` 上方）可灵活排布 Phase 3 新卡（如 1999 日历 + 氏族每周倡议，升级 `LAYOUT_SCHEMA_VERSION` 至 `35` 并沿用 `resolvePerPageAntiOverlapOrder` 分页注入）；
   - 1999 日历待办与实时信息页 `areaBounties`（1999 赏金子栏）联动时，建议在 `useLayoutStore` 增加瞬态 `focusCard(cardId)` 跳转能力（自动切至 `realtime` 页并滚动定位高亮）。
