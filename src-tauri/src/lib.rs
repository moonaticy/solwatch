mod desktop_notification;
mod hot_update;

use std::sync::{Arc, OnceLock};
use std::time::Duration;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

const OFFICIAL_WORLDSTATE_URL: &str = "https://api.warframe.com/cdn/worldState.php";
const WORLDSTATE_TIMEOUT: Duration = Duration::from_secs(12);
const WORLDSTATE_CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const USER_AGENT: &str = "Solwatch/1.0";

#[cfg(any(windows, target_os = "android"))]
const SOLWATCH_ENTRY_URL: &str = "http://solwatch.localhost/";
#[cfg(not(any(windows, target_os = "android")))]
const SOLWATCH_ENTRY_URL: &str = "solwatch://localhost/";

enum FetchFailure {
    HttpStatus(u16),
    Network(String),
    Body(String),
}

impl FetchFailure {
    fn describe(&self) -> String {
        match self {
            FetchFailure::HttpStatus(code) => format!("接口响应异常（HTTP {code}）"),
            FetchFailure::Network(msg) => msg.clone(),
            FetchFailure::Body(msg) => format!("响应内容读取失败（{msg}）"),
        }
    }
}

async fn request_worldstate(no_proxy: bool) -> Result<String, FetchFailure> {
    let mut builder = reqwest::Client::builder()
        .timeout(WORLDSTATE_TIMEOUT)
        .connect_timeout(WORLDSTATE_CONNECT_TIMEOUT)
        .user_agent(USER_AGENT);

    if no_proxy {
        builder = builder.no_proxy();
    }

    let client = builder
        .build()
        .map_err(|err| FetchFailure::Network(format!("HTTP 客户端初始化失败：{err}")))?;

    let response = client
        .get(OFFICIAL_WORLDSTATE_URL)
        .header(reqwest::header::ACCEPT, "application/json")
        .send()
        .await
        .map_err(|err| {
            if err.is_timeout() {
                FetchFailure::Network(format!(
                    "请求超时（超过 {} 秒未响应）",
                    WORLDSTATE_TIMEOUT.as_secs()
                ))
            } else {
                FetchFailure::Network(format!("网络请求失败：{err}"))
            }
        })?;

    let status = response.status();
    if !status.is_success() {
        return Err(FetchFailure::HttpStatus(status.as_u16()));
    }

    response
        .text()
        .await
        .map_err(|err| FetchFailure::Body(err.to_string()))
}

#[tauri::command]
async fn fetch_worldstate(direct_mode: bool) -> Result<String, String> {
    if direct_mode {
        match request_worldstate(true).await {
            Ok(body) => Ok(body),
            Err(FetchFailure::Network(direct_err)) => match request_worldstate(false).await {
                Ok(body) => Ok(body),
                Err(fallback_err) => Err(format!(
                    "直连官方源失败（{direct_err}），跟随系统代理重试亦失败（{}）",
                    fallback_err.describe()
                )),
            },
            Err(err) => Err(err.describe()),
        }
    } else {
        match request_worldstate(false).await {
            Ok(body) => Ok(body),
            Err(primary_err @ (FetchFailure::HttpStatus(403) | FetchFailure::Network(_))) => {
                match request_worldstate(true).await {
                    Ok(body) => Ok(body),
                    Err(direct_err) => Err(format!(
                        "系统代理请求失败（{}），无代理直连重试亦失败（{}）",
                        primary_err.describe(),
                        direct_err.describe()
                    )),
                }
            }
            Err(err) => Err(err.describe()),
        }
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.is_empty() || trimmed.contains('"') || trimmed.chars().any(|c| c.is_control()) {
        return Err("外部链接格式无效".to_string());
    }

    let parsed = tauri::Url::parse(trimmed).map_err(|_| "外部链接解析失败".to_string())?;
    if parsed.scheme() != "https" || parsed.host_str().is_none() {
        return Err("出于安全限制，仅允许打开 https:// 链接".to_string());
    }

    let safe_url = parsed.as_str();

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", safe_url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|err| format!("调用系统浏览器失败：{err}"))?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(safe_url)
            .spawn()
            .map_err(|err| format!("调用系统浏览器失败：{err}"))?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(safe_url)
            .spawn()
            .map_err(|err| format!("调用系统浏览器失败：{err}"))?;
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let protocol_manager_slot: Arc<OnceLock<Arc<hot_update::HotUpdateManager>>> =
        Arc::new(OnceLock::new());
    let protocol_slot_clone = Arc::clone(&protocol_manager_slot);

    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .register_uri_scheme_protocol("solwatch", move |ctx, request| {
            let manager = protocol_slot_clone.get().cloned();
            hot_update::serve_solwatch_protocol(manager, ctx.app_handle(), request)
        })
        .setup(move |app| {
            // 便携版 Windows 端轻量自注册 HKCU AUMID（失败安全降级，绝不阻断启动）
            if let Err(err) = desktop_notification::ensure_aumid_registered(app.handle()) {
                eprintln!("[desktop_notification] 启动阶段 AUMID 自注册降级: {err}");
            }

            let manager = Arc::new(hot_update::HotUpdateManager::initialize(app.handle()));
            let _ = protocol_manager_slot.set(Arc::clone(&manager));
            app.manage(manager);

            // 使用固定 Origin 的 solwatch:// 自定义协议加载前端（开发态仍连接 Vite devUrl）
            let mut win_cfg = app
                .config()
                .app
                .windows
                .first()
                .cloned()
                .expect("missing main window configuration");
            win_cfg.create = true;

            if !cfg!(dev) {
                let entry_url = tauri::Url::parse(SOLWATCH_ENTRY_URL)
                    .expect("invalid solwatch custom protocol URL");
                win_cfg.url = WebviewUrl::CustomProtocol(entry_url);
            }

            WebviewWindowBuilder::from_config(app.handle(), &win_cfg)?.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            fetch_worldstate,
            open_external_url,
            desktop_notification::get_desktop_notification_status,
            desktop_notification::send_desktop_notification,
            hot_update::check_hot_update,
            hot_update::download_and_stage_update,
            hot_update::confirm_frontend_ready,
            hot_update::get_update_status,
            hot_update::apply_pending_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Solwatch desktop application");
}
