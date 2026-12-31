use crate::auth::{detect_all_reachable_hosts, host_display_name};
use crate::brain::BrainDatabase;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppConfigDTO {
    #[serde(default = "default_inference_engine")]
    pub inference_engine: String,
    #[serde(default = "default_splash_url")]
    pub splash_url: String,
    #[serde(default)]
    pub splash_launch_agent: String,
    #[serde(default = "default_hermes_app_path")]
    pub hermes_app_path: String,
    #[serde(default)]
    pub web_app_url: String,
    #[serde(default = "default_appearance")]
    pub appearance_mode: String,
    #[serde(default = "default_glass")]
    pub glass_style: String,
    #[serde(default = "default_accent")]
    pub accent_style: String,
    #[serde(default = "default_true")]
    pub ambient_backdrop: bool,
    #[serde(default = "default_true")]
    pub companion_enabled: bool,
    #[serde(default = "default_companion_port")]
    pub companion_port: u16,
}

fn default_inference_engine() -> String { "auto".into() }
fn default_splash_url() -> String { "http://127.0.0.1:8000".into() }
fn default_hermes_app_path() -> String { "/Applications/Hermes.app".into() }
fn default_appearance() -> String { "system".into() }
fn default_glass() -> String { "clear".into() }
fn default_accent() -> String { "system".into() }
fn default_true() -> bool { true }
fn default_companion_port() -> u16 { 8742 }

