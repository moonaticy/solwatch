use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex, RwLock};
use std::time::Duration;
use tauri::{AppHandle, Manager, State};

pub const SHELL_VERSION: &str = env!("CARGO_PKG_VERSION");

const MANIFEST_URLS: [&str; 2] = [
    "https://wf-solwatch.netlify.app/updates/manifest.json",
    "https://moonaticy.github.io/solwatch/updates/manifest.json",
];

const MANIFEST_TIMEOUT: Duration = Duration::from_secs(12);
const BUNDLE_TIMEOUT: Duration = Duration::from_secs(60);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_BUNDLE_BYTES: usize = 64 * 1024 * 1024;
const USER_AGENT: &str = "Solwatch/1.0";

const STATE_FILE_NAME: &str = "state.json";
const VERSIONS_DIR_NAME: &str = "versions";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateManifest {
    pub version: String,
    pub min_shell_version: String,
    #[serde(default)]
    pub latest_shell_version: Option<String>,
    #[serde(default)]
    pub shell_download_url: Option<String>,
    pub bundle_url: String,
    pub sha256: String,
    pub published_at: String,
}

#[derive(Debug, Clone, Default)]
struct ShellReleaseInfo {
    latest_shell_version: Option<String>,
    shell_download_url: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersistedUpdateState {
    active_version: Option<String>,
    last_confirmed_version: Option<String>,
    pending_version: Option<String>,
    pending_published_at: Option<String>,
    unconfirmed_version: Option<String>,
    #[serde(default)]
    last_shell_version: Option<String>,
    #[serde(default)]
    blacklisted_versions: Vec<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FrontendVersionJson {
    #[serde(default)]
    build_id: String,
    #[serde(default)]
    built_at: String,
}

#[derive(Debug, Clone)]
struct FrontendBuildMeta {
    semver: (u64, u64, u64),
    built_at_compact: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatusSnapshot {
    pub shell_version: String,
    pub shell_update_available: bool,
    pub latest_shell_version: Option<String>,
    pub shell_download_url: Option<String>,
    pub active_version: Option<String>,
    pub pending_version: Option<String>,
    pub pending_published_at: Option<String>,
    pub last_confirmed_version: Option<String>,
    pub rolled_back_from: Option<String>,
    pub storage_mode: String,
    pub updates_dir: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CheckHotUpdateResult {
    pub status: String,
    pub has_update: bool,
    pub shell_update_required: bool,
    pub shell_update_available: bool,
    pub latest_shell_version: Option<String>,
    pub shell_download_url: Option<String>,
    pub current_shell_version: String,
    pub active_version: Option<String>,
    pub pending_version: Option<String>,
    pub manifest: Option<UpdateManifest>,
    pub source_url: Option<String>,
    pub resolved_bundle_urls: Vec<String>,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StageUpdateResult {
    pub staged_version: String,
    pub published_at: String,
    pub status_snapshot: UpdateStatusSnapshot,
}

pub struct HotUpdateManager {
    updates_dir: PathBuf,
    storage_mode: &'static str,
    embedded_meta: FrontendBuildMeta,
    state: Mutex<PersistedUpdateState>,
    active_root: RwLock<Option<PathBuf>>,
    rolled_back_from: Mutex<Option<String>>,
    shell_release: Mutex<ShellReleaseInfo>,
}

impl HotUpdateManager {
    pub fn initialize(app: &AppHandle) -> Self {
        let (updates_dir, storage_mode) = resolve_updates_dir(app);
        let embedded_meta = read_embedded_frontend_meta(app);
        let state_path = updates_dir.join(STATE_FILE_NAME);
        let mut persisted = load_state(&state_path);
        let prev_shell_version = persisted.last_shell_version.clone();
        let mut rolled_back_from: Option<String> = None;
        let mut pruned_stale_cache = false;

        // 0. 覆盖升级优先护栏：若新版 .exe 内置 dist 版本不旧于磁盘残留热更包，优先启用内置前端并清理过期缓存
        if let Some(pending_ver) = persisted.pending_version.clone() {
            if !is_disk_version_newer_than_embedded(
                &updates_dir,
                &pending_ver,
                &embedded_meta,
                prev_shell_version.as_deref(),
            ) {
                persisted.pending_version = None;
                persisted.pending_published_at = None;
                pruned_stale_cache = true;
            }
        }
        if let Some(active_ver) = persisted.active_version.clone() {
            if !is_disk_version_newer_than_embedded(
                &updates_dir,
                &active_ver,
                &embedded_meta,
                prev_shell_version.as_deref(),
            ) {
                persisted.active_version = None;
                if persisted.unconfirmed_version.as_deref() == Some(active_ver.as_str()) {
                    persisted.unconfirmed_version = None;
                }
                pruned_stale_cache = true;
            }
        }
        if let Some(confirmed_ver) = persisted.last_confirmed_version.clone() {
            if !is_disk_version_newer_than_embedded(
                &updates_dir,
                &confirmed_ver,
                &embedded_meta,
                prev_shell_version.as_deref(),
            ) {
                persisted.last_confirmed_version = None;
                pruned_stale_cache = true;
            }
        }
        if let Some(unconfirmed_ver) = persisted.unconfirmed_version.clone() {
            if !is_disk_version_newer_than_embedded(
                &updates_dir,
                &unconfirmed_ver,
                &embedded_meta,
                prev_shell_version.as_deref(),
            ) {
                persisted.unconfirmed_version = None;
                pruned_stale_cache = true;
            }
        }

        // 1. 防白屏看门狗：若上次启动切换的版本未能完成 confirm_frontend_ready，则拉黑并自动回滚
        if let Some(failed_ver) = persisted.unconfirmed_version.take() {
            if !persisted.blacklisted_versions.contains(&failed_ver) {
                persisted.blacklisted_versions.push(failed_ver.clone());
            }
            if persisted.pending_version.as_deref() == Some(failed_ver.as_str()) {
                persisted.pending_version = None;
                persisted.pending_published_at = None;
            }
            let fallback = persisted
                .last_confirmed_version
                .clone()
                .filter(|ver| {
                    ver != &failed_ver
                        && !persisted.blacklisted_versions.contains(ver)
                        && is_valid_version_dir(&updates_dir, ver)
                        && is_disk_version_newer_than_embedded(
                            &updates_dir,
                            ver,
                            &embedded_meta,
                            prev_shell_version.as_deref(),
                        )
                });
            persisted.active_version = fallback;
            rolled_back_from = Some(failed_ver);
        }

        // 2. 启动时激活已就绪的 pending 版本并挂载看门狗
        if let Some(pending_ver) = persisted.pending_version.clone() {
            if !persisted.blacklisted_versions.contains(&pending_ver)
                && is_valid_version_dir(&updates_dir, &pending_ver)
                && is_disk_version_newer_than_embedded(
                    &updates_dir,
                    &pending_ver,
                    &embedded_meta,
                    prev_shell_version.as_deref(),
                )
            {
                persisted.active_version = Some(pending_ver.clone());
                persisted.unconfirmed_version = Some(pending_ver);
                persisted.pending_version = None;
                persisted.pending_published_at = None;
            } else {
                persisted.pending_version = None;
                persisted.pending_published_at = None;
            }
        }

        // 3. 校验 active_version 目录完整性，缺失时无缝回退至内置 dist
        if let Some(active_ver) = persisted.active_version.clone() {
            if !is_valid_version_dir(&updates_dir, &active_ver) {
                persisted.active_version = persisted
                    .last_confirmed_version
                    .clone()
                    .filter(|ver| {
                        ver != &active_ver
                            && !persisted.blacklisted_versions.contains(ver)
                            && is_valid_version_dir(&updates_dir, ver)
                            && is_disk_version_newer_than_embedded(
                                &updates_dir,
                                ver,
                                &embedded_meta,
                                prev_shell_version.as_deref(),
                            )
                    });
                if persisted.unconfirmed_version.as_deref() == Some(active_ver.as_str()) {
                    persisted.unconfirmed_version = None;
                }
            }
        }

        persisted.last_shell_version = Some(SHELL_VERSION.to_string());

        let _ = save_state(&state_path, &persisted);
        if pruned_stale_cache {
            prune_old_versions(&updates_dir, &persisted);
        }

        let initial_root = persisted
            .active_version
            .as_deref()
            .map(|ver| version_dir(&updates_dir, ver))
            .filter(|dir| dir.join("index.html").is_file());

        Self {
            updates_dir,
            storage_mode,
            embedded_meta,
            state: Mutex::new(persisted),
            active_root: RwLock::new(initial_root),
            rolled_back_from: Mutex::new(rolled_back_from),
            shell_release: Mutex::new(ShellReleaseInfo::default()),
        }
    }

    pub fn active_root(&self) -> Option<PathBuf> {
        self.active_root.read().ok().and_then(|g| g.clone())
    }

    pub fn status_snapshot(&self) -> UpdateStatusSnapshot {
        let state = self.state.lock().unwrap();
        let rolled_back_from = self.rolled_back_from.lock().unwrap().clone();
        let shell_release = self.shell_release.lock().unwrap().clone();
        let (shell_update_available, latest_shell_version, shell_download_url) =
            evaluate_shell_update(
                shell_release.latest_shell_version.as_deref(),
                shell_release.shell_download_url.as_deref(),
            );
        UpdateStatusSnapshot {
            shell_version: SHELL_VERSION.to_string(),
            shell_update_available,
            latest_shell_version,
            shell_download_url,
            active_version: state.active_version.clone(),
            pending_version: state.pending_version.clone(),
            pending_published_at: state.pending_published_at.clone(),
            last_confirmed_version: state.last_confirmed_version.clone(),
            rolled_back_from,
            storage_mode: self.storage_mode.to_string(),
            updates_dir: self.updates_dir.to_string_lossy().to_string(),
        }
    }

    fn state_path(&self) -> PathBuf {
        self.updates_dir.join(STATE_FILE_NAME)
    }

    pub fn confirm_ready(&self) -> Result<UpdateStatusSnapshot, String> {
        {
            let mut state = self.state.lock().unwrap();
            let mut changed = false;

            if let Some(unconfirmed) = state.unconfirmed_version.take() {
                if state.active_version.as_deref() == Some(unconfirmed.as_str()) {
                    state.last_confirmed_version = Some(unconfirmed);
                }
                changed = true;
            } else if state.active_version.is_some() && state.last_confirmed_version.is_none() {
                state.last_confirmed_version = state.active_version.clone();
                changed = true;
            }

            if changed {
                save_state(&self.state_path(), &state)?;
                prune_old_versions(&self.updates_dir, &state);
            }
        }

        Ok(self.status_snapshot())
    }

    pub fn apply_pending(&self) -> Result<UpdateStatusSnapshot, String> {
        let next_root = {
            let mut state = self.state.lock().unwrap();
            let pending_ver = state
                .pending_version
                .clone()
                .ok_or_else(|| "当前没有待生效的更新包".to_string())?;

            if state.blacklisted_versions.contains(&pending_ver) {
                state.pending_version = None;
                state.pending_published_at = None;
                let _ = save_state(&self.state_path(), &state);
                return Err("该更新版本已被标记为异常，已跳过".to_string());
            }

            let target_dir = version_dir(&self.updates_dir, &pending_ver);
            if !target_dir.join("index.html").is_file() {
                state.pending_version = None;
                state.pending_published_at = None;
                let _ = save_state(&self.state_path(), &state);
                return Err("待生效更新目录已损坏或缺失 index.html".to_string());
            }

            state.active_version = Some(pending_ver.clone());
            state.unconfirmed_version = Some(pending_ver);
            state.pending_version = None;
            state.pending_published_at = None;
            save_state(&self.state_path(), &state)?;
            target_dir
        };

        if let Ok(mut root_guard) = self.active_root.write() {
            *root_guard = Some(next_root);
        }

        Ok(self.status_snapshot())
    }
}

fn resolve_updates_dir(app: &AppHandle) -> (PathBuf, &'static str) {
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            let portable_dir = exe_dir.join("solwatch-data").join("updates");
            if probe_writable_dir(&portable_dir) {
                return (portable_dir, "portable");
            }
        }
    }

    if let Ok(local_data) = app.path().app_local_data_dir() {
        let fallback_dir = local_data.join("updates");
        let _ = fs::create_dir_all(&fallback_dir);
        return (fallback_dir, "app_data");
    }

    let temp_dir = std::env::temp_dir().join("solwatch-updates");
    let _ = fs::create_dir_all(&temp_dir);
    (temp_dir, "app_data")
}

fn probe_writable_dir(dir: &Path) -> bool {
    if fs::create_dir_all(dir).is_err() {
        return false;
    }
    let probe = dir.join(".solwatch-write-probe");
    if fs::write(&probe, b"ok").is_err() {
        return false;
    }
    let _ = fs::remove_file(&probe);
    true
}

fn sanitize_version_segment(version: &str) -> String {
    let cleaned: String = version
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('.').trim();
    if trimmed.is_empty() {
        "unknown".to_string()
    } else {
        trimmed.to_string()
    }
}

fn version_dir(updates_dir: &Path, version: &str) -> PathBuf {
    updates_dir
        .join(VERSIONS_DIR_NAME)
        .join(sanitize_version_segment(version))
}

fn is_valid_version_dir(updates_dir: &Path, version: &str) -> bool {
    version_dir(updates_dir, version).join("index.html").is_file()
}

fn load_state(path: &Path) -> PersistedUpdateState {
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<PersistedUpdateState>(&raw).ok())
        .unwrap_or_default()
}

fn save_state(path: &Path, state: &PersistedUpdateState) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|err| format!("创建热更目录失败：{err}"))?;
    }
    let json =
        serde_json::to_string_pretty(state).map_err(|err| format!("序列化更新状态失败：{err}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|err| format!("写入更新状态失败：{err}"))?;
    if path.exists() {
        let _ = fs::remove_file(path);
    }
    fs::rename(&tmp_path, path).map_err(|err| format!("保存更新状态失败：{err}"))
}

fn prune_old_versions(updates_dir: &Path, state: &PersistedUpdateState) {
    let versions_root = updates_dir.join(VERSIONS_DIR_NAME);
    let Ok(entries) = fs::read_dir(&versions_root) else {
        return;
    };

    let keep_names: Vec<String> = [
        state.active_version.as_deref(),
        state.last_confirmed_version.as_deref(),
        state.pending_version.as_deref(),
    ]
    .into_iter()
    .flatten()
    .map(sanitize_version_segment)
    .collect();

    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !keep_names.iter().any(|k| k == &name) {
            let path = entry.path();
            if path.is_dir() {
                let _ = fs::remove_dir_all(path);
            } else {
                let _ = fs::remove_file(path);
            }
        }
    }
}

