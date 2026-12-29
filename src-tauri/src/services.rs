use crate::telemetry::DeckController;
use base64::Engine;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtifactDTO {
    pub name: String,
    pub size_bytes: u64,
    pub mime_type: String,
    pub modified_at: String,
    pub url_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveBrowserStatusDTO {
    pub running: bool,
    pub url: String,
    pub title: String,
    pub paused_for_user: bool,
    pub has_screenshot: bool,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaStatusDTO {
    pub available: bool,
    pub backend: String,
    pub detail: String,
    pub ultra_available: bool,
    pub ultra_model: String,
    pub edit_available: bool,
    pub glimmer_paused: bool,
    pub grace_seconds_remaining: i64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaGenerateRequest {
    pub prompt: String,
    #[serde(default = "default_dim")]
    pub width: i64,
    #[serde(default = "default_dim")]
    pub height: i64,
    #[serde(default = "default_steps")]
    pub steps: i64,
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default = "default_tier")]
    pub tier: String,
    pub input_image_base64: Option<String>,
    pub image_strength: Option<f64>,
}

fn default_dim() -> i64 { 768 }
fn default_steps() -> i64 { 6 }
fn default_mode() -> String { "generate".into() }
fn default_tier() -> String { "fast".into() }

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaGenerateResponse {
    pub ok: bool,
    pub artifact: Option<ArtifactDTO>,
    pub message: String,
    pub image_base64: Option<String>,
}

pub fn artifacts_dir() -> PathBuf {
    let home = std::env::var("HOME").unwrap_or_default();
    PathBuf::from(home).join(".hermes/artifacts")
}

pub fn sanitize_filename(raw: &str) -> String {
    let name = PathBuf::from(raw)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "file.bin".into());
    let cleaned: String = name
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, '.' | '_' | '-'))
        .collect();
    if cleaned.is_empty() || cleaned.starts_with('.') {
        "file.bin".into()
    } else {
        cleaned
    }
}

pub fn mime_type_for(name: &str) -> String {
    let ext = name.rsplit('.').next().unwrap_or("").to_lowercase();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "pdf" => "application/pdf",
        "md" => "text/markdown; charset=utf-8",
        "txt" | "log" => "text/plain; charset=utf-8",
        "json" => "application/json",
        "csv" => "text/csv; charset=utf-8",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        _ => "application/octet-stream",
    }
    .into()
}

pub fn list_artifacts() -> Vec<ArtifactDTO> {
    let dir = artifacts_dir();
    let Ok(rd) = std::fs::read_dir(&dir) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        if !meta.is_file() {
            continue;
        }
        let mod_iso = meta
            .modified()
            .ok()
            .map(|t| chrono::DateTime::<Utc>::from(t).to_rfc3339())
            .unwrap_or_else(|| Utc::now().to_rfc3339());
        let encoded = urlencoding::encode(&name);
        out.push(ArtifactDTO {
            mime_type: mime_type_for(&name),
            size_bytes: meta.len(),
            modified_at: mod_iso,
            url_path: format!("/api/artifacts/file/{encoded}"),
            name,
        });
    }
    out.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
    out.truncate(100);
    out
}

pub fn save_artifact(filename: &str, bytes: &[u8]) -> Result<ArtifactDTO, String> {
    let dir = artifacts_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe = sanitize_filename(filename);
    let target = dir.join(&safe);
    std::fs::write(&target, bytes).map_err(|e| e.to_string())?;
    let encoded = urlencoding::encode(&safe);
    Ok(ArtifactDTO {
        mime_type: mime_type_for(&safe),
        size_bytes: bytes.len() as u64,
        modified_at: Utc::now().to_rfc3339(),
        url_path: format!("/api/artifacts/file/{encoded}"),
        name: safe,
    })
}

pub fn read_artifact(filename: &str) -> Option<(Vec<u8>, String)> {
    let safe = sanitize_filename(filename);
    let target = artifacts_dir().join(&safe);
    let bytes = std::fs::read(target).ok()?;
    Some((bytes, mime_type_for(&safe)))
}

