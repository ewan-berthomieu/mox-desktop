import type {
  ArtifactDTO,
  BrainMemoryDTO,
  BrainStatsDTO,
  CronJobDTO,
  DeckSnapshot,
  LiveBrowserStatusDTO,
  MediaStatusDTO,
  NotificationDTO,
  ProjectDTO,
  ProjectFileEntry,
  SentinelAuditDTO,
  SentinelRuleDTO,
} from "../api";
import { escapeHtml, formatBytes, formatRelativeTime } from "../markdown";

export interface PanelsState {
  notifications: NotificationDTO[];
  brainStats: BrainStatsDTO | null;
  brainMemories: BrainMemoryDTO[];
  brainQuery: string;
  crons: CronJobDTO[];
  sentinelRules: SentinelRuleDTO[];
  sentinelAudit: SentinelAuditDTO[];
  mediaStatus: MediaStatusDTO | null;
  mediaBusy: boolean;
  mediaPrompt: string;
  mediaTier: "fast" | "ultra";
  mediaMode: "generate" | "edit";
  mediaResultB64: string | null;
  mediaResultMessage: string;
  mediaInputB64: string | null;
  mediaInputName: string;
  browserStatus: LiveBrowserStatusDTO | null;
  browserScreenshotB64: string | null;
  browserUrlInput: string;
  artifacts: ArtifactDTO[];
  snapshot: DeckSnapshot | null;
  activeProject: ProjectDTO | null;
  activeProjectFiles: ProjectFileEntry[];
  allProjects: ProjectDTO[];
  hasActiveSession: boolean;
}

export function renderInboxPanel(s: PanelsState): string {
  const unread = s.notifications.filter((n) => n.status === "unread").length;
  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          <div>
            <div class="panel-title">Inbox</div>
            <div class="panel-sub">${unread} non lue(s) · 100 % local</div>
          </div>
          <div class="row">
            ${unread > 0 ? `<button class="btn primary" id="inbox-read-all">Tout lire</button>` : ""}
            <button class="btn" id="inbox-refresh">Actualiser</button>
          </div>
        </div>
        ${
          s.notifications.length === 0
            ? `<div class="card" style="color:var(--text-muted);text-align:center;padding:36px;">Aucune alerte en attente.</div>`
            : s.notifications
                .map(
                  (n) => `
                  <div class="card" style="border-color:${n.status === "unread" ? "rgba(59,130,246,0.35)" : "var(--border)"}">
                    <div class="row between">
                      <div class="row">
                        ${n.status === "unread" ? `<span class="brand-dot" style="background:var(--accent)"></span>` : ""}
                        <strong>${escapeHtml(n.title)}</strong>
                        <span class="tag">${escapeHtml(n.category)}</span>
                      </div>
                      <span style="font-size:11.5px;color:var(--text-dim)">${escapeHtml(formatRelativeTime(n.createdAt))}</span>
                    </div>
                    <div style="font-size:13px;color:var(--text-muted);white-space:pre-wrap;">${escapeHtml(n.message)}</div>
                    <div class="row">
                      <button class="btn sm primary" data-notif-reply="${n.id}">Répondre dans MOX</button>
                      <button class="btn sm" data-notif-archive="${n.id}">Archiver</button>
                    </div>
                  </div>
                `
                )
                .join("")
        }
      </div>
    </div>
  `;
}

export function renderBrainPanel(s: PanelsState): string {
  const st = s.brainStats;
  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          <div>
            <div class="panel-title">Cerveau</div>
            <div class="panel-sub">${st ? `${st.active} actifs · ${st.archived} archivés · ${st.edges} liens graphe` : "Chargement…"}</div>
          </div>
          <div class="row">
            <button class="btn" id="brain-export">Export Markdown</button>
            <button class="btn" id="brain-forget-topic">Oublier un sujet</button>
          </div>
        </div>
        <div class="card">
          <div class="row">
            <input class="input" id="brain-search" placeholder="Recherche FTS5 dans les souvenirs…" value="${escapeHtml(s.brainQuery)}" />
            <button class="btn" id="brain-search-btn">Chercher</button>
          </div>
          <div class="row">
            <input class="input" id="brain-new-subject" placeholder="Sujet" style="max-width:200px" />
            <input class="input" id="brain-new-content" placeholder="Nouveau souvenir durable…" />
            <button class="btn primary" id="brain-add-btn">Ajouter</button>
          </div>
        </div>
        ${
          s.brainMemories.length === 0
            ? `<div class="card" style="color:var(--text-muted);text-align:center;padding:28px;">Aucun souvenir trouvé.</div>`
            : s.brainMemories
                .map(
                  (m) => `
                  <div class="card">
                    <div class="row between">
                      <div class="row">
                        <span class="tag accent">${escapeHtml(m.kind)}</span>
                        <strong>${escapeHtml(m.subject || `#${m.id}`)}</strong>
                        ${m.source ? `<span class="tag">${escapeHtml(m.source)}</span>` : ""}
                      </div>
                      <button class="btn sm danger" data-brain-del="${m.id}">Oublier</button>
                    </div>
                    <div style="font-size:13px;color:var(--text-muted);white-space:pre-wrap;">${escapeHtml(m.content)}</div>
                  </div>
                `
                )
                .join("")
        }
      </div>
    </div>
  `;
}