fn parse_semver_tuple(raw: &str) -> (u64, u64, u64) {
    let core = raw
        .trim()
        .trim_start_matches('v')
        .trim_start_matches('V')
        .split(['-', '+'])
        .next()
        .unwrap_or("");
    let mut parts = core.split('.');
    let major = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    (major, minor, patch)
}

fn parse_strict_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let core = raw
        .trim()
        .trim_start_matches('v')
        .trim_start_matches('V')
        .split(['-', '+'])
        .next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next()?.parse::<u64>().ok()?;
    let patch = parts.next()?.parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

fn validate_https_download_url(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() || trimmed.chars().any(|c| c.is_control()) {
        return None;
    }
    let parsed = reqwest::Url::parse(trimmed).ok()?;
    if parsed.scheme() != "https" || parsed.host_str().is_none() {
        return None;
    }
    Some(parsed.to_string())
}

fn evaluate_shell_update(
    latest_shell_version: Option<&str>,
    shell_download_url: Option<&str>,
) -> (bool, Option<String>, Option<String>) {
    let normalized_latest = latest_shell_version
        .map(|v| v.trim().trim_start_matches(['v', 'V']).to_string())
        .filter(|v| !v.is_empty());
    let valid_download_url = validate_https_download_url(shell_download_url);

    let shell_update_available = match (
        normalized_latest.as_deref().and_then(parse_strict_semver),
        parse_strict_semver(SHELL_VERSION),
    ) {
        (Some(remote), Some(current)) => remote > current && valid_download_url.is_some(),
        _ => false,
    };

    (shell_update_available, normalized_latest, valid_download_url)
}

