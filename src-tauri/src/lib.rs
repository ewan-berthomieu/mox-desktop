pub mod auth;
pub mod brain;
pub mod client;
pub mod mcp_bridge;
pub mod phone_hub;
pub mod projects;
pub mod server;
pub mod services;
pub mod sse;
pub mod telemetry;

use auth::{CompanionAuth, PairingQRResponse};
use base64::Engine;
use brain::{BrainDatabase, NOTIFICATION_RETENTION_SECS};
use client::{profile_prefix, MoxClient};
use phone_hub::PhoneNodeHub;
use projects::ProjectsManager;
use serde_json::{json, Value};
use server::{start_companion_server, CompanionState, COMPANION_PORT};
use services::{LiveBrowserController, UltraMediaCoordinator};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, LogicalPosition, Manager, Position, Size, State, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};
use telemetry::DeckController;

const DECK_WIDTH: f64 = 416.0;
const DECK_HEIGHT: f64 = 610.0;

struct AppState {
    client: Arc<MoxClient>,
    auth: Arc<CompanionAuth>,
    projects: Arc<ProjectsManager>,
}

struct TrayMenuState {
    open_deck: MenuItem<tauri::Wry>,
    open: MenuItem<tauri::Wry>,
    qr: MenuItem<tauri::Wry>,
    unload: MenuItem<tauri::Wry>,
    restart_splash: MenuItem<tauri::Wry>,
    quit: MenuItem<tauri::Wry>,
}

#[tauri::command]
async fn api_request(
    state: State<'_, AppState>,
    method: String,
    path: String,
    body: Option<Value>,
) -> Result<Value, String> {
    state.client.request_json(&method, &path, body).await
}

