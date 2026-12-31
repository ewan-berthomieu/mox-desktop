use crate::auth::{collect_companion_urls, detect_all_reachable_hosts, host_display_name, CompanionAuth};
use crate::brain::{BrainDatabase, UpsertOutcome};
use crate::phone_hub::PhoneNodeHub;
use crate::projects::ProjectsManager;
use crate::services::{
    list_artifacts, read_artifact, save_artifact, synthesize_speech_local, LiveBrowserController,
    MediaGenerateRequest, UltraMediaCoordinator,
};
use crate::telemetry::{AppConfigDTO, DeckController, PowerPolicyDTO};
use axum::{
    body::Body,
    extract::{Path, Query, Request, State, WebSocketUpgrade},
    http::{header, HeaderMap, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{delete, get, patch, post},
    Json, Router,
};
use base64::Engine;
use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::TcpListener;

pub const COMPANION_PORT: u16 = 8742;
pub const IMMICH_BRAIN_BASE_URL: &str = "http://192.168.20.159:8770";

#[derive(Clone, Default)]
pub struct ImmichMediaTickets {
    inner: Arc<std::sync::Mutex<HashMap<String, (String, std::time::Instant)>>>,
}

impl ImmichMediaTickets {
    pub fn issue(&self, asset_id: &str, ttl_secs: u64) -> String {
        let ticket = crate::auth::random_hex(24);
        let now = std::time::Instant::now();
        let mut map = self.inner.lock().unwrap();
        map.retain(|_, (_, exp)| *exp > now);
        map.insert(
            ticket.clone(),
            (asset_id.to_string(), now + Duration::from_secs(ttl_secs)),
        );
        ticket
    }

    pub fn validate(&self, ticket: &str, asset_id: &str) -> bool {
        let now = std::time::Instant::now();
        let mut map = self.inner.lock().unwrap();
        map.retain(|_, (_, exp)| *exp > now);
        match map.get(ticket) {
            Some((allowed_id, exp)) if *exp > now => allowed_id == asset_id,
            _ => false,
        }
    }
}

#[derive(Clone)]
pub struct CompanionState {
    pub auth: Arc<CompanionAuth>,
    pub brain: Arc<BrainDatabase>,
    pub deck: Arc<DeckController>,
    pub projects: Arc<ProjectsManager>,
    pub phone_hub: Arc<PhoneNodeHub>,
    pub browser: Arc<LiveBrowserController>,
    pub ultra_media: Arc<UltraMediaCoordinator>,
    pub immich_tickets: ImmichMediaTickets,
    pub immich_token: Arc<std::sync::Mutex<Option<String>>>,
    pub http: reqwest::Client,
}

fn has_ticket_query(req: &Request) -> bool {
    req.uri()
        .query()
        .map(|q| q.split('&').any(|pair| pair.starts_with("ticket=") && pair.len() > 7))
        .unwrap_or(false)
}

async fn bearer_middleware(
    State(state): State<CompanionState>,
    req: Request,
    next: Next,
) -> Response {
    let path = req.uri().path();
    if path == "/api/ping" || path == "/api/pair/exchange" {
        return next.run(req).await;
    }
    if path.starts_with("/api/immich/video/") && has_ticket_query(&req) {
        return next.run(req).await;
    }
    let auth_header = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());
    if !state.auth.validate_bearer(auth_header) {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Unauthorized" })),
        )
            .into_response();
    }
    next.run(req).await
}

fn build_router(state: CompanionState) -> Router {
    Router::new()
        // Public
        .route("/api/ping", get(handle_ping))
        .route("/api/pair/exchange", post(handle_pair_exchange))
        .route("/api/pair/issue", post(handle_pair_issue))
        .route("/api/endpoints", get(handle_endpoints))
        // WebSocket Phone Node
        .route("/ws/phone-node", get(handle_ws_phone_node))
        // Deck Telemetry & Controls
        .route("/api/deck/snapshot", get(handle_deck_snapshot))
        .route("/api/deck/full", get(handle_deck_full))
        .route("/api/deck/config", post(handle_deck_config))
        .route("/api/deck/power-policy", post(handle_deck_power_policy))
        .route("/api/deck/power-policy/reset", post(handle_deck_power_policy_reset))
        .route("/api/deck/power-mode", post(handle_deck_power_mode))
        .route("/api/deck/eco-mode", post(handle_deck_eco_mode))
        .route("/api/deck/discord-battery", post(handle_deck_discord_battery))
        .route("/api/deck/launch-at-login", post(handle_deck_launch_at_login))
        .route("/api/deck/gpu-share", post(handle_gpu_share))
        .route("/api/deck/splash/unload", post(handle_splash_unload))
        .route("/api/deck/splash/restart", post(handle_splash_restart))
        .route("/api/deck/gateway/toggle", post(handle_gateway_toggle))
        .route("/api/deck/gateway/restart", post(handle_gateway_restart))
        // Projets IA / Workspaces (~/Documents/Projets-IA)
        .route("/api/projects", get(handle_projects_list).post(handle_projects_create))
        .route("/api/projects/open", post(handle_projects_open))
        .route("/api/projects/root", post(handle_projects_set_root))
        .route("/api/projects/bind", post(handle_projects_bind))
        .route("/api/projects/{id}/close", post(handle_projects_close))
        .route("/api/projects/{id}/files", get(handle_projects_files))
        // Brain
        .route("/api/brain/stats", get(handle_brain_stats))
        .route("/api/brain/memories", get(handle_brain_list).post(handle_brain_create))
        .route(
            "/api/brain/memories/{id}",
            patch(handle_brain_update)
                .post(handle_brain_update)
                .delete(handle_brain_delete),
        )
        .route("/api/brain/sync-iphone", post(handle_brain_sync_iphone))
        .route("/api/brain/ingest", post(handle_brain_ingest))
        .route("/api/brain/forget-topic", post(handle_brain_forget_topic))
        .route("/api/brain/export", get(handle_brain_export))
        .route("/api/brain/graph", get(handle_brain_graph))
        .route("/api/brain/questions", get(handle_brain_questions))
        .route("/api/brain/questions/{id}/answer", post(handle_brain_question_answer))
        .route("/api/brain/questions/{id}/dismiss", post(handle_brain_question_dismiss))
        .route("/api/brain/proposals", get(handle_brain_proposals))
        .route("/api/brain/proposals/{id}/status", post(handle_brain_proposal_status))
        .route("/api/brain/deep-link", post(handle_brain_deep_link))
        .route("/api/brain/proactive/run", post(handle_brain_proactive_run))
        // Crons
        .route("/api/crons", get(handle_crons_list).post(handle_crons_create))
        .route("/api/crons/create", post(handle_crons_create))
        .route(
            "/api/crons/{id}",
            patch(handle_crons_update).delete(handle_crons_delete),
        )
        .route("/api/crons/{id}/run", post(handle_crons_run))
        .route("/api/crons/{id}/toggle", post(handle_crons_toggle))
        // Notifications
        .route("/api/notifications", get(handle_notif_list).post(handle_notif_create))
        .route("/api/notifications/read-all", post(handle_notif_read_all))
        .route(
            "/api/notifications/{id}",
            patch(handle_notif_update).post(handle_notif_update),
        )
        // Phone Node MCP bridge
        .route("/api/phone/status", get(handle_phone_status))
        .route("/api/phone/invoke", post(handle_phone_invoke))
        // Sentinel
        .route("/api/sentinel/rules", get(handle_sentinel_rules).post(handle_sentinel_upsert))
        .route("/api/sentinel/rules/{pattern}", delete(handle_sentinel_delete))
        .route("/api/sentinel/audit", get(handle_sentinel_audit))
        // Artifacts
        .route("/api/artifacts", get(handle_artifacts_list))
        .route("/api/artifacts/upload", post(handle_artifacts_upload))
        .route("/api/artifacts/file/{name}", get(handle_artifacts_file))
        // Live Browser
        .route("/api/browser/status", get(handle_browser_status))
        .route("/api/browser/screenshot", get(handle_browser_screenshot))
        .route("/api/browser/navigate", post(handle_browser_navigate))
        .route("/api/browser/action", post(handle_browser_action))
        // Voice
        .route("/api/voice/tts", post(handle_voice_tts))
        .route("/api/voice/chat", post(handle_voice_chat))
        // Coaching & Media
        .route("/api/coaching/summary", get(handle_coaching_summary))
        .route("/api/media/status", get(handle_media_status))
        .route("/api/media/generate", post(handle_media_generate))
        .route("/api/media/restore-llm", post(handle_media_restore_llm))
        // Health & Share
        .route("/api/health/sync", post(handle_health_sync))
        .route("/api/share", post(handle_share))
        // Immich-Brain Gallery Proxy (VM 110 :8770)
        .route("/api/immich/stats", get(handle_immich_stats))
        .route("/api/immich/thumb/{id}", get(handle_immich_thumb))
        .route("/api/immich/ticket/{id}", post(handle_immich_ticket))
        .route("/api/immich/video/{id}", get(handle_immich_video))
        // Hermes Agent zero-buffering proxy (/api/hermes/* -> 127.0.0.1:8642/*)
        .route("/api/hermes/{*rest}", axum::routing::any(handle_hermes_proxy))
        .layer(middleware::from_fn_with_state(state.clone(), bearer_middleware))
        .with_state(state)
}

