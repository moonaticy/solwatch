/**
 * Moonrona 静态内置离线兜底包一键同步脚本
 *
 * 数据真源（严禁凭空编造或机翻官中）：
 * 1. browse.wf/warframe-public-export-plus/{ExportRegions,ExportBounties,ExportRewards,dict.zh}.json
 * 2. calamity-inc/warframe-languages-bin-data (senpai/en.json + senpai/zh.json) 官方语言包镜像
 * 3. DE 官方 PC 掉落表（hnfvc0o3jnfvc873njb03enrf56.html -> id="tauRewards"）
 *
 * 生成目标（全部位于 src/data/，由 vite.config.ts 自动归入长期缓存的 game-data chunk，主包零膨胀）：
 * - src/data/archimedeaDictFallback.ts   双科研（深层/时光）官中全量词条快照
 * - src/data/starChartFallback.ts        星图可玩节点（含常规 / 黑暗地带 ClanNode* / 九重天 / TauNode*）官中快照
 * - src/data/plainBountiesFallback.ts    三大平原赏金官中标题表
 * - src/data/bountyRewardsFallback.ts    三大区域 + 三大平原赏金掉落池精简快照
 * - src/data/fornaxBountiesFallback.ts   熔城赏金（Tau Fornax）掉落表 + 52 条官中挑战词条兜底快照
 *
 * 用法：node scripts/sync-static-fallbacks.mjs（或 npm run sync:fallbacks）
 */

import { execFile, execFileSync } from 'node:child_process'
import dns from 'node:dns'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

// Windows 环境下优先 IPv4 并关闭 Happy Eyeballs 并发探测，避免 Node undici 在 IPv6 路由异常时卡死
dns.setDefaultResultOrder('ipv4first')
if (typeof net.setDefaultAutoSelectFamily === 'function') {
  net.setDefaultAutoSelectFamily(false)
}

function detectProxyUrl() {
  const envProxy =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy
  if (envProxy && envProxy.trim()) {
    return envProxy.trim()
  }
  if (process.platform === 'win32') {
    try {
      const regOut = execFileSync(
        'reg',
        [
          'query',
          'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings',
        ],
        { encoding: 'utf8', timeout: 3_000 },
      )
      const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(regOut)
      const serverMatch = regOut.match(/ProxyServer\s+REG_SZ\s+(\S+)/i)
      if (enabled && serverMatch?.[1]) {
        const raw = serverMatch[1].trim()
        return /^https?:\/\//i.test(raw) ? raw : `http://${raw}`
      }
    } catch {
      // 忽略注册表读取异常，退回直连
    }
  }
  return null
}

const DETECTED_PROXY_URL = detectProxyUrl()

const ENDPOINTS = {
  exportRegions:
    'https://browse.wf/warframe-public-export-plus/ExportRegions.json',
  exportBounties:
    'https://browse.wf/warframe-public-export-plus/ExportBounties.json',
  exportRewards:
    'https://browse.wf/warframe-public-export-plus/ExportRewards.json',
  exportZhDict: 'https://browse.wf/warframe-public-export-plus/dict.zh.json',
  officialEnMirror:
    'https://raw.githubusercontent.com/calamity-inc/warframe-languages-bin-data/senpai/en.json',
  officialZhMirror:
    'https://raw.githubusercontent.com/calamity-inc/warframe-languages-bin-data/senpai/zh.json',
  pcDropTables:
    'https://warframe-web-assets.nyc3.cdn.digitaloceanspaces.com/uploads/cms/hnfvc0o3jnfvc873njb03enrf56.html',
}

const OUTPUT_FILES = {
  archimedea: path.resolve('src/data/archimedeaDictFallback.ts'),
  starChart: path.resolve('src/data/starChartFallback.ts'),
  plainBounties: path.resolve('src/data/plainBountiesFallback.ts'),
  bountyRewards: path.resolve('src/data/bountyRewardsFallback.ts'),
  fornaxBounties: path.resolve('src/data/fornaxBountiesFallback.ts'),
}

const FETCH_TIMEOUT_MS = 180_000
const FETCH_RETRIES = 2

const FACTION_INDEX_FALLBACK = {
  0: 'Grineer',
  1: 'Corpus',
  2: 'Infested',
  3: '奥罗金',
  5: 'Sentient',
  6: '合一众',
  7: '低语者',
  8: '炽蛇军',
  9: '科腐者',
}

const FACTION_MAP = {
  FC_GRINEER: 'Grineer',
  FC_CORPUS: 'Corpus',
  FC_INFESTATION: 'Infested',
  FC_INFESTED: 'Infested',
  FC_CORRUPTED: '奥罗金',
  FC_OROKIN: '奥罗金',
  FC_SENTIENT: 'Sentient',
  FC_NARMER: '合一众',
  FC_MITW: '低语者',
  FC_MURMUR: '低语者',
  FC_SCALDRA: '炽蛇军',
  FC_TECHROT: '科腐者',
  FC_CROSSFIRE: '多方交战',
  FC_TENNO: 'Tenno',
  FC_DUVIRI: '双衍王境',
  Grineer: 'Grineer',
  Corpus: 'Corpus',
  Infested: 'Infested',
  Infestation: 'Infested',
  Orokin: '奥罗金',
  Corrupted: '奥罗金',
  Sentient: 'Sentient',
  Narmer: '合一众',
  'The Murmur': '低语者',
  Murmur: '低语者',
  Scaldra: '炽蛇军',
  Techrot: '科腐者',
  'Fornax Drowners': '熔城溺亡帮',
  'Sump Dazannah': '污沼派达扎纳',
  Crossfire: '多方交战',
}

const PLANET_MAP = {
  Mercury: '水星',
  Venus: '金星',
  Earth: '地球',
  Lua: '月球',
  Moon: '月球',
  Mars: '火星',
  Phobos: '火卫一',
  Deimos: '火卫二',
  SolarMapDeimosName: '火卫二',
  'Solar Map Deimos Name': '火卫二',
  Ceres: '谷神星',
  Jupiter: '木星',
  Europa: '欧罗巴',
  Saturn: '土星',
  Uranus: '天王星',
  Neptune: '海王星',
  Pluto: '冥王星',
  Eris: '阋神星',
  Sedna: '赛德娜',
  Void: '虚空',
  'Kuva Fortress': '赤毒要塞',
  Fortress: '赤毒要塞',
  Zariman: '扎里曼',
  ZarimanRegionName: '扎里曼',
  'Zariman Region Name': '扎里曼',
  Veil: '面纱',
  'Höllvania': '霍瓦尼亚（1999）',
  Hollvania: '霍瓦尼亚（1999）',
  '1999MapName': '霍瓦尼亚（1999）',
  '1999Map Name': '霍瓦尼亚（1999）',
  TauRegion: 'Tau 星域',
  'Tau Region': 'Tau 星域',
  Fornax: '熔城',
  Perita: '佩里塔',
  RelayStationSanctuary: '圣殿（中继站）',
  'Relay Station Sanctuary': '圣殿（中继站）',
  Duviri: '双衍王境',
  'Earth Proxima': '地球比邻星',
  Earth_SPACE: '地球比邻星',
  'Venus Proxima': '金星比邻星',
  Venus_SPACE: '金星比邻星',
  'Saturn Proxima': '土星比邻星',
  Saturn_SPACE: '土星比邻星',
  'Uranus Proxima': '天王星比邻星',
  Uranus_SPACE: '天王星比邻星',
  'Neptune Proxima': '海王星比邻星',
  Neptune_SPACE: '海王星比邻星',
  'Pluto Proxima': '冥王星比邻星',
  Pluto_SPACE: '冥王星比邻星',
  'Veil Proxima': '面纱比邻星',
  DeepSpace_SPACE: '面纱比邻星',
  'Deep Space_SPACE': '面纱比邻星',
}

