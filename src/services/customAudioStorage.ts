/**
 * 自定义提示音独立存储层（IndexedDB 优先 + 独立键降级兜底）
 *
 * 硬性保护规范：
 * 1. 严格限制文件体积 <= 500KB（512,000 字节），超限时抛出友好中文提示。
 * 2. 仅允许 .mp3 / .wav / .ogg 格式，并在入库前校验浏览器音频解码有效性。
 * 3. 物理隔离于主布局与提醒规则的 zustand localStorage，绝不撑爆或污染 M3 布局存档。
 */

export const MAX_CUSTOM_AUDIO_BYTES = 500 * 1024 // 500KB = 512,000 bytes

const AUDIO_DB_NAME = 'wf-status-hub-audio-db'
const AUDIO_DB_VERSION = 1
const AUDIO_STORE_NAME = 'custom-sounds'
const ACTIVE_SOUND_KEY = 'active-custom-sound'
const FALLBACK_LS_KEY = 'wf-status-hub-custom-audio-fallback-v1'

const ALLOWED_EXTENSIONS_REGEX = /\.(mp3|wav|ogg)$/i
const ALLOWED_MIME_TYPES = new Set<string>([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
  'audio/ogg',
  'application/ogg',
])

export interface CustomAudioMeta {
  fileName: string
  sizeBytes: number
  mimeType: string
  updatedAtMs: number
}

interface StoredCustomAudioRecord extends CustomAudioMeta {
  blob: Blob
}

interface FallbackStoredRecord extends CustomAudioMeta {
  dataUrl: string
}

let cachedObjectUrl: string | null = null

function revokeCachedObjectUrl(): void {
  if (cachedObjectUrl) {
    try {
      URL.revokeObjectURL(cachedObjectUrl)
    } catch {
      // 忽略释放异常
    }
    cachedObjectUrl = null
  }
}

function inferMimeTypeFromName(fileName: string, rawType: string): string {
  const normalized = rawType.trim().toLowerCase()
  if (ALLOWED_MIME_TYPES.has(normalized)) {
    return normalized
  }
  const lowerName = fileName.toLowerCase()
  if (lowerName.endsWith('.mp3')) return 'audio/mpeg'
  if (lowerName.endsWith('.wav')) return 'audio/wav'
  if (lowerName.endsWith('.ogg')) return 'audio/ogg'
  return normalized || 'audio/mpeg'
}

export function validateCustomAudioFileBasic(file: File): void {
  if (!file || file.size <= 0) {
    throw new Error('所选音频文件为空，请选择有效的提示音文件。')
  }

  const hasValidExt = ALLOWED_EXTENSIONS_REGEX.test(file.name)
  const normalizedMime = file.type.trim().toLowerCase()
  const hasValidMime =
    normalizedMime === '' || ALLOWED_MIME_TYPES.has(normalizedMime)

  if (!hasValidExt || !hasValidMime) {
    throw new Error('仅支持上传 .mp3、.wav 或 .ogg 格式的短音效文件。')
  }

  if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
    const currentKb = (file.size / 1024).toFixed(1)
    throw new Error(
      `音频文件不能超过 500KB（当前约 ${currentKb}KB），请换用更短促的提示音。`,
    )
  }
}

/**
 * 使用 OfflineAudioContext 预解码校验音频完整性，避免损坏或伪造后缀文件入库
 */
async function verifyAudioDecodable(buffer: ArrayBuffer): Promise<void> {
  if (typeof window === 'undefined') return

  const OfflineCtx =
    window.OfflineAudioContext ??
    (
      window as unknown as {
        webkitOfflineAudioContext?: typeof OfflineAudioContext
      }
    ).webkitOfflineAudioContext

  if (!OfflineCtx) {
    return
  }

  try {
    const offlineCtx = new OfflineCtx(1, 1, 44100)
    await offlineCtx.decodeAudioData(buffer.slice(0))
  } catch {
    throw new Error(
      '无法解析该音频文件，文件可能已损坏或编码格式不受当前浏览器支持。',
    )
  }
}

function openAudioDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('当前浏览器环境不支持 IndexedDB'))
      return
    }

    const request = window.indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        db.createObjectStore(AUDIO_STORE_NAME)
      }
    }

    request.onsuccess = () => {
      resolve(request.result)
    }

    request.onerror = () => {
      reject(request.error ?? new Error('打开自定义音效数据库失败'))
    }
  })
}

function arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType: string): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...slice)
  }
  return `data:${mimeType};base64,${btoa(binary)}`
}

