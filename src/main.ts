import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import "./styles.css";
import {
  apiGetBinaryBase64,
  apiRequest,
  createSession,
  deleteSession,
  fetchSessionMessages,
  listSessions,
  onRunEvent,
  respondApproval,
  saveBase64File,
  startChatRun,
  steerChatRun,
  stopChatRun,
  type ApprovalDTO,
  type ArtifactDTO,
  type BrainMemoryDTO,
  type BrainStatsDTO,
  type CronJobDTO,
  type DeckSnapshot,
  type LiveBrowserStatusDTO,
  type MediaGenerateResponse,
  type MediaStatusDTO,
  type MessageDTO,
  type NotificationDTO,
  type RunEventPayload,
  type SentinelAuditDTO,
  type SentinelRuleDTO,
  type SessionDTO,
} from "./api";
import { escapeHtml, formatTimer } from "./markdown";
import { renderChatView, type ChatViewState } from "./views/chat";
import {
  renderBrainPanel,
  renderBrowserPanel,
  renderCronsPanel,
  renderInboxPanel,
  renderInspector,
  renderMediaPanel,
  renderSentinelPanel,
  type PanelsState,
} from "./views/panels";

type ViewName = "chat" | "inbox" | "brain" | "crons" | "sentinel" | "media" | "browser";

const state = {
  view: "chat" as ViewName,
  showLeft: true,
  showRight: true,
  theme: (localStorage.getItem("mox_theme") || "dark") as "dark" | "light",
  paletteOpen: false,
  paletteQuery: "",
  qrModalOpen: false,
  qrData: null as { svg: string; code: string; base_url: string; fallbacks: string[]; expires_in: number; host_name: string } | null,
  toast: null as { text: string; err: boolean } | null,

  sessions: [] as SessionDTO[],
  activeSession: null as SessionDTO | null,
  activeRunId: null as string | null,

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
    expandedThinking: new Set<string>(),
    expandedToolGroups: new Set<string>(),
    expandedTools: new Set<string>(),
  } satisfies ChatViewState,

  panels: {
    notifications: [] as NotificationDTO[],
    brainStats: null as BrainStatsDTO | null,
    brainMemories: [] as BrainMemoryDTO[],
    brainQuery: "",
    crons: [] as CronJobDTO[],
    sentinelRules: [] as SentinelRuleDTO[],
    sentinelAudit: [] as SentinelAuditDTO[],
    mediaStatus: null as MediaStatusDTO | null,
    mediaBusy: false as boolean,
    mediaPrompt: "",
    mediaTier: "fast" as "fast" | "ultra",
    mediaMode: "generate" as "generate" | "edit",
    mediaResultB64: null as string | null,
    mediaResultMessage: "",
    mediaInputB64: null as string | null,
    mediaInputName: "",
    browserStatus: null as LiveBrowserStatusDTO | null,
    browserScreenshotB64: null as string | null,
    browserUrlInput: "",
    artifacts: [] as ArtifactDTO[],
    snapshot: null as DeckSnapshot | null,
  } satisfies PanelsState,
};

document.documentElement.dataset.theme = state.theme;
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