fn is_shell_version_compatible(min_shell_version: &str) -> bool {
    parse_semver_tuple(SHELL_VERSION) >= parse_semver_tuple(min_shell_version)
}

/// 将 ISO-8601 北京时间（如 `2027-01-03T00:25:12+08:00`）或 buildId 中的 14 位时间戳
/// 规范化为可按字典序精确比较的 `YYYYMMDDHHmmss` 字符串。
fn parse_compact_beijing_timestamp(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    // 1. 优先匹配 ISO-8601 前缀 YYYY-MM-DDTHH:MM:SS（全站统一 UTC+8 北京时间）
    if trimmed.len() >= 19 {
        let bytes = trimmed.as_bytes();
        if bytes[4] == b'-'
            && bytes[7] == b'-'
            && (bytes[10] == b'T' || bytes[10] == b' ')
            && bytes[13] == b':'
            && bytes[16] == b':'
        {
            let digits: String = trimmed[..19]
                .chars()
                .filter(|c| c.is_ascii_digit())
                .collect();
            if digits.len() == 14 {
                return Some(digits);
            }
        }
    }

    // 2. 兼容 buildId 格式（如 `0.2.0-20270103002512-abc1234`）中的 14 位连续数字段
    for seg in trimmed.split(['-', '_', '+']) {
        if seg.len() == 14 && seg.bytes().all(|b| b.is_ascii_digit()) {
            return Some(seg.to_string());
        }
    }

    None
}

