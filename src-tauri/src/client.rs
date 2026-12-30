use crate::sse::{parse_hermes_event, wrap_event_payload, HermesRunEvent, SseParser};
use futures_util::StreamExt;
use reqwest::{Client, Method, StatusCode};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;
use tokio::task::AbortHandle;

pub const DEFAULT_COMPANION_URL: &str = "http://127.0.0.1:8742";

pub fn profile_prefix(profile: &str) -> String {
    let trimmed = profile.trim();
    if trimmed.is_empty() || trimmed == "default" {
        String::new()
    } else {
        format!("/p/{trimmed}")
    }
}

pub fn token_path() -> Result<PathBuf, String> {
    let home = std::env::var("HOME").map_err(|_| "Variable HOME introuvable".to_string())?;
    Ok(PathBuf::from(home).join(".hermes").join("companion-token"))
}

pub fn read_companion_token() -> Result<String, String> {
    let path = token_path()?;
    let raw = std::fs::read_to_string(&path)
        .map_err(|_| "Jeton compagnon introuvable (~/.hermes/companion-token). Lancez HermesDeck macOS.".to_string())?;
    let token = raw.trim().to_string();
    if token.is_empty() {
        return Err("Jeton compagnon vide".to_string());
    }
    Ok(token)
}

pub struct MoxClient {
    http: Client,
    stream_http: Client,
    token: Mutex<Option<String>>,
    pub active_streams: Mutex<HashMap<String, AbortHandle>>,
}

impl MoxClient {
    pub fn new() -> Self {
        let http = Client::builder()
            .timeout(Duration::from_secs(240))
            .connect_timeout(Duration::from_secs(4))
            .build()
            .expect("reqwest client");
        let stream_http = Client::builder()
            .connect_timeout(Duration::from_secs(4))
            .build()
            .expect("reqwest stream client");
        Self {
            http,
            stream_http,
            token: Mutex::new(read_companion_token().ok()),
            active_streams: Mutex::new(HashMap::new()),
        }
    }

    pub async fn get_token(&self, force_reload: bool) -> Result<String, String> {
        let mut guard = self.token.lock().await;
        if force_reload || guard.is_none() {
            *guard = Some(read_companion_token()?);
        }
        Ok(guard.clone().unwrap_or_default())
    }

    pub fn validate_api_path(path: &str) -> Result<String, String> {
        if !path.starts_with("/api/") {
            return Err("Chemin refusé (doit commencer par /api/)".to_string());
        }
        if path.contains("://") || path.contains("..") {
            return Err("Chemin invalide".to_string());
        }
        Ok(format!("{DEFAULT_COMPANION_URL}{path}"))
    }

    pub async fn request_json(&self, method_str: &str, path: &str, body: Option<Value>) -> Result<Value, String> {
        let url = Self::validate_api_path(path)?;
        let method = match method_str.to_uppercase().as_str() {
            "GET" => Method::GET,
            "POST" => Method::POST,
            "PATCH" => Method::PATCH,
            "PUT" => Method::PUT,
            "DELETE" => Method::DELETE,
            other => return Err(format!("Méthode HTTP non supportée: {other}")),
        };

        let is_public = path == "/api/ping";
        for attempt in 0..2 {
            let mut req = self.http.request(method.clone(), &url);
            if !is_public {
                let tok = self.get_token(attempt == 1).await?;
                req = req.bearer_auth(tok);
            }
            if let Some(ref b) = body {
                req = req.json(b);
            }
            let resp = req
                .send()
                .await
                .map_err(|e| format!("Serveur compagnon injoignable (127.0.0.1:8742) : {e}"))?;

            let status = resp.status();
            if status == StatusCode::UNAUTHORIZED && attempt == 0 && !is_public {
                continue;
            }
            let bytes = resp.bytes().await.map_err(|e| e.to_string())?;
            if !status.is_success() {
                let text = String::from_utf8_lossy(&bytes);
                return Err(format!("HTTP {} : {}", status.as_u16(), text.chars().take(240).collect::<String>()));
            }
            if bytes.is_empty() {
                return Ok(json!({ "ok": true }));
            }
            if let Ok(parsed) = serde_json::from_slice::<Value>(&bytes) {
                return Ok(parsed);
            }
            return Ok(json!({ "text": String::from_utf8_lossy(&bytes).to_string() }));
        }
        Err("Authentification refusée (401)".to_string())
    }

    pub async fn get_bytes(&self, path: &str) -> Result<Vec<u8>, String> {
        let url = Self::validate_api_path(path)?;
        for attempt in 0..2 {
            let tok = self.get_token(attempt == 1).await?;
            let resp = self
                .http
                .get(&url)
                .bearer_auth(tok)
                .send()
                .await
                .map_err(|e| format!("Erreur réseau : {e}"))?;
            let status = resp.status();
            if status == StatusCode::UNAUTHORIZED && attempt == 0 {
                continue;
            }
            if !status.is_success() {
                return Err(format!("HTTP {}", status.as_u16()));
            }
            return resp.bytes().await.map(|b| b.to_vec()).map_err(|e| e.to_string());
        }
        Err("Authentification refusée (401)".to_string())
    }