function render() {
  const app = document.getElementById("app")!;
  const unread = state.panels.notifications.filter((n) => n.status === "unread").length;

  const titleMap: Record<ViewName, string> = {
    chat: state.activeSession?.title || "MOX",
    inbox: "Inbox",
    brain: "Cerveau",
    crons: "Routines",
    sentinel: "Sécurité Sentinel",
    media: "Studio Photo",
    browser: "Navigateur isolé",
  };

  let mainHtml = "";
  switch (state.view) {
    case "chat":
      mainHtml = renderChatView(state.chat);
      break;
    case "inbox":
      mainHtml = renderInboxPanel(state.panels);
      break;
    case "brain":
      mainHtml = renderBrainPanel(state.panels);
      break;
    case "crons":
      mainHtml = renderCronsPanel(state.panels);
      break;
    case "sentinel":
      mainHtml = renderSentinelPanel(state.panels);
      break;
    case "media":
      mainHtml = renderMediaPanel(state.panels);
      break;
    case "browser":
      mainHtml = renderBrowserPanel(state.panels);
      break;
  }

  const wsClasses = ["workspace"];
  if (!state.showLeft) wsClasses.push("no-left");
  if (!state.showRight) wsClasses.push("no-right");

  app.innerHTML = `
    <div class="shell">
      <header class="topbar" data-tauri-drag-region>
        <div class="topbar-left">
          <button class="icon-btn" id="toggle-left-btn" title="Barre latérale (⌘B)">◧</button>
          <button class="icon-btn bordered" id="palette-btn" title="Palette (⌘K)">
            <span>⌘K</span>
          </button>
        </div>
        <div class="topbar-center" data-tauri-drag-region>
          <span class="topbar-title">${escapeHtml(titleMap[state.view])}</span>
          ${
            state.chat.isStreaming
              ? `<span class="live-pill"><span class="spinner"></span><span>MOX travaille</span><span data-live-timer>${state.chat.streamingStartedAt ? formatTimer(state.chat.streamingStartedAt) : "0:00"}</span></span>`
              : ""
          }
        </div>
        <div class="topbar-right">
          <button class="icon-btn" id="theme-toggle-btn" title="Thème clair/sombre">${state.theme === "dark" ? "☀" : "☾"}</button>
          <button class="icon-btn" id="toggle-right-btn" title="Inspecteur (⌘J)">◨</button>
        </div>
      </header>

      <div class="${wsClasses.join(" ")}">
        <aside class="sidebar">
          <div class="brand-row">
            <div class="brand">
              <span class="brand-dot ${state.chat.isOnline ? "online" : ""}"></span>
              <span>MOX</span>
            </div>
            <span class="tag">${state.chat.isOnline ? "local" : "off"}</span>
          </div>
          <button class="new-chat-btn" id="new-chat-btn">
            <span>+ Nouvelle session</span>
            <span class="kbd">⌘N</span>
          </button>
          <nav class="nav-section">
            ${navItem("chat", "Chat")}
            ${navItem("inbox", "Inbox", unread > 0 ? String(unread) : undefined)}
            ${navItem("brain", "Cerveau")}
            ${navItem("crons", "Routines")}
            ${navItem("sentinel", "Sécurité")}
            ${navItem("media", "Studio Photo")}
            ${navItem("browser", "Navigateur")}
          </nav>
          <div class="sessions-header">
            <span>Conversations</span>
            <span>${state.sessions.length}</span>
          </div>
          <div class="sessions-list">
            ${state.sessions
              .map(
                (s) => `
                <div class="session-row ${state.activeSession?.id === s.id && state.view === "chat" ? "active" : ""}" data-select-session="${escapeHtml(s.id)}">
                  <span class="session-title">${escapeHtml(s.title)}</span>
                  <button class="session-del" data-del-session="${escapeHtml(s.id)}" title="Supprimer">✕</button>
                </div>
              `
              )
              .join("")}
          </div>
        </aside>

        <main class="main-pane">${mainHtml}</main>

        <aside class="inspector">${renderInspector(state.panels)}</aside>
      </div>
    </div>
    ${state.paletteOpen ? renderPalette() : ""}
    ${state.qrModalOpen ? renderQRModal() : ""}
  `;

  bindEvents();
  bindInspectorEvents();
  if (state.view === "chat") {
    const ta = document.getElementById("composer-input") as HTMLTextAreaElement | null;
    if (ta) autoResize(ta);
  }
}

function navItem(view: ViewName, label: string, badge?: string): string {
  return `<button class="nav-item ${state.view === view ? "active" : ""}" data-nav="${view}">
    <span class="nav-item-left">${label}</span>
    ${badge ? `<span class="badge">${badge}</span>` : ""}
  </button>`;
}