#[tauri::command]
async fn api_get_binary_base64(state: State<'_, AppState>, path: String) -> Result<String, String> {
    let bytes = state.client.get_bytes(&path).await?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[tauri::command]
async fn get_pairing_qr(state: State<'_, AppState>) -> Result<PairingQRResponse, String> {
    state.auth.build_pairing_qr(COMPANION_PORT)
}

#[tauri::command]
async fn revoke_companion_token(state: State<'_, AppState>) -> Result<String, String> {
    state.auth.revoke_and_regenerate_token();
    Ok("Jeton révoqué et régénéré — ré-appairez l'iPhone.".to_string())
}

#[tauri::command]
async fn open_main_window(app: AppHandle, view: Option<String>) -> Result<(), String> {
    if let Some(deck) = app.get_webview_window("deck") {
        let _ = deck.hide();
    }
    show_main_window(&app);
    if let Some(v) = view.filter(|s| !s.trim().is_empty()) {
        let _ = app.emit("mox://navigate", v);
    }
    Ok(())
}

#[tauri::command]
async fn hide_deck_window(app: AppHandle) -> Result<(), String> {
    if let Some(deck) = app.get_webview_window("deck") {
        let _ = deck.hide();
    }
    Ok(())
}

#[tauri::command]
async fn notify_theme_changed(app: AppHandle, theme: String) -> Result<(), String> {
    let _ = app.emit("mox://theme-changed", theme);
    Ok(())
}

#[tauri::command]
async fn notify_lang_changed(
    app: AppHandle,
    tray_menu: State<'_, TrayMenuState>,
    lang: String,
) -> Result<(), String> {
    let is_en = lang.trim().eq_ignore_ascii_case("en");
    let norm = if is_en { "en" } else { "fr" };
    if is_en {
        let _ = tray_menu.open_deck.set_text("Open Deck");
        let _ = tray_menu.open.set_text("Open MOX");
        let _ = tray_menu.qr.set_text("Pair iPhone (QR)…");
        let _ = tray_menu.unload.set_text("Unload / Load LLM");
        let _ = tray_menu.restart_splash.set_text("Restart Splash");
        let _ = tray_menu.quit.set_text("Quit MOX");
    } else {
        let _ = tray_menu.open_deck.set_text("Ouvrir le Deck");
        let _ = tray_menu.open.set_text("Ouvrir MOX en grand");
        let _ = tray_menu.qr.set_text("Appairer iPhone (QR)…");
        let _ = tray_menu.unload.set_text("Décharger / Charger LLM");
        let _ = tray_menu.restart_splash.set_text("Redémarrer Splash");
        let _ = tray_menu.quit.set_text("Quitter MOX");
    }
    let _ = app.emit("mox://lang-changed", json!({ "lang": norm }));
    Ok(())
}

#[tauri::command]
async fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn escape_applescript_string(s: &str) -> String {
    s.chars()
        .filter(|c| !matches!(c, '\0' | '\r' | '\n'))
        .flat_map(|c| match c {
            '\\' => vec!['\\', '\\'],
            '"' => vec!['\\', '"'],
            other => vec![other],
        })
        .collect()
}

#[tauri::command]
async fn pick_folder_dialog(prompt: Option<String>) -> Result<Option<String>, String> {
    let label = prompt
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Choisir un dossier de travail MOX")
        .to_string();
    let escaped = escape_applescript_string(&label);
    let script = format!(r#"POSIX path of (choose folder with prompt "{escaped}")"#);
    tokio::task::spawn_blocking(move || {
        let out = std::process::Command::new("/usr/bin/osascript")
            .args(["-e", &script])
            .output()
            .map_err(|e| format!("Sélecteur macOS indisponible : {e}"))?;
        if !out.status.success() {
            return Ok(None);
        }
        let path = String::from_utf8_lossy(&out.stdout)
            .trim()
            .trim_end_matches('/')
            .to_string();
        if path.is_empty() {
            Ok(None)
        } else {
            Ok(Some(path))
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn open_in_finder(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err("Chemin invalide.".into());
    }
    let expanded = if let Some(rest) = trimmed.strip_prefix("~/") {
        let home = std::env::var("HOME").unwrap_or_default();
        format!("{home}/{rest}")
    } else {
        trimmed.to_string()
    };
    let p = PathBuf::from(&expanded);
    if !p.exists() {
        return Err("Dossier ou fichier introuvable.".into());
    }
    std::process::Command::new("/usr/bin/open")
        .arg(&p)
        .spawn()
        .map_err(|e| format!("Ouverture Finder impossible : {e}"))?;
    Ok(())
}

#[tauri::command]
async fn open_logs_dir() -> Result<(), String> {
    let logs = CompanionAuth::default_home().join("logs");
    let _ = std::fs::create_dir_all(&logs);
    std::process::Command::new("/usr/bin/open")
        .arg(&logs)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn run_hermes_doctor() -> Result<(), String> {
    let script = r#"tell application "Terminal"
activate
do script "hermes doctor"
end tell"#;
    std::process::Command::new("/usr/bin/osascript")
        .args(["-e", script])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn start_chat_run(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    input: String,
    image_data_url: Option<String>,
    reasoning_effort: String,
    profile: String,
    project_id: Option<String>,
) -> Result<String, String> {
    let prefix = profile_prefix(&profile);
    let mut payload = json!({
        "session_id": session_id,
        "reasoning_effort": if reasoning_effort.is_empty() { "low" } else { reasoning_effort.as_str() },
    });

    // Inject project workspace instructions if session or explicit projectId belongs to a project
    let resolved_project = project_id
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .and_then(|pid| state.projects.get_project(pid))
        .or_else(|| state.projects.get_project_for_session(&session_id));

    if let Some(proj) = resolved_project {
        payload["instructions"] = json!(ProjectsManager::workspace_instructions(&proj));
    }

    if let Some(img) = image_data_url.filter(|s| !s.is_empty()) {
        let text = if input.trim().is_empty() {
            "Analyse cette image.".to_string()
        } else {
            input
        };
        payload["input"] = json!([
            {
                "role": "user",
                "content": [
                    { "type": "text", "text": text },
                    { "type": "image_url", "image_url": { "url": img } }
                ]
            }
        ]);
    } else {
        payload["input"] = json!(input);
    }

    let path = format!("/api/hermes{prefix}/v1/runs");
    let resp = state.client.request_json("POST", &path, Some(payload)).await?;
    let run_id = resp
        .get("run_id")
        .or_else(|| resp.get("id"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| "run_id manquant dans la réponse".to_string())?
        .to_string();

    state
        .client
        .spawn_run_stream(app, run_id.clone(), profile)
        .await;
    Ok(run_id)
}

#[tauri::command]
async fn reconnect_chat_run(
    app: AppHandle,
    state: State<'_, AppState>,
    run_id: String,
    profile: String,
) -> Result<(), String> {
    state.client.abort_stream(&run_id).await;
    state.client.spawn_run_stream(app, run_id, profile).await;
    Ok(())
}

#[tauri::command]
async fn stop_chat_run(
    state: State<'_, AppState>,
    run_id: String,
    profile: String,
) -> Result<Value, String> {
    state.client.abort_stream(&run_id).await;
    let prefix = profile_prefix(&profile);
    let path = format!("/api/hermes{prefix}/v1/runs/{run_id}/stop");
    state.client.request_json("POST", &path, Some(json!({}))).await
}

#[tauri::command]
async fn steer_chat_run(
    state: State<'_, AppState>,
    run_id: String,
    message: String,
    profile: String,
) -> Result<Value, String> {
    let prefix = profile_prefix(&profile);
    let path = format!("/api/hermes{prefix}/v1/runs/{run_id}/steer");
    state
        .client
        .request_json("POST", &path, Some(json!({ "message": message, "input": message })))
        .await
}

#[tauri::command]
async fn respond_approval(
    state: State<'_, AppState>,
    run_id: String,
    request_id: String,
    choice: String,
    profile: String,
) -> Result<Value, String> {
    let prefix = profile_prefix(&profile);
    let path = format!("/api/hermes{prefix}/v1/runs/{run_id}/approval");
    let mut payload = json!({ "choice": choice });
    if !request_id.is_empty() {
        payload["request_id"] = json!(request_id);
    }
    state.client.request_json("POST", &path, Some(payload)).await
}

#[tauri::command]
async fn save_base64_file(filename: String, base64_data: String) -> Result<String, String> {
    let safe_name: String = filename
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, '.' | '_' | '-'))
        .collect();
    if safe_name.is_empty() {
        return Err("Nom de fichier invalide".to_string());
    }
    let clean_b64 = match base64_data.find(',') {
        Some(idx) if base64_data.starts_with("data:") => &base64_data[idx + 1..],
        _ => base64_data.as_str(),
    };
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(clean_b64.trim())
        .map_err(|e| format!("Données base64 invalides : {e}"))?;
    let home = std::env::var("HOME").map_err(|_| "HOME introuvable".to_string())?;
    let downloads = PathBuf::from(home).join("Downloads");
    tokio::fs::create_dir_all(&downloads)
        .await
        .map_err(|e| e.to_string())?;
    let target = downloads.join(&safe_name);
    tokio::fs::write(&target, &bytes)
        .await
        .map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn position_and_show_deck(app: &AppHandle, rect: &tauri::Rect) {
    let Some(deck) = app.get_webview_window("deck") else {
        show_main_window(app);
        return;
    };

    let mon = app.primary_monitor().ok().flatten();
    let scale = mon.as_ref().map(|m| m.scale_factor()).unwrap_or(2.0);

    let (rx, ry) = match rect.position {
        Position::Physical(p) => (p.x as f64 / scale, p.y as f64 / scale),
        Position::Logical(l) => (l.x, l.y),
    };
    let (rw, rh) = match rect.size {
        Size::Physical(s) => (s.width as f64 / scale, s.height as f64 / scale),
        Size::Logical(l) => (l.width, l.height),
    };

    let (mon_x, mon_y, mon_w, mon_h) = if let Some(m) = mon {
        let p = m.position();
        let s = m.size();
        (
            p.x as f64 / scale,
            p.y as f64 / scale,
            s.width as f64 / scale,
            s.height as f64 / scale,
        )
    } else {
        (0.0, 0.0, 1512.0, 982.0)
    };

    let center_x = rx + rw / 2.0;
    let max_x = (mon_x + mon_w - DECK_WIDTH - 8.0).max(mon_x + 8.0);
    let x = (center_x - DECK_WIDTH / 2.0).clamp(mon_x + 8.0, max_x);
    let max_y = (mon_y + mon_h - DECK_HEIGHT - 8.0).max(mon_y + 28.0);
    let y = (ry + rh + 4.0).clamp(mon_y + 24.0, max_y);

    let _ = deck.set_position(LogicalPosition::new(x, y));
    let _ = deck.show();
    let _ = deck.set_focus();
    let _ = app.emit("mox://deck-opened", ());
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let hermes_home = CompanionAuth::default_home();
    let auth = Arc::new(CompanionAuth::new(hermes_home.clone()));
    let _ = auth.load_or_create_token();
    let brain = Arc::new(BrainDatabase::new(BrainDatabase::default_path()));
    let deck = Arc::new(DeckController::new(hermes_home.clone()));
    let projects = Arc::new(ProjectsManager::new(hermes_home.clone()));
    let phone_hub = Arc::new(PhoneNodeHub::new());
    let browser = Arc::new(LiveBrowserController::new(hermes_home));
    let ultra_media = Arc::new(UltraMediaCoordinator::new());

    let http = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(4))
        .build()
        .expect("reqwest client");

    let companion_state = CompanionState {
        auth: Arc::clone(&auth),
        brain: Arc::clone(&brain),
        deck: Arc::clone(&deck),
        projects: Arc::clone(&projects),
        phone_hub,
        browser,
        ultra_media,
        immich_tickets: server::ImmichMediaTickets::default(),
        immich_token: Arc::new(std::sync::Mutex::new(None)),
        http,
    };

    let brain_for_prune = Arc::clone(&brain);

    let app_state = AppState {
        client: Arc::new(MoxClient::new()),
        auth: Arc::clone(&auth),
        projects: Arc::clone(&projects),
    };

    let deck_for_bg = Arc::clone(&deck);

    tauri::Builder::default()
        .manage(app_state)
        .setup(move |app| {
            // Start embedded Companion Server (:8742 on 127.0.0.1 + VPN/LAN, never 0.0.0.0)
            let cs = companion_state.clone();
            tauri::async_runtime::spawn(async move {
                start_companion_server(cs).await;
            });

            // Background PowerPolicy tick immediately at startup and every 15s
            let pol_deck = Arc::clone(&deck_for_bg);
            tauri::async_runtime::spawn(async move {
                loop {
                    let d = Arc::clone(&pol_deck);
                    let _ = tokio::task::spawn_blocking(move || {
                        d.apply_power_policy_now();
                    })
                    .await;
                    tokio::time::sleep(std::time::Duration::from_secs(15)).await;
                }
            });

            // Automatic inbox retention purge (3 days) at startup and every 3600s
            let prune_brain = Arc::clone(&brain_for_prune);
            tauri::async_runtime::spawn(async move {
                loop {
                    let b = Arc::clone(&prune_brain);
                    let _ = tokio::task::spawn_blocking(move || {
                        b.prune_old_notifications(NOTIFICATION_RETENTION_SECS);
                    })
                    .await;
                    tokio::time::sleep(std::time::Duration::from_secs(3600)).await;
                }
            });

            // Create hidden Menu Bar Deck Popover window ("deck")
            let _deck_win = WebviewWindowBuilder::new(
                app,
                "deck",
                WebviewUrl::App("index.html?view=deck".into()),
            )
            .title("MOX Deck")
            .inner_size(DECK_WIDTH, DECK_HEIGHT)
            .resizable(false)
            .decorations(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .visible(false)
            .build()?;

            // Build native macOS Menu Bar Tray (left click = Deck popover, right click = context menu)
            let open_deck_i = MenuItem::with_id(app, "open_deck", "Ouvrir le Deck", true, None::<&str>)?;
            let open_i = MenuItem::with_id(app, "open", "Ouvrir MOX en grand", true, None::<&str>)?;
            let qr_i = MenuItem::with_id(app, "qr", "Appairer iPhone (QR)…", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let unload_i = MenuItem::with_id(app, "unload", "Décharger / Charger LLM", true, None::<&str>)?;
            let restart_splash_i = MenuItem::with_id(app, "restart_splash", "Redémarrer Splash", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quitter MOX", true, None::<&str>)?;

            app.manage(TrayMenuState {
                open_deck: open_deck_i.clone(),
                open: open_i.clone(),
                qr: qr_i.clone(),
                unload: unload_i.clone(),
                restart_splash: restart_splash_i.clone(),
                quit: quit_i.clone(),
            });

            let menu = Menu::with_items(
                app,
                &[
                    &open_deck_i,
                    &open_i,
                    &qr_i,
                    &sep1,
                    &unload_i,
                    &restart_splash_i,
                    &sep2,
                    &quit_i,
                ],
            )?;
            let deck_for_menu = Arc::clone(&deck);

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .show_menu_on_left_click(false)
                .tooltip("MOX — Local AI Deck")
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "open_deck" => {
                        if let Some(d) = app.get_webview_window("deck") {
                            let _ = d.show();
                            let _ = d.set_focus();
                            let _ = app.emit("mox://deck-opened", ());
                        }
                    }
                    "open" => {
                        if let Some(d) = app.get_webview_window("deck") {
                            let _ = d.hide();
                        }
                        show_main_window(app);
                    }
                    "qr" => {
                        if let Some(d) = app.get_webview_window("deck") {
                            let _ = d.hide();
                        }
                        show_main_window(app);
                        let _ = app.emit("mox://open-qr", ());
                    }
                    "unload" => {
                        let d = Arc::clone(&deck_for_menu);
                        std::thread::spawn(move || {
                            d.toggle_splash_unload();
                        });
                    }
                    "restart_splash" => {
                        let d = Arc::clone(&deck_for_menu);
                        std::thread::spawn(move || {
                            d.restart_splash();
                        });
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        rect,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(deck_win) = app.get_webview_window("deck") {
                            if deck_win.is_visible().unwrap_or(false) {
                                let _ = deck_win.hide();
                            } else {
                                position_and_show_deck(app, &rect);
                            }
                        } else {
                            show_main_window(app);
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| match window.label() {
            "deck" => match event {
                WindowEvent::Focused(false) => {
                    let _ = window.hide();
                }
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = window.hide();
                }
                _ => {}
            },
            "main" => {
                // Keep companion server & menu bar alive when closing window (Quit via Tray!)
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            api_request,
            api_get_binary_base64,
            get_pairing_qr,
            revoke_companion_token,
            open_main_window,
            hide_deck_window,
            notify_theme_changed,
            notify_lang_changed,
            quit_app,
            pick_folder_dialog,
            open_in_finder,
            open_logs_dir,
            run_hermes_doctor,
            start_chat_run,
            reconnect_chat_run,
            stop_chat_run,
            steer_chat_run,
            respond_approval,
            save_base64_file,
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au démarrage de MOX");
}