fn parse_version_date_yyyymmdd(version: &str) -> Option<String> {
    let trimmed = version.trim();
    if trimmed.len() >= 10 {
        let bytes = trimmed.as_bytes();
        if bytes[4] == b'.' && bytes[7] == b'.' {
            let digits: String = trimmed[..10]
                .chars()
                .filter(|c| c.is_ascii_digit())
                .collect();
            if digits.len() == 8 {
                return Some(digits);
            }
        }
    }
    None
}

fn parse_frontend_meta_from_json(
    bytes: &[u8],
    fallback_semver: (u64, u64, u64),
) -> Option<FrontendBuildMeta> {
    let parsed = serde_json::from_slice::<FrontendVersionJson>(bytes).ok()?;
    let semver = parse_strict_semver(&parsed.build_id).unwrap_or(fallback_semver);
    let built_at_compact = parse_compact_beijing_timestamp(&parsed.built_at)
        .or_else(|| parse_compact_beijing_timestamp(&parsed.build_id));
    Some(FrontendBuildMeta {
        semver,
        built_at_compact,
    })
}

fn read_embedded_frontend_meta(app: &AppHandle) -> FrontendBuildMeta {
    let shell_semver = parse_semver_tuple(SHELL_VERSION);
    if let Some(asset) = app.asset_resolver().get("version.json".to_string()) {
        if let Some(meta) = parse_frontend_meta_from_json(&asset.bytes, shell_semver) {
            return meta;
        }
    }
    FrontendBuildMeta {
        semver: shell_semver,
        built_at_compact: None,
    }
}

fn read_disk_frontend_meta(dir: &Path) -> Option<FrontendBuildMeta> {
    let bytes = fs::read(dir.join("version.json")).ok()?;
    let parsed = serde_json::from_slice::<FrontendVersionJson>(&bytes).ok()?;
    let semver = parse_strict_semver(&parsed.build_id)?;
    let built_at_compact = parse_compact_beijing_timestamp(&parsed.built_at)
        .or_else(|| parse_compact_beijing_timestamp(&parsed.build_id));
    Some(FrontendBuildMeta {
        semver,
        built_at_compact,
    })
}

/// 判断磁盘热更目录中的前端包是否严格新于当前 `.exe` 内置 `dist`：
/// 1. 优先按 SemVer 对比（如旧热更 `0.1.0` < 新壳内置 `0.2.0` 时直接判为过期）；
/// 2. SemVer 相同时按北京时间构建时间戳对比（仅当热更包构建时间严格晚于内置前端时才启用）；
/// 3. 无 `version.json` 的极老热更包，若外壳版本已升级或日期不晚于内置构建日则判为过期。
fn is_disk_version_newer_than_embedded(
    updates_dir: &Path,
    version: &str,
    embedded: &FrontendBuildMeta,
    prev_shell_version: Option<&str>,
) -> bool {
    let dir = version_dir(updates_dir, version);
    if let Some(disk_meta) = read_disk_frontend_meta(&dir) {
        if disk_meta.semver != embedded.semver {
            return disk_meta.semver > embedded.semver;
        }
        return match (
            disk_meta.built_at_compact.as_deref(),
            embedded.built_at_compact.as_deref(),
        ) {
            (Some(disk_ts), Some(embedded_ts)) => disk_ts > embedded_ts,
            (Some(_), None) => true,
            (None, Some(_)) => false,
            (None, None) => true,
        };
    }

    // 磁盘热更包缺少 version.json（极早期缓存）：若外壳版本已提升则一律优先内置前端
    let prev_semver = prev_shell_version
        .map(parse_semver_tuple)
        .unwrap_or((0, 1, 0));
    if embedded.semver > prev_semver {
        return false;
    }

    if let (Some(disk_day), Some(embedded_ts)) = (
        parse_version_date_yyyymmdd(version),
        embedded.built_at_compact.as_deref(),
    ) {
        if embedded_ts.len() >= 8 {
            return disk_day.as_str() > &embedded_ts[..8];
        }
    }

    false
}

