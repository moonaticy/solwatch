/// <reference types="vite/client" />

/** 由 vite.config.ts 在构建期注入：当运行于 Netlify 构建环境（NETLIFY=true）时为 true */
declare const __SOLWATCH_NETLIFY_DEPLOY__: boolean

/** 由 vite.config.ts 在构建期注入：package.json 中的应用语义版本号（如 0.2.0） */
declare const __SOLWATCH_APP_VERSION__: string

/** 由 vite.config.ts 在构建期注入：当前生产构建指纹，与产物根目录 version.json 中的 buildId 严格一致 */
declare const __SOLWATCH_BUILD_ID__: string
