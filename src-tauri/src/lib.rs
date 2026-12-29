pub mod client;
pub mod sse;

use base64::Engine;
use client::{profile_prefix, MoxClient};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, State};

struct AppState {
    client: Arc<MoxClient>,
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let state = AppState {
        client: Arc::new(MoxClient::new()),
    };

    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            api_request,
            api_get_binary_base64,
            start_chat_run,
            reconnect_chat_run,
            stop_chat_run,
            steer_chat_run,
            respond_approval,
            save_base64_file,
        ])
        .run(tauri::generate_context!())
        .expect("Erreur au démarrage de MOX Desktop");
}
