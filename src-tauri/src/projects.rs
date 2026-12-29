use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectRecord {
    pub id: String,
    pub name: String,
    pub folder_name: String,
    pub path: String,
    #[serde(default)]
    pub description: String,
    pub created_at: String,
    #[serde(default = "default_true")]
    pub open: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectsStoreFile {
    pub projects_root: String,
    #[serde(default)]
    pub projects: Vec<ProjectRecord>,
    #[serde(default)]
    pub session_projects: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDTO {
    pub id: String,
    pub name: String,
    pub folder_name: String,
    pub path: String,
    pub description: String,
    pub created_at: String,
    pub exists: bool,
    pub file_count: usize,
    pub is_git_repo: bool,
    pub managed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AvailableFolderDTO {
    pub name: String,
    pub path: String,
    pub file_count: usize,
    pub is_git_repo: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectsListResponse {
    pub projects_root: String,
    pub projects: Vec<ProjectDTO>,
    pub available_folders: Vec<AvailableFolderDTO>,
    pub session_projects: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFileEntry {
    pub name: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub path: String,
}

pub struct ProjectsManager {
    store_path: PathBuf,
    default_root: PathBuf,
    lock: Mutex<()>,
}

impl ProjectsManager {
    pub fn new(hermes_home: PathBuf) -> Self {
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        let default_root = PathBuf::from(home).join("Documents").join("Projets-IA");
        let store_path = hermes_home.join("state").join("mox_projects.json");
        Self {
            store_path,
            default_root,
            lock: Mutex::new(()),
        }
    }

    pub fn with_paths(store_path: PathBuf, default_root: PathBuf) -> Self {
        Self {
            store_path,
            default_root,
            lock: Mutex::new(()),
        }
    }

    fn load_unlocked(&self) -> ProjectsStoreFile {
        if let Ok(raw) = std::fs::read_to_string(&self.store_path) {
            if let Ok(mut parsed) = serde_json::from_str::<ProjectsStoreFile>(&raw) {
                if parsed.projects_root.trim().is_empty() {
                    parsed.projects_root = self.default_root.to_string_lossy().to_string();
                }
                return parsed;
            }
        }
        ProjectsStoreFile {
            projects_root: self.default_root.to_string_lossy().to_string(),
            projects: Vec::new(),
            session_projects: BTreeMap::new(),
        }
    }

    fn save_unlocked(&self, data: &ProjectsStoreFile) -> Result<(), String> {
        if let Some(parent) = self.store_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let json = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
        let tmp = self.store_path.with_extension("json.tmp");
        std::fs::write(&tmp, json).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, &self.store_path).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_root(&self) -> PathBuf {
        let _g = self.lock.lock().unwrap();
        let store = self.load_unlocked();
        PathBuf::from(store.projects_root)
    }

    pub fn set_root(&self, path: &str) -> Result<String, String> {
        let trimmed = path.trim();
        if trimmed.is_empty() || trimmed.contains('\0') {
            return Err("Chemin racine invalide.".to_string());
        }
        let expanded = expand_tilde(trimmed);
        let p = PathBuf::from(&expanded);
        std::fs::create_dir_all(&p)
            .map_err(|e| format!("Impossible de créer/accéder au dossier : {e}"))?;
        let canonical = p.to_string_lossy().to_string();

        let _g = self.lock.lock().unwrap();
        let mut store = self.load_unlocked();
        store.projects_root = canonical.clone();
        self.save_unlocked(&store)?;
        Ok(canonical)
    }

    /// Returns ONLY open workspaces (or ones still linked to at least one session) in `projects`,
    /// and returns unopened direct subdirectories of `projects_root` in `available_folders`.
    pub fn list_projects(&self) -> ProjectsListResponse {
        let _g = self.lock.lock().unwrap();
        let store = self.load_unlocked();
        let root = PathBuf::from(&store.projects_root);

        let linked_ids: HashSet<String> = store.session_projects.values().cloned().collect();
        let mut open_projects: Vec<ProjectDTO> = Vec::new();
        let mut open_paths: HashSet<String> = HashSet::new();
        let mut open_names_lower: HashSet<String> = HashSet::new();

        for rec in &store.projects {
            if !rec.open && !linked_ids.contains(&rec.id) {
                continue;
            }
            let p = PathBuf::from(&rec.path);
            let exists = p.is_dir();
            let (file_count, is_git_repo) = inspect_dir_summary(&p);
            open_paths.insert(rec.path.clone());
            open_names_lower.insert(rec.folder_name.to_lowercase());
            open_projects.push(ProjectDTO {
                id: rec.id.clone(),
                name: rec.name.clone(),
                folder_name: rec.folder_name.clone(),
                path: rec.path.clone(),
                description: rec.description.clone(),
                created_at: rec.created_at.clone(),
                exists,
                file_count,
                is_git_repo,
                managed: true,
            });
        }

        // Available unopened folders inside projects_root (used by the Open/Create modal only)
        let mut available_folders: Vec<AvailableFolderDTO> = Vec::new();
        if let Ok(rd) = std::fs::read_dir(&root) {
            for entry in rd.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.starts_with('.') {
                    continue;
                }
                let p = entry.path();
                if !p.is_dir() {
                    continue;
                }
                let path_str = p.to_string_lossy().to_string();
                if open_paths.contains(&path_str) || open_names_lower.contains(&name.to_lowercase()) {
                    continue;
                }
                let (file_count, is_git_repo) = inspect_dir_summary(&p);
                available_folders.push(AvailableFolderDTO {
                    name,
                    path: path_str,
                    file_count,
                    is_git_repo,
                });
            }
            available_folders.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        }

        ProjectsListResponse {
            projects_root: store.projects_root,
            projects: open_projects,
            available_folders,
            session_projects: store.session_projects,
        }
    }

    pub fn create_project(
        &self,
        name: &str,
        description: Option<&str>,
    ) -> Result<ProjectDTO, String> {
        let display_name = name.trim();
        let folder_name = sanitize_folder_name(display_name)?;
        let desc = description.unwrap_or("").trim().to_string();

        let _g = self.lock.lock().unwrap();
        let mut store = self.load_unlocked();
        let root = PathBuf::from(&store.projects_root);
        std::fs::create_dir_all(&root)
            .map_err(|e| format!("Impossible d'accéder à {} : {e}", root.display()))?;

        let target = root.join(&folder_name);
        std::fs::create_dir_all(&target)
            .map_err(|e| format!("Impossible de créer le dossier du projet : {e}"))?;
        let target_str = target.to_string_lossy().to_string();

        let record = if let Some(existing) = store
            .projects
            .iter_mut()
            .find(|r| r.folder_name.eq_ignore_ascii_case(&folder_name) || r.path == target_str)
        {
            existing.name = display_name.to_string();
            existing.open = true;
            if !desc.is_empty() {
                existing.description = desc;
            }
            existing.clone()
        } else {
            let id = format!(
                "proj_{}",
                &uuid::Uuid::new_v4().simple().to_string()[..10]
            );
            let rec = ProjectRecord {
                id,
                name: display_name.to_string(),
                folder_name,
                path: target_str,
                description: desc,
                created_at: Utc::now().to_rfc3339(),
                open: true,
            };
            store.projects.insert(0, rec.clone());
            rec
        };

        self.save_unlocked(&store)?;
        let (file_count, is_git_repo) = inspect_dir_summary(Path::new(&record.path));
        Ok(ProjectDTO {
            id: record.id,
            name: record.name,
            folder_name: record.folder_name,
            path: record.path,
            description: record.description,
            created_at: record.created_at,
            exists: true,
            file_count,
            is_git_repo,
            managed: true,
        })
    }

    /// Opens any existing directory on disk as an active workspace (never moves or deletes files).
    pub fn open_existing_folder(&self, raw_path: &str) -> Result<ProjectDTO, String> {
        let trimmed = raw_path.trim().trim_end_matches('/');
        if trimmed.is_empty() || trimmed.contains('\0') {
            return Err("Chemin de dossier invalide.".to_string());
        }
        let expanded = expand_tilde(trimmed);
        let p = PathBuf::from(&expanded);
        if !p.is_dir() {
            return Err(format!("Dossier introuvable : {expanded}"));
        }
        let canonical = p
            .canonicalize()
            .unwrap_or_else(|_| p.clone())
            .to_string_lossy()
            .to_string();
        let folder_name = p
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| canonical.clone());

        let _g = self.lock.lock().unwrap();
        let mut store = self.load_unlocked();

        let record = if let Some(existing) = store.projects.iter_mut().find(|r| {
            let rp = Path::new(&r.path)
                .canonicalize()
                .map(|c| c.to_string_lossy().to_string())
                .unwrap_or_else(|_| r.path.clone());
            rp == canonical || r.path == expanded
        }) {
            existing.open = true;
            existing.clone()
        } else {
            let id = format!(
                "proj_{}",
                &uuid::Uuid::new_v4().simple().to_string()[..10]
            );
            let rec = ProjectRecord {
                id,
                name: folder_name.clone(),
                folder_name,
                path: canonical,
                description: String::new(),
                created_at: Utc::now().to_rfc3339(),
                open: true,
            };
            store.projects.insert(0, rec.clone());
            rec
        };

        self.save_unlocked(&store)?;
        let (file_count, is_git_repo) = inspect_dir_summary(Path::new(&record.path));
        Ok(ProjectDTO {
            id: record.id,
            name: record.name,
            folder_name: record.folder_name,
            path: record.path,
            description: record.description,
            created_at: record.created_at,
            exists: true,
            file_count,
            is_git_repo,
            managed: true,
        })
    }

    /// Closes a workspace in the sidebar without ever deleting any file or folder on disk.
    pub fn close_workspace(&self, project_id: &str) -> Result<(), String> {
        let pid = project_id.trim();
        if pid.is_empty() {
            return Err("Identifiant de workspace manquant.".to_string());
        }
        let _g = self.lock.lock().unwrap();
        let mut store = self.load_unlocked();
        if let Some(rec) = store.projects.iter_mut().find(|r| r.id == pid) {
            rec.open = false;
            return self.save_unlocked(&store);
        }
        Err(format!("Workspace introuvable : {pid}"))
    }

    pub fn bind_session(&self, session_id: &str, project_id: Option<&str>) -> Result<(), String> {
        let sid = session_id.trim();
        if sid.is_empty() {
            return Err("session_id manquant.".to_string());
        }
        let _g = self.lock.lock().unwrap();
        let mut store = self.load_unlocked();

        let Some(pid_raw) = project_id.map(|s| s.trim()).filter(|s| !s.is_empty()) else {
            store.session_projects.remove(sid);
            return self.save_unlocked(&store);
        };

        let resolved_id = if let Some(folder) = pid_raw.strip_prefix("dir:") {
            let clean_folder = sanitize_folder_name(folder)?;
            let target = PathBuf::from(&store.projects_root).join(&clean_folder);
            if !target.is_dir() {
                return Err(format!("Dossier introuvable : {clean_folder}"));
            }
            let target_str = target.to_string_lossy().to_string();
            if let Some(existing) = store
                .projects
                .iter_mut()
                .find(|r| r.folder_name.eq_ignore_ascii_case(&clean_folder) || r.path == target_str)
            {
                existing.open = true;
                existing.id.clone()
            } else {
                let id = format!(
                    "proj_{}",
                    &uuid::Uuid::new_v4().simple().to_string()[..10]
                );
                store.projects.insert(
                    0,
                    ProjectRecord {
                        id: id.clone(),
                        name: clean_folder.clone(),
                        folder_name: clean_folder,
                        path: target_str,
                        description: String::new(),
                        created_at: Utc::now().to_rfc3339(),
                        open: true,
                    },
                );
                id
            }
        } else {
            let Some(rec) = store.projects.iter_mut().find(|r| r.id == pid_raw) else {
                return Err(format!("Workspace inconnu : {pid_raw}"));
            };
            rec.open = true;
            pid_raw.to_string()
        };

        store.session_projects.insert(sid.to_string(), resolved_id);
        self.save_unlocked(&store)
    }

    pub fn get_project(&self, project_id: &str) -> Option<ProjectDTO> {
        let pid = project_id.trim();
        if pid.is_empty() {
            return None;
        }
        let _g = self.lock.lock().unwrap();
        let store = self.load_unlocked();
        let rec = store.projects.iter().find(|r| r.id == pid)?;
        let p = PathBuf::from(&rec.path);
        let (file_count, is_git_repo) = inspect_dir_summary(&p);
        Some(ProjectDTO {
            id: rec.id.clone(),
            name: rec.name.clone(),
            folder_name: rec.folder_name.clone(),
            path: rec.path.clone(),
            description: rec.description.clone(),
            created_at: rec.created_at.clone(),
            exists: p.is_dir(),
            file_count,
            is_git_repo,
            managed: true,
        })
    }

    pub fn get_project_for_session(&self, session_id: &str) -> Option<ProjectDTO> {
        let sid = session_id.trim();
        if sid.is_empty() {
            return None;
        }
        let pid = {
            let _g = self.lock.lock().unwrap();
            let store = self.load_unlocked();
            store.session_projects.get(sid).cloned()
        }?;
        self.get_project(&pid)
    }

    pub fn list_project_files(&self, project_id: &str) -> Result<Vec<ProjectFileEntry>, String> {
        let proj = self
            .get_project(project_id)
            .ok_or_else(|| format!("Workspace introuvable : {project_id}"))?;
        let p = Path::new(&proj.path);
        if !p.is_dir() {
            return Err("Dossier du workspace introuvable sur le disque.".to_string());
        }
        let rd = std::fs::read_dir(p).map_err(|e| format!("Lecture impossible : {e}"))?;
        let mut entries: Vec<ProjectFileEntry> = Vec::new();
        for entry in rd.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name == ".DS_Store" || name == ".git" {
                continue;
            }
            let meta = entry.metadata().ok();
            let is_dir = meta.as_ref().map(|m| m.is_dir()).unwrap_or(false);
            let size_bytes = if is_dir {
                0
            } else {
                meta.as_ref().map(|m| m.len()).unwrap_or(0)
            };
            entries.push(ProjectFileEntry {
                name,
                is_dir,
                size_bytes,
                path: entry.path().to_string_lossy().to_string(),
            });
        }
        entries.sort_by(|a, b| match (a.is_dir, b.is_dir) {
            (true, false) => std::cmp::Ordering::Less,
            (false, true) => std::cmp::Ordering::Greater,
            _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
        });
        entries.truncate(120);
        Ok(entries)
    }

    pub fn workspace_instructions(project: &ProjectDTO) -> String {
        format!(
            "Workspace actif : « {} ». Dossier de travail dédié : {}. Place-toi dans ce dossier (cd \"{}\") pour toutes les commandes shell, créations, lectures ou modifications de fichiers de ce projet (sauf demande explicite contraire de l'utilisateur).",
            project.name, project.path, project.path
        )
    }
}

pub fn sanitize_folder_name(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Le nom du projet ne peut pas être vide.".to_string());
    }
    if trimmed == "." || trimmed == ".." {
        return Err("Nom de dossier interdit.".to_string());
    }
    if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains('\0') {
        return Err("Le nom du projet ne doit pas contenir de séparateur de chemin.".to_string());
    }
    let cleaned: String = trimmed
        .chars()
        .map(|c| match c {
            ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            _ if c.is_control() => ' ',
            _ => c,
        })
        .collect::<String>()
        .trim()
        .trim_end_matches('.')
        .to_string();
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        return Err("Nom de dossier invalide.".to_string());
    }
    Ok(cleaned)
}