/**
 * 校验并保存用户上传的自定义提示音文件，返回轻量元数据
 */
export async function saveCustomAudioFile(
  file: File,
): Promise<CustomAudioMeta> {
  validateCustomAudioFileBasic(file)

  const buffer = await file.arrayBuffer()
  await verifyAudioDecodable(buffer)

  const mimeType = inferMimeTypeFromName(file.name, file.type)
  const meta: CustomAudioMeta = {
    fileName: file.name,
    sizeBytes: file.size,
    mimeType,
    updatedAtMs: Date.now(),
  }
  const blob = new Blob([buffer], { type: mimeType })

  try {
    const db = await openAudioDatabase()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite')
      const store = tx.objectStore(AUDIO_STORE_NAME)
      const record: StoredCustomAudioRecord = {
        ...meta,
        blob,
      }
      store.put(record, ACTIVE_SOUND_KEY)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error ?? new Error('写入自定义音效失败'))
      }
    })

    // 清理可能存在的降级键
    try {
      window.localStorage.removeItem(FALLBACK_LS_KEY)
    } catch {
      // 忽略
    }
  } catch {
    // 极端隐私模式禁用 IndexedDB 时，尝试独立键降级（绝不触碰布局存档键）
    try {
      const fallbackRecord: FallbackStoredRecord = {
        ...meta,
        dataUrl: arrayBufferToDataUrl(buffer, mimeType),
      }
      window.localStorage.setItem(
        FALLBACK_LS_KEY,
        JSON.stringify(fallbackRecord),
      )
    } catch {
      throw new Error(
        '浏览器本地存储空间不足或已禁用存储权限，无法保存自定义音效。',
      )
    }
  }

  revokeCachedObjectUrl()
  cachedObjectUrl = URL.createObjectURL(blob)
  return meta
}

/**
 * 读取当前已保存自定义音效的可播放 URL（带内存级 ObjectURL 缓存）
 */
export async function getCustomAudioPlayableUrl(): Promise<string | null> {
  if (cachedObjectUrl) {
    return cachedObjectUrl
  }

  try {
    const db = await openAudioDatabase()
    const record = await new Promise<StoredCustomAudioRecord | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readonly')
        const store = tx.objectStore(AUDIO_STORE_NAME)
        const req = store.get(ACTIVE_SOUND_KEY)
        req.onsuccess = () => {
          db.close()
          resolve(req.result as StoredCustomAudioRecord | undefined)
        }
        req.onerror = () => {
          db.close()
          reject(req.error ?? new Error('读取自定义音效失败'))
        }
      },
    )

    if (record?.blob instanceof Blob && record.blob.size > 0) {
      cachedObjectUrl = URL.createObjectURL(record.blob)
      return cachedObjectUrl
    }
  } catch {
    // 继续尝试独立降级键
  }

  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FallbackStoredRecord>
      if (
        typeof parsed.dataUrl === 'string' &&
        parsed.dataUrl.startsWith('data:audio/')
      ) {
        return parsed.dataUrl
      }
    }
  } catch {
    // 忽略
  }

  return null
}

/**
 * 读取已存储的自定义音效轻量元数据（用于启动时自检同步）
 */
export async function getStoredCustomAudioMeta(): Promise<CustomAudioMeta | null> {
  try {
    const db = await openAudioDatabase()
    const record = await new Promise<StoredCustomAudioRecord | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readonly')
        const store = tx.objectStore(AUDIO_STORE_NAME)
        const req = store.get(ACTIVE_SOUND_KEY)
        req.onsuccess = () => {
          db.close()
          resolve(req.result as StoredCustomAudioRecord | undefined)
        }
        req.onerror = () => {
          db.close()
          reject(req.error ?? new Error('读取自定义音效信息失败'))
        }
      },
    )

    if (record && typeof record.fileName === 'string') {
      return {
        fileName: record.fileName,
        sizeBytes: record.sizeBytes,
        mimeType: record.mimeType,
        updatedAtMs: record.updatedAtMs,
      }
    }
  } catch {
    // 继续检查独立降级键
  }

  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FallbackStoredRecord>
      if (
        typeof parsed.fileName === 'string' &&
        typeof parsed.sizeBytes === 'number'
      ) {
        return {
          fileName: parsed.fileName,
          sizeBytes: parsed.sizeBytes,
          mimeType: parsed.mimeType ?? 'audio/mpeg',
          updatedAtMs: parsed.updatedAtMs ?? Date.now(),
        }
      }
    }
  } catch {
    // 忽略
  }

  return null
}