const MISSION_TYPE_MAP = {
  MT_ASSASSINATION: '刺杀',
  MT_EXTERMINATION: '歼灭',
  MT_ENDLESS_EXTERMINATION: '歼灭',
  MT_SURVIVAL: '生存',
  MT_RESCUE: '救援',
  MT_SABOTAGE: '破坏',
  MT_CAPTURE: '捕获',
  MT_ENDLESS_CAPTURE: '传承种收割',
  MT_LEGACYTE_HARVEST: '传承种收割',
  MT_INTEL: '间谍',
  MT_SPY: '间谍',
  MT_DEFENSE: '防御',
  MT_MOBILE_DEFENSE: '移动防御',
  MT_TERRITORY: '拦截',
  MT_EXCAVATE: '挖掘',
  MT_HIVE: '清巢',
  MT_RETRIEVAL: '劫持',
  MT_EVACUATION: '叛逃',
  MT_ASSAULT: '强袭',
  MT_ARTIFACT: '中断',
  MT_CORRUPTION: '虚空洪流',
  MT_VOID_CASCADE: '虚空级联',
  MT_ARMAGEDDON: '虚空覆涌',
  MT_ALCHEMY: '元素转换',
  MT_ASCENSION: '扬升',
  MT_SHRINE_DEFENSE: '祭坛防御',
  MT_OFFERING: '祭坛防御',
  MT_CONVOY_DEFENSE: '车队防御',
  MT_ENGINEER_DEFENSE: '工程师防御',
  MT_HARVEST: '收割',
  MT_NETRACELL: '衰退室',
  MT_ARENA: '竞技场',
  MT_LANDSCAPE: '自由探索',
  MT_RAILJACK: '前哨战',
  MT_CREWBATTLE: '前哨战',
  MT_SKIRMISH: '前哨战',
  MT_VOLATILE: '爆发',
  MT_ORPHIX: '奥菲斯',
  Assassination: '刺杀',
  Exterminate: '歼灭',
  Extermination: '歼灭',
  Survival: '生存',
  Rescue: '救援',
  Sabotage: '破坏',
  Capture: '捕获',
  Spy: '间谍',
  Defense: '防御',
  'Mobile Defense': '移动防御',
  Interception: '拦截',
  Excavation: '挖掘',
  Hive: '清巢',
  'Hive Sabotage': '清巢',
  Hijack: '劫持',
  Defection: '叛逃',
  Assault: '强袭',
  Disruption: '中断',
  'Void Flood': '虚空洪流',
  'Void Cascade': '虚空级联',
  'Void Armageddon': '虚空覆涌',
  Alchemy: '元素转换',
  Ascension: '扬升',
  'Shrine Defense': '祭坛防御',
  'Convoy Defense': '车队防御',
  'Engineer Defense': '工程师防御',
  Harvest: '收割',
  Skirmish: '前哨战',
  Volatile: '爆发',
  Orphix: '奥菲斯',
  Crossfire: '多方交战',
  'Crossfire Exterminate': '多方交战歼灭',
  Mayhem: '作乱',
  Racket: '黑产',
  MT_MAYHEM: '作乱',
  MT_RACKET: '黑产',
}

/** 虚空（Void）与月球（Lua）标准英文真名兜底（与 src/i18n/zh-CN.ts 一致） */
const NODE_NAME_FALLBACK_MAP = {
  SolNode400: 'Teshub',
  SolNode401: 'Hepit',
  SolNode402: 'Taranis',
  SolNode403: 'Tiwaz',
  SolNode404: 'Stribog',
  SolNode405: 'Ani',
  SolNode406: 'Ukko',
  SolNode407: 'Oxomoco',
  SolNode408: 'Belenus',
  SolNode409: 'Mot',
  SolNode410: 'Aten',
  SolNode411: 'Marduk',
  SolNode412: 'Mithra',
  SolNode300: 'Plato',
  SolNode301: 'Grimaldi',
  SolNode302: 'Tycho',
  SolNode304: 'Copernicus',
  SolNode305: 'Stöfler',
  SolNode306: 'Pavlov',
  SolNode307: 'Zeipel',
  SolNode308: 'Apollo',
  SolNode309: 'Yuvarium',
  SolNode310: 'Circulus',
}

/** 上游 ExportRegions.json 尚未收录时补充的核验 TauNode* 官中快照（含熔城 12 节点：6 星图可见 + 6 赏金镜像） */
const KNOWN_TAU_NODE_SUPPLEMENT = {
  TauNode102: ['刺杀（终绽休息室）', '熔城', '刺杀', '熔城溺亡帮', 70, 75],
  TauNode103: ['刺杀（长者锈园）', '熔城', '刺杀', '熔城溺亡帮', 70, 75],
  TauNode104: ['虚空覆涌（终绽休息室）', '熔城', '虚空覆涌', '熔城溺亡帮', 70, 75],
  TauNode105: ['虚空覆涌（长者锈园）', '熔城', '虚空覆涌', '熔城溺亡帮', 70, 75],
  TauNode112: ['作乱（终绽休息室）', '熔城', '作乱', '熔城溺亡帮', 70, 75],
  TauNode113: ['作乱（万生巢 90-BF）', '熔城', '作乱', '熔城溺亡帮', 70, 75],
  TauNode120: ['黑产（万生巢 90-BF）', '熔城', '黑产', '熔城溺亡帮', 70, 75],
  TauNode121: ['黑产（长者锈园）', '熔城', '黑产', '熔城溺亡帮', 70, 75],
  TauNode122: ['间谍（万生巢 90-BF）', '熔城', '间谍', '熔城溺亡帮', 70, 75],
  TauNode123: ['间谍（长者锈园）', '熔城', '间谍', '熔城溺亡帮', 70, 75],
  TauNode124: ['生存（终绽休息室）', '熔城', '生存', '熔城溺亡帮', 70, 75],
  TauNode125: ['生存（万生巢 90-BF）', '熔城', '生存', '熔城溺亡帮', 70, 75],
  TauNode154: ['Silica', '佩里塔', '工程师防御', '污沼派达扎纳'],
  TauNode155: ['Coral', '佩里塔', '防御', '污沼派达扎纳'],
  TauNode156: ['Basalt', '佩里塔', '车队防御', '污沼派达扎纳'],
}

const VALID_PLAYABLE_NODE_KEY_REGEX =
  /^(SolNode|SettlementNode|CrewBattleNode|TauNode|ClanNode)\d+$/
const INTERNAL_NODE_ID_REGEX =
  /^(?:Sol|Void|Moon|Tau|Settlement|CrewBattle|Clan|Pvp|Event)\s*Node\s*\d+$/i
const CJK_RE = /[\u4e00-\u9fa5]/

const ARCHIMEDEA_EXTRA_KEYS = [
  '/Lotus/Language/1999Echoes/1999HexConquestNode',
  '/Lotus/Language/Conquest/SolarMapLabConquestNode',
  '/Lotus/Language/Missions/MissionName_DualDefense',
  '/Lotus/Language/Missions/MissionName_StageDefense',
]