function paletteCommands() {
  const base = [
    { id: "new-chat", label: "Nouvelle conversation", hint: "⌘N", run: () => void handleNewChat() },
    { id: "go-chat", label: "Aller à Chat", hint: "vue", run: () => switchView("chat") },
    { id: "go-inbox", label: "Aller à Inbox", hint: "vue", run: () => switchView("inbox") },
    { id: "go-brain", label: "Aller à Cerveau", hint: "vue", run: () => switchView("brain") },
    { id: "go-crons", label: "Aller à Routines", hint: "vue", run: () => switchView("crons") },
    { id: "go-sentinel", label: "Aller à Sécurité Sentinel", hint: "vue", run: () => switchView("sentinel") },
    { id: "go-media", label: "Ouvrir Studio Photo", hint: "vue", run: () => switchView("media") },
    { id: "go-browser", label: "Ouvrir Navigateur isolé", hint: "vue", run: () => switchView("browser") },
    { id: "pair-qr", label: "Appairer iPhone (QR code)", hint: "iOS", run: () => void openQRModal() },
    { id: "toggle-theme", label: `Passer en mode ${state.theme === "dark" ? "clair" : "sombre"}`, hint: "thème", run: toggleTheme },
    { id: "toggle-left", label: "Afficher / masquer la barre latérale", hint: "⌘B", run: () => { state.showLeft = !state.showLeft; render(); } },
    { id: "toggle-right", label: "Afficher / masquer l'inspecteur", hint: "⌘J", run: () => { state.showRight = !state.showRight; render(); } },
  ];
  const sessionItems = state.sessions.slice(0, 12).map((s) => ({
    id: `s:${s.id}`,
    label: `Session : ${s.title}`,
    hint: "ouvrir",
    run: () => void selectSessionById(s.id),
  }));
  const q = state.paletteQuery.toLowerCase().trim();
  const all = [...base, ...sessionItems];
  return q ? all.filter((c) => c.label.toLowerCase().includes(q)) : all;
}

function renderPalette(): string {
  const items = paletteCommands();
  return `
    <div class="palette-backdrop" id="palette-backdrop">
      <div class="palette-modal">
        <input class="palette-input" id="palette-input" placeholder="Commande, vue ou conversation…" value="${escapeHtml(state.paletteQuery)}" autofocus />
        <div class="palette-list">
          ${
            items.length === 0
              ? `<div style="padding:12px;color:var(--text-dim);font-size:12.5px">Aucun résultat.</div>`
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
          <strong>Appairer MOX iPhone</strong>
          <button class="btn sm" id="qr-close-btn">Fermer</button>
        </div>
        ${
          q
            ? `<div style="background:#fff;padding:12px;border-radius:12px;line-height:0;">${q.svg}</div>
               <div style="font-family:var(--mono);font-size:11.5px;color:var(--text-muted);word-break:break-all;">${escapeHtml(q.base_url)}</div>
               ${q.fallbacks.length ? `<div style="font-family:var(--mono);font-size:10.5px;color:var(--text-dim);word-break:break-all;">${escapeHtml(q.fallbacks.join(" · "))}</div>` : ""}
               <div style="font-size:11.5px;color:var(--text-dim)">Code à usage unique valide ${Math.round(q.expires_in / 60)} min</div>
               <div class="row">
                 <button class="btn sm" id="qr-regen-btn">Nouveau QR</button>
                 <button class="btn sm danger" id="qr-revoke-btn">Révoquer jeton</button>
               </div>`
            : `<div style="padding:28px;color:var(--text-muted)">Génération du QR…</div>`
        }
      </div>
    </div>
  `;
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
  render();
}

function switchView(v: ViewName) {
  state.view = v;
  render();
  if (v === "inbox") void refreshInbox();
  if (v === "brain") void refreshBrain();
  if (v === "crons") void refreshCrons();
  if (v === "sentinel") void refreshSentinel();
  if (v === "media") void refreshMedia();
  if (v === "browser") void refreshBrowser();
}

async function handleNewChat() {
  try {
    const sess = await createSession(undefined, state.chat.activeProfile);
    state.sessions.unshift(sess);
    state.activeSession = sess;
    state.chat.messages = [];
    state.chat.pendingApproval = null;
    state.chat.commentary = "";
    state.view = "chat";
    render();
    document.getElementById("composer-input")?.focus();
  } catch (e: any) {
    showToast(String(e), true);
  }
}

async function selectSessionById(id: string) {
  const sess = state.sessions.find((s) => s.id === id);
  if (!sess) return;
  state.activeSession = sess;
  state.view = "chat";
  state.chat.pendingApproval = null;
  state.chat.commentary = "";
  render();
  try {
    state.chat.messages = await fetchSessionMessages(sess.id, state.chat.activeProfile);
    render();
    scrollChatToBottom();
  } catch (e: any) {
    showToast(String(e), true);
  }
}

