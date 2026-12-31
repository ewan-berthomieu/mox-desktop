use qrcode::{render::svg, QrCode};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::net::Ipv4Addr;
use std::os::unix::fs::PermissionsExt;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingPayload {
    pub version: u32,
    #[serde(rename = "baseURL")]
    pub base_url: String,
    pub pair_code: String,
    pub host_name: String,
    #[serde(rename = "fallbackURLs")]
    pub fallback_urls: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PairingQRResponse {
    pub svg: String,
    pub code: String,
    pub base_url: String,
    pub fallbacks: Vec<String>,
    pub expires_in: u64,
    pub host_name: String,
}

struct ActivePairCode {
    code: String,
    expires_at: Instant,
}

pub struct CompanionAuth {
    hermes_home: PathBuf,
    state: Mutex<Option<ActivePairCode>>,
    cached_token: Mutex<Option<String>>,
}

impl CompanionAuth {
    pub fn new(hermes_home: PathBuf) -> Self {
        Self {
            hermes_home,
            state: Mutex::new(None),
            cached_token: Mutex::new(None),
        }
    }

    pub fn default_home() -> PathBuf {
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(home).join(".hermes")
    }

    fn token_path(&self) -> PathBuf {
        self.hermes_home.join("companion-token")
    }

    fn env_path(&self) -> PathBuf {
        self.hermes_home.join(".env")
    }

    pub fn load_or_create_token(&self) -> String {
        let mut cached = self.cached_token.lock().unwrap();
        if let Some(ref tok) = *cached {
            if !tok.is_empty() {
                return tok.clone();
            }
        }
        let path = self.token_path();
        if let Ok(raw) = std::fs::read_to_string(&path) {
            let trimmed = raw.trim().to_string();
            if trimmed.len() >= 32 {
                enforce_mode_600(&path);
                *cached = Some(trimmed.clone());
                return trimmed;
            }
        }
        let fresh = random_hex(32);
        let _ = self.write_token_file(&fresh);
        *cached = Some(fresh.clone());
        fresh
    }

    pub fn revoke_and_regenerate_token(&self) -> String {
        let mut cached = self.cached_token.lock().unwrap();
        let fresh = random_hex(32);
        let _ = self.write_token_file(&fresh);
        *cached = Some(fresh.clone());
        *self.state.lock().unwrap() = None;
        fresh
    }

    fn write_token_file(&self, token: &str) -> std::io::Result<()> {
        let path = self.token_path();
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        std::fs::write(&path, format!("{token}\n"))?;
        enforce_mode_600(&path);
        Ok(())
    }

    pub fn validate_bearer(&self, auth_header: Option<&str>) -> bool {
        let Some(header) = auth_header else {
            return false;
        };
        let mut parts = header.split_whitespace();
        let (Some(scheme), Some(presented), None) = (parts.next(), parts.next(), parts.next()) else {
            return false;
        };
        if !scheme.eq_ignore_ascii_case("bearer") {
            return false;
        }
        let expected = self.load_or_create_token();
        constant_time_eq(presented.trim().as_bytes(), expected.as_bytes())
    }

    pub fn issue_pairing_code(&self, ttl_secs: u64) -> (String, u64) {
        let code = random_hex(16);
        let expires_at = Instant::now() + Duration::from_secs(ttl_secs);
        *self.state.lock().unwrap() = Some(ActivePairCode {
            code: code.clone(),
            expires_at,
        });
        (code, ttl_secs)
    }

    pub fn consume_pairing_code(&self, candidate: &str) -> bool {
        let mut guard = self.state.lock().unwrap();
        let Some(ref active) = *guard else {
            return false;
        };
        if Instant::now() > active.expires_at {
            *guard = None;
            return false;
        }
        let ok = constant_time_eq(candidate.trim().as_bytes(), active.code.as_bytes());
        if ok {
            *guard = None;
        }
        ok
    }

    pub fn read_hermes_api_key(&self) -> Option<String> {
        let text = std::fs::read_to_string(self.env_path()).ok()?;
        extract_env_value("API_SERVER_KEY", &text)
    }

    pub fn read_hermes_api_port(&self) -> u16 {
        let text = std::fs::read_to_string(self.env_path()).unwrap_or_default();
        extract_env_value("API_SERVER_PORT", &text)
            .and_then(|v| v.parse::<u16>().ok())
            .filter(|p| *p > 0)
            .unwrap_or(8642)
    }

    pub fn read_immich_brain_token(&self) -> Option<String> {
        if let Ok(tok) = std::env::var("IMMICH_BRAIN_TOKEN") {
            let t = tok.trim().to_string();
            if !t.is_empty() {
                return Some(t);
            }
        }
        let output = std::process::Command::new("security")
            .args(["find-generic-password", "-s", "hermes.infra.IMMICH_BRAIN_TOKEN", "-w"])
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let t = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if t.is_empty() { None } else { Some(t) }
    }

    pub fn build_pairing_qr(&self, port: u16) -> Result<PairingQRResponse, String> {
        let (code, expires_in) = self.issue_pairing_code(300);
        let urls = collect_companion_urls(port);
        let host_name = host_display_name();

        let base_url = urls[0].clone();
        let fallbacks = urls[1..].to_vec();

        let payload = PairingPayload {
            version: 1,
            base_url: base_url.clone(),
            pair_code: code.clone(),
            host_name: host_name.clone(),
            fallback_urls: fallbacks.clone(),
        };
        let payload_json = serde_json::to_string(&payload).map_err(|e| e.to_string())?;
        let qr = QrCode::new(payload_json.as_bytes()).map_err(|e| e.to_string())?;
        let svg_str = qr
            .render::<svg::Color>()
            .min_dimensions(220, 220)
            .dark_color(svg::Color("#0b0c0f"))
            .light_color(svg::Color("#ffffff"))
            .build();

        Ok(PairingQRResponse {
            svg: svg_str,
            code,
            base_url,
            fallbacks,
            expires_in,
            host_name,
        })
    }
}

pub fn enforce_mode_600(path: &PathBuf) {
    if let Ok(meta) = std::fs::metadata(path) {
        let mut perms = meta.permissions();
        perms.set_mode(0o600);
        let _ = std::fs::set_permissions(path, perms);
    }
}

pub fn random_hex(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::rng().fill_bytes(&mut buf);
    buf.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() || a.is_empty() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn extract_env_value(key: &str, contents: &str) -> Option<String> {
    let prefix = format!("{key}=");
    for raw_line in contents.lines() {
        let mut line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some(rest) = line.strip_prefix("export ") {
            line = rest.trim();
        }
        if let Some(rest) = line.strip_prefix(&prefix) {
            let mut val = rest.trim();
            if val.len() >= 2
                && ((val.starts_with('"') && val.ends_with('"'))
                    || (val.starts_with('\'') && val.ends_with('\'')))
            {
                val = &val[1..val.len() - 1];
            }
            if !val.is_empty() {
                return Some(val.to_string());
            }
        }
    }
    None
}

pub fn is_vpn_interface(name: &str) -> bool {
    name.starts_with("utun") || name.starts_with("wg") || name.starts_with("tun") || name.starts_with("ppp")
}

pub fn is_private_or_tunnel_ipv4(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    if o[0] == 10 {
        return true;
    }
    if o[0] == 172 && (16..=31).contains(&o[1]) {
        return true;
    }
    if o[0] == 192 && o[1] == 168 {
        return true;
    }
    if o[0] == 100 && (64..=127).contains(&o[1]) {
        return true;
    }
    false
}

pub const DEFAULT_RELAY_URLS: [&str; 2] = [
    "http://192.168.20.149:8742",
    "http://10.0.0.1:8742",
];

pub fn configured_relay_urls() -> Vec<String> {
    if let Ok(raw) = std::env::var("MOX_RELAY_URLS") {
        let list: Vec<String> = raw
            .split(',')
            .map(|s| s.trim().trim_end_matches('/').to_string())
            .filter(|s| !s.is_empty())
            .collect();
        if !list.is_empty() {
            return list;
        }
    }
    DEFAULT_RELAY_URLS.iter().map(|s| s.to_string()).collect()
}

/// Returns deduplicated companion URLs: permanent homelab relays, active VPN/LAN IPs, then Bonjour `.local`.
pub fn collect_companion_urls(port: u16) -> Vec<String> {
    let mut urls: Vec<String> = Vec::new();
    let mut push_unique = |u: String| {
        if !u.is_empty() && !urls.contains(&u) {
            urls.push(u);
        }
    };
    for relay in configured_relay_urls() {
        push_unique(relay);
    }
    for (ip, _) in detect_all_reachable_hosts() {
        push_unique(format!("http://{ip}:{port}"));
    }
    if let Some(b) = local_bonjour_url(port) {
        push_unique(b);
    }
    if urls.is_empty() {
        urls.push(format!("http://127.0.0.1:{port}"));
    }
    urls
}

/// Returns active private/tunnel IPv4 addresses (VPN first, then en0 LAN).
/// Never returns 0.0.0.0 or loopback.
pub fn detect_all_reachable_hosts() -> Vec<(String, bool)> {
    let Ok(ifaces) = if_addrs::get_if_addrs() else {
        return Vec::new();
    };
    let mut vpn: Vec<(String, bool)> = Vec::new();
    let mut en0: Vec<(String, bool)> = Vec::new();
    let mut other: Vec<(String, bool)> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for iface in ifaces {
        if iface.is_loopback() {
            continue;
        }
        let std::net::IpAddr::V4(ip) = iface.ip() else {
            continue;
        };
        if ip.is_unspecified() || ip.is_loopback() || !is_private_or_tunnel_ipv4(ip) {
            continue;
        }
        let ip_s = ip.to_string();
        if !seen.insert(ip_s.clone()) {
            continue;
        }
        if is_vpn_interface(&iface.name) {
            vpn.push((ip_s, true));
        } else if iface.name == "en0" {
            en0.push((ip_s, false));
        } else if !iface.name.starts_with("bridge") {
            other.push((ip_s, false));
        }
    }

    vpn.extend(en0);
    if vpn.is_empty() {
        return other;
    }
    vpn
}

pub fn host_display_name() -> String {
    if let Ok(out) = std::process::Command::new("/usr/sbin/scutil")
        .args(["--get", "ComputerName"])
        .output()
    {
        if out.status.success() {
            let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !s.is_empty() {
                return s;
            }
        }
    }
    if let Ok(out) = std::process::Command::new("/bin/hostname").output() {
        if out.status.success() {
            let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !s.is_empty() {
                return s;
            }
        }
    }
    "MacBook Pro".to_string()
}

pub fn local_bonjour_url(port: u16) -> Option<String> {
    let raw = std::process::Command::new("/bin/hostname")
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();
    let base = if raw.is_empty() {
        host_display_name()
    } else {
        raw
    };
    let mut cleaned: String = base
        .replace(' ', "-")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '.')
        .collect();
    while cleaned.contains("--") {
        cleaned = cleaned.replace("--", "-");
    }
    let cleaned = cleaned.trim_matches(|c| c == '-' || c == '.').to_string();
    if cleaned.is_empty() || cleaned.eq_ignore_ascii_case("localhost") {
        return None;
    }
    if cleaned.parse::<Ipv4Addr>().is_ok() {
        return None;
    }
    let final_host = if cleaned.to_lowercase().ends_with(".local") {
        cleaned
    } else {
        format!("{cleaned}.local")
    };
    Some(format!("http://{final_host}:{port}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_constant_time_and_bearer() {
        assert!(constant_time_eq(b"abcdef", b"abcdef"));
        assert!(!constant_time_eq(b"abcdef", b"abcdeg"));
        assert!(!constant_time_eq(b"abc", b"abcd"));
        assert!(!constant_time_eq(b"", b""));
    }

    #[test]
    fn test_extract_env_value() {
        let env = "FOO=bar\n# comment\nexport API_SERVER_KEY=\"secret_123\"\nAPI_SERVER_PORT=8642\n";
        assert_eq!(extract_env_value("API_SERVER_KEY", env).as_deref(), Some("secret_123"));
        assert_eq!(extract_env_value("API_SERVER_PORT", env).as_deref(), Some("8642"));
        assert_eq!(extract_env_value("MISSING", env), None);
    }

    #[test]
    fn test_pairing_code_single_use() {
        let tmp = std::env::temp_dir().join(format!("mox_auth_test_{}", random_hex(6)));
        let auth = CompanionAuth::new(tmp.clone());
        let (code, _) = auth.issue_pairing_code(60);
        assert!(!auth.consume_pairing_code("wrong"));
        assert!(auth.consume_pairing_code(&code));
        assert!(!auth.consume_pairing_code(&code));
        let _ = std::fs::remove_dir_all(tmp);
    }
}