// MARK: Live Browser

struct BrowserInner {
    url: String,
    title: String,
    paused_for_user: bool,
    screenshot: Option<Vec<u8>>,
    history: Vec<String>,
    history_idx: Option<usize>,
    updated_at: Option<String>,
}

pub struct LiveBrowserController {
    profile_dir: PathBuf,
    screenshot_file: PathBuf,
    inner: Mutex<BrowserInner>,
}

impl LiveBrowserController {
    pub fn new(hermes_home: PathBuf) -> Self {
        Self {
            profile_dir: hermes_home.join("browser-live-profile"),
            screenshot_file: hermes_home.join("cache/live_browser_frame.png"),
            inner: Mutex::new(BrowserInner {
                url: String::new(),
                title: String::new(),
                paused_for_user: false,
                screenshot: None,
                history: Vec::new(),
                history_idx: None,
                updated_at: None,
            }),
        }
    }

    pub fn status(&self) -> LiveBrowserStatusDTO {
        let g = self.inner.lock().unwrap();
        LiveBrowserStatusDTO {
            running: !g.url.is_empty(),
            url: g.url.clone(),
            title: g.title.clone(),
            paused_for_user: g.paused_for_user,
            has_screenshot: g.screenshot.is_some(),
            updated_at: g.updated_at.clone(),
        }
    }

    pub fn screenshot(&self) -> Option<Vec<u8>> {
        self.inner.lock().unwrap().screenshot.clone()
    }

    pub async fn navigate(&self, raw_url: &str, push_history: bool) -> LiveBrowserStatusDTO {
        let mut target = raw_url.trim().to_string();
        if !target.starts_with("http://") && !target.starts_with("https://") {
            target = format!("https://{target}");
        }
        let prof = self.profile_dir.clone();
        let shot = self.screenshot_file.clone();
        let url_owned = target.clone();
        let captured = tokio::task::spawn_blocking(move || {
            let Some(bin) = find_chromium_binary() else {
                return None;
            };
            let _ = std::fs::create_dir_all(&prof);
            if let Some(p) = shot.parent() {
                let _ = std::fs::create_dir_all(p);
            }
            let _ = std::fs::remove_file(&shot);
            let mut child = Command::new(bin)
                .args([
                    "--headless=new",
                    "--disable-gpu",
                    "--no-first-run",
                    "--no-default-browser-check",
                    "--hide-scrollbars",
                    "--window-size=1280,860",
                    "--virtual-time-budget=5000",
                    &format!("--user-data-dir={}", prof.to_string_lossy()),
                    &format!("--screenshot={}", shot.to_string_lossy()),
                    &url_owned,
                ])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn()
                .ok()?;
            let deadline = Instant::now() + Duration::from_secs(15);
            while Instant::now() < deadline {
                if let Ok(Some(_)) = child.try_wait() {
                    break;
                }
                std::thread::sleep(Duration::from_millis(100));
            }
            let _ = child.kill();
            std::fs::read(&shot).ok()
        })
        .await
        .ok()
        .flatten();

        let mut g = self.inner.lock().unwrap();
        g.url = target.clone();
        g.title = target.clone();
        if let Some(bytes) = captured {
            if !bytes.is_empty() {
                g.screenshot = Some(bytes);
            }
        }
        g.updated_at = Some(Utc::now().to_rfc3339());
        if push_history {
            if let Some(idx) = g.history_idx {
                g.history.truncate(idx + 1);
            }
            if g.history.last().map(|s| s.as_str()) != Some(target.as_str()) {
                g.history.push(target);
                g.history_idx = Some(g.history.len() - 1);
            }
        }
        drop(g);
        self.status()
    }