    pub async fn spawn_run_stream(
        self: &Arc<Self>,
        app: AppHandle,
        run_id: String,
        profile: String,
    ) {
        let this = Arc::clone(self);
        let run_id_task = run_id.clone();
        let handle = tokio::spawn(async move {
            let prefix = profile_prefix(&profile);
            let events_path = format!("/api/hermes{prefix}/v1/runs/{run_id_task}/events");
            let events_url = format!("{DEFAULT_COMPANION_URL}{events_path}");
            let status_path = format!("/api/hermes{prefix}/v1/runs/{run_id_task}");

            let mut last_event_id: Option<String> = None;
            let mut saw_terminal = false;
            let max_attempts = 8u32;

            for attempt in 0..max_attempts {
                // Before reconnecting, check authoritative run status in case the run finished while disconnected.
                if attempt > 0 {
                    let backoff_ms = (1000u64 * attempt as u64).min(3000);
                    tokio::time::sleep(Duration::from_millis(backoff_ms)).await;

                    if let Ok(st_val) = this.request_json("GET", &status_path, None).await {
                        let status = st_val
                            .get("status")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_lowercase();
                        match status.as_str() {
                            "completed" => {
                                let final_resp = st_val
                                    .get("output")
                                    .or_else(|| st_val.get("final_response"))
                                    .and_then(|v| v.as_str())
                                    .filter(|s| !s.is_empty())
                                    .map(|s| s.to_string());
                                let session_id = st_val
                                    .get("session_id")
                                    .and_then(|v| v.as_str())
                                    .map(|s| s.to_string());
                                let _ = app.emit(
                                    "mox://run-event",
                                    wrap_event_payload(
                                        &run_id_task,
                                        &HermesRunEvent::RunCompleted {
                                            final_response: final_resp,
                                            session_id,
                                        },
                                    ),
                                );
                                saw_terminal = true;
                                break;
                            }
                            "cancelled" | "interrupted" | "stopped" => {
                                let _ = app.emit(
                                    "mox://run-event",
                                    wrap_event_payload(&run_id_task, &HermesRunEvent::RunCancelled),
                                );
                                saw_terminal = true;
                                break;
                            }
                            "failed" => {
                                let msg = st_val
                                    .get("error")
                                    .and_then(|v| v.as_str())
                                    .unwrap_or("Exécution échouée")
                                    .to_string();
                                let _ = app.emit(
                                    "mox://run-event",
                                    wrap_event_payload(
                                        &run_id_task,
                                        &HermesRunEvent::RunFailed { message: msg },
                                    ),
                                );
                                saw_terminal = true;
                                break;
                            }
                            _ => {
                                // Still queued / running / waiting_for_approval -> resume SSE stream below.
                            }
                        }
                    }
                }

                let tok = match this.get_token(attempt > 0).await {
                    Ok(t) => t,
                    Err(msg) => {
                        if attempt + 1 >= max_attempts {
                            let _ = app.emit(
                                "mox://run-event",
                                wrap_event_payload(&run_id_task, &HermesRunEvent::RunFailed { message: msg }),
                            );
                        }
                        continue;
                    }
                };

                let mut req = this
                    .stream_http
                    .get(&events_url)
                    .bearer_auth(tok)
                    .header("Accept", "text/event-stream");
                if let Some(ref lei) = last_event_id {
                    req = req.header("Last-Event-ID", lei);
                }

                let resp = match req.send().await {
                    Ok(r) => r,
                    Err(e) => {
                        if attempt + 1 >= max_attempts {
                            let _ = app.emit(
                                "mox://run-event",
                                wrap_event_payload(
                                    &run_id_task,
                                    &HermesRunEvent::RunFailed {
                                        message: format!("Flux SSE interrompu : {e}"),
                                    },
                                ),
                            );
                        }
                        continue;
                    }
                };

                if !resp.status().is_success() {
                    let code = resp.status().as_u16();
                    if code == 404 {
                        // Run expired or unknown: let caller/UI resync from session messages.
                        let _ = app.emit(
                            "mox://run-event",
                            wrap_event_payload(
                                &run_id_task,
                                &HermesRunEvent::RunCompleted {
                                    final_response: None,
                                    session_id: None,
                                },
                            ),
                        );
                        saw_terminal = true;
                        break;
                    }
                    if attempt + 1 >= max_attempts {
                        let _ = app.emit(
                            "mox://run-event",
                            wrap_event_payload(
                                &run_id_task,
                                &HermesRunEvent::RunFailed {
                                    message: format!("Flux SSE refusé (HTTP {code})"),
                                },
                            ),
                        );
                    }
                    continue;
                }

                let mut stream = resp.bytes_stream();
                let mut parser = SseParser::new();
                let mut line_buf: Vec<u8> = Vec::with_capacity(512);

                while let Some(chunk_res) = stream.next().await {
                    let Ok(chunk) = chunk_res else {
                        break;
                    };
                    for byte in chunk {
                        if byte == b'\n' {
                            let line = String::from_utf8_lossy(&line_buf).to_string();
                            line_buf.clear();
                            if let Some(frame) = parser.feed_line(&line) {
                                if let Some(ref id) = frame.id {
                                    if !id.is_empty() {
                                        last_event_id = Some(id.clone());
                                    }
                                }
                                let evt = parse_hermes_event(&frame);
                                if matches!(
                                    evt,
                                    HermesRunEvent::RunCompleted { .. }
                                        | HermesRunEvent::RunFailed { .. }
                                        | HermesRunEvent::RunCancelled
                                ) {
                                    saw_terminal = true;
                                }
                                let _ = app.emit("mox://run-event", wrap_event_payload(&run_id_task, &evt));
                            }
                        } else {
                            line_buf.push(byte);
                        }
                    }
                }

                if !line_buf.is_empty() {
                    let line = String::from_utf8_lossy(&line_buf).to_string();
                    if let Some(frame) = parser.feed_line(&line) {
                        if let Some(ref id) = frame.id {
                            if !id.is_empty() {
                                last_event_id = Some(id.clone());
                            }
                        }
                        let evt = parse_hermes_event(&frame);
                        if matches!(
                            evt,
                            HermesRunEvent::RunCompleted { .. }
                                | HermesRunEvent::RunFailed { .. }
                                | HermesRunEvent::RunCancelled
                        ) {
                            saw_terminal = true;
                        }
                        let _ = app.emit("mox://run-event", wrap_event_payload(&run_id_task, &evt));
                    }
                }
                if let Some(frame) = parser.flush() {
                    if let Some(ref id) = frame.id {
                        if !id.is_empty() {
                            last_event_id = Some(id.clone());
                        }
                    }
                    let evt = parse_hermes_event(&frame);
                    if matches!(
                        evt,
                        HermesRunEvent::RunCompleted { .. }
                            | HermesRunEvent::RunFailed { .. }
                            | HermesRunEvent::RunCancelled
                    ) {
                        saw_terminal = true;
                    }
                    let _ = app.emit("mox://run-event", wrap_event_payload(&run_id_task, &evt));
                }

                if saw_terminal {
                    break;
                }
            }

            if !saw_terminal {
                // Final safety poll so the UI never stays stuck streaming forever
                if let Ok(st_val) = this.request_json("GET", &status_path, None).await {
                    let status = st_val.get("status").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                    if status == "completed" {
                        let final_resp = st_val
                            .get("output")
                            .or_else(|| st_val.get("final_response"))
                            .and_then(|v| v.as_str())
                            .filter(|s| !s.is_empty())
                            .map(|s| s.to_string());
                        let _ = app.emit(
                            "mox://run-event",
                            wrap_event_payload(
                                &run_id_task,
                                &HermesRunEvent::RunCompleted {
                                    final_response: final_resp,
                                    session_id: st_val.get("session_id").and_then(|v| v.as_str()).map(|s| s.to_string()),
                                },
                            ),
                        );
                    } else if matches!(status.as_str(), "cancelled" | "interrupted" | "stopped") {
                        let _ = app.emit("mox://run-event", wrap_event_payload(&run_id_task, &HermesRunEvent::RunCancelled));
                    } else {
                        let _ = app.emit(
                            "mox://run-event",
                            wrap_event_payload(
                                &run_id_task,
                                &HermesRunEvent::RunFailed {
                                    message: "Connexion SSE interrompue".to_string(),
                                },
                            ),
                        );
                    }
                }
            }

            this.active_streams.lock().await.remove(&run_id_task);
        });

        self.active_streams.lock().await.insert(run_id, handle.abort_handle());
    }

    pub async fn abort_stream(&self, run_id: &str) {
        if let Some(handle) = self.active_streams.lock().await.remove(run_id) {
            handle.abort();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_profile_prefix_matches_companion() {
        assert_eq!(profile_prefix("default"), "");
        assert_eq!(profile_prefix(""), "");
        assert_eq!(profile_prefix("discord-projet"), "/p/discord-projet");
    }

    #[test]
    fn test_validate_api_path_security() {
        assert!(MoxClient::validate_api_path("/api/ping").is_ok());
        assert!(MoxClient::validate_api_path("/api/hermes/v1/runs").is_ok());
        assert!(MoxClient::validate_api_path("/etc/passwd").is_err());
        assert!(MoxClient::validate_api_path("/api/../secret").is_err());
        assert!(MoxClient::validate_api_path("http://evil.com/api/x").is_err());
    }
}
