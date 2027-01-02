import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import packageJson from './package.json'

function getBeijingTimestampInfo(date = new Date()): {
  compact: string
  iso: string
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  )
  const hour = parts.hour === '24' ? '00' : parts.hour
  return {
    compact: `${parts.year}${parts.month}${parts.day}${hour}${parts.minute}${parts.second}`,
    iso: `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}:${parts.second}+08:00`,
  }
}

function createShortBuildToken(
  env?: Record<string, string | undefined>,
): string {
  const commitSha = (env?.GITHUB_SHA || env?.COMMIT_REF || '').trim()
  if (commitSha.length >= 7) {
    return commitSha.slice(0, 7)
  }
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 7)
  }
  return Math.random().toString(36).slice(2, 9)
}

const apiProxy: Record<string, string | ProxyOptions> = {
  '/api/warframe-cdn': {
    target: 'https://api.warframe.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/warframe-cdn/, ''),
  },
  '/api/browse-wf': {
    target: 'https://browse.wf',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/browse-wf/, ''),
  },
  '/api/oracle': {
    target: 'https://oracle.browse.wf',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/oracle/, ''),
  },
  '/api/vendor-rotation': {
    target: 'https://1499501762.github.io/warframe-vendor-rotation-public/api/vendor',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/vendor-rotation/, ''),
  },
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, '.', '')
  const processEnv = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process?.env
  const isTauriBuild = Boolean(processEnv?.TAURI_ENV_PLATFORM)
  const isNetlifyDeploy =
    !isTauriBuild && (processEnv?.NETLIFY === 'true' || env.NETLIFY === 'true')
  const basePath = isTauriBuild
    ? '/'
    : command === 'build'
      ? env.VITE_BASE_PATH || (isNetlifyDeploy ? '/' : '/solwatch/')
      : '/'

  const buildTime = getBeijingTimestampInfo()
  const appVersion =
    packageJson.version || processEnv?.npm_package_version || '0.1.0'
  const buildId =
    command === 'build'
      ? `${appVersion}-${buildTime.compact}-${createShortBuildToken(processEnv)}`
      : 'dev'

  const versionManifestPlugin: Plugin = {
    name: 'solwatch-version-manifest',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ buildId, builtAt: buildTime.iso }, null, 2)}\n`,
      })
    },
  }

  return {
  base: basePath,
  clearScreen: false,
  define: {
    __SOLWATCH_NETLIFY_DEPLOY__: JSON.stringify(isNetlifyDeploy),
    __SOLWATCH_BUILD_ID__: JSON.stringify(buildId),
  },
  plugins: [react(), tailwindcss(), versionManifestPlugin],
  server: {
    port: 5173,
    strictPort: true,
    proxy: apiProxy,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
  preview: {
    proxy: apiProxy,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normId = id.replace(/\\/g, '/')
          if (normId.includes('/node_modules/')) {
            if (
              normId.includes('/node_modules/react/') ||
              normId.includes('/node_modules/react-dom/') ||
              normId.includes('/node_modules/scheduler/') ||
              normId.includes('/node_modules/zustand/')
            ) {
              return 'vendor-react'
            }
            if (
              normId.includes('/node_modules/motion/') ||
              normId.includes('/node_modules/motion-dom/') ||
              normId.includes('/node_modules/motion-utils/') ||
              normId.includes('/node_modules/framer-motion/')
            ) {
              return 'vendor-motion'
            }
            if (
              normId.includes('/node_modules/react-grid-layout/') ||
              normId.includes('/node_modules/react-draggable/') ||
              normId.includes('/node_modules/react-resizable/') ||
              normId.includes('/node_modules/clsx/') ||
              normId.includes('/node_modules/fast-equals/')
            ) {
              return 'vendor-grid'
            }
            if (normId.includes('/node_modules/lucide-react/')) {
              return 'vendor-icons'
            }
            if (normId.includes('/node_modules/@tauri-apps/')) {
              return 'vendor-tauri'
            }
            return 'vendor-misc'
          }

          // 稳定静态游戏词表、翻译目录与静态词典缓存独立成块（零反向依赖业务组件），利于浏览器长期缓存
          if (
            normId.includes('/src/i18n/') ||
            normId.includes('/src/data/') ||
            normId.includes('/src/constants/missionTypeOrder.ts') ||
            normId.includes('/src/services/api/endpoints.ts') ||
            normId.includes('/src/services/api/staticCache.ts') ||
            normId.includes('/src/utils/time.ts') ||
            normId.includes('/src/utils/weeklyReset.ts')
          ) {
            return 'game-data'
          }

          // 纯函数数据解析、星图索引、本地赏金推算、提醒引擎与低频商店接口层独立成块
          if (
            normId.includes('/src/services/parsers/') ||
            normId.includes('/src/services/api/vendorRotationApi.ts') ||
            normId.includes('/src/services/starChartIndex.ts') ||
            normId.includes('/src/services/bountyChallengeOptions.ts') ||
            normId.includes('/src/services/alertEngine.ts') ||
            normId.includes('/src/utils/bountyCycleResolver.ts')
          ) {
            return 'data-parsers'
          }

          // 布局状态、历史无损迁移链与多主题派生引擎独立成块，保持主入口包稳定 < 450 kB
          if (
            normId.includes('/src/store/') ||
            normId.includes('/src/theme/palettes.ts')
          ) {
            return 'app-store'
          }
        },
      },
    },
  },
  }
})