export function renderCronsPanel(s: PanelsState): string {
  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          <div>
            <div class="panel-title">Routines</div>
            <div class="panel-sub">${s.crons.filter((c) => c.enabled).length} active(s) / ${s.crons.length} total</div>
          </div>
          <button class="btn" id="crons-refresh">Actualiser</button>
        </div>
        <div class="card">
          <table class="table">
            <thead>
              <tr><th>Nom</th><th>Planification</th><th>Statut</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${s.crons
                .map(
                  (c) => `
                  <tr>
                    <td><strong>${escapeHtml(c.name)}</strong></td>
                    <td><span class="tag">${escapeHtml(c.schedule)}</span></td>
                    <td><span class="tag ${c.enabled ? "ok" : ""}">${c.enabled ? "actif" : "pause"}</span></td>
                    <td>
                      <div class="row">
                        <button class="btn sm" data-cron-toggle="${escapeHtml(c.id)}" data-cron-enabled="${c.enabled ? "0" : "1"}">${c.enabled ? "Pause" : "Activer"}</button>
                        <button class="btn sm primary" data-cron-run="${escapeHtml(c.id)}">Lancer</button>
                        <button class="btn sm danger" data-cron-del="${escapeHtml(c.id)}">Suppr.</button>
                      </div>
                    </td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function renderSentinelPanel(s: PanelsState): string {
  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          <div>
            <div class="panel-title">Sécurité Sentinel</div>
            <div class="panel-sub">${s.sentinelRules.length} règles actives · audit local sans secrets</div>
          </div>
          <button class="btn" id="sentinel-refresh">Actualiser</button>
        </div>
        <div class="card">
          <strong style="font-size:12.5px">Règles d'accès</strong>
          <table class="table">
            <thead><tr><th>Outil / Motif</th><th>Niveau</th><th>Politique</th></tr></thead>
            <tbody>
              ${s.sentinelRules
                .map(
                  (r) => `
                  <tr>
                    <td><span style="font-family:var(--mono)">${escapeHtml(r.toolPattern)}</span></td>
                    <td><span class="tag">${escapeHtml(r.accessLevel)}</span></td>
                    <td>
                      <select class="pill-select" data-sentinel-pattern="${escapeHtml(r.toolPattern)}" data-sentinel-level="${escapeHtml(r.accessLevel)}" data-sentinel-note="${escapeHtml(r.note)}">
                        <option value="auto" ${r.policy === "auto" ? "selected" : ""}>Auto</option>
                        <option value="ask" ${r.policy === "ask" ? "selected" : ""}>Demander</option>
                        <option value="deny" ${r.policy === "deny" ? "selected" : ""}>Bloqué</option>
                      </select>
                    </td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
        <div class="card">
          <strong style="font-size:12.5px">Journal d'audit récent</strong>
          ${
            s.sentinelAudit.length === 0
              ? `<div style="color:var(--text-dim);font-size:12.5px">Aucune entrée d'audit.</div>`
              : `<table class="table">
                  <thead><tr><th>Outil</th><th>Décision</th><th>Source</th><th>Résumé</th></tr></thead>
                  <tbody>
                    ${s.sentinelAudit
                      .slice(0, 40)
                      .map(
                        (a) => `
                        <tr>
                          <td style="font-family:var(--mono)">${escapeHtml(a.tool)}</td>
                          <td><span class="tag ${a.decision === "denied" ? "err" : a.decision === "allowed" ? "ok" : "warn"}">${escapeHtml(a.decision)}</span></td>
                          <td>${escapeHtml(a.source)}</td>
                          <td style="color:var(--text-muted)">${escapeHtml(a.summary)}</td>
                        </tr>
                      `
                      )
                      .join("")}
                  </tbody>
                </table>`
          }
        </div>
      </div>
    </div>
  `;
}

export function renderMediaPanel(s: PanelsState): string {
  const st = s.mediaStatus;
  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          <div>
            <div class="panel-title">Studio Photo</div>
            <div class="panel-sub">Génération & retouche 100 % locales (éphémère, zéro historique)</div>
          </div>
          ${st?.glimmerPaused ? `<button class="btn primary" id="media-restore-llm">Relancer Glimmer (${st.graceSecondsRemaining}s)</button>` : ""}
        </div>
        <div class="card">
          <div class="row between wrap">
            <div class="row">
              <button class="btn sm ${s.mediaTier === "fast" ? "primary" : ""}" data-media-tier="fast">Rapide (Z-Image Q4)</button>
              <button class="btn sm ${s.mediaTier === "ultra" ? "primary" : ""}" data-media-tier="ultra">Ultra Libre (Qwen 2.1 8-bit)</button>
            </div>
            <div class="row">
              <button class="btn sm ${s.mediaMode === "generate" ? "primary" : ""}" data-media-mode="generate">Créer</button>
              <button class="btn sm ${s.mediaMode === "edit" ? "primary" : ""}" data-media-mode="edit">Retoucher</button>
            </div>
          </div>
          <textarea class="textarea-field" id="media-prompt" rows="3" placeholder="Décris l'image ou la retouche voulue…">${escapeHtml(s.mediaPrompt)}</textarea>
          ${
            s.mediaMode === "edit"
              ? `<div class="row">
                  <button class="btn sm" id="media-pick-input">Choisir image source</button>
                  <input type="file" id="media-input-file" style="display:none" accept="image/*" />
                  <span style="font-size:12px;color:var(--text-muted)">${escapeHtml(s.mediaInputName || "Aucune image sélectionnée")}</span>
                </div>`
              : ""
          }
          <div class="row between">
            <span style="font-size:12px;color:var(--text-dim)">${escapeHtml(s.mediaResultMessage || st?.detail || "")}</span>
            <button class="btn primary" id="media-generate-btn" ${s.mediaBusy ? "disabled" : ""}>${s.mediaBusy ? `<span class="spinner"></span> Génération…` : "Générer"}</button>
          </div>
        </div>
        ${
          s.mediaResultB64
            ? `<div class="card">
                <img class="media-preview" src="data:image/png;base64,${s.mediaResultB64}" alt="résultat" />
                <div class="row between">
                  <span style="font-size:12px;color:var(--text-muted)">Image générée localement</span>
                  <button class="btn sm primary" id="media-save-btn">Enregistrer dans Téléchargements</button>
                </div>
              </div>`
            : ""
        }
      </div>
    </div>
  `;
}

export function renderBrowserPanel(s: PanelsState): string {
  const st = s.browserStatus;
  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          <div>
            <div class="panel-title">Navigateur isolé</div>
            <div class="panel-sub">${st?.running ? escapeHtml(st.title || st.url) : "Chromium sandboxé arrêté"}</div>
          </div>
          <div class="row">
            <button class="btn sm" id="browser-refresh">Capture</button>
            <button class="btn sm" id="browser-toggle-pause">${st?.pausedForUser ? "Reprendre agent" : "Pause / Prendre la main"}</button>
            <button class="btn sm danger" id="browser-close">Fermer</button>
          </div>
        </div>
        <div class="card">
          <div class="row">
            <input class="input" id="browser-url-input" placeholder="https://example.com" value="${escapeHtml(s.browserUrlInput || st?.url || "")}" />
            <button class="btn primary" id="browser-go">Aller</button>
          </div>
        </div>
        ${
          s.browserScreenshotB64
            ? `<div class="card"><img class="media-preview" src="data:image/png;base64,${s.browserScreenshotB64}" alt="Live Browser" /></div>`
            : `<div class="card" style="color:var(--text-dim);text-align:center;padding:42px;">Aucune capture disponible. Lance une URL pour démarrer le navigateur isolé.</div>`
        }
      </div>
    </div>
  `;
}

export function renderInspector(s: PanelsState): string {
  const projectCard = s.activeProject
    ? `<div class="insp-card">
        <div class="insp-title">
          <span>Fichiers du workspace</span>
          <span class="tag accent">${s.activeProject.isGitRepo ? "git" : "dossier"}</span>
        </div>
        <div style="font-weight:600;font-size:12.5px">${escapeHtml(s.activeProject.name)}</div>
        <div style="font-family:var(--mono);font-size:10.5px;color:var(--text-muted);word-break:break-all">${escapeHtml(s.activeProject.path)}</div>
        <div class="row wrap">
          <button class="btn sm" id="insp-proj-finder">Finder</button>
          <button class="btn sm" id="insp-proj-refresh">Actualiser</button>
        </div>
        ${
          s.activeProjectFiles.length > 0
            ? `<div class="proj-files-list">
                ${s.activeProjectFiles
                  .slice(0, 30)
                  .map(
                    (f) => `<div class="proj-file-row">
                      <span class="proj-file-ico">${f.isDir ? "▸" : "·"}</span>
                      <span class="proj-file-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
                      ${!f.isDir ? `<span class="proj-file-sz">${formatBytes(f.sizeBytes)}</span>` : ""}
                    </div>`
                  )
                  .join("")}
              </div>`
            : `<div style="font-size:11.5px;color:var(--text-dim)">Dossier vide.</div>`
        }
      </div>`
    : "";

  const artifactsCard =
    s.artifacts.length > 0
      ? `<div class="insp-card">
          <div class="insp-title">
            <span>Fichiers générés</span>
            <span class="badge subtle">${s.artifacts.length}</span>
          </div>
          ${s.artifacts
            .slice(0, 10)
            .map(
              (a) => `<div class="row between" style="font-size:11.5px">
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</span>
                <button class="btn sm" data-dl-artifact="${escapeHtml(a.name)}" title="${formatBytes(a.sizeBytes)}">↓</button>
              </div>`
            )
            .join("")}
        </div>`
      : "";

  if (!projectCard && !artifactsCard) {
    return `<div style="font-size:12px;color:var(--text-dim);padding:12px 6px;line-height:1.45">Sélectionne un Workspace pour explorer ses fichiers.</div>`;
  }

  return `${projectCard}${artifactsCard}`;
}
