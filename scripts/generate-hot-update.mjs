import { execSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

function parseArgs(argv) {
  const args = {
    source: 'dist',
    out: 'dist/updates',
    minShell: '',
    latestShell: '',
    shellDownloadUrl: '',
    shellReleaseUrl: '',
  }
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]
    if (token === '--source' && argv[i + 1]) {
      args.source = argv[++i]
    } else if (token === '--out' && argv[i + 1]) {
      args.out = argv[++i]
    } else if (token === '--min-shell' && argv[i + 1]) {
      args.minShell = argv[++i]
    } else if (token === '--latest-shell' && argv[i + 1]) {
      args.latestShell = argv[++i]
    } else if (token === '--shell-download-url' && argv[i + 1]) {
      args.shellDownloadUrl = argv[++i]
    } else if (token === '--shell-release-url' && argv[i + 1]) {
      args.shellReleaseUrl = argv[++i]
    }
  }
  return args
}

function getBeijingParts(date = new Date()) {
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
  const map = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, part.value]),
  )
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === '24' ? '00' : map.hour,
    minute: map.minute,
    second: map.second,
  }
}

function resolveShortSha() {
  const envSha = (
    process.env.GITHUB_SHA ||
    process.env.COMMIT_REF ||
    ''
  ).trim()
  if (envSha.length >= 7) {
    return envSha.slice(0, 7)
  }
  try {
    const sha = execSync('git rev-parse --short=7 HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (sha) return sha
  } catch {
    // 非 git 目录时回退为时间戳哈希
  }
  return crypto
    .createHash('sha256')
    .update(String(Date.now()))
    .digest('hex')
    .slice(0, 7)
}

function readTauriShellVersion() {
  const tauriConfPath = path.resolve('src-tauri/tauri.conf.json')
  if (fs.existsSync(tauriConfPath)) {
    try {
      const conf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'))
      if (typeof conf.version === 'string' && conf.version.trim()) {
        return conf.version.trim()
      }
    } catch {
      // ignore
    }
  }
  return '0.1.0'
}

function resolveMinShellVersion(overrideValue) {
  if (overrideValue && overrideValue.trim()) {
    return overrideValue.trim()
  }
  return readTauriShellVersion()
}

function normalizeVersionTag(raw) {
  if (typeof raw !== 'string') return ''
  const cleaned = raw.trim().replace(/^[vV]/, '')
  if (/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(cleaned)) {
    return cleaned
  }
  return ''
}

function resolveGitHubRepository() {
  const envRepo = (process.env.GITHUB_REPOSITORY || '').trim()
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(envRepo)) {
    return envRepo
  }
  try {
    const remoteUrl = execSync('git remote get-url origin', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const match = remoteUrl.match(
      /github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/i,
    )
    if (match?.[1]) {
      return match[1]
    }
  } catch {
    // ignore
  }
  return 'moonaticy/solwatch'
}

async function resolveLatestShellRelease(args, fallbackShellVersion) {
  const overrideVer = (
    args.latestShell ||
    process.env.SOLWATCH_LATEST_SHELL_VERSION ||
    ''
  ).trim()
  const overrideUrl = (
    args.shellDownloadUrl ||
    process.env.SOLWATCH_SHELL_DOWNLOAD_URL ||
    ''
  ).trim()
  const overrideReleaseUrl = (
    args.shellReleaseUrl ||
    process.env.SOLWATCH_SHELL_RELEASE_URL ||
    ''
  ).trim()

  const repo = resolveGitHubRepository()

  if (overrideVer) {
    const normalizedVer =
      normalizeVersionTag(overrideVer) || fallbackShellVersion
    return {
      latestShellVersion: normalizedVer,
      shellDownloadUrl: overrideUrl.startsWith('https://') ? overrideUrl : '',
      shellReleaseUrl: overrideReleaseUrl.startsWith('https://')
        ? overrideReleaseUrl
        : `https://github.com/${repo}/releases/tag/v${normalizedVer}`,
    }
  }

  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`
  const token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim()
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Solwatch-HotUpdate-Builder/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 10_000)

  try {
    const response = await fetch(apiUrl, {
      headers,
      signal: controller.signal,
    })

    if (response.status === 404) {
      console.log(
        `[hot-update] 仓库 ${repo} 尚未发布正式 Release，回退外壳版本 v${fallbackShellVersion} 且下载链接置空`,
      )
      return {
        latestShellVersion: fallbackShellVersion,
        shellDownloadUrl: '',
        shellReleaseUrl: '',
      }
    }

    if (!response.ok) {
      console.warn(
        `[hot-update] 查询 GitHub latest release 失败（HTTP ${response.status}），回退外壳版本 v${fallbackShellVersion}`,
      )
      return {
        latestShellVersion: fallbackShellVersion,
        shellDownloadUrl: '',
        shellReleaseUrl: '',
      }
    }

    const release = await response.json()
    const tagVersion = normalizeVersionTag(release?.tag_name ?? '')
    const releaseHtmlUrl =
      typeof release?.html_url === 'string' &&
      release.html_url.startsWith('https://')
        ? release.html_url
        : tagVersion
          ? `https://github.com/${repo}/releases/tag/v${tagVersion}`
          : ''
    const assets = Array.isArray(release?.assets) ? release.assets : []
    const exeAsset = assets.find(
      (asset) =>
        typeof asset?.name === 'string' &&
        asset.name.toLowerCase() === 'solwatch.exe' &&
        typeof asset?.browser_download_url === 'string' &&
        asset.browser_download_url.startsWith('https://'),
    )

    if (tagVersion && exeAsset) {
      console.log(
        `[hot-update] 已读取最新正式外壳 Release：v${tagVersion}（${exeAsset.name}）`,
      )
      return {
        latestShellVersion: tagVersion,
        shellDownloadUrl: exeAsset.browser_download_url,
        shellReleaseUrl: releaseHtmlUrl,
      }
    }

    console.warn(
      `[hot-update] 最新 Release（${release?.tag_name ?? 'unknown'}）未包含有效 Solwatch.exe 资产，下载链接置空`,
    )
    return {
      latestShellVersion: tagVersion || fallbackShellVersion,
      shellDownloadUrl: '',
      shellReleaseUrl: releaseHtmlUrl,
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err)
    console.warn(
      `[hot-update] 查询 GitHub latest release 异常（${reason}），回退外壳版本 v${fallbackShellVersion}`,
    )
    return {
      latestShellVersion: fallbackShellVersion,
      shellDownloadUrl: '',
      shellReleaseUrl: '',
    }
  } finally {
    clearTimeout(timeoutId)
  }
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function collectFiles(rootDir, currentDir = rootDir, list = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true })
  entries.sort((a, b) => a.name.localeCompare(b.name))

  for (const entry of entries) {
    const absPath = path.join(currentDir, entry.name)
    const relPath = path.relative(rootDir, absPath).split(path.sep).join('/')

    // 排除自身输出目录，防止递归打包
    if (relPath === 'updates' || relPath.startsWith('updates/')) {
      continue
    }

    if (entry.isDirectory()) {
      collectFiles(rootDir, absPath, list)
    } else if (entry.isFile()) {
      list.push({ absPath, relPath })
    }
  }
  return list
}

