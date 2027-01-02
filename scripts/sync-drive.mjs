import fs from 'node:fs'
import path from 'node:path'

// 云端目标目录（通过本机环境变量 SOLWATCH_DRIVE_SYNC_DIR 配置，未配置时静默跳过）
const TARGET_DIR = (process.env.SOLWATCH_DRIVE_SYNC_DIR || '').trim()

// 常驻同步文件清单（本地源文件 -> 云端目标文件名）
const STATIC_SYNC_FILES = [
  {
    source: path.resolve('docs/GEMINI_SYNC.md'),
    label: 'docs/GEMINI_SYNC.md',
    targetFilename: 'Moonrona_SYNC.md',
  },
  {
    source: path.resolve('DESIGN.md'),
    label: 'DESIGN.md',
    targetFilename: 'Moonrona_DESIGN.md',
  },
]

const SNAP_TARGET_FILENAME = 'Moonrona_SNAP.md'

const EXT_TO_LANG = {
  '.ts': 'ts',
  '.tsx': 'tsx',
  '.js': 'js',
  '.mjs': 'js',
  '.cjs': 'js',
  '.jsx': 'jsx',
  '.css': 'css',
  '.json': 'json',
  '.html': 'html',
  '.md': 'markdown',
  '.yml': 'yaml',
  '.yaml': 'yaml',
  '.sh': 'bash',
  '.ps1': 'powershell',
}

function getBeijingTime() {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date())
}

function syncStaticFile({ source, label, targetFilename }) {
  // 源文件不存在时静默跳过，绝不阻断构建或提交
  if (!fs.existsSync(source)) {
    console.log(`[sync-drive] 未找到 ${label}，已跳过 ${targetFilename} 同步。`)
    return
  }

  const targetFile = path.join(TARGET_DIR, targetFilename)
  const nextBuf = fs.readFileSync(source)

  // 内容完全一致时跳过覆盖，避免触发不必要的云端重复上传
  if (fs.existsSync(targetFile)) {
    const prevBuf = fs.readFileSync(targetFile)
    if (Buffer.compare(nextBuf, prevBuf) === 0) {
      console.log(`[sync-drive] ${targetFilename} 无变化，无需重复上传。`)
      return
    }
  }

  fs.writeFileSync(targetFile, nextBuf)
  console.log(
    `[sync-drive] 已同步 ${label} -> ${targetFile}（北京时间 ${getBeijingTime()}）`,
  )
}

function chooseFence(content) {
  const matches = content.match(/`+/g)
  const maxRun = matches ? Math.max(...matches.map((m) => m.length)) : 0
  return '`'.repeat(Math.max(3, maxRun + 1))
}

function buildSnapshotContent(rawPaths) {
  const cwd = process.cwd()
  const entries = []

  for (const rawPath of rawPaths) {
    const absPath = path.resolve(cwd, rawPath)
    if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
      console.warn(`[sync-drive] 快照跳过无效文件路径：${rawPath}`)
      continue
    }

    const relPath = path.relative(cwd, absPath).split(path.sep).join('/')
    const displayPath = relPath.startsWith('..')
      ? absPath.split(path.sep).join('/')
      : relPath
    const ext = path.extname(absPath).toLowerCase()
    const lang = EXT_TO_LANG[ext] ?? ''
    const rawText = fs.readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n')
    const trimmedText = rawText.endsWith('\n') ? rawText.slice(0, -1) : rawText
    entries.push({ displayPath, lang, content: trimmedText })
  }

  if (entries.length === 0) {
    return null
  }

  const lines = [
    '# Moonrona 临时只读代码快照',
    '',
    `- 生成时间（北京时间）：${getBeijingTime()}`,
    `- 收录文件数：${entries.length}`,
    '- 文件清单：',
    ...entries.map((e) => `  - \`${e.displayPath}\``),
    '',
  ]

  for (const entry of entries) {
    const fence = chooseFence(entry.content)
    lines.push('---', '', `## \`${entry.displayPath}\``, '', `${fence}${entry.lang}`, entry.content, fence, '')
  }

  return {
    count: entries.length,
    markdown: `${lines.join('\n').trimEnd()}\n`,
  }
}

function syncSnapshotFiles(rawPaths) {
  if (rawPaths.length === 0) {
    return
  }

  const snap = buildSnapshotContent(rawPaths)
  if (!snap) {
    console.warn('[sync-drive] 未找到可打包的有效快照文件，已跳过 Moonrona_SNAP.md。')
    return
  }

  const targetFile = path.join(TARGET_DIR, SNAP_TARGET_FILENAME)
  fs.writeFileSync(targetFile, snap.markdown, 'utf8')
  console.log(
    `[sync-drive] 已打包 ${snap.count} 个文件 -> ${targetFile}（北京时间 ${getBeijingTime()}）`,
  )
}

function main() {
  if (!TARGET_DIR) {
    console.log('[sync-drive] 未配置 SOLWATCH_DRIVE_SYNC_DIR，已跳过同步。')
    return
  }

  // 检查云盘根目录是否在线（防止未挂载同步盘时报错卡死构建）
  const driveRoot = path.parse(TARGET_DIR).root
  if (driveRoot && !fs.existsSync(driveRoot)) {
    console.warn(`[sync-drive] 未检测到目标根目录 (${driveRoot})，已跳过同步。`)
    return
  }

  const snapPaths = process.argv
    .slice(2)
    .filter((arg) => arg !== '--' && arg !== '--snap' && !arg.startsWith('-'))

  try {
    fs.mkdirSync(TARGET_DIR, { recursive: true })

    for (const item of STATIC_SYNC_FILES) {
      syncStaticFile(item)
    }

    syncSnapshotFiles(snapPaths)
  } catch (err) {
    // 捕获异常但不抛出非零退出码，确保 npm run build / git commit 永远成功
    console.warn('[sync-drive] 同步失败（不影响构建）：', err.message)
  }
}

main()