function getBeijingDateString() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function sanitizeGameMarkup(raw) {
  if (typeof raw !== 'string') return ''
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\|[A-Z0-9_]+\|/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function stripLotusPath(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''
  if (trimmed.includes('/')) {
    return trimmed.split('/').filter(Boolean).pop() ?? ''
  }
  return trimmed
}

function isInternalNodePlaceholder(raw) {
  if (!raw) return true
  const trimmed = String(raw).trim()
  if (!trimmed || trimmed.includes('/Lotus/')) return true
  const seg = stripLotusPath(trimmed)
  return INTERNAL_NODE_ID_REGEX.test(trimmed) || INTERNAL_NODE_ID_REGEX.test(seg)
}

function buildLowerMap(dict) {
  const map = new Map()
  for (const [k, v] of Object.entries(dict)) {
    if (typeof v === 'string' && v.trim()) {
      map.set(k.toLowerCase(), v.trim())
    }
  }
  return map
}

function lookupDict(dict, lowerMap, key) {
  if (!key) return null
  const trimmed = String(key).trim()
  if (!trimmed) return null
  if (typeof dict[trimmed] === 'string' && dict[trimmed].trim()) {
    return dict[trimmed].trim()
  }
  return lowerMap.get(trimmed.toLowerCase()) ?? null
}

function translatePlanet(raw, dict, lowerMap, isCrewBattleNode) {
  let label = ''
  if (raw) {
    const dictHit = lookupDict(dict, lowerMap, raw)
    if (dictHit) {
      label = PLANET_MAP[dictHit] ?? dictHit
    } else if (PLANET_MAP[raw]) {
      label = PLANET_MAP[raw]
    } else {
      const seg = stripLotusPath(raw)
      const segDict = lookupDict(dict, lowerMap, seg)
      const spaced = seg.replace(/([a-z])([A-Z])/g, '$1 $2')
      label =
        (segDict ? (PLANET_MAP[segDict] ?? segDict) : null) ??
        PLANET_MAP[seg] ??
        PLANET_MAP[spaced] ??
        spaced
    }
  }
  label = sanitizeGameMarkup(label).replace(/比邻星域$/, '比邻星')
  if (isCrewBattleNode && label && !label.includes('比邻星')) {
    const proxima = `${label}比邻星`
    if (
      [
        '地球比邻星',
        '金星比邻星',
        '土星比邻星',
        '天王星比邻星',
        '海王星比邻星',
        '冥王星比邻星',
        '面纱比邻星',
      ].includes(proxima)
    ) {
      return proxima
    }
  }
  return label
}

function translateMission(raw, dict, lowerMap, isCrewBattleNode) {
  if (!raw) return isCrewBattleNode ? '前哨战' : ''
  const trimmed = String(raw).trim()
  if (!trimmed) return isCrewBattleNode ? '前哨战' : ''
  if (CJK_RE.test(trimmed)) return sanitizeGameMarkup(trimmed)

  const direct = MISSION_TYPE_MAP[trimmed] ?? MISSION_TYPE_MAP[trimmed.toUpperCase()]
  if (direct) return direct

  const fromDict = lookupDict(dict, lowerMap, trimmed)
  if (fromDict) {
    const clean = sanitizeGameMarkup(fromDict)
    return MISSION_TYPE_MAP[clean] ?? clean
  }

  const seg = stripLotusPath(trimmed)
  const fromSegDict = lookupDict(dict, lowerMap, seg)
  if (fromSegDict) {
    const clean = sanitizeGameMarkup(fromSegDict)
    return MISSION_TYPE_MAP[clean] ?? clean
  }
  const stripped = seg
    .replace(/^MissionName_/i, '')
    .replace(/^Railjack/i, '')
    .trim()
  const spaced = stripped.replace(/([a-z])([A-Z])/g, '$1 $2').trim()
  return (
    MISSION_TYPE_MAP[seg] ??
    MISSION_TYPE_MAP[stripped] ??
    MISSION_TYPE_MAP[spaced] ??
    MISSION_TYPE_MAP[stripped.toUpperCase()] ??
    (isCrewBattleNode ? '前哨战' : '')
  )
}

function translateFaction(region, dict, lowerMap) {
  const raw = region.faction || region.factionName
  if (raw) {
    const direct = FACTION_MAP[raw] ?? FACTION_MAP[raw.toUpperCase()]
    if (direct) return direct
    const hit = lookupDict(dict, lowerMap, raw)
    if (hit) {
      const clean = sanitizeGameMarkup(hit)
      return FACTION_MAP[clean] ?? clean
    }
  }
  if (
    typeof region.factionIndex === 'number' &&
    region.factionIndex in FACTION_INDEX_FALLBACK
  ) {
    return FACTION_INDEX_FALLBACK[region.factionIndex]
  }
  return '未知派系'
}

function isTargetBountyRewardTableKey(key) {
  return (
    key.startsWith('/Lotus/Types/Game/MissionDecks/EidolonJobMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/VenusJobMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/DeimosMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/ZarimanJobMissionRewards/') ||
    key.startsWith('/Lotus/Types/Game/MissionDecks/EntratiLabJobMissionReward/') ||
    /^\/Lotus\/Types\/Game\/MissionDecks\/1999MissionRewards\/(?:Tier[A-F]BountyRewards|InfestedLichBountyRewards)$/.test(
      key,
    )
  )
}

async function fetchTextOnce(url, label, accept = '*/*') {
  if (DETECTED_PROXY_URL) {
    const curlBin = process.platform === 'win32' ? 'curl.exe' : 'curl'
    const { stdout } = await execFileAsync(
      curlBin,
      [
        '-fsSL',
        '--compressed',
        '--max-time',
        String(Math.ceil(FETCH_TIMEOUT_MS / 1000)),
        '-x',
        DETECTED_PROXY_URL,
        url,
      ],
      { maxBuffer: 64 * 1024 * 1024 },
    )
    return stdout
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: accept },
    })
    if (!res.ok) {
      throw new Error(`${label} HTTP ${res.status}`)
    }
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

