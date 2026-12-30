use chrono::{DateTime, TimeZone, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainMemoryDTO {
    pub id: i64,
    pub kind: String,
    pub subject: String,
    pub content: String,
    pub tags: String,
    pub importance: i64,
    pub source: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrainStatsDTO {
    pub active: i64,
    pub archived: i64,
    pub edges: i64,
    pub by_kind: BTreeMap<String, i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentNotificationDTO {
    pub id: i64,
    pub title: String,
    pub subtitle: String,
    pub message: String,
    pub category: String,
    pub source: String,
    pub session_id: Option<String>,
    pub run_id: Option<String>,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SentinelRuleDTO {
    pub tool_pattern: String,
    pub access_level: String,
    pub policy: String,
    pub note: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SentinelAuditEntryDTO {
    pub id: i64,
    pub tool: String,
    pub access_level: String,
    pub decision: String,
    pub summary: String,
    pub secret_name: Option<String>,
    pub source: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoachingSummaryDTO {
    pub health_entries: Vec<BrainMemoryDTO>,
    pub invoices: Vec<String>,
    pub budget_notes: Vec<BrainMemoryDTO>,
    pub wishlist_items: Vec<String>,
    pub wishlist_alerts: Vec<AgentNotificationDTO>,
}

pub const NOTIFICATION_RETENTION_SECS: f64 = 3.0 * 86_400.0;

pub enum UpsertOutcome {
    Inserted(i64),
    Updated(i64),
    Unchanged,
}

pub struct BrainDatabase {
    path: PathBuf,
}

fn now_ts() -> f64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs_f64()
}

fn ts_to_iso(ts: f64) -> String {
    if ts <= 0.0 {
        return Utc::now().to_rfc3339();
    }
    let secs = ts.floor() as i64;
    let nsecs = ((ts - secs as f64) * 1e9).clamp(0.0, 999_999_999.0) as u32;
    let dt: DateTime<Utc> = Utc
        .timestamp_opt(secs, nsecs)
        .single()
        .unwrap_or_else(Utc::now);
    dt.to_rfc3339()
}

pub fn infer_notification_category(title: &str, subtitle: &str, message: &str) -> String {
    let blob = format!("{title} {subtitle} {message}").to_lowercase();
    if ["bourse", "stock", "ticker", "portefeuille", "intraday"]
        .iter()
        .any(|k| blob.contains(k))
    {
        return "bourse".into();
    }
    if ["cve", "sécurité", "securite", "vulnérab", "vulnerab"]
        .iter()
        .any(|k| blob.contains(k))
    {
        return "security".into();
    }
    if [
        "homelab", "proxmox", "opnsense", "truenas", "docker", "vm110", "pve",
    ]
    .iter()
    .any(|k| blob.contains(k))
    {
        return "homelab".into();
    }
    if ["mail", "outlook", "facture", "brouillon"]
        .iter()
        .any(|k| blob.contains(k))
    {
        return "mail".into();
    }
    if ["briefing", "réveil", "reveil", "météo", "meteo"]
        .iter()
        .any(|k| blob.contains(k))
    {
        return "briefing".into();
    }
    if ["wishlist", "bonne offre", "promo", "amazon"]
        .iter()
        .any(|k| blob.contains(k))
    {
        return "wishlist".into();
    }
    if ["imessage", "sms", "message"]
        .iter()
        .any(|k| blob.contains(k))
    {
        return "imessage".into();
    }
    if ["approbation", "tâche terminée", "erreur run", "run "]
        .iter()
        .any(|k| blob.contains(k))
    {
        return "run".into();
    }
    "general".into()
}

impl BrainDatabase {
    pub fn default_path() -> PathBuf {
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(home).join(".hermes/brain/brain.db")
    }

    pub fn new(path: PathBuf) -> Self {
        let db = Self { path };
        let _ = db.ensure_schema();
        db
    }

    fn connect(&self) -> Result<Connection, String> {
        if let Some(parent) = self.path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let conn = Connection::open(&self.path).map_err(|e| format!("SQLite open error: {e}"))?;
        let _ = conn.busy_timeout(Duration::from_millis(5000));
        let _ = conn.execute_batch("PRAGMA journal_mode=WAL;");
        Ok(conn)
    }

    pub fn ensure_schema(&self) -> Result<(), String> {
        let conn = self.connect()?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                kind TEXT NOT NULL DEFAULT 'fact',
                subject TEXT NOT NULL DEFAULT '',
                content TEXT NOT NULL,
                tags TEXT NOT NULL DEFAULT '',
                importance INTEGER NOT NULL DEFAULT 5,
                source_session TEXT NOT NULL DEFAULT '',
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL,
                last_accessed_at REAL NOT NULL,
                access_count INTEGER NOT NULL DEFAULT 0,
                superseded_by INTEGER DEFAULT NULL,
                embedding BLOB NOT NULL DEFAULT X'',
                trust_level TEXT NOT NULL DEFAULT 'user_direct'
            );
            CREATE TABLE IF NOT EXISTS edges (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                src TEXT NOT NULL,
                rel TEXT NOT NULL,
                dst TEXT NOT NULL,
                created_at REAL NOT NULL,
                UNIQUE(src, rel, dst)
            );
            CREATE TABLE IF NOT EXISTS agent_notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                subtitle TEXT NOT NULL DEFAULT '',
                message TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'general',
                source TEXT NOT NULL DEFAULT 'mac-notify',
                session_id TEXT DEFAULT NULL,
                run_id TEXT DEFAULT NULL,
                status TEXT NOT NULL DEFAULT 'unread',
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_agent_notifications_status_created
            ON agent_notifications(status, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_agent_notifications_created_at
            ON agent_notifications(created_at);
            CREATE TABLE IF NOT EXISTS sentinel_rules (
                tool_pattern TEXT PRIMARY KEY,
                access_level TEXT NOT NULL DEFAULT 'read',
                policy TEXT NOT NULL DEFAULT 'auto',
                note TEXT NOT NULL DEFAULT '',
                updated_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sentinel_audit (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tool TEXT NOT NULL,
                access_level TEXT NOT NULL DEFAULT 'read',
                decision TEXT NOT NULL DEFAULT 'allowed',
                summary TEXT NOT NULL DEFAULT '',
                secret_name TEXT DEFAULT NULL,
                source TEXT NOT NULL DEFAULT 'companion',
                created_at REAL NOT NULL
            );
            ",
        )
        .map_err(|e| format!("Schema init error: {e}"))?;
        Ok(())
    }

    pub fn stats(&self) -> BrainStatsDTO {
        let Ok(conn) = self.connect() else {
            return BrainStatsDTO {
                active: 0,
                archived: 0,
                edges: 0,
                by_kind: BTreeMap::new(),
            };
        };
        let active: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM memories WHERE superseded_by IS NULL",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let archived: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM memories WHERE superseded_by IS NOT NULL",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let edges: i64 = conn
            .query_row("SELECT COUNT(*) FROM edges", [], |r| r.get(0))
            .unwrap_or(0);
        let mut by_kind = BTreeMap::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT kind, COUNT(*) FROM memories WHERE superseded_by IS NULL GROUP BY kind",
        ) {
            if let Ok(rows) = stmt.query_map([], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?))
            }) {
                for row in rows.flatten() {
                    by_kind.insert(row.0, row.1);
                }
            }
        }
        BrainStatsDTO {
            active,
            archived,
            edges,
            by_kind,
        }
    }

    fn map_memory(r: &rusqlite::Row<'_>) -> rusqlite::Result<BrainMemoryDTO> {
        let updated: f64 = r.get(7)?;
        Ok(BrainMemoryDTO {
            id: r.get(0)?,
            kind: r.get(1)?,
            subject: r.get(2)?,
            content: r.get(3)?,
            tags: r.get(4)?,
            importance: r.get(5)?,
            source: r.get(6)?,
            created_at: ts_to_iso(updated),
        })
    }

    pub fn list_memories(&self, kind: Option<&str>, limit: usize) -> Vec<BrainMemoryDTO> {
        let Ok(conn) = self.connect() else {
            return Vec::new();
        };
        let lim = limit.clamp(1, 500) as i64;
        let sql = if kind.is_some() {
            "SELECT id, kind, subject, content, tags, importance, source_session, updated_at
             FROM memories WHERE superseded_by IS NULL AND kind = ?1
             ORDER BY updated_at DESC LIMIT ?2"
        } else {
            "SELECT id, kind, subject, content, tags, importance, source_session, updated_at
             FROM memories WHERE superseded_by IS NULL
             ORDER BY updated_at DESC LIMIT ?1"
        };
        let Ok(mut stmt) = conn.prepare(sql) else {
            return Vec::new();
        };
        let rows = if let Some(k) = kind {
            stmt.query_map(params![k, lim], Self::map_memory)
        } else {
            stmt.query_map(params![lim], Self::map_memory)
        };
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn search_memories(&self, query: &str, kind: Option<&str>, limit: usize) -> Vec<BrainMemoryDTO> {
        let Ok(conn) = self.connect() else {
            return Vec::new();
        };
        let lim = limit.clamp(1, 500) as i64;
        let tokens: Vec<String> = query
            .split_whitespace()
            .map(|t| t.trim_matches(|c: char| "\"*():".contains(c)).to_string())
            .filter(|t| t.chars().count() >= 2)
            .take(8)
            .collect();
        if !tokens.is_empty() {
            let fts_q = tokens
                .iter()
                .map(|t| format!("\"{}\"", t.replace('"', "")))
                .collect::<Vec<_>>()
                .join(" OR ");
            let sql = if kind.is_some() {
                "SELECT m.id, m.kind, m.subject, m.content, m.tags, m.importance, m.source_session, m.updated_at
                 FROM memories_fts f JOIN memories m ON m.id = f.rowid
                 WHERE memories_fts MATCH ?1 AND m.superseded_by IS NULL AND m.kind = ?2
                 ORDER BY f.rank LIMIT ?3"
            } else {
                "SELECT m.id, m.kind, m.subject, m.content, m.tags, m.importance, m.source_session, m.updated_at
                 FROM memories_fts f JOIN memories m ON m.id = f.rowid
                 WHERE memories_fts MATCH ?1 AND m.superseded_by IS NULL
                 ORDER BY f.rank LIMIT ?2"
            };
            if let Ok(mut stmt) = conn.prepare(sql) {
                let res = if let Some(k) = kind {
                    stmt.query_map(params![fts_q, k, lim], Self::map_memory)
                } else {
                    stmt.query_map(params![fts_q, lim], Self::map_memory)
                };
                if let Ok(it) = res {
                    let out: Vec<BrainMemoryDTO> = it.flatten().collect();
                    if !out.is_empty() {
                        return out;
                    }
                }
            }
        }
        // LIKE fallback
        let pat = format!("%{}%", query.to_lowercase());
        let sql = if kind.is_some() {
            "SELECT id, kind, subject, content, tags, importance, source_session, updated_at
             FROM memories WHERE superseded_by IS NULL AND kind = ?1
               AND (lower(subject) LIKE ?2 OR lower(content) LIKE ?2 OR lower(tags) LIKE ?2)
             ORDER BY updated_at DESC LIMIT ?3"
        } else {
            "SELECT id, kind, subject, content, tags, importance, source_session, updated_at
             FROM memories WHERE superseded_by IS NULL
               AND (lower(subject) LIKE ?1 OR lower(content) LIKE ?1 OR lower(tags) LIKE ?1)
             ORDER BY updated_at DESC LIMIT ?2"
        };
        let Ok(mut stmt) = conn.prepare(sql) else {
            return Vec::new();
        };
        let rows = if let Some(k) = kind {
            stmt.query_map(params![k, pat, lim], Self::map_memory)
        } else {
            stmt.query_map(params![pat, lim], Self::map_memory)
        };
        rows.map(|it| it.flatten().collect()).unwrap_or_default()
    }

    pub fn remember(
        &self,
        content: &str,
        kind: &str,
        subject: &str,
        tags: &str,
        importance: i64,
        source: &str,
    ) -> Option<i64> {
        let conn = self.connect().ok()?;
        let now = now_ts();
        let imp = importance.clamp(1, 10);
        let empty_blob: &[u8] = &[];
        let res = conn.execute(
            "INSERT INTO memories (kind, subject, content, tags, importance, source_session, created_at, updated_at, last_accessed_at, access_count, embedding, trust_level)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?7, 0, ?8, 'user_direct')",
            params![kind, subject, content, tags, imp, source, now, empty_blob],
        );
        if res.is_ok() {
            Some(conn.last_insert_rowid())
        } else {
            None
        }
    }

    pub fn update_memory(
        &self,
        id: i64,
        kind: Option<&str>,
        subject: Option<&str>,
        content: Option<&str>,
        tags: Option<&str>,
        importance: Option<i64>,
    ) -> bool {
        let Ok(conn) = self.connect() else {
            return false;
        };
        let now = now_ts();
        let cur: Option<(String, String, String, String, i64)> = conn
            .query_row(
                "SELECT kind, subject, content, tags, importance FROM memories WHERE id = ?1 AND superseded_by IS NULL",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
            )
            .optional()
            .unwrap_or(None);
        let Some((ck, cs, cc, ct, ci)) = cur else {
            return false;
        };
        let nk = kind.unwrap_or(&ck);
        let ns = subject.unwrap_or(&cs);
        let nc = content.unwrap_or(&cc);
        let nt = tags.unwrap_or(&ct);
        let ni = importance.unwrap_or(ci).clamp(1, 10);
        conn.execute(
            "UPDATE memories SET kind=?1, subject=?2, content=?3, tags=?4, importance=?5, updated_at=?6 WHERE id=?7",
            params![nk, ns, nc, nt, ni, now, id],
        )
        .map(|n| n > 0)
        .unwrap_or(false)
    }

    pub fn delete_memory(&self, id: i64) -> bool {
        let Ok(conn) = self.connect() else {
            return false;
        };
        let now = now_ts();
        conn.execute(
            "UPDATE memories SET superseded_by = -1, updated_at = ?1 WHERE id = ?2 AND superseded_by IS NULL",
            params![now, id],
        )
        .map(|n| n > 0)
        .unwrap_or(false)
    }

    pub fn upsert_context_memory(
        &self,
        subject: &str,
        kind: &str,
        content: &str,
        tags: &str,
        importance: i64,
        source: &str,
    ) -> UpsertOutcome {
        let Ok(conn) = self.connect() else {
            return UpsertOutcome::Unchanged;
        };
        let existing: Option<(i64, String)> = conn
            .query_row(
                "SELECT id, content FROM memories WHERE subject = ?1 AND source_session = ?2 AND superseded_by IS NULL ORDER BY updated_at DESC LIMIT 1",
                params![subject, source],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .unwrap_or(None);
        if let Some((old_id, old_content)) = existing {
            if old_content.trim() == content.trim() {
                return UpsertOutcome::Unchanged;
            }
            if let Some(new_id) = self.remember(content, kind, subject, tags, importance, source) {
                let _ = conn.execute(
                    "UPDATE memories SET superseded_by = ?1, updated_at = ?2 WHERE id = ?3",
                    params![new_id, now_ts(), old_id],
                );
                return UpsertOutcome::Updated(new_id);
            }
            return UpsertOutcome::Unchanged;
        }
        match self.remember(content, kind, subject, tags, importance, source) {
            Some(id) => UpsertOutcome::Inserted(id),
            None => UpsertOutcome::Unchanged,
        }
    }

    pub fn forget_topic(&self, query: &str) -> i64 {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return 0;
        }
        let Ok(conn) = self.connect() else {
            return 0;
        };
        let pat = format!("%{}%", trimmed.to_lowercase());
        conn.execute(
            "UPDATE memories SET superseded_by = -1, updated_at = ?1 WHERE superseded_by IS NULL AND (lower(subject) LIKE ?2 OR lower(content) LIKE ?2 OR lower(tags) LIKE ?2)",
            params![now_ts(), pat],
        )
        .map(|n| n as i64)
        .unwrap_or(0)
    }

    pub fn export_markdown(&self) -> String {
        let items = self.list_memories(None, 500);
        let mut out = String::from("# Export Cerveau MOX\n\n");
        for m in items {
            out.push_str(&format!(
                "## [{}] {}\n{}\n\n*Tags: {} · Importance: {} · {}*\n\n---\n\n",
                m.kind, m.subject, m.content, m.tags, m.importance, m.created_at
            ));
        }
        out
    }

    // MARK: Notifications

    fn map_notif(r: &rusqlite::Row<'_>) -> rusqlite::Result<AgentNotificationDTO> {
        let ca: f64 = r.get(9)?;
        let ua: f64 = r.get(10)?;
        Ok(AgentNotificationDTO {
            id: r.get(0)?,
            title: r.get(1)?,
            subtitle: r.get(2)?,
            message: r.get(3)?,
            category: r.get(4)?,
            source: r.get(5)?,
            session_id: r.get(6)?,
            run_id: r.get(7)?,
            status: r.get(8)?,
            created_at: ts_to_iso(ca),
            updated_at: ts_to_iso(ua),
        })
    }

    pub fn list_notifications(
        &self,
        include_archived: bool,
        limit: usize,
        after_id: Option<i64>,
    ) -> Vec<AgentNotificationDTO> {
        let Ok(conn) = self.connect() else {
            return Vec::new();
        };
        let lim = limit.clamp(1, 200) as i64;
        let min_id = after_id.unwrap_or(0);
        let sql = if include_archived {
            "SELECT id, title, subtitle, message, category, source, session_id, run_id, status, created_at, updated_at
             FROM agent_notifications WHERE id > ?1 ORDER BY created_at DESC LIMIT ?2"
        } else {
            "SELECT id, title, subtitle, message, category, source, session_id, run_id, status, created_at, updated_at
             FROM agent_notifications WHERE status != 'archived' AND id > ?1 ORDER BY created_at DESC LIMIT ?2"
        };
        let Ok(mut stmt) = conn.prepare(sql) else {
            return Vec::new();
        };
        stmt.query_map(params![min_id, lim], Self::map_notif)
            .map(|it| it.flatten().collect())
            .unwrap_or_default()
    }

    pub fn create_notification(
        &self,
        title: &str,
        subtitle: &str,
        message: &str,
        category: Option<&str>,
        source: &str,
        session_id: Option<&str>,
        run_id: Option<&str>,
    ) -> Option<AgentNotificationDTO> {
        let t = title.trim();
        let m = message.trim();
        if t.is_empty() && m.is_empty() {
            return None;
        }
        let cat = category
            .filter(|s| !s.trim().is_empty())
            .map(|s| s.to_string())
            .unwrap_or_else(|| infer_notification_category(t, subtitle, m));
        let now = now_ts();
        let conn = self.connect().ok()?;
        conn.execute(
            "INSERT INTO agent_notifications (title, subtitle, message, category, source, session_id, run_id, status, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'unread', ?8, ?8)",
            params![t, subtitle.trim(), m, cat, source, session_id, run_id, now],
        )
        .ok()?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, title, subtitle, message, category, source, session_id, run_id, status, created_at, updated_at FROM agent_notifications WHERE id = ?1",
            params![id],
            Self::map_notif,
        )
        .ok()
    }

    pub fn update_notification(
        &self,
        id: i64,
        status: Option<&str>,
        session_id: Option<&str>,
    ) -> Option<AgentNotificationDTO> {
        let conn = self.connect().ok()?;
        let cur: (String, Option<String>) = conn
            .query_row(
                "SELECT status, session_id FROM agent_notifications WHERE id = ?1",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .ok()?;
        let ns = status.unwrap_or(&cur.0);
        let nsid = session_id.map(|s| s.to_string()).or(cur.1);
        let _ = conn.execute(
            "UPDATE agent_notifications SET status = ?1, session_id = ?2, updated_at = ?3 WHERE id = ?4",
            params![ns, nsid, now_ts(), id],
        );
        conn.query_row(
            "SELECT id, title, subtitle, message, category, source, session_id, run_id, status, created_at, updated_at FROM agent_notifications WHERE id = ?1",
            params![id],
            Self::map_notif,
        )
        .ok()
    }

    pub fn mark_all_notifications_read(&self) -> i64 {
        let Ok(conn) = self.connect() else {
            return 0;
        };
        conn.execute(
            "UPDATE agent_notifications SET status = 'read', updated_at = ?1 WHERE status = 'unread'",
            params![now_ts()],
        )
        .map(|n| n as i64)
        .unwrap_or(0)
    }

    pub fn prune_old_notifications(&self, max_age_secs: f64) -> i64 {
        let Ok(conn) = self.connect() else {
            return 0;
        };
        let cutoff = now_ts() - max_age_secs.max(0.0);
        conn.execute(
            "DELETE FROM agent_notifications WHERE created_at < ?1",
            params![cutoff],
        )
        .map(|n| n as i64)
        .unwrap_or(0)
    }

    // MARK: Sentinel

    pub fn list_sentinel_rules(&self) -> Vec<SentinelRuleDTO> {
        let Ok(conn) = self.connect() else {
            return Vec::new();
        };
        let Ok(mut stmt) = conn.prepare(
            "SELECT tool_pattern, access_level, policy, note, updated_at FROM sentinel_rules ORDER BY tool_pattern ASC",
        ) else {
            return Vec::new();
        };
        stmt.query_map([], |r| {
            let ua: f64 = r.get(4)?;
            Ok(SentinelRuleDTO {
                tool_pattern: r.get(0)?,
                access_level: r.get(1)?,
                policy: r.get(2)?,
                note: r.get(3)?,
                updated_at: ts_to_iso(ua),
            })
        })
        .map(|it| it.flatten().collect())
        .unwrap_or_default()
    }

    pub fn upsert_sentinel_rule(
        &self,
        tool_pattern: &str,
        access_level: &str,
        policy: &str,
        note: &str,
    ) -> Option<SentinelRuleDTO> {
        let pat = tool_pattern.trim();
        if pat.is_empty() {
            return None;
        }
        let pol = match policy {
            "auto" | "ask" | "deny" => policy,
            _ => "ask",
        };
        let acc = match access_level {
            "read" | "write" | "external" => access_level,
            _ => "read",
        };
        let now = now_ts();
        let conn = self.connect().ok()?;
        conn.execute(
            "INSERT INTO sentinel_rules (tool_pattern, access_level, policy, note, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(tool_pattern) DO UPDATE SET access_level=excluded.access_level, policy=excluded.policy, note=excluded.note, updated_at=excluded.updated_at",
            params![pat, acc, pol, note, now],
        )
        .ok()?;
        Some(SentinelRuleDTO {
            tool_pattern: pat.to_string(),
            access_level: acc.to_string(),
            policy: pol.to_string(),
            note: note.to_string(),
            updated_at: ts_to_iso(now),
        })
    }

    pub fn delete_sentinel_rule(&self, pattern: &str) -> bool {
        let Ok(conn) = self.connect() else {
            return false;
        };
        conn.execute(
            "DELETE FROM sentinel_rules WHERE tool_pattern = ?1",
            params![pattern],
        )
        .map(|n| n > 0)
        .unwrap_or(false)
    }

    pub fn evaluate_sentinel(&self, tool: &str) -> (String, String) {
        let rules = self.list_sentinel_rules();
        let tl = tool.to_lowercase();
        for r in rules {
            let pat = r.tool_pattern.to_lowercase();
            let matched = if let Some(prefix) = pat.strip_suffix('*') {
                tl.starts_with(prefix)
            } else {
                tl == pat
            };
            if matched {
                return (r.policy, r.access_level);
            }
        }
        ("auto".into(), "read".into())
    }

    pub fn record_sentinel_audit(
        &self,
        tool: &str,
        access_level: &str,
        decision: &str,
        summary: &str,
        source: &str,
    ) {
        let Ok(conn) = self.connect() else {
            return;
        };
        let _ = conn.execute(
            "INSERT INTO sentinel_audit (tool, access_level, decision, summary, secret_name, source, created_at)
             VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?6)",
            params![tool, access_level, decision, summary, source, now_ts()],
        );
    }

    pub fn list_sentinel_audit(&self, limit: usize) -> Vec<SentinelAuditEntryDTO> {
        let Ok(conn) = self.connect() else {
            return Vec::new();
        };
        let lim = limit.clamp(1, 250) as i64;
        let Ok(mut stmt) = conn.prepare(
            "SELECT id, tool, access_level, decision, summary, secret_name, source, created_at
             FROM sentinel_audit ORDER BY created_at DESC LIMIT ?1",
        ) else {
            return Vec::new();
        };
        stmt.query_map(params![lim], |r| {
            let ca: f64 = r.get(7)?;
            Ok(SentinelAuditEntryDTO {
                id: r.get(0)?,
                tool: r.get(1)?,
                access_level: r.get(2)?,
                decision: r.get(3)?,
                summary: r.get(4)?,
                secret_name: r.get(5)?,
                source: r.get(6)?,
                created_at: ts_to_iso(ca),
            })
        })
        .map(|it| it.flatten().collect())
        .unwrap_or_default()
    }

    // MARK: Coaching Summary

    pub fn build_coaching_summary(&self) -> CoachingSummaryDTO {
        let all = self.list_memories(None, 250);
        let health_entries: Vec<BrainMemoryDTO> = all
            .iter()
            .filter(|m| {
                let s = m.source.to_lowercase();
                let t = m.tags.to_lowercase();
                s == "iphone_health"
                    || (s == "iphone_context"
                        && (m.subject.to_lowercase().contains("activité")
                            || m.subject.to_lowercase().contains("santé")))
                    || t.contains("healthkit")
                    || t.contains("sommeil")
            })
            .take(15)
            .cloned()
            .collect();

        let budget_notes: Vec<BrainMemoryDTO> = all
            .into_iter()
            .filter(|m| {
                let sub = m.subject.to_lowercase();
                let t = m.tags.to_lowercase();
                t.contains("budget")
                    || t.contains("facture")
                    || t.contains("finance")
                    || sub.contains("budget")
                    || sub.contains("facture")
            })
            .take(15)
            .collect();

        let home = std::env::var("HOME").unwrap_or_default();
        let invoices_dir = PathBuf::from(&home).join("Documents/Factures");
        let mut invoices = Vec::new();
        if let Ok(rd) = std::fs::read_dir(invoices_dir) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if !name.starts_with('.') {
                    invoices.push(name);
                }
            }
            invoices.sort();
            invoices.reverse();
            invoices.truncate(20);
        }

        let wishlist_path = PathBuf::from(&home).join(".hermes/wishlist.md");
        let mut wishlist_items = Vec::new();
        if let Ok(md) = std::fs::read_to_string(wishlist_path) {
            for line in md.lines() {
                let t = line.trim();
                if let Some(rest) = t.strip_prefix("- ").or_else(|| t.strip_prefix("* ")) {
                    if !rest.is_empty() {
                        wishlist_items.push(rest.chars().take(110).collect());
                    }
                }
                if wishlist_items.len() >= 15 {
                    break;
                }
            }
        }

        let wishlist_alerts = self
            .list_notifications(false, 40, None)
            .into_iter()
            .filter(|n| n.category == "wishlist")
            .take(10)
            .collect();

        CoachingSummaryDTO {
            health_entries,
            invoices,
            budget_notes,
            wishlist_items,
            wishlist_alerts,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_brain_crud_and_sentinel() {
        let tmp = std::env::temp_dir().join(format!("mox_brain_{}.db", crate::auth::random_hex(6)));
        let db = BrainDatabase::new(tmp.clone());
        let id = db.remember("Test contenu", "fact", "Test sujet", "rust,mox", 7, "test").unwrap();
        assert!(id > 0);
        assert_eq!(db.stats().active, 1);
        assert!(db.update_memory(id, None, Some("Sujet Maj"), None, None, Some(8)));
        let found = db.search_memories("contenu", None, 10);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject, "Sujet Maj");

        db.upsert_sentinel_rule("iphone_clipboard_*", "write", "deny", "Test");
        assert_eq!(db.evaluate_sentinel("iphone_clipboard_set").0, "deny");
        assert_eq!(db.evaluate_sentinel("iphone_status").0, "auto");

        let n = db.create_notification("Alerte mail", "", "Nouveau mail urgent", None, "test", None, None).unwrap();
        assert_eq!(n.category, "mail");
        assert_eq!(db.mark_all_notifications_read(), 1);

        assert!(db.delete_memory(id));
        assert_eq!(db.stats().active, 0);
        assert_eq!(db.stats().archived, 1);
        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn test_prune_old_notifications_3_days() {
        let tmp = std::env::temp_dir().join(format!("mox_prune_{}.db", crate::auth::random_hex(6)));
        let db = BrainDatabase::new(tmp.clone());
        let conn = db.connect().unwrap();
        let now = now_ts();
        let old_ts = now - (4.0 * 86_400.0);
        let recent_ts = now - (2.0 * 86_400.0);

        for (idx, status) in ["unread", "read", "replied", "archived"].iter().enumerate() {
            conn.execute(
                "INSERT INTO agent_notifications (title, subtitle, message, category, source, status, created_at, updated_at)
                 VALUES (?1, '', 'old msg', 'general', 'test', ?2, ?3, ?3)",
                params![format!("Old {idx}"), status, old_ts],
            )
            .unwrap();
        }
        for (idx, status) in ["unread", "read"].iter().enumerate() {
            conn.execute(
                "INSERT INTO agent_notifications (title, subtitle, message, category, source, status, created_at, updated_at)
                 VALUES (?1, '', 'recent msg', 'general', 'test', ?2, ?3, ?3)",
                params![format!("Recent {idx}"), status, recent_ts],
            )
            .unwrap();
        }
        drop(conn);

        let pruned = db.prune_old_notifications(NOTIFICATION_RETENTION_SECS);
        assert_eq!(pruned, 4);

        let remaining = db.list_notifications(true, 100, None);
        assert_eq!(remaining.len(), 2);
        assert!(remaining.iter().all(|n| n.title.starts_with("Recent ")));

        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn test_brain_filter_by_kind_and_search() {
        let tmp = std::env::temp_dir().join(format!("mox_kinds_{}.db", crate::auth::random_hex(6)));
        let db = BrainDatabase::new(tmp.clone());
        db.remember("Proxmox PVE host runs on 192.0.2.10", "infra", "Proxmox", "homelab,pve", 8, "test").unwrap();
        db.remember("TrueNAS backup pool uses ZFS mirror", "infra", "TrueNAS", "homelab,zfs", 7, "test").unwrap();
        db.remember("Always run cargo test before building bundle", "procedure", "Build check", "rust,mox", 9, "test").unwrap();
        db.remember("User prefers dark charcoal theme", "preference", "UI theme", "ui", 6, "test").unwrap();
        db.remember("Docker restart procedure on VM110", "fact", "VM110 note", "docker", 5, "test").unwrap();

        let stats = db.stats();
        assert_eq!(stats.active, 5);
        assert_eq!(stats.by_kind.get("infra").copied(), Some(2));
        assert_eq!(stats.by_kind.get("procedure").copied(), Some(1));
        assert_eq!(stats.by_kind.get("preference").copied(), Some(1));
        assert_eq!(stats.by_kind.get("fact").copied(), Some(1));

        let infra = db.list_memories(Some("infra"), 50);
        assert_eq!(infra.len(), 2);
        assert!(infra.iter().all(|m| m.kind == "infra"));

        let proc_hits = db.search_memories("cargo", Some("procedure"), 50);
        assert_eq!(proc_hits.len(), 1);
        assert_eq!(proc_hits[0].kind, "procedure");
        assert!(db.search_memories("cargo", Some("infra"), 50).is_empty());

        let _ = std::fs::remove_file(tmp);
    }

    #[test]
    fn test_prune_old_notifications_exact_boundary() {
        let tmp = std::env::temp_dir().join(format!("mox_prune_edge_{}.db", crate::auth::random_hex(6)));
        let db = BrainDatabase::new(tmp.clone());
        // Empty table returns 0
        assert_eq!(db.prune_old_notifications(NOTIFICATION_RETENTION_SECS), 0);

        let conn = db.connect().unwrap();
        let now = now_ts();
        let just_expired = now - NOTIFICATION_RETENTION_SECS - 2.0;
        let just_valid = now - NOTIFICATION_RETENTION_SECS + 5.0;

        conn.execute(
            "INSERT INTO agent_notifications (title, subtitle, message, category, source, status, created_at, updated_at)
             VALUES ('BoundaryExpired', '', 'expired', 'general', 'test', 'unread', ?1, ?1)",
            params![just_expired],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO agent_notifications (title, subtitle, message, category, source, status, created_at, updated_at)
             VALUES ('BoundaryValid', '', 'valid', 'general', 'test', 'unread', ?1, ?1)",
            params![just_valid],
        )
        .unwrap();
        drop(conn);

        assert_eq!(db.prune_old_notifications(NOTIFICATION_RETENTION_SECS), 1);
        let remaining = db.list_notifications(true, 50, None);
        assert_eq!(remaining.len(), 1);
        assert_eq!(remaining[0].title, "BoundaryValid");

        // Negative max_age_secs clamps to 0.0 and removes rows strictly before now
        assert_eq!(db.prune_old_notifications(-10.0), 1);
        assert!(db.list_notifications(true, 50, None).is_empty());

        let _ = std::fs::remove_file(tmp);
    }
}