fn expand_tilde(path: &str) -> String {
    if let Some(rest) = path.strip_prefix("~/") {
        if let Ok(home) = std::env::var("HOME") {
            return format!("{home}/{rest}");
        }
    } else if path == "~" {
        if let Ok(home) = std::env::var("HOME") {
            return home;
        }
    }
    path.to_string()
}

fn inspect_dir_summary(path: &Path) -> (usize, bool) {
    if !path.is_dir() {
        return (0, false);
    }
    let is_git = path.join(".git").exists();
    let count = std::fs::read_dir(path)
        .map(|rd| {
            rd.flatten()
                .filter(|e| {
                    let n = e.file_name().to_string_lossy().to_string();
                    !n.starts_with('.')
                })
                .count()
        })
        .unwrap_or(0);
    (count, is_git)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "mox_ws_test_{label}_{}",
            uuid::Uuid::new_v4().simple()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn sanitize_rejects_traversal_and_separators() {
        assert!(sanitize_folder_name("").is_err());
        assert!(sanitize_folder_name(".").is_err());
        assert!(sanitize_folder_name("..").is_err());
        assert!(sanitize_folder_name("../evil").is_err());
        assert!(sanitize_folder_name("a/b").is_err());
        assert!(sanitize_folder_name("a\\b").is_err());
        assert_eq!(sanitize_folder_name("Mon Projet: v2?").unwrap(), "Mon Projet- v2-");
        assert_eq!(sanitize_folder_name("  Cornelius  ").unwrap(), "Cornelius");
    }

    #[test]
    fn antigravity_workspaces_open_close_and_available_folders() {
        let base = temp_dir("ag");
        let root = base.join("Projets-IA");
        std::fs::create_dir_all(root.join("ExistingApp")).unwrap();
        std::fs::write(root.join("ExistingApp").join("README.md"), "# hi").unwrap();
        std::fs::create_dir_all(root.join(".hidden")).unwrap();

        let mgr = ProjectsManager::with_paths(base.join("state.json"), root.clone());

        // Initially ZERO open workspaces, 1 available folder
        let initial = mgr.list_projects();
        assert_eq!(initial.projects.len(), 0);
        assert_eq!(initial.available_folders.len(), 1);
        assert_eq!(initial.available_folders[0].name, "ExistingApp");

        // Create a new workspace -> appears in open projects
        let created = mgr.create_project("Alpha Bot", Some("Test")).unwrap();
        assert!(root.join("Alpha Bot").is_dir());
        assert_eq!(mgr.list_projects().projects.len(), 1);

        // Open ExistingApp -> moves from available_folders to open projects
        let opened = mgr.open_existing_folder(&root.join("ExistingApp").to_string_lossy()).unwrap();
        let after_open = mgr.list_projects();
        assert_eq!(after_open.projects.len(), 2);
        assert_eq!(after_open.available_folders.len(), 0);

        // Bind session & unbind
        mgr.bind_session("sess_1", Some(&created.id)).unwrap();
        assert_eq!(mgr.get_project_for_session("sess_1").unwrap().id, created.id);
        mgr.bind_session("sess_1", None).unwrap();
        assert!(mgr.get_project_for_session("sess_1").is_none());

        // Close workspace -> hidden from sidebar, folder still exists on disk, back in available_folders
        mgr.close_workspace(&opened.id).unwrap();
        assert!(root.join("ExistingApp").is_dir());
        let after_close = mgr.list_projects();
        assert_eq!(after_close.projects.len(), 1);
        assert_eq!(after_close.available_folders.len(), 1);
        assert_eq!(after_close.available_folders[0].name, "ExistingApp");

        // Reopen existing -> reuses same ID
        let reopened = mgr.open_existing_folder(&root.join("ExistingApp").to_string_lossy()).unwrap();
        assert_eq!(reopened.id, opened.id);

        let files = mgr.list_project_files(&opened.id).unwrap();
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].name, "README.md");

        let _ = std::fs::remove_dir_all(&base);
    }
}