    pub async fn perform(&self, action: &str) -> LiveBrowserStatusDTO {
        match action.to_lowercase().as_str() {
            "pause" => {
                let mut g = self.inner.lock().unwrap();
                g.paused_for_user = true;
                g.updated_at = Some(Utc::now().to_rfc3339());
                drop(g);
                self.status()
            }
            "resume" => {
                let mut g = self.inner.lock().unwrap();
                g.paused_for_user = false;
                g.updated_at = Some(Utc::now().to_rfc3339());
                drop(g);
                self.status()
            }
            "reload" => {
                let cur = self.inner.lock().unwrap().url.clone();
                if cur.is_empty() {
                    self.status()
                } else {
                    self.navigate(&cur, false).await
                }
            }
            "back" => {
                let prev = {
                    let mut g = self.inner.lock().unwrap();
                    if let Some(idx) = g.history_idx {
                        if idx > 0 {
                            g.history_idx = Some(idx - 1);
                            g.history.get(idx - 1).cloned()
                        } else {
                            None
                        }
                    } else {
                        None
                    }
                };
                if let Some(p) = prev {
                    self.navigate(&p, false).await
                } else {
                    self.status()
                }
            }
            "close" => {
                {
                    let mut g = self.inner.lock().unwrap();
                    g.url.clear();
                    g.title.clear();
                    g.paused_for_user = false;
                    g.screenshot = None;
                    g.history.clear();
                    g.history_idx = None;
                    g.updated_at = Some(Utc::now().to_rfc3339());
                }
                let _ = std::fs::remove_file(&self.screenshot_file);
                self.status()
            }
            _ => self.status(),
        }
    }
}

fn find_chromium_binary() -> Option<String> {
    let home = std::env::var("HOME").unwrap_or_default();
    let candidates = [
        format!("{home}/.hermes/tools/chromium-1254/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"),
        format!("{home}/.hermes/tools/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"),
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome".to_string(),
        "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser".to_string(),
    ];
    candidates.into_iter().find(|p| PathBuf::from(p).exists())
}

// MARK: Studio Photo & UltraMediaCoordinator

const ULTRA_MODEL_REPO: &str = "OsaurusAI/Qwen-Image-2.1-Turbo-mflux-8bit";
const FAST_MODEL_REPO: &str = "mflux-community/z-image-turbo-mflux-q4";
const ULTRA_GRACE_SECS: u64 = 120;

fn find_media_bin(name: &str) -> Option<String> {
    let home = std::env::var("HOME").unwrap_or_default();
    let candidates = [
        format!("{home}/.hermes/media-venv/bin/{name}"),
        format!("{home}/.local/bin/{name}"),
        format!("/opt/homebrew/bin/{name}"),
    ];
    candidates.into_iter().find(|p| PathBuf::from(p).exists())
}

fn ultra_lora_path() -> PathBuf {
    let home = std::env::var("HOME").unwrap_or_default();
    PathBuf::from(home).join(".hermes/media-models/qwen21-uncensored-turbo.safetensors")
}

struct UltraState {
    busy: bool,
    paused_by_ultra: bool,
    grace_deadline: Option<Instant>,
    grace_gen: u64,
}

pub struct UltraMediaCoordinator {
    inner: Mutex<UltraState>,
}