function createZipBuffer(files) {
  const localParts = []
  const centralParts = []
  let offset = 0

  for (const file of files) {
    const nameBuf = Buffer.from(file.relPath, 'utf8')
    const rawBuf = fs.readFileSync(file.absPath)
    const compressedBuf = zlib.deflateRawSync(rawBuf, { level: 9 })
    const useDeflate = compressedBuf.length < rawBuf.length
    const dataBuf = useDeflate ? compressedBuf : rawBuf
    const method = useDeflate ? 8 : 0
    const checksum = crc32(rawBuf)

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4) // version needed
    localHeader.writeUInt16LE(0x0800, 6) // UTF-8 flag
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(0, 10) // mod time
    localHeader.writeUInt16LE(0, 12) // mod date
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(dataBuf.length, 18)
    localHeader.writeUInt32LE(rawBuf.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28) // extra length

    localParts.push(localHeader, nameBuf, dataBuf)

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4) // version made by
    centralHeader.writeUInt16LE(20, 6) // version needed
    centralHeader.writeUInt16LE(0x0800, 8) // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(0, 12) // mod time
    centralHeader.writeUInt16LE(0, 14) // mod date
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(dataBuf.length, 20)
    centralHeader.writeUInt32LE(rawBuf.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30) // extra length
    centralHeader.writeUInt16LE(0, 32) // comment length
    centralHeader.writeUInt16LE(0, 34) // disk number
    centralHeader.writeUInt16LE(0, 36) // internal attrs
    centralHeader.writeUInt32LE(0, 38) // external attrs
    centralHeader.writeUInt32LE(offset, 42) // local header offset

    centralParts.push(centralHeader, nameBuf)

    offset += localHeader.length + nameBuf.length + dataBuf.length
  }

  const centralDirBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4) // disk number
  eocd.writeUInt16LE(0, 6) // central dir start disk
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(centralDirBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20) // comment length

  return Buffer.concat([...localParts, centralDirBuf, eocd])
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const { source, out, minShell } = args
  const sourceDir = path.resolve(source)
  const outDir = path.resolve(out)

  if (!fs.existsSync(path.join(sourceDir, 'index.html'))) {
    throw new Error(
      `[hot-update] 源目录缺少 index.html：${sourceDir}`,
    )
  }

  const files = collectFiles(sourceDir)
  if (files.length === 0) {
    throw new Error(`[hot-update] 源目录为空：${sourceDir}`)
  }

  fs.mkdirSync(outDir, { recursive: true })

  const zipBuffer = createZipBuffer(files)
  const bundlePath = path.join(outDir, 'bundle.zip')
  fs.writeFileSync(bundlePath, zipBuffer)

  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex')
  const bj = getBeijingParts()
  const shortSha = resolveShortSha()
  const version = `${bj.year}.${bj.month}.${bj.day}-${shortSha}`
  const publishedAt = `${bj.year}-${bj.month}-${bj.day}T${bj.hour}:${bj.minute}:${bj.second}+08:00`
  const currentShellVersion = readTauriShellVersion()
  const minShellVersion = resolveMinShellVersion(minShell)
  const { latestShellVersion, shellDownloadUrl, shellReleaseUrl } =
    await resolveLatestShellRelease(args, currentShellVersion)

  const manifest = {
    version,
    minShellVersion,
    latestShellVersion,
    shellDownloadUrl,
    ...(shellReleaseUrl ? { shellReleaseUrl } : {}),
    bundleUrl: 'bundle.zip',
    sha256,
    publishedAt,
  }

  const manifestPath = path.join(outDir, 'manifest.json')
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

  const sizeKb = (zipBuffer.length / 1024).toFixed(1)
  console.log(
    `[hot-update] 已生成 ${version}（${files.length} 个文件，${sizeKb} KB，sha256=${sha256.slice(0, 12)}…，latestShell=v${latestShellVersion}）-> ${outDir}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