async fn bind_and_serve(
    addr_str: String,
    router: Router,
    bound: Arc<std::sync::Mutex<HashSet<String>>>,
) -> bool {
    let Ok(addr) = addr_str.parse::<SocketAddr>() else {
        return false;
    };
    let Ok(listener) = TcpListener::bind(addr).await else {
        return false;
    };
    bound.lock().unwrap().insert(addr_str.clone());
    tokio::spawn(async move {
        let _ = axum::serve(listener, router).await;
        bound.lock().unwrap().remove(&addr_str);
    });
    true
}

/// Starts the Companion Server on 127.0.0.1:8742 + all active VPN/LAN IPv4 interfaces.
/// Never binds to 0.0.0.0. Advertises `_mox._tcp` via Bonjour, sends beacons to the
/// LXC 102 relay, and watches every 15s for DHCP/VPN changes and dropped listeners.
pub async fn start_companion_server(state: CompanionState) {
    let router = build_router(state.clone());
    let bound: Arc<std::sync::Mutex<HashSet<String>>> = Arc::new(std::sync::Mutex::new(HashSet::new()));

    let lo = format!("127.0.0.1:{COMPANION_PORT}");
    bind_and_serve(lo, router.clone(), Arc::clone(&bound)).await;

    for (ip, _) in detect_all_reachable_hosts() {
        let target = format!("{ip}:{COMPANION_PORT}");
        bind_and_serve(target, router.clone(), Arc::clone(&bound)).await;
    }

    // Advertise _mox._tcp on local mDNS (Wi-Fi home, work, hotspot)
    std::thread::spawn(|| {
        let _ = std::process::Command::new("/usr/bin/dns-sd")
            .args(["-R", "MOX", "_mox._tcp", "local", &COMPANION_PORT.to_string()])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn();
    });

    let beacon_http = state.http.clone();
    tokio::spawn(async move {
        let beacon_url = std::env::var("MOX_RELAY_BEACON_URL")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "http://192.168.20.149:8743/beacon".to_string());
        loop {
            let ips: Vec<String> = detect_all_reachable_hosts()
                .into_iter()
                .map(|(ip, _)| ip)
                .collect();
            if !ips.is_empty() {
                let _ = beacon_http
                    .post(&beacon_url)
                    .timeout(Duration::from_secs(2))
                    .json(&json!({ "ips": ips, "port": COMPANION_PORT }))
                    .send()
                    .await;
            }
            tokio::time::sleep(Duration::from_secs(15)).await;
            let lo = format!("127.0.0.1:{COMPANION_PORT}");
            if !bound.lock().unwrap().contains(&lo) {
                bind_and_serve(lo, router.clone(), Arc::clone(&bound)).await;
            }
            for (ip, _) in detect_all_reachable_hosts() {
                let target = format!("{ip}:{COMPANION_PORT}");
                if !bound.lock().unwrap().contains(&target) {
                    bind_and_serve(target, router.clone(), Arc::clone(&bound)).await;
                }
            }
        }
    });
}

async fn handle_endpoints() -> impl IntoResponse {
    Json(json!({
        "ok": true,
        "urls": collect_companion_urls(COMPANION_PORT),
        "hostName": host_display_name(),
    }))
}

// MARK: Handlers