async function fetchText(url, label, accept = '*/*') {
  let lastError = null
  for (let attempt = 0; attempt <= FETCH_RETRIES; attempt += 1) {
    try {
      const data = await fetchTextOnce(url, label, accept)
      console.log(`[sync-static-fallbacks] 已拉取 ${label}`)
      return data
    } catch (err) {
      lastError = err
      if (attempt < FETCH_RETRIES) {
        console.warn(
          `[sync-static-fallbacks] ${label} 第 ${attempt + 1} 次失败，即将重试:`,
          err instanceof Error ? err.message : err,
        )
        await new Promise((r) => setTimeout(r, 1_500))
      }
    }
  }
  throw new Error(
    `${label} 拉取失败: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
  )
}

async function fetchJson(url, label) {
  const text = await fetchText(url, label, 'application/json')
  return JSON.parse(text)
}

function generateArchimedeaFallback(officialZhDict, exportZhDict, dateStr) {
  const merged = { ...exportZhDict, ...officialZhDict }
  const extracted = {}

  for (const [key, value] of Object.entries(merged)) {
    if (typeof value !== 'string' || !value.trim()) continue
    if (key.endsWith('_Desc_Status')) continue
    const isConquestEntry =
      key.startsWith('/Lotus/Language/Conquest/MissionVariant_') ||
      key.startsWith('/Lotus/Language/Conquest/Condition_') ||
      key.startsWith('/Lotus/Language/Conquest/PersonalMod_')
    if (isConquestEntry || ARCHIMEDEA_EXTRA_KEYS.includes(key)) {
      extracted[key] = value.trim()
    }
  }

  const sortedKeys = Object.keys(extracted).sort()
  if (sortedKeys.length < 150) {
    throw new Error(
      `双科研词库提取异常：仅获取到 ${sortedKeys.length} 个键，疑似上游数据不完整`,
    )
  }

  const deviations = sortedKeys.filter(
    (k) =>
      k.startsWith('/Lotus/Language/Conquest/MissionVariant_') &&
      !k.endsWith('_Desc'),
  ).length
  const risks = sortedKeys.filter(
    (k) =>
      k.startsWith('/Lotus/Language/Conquest/Condition_') &&
      !k.endsWith('_Desc'),
  ).length
  const personal = sortedKeys.filter(
    (k) =>
      k.startsWith('/Lotus/Language/Conquest/PersonalMod_') &&
      !k.endsWith('_Desc'),
  ).length
  const totalTerms = deviations + risks + personal

  const lines = [
    '/**',
    ' * 双科研（深层科研 / 时光科研）官方简中静态兜底词库（自动提取自 Warframe 国际服官方简中语言包）',
    ' *',
    ` * 数据真源：calamity-inc/warframe-languages-bin-data (senpai/zh.json) + browse.wf dict.zh.json（同步日期：${dateStr}）`,
    ` * 覆盖范围：全部 ${totalTerms} 项官方科研词条（${deviations} 任务偏差 + ${risks} 风险变量 + ${personal} 个人负面效果）及 4 项标题/任务名（共 ${sortedKeys.length} 个键）`,
    ' * 归属分块：src/data/ -> vite.config.ts 自动划入长期缓存的 game-data chunk，零主包膨胀。',
    ' * 优先级：运行时仍优先使用远端 merged zhDict；当 oracle.browse.wf 522/超时/断连时无缝命中本表。',
    ' * 更新方式：运行 node scripts/sync-static-fallbacks.mjs（或 npm run sync:fallbacks）一键同步。',
    ' */',
    '',
    'export const ARCHIMEDEA_DICT_FALLBACK_ZH: Readonly<Record<string, string>> = {',
    ...sortedKeys.map(
      (k) => `  ${JSON.stringify(k)}: ${JSON.stringify(extracted[k])},`,
    ),
    '}',
    '',
  ]

  return {
    content: lines.join('\n'),
    stats: {
      keys: sortedKeys.length,
      totalTerms,
      deviations,
      risks,
      personal,
    },
  }
}

function generateStarChartFallback(exportRegions, exportZhDict, officialZhDict, dateStr) {
  // 合并 dict.zh.json 与 senpai/zh.json（优先 dict.zh.json 以与 browse.wf 键名 1:1 对齐）
  const dict = { ...officialZhDict, ...exportZhDict }
  const lowerMap = buildLowerMap(dict)

  const entries = {}
  let regularCount = 0
  let railjackCount = 0
  let tauCount = 0

  for (const [nodeCode, region] of Object.entries(exportRegions)) {
    if (!VALID_PLAYABLE_NODE_KEY_REGEX.test(nodeCode)) continue
    if (!region || typeof region !== 'object') continue

    const isCrewBattle = nodeCode.startsWith('CrewBattleNode')
    const rawNamePath = region.name ?? ''
    const rawMissionPath = region.missionName ?? ''

    if (
      /Junction|SolarRail|Hub|Dojo|FreeFlight/i.test(rawNamePath) ||
      /Junction|Hub|FreeFlight/i.test(rawMissionPath)
    ) {
      continue
    }

    const planetName = translatePlanet(
      region.systemName,
      dict,
      lowerMap,
      isCrewBattle,
    )
    if (!planetName || planetName === '未知星域') continue

    const nameCandidates = [
      region.name,
      region.uniqueName,
      nodeCode,
      stripLotusPath(region.name ?? ''),
    ]
    let nodeName = null
    for (const cand of nameCandidates) {
      const hit = lookupDict(dict, lowerMap, cand)
      if (hit && !isInternalNodePlaceholder(hit)) {
        nodeName = sanitizeGameMarkup(hit)
        break
      }
    }
    if (!nodeName) {
      nodeName =
        NODE_NAME_FALLBACK_MAP[nodeCode] ??
        (!isInternalNodePlaceholder(rawNamePath)
          ? sanitizeGameMarkup(stripLotusPath(rawNamePath))
          : null)
    }
    if (!nodeName || nodeName.includes('接合点') || nodeName.includes('中继站')) {
      continue
    }
    if (
      nodeName === '自由飞行' ||
      nodeName === '自由航行' ||
      nodeName.toLowerCase() === 'free flight'
    ) {
      continue
    }

    const missionType = translateMission(
      region.missionName,
      dict,
      lowerMap,
      isCrewBattle,
    )
    if (!isCrewBattle) {
      if (
        !missionType ||
        missionType === '未知任务' ||
        missionType === '中继站' ||
        missionType === '自由探索' ||
        /Landscape|FreeRoam/i.test(rawMissionPath)
      ) {
        continue
      }
    }

    const faction = translateFaction(region, dict, lowerMap)
    const minLvl =
      typeof region.minEnemyLevel === 'number' &&
      Number.isFinite(region.minEnemyLevel)
        ? Math.trunc(region.minEnemyLevel)
        : undefined
    const maxLvl =
      typeof region.maxEnemyLevel === 'number' &&
      Number.isFinite(region.maxEnemyLevel)
        ? Math.trunc(region.maxEnemyLevel)
        : undefined

    const tuple =
      minLvl !== undefined && maxLvl !== undefined
        ? [nodeName, planetName, missionType, faction, minLvl, maxLvl]
        : [nodeName, planetName, missionType, faction]

    entries[nodeCode] = tuple
  }

  // 补齐/校准已核验 TauNode* 官中元数据（含熔城 12 节点：校准 TauNode104 为「虚空覆涌」与「熔城溺亡帮」）
  for (const [tauKey, tauTuple] of Object.entries(KNOWN_TAU_NODE_SUPPLEMENT)) {
    if (tauTuple[1] === '熔城' || !entries[tauKey]) {
      entries[tauKey] = tauTuple
    }
  }

  const sortedKeys = Object.keys(entries).sort((a, b) => a.localeCompare(b))
  if (sortedKeys.length < 200) {
    throw new Error(
      `星图可玩节点提取异常：仅获取到 ${sortedKeys.length} 个节点`,
    )
  }

  for (const key of sortedKeys) {
    if (key.startsWith('CrewBattleNode')) railjackCount += 1
    else if (key.startsWith('TauNode')) tauCount += 1
    else regularCount += 1
  }

  const lines = [
    '/**',
    ' * 星图可玩节点官方简中精简快照（自动提取自 browse.wf ExportRegions.json + dict.zh.json）',
    ' *',
    ` * 同步日期：${dateStr}`,
    ` * 覆盖范围：共 ${sortedKeys.length} 个可玩节点（常规星图 ${regularCount} + 九重天比邻星 ${railjackCount} + Tau 星域 ${tauCount}）`,
    ' * 归属分块：src/data/ -> vite.config.ts 自动划入长期缓存的 game-data chunk，零主包膨胀。',
    ' * 元组格式：[nodeName, planetName, missionType, faction, minEnemyLevel?, maxEnemyLevel?]',
    ' * 更新方式：运行 node scripts/sync-static-fallbacks.mjs（或 npm run sync:fallbacks）一键同步。',
    ' */',
    '',
    "import type { ExportRegionsMap } from '../services/api/staticCache'",
    '',
    'export type StarChartFallbackTuple = readonly [',
    '  nodeName: string,',
    '  planetName: string,',
    '  missionType: string,',
    '  faction: string,',
    '  minEnemyLevel?: number,',
    '  maxEnemyLevel?: number,',
    ']',
    '',
    'export interface StarChartFallbackNode {',
    '  readonly nodeName: string',
    '  readonly planetName: string',
    '  readonly missionType: string',
    '  readonly faction: string',
    '  readonly minEnemyLevel?: number',
    '  readonly maxEnemyLevel?: number',
    '}',
    '',
    'export const STAR_CHART_FALLBACK_TUPLES: Readonly<Record<string, StarChartFallbackTuple>> = {',
    ...sortedKeys.map(
      (k) => `  ${JSON.stringify(k)}: ${JSON.stringify(entries[k])},`,
    ),
    '}',
    '',
    'export function lookupStarChartFallbackNode(',
    '  nodeCode: string | undefined | null,',
    '): StarChartFallbackNode | null {',
    '  if (!nodeCode) return null',
    '  const tuple = STAR_CHART_FALLBACK_TUPLES[nodeCode.trim()]',
    '  if (!tuple) return null',
    '  return {',
    '    nodeName: tuple[0],',
    '    planetName: tuple[1],',
    '    missionType: tuple[2],',
    '    faction: tuple[3],',
    '    minEnemyLevel: tuple[4],',
    '    maxEnemyLevel: tuple[5],',
    '  }',
    '}',
    '',
    'let cachedFallbackRegions: ExportRegionsMap | null = null',
    '',
    '/**',
    ' * 将精简星图快照惰性适配为 ExportRegionsMap，供离线态星图索引构建与节点解析直接消费',
    ' */',
    'export function getFallbackExportRegions(): ExportRegionsMap {',
    '  if (cachedFallbackRegions) return cachedFallbackRegions',
    '  const map: ExportRegionsMap = {}',
    '  for (const [nodeCode, tuple] of Object.entries(STAR_CHART_FALLBACK_TUPLES)) {',
    '    map[nodeCode] = {',
    '      name: tuple[0],',
    '      systemName: tuple[1],',
    '      missionName: tuple[2],',
    '      faction: tuple[3],',
    '      minEnemyLevel: tuple[4],',
    '      maxEnemyLevel: tuple[5],',
    '    }',
    '  }',
    '  cachedFallbackRegions = map',
    '  return map',
    '}',
    '',
  ]

  return {
    content: lines.join('\n'),
    stats: {
      total: sortedKeys.length,
      regular: regularCount,
      railjack: railjackCount,
      tau: tauCount,
    },
  }
}

function generatePlainBountiesFallback(
  exportBounties,
  exportZhDict,
  officialZhDict,
  dateStr,
) {
  const dict = { ...officialZhDict, ...exportZhDict }
  const lowerMap = buildLowerMap(dict)
  const titles = {}

  for (const [jobType, meta] of Object.entries(exportBounties)) {
    if (!jobType || !meta || typeof meta !== 'object') continue
    const rawNameKey = typeof meta.name === 'string' ? meta.name : ''
    if (!rawNameKey) continue
    const translated = lookupDict(dict, lowerMap, rawNameKey)
    if (!translated) continue
    const clean = sanitizeGameMarkup(translated)
    if (clean && !clean.includes('/Lotus/')) {
      titles[jobType] = clean
    }
  }

  const sortedKeys = Object.keys(titles).sort((a, b) => a.localeCompare(b))
  if (sortedKeys.length < 20) {
    throw new Error(
      `平原赏金标题表提取异常：仅获取到 ${sortedKeys.length} 条标题`,
    )
  }

  const lines = [
    '/**',
    ' * 三大平原赏金（夜灵平野 / 奥布山谷 / 魔胎之境）官方简中标题兜底表',
    ' *',
    ` * 数据真源：browse.wf ExportBounties.json + dict.zh.json（同步日期：${dateStr}）`,
    ` * 覆盖范围：共 ${sortedKeys.length} 条官方简中平原赏金任务标题`,
    ' * 归属分块：src/data/ -> vite.config.ts 自动划入长期缓存的 game-data chunk，零主包膨胀。',
    ' * 优先级：运行时仍优先使用 ExportBounties.json + dict.zh.json；离线或首屏词典未就绪时无缝命中本表。',
    ' * 更新方式：运行 node scripts/sync-static-fallbacks.mjs（或 npm run sync:fallbacks）一键同步。',
    ' */',
    '',
    'export const PLAIN_BOUNTY_TITLES_FALLBACK_ZH: Readonly<Record<string, string>> = {',
    ...sortedKeys.map(
      (k) => `  ${JSON.stringify(k)}: ${JSON.stringify(titles[k])},`,
    ),
    '}',
    '',
  ]

  return {
    content: lines.join('\n'),
    stats: {
      count: sortedKeys.length,
    },
  }
}

function generateBountyRewardsFallback(exportRewards, dateStr) {
  const typeIndexMap = new Map()
  const itemTypes = []
  const tables = {}

  const internType = (typeStr) => {
    let idx = typeIndexMap.get(typeStr)
    if (idx === undefined) {
      idx = itemTypes.length
      typeIndexMap.set(typeStr, idx)
      itemTypes.push(typeStr)
    }
    return idx
  }

  const matchingKeys = Object.keys(exportRewards)
    .filter((k) => isTargetBountyRewardTableKey(k))
    .sort((a, b) => a.localeCompare(b))

  if (matchingKeys.length < 30) {
    throw new Error(
      `赏金掉落池提取异常：仅匹配到 ${matchingKeys.length} 张目标赏金表`,
    )
  }

  let totalEntries = 0
  for (const key of matchingKeys) {
    const rawStages = exportRewards[key]
    if (!Array.isArray(rawStages)) continue
    const compactedStages = []
    for (const rawStage of rawStages) {
      if (!Array.isArray(rawStage)) continue
      const compactedEntries = []
      for (const entry of rawStage) {
        if (!entry || typeof entry !== 'object') continue
        if (typeof entry.type !== 'string' || !entry.type) continue
        const typeIdx = internType(entry.type)
        const count =
          typeof entry.itemCount === 'number' &&
          Number.isFinite(entry.itemCount)
            ? entry.itemCount
            : 1
        const prob =
          typeof entry.probability === 'number' &&
          Number.isFinite(entry.probability)
            ? Math.round(entry.probability * 1_000_000) / 1_000_000
            : null
        compactedEntries.push(
          prob === null ? [typeIdx, count] : [typeIdx, count, prob],
        )
        totalEntries += 1
      }
      compactedStages.push(compactedEntries)
    }
    if (compactedStages.length > 0) {
      tables[key] = compactedStages
    }
  }

  const tableKeys = Object.keys(tables)

  const lines = [
    '/**',
    ' * 三大区域赏金 + 三大平原赏金掉落池精简离线快照',
    ' *',
    ` * 数据真源：browse.wf ExportRewards.json（同步日期：${dateStr}）`,
    ` * 覆盖范围：共 ${tableKeys.length} 张目标赏金掉落表、${itemTypes.length} 种唯一奖励路径、${totalEntries} 条掉落项`,
    ' * 归属分块：src/data/ -> vite.config.ts 自动划入长期缓存的 game-data chunk，零主包膨胀。',
    ' * 压缩格式：路径字符串去重池 + 紧凑元组 [typeIdx, itemCount, probability?]，首次读取时惰性还原并记忆化。',
    ' * 更新方式：运行 node scripts/sync-static-fallbacks.mjs（或 npm run sync:fallbacks）一键同步。',
    ' */',
    '',
    "import type { ExportRewardsMap, RawExportRewardEntry } from '../types/endgame'",
    '',
    'type CompactRewardEntry = readonly [typeIdx: number, itemCount: number, probability?: number]',
    '',
    'const REWARD_ITEM_TYPE_POOL: readonly string[] = [',
    ...itemTypes.map((t) => `  ${JSON.stringify(t)},`),
    ']',
    '',
    'const COMPACT_BOUNTY_REWARD_TABLES: Readonly<Record<string, readonly (readonly CompactRewardEntry[])[]>> = {',
    ...tableKeys.map(
      (k) => `  ${JSON.stringify(k)}: ${JSON.stringify(tables[k])},`,
    ),
    '}',
    '',
    'let cachedFallbackRewards: ExportRewardsMap | null = null',
    '',
    '/**',
    ' * 惰性还原目标赏金掉落池精简快照（零启动解析开销，仅在远端与 localStorage 均未就绪时触发）',
    ' */',
    'export function getFallbackExportRewards(): ExportRewardsMap {',
    '  if (cachedFallbackRewards) return cachedFallbackRewards',
    '  const result: ExportRewardsMap = {}',
    '  for (const [tableKey, stages] of Object.entries(COMPACT_BOUNTY_REWARD_TABLES)) {',
    '    result[tableKey] = stages.map((stage) =>',
    '      stage.map((entry): RawExportRewardEntry => ({',
    '        type: REWARD_ITEM_TYPE_POOL[entry[0]],',
    '        itemCount: entry[1],',
    '        probability: entry[2],',
    '      })),',
    '    )',
    '  }',
    '  cachedFallbackRewards = result',
    '  return result',
    '}',
    '',
  ]

  return {
    content: lines.join('\n'),
    stats: {
      tables: tableKeys.length,
      uniqueTypes: itemTypes.length,
      totalEntries,
    },
  }
}

/** 熔城赏金高价值奖励识别集合（Brysko 三部件蓝图 / 阿耶精华 / 嵌合蒸馏液 / 阿耶檀识塑像） */
const FORNAX_HIGHLIGHT_EN_NAMES = new Set([
  'Brysko Systems Blueprint',
  'Brysko Chassis Blueprint',
  'Brysko Neuroptics Blueprint',
  'Aya',
  'Chimeric Distillate',
  'Ayatan Ayr Sculpture',
  'Ayatan Piv Sculpture',
  'Ayatan Orta Sculpture',
])

/** 熔城挑战数量真源（提取自 calamity-inc/warframe-packages-bin-data 对应 Challenge JSON） */
const FORNAX_CHALLENGE_REQUIRED_COUNTS = {
  '/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteEasyChallenge': 7.5,
  '/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteChallenge': 7,
  '/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteHardChallenge': 7,
  '/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteVeryHardChallenge': 5.5,
  '/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfEasyChallenge': 2,
  '/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfChallenge': 5,
  '/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfHardChallenge': 6,
  '/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfVeryHardChallenge': 8,
  '/Lotus/Types/Challenges/Tau/TauCascadeCompleteWavesEasyChallenge': 3,
  '/Lotus/Types/Challenges/Tau/TauCascadeCompleteWavesChallenge': 5,
  '/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsEasyChallenge': 5,
  '/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsChallenge': 4,
  '/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsHardChallenge': 4,
  '/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsVeryHardChallenge': 2,
  '/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineEasyChallenge': 1,
  '/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineChallenge': 1,
  '/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineHardChallenge': 2,
  '/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineVeryHardChallenge': 3,
  '/Lotus/Types/Challenges/Tau/TauDestroyDecorationEasyChallenge': 10,
  '/Lotus/Types/Challenges/Tau/TauDestroyDecorationChallenge': 20,
  '/Lotus/Types/Challenges/Tau/TauDestroyDecorationHardChallenge': 20,
  '/Lotus/Types/Challenges/Tau/TauDestroyDecorationVeryHardChallenge': 40,
  '/Lotus/Types/Challenges/Tau/TauFastCompleteEasyChallenge': 7.5,
  '/Lotus/Types/Challenges/Tau/TauFastCompleteChallenge': 7,
  '/Lotus/Types/Challenges/Tau/TauFastCompleteHardChallenge': 6,
  '/Lotus/Types/Challenges/Tau/TauFastCompleteVeryHardChallenge': 5.5,
  '/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesEasyChallenge': 10,
  '/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesChallenge': 20,
  '/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesHardChallenge': 30,
  '/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesVeryHardChallenge': 40,
  '/Lotus/Types/Challenges/Tau/TauKillEximusEasyChallenge': 5,
  '/Lotus/Types/Challenges/Tau/TauKillEximusChallenge': 10,
  '/Lotus/Types/Challenges/Tau/TauKillEximusHardChallenge': 15,
  '/Lotus/Types/Challenges/Tau/TauKillEximusVeryHardChallenge': 20,
  '/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponEasyChallenge': 3,
  '/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponChallenge': 6,
  '/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponHardChallenge': 9,
  '/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponVeryHardChallenge': 12,
  '/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesEasyChallenge': 15,
  '/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesChallenge': 20,
  '/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesHardChallenge': 20,
  '/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesVeryHardChallenge': 25,
  '/Lotus/Types/Challenges/Tau/TauRacketKillThievesEasyChallenge': 6,
  '/Lotus/Types/Challenges/Tau/TauRacketKillThievesChallenge': 1,
  '/Lotus/Types/Challenges/Tau/TauRacketKillThievesHardChallenge': 12,
  '/Lotus/Types/Challenges/Tau/TauRacketKillThievesVeryHardChallenge': 5,
  '/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfEasyChallenge': 2,
  '/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfChallenge': 5,
  '/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfHardChallenge': 4,
  '/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfVeryHardChallenge': 5,
}

const FORNAX_HUB_TABLE_PREFIX = {
  Casino: '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTier',
  Docks: '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTier',
  Junkyard: '/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTier',
}

const TIER_LETTERS = ['A', 'B', 'C', 'D']

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

function parseDropItemAndCount(rawItem) {
  const clean = decodeHtmlEntities(rawItem).replace(/\s+/g, ' ').trim()
  // e.g. "10X Universal Amniotika" / "50000X Chips"
  const xMatch = clean.match(/^(\d+(?:,\d+)*)\s*[xX]\s+(.+)$/)
  if (xMatch) {
    return {
      count: Number(xMatch[1].replace(/,/g, '')),
      enName: xMatch[2].trim(),
    }
  }
  // e.g. "1500 Endo"
  const endoMatch = clean.match(/^(\d+(?:,\d+)*)\s+(Endo)$/i)
  if (endoMatch) {
    return {
      count: Number(endoMatch[1].replace(/,/g, '')),
      enName: 'Endo',
    }
  }
  return { count: 1, enName: clean }
}

function parseDropRarityAndChance(rawChance) {
  const clean = decodeHtmlEntities(rawChance).replace(/\s+/g, ' ').trim()
  const match = clean.match(/^([A-Za-z\s]+?)\s*\(\s*([\d.]+)%\s*\)$/)
  if (!match) {
    throw new Error(`无法解析熔城掉落概率字段: ${rawChance}`)
  }
  const label = match[1].trim().toLowerCase()
  const chance = Number(match[2])
  const rarity =
    label.includes('rare')
      ? 'rare'
      : label.includes('uncommon')
        ? 'uncommon'
        : 'common'
  return { rarity, chance }
}

function resolveFornaxDropZhName(enName, enToKeysMap, officialZhDict) {
  const pickBestKey = (keys) => {
    if (!keys || keys.length === 0) return null
    const preferredPrefixes = [
      '/Lotus/Language/TauMafia/',
      '/Lotus/Language/CraftingComponents/',
      '/Lotus/Language/Items/',
      '/Lotus/Language/Consumables/',
      '/Lotus/Language/Suits/',
      '/Lotus/Language/Game/',
    ]
    for (const prefix of preferredPrefixes) {
      const hit = keys.find(
        (k) => k.startsWith(prefix) && typeof officialZhDict[k] === 'string' && officialZhDict[k].trim(),
      )
      if (hit) return hit
    }
    return keys.find((k) => typeof officialZhDict[k] === 'string' && officialZhDict[k].trim()) ?? null
  }

  const directKey = pickBestKey(enToKeysMap.get(enName.toLowerCase()))
  if (directKey) {
    return sanitizeGameMarkup(officialZhDict[directKey])
  }

  if (enName.endsWith(' Blueprint')) {
    const baseEn = enName.slice(0, -' Blueprint'.length).trim()
    const baseKey = pickBestKey(enToKeysMap.get(baseEn.toLowerCase()))
    if (baseKey) {
      const baseZh = sanitizeGameMarkup(officialZhDict[baseKey])
      const bpTemplate = officialZhDict['/Lotus/Language/Items/BlueprintAndItem']
      return bpTemplate
        ? sanitizeGameMarkup(bpTemplate.split('|ITEM|').join(baseZh))
        : `${baseZh} 蓝图`
    }
  }

  throw new Error(`熔城掉落物未能通过 senpai/en.json -> zh.json 匹配官方简中: ${enName}`)
}

function generateFornaxBountiesFallback(
  dropTablesHtml,
  officialEnDict,
  officialZhDict,
  dateStr,
) {
  const tauIdx = dropTablesHtml.indexOf('id="tauRewards"')
  if (tauIdx === -1) {
    throw new Error('PC 掉落表 HTML 中未找到 id="tauRewards" 章节')
  }
  const nextH3 = dropTablesHtml.indexOf('<h3', tauIdx + 10)
  const section = dropTablesHtml.slice(
    tauIdx,
    nextH3 > 0 ? nextH3 : tauIdx + 120_000,
  )

  // 解析 id="tauRewards" 章节内所有行，按枢纽分组（仅保留每个枢纽前 4 张表对应 Tier A–D，过滤末尾 2 张 270000X 筹码引导表）
  const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
  const hubTables = { Docks: [], Junkyard: [], Casino: [] }
  let currentHub = null
  let currentBlock = null

  let trMatch
  while ((trMatch = trRegex.exec(section)) !== null) {
    const rowHtml = trMatch[1]
    const thMatch = rowHtml.match(/<th[^>]*>([\s\S]*?)<\/th>/i)
    if (thMatch) {
      const headerText = decodeHtmlEntities(
        thMatch[1].replace(/<[^>]+>/g, ''),
      )
        .replace(/\s+/g, ' ')
        .trim()
      const hubMatch = headerText.match(
        /Tau Fornax\s+(Docks|Junkyard|Casino)\s+Bounty/i,
      )
      if (hubMatch) {
        const hubName =
          hubMatch[1].charAt(0).toUpperCase() +
          hubMatch[1].slice(1).toLowerCase()
        currentHub = hubName
        currentBlock = { header: headerText, rows: [] }
        hubTables[hubName].push(currentBlock)
      }
      continue
    }

    if (!currentHub || !currentBlock) continue
    const tds = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)]
      .map((m) =>
        decodeHtmlEntities(m[1].replace(/<[^>]+>/g, ''))
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .filter(Boolean)
    if (tds.length === 2) {
      currentBlock.rows.push([tds[0], tds[1]])
    }
  }

  // 构建 senpai/en.json 反向索引（en -> key[]）
  const enToKeysMap = new Map()
  for (const [k, v] of Object.entries(officialEnDict)) {
    if (typeof v !== 'string' || !v.trim()) continue
    const norm = v.trim().toLowerCase()
    if (!enToKeysMap.has(norm)) enToKeysMap.set(norm, [])
    enToKeysMap.get(norm).push(k)
  }

  const rewardTables = {}
  const rewardItemZhMap = {}

  for (const hubName of ['Casino', 'Docks', 'Junkyard']) {
    const blocks = hubTables[hubName]
    if (!Array.isArray(blocks) || blocks.length < 4) {
      throw new Error(
        `熔城掉落表 ${hubName} 分组不足 4 张表（实际 ${blocks?.length ?? 0}）`,
      )
    }
    // 严格仅取前 4 张表（Tier A–D），自动过滤末尾 2 张重复表头的 270000X Chips 引导表
    const tierBlocks = blocks.slice(0, 4)
    for (let i = 0; i < 4; i += 1) {
      const tablePath = `${FORNAX_HUB_TABLE_PREFIX[hubName]}${TIER_LETTERS[i]}BountyRewards`
      const entries = []
      for (const [rawItem, rawChance] of tierBlocks[i].rows) {
        const { count, enName } = parseDropItemAndCount(rawItem)
        const { rarity, chance } = parseDropRarityAndChance(rawChance)
        if (!rewardItemZhMap[enName]) {
          rewardItemZhMap[enName] = resolveFornaxDropZhName(
            enName,
            enToKeysMap,
            officialZhDict,
          )
        }
        entries.push({
          enName,
          zhName: rewardItemZhMap[enName],
          count,
          rarity,
          chance,
          isHighlight: FORNAX_HIGHLIGHT_EN_NAMES.has(enName),
        })
      }
      if (entries.length === 0) {
        throw new Error(`熔城掉落表 ${tablePath} 解析为空`)
      }
      rewardTables[tablePath] = entries
    }
  }

  const uniqueRewardItemNames = Object.keys(rewardItemZhMap).sort()
  if (uniqueRewardItemNames.length !== 17) {
    console.warn(
      `[sync-static-fallbacks] 提示：熔城掉落物去重数量为 ${uniqueRewardItemNames.length}（预期 17）`,
    )
  }

  // 提取全部 /Lotus/Language/TauMafiaBounties/Challenge_* 官中词条（按键精确匹配）
  const challengeLangZh = {}
  for (const [k, v] of Object.entries(officialZhDict)) {
    if (
      k.startsWith('/Lotus/Language/TauMafiaBounties/Challenge_') &&
      typeof v === 'string' &&
      v.trim()
    ) {
      challengeLangZh[k] = v.trim()
    }
  }
  const challengeLangKeys = Object.keys(challengeLangZh).sort()
  if (challengeLangKeys.length < 52) {
    throw new Error(
      `熔城挑战官中词条提取异常：仅获取到 ${challengeLangKeys.length} 条（预期 52 条）`,
    )
  }

  // 读取本地 3 份熔城 Manifest 汇总全部挑战路径，按精确键映射官中名与描述
  const manifestFiles = [
    path.resolve('src/data/bounties/TauCasinoJobManifest.json'),
    path.resolve('src/data/bounties/TauDocksJobManifest.json'),
    path.resolve('src/data/bounties/TauJunkyardJobManifest.json'),
  ]
  const challengePathSet = new Set(Object.keys(FORNAX_CHALLENGE_REQUIRED_COUNTS))
  for (const mf of manifestFiles) {
    if (!fs.existsSync(mf)) continue
    const parsed = JSON.parse(fs.readFileSync(mf, 'utf8'))
    for (const tier of parsed?.data?.ChallengeMissionDifficultyTiers ?? []) {
      for (const group of tier?.challenges ?? []) {
        for (const chPath of group?.challenges ?? []) {
          if (typeof chPath === 'string' && chPath.trim()) {
            challengePathSet.add(chPath.trim())
          }
        }
      }
    }
  }

  const challengeFallbacks = {}
  for (const chPath of Array.from(challengePathSet).sort()) {
    const seg = chPath.split('/').pop() ?? ''
    const base = seg.replace(/(?:Easy|VeryHard|Hard)Challenge$/, 'Challenge')
    const nameKey = `/Lotus/Language/TauMafiaBounties/Challenge_${base}_Name`
    const descKey = `/Lotus/Language/TauMafiaBounties/Challenge_${base}_Desc`
    const rawName = challengeLangZh[nameKey]
    const rawDesc = challengeLangZh[descKey]
    if (!rawName || !rawDesc) {
      throw new Error(`熔城挑战路径缺少精确官中键映射: ${chPath} (${nameKey})`)
    }
    const requiredCount = FORNAX_CHALLENGE_REQUIRED_COUNTS[chPath]
    const name = sanitizeGameMarkup(rawName)
    const description = sanitizeGameMarkup(
      typeof requiredCount === 'number'
        ? rawDesc.split('|COUNT|').join(String(requiredCount))
        : rawDesc,
    )
    challengeFallbacks[chPath] =
      typeof requiredCount === 'number'
        ? { nameKey, descKey, name, description, requiredCount }
        : { nameKey, descKey, name, description }
  }

  const highlightZhNames = Array.from(FORNAX_HIGHLIGHT_EN_NAMES)
    .map((en) => rewardItemZhMap[en])
    .filter(Boolean)
    .sort()

  const tableKeys = Object.keys(rewardTables).sort()
  const challengePathKeys = Object.keys(challengeFallbacks).sort()

  const lines = [
    '/**',
    ' * 熔城赏金（Tau Fornax：终绽休息室 / 万生巢 90-BF / 长者锈园）官方简中离线兜底表',
    ' *',
    ` * 数据真源：DE 官方 PC 掉落表（id="tauRewards"）+ calamity-inc/warframe-languages-bin-data (senpai/en.json -> senpai/zh.json)（同步日期：${dateStr}）`,
    ` * 覆盖范围：12 张枢纽掉落表（3 枢纽 × Tier A–D，${uniqueRewardItemNames.length} 种掉落物 100% 官中）+ ${challengeLangKeys.length} 条 TauMafiaBounties/Challenge_* 官中词条 + ${challengePathKeys.length} 条挑战路径精确映射`,
    ' * 归属分块：src/data/ -> vite.config.ts 自动划入长期缓存的 game-data chunk，零主包膨胀。',
    ' * 更新方式：运行 node scripts/sync-static-fallbacks.mjs（或 npm run sync:fallbacks）一键同步。',
    ' */',
    '',
    "import type { BountyRewardRarity } from '../types/endgame'",
    '',
    'export interface FornaxChallengeFallback {',
    '  readonly nameKey: string',
    '  readonly descKey: string',
    '  readonly name: string',
    '  readonly description: string',
    '  readonly requiredCount?: number',
    '}',
    '',
    'export interface FornaxRewardFallbackEntry {',
    '  readonly enName: string',
    '  readonly zhName: string',
    '  readonly count: number',
    '  readonly rarity: BountyRewardRarity',
    '  readonly chance: number',
    '  readonly isHighlight: boolean',
    '}',
    '',
    '/** 熔城赏金高价值奖励识别集合（Brysko 三部件蓝图 / 阿耶精华 / 嵌合蒸馏液 / 阿耶檀识塑像） */',
    `export const FORNAX_HIGHLIGHT_REWARD_ITEMS: ReadonlySet<string> = new Set(${JSON.stringify(highlightZhNames)})`,
    '',
    '/** 17 种熔城掉落物官方简中对照表（en.json -> key -> zh.json） */',
    'export const FORNAX_REWARD_ITEM_ZH: Readonly<Record<string, string>> = {',
    ...uniqueRewardItemNames.map(
      (en) => `  ${JSON.stringify(en)}: ${JSON.stringify(rewardItemZhMap[en])},`,
    ),
    '}',
    '',
    '/** 熔城三大枢纽 Tier A–D（12 张表）官方掉落池快照（已过滤末尾 270000X 筹码引导表） */',
    'export const FORNAX_BOUNTY_REWARD_TABLES: Readonly<Record<string, readonly FornaxRewardFallbackEntry[]>> = {',
    ...tableKeys.map(
      (k) => `  ${JSON.stringify(k)}: ${JSON.stringify(rewardTables[k])},`,
    ),
    '}',
    '',
    '/** 全部 52 条 /Lotus/Language/TauMafiaBounties/Challenge_* 官方简中词条（按键精确提取） */',
    'export const FORNAX_CHALLENGE_LANG_ZH: Readonly<Record<string, string>> = {',
    ...challengeLangKeys.map(
      (k) => `  ${JSON.stringify(k)}: ${JSON.stringify(challengeLangZh[k])},`,
    ),
    '}',
    '',
    '/** 熔城赏金挑战路径（/Lotus/Types/Challenges/Tau/*）精确官中兜底映射 */',
    'export const FORNAX_CHALLENGE_FALLBACK_ZH: Readonly<Record<string, FornaxChallengeFallback>> = {',
    ...challengePathKeys.map(
      (k) => `  ${JSON.stringify(k)}: ${JSON.stringify(challengeFallbacks[k])},`,
    ),
    '}',
    '',
  ]

  return {
    content: lines.join('\n'),
    stats: {
      tables: tableKeys.length,
      uniqueRewards: uniqueRewardItemNames.length,
      challengeLangKeys: challengeLangKeys.length,
      challengePaths: challengePathKeys.length,
    },
  }
}

function parseTargetSet() {
  const arg = process.argv.find((a) => a.startsWith('--only='))
  if (!arg) {
    return new Set(['archimedea', 'starchart', 'bounties', 'rewards', 'fornax'])
  }
  const items = arg
    .slice('--only='.length)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return new Set(items)
}

async function main() {
  const dateStr = getBeijingDateString()
  const targets = parseTargetSet()
  const needOfficialZhMirror =
    targets.has('archimedea') || targets.has('fornax')
  const needOfficialEnMirror = targets.has('fornax')
  const needPcDropTables = targets.has('fornax')
  const needExportZhDict =
    targets.has('archimedea') ||
    targets.has('starchart') ||
    targets.has('bounties')
  const needExportRegions = targets.has('starchart')
  const needExportBounties = targets.has('bounties')
  const needExportRewards = targets.has('rewards')

  console.log(
    `[sync-static-fallbacks] 开始同步官方数据源（${dateStr}，目标：${Array.from(targets).join(', ')}）...`,
  )

  const [
    exportRegions,
    exportBounties,
    exportRewards,
    exportZhDict,
    officialEnDict,
    officialZhDict,
    pcDropTablesHtml,
  ] = await Promise.all([
    needExportRegions
      ? fetchJson(ENDPOINTS.exportRegions, 'ExportRegions.json')
      : Promise.resolve(null),
    needExportBounties
      ? fetchJson(ENDPOINTS.exportBounties, 'ExportBounties.json')
      : Promise.resolve(null),
    needExportRewards
      ? fetchJson(ENDPOINTS.exportRewards, 'ExportRewards.json')
      : Promise.resolve(null),
    needExportZhDict
      ? fetchJson(ENDPOINTS.exportZhDict, 'dict.zh.json')
      : Promise.resolve({}),
    needOfficialEnMirror
      ? fetchJson(ENDPOINTS.officialEnMirror, 'senpai/en.json')
      : Promise.resolve({}),
    needOfficialZhMirror
      ? fetchJson(ENDPOINTS.officialZhMirror, 'senpai/zh.json')
      : Promise.resolve({}),
    needPcDropTables
      ? fetchText(ENDPOINTS.pcDropTables, 'DE PC DropTables HTML', 'text/html')
      : Promise.resolve(''),
  ])

  const outputs = []
  const stats = {}

  if (targets.has('archimedea')) {
    const archimedea = generateArchimedeaFallback(
      officialZhDict,
      exportZhDict,
      dateStr,
    )
    outputs.push([
      OUTPUT_FILES.archimedea,
      archimedea.content,
      'archimedeaDictFallback.ts',
    ])
    stats.archimedea = archimedea.stats
  }

  if (targets.has('starchart')) {
    const starChart = generateStarChartFallback(
      exportRegions,
      exportZhDict,
      officialZhDict,
      dateStr,
    )
    outputs.push([
      OUTPUT_FILES.starChart,
      starChart.content,
      'starChartFallback.ts',
    ])
    stats.starChart = starChart.stats
  }

  if (targets.has('bounties')) {
    const plainBounties = generatePlainBountiesFallback(
      exportBounties,
      exportZhDict,
      officialZhDict,
      dateStr,
    )
    outputs.push([
      OUTPUT_FILES.plainBounties,
      plainBounties.content,
      'plainBountiesFallback.ts',
    ])
    stats.plainBounties = plainBounties.stats
  }

  if (targets.has('rewards')) {
    const bountyRewards = generateBountyRewardsFallback(exportRewards, dateStr)
    outputs.push([
      OUTPUT_FILES.bountyRewards,
      bountyRewards.content,
      'bountyRewardsFallback.ts',
    ])
    stats.bountyRewards = bountyRewards.stats
  }

  if (targets.has('fornax')) {
    const fornaxBounties = generateFornaxBountiesFallback(
      pcDropTablesHtml,
      officialEnDict,
      officialZhDict,
      dateStr,
    )
    outputs.push([
      OUTPUT_FILES.fornaxBounties,
      fornaxBounties.content,
      'fornaxBountiesFallback.ts',
    ])
    stats.fornaxBounties = fornaxBounties.stats
  }

  for (const [filePath, content, label] of outputs) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, content, 'utf8')
    const kb = (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1)
    console.log(`[sync-static-fallbacks] 写入 ${label} (${kb} KB)`)
  }

  console.log('[sync-static-fallbacks] 提取统计:', stats)
}

main().catch((err) => {
  console.error('[sync-static-fallbacks] 同步失败:', err)
  process.exitCode = 1
})