async function sendMessage(overrideText?: string) {
  if (state.chat.isStreaming) return;
  const text = (overrideText ?? state.chat.draftText).trim();
  const img = state.chat.attachedImageDataUrl;
  if (!text && !img) return;

  try {
    if (!state.activeSession) {
      const created = await createSession(text.slice(0, 48) || "Nouvelle session", state.chat.activeProfile);
      state.sessions.unshift(created);
      state.activeSession = created;
    }

    const userMsg: MessageDTO = {
      id: `u_${Date.now()}`,
      role: "user",
      content: text || "Analyse cette image.",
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
    state.chat.isStreaming = true;
    state.chat.streamingStartedAt = Date.now();
    state.chat.commentary = "";
    state.chat.pendingApproval = null;
    render();
    scrollChatToBottom();

    const runId = await startChatRun({
      sessionId: state.activeSession.id,
      input: text,
      imageDataUrl: img,
      reasoningEffort: state.chat.reasoningEffort,
      profile: state.chat.activeProfile,
    });
    state.activeRunId = runId;
  } catch (e: any) {
    state.chat.isStreaming = false;
    state.chat.streamingStartedAt = null;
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
  render();
  if (rid) {
    try {
      await stopChatRun(rid, state.chat.activeProfile);
    } catch {
      // ignore if already ended
    }
  }
}

function handleRunEvent(runId: string, evt: RunEventPayload) {
  if (state.activeRunId && runId !== state.activeRunId) return;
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
      const existing = last.toolCalls.find((t) => t.id === evt.id && evt.id);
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
      const tc = last.toolCalls.find((t) => (evt.id && t.id === evt.id) || t.name === evt.name);
      if (tc) {
        tc.status = "completed";
        if (evt.preview) tc.resultPreview = evt.preview;
      }
      break;
    }
    case "tool_failed": {
      const tc = last.toolCalls.find((t) => (evt.id && t.id === evt.id) || t.name === evt.name);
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
    case "run_completed":
      if (evt.final_response && !last.content.trim()) {
        last.content = evt.final_response;
      }
      state.chat.isStreaming = false;
      state.chat.streamingStartedAt = null;
      state.chat.commentary = "";
      state.activeRunId = null;
      void refreshSessions();
      break;
    case "run_failed":
      state.chat.isStreaming = false;
      state.chat.streamingStartedAt = null;
      state.chat.commentary = "";
      state.activeRunId = null;
      showToast(evt.message || "Erreur pendant le run", true);
      break;
    case "run_cancelled":
      state.chat.isStreaming = false;
      state.chat.streamingStartedAt = null;
      state.chat.commentary = "";
      state.activeRunId = null;
      break;
    default:
      needsRender = false;
  }

  if (needsRender && state.view === "chat") {
    render();
    scrollChatToBottom();
  }
}

async function refreshSnapshot() {
  try {
    const snap = await apiRequest<DeckSnapshot>("GET", "/api/deck/snapshot");
    state.panels.snapshot = snap;
    state.chat.isOnline = true;
    state.chat.hostName = snap.hostName || "MacBook Pro";
  } catch {
    state.chat.isOnline = false;
  }
}

async function refreshSessions() {
  try {
    state.sessions = await listSessions(state.chat.activeProfile, 50);
    if (!state.activeSession && !state.chat.isStreaming && state.sessions.length > 0) {
      state.activeSession = state.sessions[0];
      state.chat.messages = await fetchSessionMessages(state.activeSession.id, state.chat.activeProfile);
    }
  } catch {
    // ignore while offline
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
    const [stats, mems] = await Promise.all([
      apiRequest<BrainStatsDTO>("GET", "/api/brain/stats"),
      apiRequest<BrainMemoryDTO[]>(
        "GET",
        `/api/brain/memories?limit=100${state.panels.brainQuery ? `&q=${encodeURIComponent(state.panels.brainQuery)}` : ""}`
      ),
    ]);
    state.panels.brainStats = stats;
    state.panels.brainMemories = mems;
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
    render();
  } catch (e: any) {
    showToast(String(e), true);
  }
}

async function refreshMedia() {
  try {
    state.panels.mediaStatus = await apiRequest<MediaStatusDTO>("GET", "/api/media/status");
    render();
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

function bindEvents() {
  document.getElementById("toggle-left-btn")?.addEventListener("click", () => {
    state.showLeft = !state.showLeft;
    render();
  });
  document.getElementById("toggle-right-btn")?.addEventListener("click", () => {
    state.showRight = !state.showRight;
    render();
  });
  document.getElementById("theme-toggle-btn")?.addEventListener("click", toggleTheme);
  document.getElementById("palette-btn")?.addEventListener("click", () => {
    state.paletteOpen = true;
    state.paletteQuery = "";
    render();
    document.getElementById("palette-input")?.focus();
  });
  document.getElementById("new-chat-btn")?.addEventListener("click", () => void handleNewChat());

  document.querySelectorAll<HTMLElement>("[data-nav]").forEach((el) => {
    el.addEventListener("click", () => switchView(el.dataset.nav as ViewName));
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
        }
        render();
      } catch (err: any) {
        showToast(String(err), true);
      }
    });
  });

  document.getElementById("qr-backdrop")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) {
      state.qrModalOpen = false;
      render();
    }
  });
  document.getElementById("qr-close-btn")?.addEventListener("click", () => {
    state.qrModalOpen = false;
    render();
  });
  document.getElementById("qr-regen-btn")?.addEventListener("click", () => void openQRModal());
  document.getElementById("qr-revoke-btn")?.addEventListener("click", async () => {
    try {
      const msg = await invoke<string>("revoke_companion_token");
      showToast(msg);
      void openQRModal();
    } catch (e: any) {
      showToast(String(e), true);
    }
  });

  // Palette events
  document.getElementById("palette-backdrop")?.addEventListener("click", (e) => {
    if (e.target === e.currentTarget) {
      state.paletteOpen = false;
      render();
    }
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
        if (cmds[0]) {
          state.paletteOpen = false;
          cmds[0].run();
        }
      }
    });
  }
  document.querySelectorAll<HTMLElement>("[data-palette-idx]").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = Number(el.dataset.paletteIdx);
      const cmds = paletteCommands();
      state.paletteOpen = false;
      cmds[idx]?.run();
    });
  });

  // Chat composer & actions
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

  const steerInput = document.getElementById("steer-input") as HTMLInputElement | null;
  if (steerInput) {
    steerInput.addEventListener("input", () => (state.chat.steerText = steerInput.value));
    steerInput.addEventListener("keydown", async (e) => {
      if (e.key === "Enter" && steerInput.value.trim() && state.activeRunId) {
        const msg = steerInput.value.trim();
        state.chat.steerText = "";
        steerInput.value = "";
        await steerChatRun(state.activeRunId, msg, state.chat.activeProfile).catch((err) => showToast(String(err), true));
        showToast("Consigne envoyée");
      }
    });
  }
  document.getElementById("steer-send-btn")?.addEventListener("click", async () => {
    if (!state.chat.steerText.trim() || !state.activeRunId) return;
    const msg = state.chat.steerText.trim();
    state.chat.steerText = "";
    render();
    await steerChatRun(state.activeRunId, msg, state.chat.activeProfile).catch((err) => showToast(String(err), true));
    showToast("Consigne envoyée");
  });

  document.getElementById("effort-select")?.addEventListener("change", (e) => {
    state.chat.reasoningEffort = (e.target as HTMLSelectElement).value;
    localStorage.setItem("mox_effort", state.chat.reasoningEffort);
  });
  document.getElementById("profile-select")?.addEventListener("change", async (e) => {
    state.chat.activeProfile = (e.target as HTMLSelectElement).value;
    localStorage.setItem("mox_profile", state.chat.activeProfile);
    state.activeSession = null;
    state.chat.messages = [];
    await refreshSessions();
    render();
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
          const uploaded = await apiRequest<ArtifactDTO>("POST", "/api/artifacts/upload", {
            filename: file.name,
            base64Data: b64,
          });
          state.chat.draftText = `${state.chat.draftText ? state.chat.draftText + "\n" : ""}Analyse le fichier ${uploaded.name}`;
          showToast(`Importé : ${uploaded.name}`);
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
        const raw = decodeURIComponent(escape(atob(el.dataset.copyB64!)));
        await navigator.clipboard.writeText(raw);
        showToast("Code copié");
      } catch {
        showToast("Copie impossible", true);
      }
    });
  });
  document.querySelectorAll<HTMLElement>("[data-copy-msg]").forEach((el) => {
    el.addEventListener("click", async () => {
      const msg = state.chat.messages.find((m) => m.id === el.dataset.copyMsg);
      if (!msg) return;
      await navigator.clipboard.writeText(msg.content);
      showToast("Réponse copiée");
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
        showToast(res.message || "Mémorisé");
      } catch (err: any) {
        showToast(String(err), true);
      }
    });
  });
  document.querySelectorAll<HTMLElement>("[data-approval-choice]").forEach((el) => {
    el.addEventListener("click", async () => {
      const ap = state.chat.pendingApproval;
      if (!ap) return;
      const choice = el.dataset.approvalChoice!;
      try {
        await respondApproval(ap.runId, ap.requestId, choice, state.chat.activeProfile);
        state.chat.pendingApproval = null;
        render();
      } catch (err: any) {
        showToast(String(err), true);
      }
    });
  });

  // Inbox events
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
      state.chat.draftText = `À propos de "${n.title}" (${n.message}) : `;
      switchView("chat");
      document.getElementById("composer-input")?.focus();
    });
  });
  document.querySelectorAll<HTMLElement>("[data-notif-archive]").forEach((el) => {
    el.addEventListener("click", async () => {
      const id = Number(el.dataset.notifArchive);
      await apiRequest("PATCH", `/api/notifications/${id}`, { status: "archived" });
      await refreshInbox();
    });
  });

  // Brain events
  const bs = document.getElementById("brain-search") as HTMLInputElement | null;
  bs?.addEventListener("input", () => (state.panels.brainQuery = bs.value));
  bs?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") void refreshBrain();
  });
  document.getElementById("brain-search-btn")?.addEventListener("click", () => void refreshBrain());
  document.getElementById("brain-add-btn")?.addEventListener("click", async () => {
    const subj = (document.getElementById("brain-new-subject") as HTMLInputElement)?.value.trim() || "Note MOX";
    const content = (document.getElementById("brain-new-content") as HTMLInputElement)?.value.trim();
    if (!content) return;
    await apiRequest("POST", "/api/brain/memories", { kind: "fact", subject: subj, content, tags: "mox", importance: 6 });
    showToast("Souvenir enregistré");
    void refreshBrain();
  });
  document.querySelectorAll<HTMLElement>("[data-brain-del]").forEach((el) => {
    el.addEventListener("click", async () => {
      await apiRequest("DELETE", `/api/brain/memories/${el.dataset.brainDel}`);
      void refreshBrain();
    });
  });
  document.getElementById("brain-forget-topic")?.addEventListener("click", async () => {
    const topic = window.prompt("Quel sujet oublier ?");
    if (!topic?.trim()) return;
    const res = await apiRequest<{ message: string }>("POST", "/api/brain/forget-topic", { query: topic.trim() });
    showToast(res.message);
    void refreshBrain();
  });
  document.getElementById("brain-export")?.addEventListener("click", async () => {
    try {
      const data = await apiGetBinaryBase64("/api/brain/export");
      const path = await saveBase64File("mox-cerveau-export.md", data);
      showToast(`Exporté : ${path}`);
    } catch (e: any) {
      showToast(String(e), true);
    }
  });

  // Crons events
  document.getElementById("crons-refresh")?.addEventListener("click", () => void refreshCrons());
  document.querySelectorAll<HTMLElement>("[data-cron-toggle]").forEach((el) => {
    el.addEventListener("click", async () => {
      const id = el.dataset.cronToggle!;
      const enabled = el.dataset.cronEnabled === "1";
      await apiRequest("POST", `/api/crons/${encodeURIComponent(id)}/toggle`, { enabled });
      void refreshCrons();
    });
  });
  document.querySelectorAll<HTMLElement>("[data-cron-run]").forEach((el) => {
    el.addEventListener("click", async () => {
      const res = await apiRequest<{ message: string }>("POST", `/api/crons/${encodeURIComponent(el.dataset.cronRun!)}/run`, {});
      showToast(res.message || "Routine lancée");
    });
  });
  document.querySelectorAll<HTMLElement>("[data-cron-del]").forEach((el) => {
    el.addEventListener("click", async () => {
      await apiRequest("DELETE", `/api/crons/${encodeURIComponent(el.dataset.cronDel!)}`);
      void refreshCrons();
    });
  });

  // Sentinel events
  document.getElementById("sentinel-refresh")?.addEventListener("click", () => void refreshSentinel());
  document.querySelectorAll<HTMLSelectElement>("[data-sentinel-pattern]").forEach((sel) => {
    sel.addEventListener("change", async () => {
      await apiRequest("POST", "/api/sentinel/rules", {
        toolPattern: sel.dataset.sentinelPattern,
        accessLevel: sel.dataset.sentinelLevel,
        policy: sel.value,
        note: sel.dataset.sentinelNote || "",
      });
      showToast("Règle Sentinel mise à jour");
    });
  });

  // Media events
  document.querySelectorAll<HTMLElement>("[data-media-tier]").forEach((el) => {
    el.addEventListener("click", () => {
      state.panels.mediaTier = el.dataset.mediaTier as "fast" | "ultra";
      render();
    });
  });
  document.querySelectorAll<HTMLElement>("[data-media-mode]").forEach((el) => {
    el.addEventListener("click", () => {
      state.panels.mediaMode = el.dataset.mediaMode as "generate" | "edit";
      render();
    });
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
    state.panels.mediaResultMessage = "Génération locale en cours…";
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
      if (res.imageBase64) {
        state.panels.mediaResultB64 = res.imageBase64;
      } else if (res.artifact?.name) {
        state.panels.mediaResultB64 = await apiGetBinaryBase64(`/api/artifacts/file/${encodeURIComponent(res.artifact.name)}`);
      }
      if (!res.ok) showToast(res.message, true);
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
    showToast(`Enregistré : ${path}`);
  });
  document.getElementById("media-restore-llm")?.addEventListener("click", async () => {
    const res = await apiRequest<{ message: string }>("POST", "/api/media/restore-llm", {});
    showToast(res.message);
    void refreshMedia();
  });

  // Browser events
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

  const insp = document.querySelector(".inspector");
  if (insp && !state.paletteOpen) {
    // Only bind inspector events without touching composer/focus
  }
}