/**
 * 将已存储的自定义提示音导出为 base64 Data URL（用于 M7.8 提醒分项完整备份）
 */
export async function exportCustomAudioDataUrl(): Promise<string | null> {
  if (typeof window === 'undefined') return null

  try {
    const db = await openAudioDatabase()
    const record = await new Promise<StoredCustomAudioRecord | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readonly')
        const store = tx.objectStore(AUDIO_STORE_NAME)
        const req = store.get(ACTIVE_SOUND_KEY)
        req.onsuccess = () => {
          db.close()
          resolve(req.result as StoredCustomAudioRecord | undefined)
        }
        req.onerror = () => {
          db.close()
          reject(req.error ?? new Error('读取自定义音效失败'))
        }
      },
    )

    if (
      record?.blob instanceof Blob &&
      record.blob.size > 0 &&
      record.blob.size <= MAX_CUSTOM_AUDIO_BYTES
    ) {
      const buffer = await record.blob.arrayBuffer()
      const mimeType = inferMimeTypeFromName(
        record.fileName,
        record.mimeType || record.blob.type,
      )
      return arrayBufferToDataUrl(buffer, mimeType)
    }
  } catch {
    // 尝试降级键
  }

  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FallbackStoredRecord>
      if (
        typeof parsed.dataUrl === 'string' &&
        parsed.dataUrl.startsWith('data:audio/')
      ) {
        return parsed.dataUrl
      }
    }
  } catch {
    // 忽略
  }

  return null
}

/**
 * 从备份中的 base64 Data URL 恢复自定义提示音到本地存储（IndexedDB 优先，降级 localStorage）
 */
export async function importCustomAudioFromDataUrl(
  meta: CustomAudioMeta,
  dataUrl: string,
): Promise<CustomAudioMeta | null> {
  if (
    typeof window === 'undefined' ||
    typeof dataUrl !== 'string' ||
    !dataUrl.startsWith('data:audio/')
  ) {
    return null
  }

  const commaIdx = dataUrl.indexOf(',')
  if (commaIdx < 0) return null
  const base64Part = dataUrl.slice(commaIdx + 1)
  if (!base64Part) return null

  try {
    const binary = atob(base64Part)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_CUSTOM_AUDIO_BYTES) {
      return null
    }

    const mimeType = inferMimeTypeFromName(meta.fileName, meta.mimeType)
    const normalizedMeta: CustomAudioMeta = {
      fileName: meta.fileName.trim() || 'custom-alert.mp3',
      sizeBytes: bytes.byteLength,
      mimeType,
      updatedAtMs:
        typeof meta.updatedAtMs === 'number' && Number.isFinite(meta.updatedAtMs)
          ? meta.updatedAtMs
          : Date.now(),
    }
    const blob = new Blob([bytes], { type: mimeType })

    try {
      const db = await openAudioDatabase()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite')
        const store = tx.objectStore(AUDIO_STORE_NAME)
        const record: StoredCustomAudioRecord = {
          ...normalizedMeta,
          blob,
        }
        store.put(record, ACTIVE_SOUND_KEY)
        tx.oncomplete = () => {
          db.close()
          resolve()
        }
        tx.onerror = () => {
          db.close()
          reject(tx.error ?? new Error('写入自定义音效失败'))
        }
      })
      try {
        window.localStorage.removeItem(FALLBACK_LS_KEY)
      } catch {
        // 忽略
      }
    } catch {
      const fallbackRecord: FallbackStoredRecord = {
        ...normalizedMeta,
        dataUrl,
      }
      window.localStorage.setItem(
        FALLBACK_LS_KEY,
        JSON.stringify(fallbackRecord),
      )
    }

    revokeCachedObjectUrl()
    cachedObjectUrl = URL.createObjectURL(blob)
    return normalizedMeta
  } catch {
    return null
  }
}

/**
 * 删除已保存的自定义音效并释放内存引用
 */
export async function clearCustomAudioFile(): Promise<void> {
  revokeCachedObjectUrl()

  try {
    const db = await openAudioDatabase()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite')
      const store = tx.objectStore(AUDIO_STORE_NAME)
      store.delete(ACTIVE_SOUND_KEY)
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error ?? new Error('清理自定义音效失败'))
      }
    })
  } catch {
    // 忽略 IndexedDB 清理异常
  }

  try {
    window.localStorage.removeItem(FALLBACK_LS_KEY)
  } catch {
    // 忽略
  }
}
