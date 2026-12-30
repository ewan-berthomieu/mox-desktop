import type { ApprovalDTO, MessageDTO, ProjectDTO, ToolCallDTO } from "../api";
import { getLang, t, type Lang } from "../i18n";
import { escapeHtml, formatTimer, humanizeToolName, renderMarkdown } from "../markdown";

export type ComposerDropdown = "effort" | "profile" | "workspace" | null;

export interface ChatViewState {
  messages: MessageDTO[];
  isStreaming: boolean;
  streamingStartedAt: number | null;
  commentary: string;
  pendingApproval: ApprovalDTO | null;
  reasoningEffort: string;
  activeProfile: string;
  draftText: string;
  steerText: string;
  attachedImageDataUrl: string | null;
  attachedFileName: string | null;
  hostName: string;
  isOnline: boolean;
  activeWorkspace: ProjectDTO | null;
  workspaces: ProjectDTO[];
  isNewDraft: boolean;
  openDropdown?: ComposerDropdown;
  expandedThinking: Set<string>;
  expandedToolGroups: Set<string>;
  expandedTools: Set<string>;
}

const SVG_CHEVRON_DOWN = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>`;
const SVG_CHEVRON_UP = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10l4-4 4 4"/></svg>`;
const SVG_CHECK = `<svg class="mox-dd-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3.5 8.5 6.5 11.5 12.5 4.5"/></svg>`;
const SVG_EFFORT = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v2M8 11.5v2M2.5 8h2M11.5 8h2M4.1 4.1l1.4 1.4M10.5 10.5l1.4 1.4M11.9 4.1l-1.4 1.4M5.5 10.5l-1.4 1.4"/><circle cx="8" cy="8" r="2"/></svg>`;
const SVG_PROFILE = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5.5" r="2.5"/><path d="M3 13.5c.8-2.3 2.7-3.5 5-3.5s4.2 1.2 5 3.5"/></svg>`;
const SVG_PLAYGROUND = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.5"/><path d="M2.5 8h11M8 2.5a8.5 8.5 0 0 1 0 11M8 2.5a8.5 8.5 0 0 0 0 11"/></svg>`;
const SVG_FOLDER = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14 12.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3.3l1.3 1.7H13a1 1 0 0 1 1 1z"/></svg>`;
const SVG_PLUS = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="8" y1="3.5" x2="8" y2="12.5"/><line x1="3.5" y1="8" x2="12.5" y2="8"/></svg>`;
const SVG_SEND = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="12.5" x2="8" y2="3.5"/><polyline points="4 7.5 8 3.5 12 7.5"/></svg>`;
const SVG_STOP = `<svg viewBox="0 0 16 16" fill="currentColor"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>`;
const SVG_IMAGE = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="width:12px;height:12px;flex-shrink:0"><rect x="2" y="2.5" width="12" height="11" rx="2"/><circle cx="5.8" cy="6" r="1.1"/><path d="M14 10.5l-3.2-3.2L4 13.5"/></svg>`;

function chevronIcon(expanded: boolean): string {
  return `<span style="display:inline-flex;width:12px;height:12px;color:var(--text-dim)">${expanded ? SVG_CHEVRON_UP : SVG_CHEVRON_DOWN}</span>`;
}

function getLiveStatusLabel(state: ChatViewState, lang: Lang): string {
  const lastAssistant = [...state.messages].reverse().find((m) => m.role === "assistant");
  if (lastAssistant) {
    const runningTool = [...lastAssistant.toolCalls].reverse().find((tc) => tc.status === "running");
    if (runningTool) {
      return t("chat_live_running_tool", { tool: humanizeToolName(runningTool.name, lang) }, lang);
    }
    if (state.commentary) return state.commentary;
    if (lastAssistant.content.trim().length > 0) return t("chat_live_writing", undefined, lang);
  } else if (state.commentary) {
    return state.commentary;
  }
  return t("chat_live_thinking", undefined, lang);
}

function renderToolRow(tc: ToolCallDTO, expanded: boolean, lang: Lang): string {
  const label = escapeHtml(humanizeToolName(tc.name, lang));
  const statusText =
    tc.status === "running"
      ? t("chat_status_running", undefined, lang)
      : tc.status === "failed"
        ? t("chat_status_failed", undefined, lang)
        : t("chat_status_ok", undefined, lang);
  const bodyParts: string[] = [];
  if (tc.name) bodyParts.push(escapeHtml(tc.name));
  if (tc.argsPreview) bodyParts.push(`args: ${escapeHtml(tc.argsPreview)}`);
  if (tc.resultPreview) bodyParts.push(`result: ${escapeHtml(tc.resultPreview)}`);
  const body = bodyParts.length ? bodyParts.join("\n\n") : escapeHtml(t("none_details", undefined, lang));

  return `
    <div class="disclosure">
      <button class="disclosure-head" data-toggle-tool="${escapeHtml(tc.id)}">
        <span class="tool-chip">
          ${tc.status === "running" ? `<span class="spinner"></span>` : ""}
          <span>${label}</span>
        </span>
        <span class="row">
          <span class="tool-status ${tc.status}">${escapeHtml(statusText)}</span>
          ${chevronIcon(expanded)}
        </span>
      </button>
      ${expanded ? `<div class="disclosure-body">${body}</div>` : ""}
    </div>
  `;
}

function renderMessage(
  msg: MessageDTO,
  isLastStreaming: boolean,
  state: ChatViewState,
  lang: Lang
): string {
  if (msg.role === "user") {
    const imgBadge = msg.hasImage
      ? `<div class="msg-user-img">${SVG_IMAGE}<span>${escapeHtml(t("chat_attached_image", undefined, lang))}</span></div>`
      : "";
    return `<div class="msg-user">${imgBadge}<div class="msg-user-text">${escapeHtml(msg.content)}</div></div>`;
  }

  const thinkExpanded = state.expandedThinking.has(msg.id);
  const thinkingHtml = msg.reasoning
    ? `
      <div class="disclosure">
        <button class="disclosure-head" data-toggle-think="${escapeHtml(msg.id)}">
          <span>${escapeHtml(t("chat_reasoning", undefined, lang))}</span>
          ${chevronIcon(thinkExpanded)}
        </button>
        ${thinkExpanded ? `<div class="disclosure-body">${escapeHtml(msg.reasoning)}</div>` : ""}
      </div>
    `
    : "";

  let toolsHtml = "";
  if (msg.toolCalls.length > 0) {
    const allDone = !isLastStreaming && msg.toolCalls.every((tc) => tc.status === "completed");
    if (allDone && msg.toolCalls.length > 1) {
      const groupOpen = state.expandedToolGroups.has(msg.id);
      toolsHtml = `
        <div class="disclosure">
          <button class="disclosure-head" data-toggle-tool-group="${escapeHtml(msg.id)}">
            <span class="tool-chip">
              <span class="tool-status completed">${escapeHtml(t("chat_status_ok", undefined, lang))}</span>
              <span>${escapeHtml(t("chat_actions_done", { count: msg.toolCalls.length }, lang))}</span>
            </span>
            ${chevronIcon(groupOpen)}
          </button>
          ${
            groupOpen
              ? `<div style="padding:8px;display:flex;flex-direction:column;gap:6px;">${msg.toolCalls
                  .map((tc) => renderToolRow(tc, state.expandedTools.has(tc.id), lang))
                  .join("")}</div>`
              : ""
          }
        </div>
      `;
    } else {
      toolsHtml = `<div class="tool-list">${msg.toolCalls
        .map((tc) => renderToolRow(tc, state.expandedTools.has(tc.id), lang))
        .join("")}</div>`;
    }
  }

  const proseHtml = msg.content.trim()
    ? `<div class="prose">${renderMarkdown(msg.content, lang)}</div>
       <div class="msg-actions">
         <button class="btn sm" data-copy-msg="${escapeHtml(msg.id)}">${escapeHtml(t("copy", undefined, lang))}</button>
         <button class="btn sm" data-save-brain="${escapeHtml(msg.id)}">${escapeHtml(t("chat_remember", undefined, lang))}</button>
       </div>`
    : "";

  return `
    <div class="msg-assistant">
      ${thinkingHtml}
      ${toolsHtml}
      ${proseHtml}
    </div>
  `;
}

function renderEffortDropdown(state: ChatViewState, lang: Lang): string {
  const isOpen = state.openDropdown === "effort";
  const options = [
    { val: "none", label: t("chat_effort_none", undefined, lang) },
    { val: "low", label: t("chat_effort_low", undefined, lang) },
    { val: "medium", label: t("chat_effort_medium", undefined, lang) },
    { val: "high", label: t("chat_effort_high", undefined, lang) },
    { val: "xhigh", label: t("chat_effort_xhigh", undefined, lang) },
  ];
  const current = options.find((o) => o.val === state.reasoningEffort) ?? options[1];

  return `
    <div class="mox-dd ${isOpen ? "open" : ""}" data-dd="effort">
      <button type="button" class="mox-dd-btn" data-dd-trigger="effort" aria-expanded="${isOpen ? "true" : "false"}" title="${escapeHtml(t("chat_effort_title", undefined, lang))}">
        ${SVG_EFFORT}
        <span class="mox-dd-label">${escapeHtml(current.label)}</span>
        <span class="mox-dd-chev">${SVG_CHEVRON_DOWN}</span>
      </button>
      <div class="mox-dd-menu ${isOpen ? "open" : ""}" ${isOpen ? "" : "hidden"}>
        ${options
          .map((o) => {
            const active = o.val === state.reasoningEffort;
            return `<button type="button" class="mox-dd-item ${active ? "active" : ""}" data-dd-effort="${escapeHtml(o.val)}">
              <span class="mox-dd-item-left">${SVG_EFFORT}<span class="mox-dd-item-text">${escapeHtml(o.label)}</span></span>
              ${active ? SVG_CHECK : ""}
            </button>`;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderProfileDropdown(state: ChatViewState, lang: Lang): string {
  const isOpen = state.openDropdown === "profile";
  const options = [
    { val: "default", label: t("chat_profile_default", undefined, lang) },
    { val: "discord-projet", label: t("chat_profile_discord", undefined, lang) },
  ];
  const current = options.find((o) => o.val === state.activeProfile) ?? options[0];

  return `
    <div class="mox-dd ${isOpen ? "open" : ""}" data-dd="profile">
      <button type="button" class="mox-dd-btn" data-dd-trigger="profile" aria-expanded="${isOpen ? "true" : "false"}" title="${escapeHtml(t("chat_profile_title", undefined, lang))}">
        ${SVG_PROFILE}
        <span class="mox-dd-label">${escapeHtml(current.label)}</span>
        <span class="mox-dd-chev">${SVG_CHEVRON_DOWN}</span>
      </button>
      <div class="mox-dd-menu ${isOpen ? "open" : ""}" ${isOpen ? "" : "hidden"}>
        ${options
          .map((o) => {
            const active = o.val === state.activeProfile;
            return `<button type="button" class="mox-dd-item ${active ? "active" : ""}" data-dd-profile="${escapeHtml(o.val)}">
              <span class="mox-dd-item-left">${SVG_PROFILE}<span class="mox-dd-item-text">${escapeHtml(o.label)}</span></span>
              ${active ? SVG_CHECK : ""}
            </button>`;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderWorkspaceDropdown(state: ChatViewState, lang: Lang): string {
  const ws = state.activeWorkspace;
  if (!state.isNewDraft) {
    return ws
      ? `<button type="button" class="ctx-pill ws clickable" id="composer-ws-open" title="${escapeHtml(ws.path)}">${SVG_FOLDER}<span>${escapeHtml(ws.name)}</span></button>`
      : `<span class="ctx-pill">${SVG_PLAYGROUND}<span>${escapeHtml(t("chat_pg_badge", undefined, lang))}</span></span>`;
  }

  const isOpen = state.openDropdown === "workspace";
  const triggerIcon = ws ? SVG_FOLDER : SVG_PLAYGROUND;
  const triggerLabel = ws ? ws.name : t("chat_pg_badge", undefined, lang);

  return `
    <div class="mox-dd ${isOpen ? "open" : ""}" data-dd="workspace">
      <button type="button" class="mox-dd-btn" data-dd-trigger="workspace" aria-expanded="${isOpen ? "true" : "false"}" title="${escapeHtml(t("chat_context_title", undefined, lang))}">
        ${triggerIcon}
        <span class="mox-dd-label">${escapeHtml(triggerLabel)}</span>
        <span class="mox-dd-chev">${SVG_CHEVRON_DOWN}</span>
      </button>
      <div class="mox-dd-menu ${isOpen ? "open" : ""}" ${isOpen ? "" : "hidden"}>
        <button type="button" class="mox-dd-item ${!ws ? "active" : ""}" data-dd-workspace="">
          <span class="mox-dd-item-left">${SVG_PLAYGROUND}<span class="mox-dd-item-text">${escapeHtml(t("chat_context_playground", undefined, lang))}</span></span>
          ${!ws ? SVG_CHECK : ""}
        </button>
        ${state.workspaces
          .map((p) => {
            const active = ws?.id === p.id;
            return `<button type="button" class="mox-dd-item ${active ? "active" : ""}" data-dd-workspace="${escapeHtml(p.id)}" title="${escapeHtml(p.path)}">
              <span class="mox-dd-item-left">${SVG_FOLDER}<span class="mox-dd-item-text">${escapeHtml(p.name)}</span></span>
              ${active ? SVG_CHECK : ""}
            </button>`;
          })
          .join("")}
        <div class="mox-dd-sep"></div>
        <button type="button" class="mox-dd-item" data-dd-workspace="__new__">
          <span class="mox-dd-item-left">${SVG_PLUS}<span class="mox-dd-item-text">${escapeHtml(t("chat_context_new_project", undefined, lang))}</span></span>
        </button>
      </div>
    </div>
  `;
}

export function renderChatView(state: ChatViewState): string {
  const lang = getLang();

  const approvalHtml = state.pendingApproval
    ? `
      <div class="approval-card">
        <div class="row between">
          <strong style="color:var(--warn)">${escapeHtml(t("chat_approval_required", undefined, lang))}</strong>
          <span class="tag warn">${escapeHtml(state.pendingApproval.requestId)}</span>
        </div>
        ${state.pendingApproval.description ? `<div style="font-size:12.5px">${escapeHtml(state.pendingApproval.description)}</div>` : ""}
        ${state.pendingApproval.command ? `<pre class="approval-cmd">${escapeHtml(state.pendingApproval.command)}</pre>` : ""}
        <div class="row">
          ${state.pendingApproval.choices
            .map((choice) => {
              const label =
                choice === "once"
                  ? t("chat_approval_once", undefined, lang)
                  : choice === "session"
                    ? t("chat_approval_session", undefined, lang)
                    : choice === "deny"
                      ? t("chat_approval_deny", undefined, lang)
                      : choice;
              const cls = choice === "deny" ? "btn sm danger" : "btn sm primary";
              return `<button class="${cls}" data-approval-choice="${escapeHtml(choice)}">${escapeHtml(label)}</button>`;
            })
            .join("")}
        </div>
      </div>
    `
    : "";

  const liveCardHtml = state.isStreaming
    ? `
      <div class="live-card" id="live-status-card">
        <div class="live-card-left">
          <span class="spinner" style="color:var(--accent)"></span>
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(getLiveStatusLabel(state, lang))}</span>
        </div>
        <span class="live-timer" data-live-timer>${state.streamingStartedAt ? formatTimer(state.streamingStartedAt) : "0:00"}</span>
      </div>
    `
    : "";

  const ws = state.activeWorkspace;
  const suggestions = ws
    ? [
        {
          title: t("sug_ws_1_title", undefined, lang),
          desc: t("sug_ws_1_desc", undefined, lang),
          prompt: t("sug_ws_1_prompt", undefined, lang),
        },
        {
          title: t("sug_ws_2_title", undefined, lang),
          desc: t("sug_ws_2_desc", undefined, lang),
          prompt: t("sug_ws_2_prompt", undefined, lang),
        },
        {
          title: t("sug_ws_3_title", undefined, lang),
          desc: t("sug_ws_3_desc", undefined, lang),
          prompt: t("sug_ws_3_prompt", undefined, lang),
        },
      ]
    : [
        {
          title: t("sug_pg_1_title", undefined, lang),
          desc: t("sug_pg_1_desc", undefined, lang),
          prompt: t("sug_pg_1_prompt", undefined, lang),
        },
        {
          title: t("sug_pg_2_title", undefined, lang),
          desc: t("sug_pg_2_desc", undefined, lang),
          prompt: t("sug_pg_2_prompt", undefined, lang),
        },
        {
          title: t("sug_pg_3_title", undefined, lang),
          desc: t("sug_pg_3_desc", undefined, lang),
          prompt: t("sug_pg_3_prompt", undefined, lang),
        },
      ];

  const suggestionsHtml = suggestions
    .map(
      (s) => `
      <button class="suggestion-card" data-suggestion="${escapeHtml(s.prompt)}">
        <div class="suggestion-title">${escapeHtml(s.title)}</div>
        <div class="suggestion-desc">${escapeHtml(s.desc)}</div>
      </button>
    `
    )
    .join("");

  const bodyHtml =
    state.messages.length === 0
      ? `
        <div class="empty-state">
          <div class="empty-logo">${ws ? escapeHtml(ws.name) : escapeHtml(t("app_name", undefined, lang))}</div>
          <div class="empty-context-line">${
            ws
              ? `<span class="ctx-pill ws">${SVG_FOLDER}<span>${escapeHtml(t("chat_ws_badge", undefined, lang))}</span></span><span class="ctx-path" title="${escapeHtml(ws.path)}">${escapeHtml(ws.path)}</span>`
              : `<span class="ctx-pill">${SVG_PLAYGROUND}<span>${escapeHtml(t("chat_pg_badge", undefined, lang))}</span></span><span>${escapeHtml(t("chat_pg_subtitle", undefined, lang))}</span>`
          }</div>
          <div class="empty-sub">${
            state.isOnline
              ? escapeHtml(t("chat_connected_local", { host: state.hostName || "Mac" }, lang))
              : escapeHtml(t("chat_server_offline", undefined, lang))
          }</div>
          <div class="suggestion-grid">
            ${suggestionsHtml}
          </div>
        </div>
      `
      : state.messages
          .map((m, idx) => renderMessage(m, state.isStreaming && idx === state.messages.length - 1, state, lang))
          .join("");

  const steerHtml = state.isStreaming
    ? `
      <div class="steer-bar">
        <input class="steer-input" id="steer-input" placeholder="${escapeHtml(t("chat_steer_placeholder", undefined, lang))}" value="${escapeHtml(state.steerText)}" />
        <button class="btn sm" id="steer-send-btn">${escapeHtml(t("chat_steer_btn", undefined, lang))}</button>
      </div>
    `
    : "";

  const attachHtml = state.attachedImageDataUrl
    ? `
      <div class="attached-preview">
        <img src="${state.attachedImageDataUrl}" alt="${escapeHtml(t("chat_attachment_alt", undefined, lang))}" />
        <span style="flex:1">${escapeHtml(state.attachedFileName || t("chat_attached_image", undefined, lang))}</span>
        <button class="btn sm" id="clear-attachment-btn">${escapeHtml(t("remove", undefined, lang))}</button>
      </div>
    `
    : "";

  return `
    <div class="chat-scroll" id="chat-scroll">
      <div class="chat-container">
        ${bodyHtml}
        ${approvalHtml}
        ${liveCardHtml}
        <div id="chat-bottom"></div>
      </div>
    </div>
    <div class="composer-wrap">
      <div class="composer-inner">
        ${steerHtml}
        ${attachHtml}
        <div class="composer-box">
          <textarea class="composer-textarea" id="composer-input" rows="1" placeholder="${escapeHtml(t("chat_composer_placeholder", undefined, lang))}">${escapeHtml(state.draftText)}</textarea>
          <div class="composer-bar">
            <div class="composer-controls">
              <button type="button" class="icon-btn bordered" id="attach-btn" title="${escapeHtml(t("chat_attach_title", undefined, lang))}">${SVG_PLUS}</button>
              <input type="file" id="attach-file-input" style="display:none" accept="image/*,.pdf,.txt,.md,.json,.csv" />
              ${renderEffortDropdown(state, lang)}
              ${renderProfileDropdown(state, lang)}
              ${renderWorkspaceDropdown(state, lang)}
            </div>
            <div class="row">
              ${
                state.isStreaming
                  ? `<button type="button" class="send-btn stop" id="stop-btn">${SVG_STOP}<span>${escapeHtml(t("chat_stop", undefined, lang))}</span><span class="kbd" style="border-color:rgba(255,255,255,0.28);color:#fff;background:transparent">Esc</span></button>`
                  : `<button type="button" class="send-btn" id="send-btn">${SVG_SEND}<span>${escapeHtml(t("chat_send", undefined, lang))}</span></button>`
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
