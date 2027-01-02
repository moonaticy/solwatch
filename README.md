# Solwatch - 观星台

轻量、免安装、支持原地热更新的 **Warframe（星际战甲）** Windows 桌面实时状态看板。


![Uploading c3d03a42140343429dbbc37c10920985.png…]()

[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-0078D6?style=flat-square)](#快速开始玩家版)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

<!-- 建好新库后，直接把一张满血界面的截图拖进 GitHub 的 README 编辑器，替换下面这行即可 -->
<!-- ![Solwatch 界面预览](docs/preview.png) -->

---

## 核心特性

* **全量实时状态追踪**：覆盖夜灵平野、奥布山谷、魔胎之境、扎里曼、双衍王境情绪周期，以及虚空裂缝、三大赏金（区域 / 熔城 / 平原）、虚空商人、无尽回廊等核心数据。
* **绿色免安装单文件**：基于 **Tauri v2** 构建，单个便携 `.exe`（约 10–15 MB），双击即开，不写系统注册表，删除即可彻底清理。
* **原生直连与 403 自动容错**：底层通过 Rust 原生网络层直连官方数据源，彻底告别浏览器 CORS 跨域与云机房 IP 403 拦截；开启代理时若遇官方 403 会自动尝试无代理直连，设置底部亦提供「直连官方源」手动开关。
* **「壳肉分离」原地轻量热更**：日常界面调整、词表补全与功能迭代仅需后台静默下载几百 KB 前端包（内置 SHA-256 完整性校验与防白屏自动回滚），顶栏下方出现提示后点击刷新即刻生效，无需反复重下 `.exe`。
* **简洁 Bento 网格与自定义**：支持卡片自由拖拽排版、浅色 / 深色模式与多套自定义主题配色，内置细粒度任务筛选与提醒规则。

---

## 快速开始（玩家版）

1. 前往 [**Releases 页面**](https://github.com/moonaticy/solwatch/releases/latest) 下载最新的 `Solwatch.exe`。
2. 建议将其放进一个单独的文件夹（程序会在同级目录自动生成 `solwatch-data/` 存放热更新缓存），双击直接打开即可。

### 常见问题说明

* **首次运行弹出「Windows 已保护你的电脑」**：由于个人开源项目未购买商业代码签名证书，首次启动会触发 Windows SmartScreen 提示，点击 **「更多信息」→「仍要运行」** 即可。后续日常前端热更新不会再次触发该弹窗。
* **部分平原或赏金卡片加载不出**：如果你同时开着代理/VPN，部分节点 IP 可能被官方接口拦截。打开右上角 **「设置」** 滚到最底部，切换 **「直连官方源」** 开关即可。
* **Windows 10 精简版无法启动**：软件依赖系统自带的 WebView2 组件（Win11 与常规更新的 Win10 均已预装）。若极少数精简版/LTSC 系统提示缺失，安装微软官方免费的 [WebView2 运行时](https://developer.microsoft.com/zh-cn/microsoft-edge/webview2/) 即可。

---

## 本地开发与构建（开发者版）

### 环境要求

* **Node.js** 20+
* **Rust** 稳定版工具链（Windows 请使用 `msvc` 工具链）
* **Visual Studio Build Tools**（勾选「使用 C++ 的桌面开发」）

### 常用命令

```bash
# 1. 安装前端依赖
npm install

# 2. 启动桌面端开发模式（带热重载）
npm run tauri:dev

# 3. 编译绿色免安装单文件 .exe（产物位于 src-tauri/target/release/solwatch.exe）
npm run tauri:build:portable

# 4. 仅构建纯 Web 静态产物
npm run build
```

### 自动化发版说明

* **前端热更新**：推送代码至 `main` 分支后，GitHub Actions 自动构建并发布 `updates/bundle.zip` 与 `updates/manifest.json`，客户端启动时自动检测并提示刷新。
* **客户端外壳发版**：仅在修改 `src-tauri/` 底层代码或窗口配置时需要更新外壳。更新版本号后推送 `v*` 标签（如 `git tag v0.2.0 && git push origin v0.2.0`），云端将自动编译新版 `Solwatch.exe` 发布至 Releases 并同步更新清单。

---

## 免责声明与开源协议

* 本项目为非官方粉丝开源工具，与 **Digital Extremes** 及 **Warframe** 官方无任何隶属或合作关系。游戏中涉及的名称、数据与素材版权均归 Digital Extremes 所有。
* 感谢 Warframe 开源社区提供的数据解析参考与备用镜像支持。
* 本项目基于 [**MIT License**](LICENSE) 开源。