fn is_remote_manifest_older_or_equal_embedded(
    manifest: &UpdateManifest,
    embedded: &FrontendBuildMeta,
) -> bool {
    let Some(embedded_ts) = embedded.built_at_compact.as_deref() else {
        return false;
    };
    let Some(remote_ts) = parse_compact_beijing_timestamp(&manifest.published_at) else {
        return false;
    };
    remote_ts.as_str() <= embedded_ts
}

enum HttpFailure {
    HttpStatus(u16),
    Network(String),
    Body(String),
}

impl HttpFailure {
    fn describe(&self) -> String {
        match self {
            HttpFailure::HttpStatus(code) => format!("HTTP {code}"),
            HttpFailure::Network(msg) => msg.clone(),
            HttpFailure::Body(msg) => format!("读取响应失败（{msg}）"),
        }
    }
}

async fn request_bytes_once(
    url: &str,
    no_proxy: bool,
    timeout: Duration,
    accept: &str,
) -> Result<Vec<u8>, HttpFailure> {
    let mut builder = reqwest::Client::builder()
        .timeout(timeout)
        .connect_timeout(CONNECT_TIMEOUT)
        .user_agent(USER_AGENT);

    if no_proxy {
        builder = builder.no_proxy();
    }

    let client = builder
        .build()
        .map_err(|err| HttpFailure::Network(format!("HTTP 客户端初始化失败：{err}")))?;

    let response = client
        .get(url)
        .header(reqwest::header::ACCEPT, accept)
        .header(reqwest::header::CACHE_CONTROL, "no-cache")
        .send()
        .await
        .map_err(|err| {
            if err.is_timeout() {
                HttpFailure::Network(format!("请求超时（超过 {} 秒）", timeout.as_secs()))
            } else {
                HttpFailure::Network(format!("网络异常：{err}"))
            }
        })?;

    let status = response.status();
    if !status.is_success() {
        return Err(HttpFailure::HttpStatus(status.as_u16()));
    }

    if let Some(len) = response.content_length() {
        if len as usize > MAX_BUNDLE_BYTES {
            return Err(HttpFailure::Body("更新包体积超出安全上限".to_string()));
        }
    }

    let bytes = response
        .bytes()
        .await
        .map_err(|err| HttpFailure::Body(err.to_string()))?;

    if bytes.len() > MAX_BUNDLE_BYTES {
        return Err(HttpFailure::Body("更新包体积超出安全上限".to_string()));
    }

    Ok(bytes.to_vec())
}

async fn request_bytes_with_fallback(
    url: &str,
    direct_mode: bool,
    timeout: Duration,
    accept: &str,
) -> Result<Vec<u8>, String> {
    if direct_mode {
        match request_bytes_once(url, true, timeout, accept).await {
            Ok(bytes) => Ok(bytes),
            Err(HttpFailure::Network(direct_err)) => {
                match request_bytes_once(url, false, timeout, accept).await {
                    Ok(bytes) => Ok(bytes),
                    Err(proxy_err) => Err(format!(
                        "直连失败（{direct_err}），系统代理重试失败（{}）",
                        proxy_err.describe()
                    )),
                }
            }
            Err(err) => Err(err.describe()),
        }
    } else {
        match request_bytes_once(url, false, timeout, accept).await {
            Ok(bytes) => Ok(bytes),
            Err(primary_err @ (HttpFailure::HttpStatus(403) | HttpFailure::Network(_))) => {
                match request_bytes_once(url, true, timeout, accept).await {
                    Ok(bytes) => Ok(bytes),
                    Err(direct_err) => Err(format!(
                        "系统代理请求失败（{}），无代理直连重试失败（{}）",
                        primary_err.describe(),
                        direct_err.describe()
                    )),
                }
            }
            Err(err) => Err(err.describe()),
        }
    }
}

fn resolve_bundle_urls(manifest_url: &str, bundle_url: &str) -> Vec<String> {
    let mut urls = Vec::new();
    let trimmed = bundle_url.trim();
    if trimmed.is_empty() {
        return urls;
    }

    if let Ok(base) = reqwest::Url::parse(manifest_url) {
        if let Ok(joined) = base.join(trimmed) {
            urls.push(joined.to_string());
        }
    }

    // 若 bundleUrl 为相对路径，把备用镜像同路径也加入兜底下载列表
    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        for mirror in MANIFEST_URLS {
            if mirror == manifest_url {
                continue;
            }
            if let Ok(base) = reqwest::Url::parse(mirror) {
                if let Ok(joined) = base.join(trimmed) {
                    let s = joined.to_string();
                    if !urls.contains(&s) {
                        urls.push(s);
                    }
                }
            }
        }
    }

    urls
}