impl UltraMediaCoordinator {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(UltraState {
                busy: false,
                paused_by_ultra: false,
                grace_deadline: None,
                grace_gen: 0,
            }),
        }
    }

    pub fn detect_status(&self) -> MediaStatusDTO {
        let fast_bin = find_media_bin("mflux-generate-z-image-turbo");
        let ultra_bin = find_media_bin("mflux-generate-qwen-2.1");
        let edit_bin = find_media_bin("mflux-generate-qwen-2.1-edit");
        let ultra_avail = ultra_bin.is_some() && edit_bin.is_some() && ultra_lora_path().exists();
        let g = self.inner.lock().unwrap();
        let rem = if g.paused_by_ultra {
            g.grace_deadline
                .map(|d| d.saturating_duration_since(Instant::now()).as_secs() as i64)
                .unwrap_or(ULTRA_GRACE_SECS as i64)
        } else {
            0
        };
        MediaStatusDTO {
            available: fast_bin.is_some() || ultra_avail,
            backend: if fast_bin.is_some() { "mflux" } else { "none" }.into(),
            detail: if ultra_avail {
                "Z-Image-Turbo Q4 (rapide) + Qwen-Image-2.1 8-bit Ultra (auto-swap)".into()
            } else if fast_bin.is_some() {
                "Z-Image-Turbo Q4 (rapide) prêt".into()
            } else {
                "mflux non installé".into()
            },
            ultra_available: ultra_avail,
            ultra_model: if ultra_avail { ULTRA_MODEL_REPO.into() } else { String::new() },
            edit_available: edit_bin.is_some(),
            glimmer_paused: g.paused_by_ultra,
            grace_seconds_remaining: rem,
        }
    }

    pub async fn restore_now(&self, deck: &DeckController) -> (bool, String) {
        {
            let mut g = self.inner.lock().unwrap();
            g.paused_by_ultra = false;
            g.grace_deadline = None;
            g.grace_gen += 1;
        }
        let d_label = deck.splash_label().to_string();
        if d_label.is_empty() {
            return (false, "LaunchAgent Splash introuvable".into());
        }
        deck.load_splash_sync();
        (true, "Relance de Muse Glimmer en cours…".into())
    }

    pub async fn generate_fast(&self, req: &MediaGenerateRequest) -> MediaGenerateResponse {
        let Some(bin) = find_media_bin("mflux-generate-z-image-turbo") else {
            return MediaGenerateResponse {
                ok: false,
                artifact: None,
                message: "Binaire mflux-generate-z-image-turbo introuvable.".into(),
                image_base64: None,
            };
        };
        let prompt = req.prompt.clone();
        let w = req.width.clamp(512, 1024) / 16 * 16;
        let h = req.height.clamp(512, 1024) / 16 * 16;
        let steps = req.steps.clamp(2, 12);
        let in_b64 = req.input_image_base64.clone();
        let strength = req.image_strength.unwrap_or(0.65);

        let res = tokio::task::spawn_blocking(move || {
            let stamp = Utc::now().timestamp_millis();
            let out_path = std::env::temp_dir().join(format!("mox_fast_{stamp}.png"));
            let mut tmp_in: Option<PathBuf> = None;
            let mut args = vec![
                "--model".to_string(),
                FAST_MODEL_REPO.to_string(),
                "--prompt".to_string(),
                prompt,
                "--steps".to_string(),
                steps.to_string(),
                "--width".to_string(),
                w.to_string(),
                "--height".to_string(),
                h.to_string(),
                "--output".to_string(),
                out_path.to_string_lossy().to_string(),
            ];
            if let Some(raw_b64) = in_b64.filter(|s| !s.is_empty()) {
                let clean = raw_b64
                    .find(',')
                    .filter(|_| raw_b64.starts_with("data:"))
                    .map(|i| &raw_b64[i + 1..])
                    .unwrap_or(&raw_b64);
                if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(clean.trim()) {
                    let tp = std::env::temp_dir().join(format!("mox_in_{stamp}.png"));
                    if std::fs::write(&tp, bytes).is_ok() {
                        args.push("--image-path".into());
                        args.push(tp.to_string_lossy().to_string());
                        args.push("--image-strength".into());
                        args.push(format!("{strength:.2}"));
                        tmp_in = Some(tp);
                    }
                }
            }
            let out = Command::new(bin)
                .args(&args)
                .env("TQDM_DISABLE", "1")
                .output();
            if let Some(tp) = tmp_in {
                let _ = std::fs::remove_file(tp);
            }
            let img_bytes = std::fs::read(&out_path).ok();
            let _ = std::fs::remove_file(&out_path);
            match (out, img_bytes) {
                (Ok(o), Some(bytes)) if o.status.success() && !bytes.is_empty() => {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
                    Ok((b64, format!("Image rapide générée ({w}×{h}) — éphémère")))
                }
                (Ok(o), _) => {
                    let err = String::from_utf8_lossy(&o.stderr);
                    Err(format!("Erreur mflux : {}", err.chars().take(240).collect::<String>()))
                }
                (Err(e), _) => Err(format!("Lancement impossible : {e}")),
            }
        })
        .await;

        match res {
            Ok(Ok((b64, msg))) => MediaGenerateResponse {
                ok: true,
                artifact: None,
                message: msg,
                image_base64: Some(b64),
            },
            Ok(Err(msg)) => MediaGenerateResponse {
                ok: false,
                artifact: None,
                message: msg,
                image_base64: None,
            },
            Err(e) => MediaGenerateResponse {
                ok: false,
                artifact: None,
                message: e.to_string(),
                image_base64: None,
            },
        }
    }

    pub async fn run_ultra(
        self: &Arc<Self>,
        req: &MediaGenerateRequest,
        deck: Arc<DeckController>,
    ) -> MediaGenerateResponse {
        let is_edit = req.mode == "edit" && req.input_image_base64.as_deref().map(|s| !s.is_empty()).unwrap_or(false);
        let bin_name = if is_edit {
            "mflux-generate-qwen-2.1-edit"
        } else {
            "mflux-generate-qwen-2.1"
        };
        let Some(bin) = find_media_bin(bin_name) else {
            return MediaGenerateResponse {
                ok: false,
                artifact: None,
                message: format!("Binaire introuvable : {bin_name}"),
                image_base64: None,
            };
        };
        let lora = ultra_lora_path();
        if !lora.exists() {
            return MediaGenerateResponse {
                ok: false,
                artifact: None,
                message: "LoRA Ultra non installé.".into(),
                image_base64: None,
            };
        }
        {
            let mut g = self.inner.lock().unwrap();
            if g.busy {
                return MediaGenerateResponse {
                    ok: false,
                    artifact: None,
                    message: "Une génération Ultra est déjà en cours.".into(),
                    image_base64: None,
                };
            }
            g.busy = true;
            g.grace_gen += 1;
            g.grace_deadline = None;
            g.paused_by_ultra = true;
        }

        // Unload Splash to free unified RAM
        deck.unload_splash_sync();
        tokio::time::sleep(Duration::from_secs(2)).await;

        let prompt = req.prompt.clone();
        let w = req.width.clamp(512, 1024) / 16 * 16;
        let h = req.height.clamp(512, 1024) / 16 * 16;
        let steps = req.steps.clamp(4, 12);
        let in_b64 = req.input_image_base64.clone();

        let res = tokio::task::spawn_blocking(move || {
            let stamp = Utc::now().timestamp_millis();
            let out_path = std::env::temp_dir().join(format!("mox_ultra_{stamp}.png"));
            let mut tmp_in: Option<PathBuf> = None;
            let mut args = vec![
                "--model".to_string(),
                ULTRA_MODEL_REPO.to_string(),
                "--lora-paths".to_string(),
                lora.to_string_lossy().to_string(),
                "--lora-scales".to_string(),
                "1.0".to_string(),
                "--prompt".to_string(),
                prompt,
                "--steps".to_string(),
                steps.to_string(),
                "--width".to_string(),
                w.to_string(),
                "--height".to_string(),
                h.to_string(),
                "--output".to_string(),
                out_path.to_string_lossy().to_string(),
            ];
            if is_edit {
                if let Some(raw_b64) = in_b64 {
                    let clean = raw_b64
                        .find(',')
                        .filter(|_| raw_b64.starts_with("data:"))
                        .map(|i| &raw_b64[i + 1..])
                        .unwrap_or(&raw_b64);
                    if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(clean.trim()) {
                        let tp = std::env::temp_dir().join(format!("mox_ultra_in_{stamp}.png"));
                        if std::fs::write(&tp, bytes).is_ok() {
                            args.push("--image-paths".into());
                            args.push(tp.to_string_lossy().to_string());
                            tmp_in = Some(tp);
                        }
                    }
                }
            }
            let out = Command::new(bin)
                .args(&args)
                .env("TQDM_DISABLE", "1")
                .output();
            if let Some(tp) = tmp_in {
                let _ = std::fs::remove_file(tp);
            }
            let img_bytes = std::fs::read(&out_path).ok();
            let _ = std::fs::remove_file(&out_path);
            match (out, img_bytes) {
                (Ok(o), Some(bytes)) if o.status.success() && !bytes.is_empty() => {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
                    let lbl = if is_edit { "Retouche Ultra" } else { "Image Ultra" };
                    Ok((b64, format!("{lbl} générée ({w}×{h}) · Glimmer en pause 2 min")))
                }
                (Ok(o), _) => {
                    let err = String::from_utf8_lossy(&o.stderr);
                    Err(format!("Erreur Ultra : {}", err.chars().take(240).collect::<String>()))
                }
                (Err(e), _) => Err(format!("Lancement impossible : {e}")),
            }
        })
        .await;

        // Schedule grace restore
        let gen_id = {
            let mut g = self.inner.lock().unwrap();
            g.busy = false;
            g.grace_gen += 1;
            g.grace_deadline = Some(Instant::now() + Duration::from_secs(ULTRA_GRACE_SECS));
            g.grace_gen
        };
        let this = Arc::clone(self);
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_secs(ULTRA_GRACE_SECS)).await;
            let should_restore = {
                let mut g = this.inner.lock().unwrap();
                if g.grace_gen == gen_id && g.paused_by_ultra {
                    g.paused_by_ultra = false;
                    g.grace_deadline = None;
                    true
                } else {
                    false
                }
            };
            if should_restore {
                deck.load_splash_sync();
            }
        });

        match res {
            Ok(Ok((b64, msg))) => MediaGenerateResponse {
                ok: true,
                artifact: None,
                message: msg,
                image_base64: Some(b64),
            },
            Ok(Err(msg)) => MediaGenerateResponse {
                ok: false,
                artifact: None,
                message: msg,
                image_base64: None,
            },
            Err(e) => MediaGenerateResponse {
                ok: false,
                artifact: None,
                message: e.to_string(),
                image_base64: None,
            },
        }
    }
}

