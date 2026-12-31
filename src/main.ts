import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "./styles.css";
import {
  apiGetBinaryBase64,
  apiRequest,
  bindSessionProject,
  closeWorkspace,
  createCron,
  createProject,
  createSession,
  deleteSession,
  fetchDeckFull,
  fetchSessionMessages,
  listProjectFiles,
  listProjects,
  listSessions,
  onRunEvent,
  openExistingFolder,
  resetPowerPolicy,
  respondApproval,
  saveBase64File,
  saveDeckConfig,
  savePowerPolicy,
  setDiscordBattery,
  setEcoMode,
  setLaunchAtLogin,
  setPowerMode,
  setProjectsRoot,
  startChatRun,
  steerChatRun,
  stopChatRun,
  updateCron,
  type ApprovalDTO,
  type ArtifactDTO,
  type AvailableFolderDTO,
  type BrainMemoryDTO,
  type BrainStatsDTO,
  type CronJobDTO,
  type DeckFullStateDTO,
  type DeckSnapshot,
  type LiveBrowserStatusDTO,
  type MediaGenerateResponse,
  type MediaStatusDTO,
  type MessageDTO,
  type NotificationDTO,
  type ProjectDTO,
  type ProjectFileEntry,
  type RunEventPayload,
  type SentinelAuditDTO,
  type SentinelRuleDTO,
  type SessionDTO,
} from "./api";
import { getLang, setLang, t, translateBackendToast, translateMediaResult, type Lang } from "./i18n";
import { escapeHtml, formatTimer } from "./markdown";
import { renderChatView, type ChatViewState, type ComposerDropdown } from "./views/chat";
import { initDeckPopover, pushHistory, type TelemetryHistory } from "./views/deck_popover";
import { renderDeckEnergyPanel, renderSettingsPanel } from "./views/deck_settings";
import {
  createInitialPanelsState,
  renderBrainPanel,
  renderBrowserPanel,
  renderCronsPanel,
  renderInboxPanel,
  renderInspector,
  renderMediaPanel,
  renderSentinelPanel,
  type PanelsState,
} from "./views/panels";

type ViewName =
  | "chat"
  | "inbox"
  | "brain"
  | "crons"
  | "sentinel"
  | "media"
  | "browser"
  | "deck"
  | "settings";