fn compute_sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    let mut out = String::with_capacity(digest.len() * 2);
    for b in digest {
        use std::fmt::Write;
        let _ = write!(&mut out, "{b:02x}");
    }
    out
}

fn extract_zip_safely(zip_bytes: &[u8], dest_dir: &Path) -> Result<(), String> {
    if dest_dir.exists() {
        fs::remove_dir_all(dest_dir).map_err(|err| format!("清理临时解压目录失败：{err}"))?;
    }
    fs::create_dir_all(dest_dir).map_err(|err| format!("创建临时解压目录失败：{err}"))?;

    let cursor = Cursor::new(zip_bytes);
    let mut archive =
        zip::ZipArchive::new(cursor).map_err(|err| format!("更新包压缩格式无效：{err}"))?;

    let mut total_unpacked: usize = 0;

    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|err| format!("读取压缩条目失败：{err}"))?;
        let Some(rel_path) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            return Err("检测到非法压缩路径，已中止解压".to_string());
        };

        let out_path = dest_dir.join(&rel_path);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|err| format!("创建子目录失败：{err}"))?;
            continue;
        }

        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent).map_err(|err| format!("创建文件父目录失败：{err}"))?;
        }

        let mut buf = Vec::new();
        entry
            .read_to_end(&mut buf)
            .map_err(|err| format!("解压文件内容失败：{err}"))?;

        total_unpacked = total_unpacked.saturating_add(buf.len());
        if total_unpacked > MAX_BUNDLE_BYTES * 2 {
            return Err("解压后体积超出安全上限，已中止".to_string());
        }

        fs::write(&out_path, &buf).map_err(|err| format!("写入解压文件失败：{err}"))?;
    }

    if !dest_dir.join("index.html").is_file() {
        return Err("更新包缺少入口文件 index.html".to_string());
    }

    Ok(())
}

pub fn serve_solwatch_protocol(
    manager: Option<Arc<HotUpdateManager>>,
    app: &AppHandle,
    request: tauri::http::Request<Vec<u8>>,
) -> tauri::http::Response<Vec<u8>> {
    let raw_path = request.uri().path();
    let mut rel_path = normalize_request_path(raw_path);
    if rel_path.is_empty() {
        rel_path = "index.html".to_string();
    }

    let active_root = manager.and_then(|m| m.active_root());

    if let Some(root_dir) = active_root {
        if let Some((bytes, resolved_rel)) = read_from_disk_root(&root_dir, &rel_path) {
            return build_asset_response(bytes, &resolved_rel);
        }
    }

    // 回退至 .exe 内置 dist 资源
    let resolver = app.asset_resolver();
    if let Some(asset) = resolver.get(rel_path.clone()) {
        return build_raw_response(200, &asset.mime_type, asset.bytes, &rel_path);
    }

    if !has_file_extension(&rel_path) {
        if let Some(asset) = resolver.get("index.html".to_string()) {
            return build_raw_response(200, &asset.mime_type, asset.bytes, "index.html");
        }
    }

    tauri::http::Response::builder()
        .status(404)
        .header(tauri::http::header::CONTENT_TYPE, "text/plain; charset=utf-8")
        .body(b"Not Found".to_vec())
        .unwrap()
}

fn normalize_request_path(raw: &str) -> String {
    let trimmed = raw.trim_start_matches('/');
    let mut segments = Vec::new();
    for comp in Path::new(trimmed).components() {
        if let Component::Normal(seg) = comp {
            let s = seg.to_string_lossy();
            if !s.is_empty() {
                segments.push(s.to_string());
            }
        }
    }
    segments.join("/")
}

fn has_file_extension(rel_path: &str) -> bool {
    Path::new(rel_path)
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.contains('.'))
}

fn read_from_disk_root(root_dir: &Path, rel_path: &str) -> Option<(Vec<u8>, String)> {
    let try_paths: Vec<String> = {
        let mut list = vec![rel_path.to_string()];
        if let Some(stripped) = rel_path.strip_prefix("solwatch/") {
            if !stripped.is_empty() {
                list.push(stripped.to_string());
            }
        }
        if !has_file_extension(rel_path) && rel_path != "index.html" {
            list.push("index.html".to_string());
        }
        list
    };

    let canonical_root = fs::canonicalize(root_dir).ok()?;

    for candidate_rel in try_paths {
        let candidate = root_dir.join(&candidate_rel);
        if !candidate.is_file() {
            continue;
        }
        let Ok(canonical_file) = fs::canonicalize(&candidate) else {
            continue;
        };
        if !canonical_file.starts_with(&canonical_root) {
            continue;
        }
        if let Ok(bytes) = fs::read(&canonical_file) {
            return Some((bytes, candidate_rel));
        }
    }

    None
}

fn guess_mime_type(rel_path: &str) -> &'static str {
    let ext = Path::new(rel_path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase());
    match ext.as_deref() {
        Some("html") | Some("htm") => "text/html; charset=utf-8",
        Some("js") | Some("mjs") | Some("cjs") => "application/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("json") => "application/json; charset=utf-8",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("ico") => "image/x-icon",
        Some("woff2") => "font/woff2",
        Some("woff") => "font/woff",
        Some("ttf") => "font/ttf",
        Some("wasm") => "application/wasm",
        Some("txt") => "text/plain; charset=utf-8",
        Some("xml") => "application/xml; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn build_asset_response(bytes: Vec<u8>, rel_path: &str) -> tauri::http::Response<Vec<u8>> {
    let mime = guess_mime_type(rel_path);
    build_raw_response(200, mime, bytes, rel_path)
}

