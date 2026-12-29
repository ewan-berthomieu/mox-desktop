use crate::auth::host_display_name;
use crate::brain::BrainDatabase;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;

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
pub struct CronJobDTO {
    pub id: String,
    pub name: String,
    pub schedule: String,
    pub enabled: bool,
    pub state: String,
    pub last_status: String,
    pub last_run: String,
}

pub struct DeckController {
    hermes_home: PathBuf,
    gpu_share: Mutex<i64>,
    splash_label: String,
    splash_plist: PathBuf,
}

impl DeckController {
    pub fn new(hermes_home: PathBuf) -> Self {
        let home = std::env::var("HOME").unwrap_or_default();
        let cfg_path = hermes_home.join("state/hermesbar_config.json");
        let cfg_label = std::fs::read_to_string(cfg_path)
            .ok()
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| v.get("splashLaunchAgent").and_then(|x| x.as_str()).map(|s| s.to_string()))
            .filter(|s| !s.is_empty());
        let label = cfg_label
            .or_else(|| detect_splash_launch_agent(&home))
            .unwrap_or_default();
        let plist = PathBuf::from(&home).join(format!("Library/LaunchAgents/{label}.plist"));
        Self {
            hermes_home,
            gpu_share: Mutex::new(100),
            splash_label: label,
            splash_plist: plist,
        }
    }

    pub fn splash_unloaded_path(&self) -> PathBuf {
        self.hermes_home.join("cache/splash_unloaded")
    }

    pub fn splash_label(&self) -> &str {
        &self.splash_label
    }

    pub fn splash_plist(&self) -> &PathBuf {
        &self.splash_plist
    }

    pub fn is_splash_unloaded(&self) -> bool {
        self.splash_unloaded_path().exists()
    }

    pub fn set_gpu_share(&self, percent: i64) -> i64 {
        let clamped = percent.clamp(25, 100);
        *self.gpu_share.lock().unwrap() = clamped;
        let _ = std::fs::create_dir_all(self.hermes_home.join("cache"));
        let _ = std::fs::write(
            self.hermes_home.join("cache/gpu_share"),
            format!("{clamped}\n"),
        );
        clamped
    }

    pub fn get_gpu_share(&self) -> i64 {
        *self.gpu_share.lock().unwrap()
    }

    pub fn unload_splash_sync(&self) {
        if self.splash_label.is_empty() {
            return;
        }
        let _ = std::fs::create_dir_all(self.hermes_home.join("cache"));
        let _ = std::fs::write(self.splash_unloaded_path(), "1\n");
        let uid = unsafe { libc::getuid() };
        let _ = Command::new("/bin/launchctl")
            .args(["bootout", &format!("gui/{uid}/{}", self.splash_label)])
            .output();
    }

    pub fn load_splash_sync(&self) {
        if self.splash_label.is_empty() {
            return;
        }
        let _ = std::fs::remove_file(self.splash_unloaded_path());
        let uid = unsafe { libc::getuid() };
        let boot = Command::new("/bin/launchctl")
            .args(["bootstrap", &format!("gui/{uid}"), &self.splash_plist.to_string_lossy()])
            .output();
        if boot.map(|o| !o.status.success()).unwrap_or(true) {
            let _ = Command::new("/bin/launchctl")
                .args(["kickstart", "-k", &format!("gui/{uid}/{}", self.splash_label)])
                .output();
        }
    }

    pub fn toggle_splash_unload(&self) -> bool {
        if self.is_splash_unloaded() {
            self.load_splash_sync();
            false
        } else {
            self.unload_splash_sync();
            true
        }
    }

    pub fn restart_splash(&self) {
        if self.splash_label.is_empty() {
            return;
        }
        let _ = std::fs::remove_file(self.splash_unloaded_path());
        let uid = unsafe { libc::getuid() };
        let _ = Command::new("/bin/launchctl")
            .args(["kickstart", "-k", &format!("gui/{uid}/{}", self.splash_label)])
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

    pub async fn build_snapshot(
        &self,
        brain: &BrainDatabase,
        clients_count: usize,
    ) -> DeckSnapshotDTO {
        let (ram_used, ram_total) = read_memory_gb();
        let cpu = read_cpu_percent();
        let (gpu_pct, gpu_mem) = read_gpu_stats();
        let (batt_pct, on_ac, bypass, watts) = read_power_info();
        let gateway_running = check_tcp_open("127.0.0.1:8642");
        let (splash_healthy, active_model, max_ctx) = probe_splash_models().await;
        let bstats = brain.stats();
        let crons = self.list_crons();

        DeckSnapshotDTO {
            timestamp: Utc::now().to_rfc3339(),
            host_name: host_display_name(),
            cpu_percent: cpu,
            gpu_percent: gpu_pct,
            gpu_mem_gb: gpu_mem,
            ram_used_gb: ram_used,
            ram_total_gb: ram_total,
            power_watts: watts,
            battery_percent: batt_pct,
            on_ac,
            bypass_active: bypass,
            thermal_label: "Nominal".into(),
            thermal_warning: false,
            gateway_running,
            splash_healthy,
            splash_unloaded: self.is_splash_unloaded(),
            active_engine: "Splash".into(),
            active_model,
            max_context_label: max_ctx,
            gpu_share: self.get_gpu_share(),
            decode_tok_s: None,
            prefill_tok_s: None,
            ttft_ms: None,
            itl_ms: None,
            decode_avg_tok_s: None,
            prefill_avg_tok_s: None,
            brain_total: bstats.active,
            brain_archived: bstats.archived,
            brain_kind_counts: bstats.by_kind,
            cron_count: crons.len(),
            companion_clients_count: clients_count,
        }
    }

    // MARK: Crons (jobs.json)

    fn jobs_path(&self) -> PathBuf {
        self.hermes_home.join("cron/jobs.json")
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
        jobs.iter()
            .filter_map(|j| {
                let id = j.get("id").and_then(|v| v.as_str())?.to_string();
                let name = j
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or(&id)
                    .to_string();
                let sched = j
                    .get("schedule_display")
                    .and_then(|v| v.as_str())
                    .or_else(|| j.get("schedule").and_then(|s| s.get("display")).and_then(|v| v.as_str()))
                    .or_else(|| j.get("schedule").and_then(|s| s.get("expr")).and_then(|v| v.as_str()))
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
                    enabled,
                    state,
                    last_status,
                    last_run,
                })
            })
            .collect()
    }

    pub fn toggle_cron(&self, id: &str, enabled: bool) -> bool {
        let path = self.jobs_path();
        let Ok(raw) = std::fs::read_to_string(&path) else {
            return false;
        };
        let Ok(mut val) = serde_json::from_str::<Value>(&raw) else {
            return false;
        };
        let mut changed = false;
        let arr_opt = if val.get("jobs").is_some() {
            val.get_mut("jobs").and_then(|v| v.as_array_mut())
        } else {
            val.as_array_mut()
        };
        if let Some(arr) = arr_opt {
            for j in arr.iter_mut() {
                if j.get("id").and_then(|v| v.as_str()) == Some(id) {
                    j["enabled"] = json!(enabled);
                    changed = true;
                }
            }
        }
        if changed {
            if let Ok(out) = serde_json::to_string_pretty(&val) {
                let _ = std::fs::write(&path, out);
            }
        }
        changed
    }

    pub fn create_cron(&self, name: &str, schedule: &str, prompt: &str, enabled: bool) -> Result<String, String> {
        let path = self.jobs_path();
        let raw = std::fs::read_to_string(&path).unwrap_or_else(|_| "{\"jobs\":[]}".into());
        let mut val: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
        let id = uuid::Uuid::new_v4().simple().to_string()[..12].to_string();
        let job = json!({
            "id": id,
            "name": name.trim(),
            "schedule": { "kind": "cron", "expr": schedule.trim(), "display": schedule.trim() },
            "schedule_display": schedule.trim(),
            "prompt": prompt.trim(),
            "enabled": enabled,
            "deliver": "local",
            "state": "scheduled",
            "failure_streak": 0,
            "created_at": Utc::now().to_rfc3339(),
        });
        if let Some(arr) = val.get_mut("jobs").and_then(|v| v.as_array_mut()) {
            arr.push(job);
        } else if let Some(arr) = val.as_array_mut() {
            arr.push(job);
        }
        let out = serde_json::to_string_pretty(&val).map_err(|e| e.to_string())?;
        std::fs::write(&path, out).map_err(|e| e.to_string())?;
        Ok(id)
    }

    pub fn delete_cron(&self, id: &str) -> bool {
        let path = self.jobs_path();
        let Ok(raw) = std::fs::read_to_string(&path) else {
            return false;
        };
        let Ok(mut val) = serde_json::from_str::<Value>(&raw) else {
            return false;
        };
        let mut removed = false;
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
        if removed {
            if let Ok(out) = serde_json::to_string_pretty(&val) {
                let _ = std::fs::write(&path, out);
            }
        }
        removed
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
    std::net::TcpStream::connect_timeout(&sa, std::time::Duration::from_millis(250)).is_ok()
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
            // e.g. "CPU usage: 12.1% user, 9.4% sys, 78.5% idle"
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

fn read_power_info() -> (i64, bool, bool, f64) {
    let Ok(out) = Command::new("/usr/sbin/ioreg")
        .args(["-r", "-c", "AppleSmartBattery", "-w", "0"])
        .output()
    else {
        return (100, true, false, 0.0);
    };
    let text = String::from_utf8_lossy(&out.stdout);
    let parse_int = |key: &str| -> Option<i64> {
        let needle = format!("\"{key}\" = ");
        let pos = text.find(&needle)?;
        let rest = &text[pos + needle.len()..];
        let num: String = rest
            .chars()
            .take_while(|c| c.is_ascii_digit() || *c == '-')
            .collect();
        num.parse::<i64>().ok()
    };
    let batt = parse_int("CurrentCapacity").unwrap_or(100);
    let on_ac = text.contains("\"ExternalConnected\" = Yes");
    let charging = text.contains("\"IsCharging\" = Yes");
    let bypass = on_ac && !charging && batt >= 80;
    let watts = parse_int("SystemPowerIn")
        .map(|mw| (mw.abs() as f64) / 1000.0)
        .unwrap_or(0.0);
    (batt, on_ac, bypass, watts)
}

async fn probe_splash_models() -> (bool, String, String) {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(900))
        .build();
    let Ok(client) = client else {
        return (false, String::new(), "—".into());
    };
    let Ok(resp) = client.get("http://127.0.0.1:8000/v1/models").send().await else {
        return (false, String::new(), "—".into());
    };
    if !resp.status().is_success() {
        return (false, String::new(), "—".into());
    }
    let Ok(val) = resp.json::<Value>().await else {
        return (true, String::new(), "—".into());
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
    (true, model, ctx_label)
}