// MARK: Local TTS (calls ai.hermes.tts on 127.0.0.1:8744 with offline `say` fallback)

pub async fn synthesize_speech_local(
    text: &str,
    voice: Option<&str>,
    engine: Option<&str>,
    speed: Option<f64>,
) -> Option<(Vec<u8>, String)> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .build()
        .ok()?;
    let payload = json!({
        "text": text,
        "voice": voice.unwrap_or("ff_siwis"),
        "engine": engine.unwrap_or("kokoro"),
        "speed": speed.unwrap_or(1.05),
    });
    if let Ok(resp) = client
        .post("http://127.0.0.1:8744/tts")
        .json(&payload)
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(bytes) = resp.bytes().await {
                if !bytes.is_empty() {
                    return Some((bytes.to_vec(), "audio/wav".into()));
                }
            }
        }
    }

    // Offline macOS fallback via `say` + `afconvert`
    let text_owned = text.to_string();
    tokio::task::spawn_blocking(move || {
        let stamp = Utc::now().timestamp_millis();
        let aiff = std::env::temp_dir().join(format!("mox_say_{stamp}.aiff"));
        let wav = std::env::temp_dir().join(format!("mox_say_{stamp}.wav"));
        let s1 = Command::new("/usr/bin/say")
            .args(["-v", "Thomas", "-o", &aiff.to_string_lossy(), &text_owned])
            .status()
            .ok()?;
        if !s1.success() {
            let _ = std::fs::remove_file(&aiff);
            return None;
        }
        let s2 = Command::new("/usr/bin/afconvert")
            .args(["-f", "WAVE", "-d", "LEI16@24000", &aiff.to_string_lossy(), &wav.to_string_lossy()])
            .status()
            .ok()?;
        let _ = std::fs::remove_file(&aiff);
        if !s2.success() {
            let _ = std::fs::remove_file(&wav);
            return None;
        }
        let bytes = std::fs::read(&wav).ok();
        let _ = std::fs::remove_file(&wav);
        bytes.map(|b| (b, "audio/wav".into()))
    })
    .await
    .ok()
    .flatten()
}