const ICONS = {
  chat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  inbox: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  brain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 7l3 3M17 7l-3 3M7 17l3-3M17 17l-3-3"/></svg>`,
  crons: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`,
  sentinel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
  media: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>`,
  browser: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  deck: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.63.16 1.15.61 1.38 1.22H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  folder: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
  playground: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><circle cx="8" cy="8" r="5.5"/><path d="M2.5 8h11M8 2.5a8.5 8.5 0 0 1 0 11M8 2.5a8.5 8.5 0 0 0 0 11"/></svg>`,
  plus: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  close: `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><line x1="4" y1="4" x2="12" y2="12"/><line x1="12" y1="4" x2="4" y2="12"/></svg>`,
  more: `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.2"/><circle cx="8" cy="8" r="1.2"/><circle cx="12.5" cy="8" r="1.2"/></svg>`,
  chevronDown: `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>`,
  chevronRight: `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l4 4-4 4"/></svg>`,
  sidebarLeft: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>`,
  sidebarRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>`,
  sun: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="6.34" y1="17.66" x2="4.93" y2="19.07"/><line x1="19.07" y1="4.93" x2="17.66" y2="6.34"/></svg>`,
  moon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
};

function startMainApp() {
  const history: TelemetryHistory = { cpu: [], gpu: [], ram: [], decode: [], watts: [] };

  const state = {
    view: "chat" as ViewName,
    showLeft: true,
    showRight: false,
    userClosedRight: false,
    theme: (localStorage.getItem("mox_theme") || "dark") as "dark" | "light",
    accent: localStorage.getItem("mox_accent") || "cobalt",
    paletteOpen: false,
    paletteQuery: "",
    qrModalOpen: false,
    qrData: null as {
      svg: string;
      code: string;
      base_url: string;
      fallbacks: string[];
      expires_in: number;
      host_name: string;
    } | null,

    // Unified Workspace Open/Create Modal
    wsModalOpen: false,
    wsModalNewName: "",
    wsModalFilter: "",
    wsMenuOpenId: null as string | null,

    // Routine Create/Edit Modal
    cronModalOpen: false,
    cronEditingId: null as string | null,
    cronFormName: "",
    cronFormSchedule: "",
    cronFormDesc: "",
    cronFormScript: "",
    cronFormPrompt: "",
    cronFormEnabled: true,

    toast: null as { text: string; err: boolean } | null,

    // Antigravity Workspace + Playground state
    projectsRoot: "",
    projects: [] as ProjectDTO[], // ONLY open workspaces
    availableFolders: [] as AvailableFolderDTO[], // unopened folders in Projets-IA
    sessionProjects: {} as Record<string, string>,
    expandedProjects: new Set<string>(),
    sidebarSearch: "",
    playgroundExpanded: true,
    draftWorkspaceId: null as string | null, // active context when activeSession === null

    deckFull: null as DeckFullStateDTO | null,

    sessions: [] as SessionDTO[],
    activeSession: null as SessionDTO | null,
    activeRunId: null as string | null,
    activeRunSessionId: null as string | null,
    lastRunEventAt: 0,
    resyncInFlight: false,
    lastResyncAt: 0,

    chat: {
      messages: [] as MessageDTO[],
      isStreaming: false as boolean,
      streamingStartedAt: null as number | null,
      commentary: "",
      pendingApproval: null as ApprovalDTO | null,
      reasoningEffort: localStorage.getItem("mox_effort") || "low",
      activeProfile: localStorage.getItem("mox_profile") || "default",
      draftText: "",
      steerText: "",
      attachedImageDataUrl: null as string | null,
      attachedFileName: null as string | null,
      hostName: "MacBook Pro",
      isOnline: false as boolean,
      activeWorkspace: null as ProjectDTO | null,
      workspaces: [] as ProjectDTO[],
      isNewDraft: true as boolean,
      openDropdown: null as ComposerDropdown,
      expandedThinking: new Set<string>(),
      expandedToolGroups: new Set<string>(),
      expandedTools: new Set<string>(),
    } satisfies ChatViewState,

    panels: createInitialPanelsState() satisfies PanelsState,
  };

  document.documentElement.dataset.theme = state.theme;
  document.documentElement.dataset.accent = state.accent;
  document.documentElement.lang = getLang();
  let toastTimer: number | null = null;

  function showToast(text: string, err = false) {
    state.toast = { text, err };
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      state.toast = null;
      renderToast();
    }, 2800);
    renderToast();
  }

  function renderToast() {
    const existing = document.getElementById("mox-toast");
    if (existing) existing.remove();
    if (!state.toast) return;
    const el = document.createElement("div");
    el.id = "mox-toast";
    el.className = `toast ${state.toast.err ? "err" : ""}`;
    el.textContent = state.toast.text;
    document.body.appendChild(el);
  }

  function scrollChatToBottom() {
    requestAnimationFrame(() => {
      const el = document.getElementById("chat-scroll");
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  function getActiveWorkspace(): ProjectDTO | null {
    if (state.activeSession) {
      const pid = state.sessionProjects[state.activeSession.id];
      return pid ? state.projects.find((p) => p.id === pid) ?? null : null;
    }
    if (state.draftWorkspaceId) {
      return state.projects.find((p) => p.id === state.draftWorkspaceId) ?? null;
    }
    return null;
  }

  function syncWorkspaceContext() {
    const ws = getActiveWorkspace();
    state.chat.activeWorkspace = ws;
    state.chat.workspaces = state.projects;
    state.chat.isNewDraft = !state.activeSession;
    state.panels.activeProject = ws;
    state.panels.allProjects = state.projects;
    state.panels.hasActiveSession = Boolean(state.activeSession);
  }

  function syncComposerDropdownDom() {
    document.querySelectorAll<HTMLElement>(".mox-dd").forEach((dd) => {
      const key = dd.dataset.dd as ComposerDropdown | undefined;
      const isOpen = Boolean(key && state.chat.openDropdown === key);
      dd.classList.toggle("open", isOpen);
      const btn = dd.querySelector<HTMLElement>("[data-dd-trigger]");
      if (btn) btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      const menu = dd.querySelector<HTMLElement>(".mox-dd-menu");
      if (menu) {
        menu.classList.toggle("open", isOpen);
        if (isOpen) menu.removeAttribute("hidden");
        else menu.setAttribute("hidden", "");
      }
    });
  }

  async function refreshActiveProjectFiles() {
    const ws = getActiveWorkspace();
    if (!ws) {
      state.panels.activeProjectFiles = [];
      return;
    }
    try {
      state.panels.activeProjectFiles = await listProjectFiles(ws.id);
    } catch {
      state.panels.activeProjectFiles = [];
    }
  }

  function buildDeckSettingsState() {
    return {
      deckFull: state.deckFull,
      history,
      projectsRoot: state.projectsRoot,
      theme: state.theme,
      accent: state.accent,
      reasoningEffort: state.chat.reasoningEffort,
      activeProfile: state.chat.activeProfile,
      qrData: state.qrData,
      sentinelCount: state.panels.sentinelRules.length,
      auditCount: state.panels.sentinelAudit.length,
      artifactCount: state.panels.artifacts.length,
      mediaReady: Boolean(state.panels.mediaStatus?.available),
    };
  }

  function renderSidebarConvList(): string {
    const q = state.sidebarSearch.trim().toLowerCase();
    const byProject = new Map<string, SessionDTO[]>();
    const freeSessions: SessionDTO[] = [];

    for (const s of state.sessions) {
      if (q && !s.title.toLowerCase().includes(q)) continue;
      const pid = state.sessionProjects[s.id];
      if (pid && state.projects.some((p) => p.id === pid)) {
        const list = byProject.get(pid) ?? [];
        list.push(s);
        byProject.set(pid, list);
      } else {
        freeSessions.push(s);
      }
    }

    const sessionRow = (s: SessionDTO) => {
      const isAct = state.activeSession?.id === s.id && state.view === "chat";
      const isRun = state.activeRunSessionId === s.id && state.chat.isStreaming;
      return `
        <div class="session-row ${isAct ? "active" : ""}" data-select-session="${escapeHtml(s.id)}">
          ${isRun ? `<span class="run-dot"></span>` : ""}
          <span class="session-title">${escapeHtml(s.title)}</span>
          <button class="session-del" data-del-session="${escapeHtml(s.id)}" title="${escapeHtml(t("session_delete_title"))}">${ICONS.close}</button>
        </div>
      `;
    };

    const workspacesHtml = state.projects
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (byProject.get(p.id)?.length ?? 0) > 0)
      .map((p) => {
        const pSessions = byProject.get(p.id) ?? [];
        const expanded =
          Boolean(q) ||
          state.expandedProjects.has(p.id) ||
          state.draftWorkspaceId === p.id ||
          pSessions.some((s) => s.id === state.activeSession?.id);
        const menuOpen = state.wsMenuOpenId === p.id;
        return `
          <div class="ws-group">
            <div class="ws-row ${!state.activeSession && state.draftWorkspaceId === p.id && state.view === "chat" ? "selected" : ""}" data-toggle-ws="${escapeHtml(p.id)}">
              <span class="proj-caret">${expanded ? ICONS.chevronDown : ICONS.chevronRight}</span>
              ${ICONS.folder}
              <span class="ws-name" title="${escapeHtml(p.path)}">${escapeHtml(p.name)}</span>
              <button class="ws-act" data-ws-new-chat="${escapeHtml(p.id)}" title="${escapeHtml(t("ws_new_chat_in", { name: p.name }))}">${ICONS.plus}</button>
              <button class="ws-act" data-ws-menu-btn="${escapeHtml(p.id)}" title="${escapeHtml(t("ws_actions"))}">${ICONS.more}</button>
            </div>
            ${
              menuOpen
                ? `<div class="ws-menu">
                    <button data-ws-finder="${escapeHtml(p.path)}">${escapeHtml(t("ws_open_in_finder"))}</button>
                    <button data-ws-close="${escapeHtml(p.id)}">${escapeHtml(t("ws_close"))}</button>
                  </div>`
                : ""
            }
            ${
              expanded
                ? `<div class="ws-children">
                    ${
                      pSessions.length > 0
                        ? pSessions.map(sessionRow).join("")
                        : `<div class="ws-empty">${escapeHtml(t("ws_empty_conversations"))}</div>`
                    }
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    return `
      <div class="ws-section-head">
        <span>${escapeHtml(t("workspaces_heading"))}</span>
        <button class="ws-head-btn" id="open-ws-modal-btn" title="${escapeHtml(t("ws_open_create_title"))}">${ICONS.plus}</button>
      </div>
      ${
        workspacesHtml ||
        `<button class="ws-placeholder-btn" id="open-ws-empty-btn">${escapeHtml(t("ws_open_folder_empty"))}</button>`
      }

      <div class="ws-section-head" style="margin-top:14px">
        <span id="toggle-playground-head" style="cursor:pointer;display:flex;align-items:center;gap:4px">
          <span class="proj-caret">${state.playgroundExpanded ? ICONS.chevronDown : ICONS.chevronRight}</span>
          <span>${escapeHtml(t("playground_heading"))}</span>
        </span>
        <button class="ws-head-btn" id="playground-new-btn" title="${escapeHtml(t("playground_new_title"))}">${ICONS.plus}</button>
      </div>
      ${
        state.playgroundExpanded || q
          ? freeSessions.length > 0
            ? `<div class="ws-playground-list">${freeSessions.map(sessionRow).join("")}</div>`
            : `<div class="ws-empty" style="padding:4px 8px">${escapeHtml(t("playground_empty_conversations"))}</div>`
          : ""
      }
    `;
  }

  function railBtn(view: ViewName, label: string, icon: string, badge?: string): string {
    return `<button class="rail-btn ${state.view === view ? "active" : ""}" data-nav="${view}" title="${escapeHtml(label)}">
      ${icon}
      ${badge ? `<span class="rail-badge">${escapeHtml(badge)}</span>` : ""}
    </button>`;
  }

  function renderActiveViewHtml(): string {
    switch (state.view) {
      case "chat":
        return renderChatView(state.chat);
      case "inbox":
        return renderInboxPanel(state.panels);
      case "brain":
        return renderBrainPanel(state.panels);
      case "crons":
        return renderCronsPanel(state.panels);
      case "sentinel":
        return renderSentinelPanel(state.panels);
      case "media":
        return renderMediaPanel(state.panels);
      case "browser":
        return renderBrowserPanel(state.panels);
      case "deck":
        return renderDeckEnergyPanel(buildDeckSettingsState());
      case "settings":
        return renderSettingsPanel(buildDeckSettingsState());
    }
  }

  function renderAppShell() {
    syncWorkspaceContext();
    const app = document.getElementById("app")!;
    const unread = state.panels.notifications.filter((n) => n.status === "unread").length;
    const ws = state.chat.activeWorkspace;

    const titleMap: Record<ViewName, string> = {
      chat: state.activeSession ? state.activeSession.title : t("view_new_chat"),
      inbox: t("view_inbox"),
      brain: t("view_brain"),
      crons: t("view_crons"),
      sentinel: t("view_sentinel"),
      media: t("view_media"),
      browser: t("view_browser"),
      deck: t("view_deck"),
      settings: t("view_settings"),
    };

    const mainHtml = renderActiveViewHtml();

    const wsClasses = ["workspace"];
    if (!state.showLeft) wsClasses.push("no-left");
    if (!state.showRight) wsClasses.push("no-right");

    const breadcrumbHtml =
      state.view === "chat"
        ? ws
          ? `<button class="proj-badge" id="topbar-proj-badge" title="${escapeHtml(ws.path)}">${ICONS.folder}<span>${escapeHtml(ws.name)}</span></button><span class="bc-sep">/</span>`
          : `<span class="proj-badge free">${ICONS.playground}<span>${escapeHtml(t("chat_pg_badge"))}</span></span><span class="bc-sep">/</span>`
        : "";

    app.innerHTML = `
      <div class="shell">
        <header class="topbar" data-tauri-drag-region>
          <div class="topbar-left">
            <button class="icon-btn" id="toggle-left-btn" title="${escapeHtml(t("sidebar_toggle_title"))}">${ICONS.sidebarLeft}</button>
            <button class="icon-btn bordered" id="palette-btn" title="${escapeHtml(t("palette_btn_title"))}">
              <span>⌘K</span>
            </button>
          </div>
          <div class="topbar-center" data-tauri-drag-region>
            ${breadcrumbHtml}
            <span class="topbar-title">${escapeHtml(titleMap[state.view])}</span>
            ${
              state.chat.isStreaming
                ? `<span class="live-pill"><span class="spinner"></span><span>${escapeHtml(t("live_working"))}</span><span data-live-timer>${state.chat.streamingStartedAt ? formatTimer(state.chat.streamingStartedAt) : "0:00"}</span></span>`
                : ""
            }
          </div>
          <div class="topbar-right">
            <button class="icon-btn" id="theme-toggle-btn" title="${escapeHtml(t("theme_toggle_title"))}">${state.theme === "dark" ? ICONS.sun : ICONS.moon}</button>
            <button class="icon-btn" id="toggle-right-btn" title="${escapeHtml(t("inspector_toggle_title"))}">${ICONS.sidebarRight}</button>
          </div>
        </header>

        <div class="${wsClasses.join(" ")}">
          <nav class="activity-rail">
            <div class="rail-group">
              ${railBtn("chat", t("view_chat"), ICONS.chat)}
              ${railBtn("inbox", t("view_inbox"), ICONS.inbox, unread > 0 ? String(unread) : undefined)}
              ${railBtn("brain", t("view_brain"), ICONS.brain)}
              ${railBtn("crons", t("view_crons"), ICONS.crons)}
              ${railBtn("sentinel", t("view_sentinel"), ICONS.sentinel)}
              ${railBtn("media", t("view_media"), ICONS.media)}
              ${railBtn("browser", t("view_browser"), ICONS.browser)}
            </div>
            <div class="rail-group">
              ${railBtn("deck", t("view_deck"), ICONS.deck)}
              ${railBtn("settings", t("view_settings"), ICONS.settings)}
            </div>
          </nav>

          <aside class="sidebar">
            <div class="sidebar-top">
              <div class="brand">
                <span class="brand-dot ${state.chat.isOnline ? "online" : ""}"></span>
                <span>${escapeHtml(t("app_name"))}</span>
              </div>
              <button class="icon-btn bordered sm-sq" id="new-chat-btn" title="${escapeHtml(t("new_chat_title"))}">${ICONS.plus}</button>
            </div>
            <input class="sidebar-search" id="sidebar-search-input" placeholder="${escapeHtml(t("sidebar_search_placeholder"))}" value="${escapeHtml(state.sidebarSearch)}" />
            <div class="sessions-list" id="sidebar-conv-list">
              ${renderSidebarConvList()}
            </div>
          </aside>

          <main class="main-pane">${mainHtml}</main>

          <aside class="inspector">${renderInspector(state.panels)}</aside>
        </div>
      </div>
      ${state.paletteOpen ? renderPalette() : ""}
      ${state.qrModalOpen ? renderQRModal() : ""}
      ${state.wsModalOpen ? renderWorkspaceModal() : ""}
      ${state.cronModalOpen ? renderCronModal() : ""}
    `;

    bindEvents();
    bindSidebarListEvents();
    bindInspectorEvents();
    if (state.view === "chat") {
      const ta = document.getElementById("composer-input") as HTMLTextAreaElement | null;
      if (ta) autoResize(ta);
    }
  }

  function render() {
    renderAppShell();
  }

  function updateSidebarConvListOnly() {
    const el = document.getElementById("sidebar-conv-list");
    if (!el) return;
    el.innerHTML = renderSidebarConvList();
    bindSidebarListEvents();
  }

  function paletteCommands() {
    const base = [
      { id: "new-draft", label: t("cmd_new_draft"), hint: "⌘N", run: () => void startNewConversationDraft(state.draftWorkspaceId) },
      { id: "new-free", label: t("cmd_new_free"), hint: t("hint_free"), run: () => void startNewConversationDraft(null) },
      { id: "open-ws", label: t("cmd_open_ws"), hint: t("hint_folder"), run: openWorkspaceModal },
      { id: "go-chat", label: t("cmd_go_chat"), hint: t("hint_view"), run: () => switchView("chat") },
      { id: "go-inbox", label: t("cmd_go_inbox"), hint: t("hint_view"), run: () => switchView("inbox") },
      { id: "go-brain", label: t("cmd_go_brain"), hint: t("hint_view"), run: () => switchView("brain") },
      { id: "go-crons", label: t("cmd_go_crons"), hint: t("hint_view"), run: () => switchView("crons") },
      { id: "go-sentinel", label: t("cmd_go_sentinel"), hint: t("hint_view"), run: () => switchView("sentinel") },
      { id: "go-media", label: t("cmd_go_media"), hint: t("hint_view"), run: () => switchView("media") },
      { id: "go-browser", label: t("cmd_go_browser"), hint: t("hint_view"), run: () => switchView("browser") },
      { id: "go-deck", label: t("cmd_go_deck"), hint: t("hint_telemetry"), run: () => switchView("deck") },
      { id: "go-settings", label: t("cmd_go_settings"), hint: t("hint_settings"), run: () => switchView("settings") },
      { id: "pair-qr", label: t("cmd_pair_qr"), hint: t("hint_ios"), run: () => void openQRModal() },
      {
        id: "toggle-theme",
        label: state.theme === "dark" ? t("cmd_theme_light") : t("cmd_theme_dark"),
        hint: t("hint_theme"),
        run: toggleTheme,
      },
      { id: "toggle-left", label: t("cmd_toggle_left"), hint: "⌘B", run: () => { state.showLeft = !state.showLeft; render(); } },
      { id: "toggle-right", label: t("cmd_toggle_right"), hint: "⌘J", run: () => { state.showRight = !state.showRight; render(); } },
    ];
    const wsItems = state.projects.map((p) => ({
      id: `ws:${p.id}`,
      label: t("cmd_new_in_ws", { name: p.name }),
      hint: t("hint_workspace"),
      run: () => void startNewConversationDraft(p.id),
    }));
    const sessionItems = state.sessions.slice(0, 12).map((s) => ({
      id: `s:${s.id}`,
      label: t("cmd_open_session", { title: s.title }),
      hint: t("hint_open"),
      run: () => void selectSessionById(s.id),
    }));
    const q = state.paletteQuery.toLowerCase().trim();
    const all = [...base, ...wsItems, ...sessionItems];
    return q ? all.filter((c) => c.label.toLowerCase().includes(q)) : all;
  }

  function renderPalette(): string {
    const items = paletteCommands();
    return `
      <div class="palette-backdrop" id="palette-backdrop">
        <div class="palette-modal">
          <input class="palette-input" id="palette-input" placeholder="${escapeHtml(t("palette_placeholder"))}" value="${escapeHtml(state.paletteQuery)}" autofocus />
          <div class="palette-list">
            ${
              items.length === 0
                ? `<div style="padding:12px;color:var(--text-dim);font-size:12.5px">${escapeHtml(t("palette_empty"))}</div>`
                : items
                    .map(
                      (c, idx) => `<button class="palette-item ${idx === 0 ? "selected" : ""}" data-palette-idx="${idx}">
                        <span>${escapeHtml(c.label)}</span>
                        <span class="kbd">${escapeHtml(c.hint)}</span>
                      </button>`
                    )
                    .join("")
            }
          </div>
        </div>
      </div>
    `;
  }

  function renderQRModal(): string {
    const q = state.qrData;
    return `
      <div class="palette-backdrop" id="qr-backdrop">
        <div class="palette-modal" style="width:380px;padding:18px;display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center;">
          <div class="row between" style="width:100%">
            <strong>${escapeHtml(t("qr_modal_title"))}</strong>
            <button class="btn sm" id="qr-close-btn">${escapeHtml(t("close"))}</button>
          </div>
          ${
            q
              ? `<div style="background:#fff;padding:12px;border-radius:12px;line-height:0;">${q.svg}</div>
                 <div style="font-family:var(--mono);font-size:11.5px;color:var(--text-muted);word-break:break-all;">${escapeHtml(q.base_url)}</div>
                 ${q.fallbacks.length ? `<div style="font-family:var(--mono);font-size:10.5px;color:var(--text-dim);word-break:break-all;">${escapeHtml(q.fallbacks.join(" · "))}</div>` : ""}
                 <div style="font-size:11.5px;color:var(--text-dim)">${escapeHtml(t("qr_valid_for", { min: Math.round(q.expires_in / 60) }))}</div>
                 <div class="row">
                   <button class="btn sm" id="qr-regen-btn">${escapeHtml(t("qr_new_btn"))}</button>
                   <button class="btn sm danger" id="qr-revoke-btn">${escapeHtml(t("qr_revoke_btn"))}</button>
                 </div>`
              : `<div style="padding:28px;color:var(--text-muted)">${escapeHtml(t("qr_generating"))}</div>`
          }
        </div>
      </div>
    `;
  }

  function renderWorkspaceModal(): string {
    const fq = state.wsModalFilter.trim().toLowerCase();
    const folders = fq
      ? state.availableFolders.filter((f) => f.name.toLowerCase().includes(fq))
      : state.availableFolders;
    const rootLabel = state.projectsRoot || "~/Documents/Projets-IA";

    return `
      <div class="palette-backdrop" id="ws-modal-backdrop">
        <div class="palette-modal ws-modal">
          <div class="row between">
            <strong>${escapeHtml(t("ws_modal_title"))}</strong>
            <button class="btn sm" id="ws-modal-close">${escapeHtml(t("close"))}</button>
          </div>

          <div class="ws-modal-block">
            <div class="ws-modal-label">${escapeHtml(t("ws_modal_create_label"))} <span style="font-family:var(--mono)">${escapeHtml(rootLabel)}</span></div>
            <div class="row">
              <input class="input" id="ws-create-name" placeholder="${escapeHtml(t("ws_modal_name_placeholder"))}" value="${escapeHtml(state.wsModalNewName)}" autofocus />
              <button class="btn primary" id="ws-create-submit">${escapeHtml(t("ws_modal_create_submit"))}</button>
            </div>
          </div>

          <div class="ws-modal-block">
            <div class="row between">
              <span class="ws-modal-label">${escapeHtml(t("ws_modal_existing_label", { count: state.availableFolders.length }))}</span>
            </div>
            <input class="input" id="ws-folder-filter" placeholder="${escapeHtml(t("ws_modal_filter_placeholder"))}" value="${escapeHtml(state.wsModalFilter)}" />
            <div class="ws-folder-list" id="ws-folder-list">
              ${
                folders.length > 0
                  ? folders
                      .map(
                        (f) => `<button class="ws-folder-item" data-open-folder="${escapeHtml(f.path)}">
                          <span class="row" style="min-width:0;flex:1">${ICONS.folder}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(f.name)}</span></span>
                          <span class="kbd">${escapeHtml(f.isGitRepo ? t("insp_git") : t("ws_modal_files_short", { count: f.fileCount }))}</span>
                        </button>`
                      )
                      .join("")
                  : `<div style="padding:12px;color:var(--text-dim);font-size:12px">${escapeHtml(t("ws_modal_no_folder"))}</div>`
              }
            </div>
          </div>

          <div class="row between" style="padding-top:8px;border-top:1px solid var(--border)">
            <span class="metric-sub">${escapeHtml(t("ws_modal_browse_hint"))}</span>
            <button class="btn sm" id="ws-pick-mac-btn">${escapeHtml(t("ws_modal_browse_btn"))}</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderCronModal(): string {
    const isEdit = Boolean(state.cronEditingId);
    return `
      <div class="palette-backdrop" id="cron-modal-backdrop">
        <div class="palette-modal" id="cron-modal">
          <div class="row between">
            <strong>${escapeHtml(isEdit ? t("cron_modal_edit_title") : t("cron_modal_new_title"))}</strong>
            <button type="button" class="btn sm" id="cron-modal-close">${escapeHtml(t("close"))}</button>
          </div>
          <div class="modal-field">
            <label class="modal-label" for="cron-form-name">${escapeHtml(t("cron_field_name"))}</label>
            <input class="input" id="cron-form-name" placeholder="${escapeHtml(t("cron_field_name_placeholder"))}" value="${escapeHtml(state.cronFormName)}" autofocus />
          </div>
          <div class="modal-field">
            <label class="modal-label" for="cron-form-schedule">${escapeHtml(t("cron_field_schedule"))}</label>
            <input class="input" id="cron-form-schedule" placeholder="${escapeHtml(t("cron_field_schedule_placeholder"))}" value="${escapeHtml(state.cronFormSchedule)}" />
          </div>
          <div class="modal-field">
            <label class="modal-label" for="cron-form-desc">${escapeHtml(t("cron_field_desc"))}</label>
            <input class="input" id="cron-form-desc" placeholder="${escapeHtml(t("cron_field_desc_placeholder"))}" value="${escapeHtml(state.cronFormDesc)}" />
          </div>
          <div class="modal-field">
            <label class="modal-label" for="cron-form-script">${escapeHtml(t("cron_field_script"))}</label>
            <input class="input" id="cron-form-script" placeholder="${escapeHtml(t("cron_field_script_placeholder"))}" value="${escapeHtml(state.cronFormScript)}" />
          </div>
          <div class="modal-field">
            <label class="modal-label" for="cron-form-prompt">${escapeHtml(t("cron_field_prompt"))}</label>
            <textarea class="textarea-field" id="cron-form-prompt" rows="3" placeholder="${escapeHtml(t("cron_field_prompt_placeholder"))}">${escapeHtml(state.cronFormPrompt)}</textarea>
          </div>
          <label class="check-row">
            <input type="checkbox" id="cron-form-enabled" ${state.cronFormEnabled ? "checked" : ""} />
            <span>${escapeHtml(isEdit ? t("cron_field_enabled") : t("cron_field_enabled_create"))}</span>
          </label>
          <div class="row" style="justify-content:flex-end;margin-top:4px">
            <button type="button" class="btn sm" id="cron-form-cancel">${escapeHtml(t("cancel"))}</button>
            <button type="button" class="btn sm primary" id="cron-form-save">${escapeHtml(isEdit ? t("save") : t("create"))}</button>
          </div>
        </div>
      </div>
    `;
  }

  function openWorkspaceModal() {
    state.wsMenuOpenId = null;
    state.chat.openDropdown = null;
    state.wsModalOpen = true;
    state.wsModalNewName = "";
    state.wsModalFilter = "";
    void refreshProjects().then(() => render());
    render();
    document.getElementById("ws-create-name")?.focus();
  }

  function openCronModal(job?: CronJobDTO) {
    state.cronModalOpen = true;
    if (job) {
      state.cronEditingId = job.id;
      state.cronFormName = job.name;
      state.cronFormSchedule = job.schedule;
      state.cronFormDesc = job.description || "";
      state.cronFormScript = job.script || "";
      state.cronFormPrompt = job.prompt || "";
      state.cronFormEnabled = job.enabled;
    } else {
      state.cronEditingId = null;
      state.cronFormName = "";
      state.cronFormSchedule = "";
      state.cronFormDesc = "";
      state.cronFormScript = "";
      state.cronFormPrompt = "";
      state.cronFormEnabled = true;
    }
    render();
    document.getElementById("cron-form-name")?.focus();
  }

  async function openQRModal() {
    state.qrModalOpen = true;
    state.qrData = null;
    render();
    try {
      state.qrData = await invoke("get_pairing_qr");
    } catch (e: any) {
      showToast(String(e), true);
    }
    render();
  }

  function autoResize(ta: HTMLTextAreaElement) {
    ta.style.height = "auto";
    ta.style.height = `${Math.min(180, Math.max(24, ta.scrollHeight))}px`;
  }

  function toggleTheme() {
    state.theme = state.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = state.theme;
    localStorage.setItem("mox_theme", state.theme);
    void invoke("notify_theme_changed", { theme: state.theme });
    render();
  }

  function switchView(v: ViewName) {
    state.view = v;
    state.wsMenuOpenId = null;
    state.chat.openDropdown = null;
    render();
    if (v === "inbox") void refreshInbox();
    if (v === "brain") void refreshBrain();
    if (v === "crons") void refreshCrons();
    if (v === "sentinel") void refreshSentinel();
    if (v === "media") void refreshMedia();
    if (v === "browser") void refreshBrowser();
    if (v === "deck") void refreshDeckFull().then(() => render());
    if (v === "settings") {
      void Promise.all([refreshDeckFull(), refreshSentinel(), refreshMedia(), refreshArtifacts(), refreshProjects()]).then(() => render());
    }
  }

  // Exact Antigravity behavior: opens a clean draft view WITHOUT creating an empty Hermes session.
  async function startNewConversationDraft(workspaceId: string | null) {
    state.activeSession = null;
    state.draftWorkspaceId = workspaceId;
    if (workspaceId) {
      state.expandedProjects.add(workspaceId);
      if (!state.userClosedRight) state.showRight = true;
    }
    state.chat.messages = [];
    state.chat.pendingApproval = null;
    state.chat.commentary = "";
    state.chat.openDropdown = null;
    state.wsMenuOpenId = null;
    state.view = "chat";
    syncWorkspaceContext();
    await refreshActiveProjectFiles();
    render();
    document.getElementById("composer-input")?.focus();
  }

  async function selectSessionById(id: string) {
    const sess = state.sessions.find((s) => s.id === id);
    if (!sess) return;
    state.activeSession = sess;
    state.wsMenuOpenId = null;
    state.chat.openDropdown = null;
    state.view = "chat";
    state.chat.pendingApproval = null;
    state.chat.commentary = "";
    syncWorkspaceContext();
    if (getActiveWorkspace() && !state.userClosedRight) state.showRight = true;
    await refreshActiveProjectFiles();
    render();
    try {
      state.chat.messages = await fetchSessionMessages(sess.id, state.chat.activeProfile);
      render();
      scrollChatToBottom();
    } catch (e: any) {
      showToast(String(e), true);
    }
  }

  // Deferred session creation happens only on the first message sent!
  async function sendMessage(overrideText?: string) {
    if (state.chat.isStreaming) return;
    const text = (overrideText ?? state.chat.draftText).trim();
    const img = state.chat.attachedImageDataUrl;
    if (!text && !img) return;

    try {
      const targetWs = getActiveWorkspace();
      if (!state.activeSession) {
        const title = (text || t("chat_attached_image")).replace(/\s+/g, " ").slice(0, 52);
        const sysPrompt = targetWs
          ? `Workspace actif : « ${targetWs.name} ». Dossier de travail dédié : ${targetWs.path}. Place-toi dans ce dossier (cd "${targetWs.path}") pour toutes les commandes shell, créations, lectures ou modifications de fichiers de ce projet (sauf demande explicite contraire de l'utilisateur).`
          : undefined;
        const created = await createSession(title, state.chat.activeProfile, sysPrompt);
        if (targetWs) {
          await bindSessionProject(created.id, targetWs.id);
          state.sessionProjects[created.id] = targetWs.id;
          state.expandedProjects.add(targetWs.id);
        }
        state.sessions.unshift(created);
        state.activeSession = created;
      }

      const userMsg: MessageDTO = {
        id: `u_${Date.now()}`,
        role: "user",
        content: text || t("chat_analyze_image"),
        reasoning: "",
        toolCalls: [],
        hasImage: Boolean(img),
      };
      const assistantMsg: MessageDTO = {
        id: `a_${Date.now() + 1}`,
        role: "assistant",
        content: "",
        reasoning: "",
        toolCalls: [],
        hasImage: false,
      };

      state.chat.messages.push(userMsg, assistantMsg);
      state.chat.draftText = "";
      state.chat.attachedImageDataUrl = null;
      state.chat.attachedFileName = null;
      state.chat.openDropdown = null;
      state.chat.isStreaming = true;
      state.chat.streamingStartedAt = Date.now();
      state.chat.commentary = "";
      state.chat.pendingApproval = null;
      state.activeRunSessionId = state.activeSession.id;
      render();
      scrollChatToBottom();

      const runId = await startChatRun({
        sessionId: state.activeSession.id,
        input: text,
        imageDataUrl: img,
        reasoningEffort: state.chat.reasoningEffort,
        profile: state.chat.activeProfile,
        projectId: targetWs?.id ?? null,
      });
      state.activeRunId = runId;
    } catch (e: any) {
      state.chat.isStreaming = false;
      state.chat.streamingStartedAt = null;
      state.activeRunSessionId = null;
      showToast(String(e), true);
      render();
    }
  }

  async function stopActiveRun() {
    const rid = state.activeRunId;
    state.chat.isStreaming = false;
    state.chat.streamingStartedAt = null;
    state.chat.commentary = "";
    state.activeRunId = null;
    state.activeRunSessionId = null;
    render();
    if (rid) {
      try {
        await stopChatRun(rid, state.chat.activeProfile);
      } catch {
        // ignore
      }
    }
  }

  function handleRunEvent(runId: string, evt: RunEventPayload) {
    if (state.activeRunId && runId !== state.activeRunId) return;
    state.lastRunEventAt = Date.now();
    let last = state.chat.messages[state.chat.messages.length - 1];
    if (!last || last.role !== "assistant") {
      last = { id: `a_${Date.now()}`, role: "assistant", content: "", reasoning: "", toolCalls: [], hasImage: false };
      state.chat.messages.push(last);
    }

    let needsRender = true;
    switch (evt.kind) {
      case "message_delta":
        last.content += evt.delta;
        break;
      case "thinking_delta":
        last.reasoning += evt.delta;
        break;
      case "commentary":
        state.chat.commentary = evt.text;
        break;
      case "tool_started": {
        const existing = last.toolCalls.find((tc) => tc.id === evt.id && evt.id);
        if (existing) {
          if (evt.preview) existing.resultPreview = (existing.resultPreview + evt.preview).slice(0, 900);
          if (evt.args_preview) existing.argsPreview = evt.args_preview;
        } else {
          last.toolCalls.push({
            id: evt.id || `tc_${Date.now()}_${last.toolCalls.length}`,
            name: evt.name,
            argsPreview: evt.args_preview,
            resultPreview: evt.preview,
            status: "running",
          });
        }
        break;
      }
      case "tool_completed": {
        const tc = last.toolCalls.find((item) => (evt.id && item.id === evt.id) || item.name === evt.name);
        if (tc) {
          tc.status = "completed";
          if (evt.preview) tc.resultPreview = evt.preview;
        }
        break;
      }
      case "tool_failed": {
        const tc = last.toolCalls.find((item) => (evt.id && item.id === evt.id) || item.name === evt.name);
        if (tc) {
          tc.status = "failed";
          if (evt.preview) tc.resultPreview = evt.preview;
        }
        break;
      }
      case "approval_request":
        state.chat.pendingApproval = {
          runId: evt.run_id || runId,
          requestId: evt.request_id,
          command: evt.command,
          description: evt.description,
          choices: evt.choices,
        };
        break;
      case "approval_responded":
        state.chat.pendingApproval = null;
        break;
      case "run_completed": {
        const finishedSid = state.activeRunSessionId || state.activeSession?.id || evt.session_id || null;
        if (evt.final_response && !last.content.trim()) last.content = evt.final_response;
        state.chat.isStreaming = false;
        state.chat.streamingStartedAt = null;
        state.chat.commentary = "";
        state.activeRunId = null;
        state.activeRunSessionId = null;
        void refreshSessions();
        void refreshActiveProjectFiles();
        if (finishedSid && state.activeSession?.id === finishedSid) {
          void fetchSessionMessages(finishedSid, state.chat.activeProfile)
            .then((msgs) => {
              if (!state.chat.isStreaming && state.activeSession?.id === finishedSid && msgs.length > 0) {
                state.chat.messages = msgs;
                if (state.view === "chat") {
                  render();
                  scrollChatToBottom();
                }
              }
            })
            .catch(() => {});
        }
        break;
      }
      case "run_failed":
        state.chat.isStreaming = false;
        state.chat.streamingStartedAt = null;
        state.chat.commentary = "";
        state.activeRunId = null;
        state.activeRunSessionId = null;
        showToast(evt.message || t("err_run_failed"), true);
        break;
      case "run_cancelled":
        state.chat.isStreaming = false;
        state.chat.streamingStartedAt = null;
        state.chat.commentary = "";
        state.activeRunId = null;
        state.activeRunSessionId = null;
        break;
      default:
        needsRender = false;
    }

    if (needsRender && state.view === "chat") {
      render();
      scrollChatToBottom();
    }
  }

  async function refreshDeckFull() {
    try {
      const f = await fetchDeckFull();
      state.deckFull = f;
      state.panels.snapshot = f.snapshot;
      state.chat.isOnline = true;
      state.chat.hostName = f.snapshot.hostName || "MacBook Pro";
      pushHistory(history.cpu, f.snapshot.cpuPercent);
      pushHistory(history.gpu, f.snapshot.gpuPercent);
      pushHistory(history.ram, f.snapshot.ramUsedGB);
      pushHistory(history.decode, f.snapshot.decodeTokS ?? f.snapshot.decodeAvgTokS ?? 0);
      pushHistory(history.watts, f.power.systemLoadWatts);
    } catch {
      state.chat.isOnline = false;
    }
  }

  async function refreshProjects() {
    try {
      const res = await listProjects();
      state.projectsRoot = res.projectsRoot;
      state.projects = res.projects;
      state.availableFolders = res.availableFolders ?? [];
      state.sessionProjects = res.sessionProjects;
      syncWorkspaceContext();
    } catch {
      // ignore offline
    }
  }

  async function refreshSessions() {
    try {
      state.sessions = await listSessions(state.chat.activeProfile, 80);
    } catch {
      // ignore
    }
  }

  async function refreshInbox() {
    try {
      state.panels.notifications = await apiRequest<NotificationDTO[]>("GET", "/api/notifications?limit=60");
      render();
    } catch (e: any) {
      showToast(String(e), true);
    }
  }

  async function refreshArtifacts() {
    try {
      state.panels.artifacts = await apiRequest<ArtifactDTO[]>("GET", "/api/artifacts");
    } catch {
      // ignore
    }
  }

  async function refreshBrain() {
    try {
      const kindParam =
        state.panels.brainKind && state.panels.brainKind !== "all"
          ? `&kind=${encodeURIComponent(state.panels.brainKind)}`
          : "";
      const queryParam = state.panels.brainQuery
        ? `&q=${encodeURIComponent(state.panels.brainQuery)}`
        : "";
      const graphQ = state.panels.brainGraphQuery
        ? `?q=${encodeURIComponent(state.panels.brainGraphQuery)}&limit=80`
        : "?limit=80";
      const [stats, mems, graph, questions, proposals] = await Promise.all([
        apiRequest<BrainStatsDTO>("GET", "/api/brain/stats"),
        apiRequest<BrainMemoryDTO[]>(
          "GET",
          `/api/brain/memories?limit=100${kindParam}${queryParam}`
        ),
        apiRequest<any>("GET", `/api/brain/graph${graphQ}`),
        apiRequest<any[]>("GET", "/api/brain/questions?status=open"),
        apiRequest<any[]>("GET", "/api/brain/proposals?status=open"),
      ]);
      state.panels.brainStats = stats;
      state.panels.brainMemories = mems;
      state.panels.brainGraph = graph;
      state.panels.brainQuestions = questions;
      state.panels.brainProposals = proposals;
      render();
    } catch (e: any) {
      showToast(String(e), true);
    }
  }

  async function refreshCrons() {
    try {
      state.panels.crons = await apiRequest<CronJobDTO[]>("GET", "/api/crons");
      render();
    } catch (e: any) {
      showToast(String(e), true);
    }
  }

  async function refreshSentinel() {
    try {
      const [rules, audit] = await Promise.all([
        apiRequest<SentinelRuleDTO[]>("GET", "/api/sentinel/rules"),
        apiRequest<SentinelAuditDTO[]>("GET", "/api/sentinel/audit?limit=60"),
      ]);
      state.panels.sentinelRules = rules;
      state.panels.sentinelAudit = audit;
      if (state.view === "sentinel") render();
    } catch (e: any) {
      showToast(String(e), true);
    }
  }

  async function refreshMedia() {
    try {
      state.panels.mediaStatus = await apiRequest<MediaStatusDTO>("GET", "/api/media/status");
      if (state.view === "media") render();
    } catch (e: any) {
      showToast(String(e), true);
    }
  }

  async function refreshBrowser() {
    try {
      const st = await apiRequest<LiveBrowserStatusDTO>("GET", "/api/browser/status");
      state.panels.browserStatus = st;
      if (st.hasScreenshot) {
        state.panels.browserScreenshotB64 = await apiGetBinaryBase64("/api/browser/screenshot");
      }
      render();
    } catch (e: any) {
      showToast(String(e), true);
    }
  }

  function bindSidebarListEvents() {
    document.getElementById("open-ws-modal-btn")?.addEventListener("click", openWorkspaceModal);
    document.getElementById("open-ws-empty-btn")?.addEventListener("click", openWorkspaceModal);
    document.getElementById("playground-new-btn")?.addEventListener("click", () => void startNewConversationDraft(null));
    document.getElementById("toggle-playground-head")?.addEventListener("click", () => {
      state.playgroundExpanded = !state.playgroundExpanded;
      updateSidebarConvListOnly();
    });

    document.querySelectorAll<HTMLElement>("[data-toggle-ws]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest(".ws-act")) return;
        const id = el.dataset.toggleWs!;
        if (state.expandedProjects.has(id)) state.expandedProjects.delete(id);
        else state.expandedProjects.add(id);
        state.wsMenuOpenId = null;
        updateSidebarConvListOnly();
      });
    });

    document.querySelectorAll<HTMLElement>("[data-ws-new-chat]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        void startNewConversationDraft(el.dataset.wsNewChat!);
      });
    });

    document.querySelectorAll<HTMLElement>("[data-ws-menu-btn]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = el.dataset.wsMenuBtn!;
        state.wsMenuOpenId = state.wsMenuOpenId === id ? null : id;
        updateSidebarConvListOnly();
      });
    });

    document.querySelectorAll<HTMLElement>("[data-ws-finder]").forEach((el) => {
      el.addEventListener("click", () => {
        state.wsMenuOpenId = null;
        void invoke("open_in_finder", { path: el.dataset.wsFinder! });
        updateSidebarConvListOnly();
      });
    });

    document.querySelectorAll<HTMLElement>("[data-ws-close]").forEach((el) => {
      el.addEventListener("click", async () => {
        const id = el.dataset.wsClose!;
        state.wsMenuOpenId = null;
        try {
          await closeWorkspace(id);
          if (state.draftWorkspaceId === id) state.draftWorkspaceId = null;
          await refreshProjects();
          showToast(t("toast_ws_closed"));
          render();
        } catch (e: any) {
          showToast(String(e), true);
        }
      });
    });

    document.querySelectorAll<HTMLElement>("[data-select-session]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if ((e.target as HTMLElement).closest("[data-del-session]")) return;
        void selectSessionById(el.dataset.selectSession!);
      });
    });

    document.querySelectorAll<HTMLElement>("[data-del-session]").forEach((el) => {
      el.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = el.dataset.delSession!;
        try {
          await deleteSession(id, state.chat.activeProfile);
          state.sessions = state.sessions.filter((s) => s.id !== id);
          if (state.activeSession?.id === id) {
            state.activeSession = null;
            state.chat.messages = [];
            state.panels.activeProjectFiles = [];
          }
          render();
        } catch (err: any) {
          showToast(String(err), true);
        }
      });
    });
  }

  function bindEvents() {
    document.getElementById("toggle-left-btn")?.addEventListener("click", () => {
      state.showLeft = !state.showLeft;
      render();
    });
    document.getElementById("toggle-right-btn")?.addEventListener("click", () => {
      state.showRight = !state.showRight;
      state.userClosedRight = !state.showRight;
      render();
    });
    document.getElementById("theme-toggle-btn")?.addEventListener("click", toggleTheme);
    document.getElementById("palette-btn")?.addEventListener("click", () => {
      state.paletteOpen = true;
      state.paletteQuery = "";
      render();
      document.getElementById("palette-input")?.focus();
    });
    document.getElementById("new-chat-btn")?.addEventListener("click", () => {
      void startNewConversationDraft(getActiveWorkspace()?.id ?? null);
    });
    document.getElementById("topbar-proj-badge")?.addEventListener("click", () => {
      const ws = getActiveWorkspace();
      if (ws) void invoke("open_in_finder", { path: ws.path });
    });

    document.querySelectorAll<HTMLElement>("[data-nav]").forEach((el) => {
      el.addEventListener("click", () => switchView(el.dataset.nav as ViewName));
    });

    const searchInp = document.getElementById("sidebar-search-input") as HTMLInputElement | null;
    searchInp?.addEventListener("input", () => {
      state.sidebarSearch = searchInp.value;
      updateSidebarConvListOnly();
    });

    // Unified Workspace Modal
    const closeWsModal = () => {
      state.wsModalOpen = false;
      render();
    };
    document.getElementById("ws-modal-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeWsModal();
    });
    document.getElementById("ws-modal-close")?.addEventListener("click", closeWsModal);
    const wsNameInp = document.getElementById("ws-create-name") as HTMLInputElement | null;
    wsNameInp?.addEventListener("input", () => (state.wsModalNewName = wsNameInp.value));
    const submitCreateWs = async () => {
      const name = state.wsModalNewName.trim();
      if (!name) return showToast(t("toast_enter_project_name"), true);
      try {
        const res = await createProject(name);
        state.wsModalOpen = false;
        await refreshProjects();
        showToast(t("toast_ws_created", { name: res.project.name }));
        await startNewConversationDraft(res.project.id);
      } catch (e: any) {
        showToast(String(e), true);
      }
    };
    document.getElementById("ws-create-submit")?.addEventListener("click", () => void submitCreateWs());
    wsNameInp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") void submitCreateWs();
    });
    const bindOpenFolderButtons = () => {
      document.querySelectorAll<HTMLElement>("[data-open-folder]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          try {
            const res = await openExistingFolder(btn.dataset.openFolder!);
            state.wsModalOpen = false;
            await refreshProjects();
            showToast(t("toast_ws_opened", { name: res.project.name }));
            await startNewConversationDraft(res.project.id);
          } catch (e: any) {
            showToast(String(e), true);
          }
        });
      });
    };
    bindOpenFolderButtons();
    const wsFilterInp = document.getElementById("ws-folder-filter") as HTMLInputElement | null;
    wsFilterInp?.addEventListener("input", () => {
      state.wsModalFilter = wsFilterInp.value;
      const listEl = document.getElementById("ws-folder-list");
      if (!listEl) return;
      const fq = state.wsModalFilter.trim().toLowerCase();
      const filtered = fq
        ? state.availableFolders.filter((f) => f.name.toLowerCase().includes(fq))
        : state.availableFolders;
      listEl.innerHTML =
        filtered.length > 0
          ? filtered
              .map(
                (f) => `<button class="ws-folder-item" data-open-folder="${escapeHtml(f.path)}">
                  <span class="row" style="min-width:0;flex:1">${ICONS.folder}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(f.name)}</span></span>
                  <span class="kbd">${escapeHtml(f.isGitRepo ? t("insp_git") : t("ws_modal_files_short", { count: f.fileCount }))}</span>
                </button>`
              )
              .join("")
          : `<div style="padding:12px;color:var(--text-dim);font-size:12px">${escapeHtml(t("ws_modal_no_folder"))}</div>`;
      bindOpenFolderButtons();
    });
    document.getElementById("ws-pick-mac-btn")?.addEventListener("click", async () => {
      try {
        const picked = await invoke<string | null>("pick_folder_dialog", {
          prompt: t("pick_folder_prompt"),
        });
        if (!picked) return;
        const res = await openExistingFolder(picked);
        state.wsModalOpen = false;
        await refreshProjects();
        showToast(t("toast_ws_opened", { name: res.project.name }));
        await startNewConversationDraft(res.project.id);
      } catch (e: any) {
        showToast(String(e), true);
      }
    });

    // Routine Create/Edit Modal (#cron-modal)
    const closeCronModal = () => {
      state.cronModalOpen = false;
      state.cronEditingId = null;
      render();
    };
    document.getElementById("cron-modal-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) closeCronModal();
    });
    document.getElementById("cron-modal-close")?.addEventListener("click", closeCronModal);
    document.getElementById("cron-form-cancel")?.addEventListener("click", closeCronModal);
    const cronNameInp = document.getElementById("cron-form-name") as HTMLInputElement | null;
    const cronSchedInp = document.getElementById("cron-form-schedule") as HTMLInputElement | null;
    const cronDescInp = document.getElementById("cron-form-desc") as HTMLInputElement | null;
    const cronScriptInp = document.getElementById("cron-form-script") as HTMLInputElement | null;
    const cronPromptInp = document.getElementById("cron-form-prompt") as HTMLTextAreaElement | null;
    const cronEnabledInp = document.getElementById("cron-form-enabled") as HTMLInputElement | null;
    cronNameInp?.addEventListener("input", () => (state.cronFormName = cronNameInp.value));
    cronSchedInp?.addEventListener("input", () => (state.cronFormSchedule = cronSchedInp.value));
    cronDescInp?.addEventListener("input", () => (state.cronFormDesc = cronDescInp.value));
    cronScriptInp?.addEventListener("input", () => (state.cronFormScript = cronScriptInp.value));
    cronPromptInp?.addEventListener("input", () => (state.cronFormPrompt = cronPromptInp.value));
    cronEnabledInp?.addEventListener("change", () => (state.cronFormEnabled = cronEnabledInp.checked));

    document.getElementById("cron-form-save")?.addEventListener("click", async () => {
      const name = (cronNameInp?.value ?? state.cronFormName).trim();
      const schedule = (cronSchedInp?.value ?? state.cronFormSchedule).trim();
      const description = (cronDescInp?.value ?? state.cronFormDesc).trim();
      const script = (cronScriptInp?.value ?? state.cronFormScript).trim();
      const prompt = (cronPromptInp?.value ?? state.cronFormPrompt).trim();
      const enabled = cronEnabledInp ? cronEnabledInp.checked : state.cronFormEnabled;

      if (!name || !schedule) {
        showToast(t("toast_cron_validation"), true);
        return;
      }
      if (!script && !prompt) {
        showToast(t("toast_cron_prompt_required"), true);
        return;
      }

      try {
        if (state.cronEditingId) {
          await updateCron(state.cronEditingId, {
            name,
            schedule,
            description,
            prompt,
            script,
            enabled,
          });
          state.cronModalOpen = false;
          state.cronEditingId = null;
          showToast(t("toast_cron_updated"));
        } else {
          await createCron({
            name,
            schedule,
            description,
            prompt,
            script,
            enabled,
          });
          state.cronModalOpen = false;
          state.cronEditingId = null;
          showToast(t("toast_cron_created"));
        }
        await refreshCrons();
      } catch (e: any) {
        showToast(String(e), true);
      }
    });

    // QR Modal
    document.getElementById("qr-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) { state.qrModalOpen = false; render(); }
    });
    document.getElementById("qr-close-btn")?.addEventListener("click", () => { state.qrModalOpen = false; render(); });
    document.getElementById("qr-regen-btn")?.addEventListener("click", () => void openQRModal());
    document.getElementById("qr-revoke-btn")?.addEventListener("click", async () => {
      try {
        const msg = await invoke<string>("revoke_companion_token");
        showToast(translateBackendToast(msg));
        void openQRModal();
      } catch (e: any) {
        showToast(String(e), true);
      }
    });

    // Palette
    document.getElementById("palette-backdrop")?.addEventListener("click", (e) => {
      if (e.target === e.currentTarget) { state.paletteOpen = false; render(); }
    });
    const pInput = document.getElementById("palette-input") as HTMLInputElement | null;
    if (pInput) {
      pInput.addEventListener("input", () => {
        state.paletteQuery = pInput.value;
        render();
        const next = document.getElementById("palette-input") as HTMLInputElement | null;
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
      pInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          const cmds = paletteCommands();
          if (cmds[0]) { state.paletteOpen = false; cmds[0].run(); }
        }
      });
    }
    document.querySelectorAll<HTMLElement>("[data-palette-idx]").forEach((el) => {
      el.addEventListener("click", () => {
        const cmds = paletteCommands();
        state.paletteOpen = false;
        cmds[Number(el.dataset.paletteIdx)]?.run();
      });
    });

    // Chat composer
    const composer = document.getElementById("composer-input") as HTMLTextAreaElement | null;
    if (composer) {
      composer.addEventListener("input", () => {
        state.chat.draftText = composer.value;
        autoResize(composer);
      });
      composer.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          void sendMessage();
        }
      });
    }
    document.getElementById("send-btn")?.addEventListener("click", () => void sendMessage());
    document.getElementById("stop-btn")?.addEventListener("click", () => void stopActiveRun());

    // Custom Composer Dropdowns (.mox-dd)
    document.querySelectorAll<HTMLElement>("[data-dd-trigger]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const key = btn.dataset.ddTrigger as ComposerDropdown;
        state.chat.openDropdown = state.chat.openDropdown === key ? null : key;
        syncComposerDropdownDom();
      });
    });

    document.querySelectorAll<HTMLElement>("[data-dd-effort]").forEach((item) => {
      item.addEventListener("click", (e) => {
        e.stopPropagation();
        const val = item.dataset.ddEffort || "low";
        state.chat.reasoningEffort = val;
        localStorage.setItem("mox_effort", val);
        state.chat.openDropdown = null;
        const ta = document.getElementById("composer-input") as HTMLTextAreaElement | null;
        const selStart = ta?.selectionStart ?? null;
        const selEnd = ta?.selectionEnd ?? null;
        const wasFocused = ta === document.activeElement;
        render();
        if (wasFocused) {
          const nextTa = document.getElementById("composer-input") as HTMLTextAreaElement | null;
          if (nextTa) {
            nextTa.focus();
            if (selStart !== null && selEnd !== null) nextTa.setSelectionRange(selStart, selEnd);
          }
        }
      });
    });

    document.querySelectorAll<HTMLElement>("[data-dd-profile]").forEach((item) => {
      item.addEventListener("click", async (e) => {
        e.stopPropagation();
        const val = item.dataset.ddProfile || "default";
        state.chat.activeProfile = val;
        localStorage.setItem("mox_profile", val);
        state.chat.openDropdown = null;
        state.activeSession = null;
        state.chat.messages = [];
        await refreshSessions();
        render();
        document.getElementById("composer-input")?.focus();
      });
    });

    document.querySelectorAll<HTMLElement>("[data-dd-workspace]").forEach((item) => {
      item.addEventListener("click", async (e) => {
        e.stopPropagation();
        const val = item.dataset.ddWorkspace ?? "";
        state.chat.openDropdown = null;
        if (val === "__new__") {
          syncComposerDropdownDom();
          openWorkspaceModal();
          return;
        }
        state.draftWorkspaceId = val || null;
        syncWorkspaceContext();
        await refreshActiveProjectFiles();
        render();
        document.getElementById("composer-input")?.focus();
      });
    });

    document.getElementById("composer-ws-open")?.addEventListener("click", () => {
      const ws = getActiveWorkspace();
      if (ws) void invoke("open_in_finder", { path: ws.path });
    });

    const steerInput = document.getElementById("steer-input") as HTMLInputElement | null;
    if (steerInput) {
      steerInput.addEventListener("input", () => (state.chat.steerText = steerInput.value));
      steerInput.addEventListener("keydown", async (e) => {
        if (e.key === "Enter" && steerInput.value.trim() && state.activeRunId) {
          const msg = steerInput.value.trim();
          state.chat.steerText = "";
          steerInput.value = "";
          await steerChatRun(state.activeRunId, msg, state.chat.activeProfile).catch((err) => showToast(String(err), true));
          showToast(t("toast_steer_sent"));
        }
      });
    }
    document.getElementById("steer-send-btn")?.addEventListener("click", async () => {
      if (!state.chat.steerText.trim() || !state.activeRunId) return;
      const msg = state.chat.steerText.trim();
      state.chat.steerText = "";
      render();
      await steerChatRun(state.activeRunId, msg, state.chat.activeProfile).catch((err) => showToast(String(err), true));
      showToast(t("toast_steer_sent"));
    });

    const fileInput = document.getElementById("attach-file-input") as HTMLInputElement | null;
    document.getElementById("attach-btn")?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result || "");
        if (file.type.startsWith("image/")) {
          state.chat.attachedImageDataUrl = dataUrl;
          state.chat.attachedFileName = file.name;
          render();
        } else {
          const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
          try {
            const uploaded = await apiRequest<ArtifactDTO>("POST", "/api/artifacts/upload", { filename: file.name, base64Data: b64 });
            const promptLine = getLang() === "en"
              ? `Analyze the file ${uploaded.name}`
              : `Analyse le fichier ${uploaded.name}`;
            state.chat.draftText = `${state.chat.draftText ? state.chat.draftText + "\n" : ""}${promptLine}`;
            showToast(t("toast_file_uploaded", { name: uploaded.name }));
            void refreshArtifacts();
            render();
          } catch (err: any) {
            showToast(String(err), true);
          }
        }
      };
      reader.readAsDataURL(file);
    });
    document.getElementById("clear-attachment-btn")?.addEventListener("click", () => {
      state.chat.attachedImageDataUrl = null;
      state.chat.attachedFileName = null;
      render();
    });

    document.querySelectorAll<HTMLElement>("[data-suggestion]").forEach((el) => {
      el.addEventListener("click", () => void sendMessage(el.dataset.suggestion!));
    });
    document.querySelectorAll<HTMLElement>("[data-toggle-think]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.toggleThink!;
        if (state.chat.expandedThinking.has(id)) state.chat.expandedThinking.delete(id);
        else state.chat.expandedThinking.add(id);
        render();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-toggle-tool-group]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.toggleToolGroup!;
        if (state.chat.expandedToolGroups.has(id)) state.chat.expandedToolGroups.delete(id);
        else state.chat.expandedToolGroups.add(id);
        render();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-toggle-tool]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.toggleTool!;
        if (state.chat.expandedTools.has(id)) state.chat.expandedTools.delete(id);
        else state.chat.expandedTools.add(id);
        render();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-copy-b64]").forEach((el) => {
      el.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(decodeURIComponent(escape(atob(el.dataset.copyB64!))));
          showToast(t("toast_code_copied"));
        } catch {
          showToast(t("toast_copy_failed"), true);
        }
      });
    });
    document.querySelectorAll<HTMLElement>("[data-copy-msg]").forEach((el) => {
      el.addEventListener("click", async () => {
        const msg = state.chat.messages.find((m) => m.id === el.dataset.copyMsg);
        if (msg) {
          try {
            await navigator.clipboard.writeText(msg.content);
            showToast(t("toast_reply_copied"));
          } catch {
            showToast(t("toast_copy_failed"), true);
          }
        }
      });
    });
    document.querySelectorAll<HTMLElement>("[data-save-brain]").forEach((el) => {
      el.addEventListener("click", async () => {
        const msg = state.chat.messages.find((m) => m.id === el.dataset.saveBrain);
        if (!msg) return;
        try {
          const res = await apiRequest<{ message: string }>("POST", "/api/brain/memories", {
            kind: "fact",
            subject: (state.activeSession?.title || "Note MOX").slice(0, 60),
            content: msg.content.slice(0, 2000),
            tags: "mox,desktop",
            importance: 6,
          });
          showToast(res.message ? translateBackendToast(res.message) : t("toast_remembered"));
        } catch (err: any) {
          showToast(String(err), true);
        }
      });
    });

    // Hydrate Immich gallery thumbnails & lightbox viewer
    hydrateImmichThumbs();
    document.querySelectorAll<HTMLElement>(".mox-immich-card").forEach((el) => {
      el.addEventListener("click", () => {
        void openImmichLightbox({
          id: el.dataset.immichId || "",
          type: el.dataset.immichType || "IMAGE",
          timecode: el.dataset.immichTimecode ? Number(el.dataset.immichTimecode) : null,
          url: el.dataset.immichUrl || "",
          caption: el.dataset.immichCaption || "",
          meta: el.dataset.immichMeta || "",
          snippet: el.dataset.immichSnippet || "",
        });
      });
    });
    document.querySelectorAll<HTMLElement>("[data-approval-choice]").forEach((el) => {
      el.addEventListener("click", async () => {
        const ap = state.chat.pendingApproval;
        if (!ap) return;
        try {
          await respondApproval(ap.runId, ap.requestId, el.dataset.approvalChoice!, state.chat.activeProfile);
          state.chat.pendingApproval = null;
          render();
        } catch (err: any) {
          showToast(String(err), true);
        }
      });
    });

    // Inbox
    document.getElementById("inbox-refresh")?.addEventListener("click", () => void refreshInbox());
    document.getElementById("inbox-read-all")?.addEventListener("click", async () => {
      await apiRequest("POST", "/api/notifications/read-all", {});
      await refreshInbox();
    });
    document.querySelectorAll<HTMLElement>("[data-notif-reply]").forEach((el) => {
      el.addEventListener("click", async () => {
        const id = Number(el.dataset.notifReply);
        const n = state.panels.notifications.find((x) => x.id === id);
        if (!n) return;
        await apiRequest("PATCH", `/api/notifications/${id}`, { status: "read" }).catch(() => {});
        state.chat.draftText = t("inbox_reply_prefix", { title: n.title, message: n.message });
        await startNewConversationDraft(null);
      });
    });
    document.querySelectorAll<HTMLElement>("[data-notif-archive]").forEach((el) => {
      el.addEventListener("click", async () => {
        await apiRequest("PATCH", `/api/notifications/${el.dataset.notifArchive}`, { status: "archived" });
        await refreshInbox();
      });
    });

    // Brain
    document.querySelectorAll<HTMLElement>("[data-brain-kind]").forEach((el) => {
      el.addEventListener("click", () => {
        state.panels.brainKind = el.dataset.brainKind || "all";
        void refreshBrain();
      });
    });
    const bs = document.getElementById("brain-search") as HTMLInputElement | null;
    bs?.addEventListener("input", () => (state.panels.brainQuery = bs.value));
    bs?.addEventListener("keydown", (e) => { if (e.key === "Enter") void refreshBrain(); });
    document.getElementById("brain-search-btn")?.addEventListener("click", () => void refreshBrain());
    document.getElementById("brain-add-btn")?.addEventListener("click", async () => {
      const kind = (document.getElementById("brain-new-kind") as HTMLSelectElement)?.value || "fact";
      const subj = (document.getElementById("brain-new-subject") as HTMLInputElement)?.value.trim() || "Note MOX";
      const content = (document.getElementById("brain-new-content") as HTMLInputElement)?.value.trim();
      if (!content) return;
      await apiRequest("POST", "/api/brain/memories", { kind, subject: subj, content, tags: "mox", importance: 6 });
      showToast(t("toast_memory_saved"));
      void refreshBrain();
    });
    document.querySelectorAll<HTMLElement>("[data-brain-tab]").forEach((el) => {
      el.addEventListener("click", () => {
        state.panels.brainTab = (el.dataset.brainTab as any) || "memories";
        render();
      });
    });
    const bgs = document.getElementById("brain-graph-search") as HTMLInputElement | null;
    bgs?.addEventListener("input", () => (state.panels.brainGraphQuery = bgs.value));
    bgs?.addEventListener("keydown", (e) => { if (e.key === "Enter") void refreshBrain(); });
    document.getElementById("brain-graph-search-btn")?.addEventListener("click", () => void refreshBrain());
    document.getElementById("brain-deep-link-btn")?.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/brain/deep-link", {});
      showToast(res.message || "Enrichissement lancé");
      window.setTimeout(() => void refreshBrain(), 4000);
    });
    document.getElementById("brain-proactive-run")?.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/brain/proactive/run", {});
      showToast(res.message || "Réflexion MOX lancée");
      window.setTimeout(() => void refreshBrain(), 4500);
    });
    document.querySelectorAll<HTMLElement>("[data-q-opt]").forEach((el) => {
      el.addEventListener("click", async () => {
        const qid = el.dataset.qOpt!;
        const ans = el.dataset.qOptVal || "";
        if (!ans) return;
        const res = await apiRequest<{ message: string }>("POST", `/api/brain/questions/${qid}/answer`, { answer: ans });
        showToast(res.message || "Réponse enregistrée");
        void refreshBrain();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-q-answer]").forEach((el) => {
      el.addEventListener("click", async () => {
        const qid = el.dataset.qAnswer!;
        const inp = document.getElementById(`q-answer-${qid}`) as HTMLInputElement | null;
        const ans = inp?.value.trim() || "";
        if (!ans) return;
        const res = await apiRequest<{ message: string }>("POST", `/api/brain/questions/${qid}/answer`, { answer: ans });
        showToast(res.message || "Réponse enregistrée");
        void refreshBrain();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-q-dismiss]").forEach((el) => {
      el.addEventListener("click", async () => {
        await apiRequest("POST", `/api/brain/questions/${el.dataset.qDismiss}/dismiss`, {});
        void refreshBrain();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-p-dismiss]").forEach((el) => {
      el.addEventListener("click", async () => {
        await apiRequest("POST", `/api/brain/proposals/${el.dataset.pDismiss}/status`, { status: "dismissed" });
        void refreshBrain();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-p-launch]").forEach((el) => {
      el.addEventListener("click", async () => {
        const pid = Number(el.dataset.pLaunch);
        const prop = state.panels.brainProposals.find((p) => p.id === pid);
        if (!prop) return;
        await apiRequest("POST", `/api/brain/proposals/${pid}/status`, { status: "accepted" });
        const prompt = (prop.actionPlan || `${prop.title} : ${prop.summary}`).trim();
        await startNewConversationDraft(state.draftWorkspaceId);
        state.chat.draftText = prompt;
        render();
        const ta = document.getElementById("composer-input") as HTMLTextAreaElement | null;
        if (ta) {
          ta.value = prompt;
          ta.focus();
        }
      });
    });
    document.querySelectorAll<HTMLElement>("[data-brain-del]").forEach((el) => {
      el.addEventListener("click", async () => {
        await apiRequest("DELETE", `/api/brain/memories/${el.dataset.brainDel}`);
        void refreshBrain();
      });
    });
    document.getElementById("brain-forget-topic")?.addEventListener("click", async () => {
      const topic = window.prompt(t("prompt_forget_topic"));
      if (!topic?.trim()) return;
      const res = await apiRequest<{ message: string }>("POST", "/api/brain/forget-topic", { query: topic.trim() });
      showToast(translateBackendToast(res.message));
      void refreshBrain();
    });
    document.getElementById("brain-export")?.addEventListener("click", async () => {
      try {
        const data = await apiGetBinaryBase64("/api/brain/export");
        const fname = getLang() === "en" ? "mox-brain-export.md" : "mox-cerveau-export.md";
        const path = await saveBase64File(fname, data);
        showToast(t("toast_exported", { path }));
      } catch (e: any) {
        showToast(String(e), true);
      }
    });

    // Crons
    document.getElementById("cron-new-btn")?.addEventListener("click", () => openCronModal());
    document.getElementById("crons-refresh")?.addEventListener("click", () => void refreshCrons());
    document.querySelectorAll<HTMLElement>("[data-cron-edit]").forEach((el) => {
      el.addEventListener("click", () => {
        const job = state.panels.crons.find((c) => c.id === el.dataset.cronEdit);
        if (job) openCronModal(job);
      });
    });
    document.querySelectorAll<HTMLElement>("[data-cron-toggle]").forEach((el) => {
      el.addEventListener("click", async () => {
        const enabled = el.dataset.cronEnabled === "1";
        await apiRequest("POST", `/api/crons/${encodeURIComponent(el.dataset.cronToggle!)}/toggle`, { enabled });
        showToast(enabled ? t("toast_cron_toggled_on") : t("toast_cron_toggled_off"));
        void refreshCrons();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-cron-run]").forEach((el) => {
      el.addEventListener("click", async () => {
        const res = await apiRequest<{ message: string }>("POST", `/api/crons/${encodeURIComponent(el.dataset.cronRun!)}/run`, {});
        showToast(res.message ? translateBackendToast(res.message) : t("toast_cron_started"));
      });
    });
    document.querySelectorAll<HTMLElement>("[data-cron-del]").forEach((el) => {
      el.addEventListener("click", async () => {
        await apiRequest("DELETE", `/api/crons/${encodeURIComponent(el.dataset.cronDel!)}`);
        showToast(t("toast_cron_deleted"));
        void refreshCrons();
      });
    });

    // Sentinel
    document.getElementById("sentinel-refresh")?.addEventListener("click", () => void refreshSentinel());
    document.querySelectorAll<HTMLSelectElement>("[data-sentinel-policy]").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const polVal = String(sel.value || "ask").trim().toLowerCase();
        sel.classList.remove("auto", "ask", "deny", "policy-auto", "policy-ask", "policy-deny");
        if (polVal === "auto") sel.classList.add("auto", "policy-auto");
        else if (polVal === "deny") sel.classList.add("deny", "policy-deny");
        else sel.classList.add("ask", "policy-ask");
        sel.dataset.sentinelPolicy = polVal;

        const rule = state.panels.sentinelRules.find((r) => r.toolPattern === sel.dataset.sentinelPattern);
        if (rule) rule.policy = polVal;

        try {
          await apiRequest("POST", "/api/sentinel/rules", {
            toolPattern: sel.dataset.sentinelPattern,
            accessLevel: sel.dataset.sentinelLevel,
            policy: polVal,
            note: sel.dataset.sentinelNote || "",
          });
          showToast(t("toast_sentinel_updated"));
        } catch (e: any) {
          showToast(String(e), true);
        }
      });
    });

    // Media
    document.querySelectorAll<HTMLElement>("[data-media-tier]").forEach((el) => {
      el.addEventListener("click", () => { state.panels.mediaTier = el.dataset.mediaTier as "fast" | "ultra"; render(); });
    });
    document.querySelectorAll<HTMLElement>("[data-media-mode]").forEach((el) => {
      el.addEventListener("click", () => { state.panels.mediaMode = el.dataset.mediaMode as "generate" | "edit"; render(); });
    });
    const mp = document.getElementById("media-prompt") as HTMLTextAreaElement | null;
    mp?.addEventListener("input", () => (state.panels.mediaPrompt = mp.value));
    const mFile = document.getElementById("media-input-file") as HTMLInputElement | null;
    document.getElementById("media-pick-input")?.addEventListener("click", () => mFile?.click());
    mFile?.addEventListener("change", () => {
      const f = mFile.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const s = String(reader.result || "");
        state.panels.mediaInputB64 = s.includes(",") ? s.split(",")[1] : s;
        state.panels.mediaInputName = f.name;
        render();
      };
      reader.readAsDataURL(f);
    });
    document.getElementById("media-generate-btn")?.addEventListener("click", async () => {
      if (!state.panels.mediaPrompt.trim()) return;
      state.panels.mediaBusy = true;
      state.panels.mediaResultMessage = t("media_status_generating");
      render();
      try {
        const res = await apiRequest<MediaGenerateResponse>("POST", "/api/media/generate", {
          prompt: state.panels.mediaPrompt.trim(),
          width: 768,
          height: 768,
          steps: state.panels.mediaTier === "ultra" ? 8 : 6,
          mode: state.panels.mediaMode,
          tier: state.panels.mediaTier,
          inputImageBase64: state.panels.mediaMode === "edit" ? state.panels.mediaInputB64 : null,
        });
        state.panels.mediaResultMessage = res.message;
        if (res.imageBase64) state.panels.mediaResultB64 = res.imageBase64;
        else if (res.artifact?.name) state.panels.mediaResultB64 = await apiGetBinaryBase64(`/api/artifacts/file/${encodeURIComponent(res.artifact.name)}`);
        if (!res.ok) showToast(translateMediaResult(res.message), true);
      } catch (e: any) {
        showToast(String(e), true);
        state.panels.mediaResultMessage = String(e);
      } finally {
        state.panels.mediaBusy = false;
        void refreshMedia();
      }
    });
    document.getElementById("media-save-btn")?.addEventListener("click", async () => {
      if (!state.panels.mediaResultB64) return;
      const path = await saveBase64File(`mox_studio_${Date.now()}.png`, state.panels.mediaResultB64);
      showToast(t("toast_saved_path", { path }));
    });
    document.getElementById("media-restore-llm")?.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/media/restore-llm", {});
      showToast(translateBackendToast(res.message));
      void refreshMedia();
    });

    // Browser
    const bu = document.getElementById("browser-url-input") as HTMLInputElement | null;
    bu?.addEventListener("input", () => (state.panels.browserUrlInput = bu.value));
    document.getElementById("browser-go")?.addEventListener("click", async () => {
      const url = state.panels.browserUrlInput.trim();
      if (!url) return;
      await apiRequest("POST", "/api/browser/navigate", { url });
      void refreshBrowser();
    });
    document.getElementById("browser-refresh")?.addEventListener("click", () => void refreshBrowser());
    document.getElementById("browser-toggle-pause")?.addEventListener("click", async () => {
      const act = state.panels.browserStatus?.pausedForUser ? "resume" : "pause";
      await apiRequest("POST", "/api/browser/action", { action: act });
      void refreshBrowser();
    });
    document.getElementById("browser-close")?.addEventListener("click", async () => {
      await apiRequest("POST", "/api/browser/action", { action: "close" });
      state.panels.browserScreenshotB64 = null;
      void refreshBrowser();
    });

    // Deck & Energy
    document.getElementById("de-refresh")?.addEventListener("click", () => void refreshDeckFull().then(() => render()));
    document.querySelectorAll<HTMLElement>("[data-de-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const res = await setPowerMode(btn.dataset.deMode as "auto" | "eco" | "perf");
          showToast(translateBackendToast(res.message));
          await refreshDeckFull();
          render();
        } catch (e: any) {
          showToast(String(e), true);
        }
      });
    });
    const manualSlider = document.getElementById("de-gpu-manual") as HTMLInputElement | null;
    manualSlider?.addEventListener("input", () => {
      const lbl = document.getElementById("de-gpu-manual-val");
      if (lbl) lbl.textContent = `${manualSlider.value}%`;
    });
    manualSlider?.addEventListener("change", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/deck/gpu-share", { percent: Number(manualSlider.value) });
      showToast(translateBackendToast(res.message));
      await refreshDeckFull();
      render();
    });
    document.querySelectorAll<HTMLInputElement>("[data-policy-key]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const span = document.querySelector<HTMLElement>(`[data-policy-val="${inp.dataset.policyKey!}"]`);
        if (span) span.textContent = `${inp.value}%`;
      });
    });
    document.getElementById("de-policy-save")?.addEventListener("click", async () => {
      const pol = state.deckFull?.powerPolicy;
      if (!pol) return;
      const updated = { ...pol } as any;
      document.querySelectorAll<HTMLInputElement>("[data-policy-key]").forEach((inp) => {
        updated[inp.dataset.policyKey!] = Number(inp.value);
      });
      updated.interactiveBoostEnabled = Boolean((document.getElementById("de-boost") as HTMLInputElement)?.checked);
      updated.autoUnloadEnabled = Boolean((document.getElementById("de-auto-unload") as HTMLInputElement)?.checked);
      updated.keepAwakeOnBatteryWithNetwork = Boolean((document.getElementById("de-keep-awake-net") as HTMLInputElement)?.checked);
      try {
        const res = await savePowerPolicy(updated);
        showToast(translateBackendToast(res.message));
        await refreshDeckFull();
        render();
      } catch (e: any) {
        showToast(String(e), true);
      }
    });
    document.getElementById("de-policy-reset")?.addEventListener("click", async () => {
      const res = await resetPowerPolicy();
      showToast(translateBackendToast(res.message));
      await refreshDeckFull();
      render();
    });
    document.getElementById("de-discord-batt")?.addEventListener("change", async (e) => {
      const res = await setDiscordBattery((e.target as HTMLInputElement).checked);
      showToast(translateBackendToast(res.message));
      await refreshDeckFull();
    });
    document.getElementById("de-eco-forced")?.addEventListener("change", async (e) => {
      const res = await setEcoMode((e.target as HTMLInputElement).checked);
      showToast(translateBackendToast(res.message));
      await refreshDeckFull();
    });
    document.getElementById("de-splash-unload")?.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/deck/splash/unload", {});
      showToast(translateBackendToast(res.message));
      await refreshDeckFull();
      render();
    });
    document.getElementById("de-splash-restart")?.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/deck/splash/restart", {});
      showToast(translateBackendToast(res.message));
    });
    document.getElementById("de-gw-toggle")?.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/deck/gateway/toggle", {});
      showToast(translateBackendToast(res.message));
      await refreshDeckFull();
      render();
    });
    document.getElementById("de-gw-restart")?.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", "/api/deck/gateway/restart", {});
      showToast(translateBackendToast(res.message));
    });
    document.getElementById("de-open-logs")?.addEventListener("click", () => void invoke("open_logs_dir"));
    document.getElementById("de-run-doctor")?.addEventListener("click", () => void invoke("run_hermes_doctor"));
    document.getElementById("de-open-projects-dir")?.addEventListener("click", () => {
      if (state.projectsRoot) void invoke("open_in_finder", { path: state.projectsRoot });
    });

    // Settings
    document.getElementById("set-launch-login")?.addEventListener("change", async (e) => {
      try {
        const res = await setLaunchAtLogin((e.target as HTMLInputElement).checked);
        showToast(translateBackendToast(res.message));
        await refreshDeckFull();
        render();
      } catch (err: any) {
        showToast(String(err), true);
      }
    });
    document.querySelectorAll<HTMLElement>("[data-set-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.theme = btn.dataset.setTheme as "dark" | "light";
        document.documentElement.dataset.theme = state.theme;
        localStorage.setItem("mox_theme", state.theme);
        void invoke("notify_theme_changed", { theme: state.theme });
        render();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-set-accent]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.accent = btn.dataset.setAccent!;
        document.documentElement.dataset.accent = state.accent;
        localStorage.setItem("mox_accent", state.accent);
        render();
      });
    });
    document.querySelectorAll<HTMLElement>("[data-set-lang]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const lang = (btn.dataset.setLang === "en" ? "en" : "fr") as Lang;
        setLang(lang);
        await invoke("notify_lang_changed", { lang }).catch(() => {});
        renderAppShell();
        showToast(t("toast_lang_updated"));
      });
    });
    document.getElementById("set-effort")?.addEventListener("change", (e) => {
      state.chat.reasoningEffort = (e.target as HTMLSelectElement).value;
      localStorage.setItem("mox_effort", state.chat.reasoningEffort);
      showToast(t("toast_effort_updated"));
    });
    document.getElementById("set-profile")?.addEventListener("change", async (e) => {
      state.chat.activeProfile = (e.target as HTMLSelectElement).value;
      localStorage.setItem("mox_profile", state.chat.activeProfile);
      state.activeSession = null;
      state.chat.messages = [];
      await refreshSessions();
      showToast(t("toast_profile_active", { profile: state.chat.activeProfile }));
      render();
    });
    document.getElementById("set-open-projects-root")?.addEventListener("click", () => {
      if (state.projectsRoot) void invoke("open_in_finder", { path: state.projectsRoot });
    });
    document.getElementById("set-save-projects-root")?.addEventListener("click", async () => {
      const val = (document.getElementById("set-projects-root") as HTMLInputElement)?.value.trim();
      if (!val) return;
      try {
        await setProjectsRoot(val);
        await refreshProjects();
        showToast(t("toast_projects_root_saved"));
        render();
      } catch (e: any) {
        showToast(String(e), true);
      }
    });
    document.getElementById("set-save-config")?.addEventListener("click", async () => {
      const cfg = state.deckFull?.config;
      if (!cfg) return;
      try {
        const res = await saveDeckConfig({
          ...cfg,
          inferenceEngine: (document.getElementById("set-inf-engine") as HTMLSelectElement)?.value || "auto",
          splashUrl: (document.getElementById("set-splash-url") as HTMLInputElement)?.value.trim() || "http://127.0.0.1:8000",
          splashLaunchAgent: (document.getElementById("set-splash-agent") as HTMLInputElement)?.value.trim() || "",
          webAppUrl: (document.getElementById("set-webapp-url") as HTMLInputElement)?.value.trim() || "",
        });
        showToast(translateBackendToast(res.message));
        await refreshDeckFull();
        render();
      } catch (e: any) {
        showToast(String(e), true);
      }
    });
    document.getElementById("set-copy-url")?.addEventListener("click", async () => {
      const urls = state.deckFull?.companionUrls ?? [];
      if (urls[0]) {
        try {
          await navigator.clipboard.writeText(urls[0]);
          showToast(t("toast_url_copied"));
        } catch {
          showToast(t("toast_copy_failed"), true);
        }
      }
    });
    document.getElementById("set-gen-qr")?.addEventListener("click", async () => {
      try { state.qrData = await invoke("get_pairing_qr"); render(); } catch (e: any) { showToast(String(e), true); }
    });
    document.getElementById("set-revoke-token")?.addEventListener("click", async () => {
      const msg = await invoke<string>("revoke_companion_token");
      state.qrData = null;
      showToast(translateBackendToast(msg));
      render();
    });
  }

  function updateInspectorOnly() {
    syncWorkspaceContext();
    const insp = document.querySelector(".inspector");
    if (!insp) return;
    insp.innerHTML = renderInspector(state.panels);
    bindInspectorEvents();
  }

  function bindInspectorEvents() {
    document.getElementById("insp-proj-finder")?.addEventListener("click", () => {
      const ws = getActiveWorkspace();
      if (ws) void invoke("open_in_finder", { path: ws.path });
    });
    document.getElementById("insp-proj-refresh")?.addEventListener("click", async () => {
      await refreshActiveProjectFiles();
      updateInspectorOnly();
    });
    document.querySelectorAll<HTMLElement>("[data-dl-artifact]").forEach((el) => {
      el.addEventListener("click", async () => {
        const name = el.dataset.dlArtifact!;
        try {
          const b64 = await apiGetBinaryBase64(`/api/artifacts/file/${encodeURIComponent(name)}`);
          const path = await saveBase64File(name, b64);
          showToast(t("toast_downloaded_path", { path }));
        } catch (e: any) {
          showToast(String(e), true);
        }
      });
    });
  }

  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    if (state.chat.openDropdown && !target?.closest(".mox-dd")) {
      state.chat.openDropdown = null;
      syncComposerDropdownDom();
    }
    if (state.wsMenuOpenId && !target?.closest(".ws-group")) {
      state.wsMenuOpenId = null;
      updateSidebarConvListOnly();
    }
  });

  window.addEventListener("keydown", (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "k") {
      e.preventDefault();
      state.paletteOpen = !state.paletteOpen;
      state.paletteQuery = "";
      render();
      if (state.paletteOpen) document.getElementById("palette-input")?.focus();
    } else if (mod && e.key.toLowerCase() === "n") {
      e.preventDefault();
      void startNewConversationDraft(getActiveWorkspace()?.id ?? null);
    } else if (mod && e.key.toLowerCase() === "b") {
      e.preventDefault();
      state.showLeft = !state.showLeft;
      render();
    } else if (mod && e.key.toLowerCase() === "j") {
      e.preventDefault();
      state.showRight = !state.showRight;
      state.userClosedRight = !state.showRight;
      render();
    } else if (e.key === "Escape") {
      if (state.chat.openDropdown) {
        state.chat.openDropdown = null;
        syncComposerDropdownDom();
      } else if (state.wsMenuOpenId) {
        state.wsMenuOpenId = null;
        updateSidebarConvListOnly();
      } else if (state.cronModalOpen) {
        state.cronModalOpen = false;
        state.cronEditingId = null;
        render();
      } else if (state.wsModalOpen) {
        state.wsModalOpen = false;
        render();
      } else if (state.qrModalOpen) {
        state.qrModalOpen = false;
        render();
      } else if (state.paletteOpen) {
        state.paletteOpen = false;
        render();
      } else if (state.chat.isStreaming) {
        void stopActiveRun();
      }
    }
  });

  window.setInterval(() => {
    if (!state.chat.isStreaming || !state.chat.streamingStartedAt) return;
    const label = formatTimer(state.chat.streamingStartedAt);
    document.querySelectorAll<HTMLElement>("[data-live-timer]").forEach((el) => {
      el.textContent = label;
    });
  }, 500);

  async function resyncActiveConversation() {
    if (state.resyncInFlight) return;
    const now = Date.now();
    if (now - state.lastResyncAt < 2000) return;
    state.resyncInFlight = true;
    state.lastResyncAt = now;
    try {
      const profile = state.chat.activeProfile;
      const prefix = !profile || profile === "default" ? "" : `/p/${profile}`;
      if (state.activeRunId) {
        const rid = state.activeRunId;
        const sid = state.activeRunSessionId || state.activeSession?.id || null;
        try {
          const st = await apiRequest<any>("GET", `/api/hermes${prefix}/v1/runs/${encodeURIComponent(rid)}`);
          const status = String(st?.status ?? "").toLowerCase();
          if (status === "completed" || status === "cancelled" || status === "interrupted" || status === "stopped" || status === "failed") {
            state.chat.isStreaming = false;
            state.chat.streamingStartedAt = null;
            state.chat.commentary = "";
            state.activeRunId = null;
            state.activeRunSessionId = null;
            if (sid && state.activeSession?.id === sid) {
              const msgs = await fetchSessionMessages(sid, profile).catch(() => null);
              if (msgs && msgs.length > 0) state.chat.messages = msgs;
            }
            if (status === "failed" && st?.error) showToast(String(st.error), true);
            void refreshSessions();
            void refreshActiveProjectFiles();
            if (state.view === "chat") {
              render();
              scrollChatToBottom();
            }
          } else if (Date.now() - state.lastRunEventAt > 8000) {
            await invoke("reconnect_chat_run", { runId: rid, profile }).catch(() => {});
          }
        } catch (err: any) {
          if (String(err).includes("HTTP 404")) {
            state.chat.isStreaming = false;
            state.chat.streamingStartedAt = null;
            state.chat.commentary = "";
            state.activeRunId = null;
            state.activeRunSessionId = null;
            if (sid && state.activeSession?.id === sid) {
              const msgs = await fetchSessionMessages(sid, profile).catch(() => null);
              if (msgs && msgs.length > 0) state.chat.messages = msgs;
            }
            if (state.view === "chat") {
              render();
              scrollChatToBottom();
            }
          }
        }
      } else if (state.activeSession && state.view === "chat") {
        const sid = state.activeSession.id;
        const msgs = await fetchSessionMessages(sid, profile).catch(() => null);
        if (msgs && state.activeSession?.id === sid && !state.chat.isStreaming) {
          const prevSig = JSON.stringify(state.chat.messages.map((m) => [m.role, m.content.length, m.toolCalls.length]));
          const nextSig = JSON.stringify(msgs.map((m) => [m.role, m.content.length, m.toolCalls.length]));
          if (prevSig !== nextSig && msgs.length > 0) {
            state.chat.messages = msgs;
            render();
            scrollChatToBottom();
          }
        }
      }
    } finally {
      state.resyncInFlight = false;
    }
  }

  async function boot() {
    render();
    await invoke("notify_lang_changed", { lang: getLang() }).catch(() => {});
    await onRunEvent(({ run_id, event }) => handleRunEvent(run_id, event));
    await listen("mox://open-qr", () => void openQRModal());
    await listen<string>("mox://navigate", (e) => {
      const target = e.payload as ViewName;
      if (target) switchView(target);
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void resyncActiveConversation();
    });
    window.addEventListener("focus", () => {
      void resyncActiveConversation();
    });
    await Promise.all([
      refreshDeckFull(),
      refreshProjects(),
      refreshSessions(),
      refreshInbox(),
      refreshArtifacts(),
    ]);
    // Antigravity boot: open a fresh draft ready to write (never silently lock onto an old session)
    await refreshActiveProjectFiles();
    render();

    window.setInterval(async () => {
      await refreshDeckFull();
      updateInspectorOnly();
      const dot = document.querySelector(".brand-dot");
      if (dot) dot.classList.toggle("online", state.chat.isOnline);
    }, 4000);

    window.setInterval(async () => {
      try {
        state.panels.notifications = await apiRequest<NotificationDTO[]>("GET", "/api/notifications?limit=60");
        await refreshArtifacts();
        updateInspectorOnly();
      } catch {
        // ignore
      }
    }, 20000);
  }

  void boot();
}