function updateInspectorOnly() {
  const insp = document.querySelector(".inspector");
  if (!insp) return;
  insp.innerHTML = renderInspector(state.panels);
  bindInspectorEvents();
}

function bindInspectorEvents() {
  document.getElementById("gpu-slider")?.addEventListener("change", async (e) => {
    const percent = Number((e.target as HTMLInputElement).value);
    const res = await apiRequest<{ message: string }>("POST", "/api/deck/gpu-share", { percent });
    showToast(res.message);
    await refreshSnapshot();
    updateInspectorOnly();
  });
  document.getElementById("insp-splash-unload")?.addEventListener("click", async () => {
    const res = await apiRequest<{ message: string }>("POST", "/api/deck/splash/unload", {});
    showToast(res.message);
    await refreshSnapshot();
    updateInspectorOnly();
  });
  document.getElementById("insp-splash-restart")?.addEventListener("click", async () => {
    const res = await apiRequest<{ message: string }>("POST", "/api/deck/splash/restart", {});
    showToast(res.message);
  });
  document.getElementById("insp-gw-restart")?.addEventListener("click", async () => {
    const res = await apiRequest<{ message: string }>("POST", "/api/deck/gateway/restart", {});
    showToast(res.message);
  });
  document.getElementById("insp-pair-qr")?.addEventListener("click", () => void openQRModal());
  document.querySelectorAll<HTMLElement>("[data-insp-notif]").forEach((el) => {
    el.addEventListener("click", () => switchView("inbox"));
  });
  document.querySelectorAll<HTMLElement>("[data-dl-artifact]").forEach((el) => {
    el.addEventListener("click", async () => {
      const name = el.dataset.dlArtifact!;
      try {
        const b64 = await apiGetBinaryBase64(`/api/artifacts/file/${encodeURIComponent(name)}`);
        const path = await saveBase64File(name, b64);
        showToast(`Téléchargé : ${path}`);
      } catch (e: any) {
        showToast(String(e), true);
      }
    });
  });
}

// Global keyboard shortcuts (OpenCode × Antigravity ergonomics)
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
    void handleNewChat();
  } else if (mod && e.key.toLowerCase() === "b") {
    e.preventDefault();
    state.showLeft = !state.showLeft;
    render();
  } else if (mod && e.key.toLowerCase() === "j") {
    e.preventDefault();
    state.showRight = !state.showRight;
    render();
  } else if (e.key === "Escape") {
    if (state.qrModalOpen) {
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

// Live timer tick without full DOM re-render
window.setInterval(() => {
  if (!state.chat.isStreaming || !state.chat.streamingStartedAt) return;
  const label = formatTimer(state.chat.streamingStartedAt);
  document.querySelectorAll<HTMLElement>("[data-live-timer]").forEach((el) => {
    el.textContent = label;
  });
}, 500);

async function boot() {
  render();
  await onRunEvent(({ run_id, event }) => handleRunEvent(run_id, event));
  await listen("mox://open-qr", () => void openQRModal());
  await Promise.all([refreshSnapshot(), refreshSessions(), refreshInbox(), refreshArtifacts()]);
  render();

  window.setInterval(async () => {
    await refreshSnapshot();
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