fn build_raw_response(
    status: u16,
    mime: &str,
    bytes: Vec<u8>,
    rel_path: &str,
) -> tauri::http::Response<Vec<u8>> {
    let cache_control = if rel_path.ends_with(".html") || rel_path == "index.html" {
        "no-cache, no-store, must-revalidate"
    } else if rel_path.starts_with("assets/") {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    };

    tauri::http::Response::builder()
        .status(status)
        .header(tauri::http::header::CONTENT_TYPE, mime)
        .header(tauri::http::header::CACHE_CONTROL, cache_control)
        .body(bytes)
        .unwrap()
}

#[tauri::command]
pub async fn check_hot_update(
    manager: State<'_, Arc<HotUpdateManager>>,
    direct_mode: Option<bool>,
) -> Result<CheckHotUpdateResult, String> {
    let direct = direct_mode.unwrap_or(false);
    let mut errors = Vec::new();
    let mut fetched: Option<(UpdateManifest, String)> = None;

    for url in MANIFEST_URLS {
        match request_bytes_with_fallback(url, direct, MANIFEST_TIMEOUT, "application/json").await {
            Ok(bytes) => match serde_json::from_slice::<UpdateManifest>(&bytes) {
                Ok(manifest) => {
                    if manifest.version.trim().is_empty()
                        || manifest.sha256.trim().is_empty()
                        || manifest.bundle_url.trim().is_empty()
                    {
                        errors.push(format!("{url}（清单字段不完整）"));
                        continue;
                    }
                    fetched = Some((manifest, url.to_string()));
                    break;
                }
                Err(err) => {
                    errors.push(format!("{url}（清单 JSON 解析失败：{err}）"));
                }
            },
            Err(err) => {
                errors.push(format!("{url}（{err}）"));
            }
        }
    }

    let Some((manifest, source_url)) = fetched else {
        return Err(format!("无法获取更新清单：{}", errors.join("；")));
    };

    let (shell_update_available, latest_shell_version, shell_download_url) = evaluate_shell_update(
        manifest.latest_shell_version.as_deref(),
        manifest.shell_download_url.as_deref(),
    );

    {
        let mut release = manager.shell_release.lock().unwrap();
        release.latest_shell_version = latest_shell_version.clone();
        release.shell_download_url = shell_download_url.clone();
    }

    let (active_version, pending_version, is_blacklisted) = {
        let state = manager.state.lock().unwrap();
        (
            state.active_version.clone(),
            state.pending_version.clone(),
            state.blacklisted_versions.contains(&manifest.version),
        )
    };

    if !is_shell_version_compatible(&manifest.min_shell_version) {
        return Ok(CheckHotUpdateResult {
            status: "shell_update_required".to_string(),
            has_update: false,
            shell_update_required: true,
            shell_update_available,
            latest_shell_version,
            shell_download_url,
            current_shell_version: SHELL_VERSION.to_string(),
            active_version,
            pending_version,
            resolved_bundle_urls: Vec::new(),
            message: Some(format!(
                "新版前端需要桌面端外壳 v{} 及以上（当前 v{}）",
                manifest.min_shell_version, SHELL_VERSION
            )),
            manifest: Some(manifest),
            source_url: Some(source_url),
        });
    }

    if is_blacklisted {
        return Ok(CheckHotUpdateResult {
            status: "blacklisted".to_string(),
            has_update: false,
            shell_update_required: false,
            shell_update_available,
            latest_shell_version,
            shell_download_url,
            current_shell_version: SHELL_VERSION.to_string(),
            active_version,
            pending_version,
            resolved_bundle_urls: Vec::new(),
            message: Some(format!(
                "版本 {} 上次启动异常，已自动跳过",
                manifest.version
            )),
            manifest: Some(manifest),
            source_url: Some(source_url),
        });
    }

    if active_version.as_deref() == Some(manifest.version.as_str()) {
        return Ok(CheckHotUpdateResult {
            status: "up_to_date".to_string(),
            has_update: false,
            shell_update_required: false,
            shell_update_available,
            latest_shell_version,
            shell_download_url,
            current_shell_version: SHELL_VERSION.to_string(),
            active_version,
            pending_version,
            resolved_bundle_urls: Vec::new(),
            message: Some("当前已是最新前端版本".to_string()),
            manifest: Some(manifest),
            source_url: Some(source_url),
        });
    }

    if active_version.is_none()
        && is_remote_manifest_older_or_equal_embedded(&manifest, &manager.embedded_meta)
    {
        return Ok(CheckHotUpdateResult {
            status: "up_to_date".to_string(),
            has_update: false,
            shell_update_required: false,
            shell_update_available,
            latest_shell_version,
            shell_download_url,
            current_shell_version: SHELL_VERSION.to_string(),
            active_version,
            pending_version,
            resolved_bundle_urls: Vec::new(),
            message: Some("当前内置版本已是最新前端版本".to_string()),
            manifest: Some(manifest),
            source_url: Some(source_url),
        });
    }

    if pending_version.as_deref() == Some(manifest.version.as_str())
        && is_valid_version_dir(&manager.updates_dir, &manifest.version)
    {
        return Ok(CheckHotUpdateResult {
            status: "already_staged".to_string(),
            has_update: false,
            shell_update_required: false,
            shell_update_available,
            latest_shell_version,
            shell_download_url,
            current_shell_version: SHELL_VERSION.to_string(),
            active_version,
            pending_version,
            resolved_bundle_urls: Vec::new(),
            message: Some("新版本已就绪，点击刷新即可生效".to_string()),
            manifest: Some(manifest),
            source_url: Some(source_url),
        });
    }

    let resolved_bundle_urls = resolve_bundle_urls(&source_url, &manifest.bundle_url);
    if resolved_bundle_urls.is_empty() {
        return Err("更新清单中的 bundleUrl 无效".to_string());
    }

    Ok(CheckHotUpdateResult {
        status: "update_available".to_string(),
        has_update: true,
        shell_update_required: false,
        shell_update_available,
        latest_shell_version,
        shell_download_url,
        current_shell_version: SHELL_VERSION.to_string(),
        active_version,
        pending_version,
        manifest: Some(manifest),
        source_url: Some(source_url),
        resolved_bundle_urls,
        message: Some("发现新版前端资源".to_string()),
    })
}