const immichThumbCache = new Map<string, string>();
const immichThumbInflight = new Set<string>();

function hydrateImmichThumbs() {
  document.querySelectorAll<HTMLImageElement>("img[data-immich-thumb-id]").forEach((img) => {
    const id = img.dataset.immichThumbId || "";
    if (!id) return;
    const cached = immichThumbCache.get(id);
    if (cached) {
      if (img.src !== cached) img.src = cached;
      img.classList.add("loaded");
      return;
    }
    if (immichThumbInflight.has(id)) return;
    immichThumbInflight.add(id);
    apiGetBinaryBase64(`/api/immich/thumb/${encodeURIComponent(id)}`)
      .then((b64) => {
        const dataUrl = `data:image/jpeg;base64,${b64}`;
        immichThumbCache.set(id, dataUrl);
        document.querySelectorAll<HTMLImageElement>(`img[data-immich-thumb-id="${CSS.escape(id)}"]`).forEach((el) => {
          el.src = dataUrl;
          el.classList.add("loaded");
        });
      })
      .catch(() => {
        // leave subtle placeholder
      })
      .finally(() => {
        immichThumbInflight.delete(id);
      });
  });
}

async function openImmichLightbox(item: {
  id: string;
  type: string;
  timecode: number | null;
  url: string;
  caption: string;
  meta: string;
  snippet: string;
}) {
  if (!item.id) return;
  document.getElementById("immich-lightbox-backdrop")?.remove();
  const isVideo = item.type.toUpperCase() === "VIDEO";
  const backdrop = document.createElement("div");
  backdrop.id = "immich-lightbox-backdrop";
  backdrop.className = "immich-lightbox-backdrop";

  const tcText = isVideo && item.timecode !== null && Number.isFinite(item.timecode)
    ? `${Math.floor(item.timecode / 60)}:${String(Math.floor(item.timecode % 60)).padStart(2, "0")}`
    : "";

  const mediaHtml = isVideo
    ? `<div style="padding:36px;color:var(--text-muted);font-size:13px">${escapeHtml(t("immich_loading"))}</div>`
    : `<img id="immich-lb-img" alt="${escapeHtml(item.caption)}" />`;

  backdrop.innerHTML = `
    <div class="immich-lightbox" role="dialog" aria-modal="true">
      <div class="immich-lightbox-media" id="immich-lb-media">${mediaHtml}</div>
      <div class="immich-lightbox-footer">
        <div style="min-width:0;display:flex;flex-direction:column;gap:4px">
          ${item.meta ? `<div class="mox-immich-meta">${escapeHtml(item.meta)}${tcText ? ` · ${escapeHtml(t("immich_video_at", { tc: tcText }))}` : ""}</div>` : ""}
          ${item.caption ? `<div style="font-size:13px;color:var(--text);line-height:1.4">${escapeHtml(item.caption)}</div>` : ""}
          ${item.snippet ? `<div style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(item.snippet)}</div>` : ""}
        </div>
        <div class="row" style="gap:8px;flex-shrink:0">
          ${
            item.url && /^https?:\/\//i.test(item.url)
              ? `<a class="btn primary sm" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t("immich_open"))}</a>`
              : ""
          }
          <button type="button" class="btn sm" id="immich-lb-close">${escapeHtml(t("immich_close"))}</button>
        </div>
      </div>
    </div>
  `;
  const close = () => {
    backdrop.remove();
    window.removeEventListener("keydown", onKey);
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") close();
  };
  backdrop.addEventListener("click", (ev) => {
    if (ev.target === backdrop) close();
  });
  document.body.appendChild(backdrop);
  document.getElementById("immich-lb-close")?.addEventListener("click", close);
  window.addEventListener("keydown", onKey);

  if (!isVideo) {
    const imgEl = document.getElementById("immich-lb-img") as HTMLImageElement | null;
    const cached = immichThumbCache.get(item.id);
    if (imgEl && cached) {
      imgEl.src = cached;
    } else if (imgEl) {
      try {
        const b64 = await apiGetBinaryBase64(`/api/immich/thumb/${encodeURIComponent(item.id)}`);
        const url = `data:image/jpeg;base64,${b64}`;
        immichThumbCache.set(item.id, url);
        imgEl.src = url;
      } catch {
        // ignore
      }
    }
    return;
  }

  try {
    const ticketResp = await apiRequest<{ ok: boolean; url: string }>(
      "POST",
      `/api/immich/ticket/${encodeURIComponent(item.id)}`
    );
    const mediaBox = document.getElementById("immich-lb-media");
    if (!mediaBox || !ticketResp?.url) return;
    const video = document.createElement("video");
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    video.src = ticketResp.url;
    if (item.timecode !== null && item.timecode > 0) {
      const seekTo = item.timecode;
      video.addEventListener(
        "loadedmetadata",
        () => {
          try {
            video.currentTime = seekTo;
          } catch {
            // ignore
          }
        },
        { once: true }
      );
    }
    mediaBox.innerHTML = "";
    mediaBox.appendChild(video);
  } catch (err) {
    const mediaBox = document.getElementById("immich-lb-media");
    if (mediaBox) {
      mediaBox.innerHTML = `<div style="padding:28px;color:var(--err);font-size:12.5px">${escapeHtml(String(err))}</div>`;
    }
  }
}

function showFatalError(err: unknown) {
  const app = document.getElementById("app");
  if (!app || app.children.length > 0) return;
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  app.innerHTML = `<div style="padding:28px;color:#eceef4;font-family:-apple-system,system-ui,sans-serif;background:#0b0c0f;min-height:100vh">
    <strong style="font-size:15px">${escapeHtml(t("err_startup_title"))}</strong>
    <pre style="margin-top:12px;padding:12px;border-radius:8px;background:#12141a;border:1px solid rgba(255,255,255,0.12);white-space:pre-wrap;font-size:12px;color:#f87171">${escapeHtml(msg)}</pre>
  </div>`;
}

window.addEventListener("error", (ev) => showFatalError(ev.error ?? ev.message));

try {
  if (new URLSearchParams(window.location.search).get("view") === "deck") {
    initDeckPopover();
  } else {
    void startMainApp();
  }
} catch (err) {
  showFatalError(err);
}
