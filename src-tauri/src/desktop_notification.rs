use serde::Serialize;
use tauri::AppHandle;

pub const APP_AUMID: &str = "com.solwatch.desktop";
#[cfg(target_os = "windows")]
const APP_DISPLAY_NAME: &str = "Solwatch - 观星台";
#[cfg(target_os = "windows")]
const NOTIFICATION_ICON_BYTES: &[u8] = include_bytes!("../icons/128x128.png");
#[cfg(target_os = "windows")]
const NOTIFICATION_ICON_FILE_NAME: &str = "notification-icon.png";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopNotificationStatus {
    pub supported: bool,
    pub ready: bool,
    pub permission: &'static str,
    pub platform: &'static str,
    pub aumid: String,
    pub aumid_registered: bool,
    pub message: Option<String>,
}

#[cfg(target_os = "windows")]
fn ensure_notification_icon_path(app: &AppHandle) -> Option<String> {
    use std::fs;
    use std::path::PathBuf;
    use tauri::Manager;

    let mut candidate_dirs: Vec<PathBuf> = Vec::new();
    if let Ok(local_dir) = app.path().app_local_data_dir() {
        candidate_dirs.push(local_dir);
    }
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            candidate_dirs.push(exe_dir.join("solwatch-data"));
        }
    }
    candidate_dirs.push(std::env::temp_dir().join("solwatch-desktop"));

    for dir in candidate_dirs {
        if fs::create_dir_all(&dir).is_err() {
            continue;
        }
        let icon_path = dir.join(NOTIFICATION_ICON_FILE_NAME);
        let needs_write = match fs::metadata(&icon_path) {
            Ok(meta) => meta.len() != NOTIFICATION_ICON_BYTES.len() as u64,
            Err(_) => true,
        };
        if needs_write {
            if fs::write(&icon_path, NOTIFICATION_ICON_BYTES).is_err() {
                continue;
            }
        }
        if let Some(path_str) = icon_path.to_str() {
            return Some(path_str.to_string());
        }
    }

    None
}

/// 在当前用户注册表（HKCU）轻量自注册 AUMID，无需管理员权限。
/// 任何读写异常均安全降级，绝不中断软件启动或运行。
#[cfg(target_os = "windows")]
pub fn ensure_aumid_registered(app: &AppHandle) -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let subkey_path = format!(r"Software\Classes\AppUserModelId\{APP_AUMID}");
    let (key, _) = hkcu
        .create_subkey(&subkey_path)
        .map_err(|err| format!("写入 HKCU AUMID 注册表键失败：{err}"))?;

    let current_name: Result<String, _> = key.get_value("DisplayName");
    if current_name.ok().as_deref() != Some(APP_DISPLAY_NAME) {
        key.set_value("DisplayName", &APP_DISPLAY_NAME)
            .map_err(|err| format!("写入 AUMID DisplayName 失败：{err}"))?;
    }

    if let Some(icon_uri) = ensure_notification_icon_path(app) {
        let current_icon: Result<String, _> = key.get_value("IconUri");
        if current_icon.ok().as_deref() != Some(icon_uri.as_str()) {
            let _ = key.set_value("IconUri", &icon_uri);
        }
    }

    Ok(())
}

#[cfg(not(target_os = "windows"))]
pub fn ensure_aumid_registered(_app: &AppHandle) -> Result<(), String> {
    Ok(())
}

#[tauri::command]
pub fn get_desktop_notification_status(app: AppHandle) -> DesktopNotificationStatus {
    #[cfg(target_os = "windows")]
    {
        match ensure_aumid_registered(&app) {
            Ok(()) => DesktopNotificationStatus {
                supported: true,
                ready: true,
                permission: "granted",
                platform: "windows",
                aumid: APP_AUMID.to_string(),
                aumid_registered: true,
                message: None,
            },
            Err(err) => {
                eprintln!("[desktop_notification] AUMID 自注册降级: {err}");
                DesktopNotificationStatus {
                    supported: true,
                    ready: true,
                    permission: "granted",
                    platform: "windows",
                    aumid: APP_AUMID.to_string(),
                    aumid_registered: false,
                    message: Some(err),
                }
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        DesktopNotificationStatus {
            supported: false,
            ready: false,
            permission: "unsupported",
            platform: std::env::consts::OS,
            aumid: APP_AUMID.to_string(),
            aumid_registered: false,
            message: Some("当前桌面端平台暂未接入原生系统通知".to_string()),
        }
    }
}

#[tauri::command]
pub fn send_desktop_notification(
    app: AppHandle,
    title: String,
    body: String,
) -> Result<(), String> {
    let trimmed_title = title.trim();
    let trimmed_body = body.trim();
    if trimmed_title.is_empty() && trimmed_body.is_empty() {
        return Err("通知标题与正文均为空，已取消发送".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        if let Err(err) = ensure_aumid_registered(&app) {
            eprintln!("[desktop_notification] 发送前 AUMID 校验降级: {err}");
        }

        let effective_title = if trimmed_title.is_empty() {
            APP_DISPLAY_NAME
        } else {
            trimmed_title
        };

        let mut toast = tauri_winrt_notification::Toast::new(APP_AUMID)
            .title(effective_title)
            // 由前端 Web Audio / 自定义音效统一接管提示音与静音开关，避免叠加系统默认叮咚声
            .sound(None);

        if !trimmed_body.is_empty() {
            toast = toast.text1(trimmed_body);
        }

        toast
            .show()
            .map_err(|err| format!("Windows 原生通知发送失败：{err}"))?;

        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
        Err("当前桌面端平台暂未接入原生系统通知".to_string())
    }
}
