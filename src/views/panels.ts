import type {
  ArtifactDTO,
  BrainGraphDTO,
  BrainMemoryDTO,
  BrainQuestionDTO,
  BrainStatsDTO,
  CronJobDTO,
  DeckSnapshot,
  LiveBrowserStatusDTO,
  MediaStatusDTO,
  NotificationDTO,
  ProactiveProposalDTO,
  ProjectDTO,
  ProjectFileEntry,
  SentinelAuditDTO,
  SentinelRuleDTO,
} from "../api";
import {
  t,
  translateKind,
  translateMediaDetail,
  translateMediaResult,
} from "../i18n";
import { escapeHtml, formatBytes, formatRelativeTime } from "../markdown";

export interface PanelsState {
  notifications: NotificationDTO[];
  brainStats: BrainStatsDTO | null;
  brainMemories: BrainMemoryDTO[];
  brainGraph: BrainGraphDTO | null;
  brainGraphQuery: string;
  brainQuestions: BrainQuestionDTO[];
  brainProposals: ProactiveProposalDTO[];
  brainTab: "memories" | "graph" | "proactive";
  brainQuery: string;
  brainKind: string;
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

export function createInitialPanelsState(): PanelsState {
  return {
    notifications: [],
    brainStats: null,
    brainMemories: [],
    brainGraph: null,
    brainGraphQuery: "",
    brainQuestions: [],
    brainProposals: [],
    brainTab: "memories",
    brainQuery: "",
    brainKind: "all",
    crons: [],
    sentinelRules: [],
    sentinelAudit: [],
    mediaStatus: null,
    mediaBusy: false,
    mediaPrompt: "",
    mediaTier: "fast",
    mediaMode: "generate",
    mediaResultB64: null,
    mediaResultMessage: "",
    mediaInputB64: null,
    mediaInputName: "",
    browserStatus: null,
    browserScreenshotB64: null,
    browserUrlInput: "",
    artifacts: [],
    snapshot: null,
    activeProject: null,
    activeProjectFiles: [],
    allProjects: [],
    hasActiveSession: false,
  };
}

const PANEL_ICONS = {
  inbox: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  brain: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 7l3 3M17 7l-3 3M7 17l3-3M17 17l-3-3"/></svg>`,
  crons: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
  sentinel: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  media: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`,
  browser: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  folder: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
  file: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
  download: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  search: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  terminal: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>`,
};

const CANONICAL_KINDS = [
  "fact",
  "infra",
  "procedure",
  "preference",
  "decision",
  "error_fix",
];

function sortBrainKinds(entries: [string, number][]): [string, number][] {
  return [...entries].sort(([a], [b]) => {
    const ia = CANONICAL_KINDS.indexOf(a);
    const ib = CANONICAL_KINDS.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

function renderPanelHeading(icon: string, title: string, sub: string): string {
  return `
    <div class="row" style="gap:12px;align-items:center">
      <span class="icon-tile">${icon}</span>
      <div>
        <div class="panel-title">${escapeHtml(title)}</div>
        <div class="panel-sub">${escapeHtml(sub)}</div>
      </div>
    </div>
  `;
}

export function renderInboxPanel(s: PanelsState): string {
  const unread = s.notifications.filter((n) => n.status === "unread").length;
  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          ${renderPanelHeading(PANEL_ICONS.inbox, t("view_inbox"), t("inbox_sub", { count: unread }))}
          <div class="row">
            ${unread > 0 ? `<button class="btn primary" id="inbox-read-all">${escapeHtml(t("inbox_read_all"))}</button>` : ""}
            <button class="btn" id="inbox-refresh">${escapeHtml(t("refresh"))}</button>
          </div>
        </div>
        ${
          s.notifications.length === 0
            ? `<div class="card" style="color:var(--text-muted);text-align:center;padding:36px;">${escapeHtml(t("inbox_empty"))}</div>`
            : s.notifications
                .map(
                  (n) => `
                  <div class="card" style="border-color:${n.status === "unread" ? "rgba(59,130,246,0.35)" : "var(--border)"}">
                    <div class="row between">
                      <div class="row">
                        ${n.status === "unread" ? `<span class="brand-dot" style="background:var(--accent)"></span>` : ""}
                        <strong>${escapeHtml(n.title)}</strong>
                        ${n.category ? `<span class="tag">${escapeHtml(n.category)}</span>` : ""}
                      </div>
                      <span style="font-size:11.5px;color:var(--text-dim);font-variant-numeric:tabular-nums">${escapeHtml(formatRelativeTime(n.createdAt))}</span>
                    </div>
                    <div style="font-size:13px;color:var(--text-muted);white-space:pre-wrap;">${escapeHtml(n.message)}</div>
                    <div class="row">
                      <button class="btn sm soft-accent" data-notif-reply="${n.id}">${escapeHtml(t("inbox_reply"))}</button>
                      <button class="btn sm" data-notif-archive="${n.id}">${escapeHtml(t("inbox_archive"))}</button>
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
  const activeTab = s.brainTab || "memories";
  const activeKind = s.brainKind || "all";
  const sortedKinds = sortBrainKinds(Object.entries(st?.byKind ?? {}));
  const newKindDefault =
    activeKind !== "all" && CANONICAL_KINDS.includes(activeKind) ? activeKind : "fact";
  const newKindOptions = Array.from(
    new Set([
      ...CANONICAL_KINDS,
      ...sortedKinds.map(([k]) => k),
    ])
  );

  const relCount = (st?.edges ?? 0) + (st?.memoryLinks ?? 0);
  const proactiveCount = (st?.openQuestions ?? s.brainQuestions.length) + (st?.openProposals ?? s.brainProposals.length);

  const tabsHtml = `
    <div class="brain-tabs">
      <button class="brain-filter-pill ${activeTab === "memories" ? "active" : ""}" data-brain-tab="memories">
        ${escapeHtml(t("brain_tab_memories", { count: st ? st.active : s.brainMemories.length }))}
      </button>
      <button class="brain-filter-pill ${activeTab === "graph" ? "active" : ""}" data-brain-tab="graph">
        ${escapeHtml(t("brain_tab_graph", { count: relCount }))}
      </button>
      <button class="brain-filter-pill ${activeTab === "proactive" ? "active" : ""}" data-brain-tab="proactive">
        ${escapeHtml(t("brain_tab_proactive", { count: proactiveCount }))}
      </button>
    </div>
  `;

  let bodyHtml = "";
  if (activeTab === "graph") {
    const ml = s.brainGraph?.memoryLinks ?? [];
    const ed = s.brainGraph?.edges ?? [];
    bodyHtml = `
      <div class="card">
        <div class="row">
          <input class="input" id="brain-graph-search" placeholder="${escapeHtml(t("brain_graph_filter_ph"))}" value="${escapeHtml(s.brainGraphQuery)}" />
          <button class="btn" id="brain-graph-search-btn">${PANEL_ICONS.search}<span>${escapeHtml(t("brain_search_btn"))}</span></button>
          <button class="btn primary" id="brain-deep-link-btn">${escapeHtml(t("brain_graph_enrich"))}</button>
        </div>
      </div>
      ${
        ml.length === 0 && ed.length === 0
          ? `<div class="card" style="color:var(--text-muted);text-align:center;padding:28px;">${escapeHtml(t("brain_graph_empty"))}</div>`
          : `
            ${
              ml.length > 0
                ? `<div class="card">
                    <strong style="font-size:12.5px">${escapeHtml(t("brain_graph_mem_links"))} (${ml.length})</strong>
                    <div class="graph-list">
                      ${ml
                        .map(
                          (l) => `
                          <div class="graph-edge-row">
                            <div class="graph-edge-main">
                              <span class="graph-node">#${l.srcId} ${escapeHtml(l.srcSubject || "—")}</span>
                              <span class="tag accent">${escapeHtml(l.rel)}</span>
                              <span class="graph-node">#${l.dstId} ${escapeHtml(l.dstSubject || "—")}</span>
                            </div>
                            ${l.rationale ? `<div class="graph-evidence">${escapeHtml(l.rationale)}</div>` : ""}
                          </div>
                        `
                        )
                        .join("")}
                    </div>
                  </div>`
                : ""
            }
            ${
              ed.length > 0
                ? `<div class="card">
                    <strong style="font-size:12.5px">${escapeHtml(t("brain_graph_entity_edges"))} (${ed.length})</strong>
                    <div class="graph-list">
                      ${ed
                        .map(
                          (e) => `
                          <div class="graph-edge-row">
                            <div class="graph-edge-main">
                              <span class="graph-node">${escapeHtml(e.src)}</span>
                              <span class="tag">${escapeHtml(e.rel)}</span>
                              <span class="graph-node">${escapeHtml(e.dst)}</span>
                            </div>
                            ${e.evidence ? `<div class="graph-evidence">${escapeHtml(e.evidence)}</div>` : ""}
                          </div>
                        `
                        )
                        .join("")}
                    </div>
                  </div>`
                : ""
            }
          `
      }
    `;
  } else if (activeTab === "proactive") {
    bodyHtml = `
      <div class="card">
        <div class="row between">
          <strong style="font-size:13px">${escapeHtml(t("brain_questions_title"))} (${s.brainQuestions.length})</strong>
          <button class="btn primary sm" id="brain-proactive-run">${escapeHtml(t("brain_proactive_run"))}</button>
        </div>
        ${
          s.brainQuestions.length === 0
            ? `<div style="color:var(--text-muted);font-size:12.5px;padding:8px 0">${escapeHtml(t("brain_questions_empty"))}</div>`
            : s.brainQuestions
                .map(
                  (q) => `
                  <div class="proactive-item">
                    <div class="row between">
                      <div class="row wrap">
                        <span class="tag accent">${escapeHtml(q.category)}</span>
                        <strong>${escapeHtml(q.question)}</strong>
                      </div>
                      <button class="btn sm ghost-danger" data-q-dismiss="${q.id}">${escapeHtml(t("brain_dismiss_btn"))}</button>
                    </div>
                    ${q.context ? `<div class="graph-evidence">${escapeHtml(q.context)}</div>` : ""}
                    ${
                      q.suggestedOptions?.length
                        ? `<div class="row wrap" style="gap:6px">
                            ${q.suggestedOptions
                              .map(
                                (opt) => `<button class="btn sm soft-accent" data-q-opt="${q.id}" data-q-opt-val="${escapeHtml(opt)}">${escapeHtml(opt)}</button>`
                              )
                              .join("")}
                          </div>`
                        : ""
                    }
                    <div class="row">
                      <input class="input" id="q-answer-${q.id}" placeholder="${escapeHtml(t("brain_answer_ph"))}" />
                      <button class="btn sm primary" data-q-answer="${q.id}">${escapeHtml(t("brain_answer_btn"))}</button>
                    </div>
                  </div>
                `
                )
                .join("")
        }
      </div>
      <div class="card">
        <strong style="font-size:13px">${escapeHtml(t("brain_proposals_title"))} (${s.brainProposals.length})</strong>
        ${
          s.brainProposals.length === 0
            ? `<div style="color:var(--text-muted);font-size:12.5px;padding:8px 0">${escapeHtml(t("brain_proposals_empty"))}</div>`
            : s.brainProposals
                .map(
                  (p) => `
                  <div class="proactive-item">
                    <div class="row between">
                      <div class="row wrap">
                        <span class="tag ok">${escapeHtml(p.category)}</span>
                        <strong>${escapeHtml(p.title)}</strong>
                        <span class="tag">P${p.priority}</span>
                      </div>
                      <button class="btn sm ghost-danger" data-p-dismiss="${p.id}">${escapeHtml(t("brain_dismiss_btn"))}</button>
                    </div>
                    <div style="font-size:13px;color:var(--text-muted)">${escapeHtml(p.summary)}</div>
                    ${p.rationale ? `<div class="graph-evidence">${escapeHtml(p.rationale)}</div>` : ""}
                    <div class="row">
                      <button class="btn sm primary" data-p-launch="${p.id}">${escapeHtml(t("brain_proposal_launch"))}</button>
                    </div>
                  </div>
                `
                )
                .join("")
        }
      </div>
    `;
  } else {
    const filterPillsHtml = `
      <div class="brain-filters">
        <button class="brain-filter-pill ${activeKind === "all" ? "active" : ""}" data-brain-kind="all">
          ${escapeHtml(t("brain_filter_all", { count: st ? st.active : s.brainMemories.length }))}
        </button>
        ${sortedKinds
          .map(
            ([kind, count]) => `
            <button class="brain-filter-pill ${activeKind === kind ? "active" : ""}" data-brain-kind="${escapeHtml(kind)}">
              ${escapeHtml(translateKind(kind))} (${count})
            </button>
          `
          )
          .join("")}
      </div>
    `;

    bodyHtml = `
      ${filterPillsHtml}
      <div class="card">
        <div class="row">
          <input class="input" id="brain-search" placeholder="${escapeHtml(t("brain_search_placeholder"))}" value="${escapeHtml(s.brainQuery)}" />
          <button class="btn" id="brain-search-btn">${PANEL_ICONS.search}<span>${escapeHtml(t("brain_search_btn"))}</span></button>
        </div>
        <div class="row wrap">
          <select class="pill-select" id="brain-new-kind">
            ${newKindOptions
              .map(
                (k) => `<option value="${escapeHtml(k)}" ${newKindDefault === k ? "selected" : ""}>${escapeHtml(translateKind(k))}</option>`
              )
              .join("")}
          </select>
          <input class="input" id="brain-new-subject" placeholder="${escapeHtml(t("brain_new_subject"))}" style="max-width:190px" />
          <input class="input" id="brain-new-content" placeholder="${escapeHtml(t("brain_new_content"))}" />
          <button class="btn primary" id="brain-add-btn">${escapeHtml(t("brain_add_btn"))}</button>
        </div>
      </div>
      ${
        s.brainMemories.length === 0
          ? `<div class="card" style="color:var(--text-muted);text-align:center;padding:28px;">${escapeHtml(t("brain_empty"))}</div>`
          : s.brainMemories
              .map(
                (m) => `
                <div class="card">
                  <div class="row between">
                    <div class="row wrap">
                      <span class="tag accent">${escapeHtml(translateKind(m.kind))}</span>
                      <strong>${escapeHtml(m.subject || `#${m.id}`)}</strong>
                      ${m.eventDate ? `<span class="tag">${escapeHtml(m.eventDate)}</span>` : m.createdAt ? `<span class="tag">${escapeHtml(m.createdAt.slice(0, 10))}</span>` : ""}
                      ${m.source ? `<span class="tag">${escapeHtml(m.source)}</span>` : ""}
                    </div>
                    <button class="btn sm ghost-danger" data-brain-del="${m.id}">${escapeHtml(t("brain_forget_btn"))}</button>
                  </div>
                  <div style="font-size:13px;color:var(--text-muted);white-space:pre-wrap;">${escapeHtml(m.content)}</div>
                </div>
              `
              )
              .join("")
      }
    `;
  }

  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          ${renderPanelHeading(
            PANEL_ICONS.brain,
            t("view_brain"),
            st
              ? t("brain_stats", {
                  active: st.active,
                  archived: st.archived,
                  edges: relCount,
                })
              : t("loading")
          )}
          <div class="row">
            <button class="btn" id="brain-export">${escapeHtml(t("brain_export"))}</button>
            <button class="btn" id="brain-forget-topic">${escapeHtml(t("brain_forget_topic"))}</button>
          </div>
        </div>
        ${tabsHtml}
        ${bodyHtml}
      </div>
    </div>
  `;
}

export function renderCronsPanel(s: PanelsState): string {
  const activeCount = s.crons.filter((c) => c.enabled).length;
  return `
    <div class="panel-scroll">
      <div class="panel-inner wide">
        <div class="panel-header">
          ${renderPanelHeading(
            PANEL_ICONS.crons,
            t("view_crons"),
            t("crons_sub", { active: activeCount, total: s.crons.length })
          )}
          <div class="row">
            <button class="btn primary" id="cron-new-btn">${escapeHtml(t("crons_new_btn"))}</button>
            <button class="btn" id="crons-refresh">${escapeHtml(t("refresh"))}</button>
          </div>
        </div>
        <div class="card">
          ${
            s.crons.length === 0
              ? `<div style="color:var(--text-muted);text-align:center;padding:24px;">${escapeHtml(t("crons_empty"))}</div>`
              : `<div class="table-wrap">
                  <table class="table">
                    <thead>
                      <tr>
                        <th>${escapeHtml(t("crons_col_name"))}</th>
                        <th>${escapeHtml(t("crons_col_schedule"))}</th>
                        <th>${escapeHtml(t("crons_col_status"))}</th>
                        <th style="text-align:right">${escapeHtml(t("crons_col_actions"))}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${s.crons
                        .map(
                          (c) => `
                          <tr>
                            <td>
                              <div class="row" style="gap:6px">
                                <strong>${escapeHtml(c.name)}</strong>
                                ${c.script ? `<span class="tag" title="${escapeHtml(c.script)}" style="display:inline-flex;align-items:center;gap:4px">${PANEL_ICONS.terminal}<span>${escapeHtml(c.script)}</span></span>` : ""}
                              </div>
                              <div class="cron-desc">${escapeHtml(c.description || t("crons_no_desc"))}</div>
                            </td>
                            <td style="white-space:nowrap"><span class="tag">${escapeHtml(c.schedule)}</span></td>
                            <td style="white-space:nowrap"><span class="tag ${c.enabled ? "ok" : ""}">${escapeHtml(c.enabled ? t("crons_status_active") : t("crons_status_paused"))}</span></td>
                            <td>
                              <div class="cron-actions">
                                <button class="btn sm cron-btn-toggle" data-cron-toggle="${escapeHtml(c.id)}" data-cron-enabled="${c.enabled ? "0" : "1"}">${escapeHtml(c.enabled ? t("crons_btn_pause") : t("crons_btn_enable"))}</button>
                                <button class="btn sm cron-btn-edit" data-cron-edit="${escapeHtml(c.id)}">${escapeHtml(t("edit"))}</button>
                                <button class="btn sm soft-accent cron-btn-run" data-cron-run="${escapeHtml(c.id)}">${escapeHtml(t("crons_btn_run"))}</button>
                                <button class="btn sm ghost-danger cron-btn-del" data-cron-del="${escapeHtml(c.id)}">${escapeHtml(t("delete_short"))}</button>
                              </div>
                            </td>
                          </tr>
                        `
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>`
          }
        </div>
      </div>
    </div>
  `;
}

function sentinelLevelClass(level: string): string {
  const norm = String(level || "").trim().toLowerCase();
  if (norm === "read") return "lvl-read";
  if (norm === "write") return "lvl-write";
  return "lvl-external";
}

function sentinelLevelLabel(level: string): string {
  const norm = String(level || "").trim().toLowerCase();
  if (norm === "read") return t("sentinel_level_read");
  if (norm === "write") return t("sentinel_level_write");
  if (norm === "external") return t("sentinel_level_external");
  return level;
}

function sentinelPolicyClass(policy: string): string {
  const norm = String(policy || "").trim().toLowerCase();
  if (norm === "auto") return "auto policy-auto";
  if (norm === "deny") return "deny policy-deny";
  return "ask policy-ask";
}

function sentinelDecisionLabel(decision: string): string {
  const norm = String(decision || "").trim().toLowerCase();
  if (norm === "allowed") return t("sentinel_decision_allowed");
  if (norm === "denied") return t("sentinel_decision_denied");
  if (norm === "asked") return t("sentinel_decision_asked");
  return decision;
}

export function renderSentinelPanel(s: PanelsState): string {
  return `
    <div class="panel-scroll">
      <div class="panel-inner wide">
        <div class="panel-header">
          ${renderPanelHeading(
            PANEL_ICONS.sentinel,
            t("view_sentinel"),
            t("sentinel_sub", { count: s.sentinelRules.length })
          )}
          <button class="btn" id="sentinel-refresh">${escapeHtml(t("refresh"))}</button>
        </div>
        <div class="card">
          <strong style="font-size:12.5px">${escapeHtml(t("sentinel_rules_title"))}</strong>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>${escapeHtml(t("sentinel_col_pattern"))}</th>
                  <th>${escapeHtml(t("sentinel_col_level"))}</th>
                  <th>${escapeHtml(t("sentinel_col_policy"))}</th>
                </tr>
              </thead>
              <tbody>
                ${s.sentinelRules
                  .map((r) => {
                    const lvlCls = sentinelLevelClass(r.accessLevel);
                    const polNorm = String(r.policy || "ask").trim().toLowerCase();
                    const polCls = sentinelPolicyClass(polNorm);
                    return `
                      <tr>
                        <td><span style="font-family:var(--mono)">${escapeHtml(r.toolPattern)}</span></td>
                        <td><span class="tag ${lvlCls}">${escapeHtml(sentinelLevelLabel(r.accessLevel))}</span></td>
                        <td>
                          <select
                            class="sentinel-select ${polCls}"
                            data-sentinel-policy="${escapeHtml(polNorm)}"
                            data-sentinel-pattern="${escapeHtml(r.toolPattern)}"
                            data-sentinel-level="${escapeHtml(r.accessLevel)}"
                            data-sentinel-note="${escapeHtml(r.note)}"
                          >
                            <option value="auto" ${polNorm === "auto" ? "selected" : ""}>${escapeHtml(t("sentinel_policy_auto"))}</option>
                            <option value="ask" ${polNorm === "ask" ? "selected" : ""}>${escapeHtml(t("sentinel_policy_ask"))}</option>
                            <option value="deny" ${polNorm === "deny" ? "selected" : ""}>${escapeHtml(t("sentinel_policy_deny"))}</option>
                          </select>
                        </td>
                      </tr>
                    `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <strong style="font-size:12.5px">${escapeHtml(t("sentinel_audit_title"))}</strong>
          ${
            s.sentinelAudit.length === 0
              ? `<div style="color:var(--text-dim);font-size:12.5px">${escapeHtml(t("sentinel_audit_empty"))}</div>`
              : `<div class="table-wrap">
                  <table class="table">
                    <thead>
                      <tr>
                        <th>${escapeHtml(t("sentinel_col_tool"))}</th>
                        <th>${escapeHtml(t("sentinel_col_decision"))}</th>
                        <th>${escapeHtml(t("sentinel_col_source"))}</th>
                        <th>${escapeHtml(t("sentinel_col_summary"))}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${s.sentinelAudit
                        .slice(0, 40)
                        .map(
                          (a) => `
                          <tr>
                            <td style="font-family:var(--mono)">${escapeHtml(a.tool)}</td>
                            <td><span class="tag ${a.decision === "denied" ? "err" : a.decision === "allowed" ? "ok" : "warn"}">${escapeHtml(sentinelDecisionLabel(a.decision))}</span></td>
                            <td>${escapeHtml(a.source)}</td>
                            <td style="color:var(--text-muted)">${escapeHtml(a.summary)}</td>
                          </tr>
                        `
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>`
          }
        </div>
      </div>
    </div>
  `;
}

export function renderMediaPanel(s: PanelsState): string {
  const st = s.mediaStatus;
  const statusText = s.mediaResultMessage
    ? translateMediaResult(s.mediaResultMessage)
    : st?.detail
      ? translateMediaDetail(st.detail)
      : "";

  return `
    <div class="panel-scroll">
      <div class="panel-inner">
        <div class="panel-header">
          ${renderPanelHeading(PANEL_ICONS.media, t("view_media"), t("media_sub"))}
          ${st?.glimmerPaused ? `<button class="btn primary" id="media-restore-llm">${escapeHtml(t("media_resume_glimmer", { sec: st.graceSecondsRemaining }))}</button>` : ""}
        </div>
        <div class="card">
          <div class="row between wrap">
            <div class="row">
              <button class="btn sm ${s.mediaTier === "fast" ? "primary" : ""}" data-media-tier="fast">${escapeHtml(t("media_tier_fast"))}</button>
              <button class="btn sm ${s.mediaTier === "ultra" ? "primary" : ""}" data-media-tier="ultra">${escapeHtml(t("media_tier_ultra"))}</button>
            </div>
            <div class="row">
              <button class="btn sm ${s.mediaMode === "generate" ? "primary" : ""}" data-media-mode="generate">${escapeHtml(t("media_mode_create"))}</button>
              <button class="btn sm ${s.mediaMode === "edit" ? "primary" : ""}" data-media-mode="edit">${escapeHtml(t("media_mode_edit"))}</button>
            </div>
          </div>
          <textarea class="textarea-field" id="media-prompt" rows="3" placeholder="${escapeHtml(t("media_prompt_placeholder"))}">${escapeHtml(s.mediaPrompt)}</textarea>
          ${
            s.mediaMode === "edit"
              ? `<div class="row">
                  <button class="btn sm" id="media-pick-input">${escapeHtml(t("media_pick_source"))}</button>
                  <input type="file" id="media-input-file" style="display:none" accept="image/*" />
                  <span style="font-size:12px;color:var(--text-muted)">${escapeHtml(s.mediaInputName || t("media_no_source"))}</span>
                </div>`
              : ""
          }
          <div class="row between">
            <span style="font-size:12px;color:var(--text-dim)">${escapeHtml(statusText)}</span>
            <button class="btn primary" id="media-generate-btn" ${s.mediaBusy ? "disabled" : ""}>${s.mediaBusy ? `<span class="spinner"></span> ${escapeHtml(t("media_generating"))}` : escapeHtml(t("media_generate_btn"))}</button>
          </div>
        </div>
        ${
          s.mediaResultB64
            ? `<div class="card">
                <img class="media-preview" src="data:image/png;base64,${s.mediaResultB64}" alt="${escapeHtml(t("media_generated_local"))}" />
                <div class="row between">
                  <span style="font-size:12px;color:var(--text-muted)">${escapeHtml(t("media_generated_local"))}</span>
                  <button class="btn sm primary" id="media-save-btn">${escapeHtml(t("media_save_downloads"))}</button>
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
          ${renderPanelHeading(
            PANEL_ICONS.browser,
            t("view_browser"),
            st?.running ? st.title || st.url : t("browser_stopped")
          )}
          <div class="row">
            <button class="btn sm" id="browser-refresh">${escapeHtml(t("browser_snapshot"))}</button>
            <button class="btn sm" id="browser-toggle-pause">${escapeHtml(st?.pausedForUser ? t("browser_resume_agent") : t("browser_pause_user"))}</button>
            <button class="btn sm ghost-danger" id="browser-close">${escapeHtml(t("close"))}</button>
          </div>
        </div>
        <div class="card">
          <div class="row">
            <input class="input" id="browser-url-input" placeholder="https://example.com" value="${escapeHtml(s.browserUrlInput || st?.url || "")}" />
            <button class="btn primary" id="browser-go">${escapeHtml(t("browser_go"))}</button>
          </div>
        </div>
        ${
          s.browserScreenshotB64
            ? `<div class="card"><img class="media-preview" src="data:image/png;base64,${s.browserScreenshotB64}" alt="Live Browser" /></div>`
            : `<div class="card" style="color:var(--text-dim);text-align:center;padding:42px;">${escapeHtml(t("browser_empty"))}</div>`
        }
      </div>
    </div>
  `;
}

export function renderInspector(s: PanelsState): string {
  const projectCard = s.activeProject
    ? `<div class="insp-card">
        <div class="insp-title">
          <span>${escapeHtml(t("insp_ws_files"))}</span>
          <span class="tag accent">${escapeHtml(s.activeProject.isGitRepo ? t("insp_git") : t("insp_folder"))}</span>
        </div>
        <div style="font-weight:600;font-size:12.5px">${escapeHtml(s.activeProject.name)}</div>
        <div style="font-family:var(--mono);font-size:10.5px;color:var(--text-muted);word-break:break-all">${escapeHtml(s.activeProject.path)}</div>
        <div class="row wrap">
          <button class="btn sm" id="insp-proj-finder">${escapeHtml(t("insp_finder"))}</button>
          <button class="btn sm" id="insp-proj-refresh">${escapeHtml(t("refresh"))}</button>
        </div>
        ${
          s.activeProjectFiles.length > 0
            ? `<div class="proj-files-list">
                ${s.activeProjectFiles
                  .slice(0, 30)
                  .map(
                    (f) => `<div class="proj-file-row">
                      <span class="proj-file-ico" style="display:inline-flex;align-items:center">${f.isDir ? PANEL_ICONS.folder : PANEL_ICONS.file}</span>
                      <span class="proj-file-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
                      ${!f.isDir ? `<span class="proj-file-sz">${escapeHtml(formatBytes(f.sizeBytes))}</span>` : ""}
                    </div>`
                  )
                  .join("")}
              </div>`
            : `<div style="font-size:11.5px;color:var(--text-dim)">${escapeHtml(t("insp_empty_folder"))}</div>`
        }
      </div>`
    : "";

  const artifactsCard =
    s.artifacts.length > 0
      ? `<div class="insp-card">
          <div class="insp-title">
            <span>${escapeHtml(t("insp_generated_files"))}</span>
            <span class="badge subtle">${s.artifacts.length}</span>
          </div>
          ${s.artifacts
            .slice(0, 10)
            .map(
              (a) => `<div class="row between" style="font-size:11.5px">
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</span>
                <button class="btn sm" data-dl-artifact="${escapeHtml(a.name)}" title="${escapeHtml(formatBytes(a.sizeBytes))}">${PANEL_ICONS.download}</button>
              </div>`
            )
            .join("")}
        </div>`
      : "";

  if (!projectCard && !artifactsCard) {
    return `<div style="font-size:12px;color:var(--text-dim);padding:12px 6px;line-height:1.45">${escapeHtml(t("insp_empty_hint"))}</div>`;
  }

  return `${projectCard}${artifactsCard}`;
}