impl Default for AppConfigDTO {
    fn default() -> Self {
        Self {
            inference_engine: default_inference_engine(),
            splash_url: default_splash_url(),
            splash_launch_agent: String::new(),
            hermes_app_path: default_hermes_app_path(),
            web_app_url: String::new(),
            appearance_mode: default_appearance(),
            glass_style: default_glass(),
            accent_style: default_accent(),
            ambient_backdrop: true,
            companion_enabled: true,
            companion_port: 8742,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PowerPolicyDTO {
    #[serde(default = "default_mode")]
    pub mode: String,
    #[serde(default = "default_100")]
    pub ac_gpu_share: i64,
    #[serde(default = "default_60")]
    pub high_batt_threshold: i64,
    #[serde(default = "default_85")]
    pub high_batt_gpu_share: i64,
    #[serde(default = "default_25")]
    pub mid_batt_threshold: i64,
    #[serde(default = "default_55")]
    pub mid_batt_gpu_share: i64,
    #[serde(default = "default_50")]
    pub low_batt_gpu_share: i64,
    #[serde(default = "default_5")]
    pub hysteresis: i64,
    #[serde(default = "default_true")]
    pub interactive_boost_enabled: bool,
    #[serde(default = "default_true")]
    pub auto_unload_enabled: bool,
    #[serde(default = "default_15")]
    pub auto_unload_threshold: i64,
    #[serde(default = "default_true")]
    pub keep_awake_on_battery_with_network: bool,
}

fn default_mode() -> String { "auto".into() }
fn default_100() -> i64 { 100 }
fn default_85() -> i64 { 85 }
fn default_60() -> i64 { 60 }
fn default_55() -> i64 { 55 }
fn default_50() -> i64 { 50 }
fn default_25() -> i64 { 25 }
fn default_15() -> i64 { 15 }
fn default_5() -> i64 { 5 }

impl Default for PowerPolicyDTO {
    fn default() -> Self {
        Self {
            mode: default_mode(),
            ac_gpu_share: 100,
            high_batt_threshold: 60,
            high_batt_gpu_share: 85,
            mid_batt_threshold: 25,
            mid_batt_gpu_share: 55,
            low_batt_gpu_share: 50,
            hysteresis: 5,
            interactive_boost_enabled: true,
            auto_unload_enabled: true,
            auto_unload_threshold: 15,
            keep_awake_on_battery_with_network: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PowerDetailsDTO {
    pub valid: bool,
    #[serde(rename = "onAC")]
    pub on_ac: bool,
    pub percent: i64,
    pub is_charging: bool,
    pub bypass_active: bool,
    pub cycle_count: i64,
    pub adapter_watts: i64,
    pub system_load_watts: f64,
    pub system_power_in_watts: f64,
    pub battery_power_watts: f64,
    pub voltage_in_v: f64,
    pub current_in_a: f64,
    pub max_capacity_mah: i64,
    pub design_capacity_mah: i64,
    pub health_percent: i64,
}

impl Default for PowerDetailsDTO {
    fn default() -> Self {
        Self {
            valid: false,
            on_ac: true,
            percent: 100,
            is_charging: false,
            bypass_active: false,
            cycle_count: 0,
            adapter_watts: 0,
            system_load_watts: 0.0,
            system_power_in_watts: 0.0,
            battery_power_watts: 0.0,
            voltage_in_v: 0.0,
            current_in_a: 0.0,
            max_capacity_mah: 0,
            design_capacity_mah: 0,
            health_percent: 100,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelsStatusDTO {
    pub imessage_ok: bool,
    pub whatsapp_ok: bool,
    pub discord_ok: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeckSnapshotDTO {
    pub timestamp: String,
    pub host_name: String,
    pub cpu_percent: f64,
    pub gpu_percent: f64,
    #[serde(rename = "gpuMemGB")]
    pub gpu_mem_gb: f64,
    #[serde(rename = "ramUsedGB")]
    pub ram_used_gb: f64,
    #[serde(rename = "ramTotalGB")]
    pub ram_total_gb: f64,
    pub power_watts: f64,
    pub battery_percent: i64,
    #[serde(rename = "onAC")]
    pub on_ac: bool,
    pub bypass_active: bool,
    pub thermal_label: String,
    pub thermal_warning: bool,
    pub gateway_running: bool,
    pub splash_healthy: bool,
    pub splash_unloaded: bool,
    pub active_engine: String,
    pub active_model: String,
    pub max_context_label: String,
    pub gpu_share: i64,
    pub decode_tok_s: Option<f64>,
    pub prefill_tok_s: Option<f64>,
    pub ttft_ms: Option<f64>,
    pub itl_ms: Option<f64>,
    pub decode_avg_tok_s: Option<f64>,
    pub prefill_avg_tok_s: Option<f64>,
    pub brain_total: i64,
    pub brain_archived: i64,
    pub brain_kind_counts: BTreeMap<String, i64>,
    pub cron_count: usize,
    pub companion_clients_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeckFullStateDTO {
    pub snapshot: DeckSnapshotDTO,
    pub power: PowerDetailsDTO,
    pub channels: ChannelsStatusDTO,
    pub eco_forced: bool,
    pub discord_allowed_on_battery: bool,
    pub launch_at_login: bool,
    pub config: AppConfigDTO,
    pub power_policy: PowerPolicyDTO,
    pub companion_urls: Vec<String>,
    pub companion_bound_hosts: Vec<String>,
    pub phone_connected: bool,
    pub phone_device_name: String,
    pub inference_active: bool,
    pub keep_awake_active: bool,
    pub network_online: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CronJobDTO {
    pub id: String,
    pub name: String,
    pub schedule: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub prompt: String,
    #[serde(default)]
    pub script: String,
    pub enabled: bool,
    pub state: String,
    pub last_status: String,
    pub last_run: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct SplashRawMetrics {
    pub decode_tokens: f64,
    pub decode_wall_ms: f64,
    pub prefill_tokens: f64,
    pub prefill_wall_ms: f64,
    pub ttft_p50_ms: f64,
    pub itl_p50_ms: f64,
    pub decode_avg_tok_s: f64,
    pub prefill_avg_tok_s: f64,
    pub gpu_share_percent: i64,
    pub thermal_label: String,
    pub thermal_warning: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BatteryBand {
    Ac,
    High,
    Mid,
    Low,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PowerDecision {
    pub gpu_share: i64,
    pub band: BatteryBand,
    pub should_unload: bool,
    pub should_reload: bool,
    pub should_keep_awake: bool,
}

pub fn clamp_gpu_share(percent: i64) -> i64 {
    percent.clamp(50, 100)
}

pub fn evaluate_power_policy(
    policy: &PowerPolicyDTO,
    power: &PowerDetailsDTO,
    previous_band: BatteryBand,
    is_interactive_active: bool,
    splash_healthy: bool,
    splash_unloaded: bool,
    auto_unloaded_by_policy: bool,
    network_online: bool,
    eco_forced: bool,
) -> PowerDecision {
    let battery_critical = power.valid && !power.on_ac && power.percent <= policy.auto_unload_threshold;

    // Respect critical battery threshold across auto & perf modes to protect battery
    if policy.mode != "eco" && policy.auto_unload_enabled && power.valid {
        if battery_critical && splash_healthy && !splash_unloaded {
            return PowerDecision {
                gpu_share: 50,
                band: BatteryBand::Low,
                should_unload: true,
                should_reload: false,
                should_keep_awake: false,
            };
        }
        if power.on_ac && auto_unloaded_by_policy && splash_unloaded {
            return PowerDecision {
                gpu_share: clamp_gpu_share(policy.ac_gpu_share),
                band: BatteryBand::Ac,
                should_unload: false,
                should_reload: true,
                should_keep_awake: true,
            };
        }
    }

    let should_keep_awake = if power.on_ac {
        true
    } else {
        policy.keep_awake_on_battery_with_network
            && network_online
            && !eco_forced
            && !splash_unloaded
            && !battery_critical
    };

    match policy.mode.as_str() {
        "eco" => PowerDecision {
            gpu_share: 50,
            band: if power.on_ac { BatteryBand::Ac } else { BatteryBand::Low },
            should_unload: false,
            should_reload: false,
            should_keep_awake,
        },
        "perf" => PowerDecision {
            gpu_share: clamp_gpu_share(policy.ac_gpu_share),
            band: if power.on_ac { BatteryBand::Ac } else { BatteryBand::High },
            should_unload: false,
            should_reload: false,
            should_keep_awake,
        },
        _ => {
            if power.on_ac {
                return PowerDecision {
                    gpu_share: clamp_gpu_share(policy.ac_gpu_share),
                    band: BatteryBand::Ac,
                    should_unload: false,
                    should_reload: false,
                    should_keep_awake,
                };
            }
            let pct = if power.valid { power.percent } else { 100 };
            let h = policy.hysteresis.max(0);
            let high_th = policy.high_batt_threshold;
            let mid_th = policy.mid_batt_threshold;

            let band = if previous_band == BatteryBand::Low && pct < mid_th + h {
                BatteryBand::Low
            } else if previous_band == BatteryBand::Mid && pct < high_th + h && pct > mid_th {
                BatteryBand::Mid
            } else if pct > high_th {
                BatteryBand::High
            } else if pct > mid_th {
                BatteryBand::Mid
            } else {
                BatteryBand::Low
            };

            let mut target = match band {
                BatteryBand::Ac => policy.ac_gpu_share,
                BatteryBand::High => policy.high_batt_gpu_share,
                BatteryBand::Mid => policy.mid_batt_gpu_share,
                BatteryBand::Low => policy.low_batt_gpu_share,
            };

            if policy.interactive_boost_enabled && band != BatteryBand::Low && is_interactive_active {
                target = (target + 15).min(100);
            }
            PowerDecision {
                gpu_share: clamp_gpu_share(target),
                band,
                should_unload: false,
                should_reload: false,
                should_keep_awake,
            }
        }
    }
}

pub fn check_network_online() -> bool {
    if let Ok(out) = Command::new("/sbin/route").args(["-n", "get", "default"]).output() {
        if out.status.success() {
            let txt = String::from_utf8_lossy(&out.stdout);
            if txt.contains("gateway:") || txt.contains("interface:") {
                return true;
            }
        }
    }
    if let Ok(out) = Command::new("/usr/sbin/scutil").args(["--nwi"]).output() {
        if out.status.success() {
            let txt = String::from_utf8_lossy(&out.stdout);
            if txt.contains("(Reachable)") {
                return true;
            }
        }
    }
    !detect_all_reachable_hosts().is_empty()
}

struct PolicyRuntimeState {
    gpu_share: i64,
    last_band: BatteryBand,
    auto_unloaded_by_policy: bool,
    last_keep_awake: bool,
    last_network_online: bool,
    prev_metrics: Option<SplashRawMetrics>,
    last_decode_live: Option<f64>,
    last_prefill_live: Option<f64>,
    last_inference_activity: Option<std::time::Instant>,
}

pub struct DeckController {
    hermes_home: PathBuf,
    runtime: Mutex<PolicyRuntimeState>,
    splash_label: Mutex<String>,
    jobs_mutex: Mutex<()>,
    wake_child: Mutex<Option<std::process::Child>>,
}

impl Drop for DeckController {
    fn drop(&mut self) {
        self.sync_wake_assertion(false);
    }
}

impl DeckController {
    pub fn new(hermes_home: PathBuf) -> Self {
        let home = std::env::var("HOME").unwrap_or_default();
        let ctrl = Self {
            hermes_home,
            runtime: Mutex::new(PolicyRuntimeState {
                gpu_share: 100,
                last_band: BatteryBand::Ac,
                auto_unloaded_by_policy: false,
                last_keep_awake: false,
                last_network_online: true,
                prev_metrics: None,
                last_decode_live: None,
                last_prefill_live: None,
                last_inference_activity: None,
            }),
            splash_label: Mutex::new(String::new()),
            jobs_mutex: Mutex::new(()),
            wake_child: Mutex::new(None),
        };
        let cfg = ctrl.load_config();
        let label = if !cfg.splash_launch_agent.trim().is_empty() {
            cfg.splash_launch_agent.trim().to_string()
        } else {
            detect_splash_launch_agent(&home).unwrap_or_default()
        };
        *ctrl.splash_label.lock().unwrap() = label;
        if let Ok(raw) = std::fs::read_to_string(ctrl.hermes_home.join("cache/gpu_share")) {
            if let Ok(v) = raw.trim().parse::<i64>() {
                ctrl.runtime.lock().unwrap().gpu_share = clamp_gpu_share(v);
            }
        }
        ctrl
    }

    fn config_path(&self) -> PathBuf {
        self.hermes_home.join("state/hermesbar_config.json")
    }

    fn policy_path(&self) -> PathBuf {
        self.hermes_home.join("state/power_policy.json")
    }

    pub fn splash_unloaded_path(&self) -> PathBuf {
        self.hermes_home.join("cache/splash_unloaded")
    }

    fn eco_force_path(&self) -> PathBuf {
        self.hermes_home.join("cache/eco_mode.force")
    }

    fn discord_allow_path(&self) -> PathBuf {
        self.hermes_home.join("cache/discord_battery_allow")
    }

    fn menubar_plist_path(&self) -> PathBuf {
        let home = std::env::var("HOME").unwrap_or_default();
        PathBuf::from(home).join("Library/LaunchAgents/ai.hermes.menubar.plist")
    }

    pub fn splash_label(&self) -> String {
        self.splash_label.lock().unwrap().clone()
    }

    pub fn splash_plist(&self) -> PathBuf {
        let home = std::env::var("HOME").unwrap_or_default();
        let label = self.splash_label();
        PathBuf::from(home).join(format!("Library/LaunchAgents/{label}.plist"))
    }

    // MARK: Config & Policy persistence

    pub fn load_config(&self) -> AppConfigDTO {
        std::fs::read_to_string(self.config_path())
            .ok()
            .and_then(|s| serde_json::from_str::<AppConfigDTO>(&s).ok())
            .unwrap_or_default()
    }

    pub fn save_config(&self, cfg: &AppConfigDTO) -> Result<AppConfigDTO, String> {
        let _ = std::fs::create_dir_all(self.hermes_home.join("state"));
        let mut clean = cfg.clone();
        clean.splash_url = clean.splash_url.trim().trim_end_matches('/').to_string();
        if clean.splash_url.is_empty() {
            clean.splash_url = default_splash_url();
        }
        let json = serde_json::to_string_pretty(&clean).map_err(|e| e.to_string())?;
        let tmp = self.config_path().with_extension("json.tmp");
        std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, self.config_path()).map_err(|e| e.to_string())?;
        if !clean.splash_launch_agent.trim().is_empty() {
            *self.splash_label.lock().unwrap() = clean.splash_launch_agent.trim().to_string();
        }
        Ok(clean)
    }

    pub fn load_power_policy(&self) -> PowerPolicyDTO {
        std::fs::read_to_string(self.policy_path())
            .ok()
            .and_then(|s| serde_json::from_str::<PowerPolicyDTO>(&s).ok())
            .unwrap_or_default()
    }

    pub fn save_power_policy(&self, policy: &PowerPolicyDTO) -> Result<PowerPolicyDTO, String> {
        let _ = std::fs::create_dir_all(self.hermes_home.join("state"));
        let mut clean = policy.clone();
        clean.ac_gpu_share = clamp_gpu_share(clean.ac_gpu_share);
        clean.high_batt_gpu_share = clamp_gpu_share(clean.high_batt_gpu_share);
        clean.mid_batt_gpu_share = clamp_gpu_share(clean.mid_batt_gpu_share);
        clean.low_batt_gpu_share = clamp_gpu_share(clean.low_batt_gpu_share);
        clean.hysteresis = clean.hysteresis.clamp(0, 15);
        clean.high_batt_threshold = clean.high_batt_threshold.clamp(35, 95);
        clean.mid_batt_threshold = clean.mid_batt_threshold.clamp(10, clean.high_batt_threshold - 5);
        clean.auto_unload_threshold = clean.auto_unload_threshold.clamp(5, 40);
        if !matches!(clean.mode.as_str(), "auto" | "eco" | "perf") {
            clean.mode = "auto".into();
        }
        let json = serde_json::to_string_pretty(&clean).map_err(|e| e.to_string())?;
        let tmp = self.policy_path().with_extension("json.tmp");
        std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, self.policy_path()).map_err(|e| e.to_string())?;
        Ok(clean)
    }

    pub fn reset_power_policy(&self) -> Result<PowerPolicyDTO, String> {
        self.save_power_policy(&PowerPolicyDTO::default())
    }

    pub fn set_power_mode(&self, mode: &str) -> Result<PowerPolicyDTO, String> {
        let mut pol = self.load_power_policy();
        pol.mode = match mode {
            "eco" | "perf" | "auto" => mode.to_string(),
            _ => return Err("Mode invalide (attendu : auto, eco, perf)".into()),
        };
        let saved = self.save_power_policy(&pol)?;
        self.apply_power_policy_now();
        Ok(saved)
    }

    // MARK: Flag toggles

    pub fn is_splash_unloaded(&self) -> bool {
        self.splash_unloaded_path().exists()
    }

    pub fn is_eco_forced(&self) -> bool {
        self.eco_force_path().exists()
    }

    pub fn set_eco_forced(&self, enabled: bool) -> bool {
        let _ = std::fs::create_dir_all(self.hermes_home.join("cache"));
        if enabled {
            let _ = std::fs::write(self.eco_force_path(), "1\n");
        } else {
            let _ = std::fs::remove_file(self.eco_force_path());
        }
        self.apply_power_policy_now();
        self.is_eco_forced()
    }

    pub fn is_discord_allowed_on_battery(&self) -> bool {
        self.discord_allow_path().exists()
    }

    pub fn set_discord_allowed_on_battery(&self, allowed: bool) -> bool {
        let _ = std::fs::create_dir_all(self.hermes_home.join("cache"));
        if allowed {
            let _ = std::fs::write(self.discord_allow_path(), "1\n");
        } else {
            let _ = std::fs::remove_file(self.discord_allow_path());
        }
        self.is_discord_allowed_on_battery()
    }

    pub fn is_launch_at_login(&self) -> bool {
        let Ok(out) = Command::new("/usr/libexec/PlistBuddy")
            .args(["-c", "Print :RunAtLoad", &self.menubar_plist_path().to_string_lossy()])
            .output()
        else {
            return false;
        };
        String::from_utf8_lossy(&out.stdout).trim().eq_ignore_ascii_case("true")
    }

    pub fn set_launch_at_login(&self, enabled: bool) -> Result<bool, String> {
        let plist = self.menubar_plist_path();
        if !plist.exists() {
            return Err("LaunchAgent ai.hermes.menubar.plist introuvable.".into());
        }
        let val = if enabled { "true" } else { "false" };
        let status = Command::new("/usr/libexec/PlistBuddy")
            .args(["-c", &format!("Set :RunAtLoad {val}"), &plist.to_string_lossy()])
            .status()
            .map_err(|e| e.to_string())?;
        if !status.success() {
            let _ = Command::new("/usr/libexec/PlistBuddy")
                .args(["-c", &format!("Add :RunAtLoad bool {val}"), &plist.to_string_lossy()])
                .status();
        }
        Ok(self.is_launch_at_login())
    }

    // MARK: GPU Share & Splash controls

    pub fn set_gpu_share(&self, percent: i64) -> i64 {
        let clamped = clamp_gpu_share(percent);
        self.runtime.lock().unwrap().gpu_share = clamped;
        let _ = std::fs::create_dir_all(self.hermes_home.join("cache"));
        let _ = std::fs::write(
            self.hermes_home.join("cache/gpu_share"),
            format!("{clamped}\n"),
        );

        let url = format!("{}/v1/gpu-share", self.load_config().splash_url.trim_end_matches('/'));
        std::thread::spawn(move || {
            if let Ok(client) = reqwest::blocking::Client::builder()
                .timeout(std::time::Duration::from_secs(2))
                .build()
            {
                let _ = client.post(url).json(&json!({ "percent": clamped })).send();
            }
        });
        clamped
    }

    pub fn get_gpu_share(&self) -> i64 {
        self.runtime.lock().unwrap().gpu_share
    }

    pub fn unload_splash_sync(&self) {
        let label = self.splash_label();
        if label.is_empty() {
            return;
        }
        let _ = std::fs::create_dir_all(self.hermes_home.join("cache"));
        let _ = std::fs::write(self.splash_unloaded_path(), "1\n");
        let uid = unsafe { libc::getuid() };
        let _ = Command::new("/bin/launchctl")
            .args(["bootout", &format!("gui/{uid}/{label}")])
            .output();
    }

    pub fn load_splash_sync(&self) {
        let label = self.splash_label();
        if label.is_empty() {
            return;
        }
        let _ = std::fs::remove_file(self.splash_unloaded_path());
        let uid = unsafe { libc::getuid() };
        let plist = self.splash_plist();
        let boot = Command::new("/bin/launchctl")
            .args(["bootstrap", &format!("gui/{uid}"), &plist.to_string_lossy()])
            .output();
        if boot.map(|o| !o.status.success()).unwrap_or(true) {
            let _ = Command::new("/bin/launchctl")
                .args(["kickstart", "-k", &format!("gui/{uid}/{label}")])
                .output();
        }
    }

    pub fn toggle_splash_unload(&self) -> bool {
        let unloaded = if self.is_splash_unloaded() {
            self.load_splash_sync();
            self.runtime.lock().unwrap().auto_unloaded_by_policy = false;
            false
        } else {
            self.unload_splash_sync();
            self.runtime.lock().unwrap().auto_unloaded_by_policy = false;
            true
        };
        self.apply_power_policy_now();
        unloaded
    }

    pub fn restart_splash(&self) {
        let label = self.splash_label();
        if label.is_empty() {
            return;
        }
        let _ = std::fs::remove_file(self.splash_unloaded_path());
        self.runtime.lock().unwrap().auto_unloaded_by_policy = false;
        let uid = unsafe { libc::getuid() };
        let _ = Command::new("/bin/launchctl")
            .args(["kickstart", "-k", &format!("gui/{uid}/{label}")])
            .output();
    }

    pub fn restart_gateway(&self) {
        let uid = unsafe { libc::getuid() };
        let _ = Command::new("/bin/launchctl")
            .args(["kickstart", "-k", &format!("gui/{uid}/ai.hermes.gateway")])
            .output();
    }

    pub fn toggle_gateway(&self) -> bool {
        let running = check_tcp_open("127.0.0.1:8642");
        let uid = unsafe { libc::getuid() };
        if running {
            let _ = Command::new("/bin/launchctl")
                .args(["bootout", &format!("gui/{uid}/ai.hermes.gateway")])
                .output();
            false
        } else {
            let home = std::env::var("HOME").unwrap_or_default();
            let plist = format!("{home}/Library/LaunchAgents/ai.hermes.gateway.plist");
            let _ = Command::new("/bin/launchctl")
                .args(["bootstrap", &format!("gui/{uid}"), &plist])
                .output();
            true
        }
    }

    pub fn sync_wake_assertion(&self, keep_awake: bool) {
        let mut guard = self.wake_child.lock().unwrap();
        if keep_awake {
            let alive = guard
                .as_mut()
                .map(|child| matches!(child.try_wait(), Ok(None)))
                .unwrap_or(false);
            if !alive {
                let pid = std::process::id().to_string();
                if let Ok(child) = Command::new("/usr/bin/caffeinate")
                    .args(["-i", "-w", &pid])
                    .spawn()
                {
                    *guard = Some(child);
                }
            }
        } else if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    pub fn apply_power_policy_now(&self) {
        let policy = self.load_power_policy();
        let power = read_power_details();
        let splash_unloaded = self.is_splash_unloaded();
        let splash_healthy = !splash_unloaded && check_tcp_open(&host_port_from_url(&self.load_config().splash_url));
        let network_online = check_network_online();
        let eco_forced = self.is_eco_forced();

        let decision = {
            let mut rt = self.runtime.lock().unwrap();
            let active = rt
                .last_inference_activity
                .map(|t| t.elapsed() < std::time::Duration::from_secs(10))
                .unwrap_or(false);
            let d = evaluate_power_policy(
                &policy,
                &power,
                rt.last_band,
                active,
                splash_healthy,
                splash_unloaded,
                rt.auto_unloaded_by_policy,
                network_online,
                eco_forced,
            );
            rt.last_band = d.band;
            rt.last_keep_awake = d.should_keep_awake;
            rt.last_network_online = network_online;
            d
        };

        self.sync_wake_assertion(decision.should_keep_awake);

        if decision.should_unload {
            self.runtime.lock().unwrap().auto_unloaded_by_policy = true;
            self.unload_splash_sync();
            return;
        }
        if decision.should_reload {
            self.runtime.lock().unwrap().auto_unloaded_by_policy = false;
            self.load_splash_sync();
        }
        if self.get_gpu_share() != decision.gpu_share && splash_healthy {
            let _ = self.set_gpu_share(decision.gpu_share);
        }
    }

    // MARK: Telemetry Snapshots

    pub async fn build_snapshot(
        &self,
        brain: &BrainDatabase,
        clients_count: usize,
    ) -> DeckSnapshotDTO {
        let (snap, _, _, _) = self.collect_all(brain, clients_count).await;
        snap
    }

    pub async fn build_full_state(
        &self,
        brain: &BrainDatabase,
        phone_connected: bool,
        phone_device_name: String,
    ) -> DeckFullStateDTO {
        let clients_count = if phone_connected { 1 } else { 0 };
        let (snapshot, power, channels, inference_active) = self.collect_all(brain, clients_count).await;
        let config = self.load_config();
        let power_policy = self.load_power_policy();
        let hosts = detect_all_reachable_hosts();
        let mut companion_bound_hosts: Vec<String> = vec!["127.0.0.1".into()];
        let mut companion_urls: Vec<String> = vec![format!("http://127.0.0.1:{}", config.companion_port)];
        for (ip, _) in hosts {
            companion_bound_hosts.push(ip.clone());
            companion_urls.push(format!("http://{ip}:{}", config.companion_port));
        }

        let (keep_awake_active, network_online) = {
            let rt = self.runtime.lock().unwrap();
            (rt.last_keep_awake, rt.last_network_online)
        };

        DeckFullStateDTO {
            snapshot,
            power,
            channels,
            eco_forced: self.is_eco_forced(),
            discord_allowed_on_battery: self.is_discord_allowed_on_battery(),
            launch_at_login: self.is_launch_at_login(),
            config,
            power_policy,
            companion_urls,
            companion_bound_hosts,
            phone_connected,
            phone_device_name,
            inference_active,
            keep_awake_active,
            network_online,
        }
    }

    async fn collect_all(
        &self,
        brain: &BrainDatabase,
        clients_count: usize,
    ) -> (DeckSnapshotDTO, PowerDetailsDTO, ChannelsStatusDTO, bool) {
        let cfg = self.load_config();
        let (ram_used, ram_total) = read_memory_gb();
        let cpu = read_cpu_percent();
        let (gpu_pct, gpu_mem) = read_gpu_stats();
        let power = read_power_details();
        let gateway_running = check_tcp_open("127.0.0.1:8642");
        let (splash_healthy, active_model, max_ctx, raw_metrics) =
            probe_splash(&cfg.splash_url).await;

        let (decode_live, prefill_live, ttft_ms, itl_ms, decode_avg, prefill_avg, thermal_label, thermal_warning, inference_active, gpu_share) = {
            let mut rt = self.runtime.lock().unwrap();
            if let Some(m) = raw_metrics {
                if let Some((d_tok, d_ms, p_tok, p_ms)) = rt.prev_metrics.as_ref().map(|prev| {
                    (
                        m.decode_tokens - prev.decode_tokens,
                        m.decode_wall_ms - prev.decode_wall_ms,
                        m.prefill_tokens - prev.prefill_tokens,
                        m.prefill_wall_ms - prev.prefill_wall_ms,
                    )
                }) {
                    if d_tok > 0.0 && d_ms > 5.0 {
                        let rate = (d_tok / (d_ms / 1000.0)).clamp(0.0, 2000.0);
                        rt.last_decode_live = Some(rate);
                        rt.last_inference_activity = Some(std::time::Instant::now());
                    }
                    if p_tok > 0.0 && p_ms > 5.0 {
                        let rate = (p_tok / (p_ms / 1000.0)).clamp(0.0, 50_000.0);
                        rt.last_prefill_live = Some(rate);
                        rt.last_inference_activity = Some(std::time::Instant::now());
                    }
                }
                if m.gpu_share_percent >= 50 {
                    rt.gpu_share = clamp_gpu_share(m.gpu_share_percent);
                }
                let active = rt
                    .last_inference_activity
                    .map(|t| t.elapsed() < std::time::Duration::from_secs(6))
                    .unwrap_or(false);
                let out = (
                    if active { rt.last_decode_live } else { None },
                    if active { rt.last_prefill_live } else { None },
                    (m.ttft_p50_ms > 0.0).then_some(m.ttft_p50_ms),
                    (m.itl_p50_ms > 0.0).then_some(m.itl_p50_ms),
                    (m.decode_avg_tok_s > 0.0).then_some(m.decode_avg_tok_s),
                    (m.prefill_avg_tok_s > 0.0).then_some(m.prefill_avg_tok_s),
                    m.thermal_label.clone(),
                    m.thermal_warning,
                    active,
                    rt.gpu_share,
                );
                rt.prev_metrics = Some(m);
                out
            } else {
                (None, None, None, None, None, None, "Nominal".into(), false, false, rt.gpu_share)
            }
        };

        let bstats = brain.stats();
        let crons = self.list_crons();
        let channels = ChannelsStatusDTO {
            whatsapp_ok: check_tcp_open("127.0.0.1:3000"),
            imessage_ok: check_imessage_ok(&crons),
            discord_ok: power.on_ac || self.is_discord_allowed_on_battery(),
        };

        let snap = DeckSnapshotDTO {
            timestamp: Utc::now().to_rfc3339(),
            host_name: host_display_name(),
            cpu_percent: cpu,
            gpu_percent: gpu_pct,
            gpu_mem_gb: gpu_mem,
            ram_used_gb: ram_used,
            ram_total_gb: ram_total,
            power_watts: power.system_load_watts,
            battery_percent: power.percent,
            on_ac: power.on_ac,
            bypass_active: power.bypass_active,
            thermal_label,
            thermal_warning,
            gateway_running,
            splash_healthy,
            splash_unloaded: self.is_splash_unloaded(),
            active_engine: "Splash".into(),
            active_model,
            max_context_label: max_ctx,
            gpu_share,
            decode_tok_s: decode_live,
            prefill_tok_s: prefill_live,
            ttft_ms,
            itl_ms,
            decode_avg_tok_s: decode_avg,
            prefill_avg_tok_s: prefill_avg,
            brain_total: bstats.active,
            brain_archived: bstats.archived,
            brain_kind_counts: bstats.by_kind,
            cron_count: crons.len(),
            companion_clients_count: clients_count,
        };
        (snap, power, channels, inference_active)
    }

    // MARK: Crons (jobs.json)

    fn jobs_path(&self) -> PathBuf {
        self.hermes_home.join("cron/jobs.json")
    }

    fn jobs_lock_path(&self) -> PathBuf {
        self.hermes_home.join("cron/.jobs.lock")
    }

    fn with_jobs_lock<T, F>(&self, f: F) -> Result<T, String>
    where
        F: FnOnce() -> T,
    {
        use std::os::unix::io::AsRawFd;
        let _in_proc = self.jobs_mutex.lock().unwrap();
        let lock_path = self.jobs_lock_path();
        if let Some(parent) = lock_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let lock_file = std::fs::OpenOptions::new()
            .create(true)
            .read(true)
            .write(true)
            .open(&lock_path)
            .map_err(|e| format!("Failed to open jobs lock: {e}"))?;
        let rc = unsafe { libc::flock(lock_file.as_raw_fd(), libc::LOCK_EX) };
        if rc != 0 {
            return Err(format!(
                "Failed to acquire jobs lock: {}",
                std::io::Error::last_os_error()
            ));
        }
        let res = f();
        unsafe {
            libc::flock(lock_file.as_raw_fd(), libc::LOCK_UN);
        }
        Ok(res)
    }

    fn write_jobs_atomic(&self, val: &Value) -> Result<(), String> {
        use std::io::Write;
        use std::os::unix::fs::PermissionsExt;
        let path = self.jobs_path();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let out = serde_json::to_string_pretty(val).map_err(|e| e.to_string())?;
        let tmp = path.with_file_name(format!(
            "jobs.json.tmp.{}.{}",
            std::process::id(),
            crate::auth::random_hex(4)
        ));
        {
            let mut f = std::fs::OpenOptions::new()
                .create_new(true)
                .write(true)
                .open(&tmp)
                .map_err(|e| e.to_string())?;
            f.set_permissions(std::fs::Permissions::from_mode(0o600))
                .map_err(|e| e.to_string())?;
            f.write_all(out.as_bytes()).map_err(|e| e.to_string())?;
            let _ = f.sync_all();
        }
        std::fs::rename(&tmp, &path).map_err(|e| {
            let _ = std::fs::remove_file(&tmp);
            e.to_string()
        })?;
        Ok(())
    }

    fn map_cron_job(j: &Value) -> Option<CronJobDTO> {
        let id = j.get("id").and_then(|v| v.as_str())?.to_string();
        let name = j
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or(&id)
            .to_string();
        let sched = j
            .get("schedule_display")
            .and_then(|v| v.as_str())
            .or_else(|| {
                j.get("schedule")
                    .and_then(|s| s.get("display"))
                    .and_then(|v| v.as_str())
            })
            .or_else(|| {
                j.get("schedule")
                    .and_then(|s| s.get("expr"))
                    .and_then(|v| v.as_str())
            })
            .unwrap_or("")
            .to_string();
        let description = j
            .get("description")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let prompt = j
            .get("prompt")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let script = j
            .get("script")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let enabled = j.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true);
        let streak = j.get("failure_streak").and_then(|v| v.as_i64()).unwrap_or(0);
        let state = if streak > 0 {
            "error"
        } else if enabled {
            "active"
        } else {
            "paused"
        }
        .to_string();
        let last_status = j
            .get("last_status")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let last_run = j
            .get("last_run_at")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        Some(CronJobDTO {
            id,
            name,
            schedule: sched,
            description,
            prompt,
            script,
            enabled,
            state,
            last_status,
            last_run,
        })
    }

    pub fn list_crons(&self) -> Vec<CronJobDTO> {
        let Ok(raw) = std::fs::read_to_string(self.jobs_path()) else {
            return Vec::new();
        };
        let Ok(val) = serde_json::from_str::<Value>(&raw) else {
            return Vec::new();
        };
        let arr = val
            .get("jobs")
            .and_then(|v| v.as_array())
            .or_else(|| val.as_array());
        let Some(jobs) = arr else {
            return Vec::new();
        };
        jobs.iter().filter_map(Self::map_cron_job).collect()
    }

    pub fn toggle_cron(&self, id: &str, enabled: bool) -> bool {
        self.with_jobs_lock(|| {
            let path = self.jobs_path();
            let Ok(raw) = std::fs::read_to_string(&path) else {
                return false;
            };
            let Ok(mut val) = serde_json::from_str::<Value>(&raw) else {
                return false;
            };
            let mut changed = false;
            {
                let arr_opt = if val.get("jobs").is_some() {
                    val.get_mut("jobs").and_then(|v| v.as_array_mut())
                } else {
                    val.as_array_mut()
                };
                if let Some(arr) = arr_opt {
                    for j in arr.iter_mut() {
                        if j.get("id").and_then(|v| v.as_str()) == Some(id) {
                            j["enabled"] = json!(enabled);
                            if enabled {
                                j["state"] = json!("scheduled");
                                if j.get("paused_at").is_some() {
                                    j["paused_at"] = Value::Null;
                                }
                            } else {
                                j["state"] = json!("paused");
                                j["paused_at"] = json!(Utc::now().to_rfc3339());
                            }
                            changed = true;
                        }
                    }
                }
            }
            if changed {
                if val.is_object() {
                    val["updated_at"] = json!(Utc::now().to_rfc3339());
                }
                return self.write_jobs_atomic(&val).is_ok();
            }
            false
        })
        .unwrap_or(false)
    }

    pub fn create_cron(
        &self,
        name: &str,
        schedule: &str,
        description: &str,
        prompt: &str,
        script: &str,
        enabled: bool,
    ) -> Result<String, String> {
        let name_t = name.trim();
        let sched_t = schedule.trim();
        let desc_t = description.trim();
        let prompt_t = prompt.trim();
        let script_t = script.trim();

        if name_t.is_empty() {
            return Err("Nom de routine requis.".into());
        }
        if sched_t.is_empty() {
            return Err("Planification requise.".into());
        }
        if prompt_t.is_empty() && script_t.is_empty() {
            return Err("Prompt ou script requis.".into());
        }

        self.with_jobs_lock(|| {
            let path = self.jobs_path();
            let raw = std::fs::read_to_string(&path).unwrap_or_else(|_| "{\"jobs\":[]}".into());
            let mut val: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
            let id = uuid::Uuid::new_v4().simple().to_string()[..12].to_string();
            let sched_obj = parse_cron_schedule(sched_t);
            let sched_disp = sched_obj
                .get("display")
                .and_then(|v| v.as_str())
                .unwrap_or(sched_t)
                .to_string();
            let no_agent = !script_t.is_empty() && prompt_t.is_empty();
            let mut job = json!({
                "id": id,
                "name": name_t,
                "schedule": sched_obj,
                "schedule_display": sched_disp,
                "description": desc_t,
                "prompt": prompt_t,
                "enabled": enabled,
                "deliver": "local",
                "state": if enabled { "scheduled" } else { "paused" },
                "failure_streak": 0,
                "created_at": Utc::now().to_rfc3339(),
            });
            if !script_t.is_empty() {
                job["script"] = json!(script_t);
                job["no_agent"] = json!(no_agent);
            }
            if let Some(arr) = val.get_mut("jobs").and_then(|v| v.as_array_mut()) {
                arr.push(job);
            } else if let Some(arr) = val.as_array_mut() {
                arr.push(job);
            } else {
                return Err("Format jobs.json invalide".into());
            }
            if val.is_object() {
                val["updated_at"] = json!(Utc::now().to_rfc3339());
            }
            self.write_jobs_atomic(&val)?;
            Ok(id)
        })?
    }

    pub fn update_cron(
        &self,
        id: &str,
        name: Option<&str>,
        schedule: Option<&str>,
        description: Option<&str>,
        prompt: Option<&str>,
        script: Option<&str>,
        enabled: Option<bool>,
    ) -> Result<CronJobDTO, String> {
        self.with_jobs_lock(|| {
            let path = self.jobs_path();
            let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
            let mut val: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
            let mut updated_dto: Option<CronJobDTO> = None;
            {
                let arr_opt = if val.get("jobs").is_some() {
                    val.get_mut("jobs").and_then(|v| v.as_array_mut())
                } else {
                    val.as_array_mut()
                };
                let Some(arr) = arr_opt else {
                    return Err("Format jobs.json invalide".into());
                };
                for j in arr.iter_mut() {
                    if j.get("id").and_then(|v| v.as_str()) != Some(id) {
                        continue;
                    }
                    if let Some(n) = name {
                        let t = n.trim();
                        if t.is_empty() {
                            return Err("Nom de routine requis.".into());
                        }
                        j["name"] = json!(t);
                    }
                    if let Some(s) = schedule {
                        let t = s.trim();
                        if t.is_empty() {
                            return Err("Planification requise.".into());
                        }
                        let current_disp = j
                            .get("schedule_display")
                            .and_then(|v| v.as_str())
                            .or_else(|| {
                                j.get("schedule")
                                    .and_then(|sc| sc.get("display"))
                                    .and_then(|v| v.as_str())
                            })
                            .or_else(|| {
                                j.get("schedule")
                                    .and_then(|sc| sc.get("expr"))
                                    .and_then(|v| v.as_str())
                            })
                            .unwrap_or("");
                        if t != current_disp {
                            let parsed = parse_cron_schedule(t);
                            let disp = parsed
                                .get("display")
                                .and_then(|v| v.as_str())
                                .unwrap_or(t)
                                .to_string();
                            j["schedule"] = parsed;
                            j["schedule_display"] = json!(disp);
                        }
                    }
                    if let Some(d) = description {
                        j["description"] = json!(d.trim());
                    }
                    if let Some(p) = prompt {
                        j["prompt"] = json!(p.trim());
                    }
                    if let Some(sc) = script {
                        let sc_t = sc.trim();
                        let cur_sc = j.get("script").and_then(|v| v.as_str()).unwrap_or("");
                        if sc_t != cur_sc {
                            if sc_t.is_empty() {
                                j["script"] = Value::Null;
                            } else {
                                j["script"] = json!(sc_t);
                            }
                        }
                    }
                    if let Some(en) = enabled {
                        let cur_en = j.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true);
                        if en != cur_en {
                            j["enabled"] = json!(en);
                            if en {
                                j["state"] = json!("scheduled");
                                if j.get("paused_at").is_some() {
                                    j["paused_at"] = Value::Null;
                                }
                            } else {
                                j["state"] = json!("paused");
                                j["paused_at"] = json!(Utc::now().to_rfc3339());
                            }
                        }
                    }
                    updated_dto = Self::map_cron_job(j);
                    break;
                }
            }
            let Some(dto) = updated_dto else {
                return Err("Routine introuvable.".into());
            };
            if val.is_object() {
                val["updated_at"] = json!(Utc::now().to_rfc3339());
            }
            self.write_jobs_atomic(&val)?;
            Ok(dto)
        })?
    }

    pub fn delete_cron(&self, id: &str) -> bool {
        self.with_jobs_lock(|| {
            let path = self.jobs_path();
            let Ok(raw) = std::fs::read_to_string(&path) else {
                return false;
            };
            let Ok(mut val) = serde_json::from_str::<Value>(&raw) else {
                return false;
            };
            let mut removed = false;
            {
                let arr_opt = if val.get("jobs").is_some() {
                    val.get_mut("jobs").and_then(|v| v.as_array_mut())
                } else {
                    val.as_array_mut()
                };
                if let Some(arr) = arr_opt {
                    let before = arr.len();
                    arr.retain(|j| j.get("id").and_then(|v| v.as_str()) != Some(id));
                    removed = arr.len() != before;
                }
            }
            if removed {
                if val.is_object() {
                    val["updated_at"] = json!(Utc::now().to_rfc3339());
                }
                return self.write_jobs_atomic(&val).is_ok();
            }
            false
        })
        .unwrap_or(false)
    }

    pub fn run_cron(&self, id: &str) -> bool {
        let hermes_bin = self.hermes_home.join("hermes-agent/.hermes/bin/hermes");
        if !hermes_bin.exists() {
            return false;
        }
        let id_owned = id.to_string();
        std::thread::spawn(move || {
            let _ = Command::new(hermes_bin)
                .args(["cron", "run", &id_owned])
                .output();
        });
        true
    }
}

pub fn parse_cron_schedule(raw: &str) -> Value {
    let trimmed = raw.trim();
    let lower = trimmed.to_ascii_lowercase();
    if let Some(rest) = lower.strip_prefix("every") {
        if rest.starts_with(char::is_whitespace) {
            let unit_str = rest.trim();
            if let Some(num_str) = unit_str.strip_suffix('m') {
                if let Ok(mins) = num_str.trim().parse::<i64>() {
                    if mins > 0 {
                        let display = format!("every {mins}m");
                        return json!({
                            "kind": "interval",
                            "minutes": mins,
                            "display": display,
                        });
                    }
                }
            } else if let Some(num_str) = unit_str.strip_suffix('h') {
                if let Ok(hours) = num_str.trim().parse::<i64>() {
                    if hours > 0 {
                        let mins = hours.saturating_mul(60);
                        let display = format!("every {hours}h");
                        return json!({
                            "kind": "interval",
                            "minutes": mins,
                            "display": display,
                        });
                    }
                }
            }
        }
    }
    json!({
        "kind": "cron",
        "expr": trimmed,
        "display": trimmed,
    })
}

fn check_imessage_ok(crons: &[CronJobDTO]) -> bool {
    if let Some(c) = crons.iter().find(|c| c.name.contains("imsg")) {
        return c.enabled && !c.last_status.contains("IMSG_NO_ACCESS");
    }
    let home = std::env::var("HOME").unwrap_or_default();
    PathBuf::from(home).join("Library/Messages/chat.db").exists()
}

fn host_port_from_url(url: &str) -> String {
    let trimmed = url
        .trim()
        .trim_start_matches("http://")
        .trim_start_matches("https://");
    let host_port = trimmed.split('/').next().unwrap_or("127.0.0.1:8000");
    if host_port.contains(':') {
        host_port.to_string()
    } else {
        format!("{host_port}:8000")
    }
}

fn detect_splash_launch_agent(home: &str) -> Option<String> {
    let dir = PathBuf::from(home).join("Library/LaunchAgents");
    let rd = std::fs::read_dir(dir).ok()?;
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        let low = name.to_lowercase();
        if low.contains("splash") && !low.contains("bridge") && name.ends_with(".plist") {
            return Some(name.trim_end_matches(".plist").to_string());
        }
    }
    None
}

fn check_tcp_open(addr: &str) -> bool {
    let Ok(sa) = addr.parse::<std::net::SocketAddr>() else {
        return false;
    };
    std::net::TcpStream::connect_timeout(&sa, std::time::Duration::from_millis(220)).is_ok()
}

fn read_memory_gb() -> (f64, f64) {
    let total_bytes: f64 = Command::new("/usr/sbin/sysctl")
        .args(["-n", "hw.memsize"])
        .output()
        .ok()
        .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<f64>().ok())
        .unwrap_or(48.0 * 1_073_741_824.0);
    let total_gb = total_bytes / 1_073_741_824.0;

    let out = Command::new("/usr/bin/vm_stat")
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
        .unwrap_or_default();
    let mut page_size = 16384.0f64;
    let mut active = 0.0f64;
    let mut wired = 0.0f64;
    let mut comp = 0.0f64;
    for line in out.lines() {
        if let Some(idx) = line.find("page size of ") {
            let rest = &line[idx + 13..];
            if let Some(end) = rest.find(' ') {
                page_size = rest[..end].parse::<f64>().unwrap_or(16384.0);
            }
        } else if line.starts_with("Pages active:") {
            active = parse_vm_pages(line);
        } else if line.starts_with("Pages wired down:") {
            wired = parse_vm_pages(line);
        } else if line.starts_with("Pages occupied by compressor:") {
            comp = parse_vm_pages(line);
        }
    }
    let used_gb = ((active + wired + comp) * page_size / 1_073_741_824.0).min(total_gb);
    (used_gb, total_gb)
}

fn parse_vm_pages(line: &str) -> f64 {
    line.split(':')
        .nth(1)
        .map(|s| s.trim().trim_end_matches('.'))
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(0.0)
}

fn read_cpu_percent() -> f64 {
    let Ok(out) = Command::new("/usr/bin/top")
        .args(["-l", "1", "-n", "0", "-stats", "cpu"])
        .output()
    else {
        return 0.0;
    };
    let text = String::from_utf8_lossy(&out.stdout);
    for line in text.lines() {
        if line.starts_with("CPU usage:") {
            if let Some(idx) = line.find("idle") {
                let before = line[..idx].trim();
                if let Some(tok) = before.split(',').last() {
                    if let Ok(idle) = tok.trim().trim_end_matches('%').parse::<f64>() {
                        return (100.0 - idle).clamp(0.0, 100.0);
                    }
                }
            }
        }
    }
    0.0
}

fn read_gpu_stats() -> (f64, f64) {
    let Ok(out) = Command::new("/usr/sbin/ioreg")
        .args(["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"])
        .output()
    else {
        return (0.0, 0.0);
    };
    let text = String::from_utf8_lossy(&out.stdout);
    let mut util = 0.0;
    let mut mem_bytes = 0.0;
    if let Some(pos) = text.find("\"Device Utilization %\"=") {
        let rest = &text[pos + 23..];
        let num: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
        util = num.parse::<f64>().unwrap_or(0.0);
    }
    if let Some(pos) = text.find("\"In use system memory\"=") {
        let rest = &text[pos + 23..];
        let num: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
        mem_bytes = num.parse::<f64>().unwrap_or(0.0);
    }
    (util.clamp(0.0, 100.0), mem_bytes / 1_073_741_824.0)
}

pub fn parse_signed_i64(raw: &str) -> Option<i64> {
    let t = raw.trim();
    if let Ok(v) = t.parse::<i64>() {
        return Some(v);
    }
    t.parse::<u64>().ok().map(|u| u as i64)
}

pub fn parse_apple_smart_battery(out: &str) -> PowerDetailsDTO {
    if out.trim().is_empty() {
        return PowerDetailsDTO::default();
    }

    let top_level = |key: &str| -> Option<String> {
        let needle = format!("\"{key}\" = ");
        for line in out.lines() {
            if let Some(pos) = line.find(&needle) {
                return Some(line[pos + needle.len()..].trim().to_string());
            }
        }
        None
    };

    let dict_val = |dict_key: &str, field: &str| -> Option<i64> {
        let dict_needle = format!("\"{dict_key}\" = {{");
        let line = out.lines().find(|l| l.contains(&dict_needle))?;
        let field_needle = format!("\"{field}\"=");
        let pos = line.find(&field_needle)?;
        let rest = &line[pos + field_needle.len()..];
        let num: String = rest
            .chars()
            .take_while(|c| c.is_ascii_digit() || *c == '-')
            .collect();
        parse_signed_i64(&num)
    };

    let on_ac = top_level("ExternalConnected").as_deref() == Some("Yes");
    let is_charging = top_level("IsCharging").as_deref() == Some("Yes");
    let pct = top_level("CurrentCapacity")
        .and_then(|s| parse_signed_i64(&s))
        .unwrap_or(100)
        .clamp(0, 100);
    let cycles = top_level("CycleCount")
        .and_then(|s| parse_signed_i64(&s))
        .unwrap_or(0);
    let adapter_watts = dict_val("AdapterDetails", "Watts").unwrap_or(0);
    let max_cap_mah = dict_val("BatteryData", "AppleRawMaxCapacity").unwrap_or(0);
    let design_cap_mah = dict_val("BatteryData", "DesignCapacity").unwrap_or(0);
    let health_percent = if design_cap_mah > 0 && max_cap_mah > 0 {
        ((max_cap_mah as f64 / design_cap_mah as f64) * 100.0).round().clamp(0.0, 100.0) as i64
    } else {
        100
    };

    let sys_load_mw = dict_val("PowerTelemetryData", "SystemLoad").unwrap_or(0);
    let sys_in_mw = dict_val("PowerTelemetryData", "SystemPowerIn").unwrap_or(0);
    let batt_mw = dict_val("PowerTelemetryData", "BatteryPower").unwrap_or(0);
    let volt_mv = dict_val("PowerTelemetryData", "SystemVoltageIn").unwrap_or(0);
    let curr_ma = dict_val("PowerTelemetryData", "SystemCurrentIn").unwrap_or(0);

    PowerDetailsDTO {
        valid: true,
        on_ac,
        percent: pct,
        is_charging,
        bypass_active: on_ac && !is_charging && batt_mw.abs() < 500,
        cycle_count: cycles,
        adapter_watts,
        system_load_watts: (sys_load_mw as f64 / 1000.0).max(0.0),
        system_power_in_watts: (sys_in_mw as f64 / 1000.0).max(0.0),
        battery_power_watts: batt_mw as f64 / 1000.0,
        voltage_in_v: (volt_mv as f64 / 1000.0).max(0.0),
        current_in_a: (curr_ma as f64 / 1000.0).max(0.0),
        max_capacity_mah: max_cap_mah,
        design_capacity_mah: design_cap_mah,
        health_percent,
    }
}

fn read_power_details() -> PowerDetailsDTO {
    let Ok(out) = Command::new("/usr/sbin/ioreg")
        .args(["-r", "-c", "AppleSmartBattery", "-w", "0"])
        .output()
    else {
        return PowerDetailsDTO::default();
    };
    parse_apple_smart_battery(&String::from_utf8_lossy(&out.stdout))
}

fn prom_value(text: &str, key: &str) -> Option<f64> {
    for raw in text.lines() {
        let line = raw.trim();
        if line.starts_with('#') {
            continue;
        }
        if line.starts_with(&format!("{key} ")) || line.starts_with(&format!("{key}{{")) {
            let val_str = line.rsplit(' ').next()?.trim();
            if let Ok(v) = val_str.parse::<f64>() {
                return Some(v);
            }
        }
    }
    None
}

pub fn parse_splash_metrics(text: &str) -> Option<SplashRawMetrics> {
    if !text.contains("splash_") {
        return None;
    }
    let dec_tok = prom_value(text, "splash_decode_output_tokens_total").unwrap_or(0.0);
    let dec_wall = prom_value(text, "splash_decode_wall_milliseconds_total").unwrap_or(0.0);
    let pre_tok = prom_value(text, "splash_prefill_input_tokens_total").unwrap_or(0.0);
    let pre_wall = prom_value(text, "splash_prefill_wall_milliseconds_total").unwrap_or(0.0);

    let (thermal_label, thermal_warning) = if prom_value(text, "splash_thermal_state{state=\"critical\"}").unwrap_or(0.0) > 0.5 {
        ("Critique".to_string(), true)
    } else if prom_value(text, "splash_thermal_state{state=\"serious\"}").unwrap_or(0.0) > 0.5 {
        ("Chaud".to_string(), true)
    } else if prom_value(text, "splash_thermal_state{state=\"fair\"}").unwrap_or(0.0) > 0.5 {
        ("Tiède".to_string(), false)
    } else {
        ("Nominal".to_string(), false)
    };

    Some(SplashRawMetrics {
        decode_tokens: dec_tok,
        decode_wall_ms: dec_wall,
        prefill_tokens: pre_tok,
        prefill_wall_ms: pre_wall,
        ttft_p50_ms: prom_value(text, "splash_ttft_p50_milliseconds").unwrap_or(0.0),
        itl_p50_ms: prom_value(text, "splash_itl_p50_milliseconds").unwrap_or(0.0),
        decode_avg_tok_s: prom_value(text, "splash_decode_tokens_per_second").unwrap_or(0.0),
        prefill_avg_tok_s: prom_value(text, "splash_prefill_tokens_per_second").unwrap_or(0.0),
        gpu_share_percent: prom_value(text, "splash_gpu_share_percent")
            .map(|v| v.round() as i64)
            .unwrap_or(100),
        thermal_label,
        thermal_warning,
    })
}

async fn probe_splash(base_url: &str) -> (bool, String, String, Option<SplashRawMetrics>) {
    let clean = base_url.trim().trim_end_matches('/');
    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(1000))
        .build()
    {
        Ok(c) => c,
        Err(_) => return (false, String::new(), "—".into(), None),
    };

    let raw_metrics = match client.get(format!("{clean}/metrics")).send().await {
        Ok(r) if r.status().is_success() => r.text().await.ok().and_then(|t| parse_splash_metrics(&t)),
        _ => None,
    };

    let Ok(resp) = client.get(format!("{clean}/v1/models")).send().await else {
        return (raw_metrics.is_some(), String::new(), "—".into(), raw_metrics);
    };
    if !resp.status().is_success() {
        return (raw_metrics.is_some(), String::new(), "—".into(), raw_metrics);
    }
    let Ok(val) = resp.json::<Value>().await else {
        return (true, String::new(), "—".into(), raw_metrics);
    };
    let first = val.get("data").and_then(|d| d.as_array()).and_then(|a| a.first());
    let model = first
        .and_then(|m| m.get("id"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let ctx_len = first
        .and_then(|m| m.get("max_model_len").or_else(|| m.get("context_length")))
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let ctx_label = if ctx_len >= 1_000_000 {
        format!("{}M", ctx_len / 1_000_000)
    } else if ctx_len >= 1000 {
        format!("{}K", ctx_len / 1000)
    } else {
        "—".into()
    };
    (true, model, ctx_label, raw_metrics)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_splash_prometheus_metrics() {
        let sample = r#"
# HELP splash_info info
splash_info{runtime="native"} 1
splash_thermal_state{state="nominal"} 1
splash_thermal_state{state="serious"} 0
splash_decode_output_tokens_total 1200
splash_decode_wall_milliseconds_total 10000
splash_prefill_input_tokens_total 5000
splash_prefill_wall_milliseconds_total 6000
splash_ttft_p50_milliseconds 142.5
splash_itl_p50_milliseconds 10.2
splash_decode_tokens_per_second 98.4
splash_prefill_tokens_per_second 780.1
splash_gpu_share_percent 85
"#;
        let m = parse_splash_metrics(sample).unwrap();
        assert_eq!(m.decode_tokens, 1200.0);
        assert_eq!(m.decode_avg_tok_s, 98.4);
        assert_eq!(m.ttft_p50_ms, 142.5);
        assert_eq!(m.gpu_share_percent, 85);
        assert_eq!(m.thermal_label, "Nominal");
        assert!(!m.thermal_warning);
    }

    #[test]
    fn parses_apple_smart_battery_signed_uint64() {
        // -2000 mW encoded as uint64
        let neg = (-2000i64) as u64;
        let sample = format!(
            r#"
"ExternalConnected" = Yes
"IsCharging" = No
"CurrentCapacity" = 90
"CycleCount" = 42
"AdapterDetails" = {{"Watts"=70}}
"BatteryData" = {{"AppleRawMaxCapacity"=6000,"DesignCapacity"=6200}}
"PowerTelemetryData" = {{"SystemLoad"=14500,"SystemPowerIn"=14800,"BatteryPower"={neg},"SystemVoltageIn"=20000,"SystemCurrentIn"=740}}
"#
        );
        let p = parse_apple_smart_battery(&sample);
        assert!(p.valid);
        assert!(p.on_ac);
        assert_eq!(p.percent, 90);
        assert_eq!(p.adapter_watts, 70);
        assert_eq!(p.system_load_watts, 14.5);
        assert_eq!(p.battery_power_watts, -2.0);
        assert!(!p.bypass_active);
        assert_eq!(p.health_percent, 97);
    }

    #[test]
    fn power_policy_handles_bands_hysteresis_and_auto_unload() {
        let pol = PowerPolicyDTO::default();
        let mut p = PowerDetailsDTO::default();
        p.valid = true;
        p.on_ac = false;
        p.percent = 12;

        let d1 = evaluate_power_policy(&pol, &p, BatteryBand::Low, false, true, false, false, true, false);
        assert!(d1.should_unload);
        assert!(!d1.should_keep_awake);

        p.on_ac = true;
        p.percent = 18;
        let d2 = evaluate_power_policy(&pol, &p, BatteryBand::Low, false, false, true, true, true, false);
        assert!(d2.should_reload);
        assert_eq!(d2.gpu_share, 100);
        assert!(d2.should_keep_awake);

        p.on_ac = false;
        p.percent = 28; // within hysteresis of mid=25 + 5
        let d3 = evaluate_power_policy(&pol, &p, BatteryBand::Low, false, true, false, false, true, false);
        assert_eq!(d3.band, BatteryBand::Low);
        assert_eq!(d3.gpu_share, 50);
        assert!(d3.should_keep_awake);

        p.percent = 50;
        let d4 = evaluate_power_policy(&pol, &p, BatteryBand::Mid, true, true, false, false, true, false);
        assert_eq!(d4.band, BatteryBand::Mid);
        assert_eq!(d4.gpu_share, 70); // 55 + 15 interactive boost
        assert!(d4.should_keep_awake);
    }

    #[test]
    fn power_policy_keep_awake_respects_network_battery_and_eco() {
        let mut pol = PowerPolicyDTO::default();
        let mut p = PowerDetailsDTO::default();
        p.valid = true;

        // 1. On AC -> always keep awake
        p.on_ac = true;
        p.percent = 50;
        assert!(evaluate_power_policy(&pol, &p, BatteryBand::Ac, false, true, false, false, false, true).should_keep_awake);

        // 2. On battery >60% with network -> awake + 85% GPU
        p.on_ac = false;
        p.percent = 70;
        let hi = evaluate_power_policy(&pol, &p, BatteryBand::High, false, true, false, false, true, false);
        assert!(hi.should_keep_awake);
        assert_eq!(hi.gpu_share, 85);

        // 3. On battery 40% with network -> awake + 55% GPU
        p.percent = 40;
        let mid = evaluate_power_policy(&pol, &p, BatteryBand::Mid, false, true, false, false, true, false);
        assert!(mid.should_keep_awake);
        assert_eq!(mid.gpu_share, 55);

        // 4. On battery 20% with network -> awake + 50% GPU
        p.percent = 20;
        let low = evaluate_power_policy(&pol, &p, BatteryBand::Low, false, true, false, false, true, false);
        assert!(low.should_keep_awake);
        assert_eq!(low.gpu_share, 50);

        // 5. On battery 14% (<= 15%) with network -> unload + allow sleep
        p.percent = 14;
        let crit = evaluate_power_policy(&pol, &p, BatteryBand::Low, false, true, false, false, true, false);
        assert!(crit.should_unload);
        assert!(!crit.should_keep_awake);

        // 6. On battery 80% WITHOUT network -> allow sleep
        p.percent = 80;
        assert!(!evaluate_power_policy(&pol, &p, BatteryBand::High, false, true, false, false, false, false).should_keep_awake);

        // 7. On battery 80% WITH network in eco_forced -> allow sleep
        assert!(!evaluate_power_policy(&pol, &p, BatteryBand::High, false, true, false, false, true, true).should_keep_awake);

        // 8. On battery 80% WITH network when option disabled -> allow sleep
        pol.keep_awake_on_battery_with_network = false;
        assert!(!evaluate_power_policy(&pol, &p, BatteryBand::High, false, true, false, false, true, false).should_keep_awake);

        // 9. Perf mode still obeys critical auto-unload threshold
        pol.mode = "perf".into();
        pol.keep_awake_on_battery_with_network = true;
        p.percent = 14;
        let perf_crit = evaluate_power_policy(&pol, &p, BatteryBand::Low, false, true, false, false, true, false);
        assert!(perf_crit.should_unload);
        assert!(!perf_crit.should_keep_awake);
    }

    #[test]
    fn test_cron_crud_description_and_field_preservation() {
        use std::os::unix::fs::PermissionsExt;

        let tmp_home = std::env::temp_dir().join(format!("mox_cron_test_{}", crate::auth::random_hex(6)));
        let cron_dir = tmp_home.join("cron");
        std::fs::create_dir_all(&cron_dir).unwrap();
        let jobs_file = cron_dir.join("jobs.json");

        // Seed jobs.json with an existing job carrying advanced third-party fields
        let seed = json!({
            "jobs": [
                {
                    "id": "existing001",
                    "name": "smart-homelab-watchdog",
                    "schedule": { "kind": "interval", "minutes": 15, "display": "every 15m" },
                    "schedule_display": "every 15m",
                    "prompt": "Check homelab",
                    "script": "watchdog.sh",
                    "no_agent": true,
                    "monitor_script": "mon-homelab.sh",
                    "skills": ["homelab-autopilot"],
                    "last_run_at": "2026-12-29T12:15:44+01:00",
                    "next_run_at": "2026-12-29T12:30:44+01:00",
                    "enabled": true,
                    "state": "scheduled",
                    "failure_streak": 0
                }
            ],
            "updated_at": "2026-12-29T12:15:44+01:00"
        });
        std::fs::write(&jobs_file, serde_json::to_string_pretty(&seed).unwrap()).unwrap();

        // Check parse_cron_schedule for interval and cron
        let s_min = parse_cron_schedule("every 15m");
        assert_eq!(s_min["kind"], "interval");
        assert_eq!(s_min["minutes"], 15);
        assert_eq!(s_min["display"], "every 15m");

        let s_hr = parse_cron_schedule("EVERY 2H");
        assert_eq!(s_hr["kind"], "interval");
        assert_eq!(s_hr["minutes"], 120);
        assert_eq!(s_hr["display"], "every 2h");

        let s_cron = parse_cron_schedule("30 8 * * *");
        assert_eq!(s_cron["kind"], "cron");
        assert_eq!(s_cron["expr"], "30 8 * * *");

        let ctrl = DeckController::new(tmp_home.clone());

        // Create interval + script job (no prompt) -> no_agent: true
        let id_script = ctrl
            .create_cron(
                "sync-job",
                "every 30m",
                "Synchronise les données",
                "",
                "sync.sh",
                true,
            )
            .unwrap();

        // Create standard cron + prompt job
        let id_cron = ctrl
            .create_cron(
                "daily-check",
                "15 9 * * *",
                "Vérification matinale",
                "Fais un check rapide.",
                "",
                false,
            )
            .unwrap();

        // Lock file created and jobs.json has mode 0600
        assert!(cron_dir.join(".jobs.lock").exists());
        let mode = std::fs::metadata(&jobs_file).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o600);

        let list = ctrl.list_crons();
        assert_eq!(list.len(), 3);
        let c_script = list.iter().find(|j| j.id == id_script).unwrap();
        assert_eq!(c_script.schedule, "every 30m");
        assert_eq!(c_script.description, "Synchronise les données");
        assert_eq!(c_script.script, "sync.sh");
        assert!(c_script.enabled);

        let c_cron = list.iter().find(|j| j.id == id_cron).unwrap();
        assert_eq!(c_cron.schedule, "15 9 * * *");
        assert_eq!(c_cron.prompt, "Fais un check rapide.");
        assert!(!c_cron.enabled);

        // Partial update of existing001: same schedule display "every 15m", new description, no script/prompt passed
        let updated = ctrl
            .update_cron(
                "existing001",
                None,
                Some("every 15m"),
                Some("Surveille le homelab et redémarre les conteneurs."),
                None,
                None,
                None,
            )
            .unwrap();
        assert_eq!(updated.description, "Surveille le homelab et redémarre les conteneurs.");
        assert_eq!(updated.schedule, "every 15m");
        assert_eq!(updated.script, "watchdog.sh");

        // Verify raw JSON kept all third-party fields & did not rewrite schedule object
        let raw_after: Value = serde_json::from_str(&std::fs::read_to_string(&jobs_file).unwrap()).unwrap();
        let ex_raw = raw_after["jobs"]
            .as_array()
            .unwrap()
            .iter()
            .find(|j| j["id"] == "existing001")
            .unwrap();
        assert_eq!(ex_raw["no_agent"], true);
        assert_eq!(ex_raw["script"], "watchdog.sh");
        assert_eq!(ex_raw["monitor_script"], "mon-homelab.sh");
        assert_eq!(ex_raw["skills"], json!(["homelab-autopilot"]));
        assert_eq!(ex_raw["last_run_at"], "2026-12-29T12:15:44+01:00");
        assert_eq!(ex_raw["next_run_at"], "2026-12-29T12:30:44+01:00");
        assert_eq!(ex_raw["schedule"], json!({ "kind": "interval", "minutes": 15, "display": "every 15m" }));

        let s_raw = raw_after["jobs"]
            .as_array()
            .unwrap()
            .iter()
            .find(|j| j["id"] == id_script)
            .unwrap();
        assert_eq!(s_raw["no_agent"], true);
        assert_eq!(s_raw["schedule"]["kind"], "interval");
        assert_eq!(s_raw["schedule"]["minutes"], 30);

        // Toggle & delete
        assert!(ctrl.toggle_cron(&id_cron, true));
        assert!(ctrl.list_crons().iter().find(|j| j.id == id_cron).unwrap().enabled);
        assert!(ctrl.delete_cron(&id_cron));
        assert_eq!(ctrl.list_crons().len(), 2);

        let _ = std::fs::remove_dir_all(tmp_home);
    }

    #[test]
    fn test_cron_update_script_only_null_prompt_and_schedule_transitions() {
        let tmp_home = std::env::temp_dir().join(format!("mox_cron_edge_{}", crate::auth::random_hex(6)));
        let cron_dir = tmp_home.join("cron");
        std::fs::create_dir_all(&cron_dir).unwrap();
        let jobs_file = cron_dir.join("jobs.json");

        // Script-only job with explicit prompt: null and NO schedule_display key
        let seed = json!({
            "jobs": [
                {
                    "id": "scriptnull01",
                    "name": "myges-calendar-sync",
                    "schedule": { "kind": "interval", "minutes": 15, "display": "every 15m" },
                    "prompt": null,
                    "script": "kordis_sync.sh",
                    "no_agent": true,
                    "enabled": true
                }
            ]
        });
        std::fs::write(&jobs_file, serde_json::to_string_pretty(&seed).unwrap()).unwrap();

        // Edge cases of parse_cron_schedule
        assert_eq!(parse_cron_schedule("0 8 * * *")["kind"], "cron");
        assert_eq!(parse_cron_schedule("0 8 * * *")["expr"], "0 8 * * *");
        assert_eq!(parse_cron_schedule("every 0m")["kind"], "cron");
        assert_eq!(parse_cron_schedule("every -5m")["kind"], "cron");

        let ctrl = DeckController::new(tmp_home.clone());

        // Description-only update with unchanged schedule "every 15m" and prompt: None
        let dto = ctrl
            .update_cron(
                "scriptnull01",
                None,
                Some("every 15m"),
                Some("Synchronise le calendrier myGES."),
                None,
                None,
                None,
            )
            .unwrap();
        assert_eq!(dto.description, "Synchronise le calendrier myGES.");
        assert_eq!(dto.prompt, "");
        assert_eq!(dto.script, "kordis_sync.sh");
        assert_eq!(dto.schedule, "every 15m");

        let raw1: Value = serde_json::from_str(&std::fs::read_to_string(&jobs_file).unwrap()).unwrap();
        let j1 = &raw1["jobs"][0];
        assert!(j1["prompt"].is_null());
        assert_eq!(j1["no_agent"], true);
        assert_eq!(j1["schedule"], json!({ "kind": "interval", "minutes": 15, "display": "every 15m" }));
        assert!(j1.get("schedule_display").is_none());

        // Transition interval 15m -> 2h -> standard cron expression
        let dto2 = ctrl
            .update_cron("scriptnull01", None, Some("every 2h"), None, None, None, None)
            .unwrap();
        assert_eq!(dto2.schedule, "every 2h");
        let raw2: Value = serde_json::from_str(&std::fs::read_to_string(&jobs_file).unwrap()).unwrap();
        assert_eq!(raw2["jobs"][0]["schedule"], json!({ "kind": "interval", "minutes": 120, "display": "every 2h" }));

        let dto3 = ctrl
            .update_cron("scriptnull01", None, Some("0 8 * * *"), None, None, None, None)
            .unwrap();
        assert_eq!(dto3.schedule, "0 8 * * *");
        let raw3: Value = serde_json::from_str(&std::fs::read_to_string(&jobs_file).unwrap()).unwrap();
        assert_eq!(raw3["jobs"][0]["schedule"], json!({ "kind": "cron", "expr": "0 8 * * *", "display": "0 8 * * *" }));
        assert_eq!(raw3["jobs"][0]["no_agent"], true);

        // Missing ID returns error
        assert!(ctrl.update_cron("does-not-exist", None, None, Some("x"), None, None, None).is_err());

        let _ = std::fs::remove_dir_all(tmp_home);
    }
}