#[tauri::command]
pub async fn download_and_stage_update(
    manager: State<'_, Arc<HotUpdateManager>>,
    manifest: UpdateManifest,
    resolved_bundle_urls: Vec<String>,
    direct_mode: Option<bool>,
) -> Result<StageUpdateResult, String> {
    if !is_shell_version_compatible(&manifest.min_shell_version) {
        return Err(format!(
            "当前外壳版本 v{} 低于最低要求 v{}",
            SHELL_VERSION, manifest.min_shell_version
        ));
    }

    {
        let state = manager.state.lock().unwrap();
        if state.blacklisted_versions.contains(&manifest.version) {
            return Err("该版本位于回滚黑名单中，已拒绝安装".to_string());
        }
    }

    let candidate_urls = if resolved_bundle_urls.is_empty() {
        resolve_bundle_urls(MANIFEST_URLS[0], &manifest.bundle_url)
    } else {
        resolved_bundle_urls
    };

    if candidate_urls.is_empty() {
        return Err("缺少可用的更新包下载地址".to_string());
    }

    let direct = direct_mode.unwrap_or(false);
    let mut download_errors = Vec::new();
    let mut bundle_bytes: Option<Vec<u8>> = None;

    for url in &candidate_urls {
        match request_bytes_with_fallback(url, direct, BUNDLE_TIMEOUT, "application/zip, */*").await
        {
            Ok(bytes) => {
                bundle_bytes = Some(bytes);
                break;
            }
            Err(err) => {
                download_errors.push(format!("{url}（{err}）"));
            }
        }
    }

    let Some(bytes) = bundle_bytes else {
        return Err(format!("下载更新包失败：{}", download_errors.join("；")));
    };

    let actual_sha256 = compute_sha256_hex(&bytes);
    let expected_sha256 = manifest.sha256.trim().to_ascii_lowercase();
    if actual_sha256 != expected_sha256 {
        return Err(format!(
            "更新包 SHA-256 校验不一致（期望 {}，实际 {}）",
            &expected_sha256[..expected_sha256.len().min(12)],
            &actual_sha256[..actual_sha256.len().min(12)]
        ));
    }

    let sanitized = sanitize_version_segment(&manifest.version);
    let versions_root = manager.updates_dir.join(VERSIONS_DIR_NAME);
    fs::create_dir_all(&versions_root).map_err(|err| format!("创建版本目录失败：{err}"))?;

    let tmp_dir = versions_root.join(format!(".staging-{sanitized}"));
    let final_dir = versions_root.join(&sanitized);

    extract_zip_safely(&bytes, &tmp_dir)?;

    if final_dir.exists() {
        fs::remove_dir_all(&final_dir).map_err(|err| format!("替换旧版本目录失败：{err}"))?;
    }
    fs::rename(&tmp_dir, &final_dir).map_err(|err| format!("提交新版本目录失败：{err}"))?;

    {
        let mut state = manager.state.lock().unwrap();
        state.pending_version = Some(manifest.version.clone());
        state.pending_published_at = Some(manifest.published_at.clone());
        save_state(&manager.state_path(), &state)?;
    }

    Ok(StageUpdateResult {
        staged_version: manifest.version,
        published_at: manifest.published_at,
        status_snapshot: manager.status_snapshot(),
    })
}

#[tauri::command]
pub fn confirm_frontend_ready(
    manager: State<'_, Arc<HotUpdateManager>>,
) -> Result<UpdateStatusSnapshot, String> {
    manager.confirm_ready()
}

#[tauri::command]
pub fn get_update_status(
    manager: State<'_, Arc<HotUpdateManager>>,
) -> Result<UpdateStatusSnapshot, String> {
    Ok(manager.status_snapshot())
}

#[tauri::command]
pub fn apply_pending_update(
    manager: State<'_, Arc<HotUpdateManager>>,
) -> Result<UpdateStatusSnapshot, String> {
    manager.apply_pending()
}