async fn handle_ping(State(state): State<CompanionState>) -> impl IntoResponse {
    let port = state.auth.read_hermes_api_port();
    let gw = tokio::time::timeout(
        Duration::from_millis(250),
        tokio::net::TcpStream::connect(("127.0.0.1", port)),
    )
    .await
    .map(|r| r.is_ok())
    .unwrap_or(false);
    Json(json!({
        "ok": true,
        "version": "4.2.0",
        "hostName": host_display_name(),
        "gatewayRunning": gw,
    }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PairExchangeReq {
    pair_code: String,
    #[allow(dead_code)]
    device_name: Option<String>,
}

async fn handle_pair_issue(State(state): State<CompanionState>) -> impl IntoResponse {
    let (code, ttl) = state.auth.issue_pairing_code(300);
    Json(json!({
        "ok": true,
        "pairCode": code,
        "expiresInSeconds": ttl
    }))
}

async fn handle_pair_exchange(
    State(state): State<CompanionState>,
    Json(body): Json<PairExchangeReq>,
) -> impl IntoResponse {
    if !state.auth.consume_pairing_code(&body.pair_code) {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Code d'appairage invalide ou expiré" })),
        )
            .into_response();
    }
    let token = state.auth.load_or_create_token();
    Json(json!({
        "token": token,
        "hostName": host_display_name(),
        "apiVersion": "1",
    }))
    .into_response()
}

async fn handle_ws_phone_node(
    State(state): State<CompanionState>,
    ws: WebSocketUpgrade,
) -> impl IntoResponse {
    let hub = Arc::clone(&state.phone_hub);
    ws.on_upgrade(move |socket| async move {
        hub.handle_socket(socket).await;
    })
}

async fn handle_deck_snapshot(State(state): State<CompanionState>) -> impl IntoResponse {
    let clients = if state.phone_hub.current_status().connected { 1 } else { 0 };
    let snap = state.deck.build_snapshot(&state.brain, clients).await;
    Json(snap)
}

async fn handle_deck_full(State(state): State<CompanionState>) -> impl IntoResponse {
    let ps = state.phone_hub.current_status();
    let full = state
        .deck
        .build_full_state(&state.brain, ps.connected, ps.device_name)
        .await;
    Json(full)
}

async fn handle_deck_config(
    State(state): State<CompanionState>,
    Json(cfg): Json<AppConfigDTO>,
) -> impl IntoResponse {
    match state.deck.save_config(&cfg) {
        Ok(saved) => (StatusCode::OK, Json(json!({ "ok": true, "config": saved, "message": "Configuration enregistrée" }))).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

async fn handle_deck_power_policy(
    State(state): State<CompanionState>,
    Json(pol): Json<PowerPolicyDTO>,
) -> impl IntoResponse {
    match state.deck.save_power_policy(&pol) {
        Ok(saved) => {
            let d = Arc::clone(&state.deck);
            std::thread::spawn(move || d.apply_power_policy_now());
            (StatusCode::OK, Json(json!({ "ok": true, "powerPolicy": saved, "message": "Politique énergie enregistrée" }))).into_response()
        }
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

async fn handle_deck_power_policy_reset(State(state): State<CompanionState>) -> impl IntoResponse {
    match state.deck.reset_power_policy() {
        Ok(saved) => {
            let d = Arc::clone(&state.deck);
            std::thread::spawn(move || d.apply_power_policy_now());
            (StatusCode::OK, Json(json!({ "ok": true, "powerPolicy": saved, "message": "Politique énergie réinitialisée" }))).into_response()
        }
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

#[derive(Deserialize)]
struct PowerModeReq {
    mode: String,
}

async fn handle_deck_power_mode(
    State(state): State<CompanionState>,
    Json(body): Json<PowerModeReq>,
) -> impl IntoResponse {
    match state.deck.set_power_mode(&body.mode) {
        Ok(saved) => (StatusCode::OK, Json(json!({ "ok": true, "powerPolicy": saved, "message": format!("Mode énergie : {}", saved.mode) }))).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

#[derive(Deserialize)]
struct EnabledReq {
    enabled: bool,
}

async fn handle_deck_eco_mode(
    State(state): State<CompanionState>,
    Json(body): Json<EnabledReq>,
) -> impl IntoResponse {
    let val = state.deck.set_eco_forced(body.enabled);
    Json(json!({ "ok": true, "ecoForced": val, "message": if val { "Mode Cinéma / Éco activé" } else { "Mode Cinéma / Éco désactivé" } }))
}

#[derive(Deserialize)]
struct AllowedReq {
    allowed: bool,
}

async fn handle_deck_discord_battery(
    State(state): State<CompanionState>,
    Json(body): Json<AllowedReq>,
) -> impl IntoResponse {
    let val = state.deck.set_discord_allowed_on_battery(body.allowed);
    Json(json!({ "ok": true, "discordAllowedOnBattery": val, "message": if val { "Discord autorisé sur batterie" } else { "Discord bloqué sur batterie" } }))
}

async fn handle_deck_launch_at_login(
    State(state): State<CompanionState>,
    Json(body): Json<EnabledReq>,
) -> impl IntoResponse {
    match state.deck.set_launch_at_login(body.enabled) {
        Ok(val) => (StatusCode::OK, Json(json!({ "ok": true, "launchAtLogin": val, "message": if val { "Lancement à la session activé" } else { "Lancement à la session désactivé" } }))).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

async fn handle_projects_list(State(state): State<CompanionState>) -> Response {
    let projects = Arc::clone(&state.projects);
    match tokio::time::timeout(
        Duration::from_secs(3),
        tokio::task::spawn_blocking(move || projects.list_projects()),
    )
    .await
    {
        Ok(Ok(list)) => Json(list).into_response(),
        _ => (
            StatusCode::OK,
            Json(json!({
                "projectsRoot": "",
                "projects": [],
                "availableFolders": [],
                "sessionProjects": {}
            })),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
struct CreateProjectReq {
    name: String,
    description: Option<String>,
}

async fn handle_projects_create(
    State(state): State<CompanionState>,
    Json(body): Json<CreateProjectReq>,
) -> Response {
    let projects = Arc::clone(&state.projects);
    match tokio::time::timeout(
        Duration::from_secs(4),
        tokio::task::spawn_blocking(move || {
            projects.create_project(&body.name, body.description.as_deref())
        }),
    )
    .await
    {
        Ok(Ok(Ok(proj))) => (StatusCode::CREATED, Json(json!({ "ok": true, "project": proj }))).into_response(),
        Ok(Ok(Err(e))) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
        _ => (StatusCode::GATEWAY_TIMEOUT, Json(json!({ "ok": false, "message": "Accès dossier macOS en attente d'autorisation" }))).into_response(),
    }
}

#[derive(Deserialize)]
struct OpenFolderReq {
    path: String,
}

async fn handle_projects_open(
    State(state): State<CompanionState>,
    Json(body): Json<OpenFolderReq>,
) -> Response {
    let projects = Arc::clone(&state.projects);
    match tokio::time::timeout(
        Duration::from_secs(4),
        tokio::task::spawn_blocking(move || projects.open_existing_folder(&body.path)),
    )
    .await
    {
        Ok(Ok(Ok(proj))) => (StatusCode::OK, Json(json!({ "ok": true, "project": proj }))).into_response(),
        Ok(Ok(Err(e))) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
        _ => (StatusCode::GATEWAY_TIMEOUT, Json(json!({ "ok": false, "message": "Accès dossier macOS en attente d'autorisation" }))).into_response(),
    }
}

async fn handle_projects_close(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let decoded = urlencoding::decode(&id).map(|s| s.into_owned()).unwrap_or(id);
    match state.projects.close_workspace(&decoded) {
        Ok(()) => (StatusCode::OK, Json(json!({ "ok": true }))).into_response(),
        Err(e) => (StatusCode::NOT_FOUND, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

#[derive(Deserialize)]
struct SetRootReq {
    path: String,
}

async fn handle_projects_set_root(
    State(state): State<CompanionState>,
    Json(body): Json<SetRootReq>,
) -> impl IntoResponse {
    match state.projects.set_root(&body.path) {
        Ok(p) => (StatusCode::OK, Json(json!({ "ok": true, "projectsRoot": p }))).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BindProjectReq {
    session_id: String,
    project_id: Option<String>,
}

async fn handle_projects_bind(
    State(state): State<CompanionState>,
    Json(body): Json<BindProjectReq>,
) -> impl IntoResponse {
    match state.projects.bind_session(&body.session_id, body.project_id.as_deref()) {
        Ok(()) => (StatusCode::OK, Json(json!({ "ok": true }))).into_response(),
        Err(e) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

async fn handle_projects_files(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
) -> Response {
    let decoded = urlencoding::decode(&id).map(|s| s.into_owned()).unwrap_or(id);
    let projects = Arc::clone(&state.projects);
    match tokio::time::timeout(
        Duration::from_secs(3),
        tokio::task::spawn_blocking(move || projects.list_project_files(&decoded)),
    )
    .await
    {
        Ok(Ok(Ok(files))) => (StatusCode::OK, Json(json!({ "ok": true, "files": files }))).into_response(),
        Ok(Ok(Err(e))) => (StatusCode::NOT_FOUND, Json(json!({ "ok": false, "message": e }))).into_response(),
        _ => (StatusCode::OK, Json(json!({ "ok": true, "files": [] }))).into_response(),
    }
}

#[derive(Deserialize)]
struct GpuShareReq {
    percent: i64,
}

async fn handle_gpu_share(
    State(state): State<CompanionState>,
    Json(body): Json<GpuShareReq>,
) -> impl IntoResponse {
    let c = state.deck.set_gpu_share(body.percent);
    Json(json!({ "ok": true, "message": format!("Plafond GPU : {c}%") }))
}

async fn handle_splash_unload(State(state): State<CompanionState>) -> impl IntoResponse {
    let unloaded = state.deck.toggle_splash_unload();
    Json(json!({
        "ok": true,
        "message": if unloaded { "Modèle déchargé" } else { "Chargement du modèle" }
    }))
}

async fn handle_splash_restart(State(state): State<CompanionState>) -> impl IntoResponse {
    state.deck.restart_splash();
    Json(json!({ "ok": true, "message": "Redémarrage du moteur lancé" }))
}

async fn handle_gateway_toggle(State(state): State<CompanionState>) -> impl IntoResponse {
    let started = state.deck.toggle_gateway();
    Json(json!({
        "ok": true,
        "message": if started { "Démarrage gateway demandé" } else { "Pause gateway demandée" }
    }))
}

async fn handle_gateway_restart(State(state): State<CompanionState>) -> impl IntoResponse {
    state.deck.restart_gateway();
    Json(json!({ "ok": true, "message": "Redémarrage gateway demandé" }))
}

async fn handle_brain_stats(State(state): State<CompanionState>) -> Response {
    let brain = Arc::clone(&state.brain);
    match tokio::task::spawn_blocking(move || brain.stats()).await {
        Ok(stats) => Json(stats).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn handle_brain_list(
    State(state): State<CompanionState>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let kind = q.get("kind").filter(|s| !s.is_empty() && *s != "all").cloned();
    let limit = q.get("limit").and_then(|s| s.parse().ok()).unwrap_or(200);
    let query = q.get("q").map(|s| s.trim().to_string()).unwrap_or_default();
    let brain = Arc::clone(&state.brain);
    match tokio::task::spawn_blocking(move || {
        if query.is_empty() {
            brain.list_memories(kind.as_deref(), limit)
        } else {
            brain.search_memories(&query, kind.as_deref(), limit)
        }
    })
    .await
    {
        Ok(rows) => Json(rows).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

#[derive(Deserialize)]
struct BrainCreateReq {
    #[serde(default = "default_fact")]
    kind: String,
    #[serde(default)]
    subject: String,
    content: String,
    #[serde(default)]
    tags: String,
    #[serde(default = "default_imp")]
    importance: i64,
}
fn default_fact() -> String { "fact".into() }
fn default_imp() -> i64 { 6 }

async fn handle_brain_create(
    State(state): State<CompanionState>,
    Json(body): Json<BrainCreateReq>,
) -> impl IntoResponse {
    if body.content.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": "Contenu vide" }))).into_response();
    }
    match state.brain.remember(&body.content, &body.kind, &body.subject, &body.tags, body.importance, "mox") {
        Some(id) => (StatusCode::CREATED, Json(json!({ "ok": true, "message": format!("Souvenir #{id} enregistré") }))).into_response(),
        None => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "ok": false, "message": "Erreur SQLite" }))).into_response(),
    }
}

#[derive(Deserialize)]
struct BrainUpdateReq {
    kind: Option<String>,
    subject: Option<String>,
    content: Option<String>,
    tags: Option<String>,
    importance: Option<i64>,
}

async fn handle_brain_update(
    State(state): State<CompanionState>,
    Path(id): Path<i64>,
    Json(body): Json<BrainUpdateReq>,
) -> impl IntoResponse {
    let ok = state.brain.update_memory(
        id,
        body.kind.as_deref(),
        body.subject.as_deref(),
        body.content.as_deref(),
        body.tags.as_deref(),
        body.importance,
    );
    Json(json!({ "ok": ok, "message": if ok { "Souvenir mis à jour" } else { "Introuvable" } }))
}

async fn handle_brain_delete(
    State(state): State<CompanionState>,
    Path(id): Path<i64>,
) -> impl IntoResponse {
    let ok = state.brain.delete_memory(id);
    Json(json!({ "ok": ok, "message": if ok { "Souvenir oublié" } else { "Introuvable" } }))
}

#[derive(Deserialize)]
struct SyncEntry {
    subject: String,
    content: String,
    #[serde(default)]
    tags: String,
    #[serde(default = "default_imp")]
    importance: i64,
}
#[derive(Deserialize)]
struct SyncIPhoneReq {
    entries: Vec<SyncEntry>,
}

async fn handle_brain_sync_iphone(
    State(state): State<CompanionState>,
    Json(body): Json<SyncIPhoneReq>,
) -> impl IntoResponse {
    let (mut ins, mut upd, mut unc) = (0, 0, 0);
    for e in body.entries {
        if e.subject.trim().is_empty() || e.content.trim().is_empty() {
            continue;
        }
        match state.brain.upsert_context_memory(&e.subject, "fact", &e.content, &e.tags, e.importance, "iphone_context") {
            UpsertOutcome::Inserted(_) => ins += 1,
            UpsertOutcome::Updated(_) => upd += 1,
            UpsertOutcome::Unchanged => unc += 1,
        }
    }
    Json(json!({
        "ok": true,
        "inserted": ins,
        "updated": upd,
        "unchanged": unc,
        "message": format!("Cerveau iPhone : {ins} ajouté(s), {upd} mis à jour, {unc} inchangé(s)")
    }))
}

async fn handle_brain_ingest() -> impl IntoResponse {
    let home = std::env::var("HOME").unwrap_or_default();
    let script = format!("{home}/.hermes/scripts/brain-ingest-all.sh");
    if std::path::Path::new(&script).exists() {
        std::thread::spawn(move || {
            let _ = std::process::Command::new("/bin/bash").arg(script).output();
        });
    }
    Json(json!({ "ok": true, "message": "Ingestion des conversations lancée" }))
}

#[derive(Deserialize)]
struct ForgetTopicReq {
    query: String,
}

async fn handle_brain_forget_topic(
    State(state): State<CompanionState>,
    Json(body): Json<ForgetTopicReq>,
) -> impl IntoResponse {
    let count = state.brain.forget_topic(&body.query);
    Json(json!({
        "ok": true,
        "archivedCount": count,
        "message": if count > 0 { format!("{count} souvenir(s) oublié(s)") } else { "Aucun souvenir correspondant".into() }
    }))
}

async fn handle_brain_export(State(state): State<CompanionState>) -> impl IntoResponse {
    let md = state.brain.export_markdown();
    ([(header::CONTENT_TYPE, "text/markdown; charset=utf-8")], md)
}

async fn handle_brain_graph(
    State(state): State<CompanionState>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let query = q.get("q").map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let limit = q.get("limit").and_then(|s| s.parse().ok()).unwrap_or(80);
    let brain = Arc::clone(&state.brain);
    match tokio::task::spawn_blocking(move || brain.get_graph(query.as_deref(), limit)).await {
        Ok(graph) => Json(graph).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn handle_brain_questions(
    State(state): State<CompanionState>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let status = q.get("status").map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let limit = q.get("limit").and_then(|s| s.parse().ok()).unwrap_or(40);
    let brain = Arc::clone(&state.brain);
    match tokio::task::spawn_blocking(move || brain.list_questions(status.as_deref(), limit)).await {
        Ok(items) => Json(items).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

#[derive(Deserialize)]
struct QuestionAnswerReq {
    answer: String,
}

async fn handle_brain_question_answer(
    State(state): State<CompanionState>,
    Path(id): Path<i64>,
    Json(body): Json<QuestionAnswerReq>,
) -> Response {
    let brain = Arc::clone(&state.brain);
    let ans = body.answer;
    match tokio::task::spawn_blocking(move || brain.answer_question(id, &ans)).await {
        Ok(Ok(q)) => Json(json!({ "ok": true, "question": q, "message": "Réponse enregistrée et apprise" })).into_response(),
        Ok(Err(e)) => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": e }))).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn handle_brain_question_dismiss(
    State(state): State<CompanionState>,
    Path(id): Path<i64>,
) -> Response {
    let brain = Arc::clone(&state.brain);
    match tokio::task::spawn_blocking(move || brain.dismiss_question(id)).await {
        Ok(ok) => Json(json!({ "ok": ok, "message": if ok { "Question ignorée" } else { "Introuvable" } })).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn handle_brain_proposals(
    State(state): State<CompanionState>,
    Query(q): Query<HashMap<String, String>>,
) -> Response {
    let status = q.get("status").map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let limit = q.get("limit").and_then(|s| s.parse().ok()).unwrap_or(40);
    let brain = Arc::clone(&state.brain);
    match tokio::task::spawn_blocking(move || brain.list_proposals(status.as_deref(), limit)).await {
        Ok(items) => Json(items).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

#[derive(Deserialize)]
struct ProposalStatusReq {
    status: String,
}

async fn handle_brain_proposal_status(
    State(state): State<CompanionState>,
    Path(id): Path<i64>,
    Json(body): Json<ProposalStatusReq>,
) -> Response {
    let brain = Arc::clone(&state.brain);
    let st = body.status;
    match tokio::task::spawn_blocking(move || brain.update_proposal_status(id, &st)).await {
        Ok(ok) => Json(json!({ "ok": ok })).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

async fn handle_brain_deep_link() -> impl IntoResponse {
    let home = std::env::var("HOME").unwrap_or_default();
    let py = format!("{home}/.hermes/mcp/venv/bin/python");
    let script = format!("{home}/.hermes/scripts/brain_consolidate.py");
    if std::path::Path::new(&py).exists() && std::path::Path::new(&script).exists() {
        std::thread::spawn(move || {
            let _ = std::process::Command::new(py).args([script, "--deep-link".into()]).output();
        });
    }
    Json(json!({ "ok": true, "message": "Enrichissement du graphe lancé" }))
}

async fn handle_brain_proactive_run() -> impl IntoResponse {
    let home = std::env::var("HOME").unwrap_or_default();
    let py = format!("{home}/.hermes/mcp/venv/bin/python");
    let script = format!("{home}/.hermes/scripts/muse_proactive.py");
    if std::path::Path::new(&py).exists() && std::path::Path::new(&script).exists() {
        std::thread::spawn(move || {
            let _ = std::process::Command::new(py).args([script, "--force".into()]).output();
        });
    }
    Json(json!({ "ok": true, "message": "Réflexion proactive MOX lancée" }))
}

async fn handle_crons_list(State(state): State<CompanionState>) -> impl IntoResponse {
    Json(state.deck.list_crons())
}

#[derive(Deserialize)]
struct CronCreateReq {
    name: String,
    schedule: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    prompt: String,
    #[serde(default)]
    script: String,
    #[serde(default = "default_true")]
    enabled: bool,
}
fn default_true() -> bool { true }

#[derive(Deserialize)]
struct CronUpdateReq {
    name: Option<String>,
    schedule: Option<String>,
    description: Option<String>,
    prompt: Option<String>,
    script: Option<String>,
    enabled: Option<bool>,
}

async fn handle_crons_create(
    State(state): State<CompanionState>,
    Json(body): Json<CronCreateReq>,
) -> impl IntoResponse {
    match state.deck.create_cron(
        &body.name,
        &body.schedule,
        &body.description,
        &body.prompt,
        &body.script,
        body.enabled,
    ) {
        Ok(id) => (
            StatusCode::CREATED,
            Json(json!({ "ok": true, "id": id, "message": format!("Routine créée ({id})") })),
        )
            .into_response(),
        Err(e) => (
            StatusCode::BAD_REQUEST,
            Json(json!({ "ok": false, "message": e })),
        )
            .into_response(),
    }
}

async fn handle_crons_update(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
    Json(body): Json<CronUpdateReq>,
) -> impl IntoResponse {
    match state.deck.update_cron(
        &id,
        body.name.as_deref(),
        body.schedule.as_deref(),
        body.description.as_deref(),
        body.prompt.as_deref(),
        body.script.as_deref(),
        body.enabled,
    ) {
        Ok(job) => (
            StatusCode::OK,
            Json(json!({ "ok": true, "job": job, "message": "Routine mise à jour" })),
        )
            .into_response(),
        Err(e) => {
            let status = if e.contains("introuvable") {
                StatusCode::NOT_FOUND
            } else {
                StatusCode::BAD_REQUEST
            };
            (status, Json(json!({ "ok": false, "message": e }))).into_response()
        }
    }
}

async fn handle_crons_delete(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let ok = state.deck.delete_cron(&id);
    Json(json!({ "ok": ok, "message": if ok { "Routine supprimée" } else { "Introuvable" } }))
}

async fn handle_crons_run(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let ok = state.deck.run_cron(&id);
    Json(json!({ "ok": ok, "message": if ok { "Routine lancée" } else { "Binaire hermes introuvable" } }))
}

#[derive(Deserialize)]
struct CronToggleReq {
    enabled: bool,
}

async fn handle_crons_toggle(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
    Json(body): Json<CronToggleReq>,
) -> impl IntoResponse {
    let ok = state.deck.toggle_cron(&id, body.enabled);
    Json(json!({ "ok": ok, "message": if body.enabled { "Routine activée" } else { "Routine en pause" } }))
}

async fn handle_notif_list(
    State(state): State<CompanionState>,
    Query(q): Query<HashMap<String, String>>,
) -> impl IntoResponse {
    let include_archived = q.get("include_archived").map(|v| v == "1" || v == "true").unwrap_or(false);
    let limit = q.get("limit").and_then(|s| s.parse().ok()).unwrap_or(60);
    let after_id = q.get("after_id").and_then(|s| s.parse().ok());
    Json(state.brain.list_notifications(include_archived, limit, after_id))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NotifCreateReq {
    title: String,
    #[serde(default)]
    subtitle: String,
    message: String,
    category: Option<String>,
    source: Option<String>,
    session_id: Option<String>,
    run_id: Option<String>,
}

async fn handle_notif_create(
    State(state): State<CompanionState>,
    Json(body): Json<NotifCreateReq>,
) -> impl IntoResponse {
    let Some(created) = state.brain.create_notification(
        &body.title,
        &body.subtitle,
        &body.message,
        body.category.as_deref(),
        body.source.as_deref().unwrap_or("mac-notify"),
        body.session_id.as_deref(),
        body.run_id.as_deref(),
    ) else {
        return (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": "Empty notification" }))).into_response();
    };
    let delivered = state.phone_hub.broadcast_notification(&created);
    (StatusCode::CREATED, Json(json!({
        "ok": true,
        "notification": created,
        "deliveredLive": delivered,
    }))).into_response()
}

async fn handle_notif_read_all(State(state): State<CompanionState>) -> impl IntoResponse {
    let count = state.brain.mark_all_notifications_read();
    Json(json!({ "ok": true, "message": format!("{count} notification(s) lue(s)") }))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NotifUpdateReq {
    status: Option<String>,
    session_id: Option<String>,
}

async fn handle_notif_update(
    State(state): State<CompanionState>,
    Path(id): Path<i64>,
    Json(body): Json<NotifUpdateReq>,
) -> impl IntoResponse {
    match state.brain.update_notification(id, body.status.as_deref(), body.session_id.as_deref()) {
        Some(n) => Json(n).into_response(),
        None => (StatusCode::NOT_FOUND, Json(json!({ "ok": false, "message": "Introuvable" }))).into_response(),
    }
}

async fn handle_phone_status(State(state): State<CompanionState>) -> impl IntoResponse {
    Json(state.phone_hub.current_status())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PhoneInvokeReq {
    tool: String,
    #[serde(rename = "argumentsJSON", default = "default_obj")]
    arguments_json: String,
}
fn default_obj() -> String { "{}".into() }

async fn handle_phone_invoke(
    State(state): State<CompanionState>,
    Json(body): Json<PhoneInvokeReq>,
) -> impl IntoResponse {
    let (policy, level) = state.brain.evaluate_sentinel(&body.tool);
    if policy == "deny" {
        state.brain.record_sentinel_audit(&body.tool, &level, "denied", "Bloqué par règle Sentinel", "iphone-bridge");
        return Json(json!({
            "ok": false,
            "resultJSON": "{}",
            "error": format!("Bloqué par la politique Sentinel ({}).", body.tool),
        }));
    }
    let resp = state.phone_hub.invoke(&body.tool, &body.arguments_json, 25).await;
    let summary = if resp.ok {
        resp.result_json.chars().take(120).collect::<String>()
    } else {
        resp.error.clone().unwrap_or_else(|| "Erreur".into())
    };
    state.brain.record_sentinel_audit(
        &body.tool,
        &level,
        if resp.ok { "allowed" } else { "error" },
        &summary,
        "iphone-bridge",
    );
    Json(serde_json::to_value(resp).unwrap_or(json!({"ok": false})))
}

async fn handle_sentinel_rules(State(state): State<CompanionState>) -> impl IntoResponse {
    Json(state.brain.list_sentinel_rules())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SentinelUpsertReq {
    tool_pattern: String,
    access_level: String,
    policy: String,
    #[serde(default)]
    note: String,
}

async fn handle_sentinel_upsert(
    State(state): State<CompanionState>,
    Json(body): Json<SentinelUpsertReq>,
) -> impl IntoResponse {
    match state.brain.upsert_sentinel_rule(&body.tool_pattern, &body.access_level, &body.policy, &body.note) {
        Some(r) => Json(r).into_response(),
        None => (StatusCode::BAD_REQUEST, Json(json!({ "ok": false }))).into_response(),
    }
}

async fn handle_sentinel_delete(
    State(state): State<CompanionState>,
    Path(pattern): Path<String>,
) -> impl IntoResponse {
    let ok = state.brain.delete_sentinel_rule(&pattern);
    Json(json!({ "ok": ok, "message": if ok { "Règle supprimée" } else { "Introuvable" } }))
}

async fn handle_sentinel_audit(
    State(state): State<CompanionState>,
    Query(q): Query<HashMap<String, String>>,
) -> impl IntoResponse {
    let limit = q.get("limit").and_then(|s| s.parse().ok()).unwrap_or(80);
    Json(state.brain.list_sentinel_audit(limit))
}

async fn handle_artifacts_list() -> impl IntoResponse {
    Json(list_artifacts())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ArtifactUploadReq {
    filename: String,
    base64_data: String,
}

async fn handle_artifacts_upload(Json(body): Json<ArtifactUploadReq>) -> impl IntoResponse {
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(body.base64_data.trim()) else {
        return (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": "Invalid base64" }))).into_response();
    };
    if bytes.is_empty() || bytes.len() > 20 * 1024 * 1024 {
        return (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": "Invalid size" }))).into_response();
    }
    match save_artifact(&body.filename, &bytes) {
        Ok(dto) => (StatusCode::CREATED, Json(dto)).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "ok": false, "message": e }))).into_response(),
    }
}

async fn handle_artifacts_file(Path(name): Path<String>) -> impl IntoResponse {
    match read_artifact(&name) {
        Some((bytes, mime)) => ([(header::CONTENT_TYPE, mime)], bytes).into_response(),
        None => (StatusCode::NOT_FOUND, "Not found").into_response(),
    }
}

async fn handle_browser_status(State(state): State<CompanionState>) -> impl IntoResponse {
    Json(state.browser.status())
}

async fn handle_browser_screenshot(State(state): State<CompanionState>) -> impl IntoResponse {
    match state.browser.screenshot() {
        Some(png) => ([(header::CONTENT_TYPE, "image/png")], png).into_response(),
        None => (StatusCode::NOT_FOUND, "No screenshot").into_response(),
    }
}

#[derive(Deserialize)]
struct BrowserNavReq {
    url: String,
}

async fn handle_browser_navigate(
    State(state): State<CompanionState>,
    Json(body): Json<BrowserNavReq>,
) -> impl IntoResponse {
    let st = state.browser.navigate(&body.url, true).await;
    state.brain.record_sentinel_audit("live_browser_navigate", "read", "allowed", &st.url.chars().take(120).collect::<String>(), "live-browser");
    Json(st)
}

#[derive(Deserialize)]
struct BrowserActionReq {
    action: String,
}

async fn handle_browser_action(
    State(state): State<CompanionState>,
    Json(body): Json<BrowserActionReq>,
) -> impl IntoResponse {
    Json(state.browser.perform(&body.action).await)
}

#[derive(Deserialize)]
struct VoiceTTSReq {
    text: String,
    voice: Option<String>,
    engine: Option<String>,
    speed: Option<f64>,
}

async fn handle_voice_tts(Json(body): Json<VoiceTTSReq>) -> impl IntoResponse {
    if body.text.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, "Empty text").into_response();
    }
    match synthesize_speech_local(&body.text, body.voice.as_deref(), body.engine.as_deref(), body.speed).await {
        Some((bytes, mime)) => ([(header::CONTENT_TYPE, mime)], bytes).into_response(),
        None => (StatusCode::INTERNAL_SERVER_ERROR, "TTS failed").into_response(),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct VoiceChatReq {
    text: String,
    #[serde(default)]
    history: Vec<Value>,
}

async fn handle_voice_chat(
    State(state): State<CompanionState>,
    Json(body): Json<VoiceChatReq>,
) -> impl IntoResponse {
    let mut messages = vec![json!({
        "role": "system",
        "content": "Tu es MOX, un assistant vocal local francophone. Réponds de façon très concise, naturelle et parlable (2 phrases max), sans markdown ni listes."
    })];
    for turn in body.history.into_iter().rev().take(8).rev() {
        messages.push(turn);
    }
    messages.push(json!({ "role": "user", "content": body.text }));

    let req_body = json!({
        "model": "muse-glimmer-1.5-30b-abliterated-int4",
        "messages": messages,
        "stream": true,
        "max_tokens": 220,
        "temperature": 0.4,
        "reasoning_effort": "none",
        "enable_thinking": false,
    });

    let Ok(resp) = state
        .http
        .post("http://127.0.0.1:8000/v1/chat/completions")
        .json(&req_body)
        .send()
        .await
    else {
        return (StatusCode::BAD_GATEWAY, "data: {\"error\":\"Splash injoignable\"}\n\n").into_response();
    };

    let upstream = resp.bytes_stream();
    let stream = futures_util::stream::unfold((upstream, Vec::<u8>::new()), |(mut up, mut buf)| async move {
        loop {
            if let Some(pos) = buf.iter().position(|b| *b == b'\n') {
                let line_bytes: Vec<u8> = buf.drain(..=pos).collect();
                let line = String::from_utf8_lossy(&line_bytes).trim().to_string();
                if let Some(data_str) = line.strip_prefix("data:") {
                    let trimmed = data_str.trim();
                    if trimmed == "[DONE]" {
                        return Some((Ok::<_, std::io::Error>(axum::body::Bytes::from("data: {\"done\":true}\n\n")), (up, buf)));
                    }
                    if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
                        if let Some(delta) = val
                            .get("choices")
                            .and_then(|c| c.as_array())
                            .and_then(|a| a.first())
                            .and_then(|ch| ch.get("delta"))
                            .and_then(|d| d.get("content"))
                            .and_then(|s| s.as_str())
                        {
                            if !delta.is_empty() {
                                let out = format!("data: {}\n\n", json!({ "delta": delta }));
                                return Some((Ok(axum::body::Bytes::from(out)), (up, buf)));
                            }
                        }
                    }
                }
                continue;
            }
            match up.next().await {
                Some(Ok(chunk)) => buf.extend_from_slice(&chunk),
                _ => return None,
            }
        }
    });

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "text/event-stream")
        .header(header::CACHE_CONTROL, "no-cache")
        .body(Body::from_stream(stream))
        .unwrap()
        .into_response()
}

async fn handle_coaching_summary(State(state): State<CompanionState>) -> Response {
    let brain = Arc::clone(&state.brain);
    match tokio::time::timeout(
        Duration::from_secs(3),
        tokio::task::spawn_blocking(move || brain.build_coaching_summary()),
    )
    .await
    {
        Ok(Ok(summary)) => Json(summary).into_response(),
        _ => Json(json!({
            "healthEntries": [],
            "budgetNotes": [],
            "recentInvoices": [],
            "wishlistItems": [],
            "generatedAt": ""
        }))
        .into_response(),
    }
}

async fn handle_media_status(State(state): State<CompanionState>) -> impl IntoResponse {
    Json(state.ultra_media.detect_status())
}

async fn handle_media_restore_llm(State(state): State<CompanionState>) -> impl IntoResponse {
    let (ok, msg) = state.ultra_media.restore_now(&state.deck).await;
    Json(json!({ "ok": ok, "message": msg }))
}

async fn handle_media_generate(
    State(state): State<CompanionState>,
    Json(body): Json<MediaGenerateRequest>,
) -> impl IntoResponse {
    let resp = if body.tier == "ultra" {
        state.ultra_media.run_ultra(&body, Arc::clone(&state.deck)).await
    } else {
        state.ultra_media.generate_fast(&body).await
    };
    let status = if resp.ok { StatusCode::CREATED } else { StatusCode::INTERNAL_SERVER_ERROR };
    (status, Json(resp))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct HealthSyncReq {
    #[serde(rename = "dateISO")]
    date_iso: Option<String>,
    steps: Option<i64>,
    active_energy_kcal: Option<f64>,
    sleep_hours: Option<f64>,
    heart_rate_avg: Option<f64>,
    note: Option<String>,
}

async fn handle_health_sync(
    State(state): State<CompanionState>,
    Json(body): Json<HealthSyncReq>,
) -> impl IntoResponse {
    let date = body
        .date_iso
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| chrono::Utc::now().format("%Y-%m-%d").to_string());
    let mut parts = Vec::new();
    if let Some(s) = body.steps { parts.push(format!("Pas : {s}")); }
    if let Some(k) = body.active_energy_kcal { parts.push(format!("Calories actives : {k:.0} kcal")); }
    if let Some(sl) = body.sleep_hours { parts.push(format!("Sommeil : {sl:.1} h")); }
    if let Some(hr) = body.heart_rate_avg { parts.push(format!("FC moyenne : {hr:.0} bpm")); }
    if let Some(n) = body.note { if !n.trim().is_empty() { parts.push(n); } }
    if parts.is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": "Empty health payload" }))).into_response();
    }
    let summary = parts.join(" · ");
    match state.brain.upsert_context_memory(&format!("Santé iPhone {date}"), "fact", &summary, "iphone,healthkit", 5, "iphone_health") {
        UpsertOutcome::Inserted(id) => (StatusCode::CREATED, Json(json!({ "ok": true, "message": format!("Santé synchronisée (#{id})") }))).into_response(),
        UpsertOutcome::Updated(id) => Json(json!({ "ok": true, "message": format!("Santé mise à jour (#{id})") })).into_response(),
        UpsertOutcome::Unchanged => Json(json!({ "ok": true, "message": "Santé inchangée" })).into_response(),
    }
}

#[derive(Deserialize)]
struct ShareReq {
    title: Option<String>,
    text: Option<String>,
    url: Option<String>,
}

async fn handle_share(
    State(state): State<CompanionState>,
    Json(body): Json<ShareReq>,
) -> impl IntoResponse {
    let parts: Vec<String> = [body.title.clone(), body.text, body.url]
        .into_iter()
        .flatten()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    let combined = parts.join("\n");
    if combined.is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": "Empty share payload" }))).into_response();
    }
    let subj = body.title.filter(|s| !s.is_empty()).unwrap_or_else(|| "Partage iPhone".into());
    match state.brain.remember(&combined, "fact", &subj, "iphone,share", 6, "iphone_share") {
        Some(id) => (StatusCode::CREATED, Json(json!({ "ok": true, "message": format!("Partagé (#{id})") }))).into_response(),
        None => (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "ok": false }))).into_response(),
    }
}

// MARK: Zero-Buffering Hermes Agent Proxy (/api/hermes/* -> 127.0.0.1:8642/*)

fn resolve_immich_token(state: &CompanionState) -> Option<String> {
    {
        let guard = state.immich_token.lock().unwrap();
        if let Some(ref tok) = *guard {
            if !tok.is_empty() {
                return Some(tok.clone());
            }
        }
    }
    let loaded = state.auth.read_immich_brain_token()?;
    *state.immich_token.lock().unwrap() = Some(loaded.clone());
    Some(loaded)
}

fn immich_brain_url() -> String {
    std::env::var("IMMICH_BRAIN_URL")
        .ok()
        .map(|s| s.trim_end_matches('/').to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| IMMICH_BRAIN_BASE_URL.to_string())
}

fn normalize_immich_asset_id(raw: &str) -> &str {
    raw.strip_suffix(".mp4")
        .or_else(|| raw.strip_suffix(".mov"))
        .unwrap_or(raw)
}

fn is_valid_asset_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

async fn handle_immich_stats(State(state): State<CompanionState>) -> Response {
    let Some(token) = resolve_immich_token(&state) else {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({ "ok": false, "message": "IMMICH_BRAIN_TOKEN missing" })),
        )
            .into_response();
    };
    let url = format!("{}/stats", immich_brain_url());
    match state.http.get(url).bearer_auth(token).send().await {
        Ok(resp) => {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            Response::builder()
                .status(status)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(text))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        Err(e) => (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "ok": false, "message": format!("immich-brain unreachable: {e}") })),
        )
            .into_response(),
    }
}

async fn handle_immich_thumb(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
) -> Response {
    if !is_valid_asset_id(&id) {
        return (StatusCode::BAD_REQUEST, "Invalid asset id").into_response();
    }
    let Some(token) = resolve_immich_token(&state) else {
        return (StatusCode::SERVICE_UNAVAILABLE, "IMMICH_BRAIN_TOKEN missing").into_response();
    };
    let url = format!("{}/thumb/{id}", immich_brain_url());
    match state.http.get(url).bearer_auth(token).send().await {
        Ok(resp) => {
            let status = resp.status();
            let ct = resp
                .headers()
                .get(header::CONTENT_TYPE)
                .cloned()
                .unwrap_or_else(|| axum::http::HeaderValue::from_static("image/jpeg"));
            let bytes = resp.bytes().await.unwrap_or_default();
            Response::builder()
                .status(status)
                .header(header::CONTENT_TYPE, ct)
                .header(header::CACHE_CONTROL, "private, max-age=3600")
                .body(Body::from(bytes))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
        }
        Err(e) => (StatusCode::BAD_GATEWAY, format!("immich-brain error: {e}")).into_response(),
    }
}

async fn handle_immich_ticket(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
) -> Response {
    let clean_id = normalize_immich_asset_id(&id);
    if !is_valid_asset_id(clean_id) {
        return (StatusCode::BAD_REQUEST, Json(json!({ "ok": false, "message": "Invalid id" }))).into_response();
    }
    let ticket = state.immich_tickets.issue(clean_id, 180);
    Json(json!({
        "ok": true,
        "ticket": ticket,
        "url": format!("http://127.0.0.1:{COMPANION_PORT}/api/immich/video/{clean_id}.mp4?ticket={ticket}")
    }))
    .into_response()
}

#[derive(Deserialize)]
struct TicketQuery {
    ticket: Option<String>,
}

async fn handle_immich_video(
    State(state): State<CompanionState>,
    Path(id): Path<String>,
    Query(q): Query<TicketQuery>,
    headers: HeaderMap,
) -> Response {
    let clean_id = normalize_immich_asset_id(&id);
    if !is_valid_asset_id(clean_id) {
        return (StatusCode::BAD_REQUEST, "Invalid asset id").into_response();
    }
    // Validate either Bearer header (already checked by middleware) or single-asset ticket
    let auth_header = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());
    let bearer_ok = state.auth.validate_bearer(auth_header);
    let ticket_ok = q
        .ticket
        .as_deref()
        .map(|t| state.immich_tickets.validate(t, clean_id))
        .unwrap_or(false);
    if !bearer_ok && !ticket_ok {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "ok": false, "message": "Unauthorized" })),
        )
            .into_response();
    }
    let Some(token) = resolve_immich_token(&state) else {
        return (StatusCode::SERVICE_UNAVAILABLE, "IMMICH_BRAIN_TOKEN missing").into_response();
    };
    let url = format!("{}/video/{clean_id}", immich_brain_url());
    let mut upstream_req = state.http.get(url).bearer_auth(token);
    if let Some(range) = headers.get(header::RANGE) {
        upstream_req = upstream_req.header(header::RANGE, range);
    }
    let upstream = match upstream_req.send().await {
        Ok(r) => r,
        Err(e) => return (StatusCode::BAD_GATEWAY, format!("immich-brain error: {e}")).into_response(),
    };
    let mut builder = Response::builder().status(upstream.status());
    let has_ct = upstream.headers().contains_key(header::CONTENT_TYPE);
    let has_accept_ranges = upstream.headers().contains_key(header::ACCEPT_RANGES);
    for h in [
        header::CONTENT_TYPE,
        header::CONTENT_RANGE,
        header::ACCEPT_RANGES,
        header::CONTENT_LENGTH,
        header::ETAG,
    ] {
        if let Some(val) = upstream.headers().get(&h) {
            builder = builder.header(h, val);
        }
    }
    if !has_ct {
        builder = builder.header(header::CONTENT_TYPE, "video/mp4");
    }
    if !has_accept_ranges {
        builder = builder.header(header::ACCEPT_RANGES, "bytes");
    }
    let stream = upstream
        .bytes_stream()
        .map(|res| res.map_err(std::io::Error::other));
    builder
        .body(Body::from_stream(stream))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

fn normalize_run_input_body(body: &axum::body::Bytes) -> Option<axum::body::Bytes> {
    let mut obj = serde_json::from_slice::<Value>(body).ok()?;
    let input = obj.get("input")?.as_array()?;
    if input.is_empty() {
        return None;
    }
    let has_message_shape = input.iter().any(|item| item.get("content").is_some() || item.get("role").is_some());
    if has_message_shape {
        return None;
    }
    let is_content_part_list = input.iter().all(|item| {
        matches!(
            item.get("type").and_then(|v| v.as_str()),
            Some("text" | "input_text" | "image_url" | "input_image")
        )
    });
    if !is_content_part_list {
        return None;
    }
    let parts = Value::Array(input.clone());
    obj.as_object_mut()?.insert(
        "input".to_string(),
        json!([{ "role": "user", "content": parts }]),
    );
    let encoded = serde_json::to_vec(&obj).ok()?;
    Some(axum::body::Bytes::from(encoded))
}

async fn handle_hermes_proxy(
    State(state): State<CompanionState>,
    Path(rest): Path<String>,
    headers: HeaderMap,
    req: Request,
) -> Response {
    let port = state.auth.read_hermes_api_port();
    let query = req.uri().query().map(|q| format!("?{q}")).unwrap_or_default();
    let target_url = format!("http://127.0.0.1:{port}/{rest}{query}");
    let method = req.method().clone();

    let body_bytes = match axum::body::to_bytes(req.into_body(), 64 * 1024 * 1024).await {
        Ok(b) => b,
        Err(_) => return (StatusCode::PAYLOAD_TOO_LARGE, "Payload too large").into_response(),
    };

    let is_session_create =
        method == axum::http::Method::POST && (rest == "api/sessions" || rest.ends_with("/api/sessions"));
    let is_run_create =
        method == axum::http::Method::POST && (rest == "v1/runs" || rest.ends_with("/v1/runs"));

    // Normalize legacy bare content-part lists in POST /v1/runs `input` into
    // OpenAI Responses message format: [{ "role": "user", "content": [...] }].
    let body_bytes = if is_run_create && !body_bytes.is_empty() {
        normalize_run_input_body(&body_bytes).unwrap_or(body_bytes)
    } else {
        body_bytes
    };

    let mut proxy_req = state.http.request(method.clone(), &target_url);
    if let Some(key) = state.auth.read_hermes_api_key() {
        proxy_req = proxy_req.bearer_auth(key);
    }
    if let Some(ct) = headers.get(header::CONTENT_TYPE) {
        proxy_req = proxy_req.header(header::CONTENT_TYPE, ct);
    }
    if let Some(acc) = headers.get(header::ACCEPT) {
        proxy_req = proxy_req.header(header::ACCEPT, acc);
    }
    if let Some(lei) = headers.get("last-event-id") {
        proxy_req = proxy_req.header("Last-Event-ID", lei);
    }
    if !body_bytes.is_empty() {
        proxy_req = proxy_req.body(body_bytes.clone());
    }

    let upstream = match proxy_req.send().await {
        Ok(r) => r,
        Err(e) => {
            return (
                StatusCode::BAD_GATEWAY,
                Json(json!({ "ok": false, "message": format!("Hermes gateway unreachable: {e}") })),
            )
                .into_response();
        }
    };

    let mut status = upstream.status();

    // Auto-disambiguate duplicate session titles rejected by Hermes gateway with HTTP 400 (invalid_title)
    let upstream = if is_session_create && status == StatusCode::BAD_REQUEST {
        let err_bytes = upstream.bytes().await.unwrap_or_default();
        let err_txt = String::from_utf8_lossy(&err_bytes);
        if err_txt.contains("invalid_title") || err_txt.contains("already in use") {
            let mut obj = serde_json::from_slice::<Value>(&body_bytes).unwrap_or_else(|_| json!({}));
            if let Some(map) = obj.as_object_mut() {
                if let Some(orig) = map.get("title").and_then(|v| v.as_str()).map(|s| s.trim().to_string()) {
                    if !orig.is_empty() {
                        let suffix = crate::auth::random_hex(2);
                        let short: String = orig.chars().take(60).collect();
                        map.insert("title".into(), json!(format!("{short} · {suffix}")));
                    } else {
                        map.remove("title");
                    }
                }
            }
            let retry_body = serde_json::to_vec(&obj).unwrap_or_default();
            let mut retry_req = state.http.request(method, &target_url);
            if let Some(key) = state.auth.read_hermes_api_key() {
                retry_req = retry_req.bearer_auth(key);
            }
            retry_req = retry_req
                .header(header::CONTENT_TYPE, "application/json")
                .body(retry_body);
            match retry_req.send().await {
                Ok(r2) => {
                    status = r2.status();
                    r2
                }
                Err(_) => {
                    return Response::builder()
                        .status(status)
                        .header(header::CONTENT_TYPE, "application/json")
                        .body(Body::from(err_bytes))
                        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
                }
            }
        } else {
            return Response::builder()
                .status(status)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(err_bytes))
                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
        }
    } else {
        upstream
    };
    let ct = upstream
        .headers()
        .get(header::CONTENT_TYPE)
        .cloned();
    let mut builder = Response::builder().status(status);
    if let Some(ct_val) = ct {
        let is_sse = ct_val.to_str().unwrap_or("").contains("event-stream");
        builder = builder.header(header::CONTENT_TYPE, ct_val);
        if is_sse {
            builder = builder.header(header::CACHE_CONTROL, "no-cache");
        }
    }
    let stream = upstream.bytes_stream();
    builder.body(Body::from_stream(stream)).unwrap_or_else(|_| {
        (StatusCode::INTERNAL_SERVER_ERROR, "Proxy error").into_response()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_run_input_body_wraps_content_parts() {
        let legacy = json!({
            "session_id": "s1",
            "input": [
                { "type": "text", "text": "Analyse cette image." },
                { "type": "image_url", "image_url": { "url": "data:image/jpeg;base64,AAAA" } }
            ]
        });
        let raw = axum::body::Bytes::from(serde_json::to_vec(&legacy).unwrap());
        let fixed = normalize_run_input_body(&raw).expect("should wrap bare content parts");
        let parsed: Value = serde_json::from_slice(&fixed).unwrap();
        assert_eq!(parsed["input"][0]["role"], "user");
        assert_eq!(parsed["input"][0]["content"][0]["type"], "text");
        assert_eq!(parsed["input"][0]["content"][1]["type"], "image_url");

        // Already-wrapped Responses format must be untouched
        let wrapped = axum::body::Bytes::from(fixed.clone());
        assert!(normalize_run_input_body(&wrapped).is_none());

        // Plain string input must be untouched
        let text_only = axum::body::Bytes::from(serde_json::to_vec(&json!({ "input": "Salut" })).unwrap());
        assert!(normalize_run_input_body(&text_only).is_none());
    }

    #[tokio::test]
    async fn test_companion_router_cron_patch_and_brain_kind_filter() {
        let tmp_home = std::env::temp_dir().join(format!("mox_srv_test_{}", crate::auth::random_hex(6)));
        std::fs::create_dir_all(tmp_home.join("cron")).unwrap();
        let jobs_file = tmp_home.join("cron/jobs.json");
        std::fs::write(&jobs_file, r#"{"jobs":[]}"#).unwrap();

        let auth = Arc::new(CompanionAuth::new(tmp_home.clone()));
        let token = auth.load_or_create_token();
        let brain = Arc::new(BrainDatabase::new(tmp_home.join("brain.db")));
        brain.remember("Proxmox host", "infra", "PVE", "homelab", 8, "test").unwrap();
        brain.remember("User dark theme", "preference", "UI", "ui", 6, "test").unwrap();

        let deck = Arc::new(DeckController::new(tmp_home.clone()));
        let projects = Arc::new(ProjectsManager::new(tmp_home.clone()));
        let phone_hub = Arc::new(PhoneNodeHub::new());
        let browser = Arc::new(LiveBrowserController::new(tmp_home.clone()));
        let ultra_media = Arc::new(UltraMediaCoordinator::new());

        let state = CompanionState {
            auth,
            brain,
            deck,
            projects,
            phone_hub,
            browser,
            ultra_media,
            immich_tickets: ImmichMediaTickets::default(),
            immich_token: Arc::new(std::sync::Mutex::new(None)),
            http: reqwest::Client::new(),
        };

        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app = build_router(state);
        let server_handle = tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        let client = reqwest::Client::new();
        let base = format!("http://{addr}");

        // 1. Public /api/ping
        let ping_resp = client.get(format!("{base}/api/ping")).send().await.unwrap();
        assert_eq!(ping_resp.status(), StatusCode::OK);
        let ping_json: Value = ping_resp.json().await.unwrap();
        assert_eq!(ping_json["ok"], true);
        assert_eq!(ping_json["version"], "4.2.0");

        // 2. Auth enforced on /api/crons
        let unauth = client.get(format!("{base}/api/crons")).send().await.unwrap();
        assert_eq!(unauth.status(), StatusCode::UNAUTHORIZED);

        // 3. Create cron via /api/crons/create, then PATCH /api/crons/{id}
        let created_resp = client
            .post(format!("{base}/api/crons/create"))
            .bearer_auth(&token)
            .json(&json!({
                "name": "test-script-job",
                "schedule": "every 15m",
                "description": "Description initiale",
                "script": "sync.sh",
                "enabled": true
            }))
            .send()
            .await
            .unwrap();
        assert_eq!(created_resp.status(), StatusCode::CREATED);
        let created_json: Value = created_resp.json().await.unwrap();
        let cron_id = created_json["id"].as_str().unwrap().to_string();

        let patch_resp = client
            .patch(format!("{base}/api/crons/{cron_id}"))
            .bearer_auth(&token)
            .json(&json!({
                "description": "Description mise à jour via PATCH",
                "schedule": "every 15m"
            }))
            .send()
            .await
            .unwrap();
        assert_eq!(patch_resp.status(), StatusCode::OK);
        let patch_json: Value = patch_resp.json().await.unwrap();
        assert_eq!(patch_json["job"]["description"], "Description mise à jour via PATCH");
        assert_eq!(patch_json["job"]["script"], "sync.sh");
        assert_eq!(patch_json["job"]["schedule"], "every 15m");

        let not_found_resp = client
            .patch(format!("{base}/api/crons/nonexistent99"))
            .bearer_auth(&token)
            .json(&json!({ "description": "x" }))
            .send()
            .await
            .unwrap();
        assert_eq!(not_found_resp.status(), StatusCode::NOT_FOUND);

        // 3b. Create cron via POST /api/crons (UI route) with { name, schedule, description, prompt }
        let ui_created_resp = client
            .post(format!("{base}/api/crons"))
            .bearer_auth(&token)
            .json(&json!({
                "name": "test-ui-prompt-job",
                "schedule": "0 8 * * *",
                "description": "Routine créée via POST /api/crons",
                "prompt": "Résumé matinal rapide"
            }))
            .send()
            .await
            .unwrap();
        assert_eq!(ui_created_resp.status(), StatusCode::CREATED);
        let ui_created_json: Value = ui_created_resp.json().await.unwrap();
        assert_eq!(ui_created_json["ok"], true);
        let ui_cron_id = ui_created_json["id"].as_str().unwrap().to_string();

        let crons_list: Vec<Value> = client
            .get(format!("{base}/api/crons"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(crons_list.len(), 2);
        let ui_item = crons_list.iter().find(|j| j["id"] == ui_cron_id).unwrap();
        assert_eq!(ui_item["description"], "Routine créée via POST /api/crons");
        assert_eq!(ui_item["prompt"], "Résumé matinal rapide");
        assert_eq!(ui_item["schedule"], "0 8 * * *");

        // 4. Brain filter by kind matches stats
        let stats_json: Value = client
            .get(format!("{base}/api/brain/stats"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(stats_json["byKind"]["infra"], 1);
        assert_eq!(stats_json["byKind"]["preference"], 1);

        let infra_list: Vec<Value> = client
            .get(format!("{base}/api/brain/memories?kind=infra"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(infra_list.len(), 1);
        assert_eq!(infra_list[0]["kind"], "infra");

        // 5. Immich media ticket scoping, .mp4 suffix stripping & rejection
        let ticket_json: Value = client
            .post(format!("{base}/api/immich/ticket/asset-abc"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        let ticket = ticket_json["ticket"].as_str().unwrap();
        let ticket_url = ticket_json["url"].as_str().unwrap();
        assert!(ticket_url.contains("/api/immich/video/asset-abc.mp4?ticket="));

        let wrong_asset = client
            .get(format!("{base}/api/immich/video/asset-other?ticket={ticket}"))
            .send()
            .await
            .unwrap();
        assert_eq!(wrong_asset.status(), StatusCode::UNAUTHORIZED);

        let wrong_asset_mp4 = client
            .get(format!("{base}/api/immich/video/asset-other.mp4?ticket={ticket}"))
            .send()
            .await
            .unwrap();
        assert_eq!(wrong_asset_mp4.status(), StatusCode::UNAUTHORIZED);

        let right_asset_mp4 = client
            .get(format!("{base}/api/immich/video/asset-abc.mp4?ticket={ticket}"))
            .send()
            .await
            .unwrap();
        assert_ne!(right_asset_mp4.status(), StatusCode::UNAUTHORIZED);
        assert_ne!(right_asset_mp4.status(), StatusCode::BAD_REQUEST);

        let bad_ticket = client
            .get(format!("{base}/api/immich/video/asset-abc?ticket=invalid"))
            .send()
            .await
            .unwrap();
        assert_eq!(bad_ticket.status(), StatusCode::UNAUTHORIZED);

        // 6. /api/endpoints requires auth and returns permanent relay URLs
        let ep_unauth = client.get(format!("{base}/api/endpoints")).send().await.unwrap();
        assert_eq!(ep_unauth.status(), StatusCode::UNAUTHORIZED);
        let ep_json: Value = client
            .get(format!("{base}/api/endpoints"))
            .bearer_auth(&token)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        assert_eq!(ep_json["ok"], true);
        let urls = ep_json["urls"].as_array().unwrap();
        assert!(urls.iter().any(|v| v.as_str().unwrap_or("").contains("192.168.20.149:8742")));

        server_handle.abort();
        let _ = std::fs::remove_dir_all(tmp_home);
    }

    #[test]
    fn test_immich_media_ticket_lifecycle() {
        let tickets = ImmichMediaTickets::default();
        let t = tickets.issue("photo-123", 60);
        assert!(tickets.validate(&t, "photo-123"));
        assert!(!tickets.validate(&t, "photo-999"));
        assert!(!tickets.validate("bogus", "photo-123"));
        let expired = tickets.issue("photo-exp", 0);
        std::thread::sleep(std::time::Duration::from_millis(5));
        assert!(!tickets.validate(&expired, "photo-exp"));
    }
}
