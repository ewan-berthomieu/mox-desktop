pub mod auth;
pub mod brain;
pub mod client;
pub mod mcp_bridge;
pub mod phone_hub;
pub mod server;
pub mod services;
pub mod sse;
pub mod telemetry;

use auth::{CompanionAuth, PairingQRResponse};
use base64::Engine;
use brain::BrainDatabase;
use client::{profile_prefix, MoxClient};
use phone_hub::PhoneNodeHub;
use serde_json::{json, Value};
use server::{start_companion_server, CompanionState, COMPANION_PORT};
use services::{LiveBrowserController, UltraMediaCoordinator};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};
use telemetry::DeckController;

struct AppState {
    client: Arc<MoxClient>,
    auth: Arc<CompanionAuth>,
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
async fn start_chat_run(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
    input: String,
    image_data_url: Option<String>,
    reasoning_effort: String,
    profile: String,
) -> Result<String, String> {
    let prefix = profile_prefix(&profile);
    let mut payload = json!({
        "session_id": session_id,
        "reasoning_effort": if reasoning_effort.is_empty() { "low" } else { reasoning_effort.as_str() },
    });

    if let Some(img) = image_data_url.filter(|s| !s.is_empty()) {
        let text = if input.trim().is_empty() {
            "Analyse cette image.".to_string()
        } else {
            input
        };
        payload["input"] = json!([
            { "type": "text", "text": text },
            { "type": "image_url", "image_url": { "url": img } }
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let hermes_home = CompanionAuth::default_home();
    let auth = Arc::new(CompanionAuth::new(hermes_home.clone()));
    let _ = auth.load_or_create_token();
    let brain = Arc::new(BrainDatabase::new(BrainDatabase::default_path()));
    let deck = Arc::new(DeckController::new(hermes_home.clone()));
    let phone_hub = Arc::new(PhoneNodeHub::new());
    let browser = Arc::new(LiveBrowserController::new(hermes_home));
    let ultra_media = Arc::new(UltraMediaCoordinator::new());

    let http = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(4))
        .build()
        .expect("reqwest client");

    let companion_state = CompanionState {
        auth: Arc::clone(&auth),
        brain,
        deck: Arc::clone(&deck),
        phone_hub,
        browser,
        ultra_media,
        http,
    };

    let app_state = AppState {
        client: Arc::new(MoxClient::new()),
        auth: Arc::clone(&auth),
    };

    tauri::Builder::default()
        .manage(app_state)
        .setup(move |app| {
            // Start embedded Companion Server (:8742 on 127.0.0.1 + VPN/LAN, never 0.0.0.0)
            let cs = companion_state.clone();
            tauri::async_runtime::spawn(async move {
                start_companion_server(cs).await;
            });

            // Build native macOS Menu Bar Tray
            let open_i = MenuItem::with_id(app, "open", "Ouvrir MOX", true, None::<&str>)?;
            let qr_i = MenuItem::with_id(app, "qr", "Appairer iPhone (QR)…", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let unload_i = MenuItem::with_id(app, "unload", "Décharger / Charger LLM", true, None::<&str>)?;
            let restart_splash_i = MenuItem::with_id(app, "restart_splash", "Redémarrer Splash", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quitter MOX", true, None::<&str>)?;

            let menu = Menu::with_items(app, &[&open_i, &qr_i, &sep1, &unload_i, &restart_splash_i, &sep2, &quit_i])?;
            let deck_for_menu = Arc::clone(&deck);

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .show_menu_on_left_click(false)
                .tooltip("MOX — Local AI Deck")
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "open" => show_main_window(app),
                    "qr" => {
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
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false) && win.is_focused().unwrap_or(false) {
                                let _ = win.hide();
                            } else {
                                show_main_window(app);
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon).icon_as_template(false);
            }
            let _ = tray_builder.build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            // Keep companion server & menu bar alive when closing window (Quit via Tray!)
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            api_request,
            api_get_binary_base64,
            get_pairing_qr,
            revoke_companion_token,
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
