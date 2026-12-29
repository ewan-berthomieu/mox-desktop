import type { ApprovalDTO, MessageDTO, ProjectDTO, ToolCallDTO } from "../api";
import { escapeHtml, formatTimer, humanizeToolName, renderMarkdown } from "../markdown";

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
  expandedThinking: Set<string>;
  expandedToolGroups: Set<string>;
  expandedTools: Set<string>;
}

function getLiveStatusLabel(state: ChatViewState): string {
  const lastAssistant = [...state.messages].reverse().find((m) => m.role === "assistant");
  if (lastAssistant) {
    const runningTool = [...lastAssistant.toolCalls].reverse().find((t) => t.status === "running");
    if (runningTool) return `En cours : ${humanizeToolName(runningTool.name)}…`;
    if (state.commentary) return state.commentary;
    if (lastAssistant.content.trim().length > 0) return "MOX rédige…";
  } else if (state.commentary) {
    return state.commentary;
  }
  return "MOX réfléchit…";
}

function renderToolRow(tc: ToolCallDTO, expanded: boolean): string {
  const label = escapeHtml(humanizeToolName(tc.name));
  const statusText = tc.status === "running" ? "en cours" : tc.status === "failed" ? "erreur" : "ok";
  const bodyParts: string[] = [];
  if (tc.name) bodyParts.push(escapeHtml(tc.name));
  if (tc.argsPreview) bodyParts.push(`args: ${escapeHtml(tc.argsPreview)}`);
  if (tc.resultPreview) bodyParts.push(`result: ${escapeHtml(tc.resultPreview)}`);
  const body = bodyParts.length ? bodyParts.join("\n\n") : "Aucun détail.";

  return `
    <div class="disclosure">
      <button class="disclosure-head" data-toggle-tool="${escapeHtml(tc.id)}">
        <span class="tool-chip">
          ${tc.status === "running" ? `<span class="spinner"></span>` : ""}
          <span>${label}</span>
        </span>
        <span class="row">
          <span class="tool-status ${tc.status}">${statusText}</span>
          <span>${expanded ? "⌃" : "⌄"}</span>
        </span>
      </button>
      ${expanded ? `<div class="disclosure-body">${body}</div>` : ""}
    </div>
  `;
}

function renderMessage(msg: MessageDTO, isLastStreaming: boolean, state: ChatViewState): string {
  if (msg.role === "user") {
    return `
      <div class="msg-user">
        ${msg.hasImage ? `<div class="msg-user-img">Image jointe</div>` : ""}
        <div>${escapeHtml(msg.content)}</div>
      </div>
    `;
  }

  const thinkExpanded = state.expandedThinking.has(msg.id);
  const thinkingHtml = msg.reasoning
    ? `
      <div class="disclosure">
        <button class="disclosure-head" data-toggle-think="${escapeHtml(msg.id)}">
          <span>Réflexion</span>
          <span>${thinkExpanded ? "⌃" : "⌄"}</span>
        </button>
        ${thinkExpanded ? `<div class="disclosure-body">${escapeHtml(msg.reasoning)}</div>` : ""}
      </div>
    `
    : "";

  let toolsHtml = "";
  if (msg.toolCalls.length > 0) {
    const allDone = !isLastStreaming && msg.toolCalls.every((t) => t.status === "completed");
    if (allDone && msg.toolCalls.length > 1) {
      const groupOpen = state.expandedToolGroups.has(msg.id);
      toolsHtml = `
        <div class="disclosure">
          <button class="disclosure-head" data-toggle-tool-group="${escapeHtml(msg.id)}">
            <span class="tool-chip">
              <span class="tool-status completed">ok</span>
              <span>${msg.toolCalls.length} actions effectuées</span>
            </span>
            <span>${groupOpen ? "⌃" : "⌄"}</span>
          </button>
          ${
            groupOpen
              ? `<div style="padding:8px;display:flex;flex-direction:column;gap:6px;">${msg.toolCalls
                  .map((tc) => renderToolRow(tc, state.expandedTools.has(tc.id)))
                  .join("")}</div>`
              : ""
          }
        </div>
      `;
    } else {
      toolsHtml = `<div class="tool-list">${msg.toolCalls
        .map((tc) => renderToolRow(tc, state.expandedTools.has(tc.id)))
        .join("")}</div>`;
    }
  }

  const proseHtml = msg.content.trim()
    ? `<div class="prose">${renderMarkdown(msg.content)}</div>
       <div class="msg-actions">
         <button class="btn sm" data-copy-msg="${escapeHtml(msg.id)}">Copier</button>
         <button class="btn sm" data-save-brain="${escapeHtml(msg.id)}">Mémoriser</button>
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

export function renderChatView(state: ChatViewState): string {
  const approvalHtml = state.pendingApproval
    ? `
      <div class="approval-card">
        <div class="row between">
          <strong style="color:var(--warn)">Approbation requise</strong>
          <span class="tag warn">${escapeHtml(state.pendingApproval.requestId)}</span>
        </div>
        ${state.pendingApproval.description ? `<div style="font-size:12.5px">${escapeHtml(state.pendingApproval.description)}</div>` : ""}
        ${state.pendingApproval.command ? `<pre class="approval-cmd">${escapeHtml(state.pendingApproval.command)}</pre>` : ""}
        <div class="row">
          ${state.pendingApproval.choices
            .map((choice) => {
              const label =
                choice === "once" ? "Autoriser 1×" : choice === "session" ? "Session" : choice === "deny" ? "Refuser" : choice;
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
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(getLiveStatusLabel(state))}</span>
        </div>
        <span class="live-timer" data-live-timer>${state.streamingStartedAt ? formatTimer(state.streamingStartedAt) : "0:00"}</span>
      </div>
    `
    : "";

  const ws = state.activeWorkspace;
  const suggestionsHtml = ws
    ? `
        <button class="suggestion-card" data-suggestion="Analyse la structure de ce projet et résume son architecture.">
          <div class="suggestion-title">Analyser le projet</div>
          <div class="suggestion-desc">Architecture & fichiers clés</div>
        </button>
        <button class="suggestion-card" data-suggestion="Liste les fichiers importants et explique comment lancer ou compiler ce projet.">
          <div class="suggestion-title">Prise en main</div>
          <div class="suggestion-desc">Build, tests & commandes</div>
        </button>
        <button class="suggestion-card" data-suggestion="Vérifie l'état actuel du projet et propose les améliorations prioritaires.">
          <div class="suggestion-title">Revue & prochaines étapes</div>
          <div class="suggestion-desc">Qualité, bugs & roadmap</div>
        </button>
      `
    : `
        <button class="suggestion-card" data-suggestion="Fais-moi un bilan rapide de ma journée, mes rappels et mes priorités.">
          <div class="suggestion-title">Bilan du jour</div>
          <div class="suggestion-desc">Rappels, tâches et priorités</div>
        </button>
        <button class="suggestion-card" data-suggestion="Résume mes dernières factures et dépenses importantes.">
          <div class="suggestion-title">Factures & budget</div>
          <div class="suggestion-desc">Dernières dépenses détectées</div>
        </button>
        <button class="suggestion-card" data-suggestion="Quels sont mes mails urgents ou importants à traiter ?">
          <div class="suggestion-title">Mails importants</div>
          <div class="suggestion-desc">Tri Outlook en cours</div>
        </button>
      `;

  const bodyHtml =
    state.messages.length === 0
      ? `
        <div class="empty-state">
          <div class="empty-logo">${ws ? escapeHtml(ws.name) : "MOX"}</div>
          <div class="empty-context-line">${
            ws
              ? `<span class="ctx-pill ws">Workspace</span><span class="ctx-path" title="${escapeHtml(ws.path)}">${escapeHtml(ws.path)}</span>`
              : `<span class="ctx-pill">Playground</span><span>Conversation libre sans dossier projet</span>`
          }</div>
          <div class="empty-sub">${state.isOnline ? `Connecté à ${escapeHtml(state.hostName || "ton Mac")} · 100 % local` : "Serveur local MOX hors ligne"}</div>
          <div class="suggestion-grid">
            ${suggestionsHtml}
          </div>
        </div>
      `
      : state.messages
          .map((m, idx) => renderMessage(m, state.isStreaming && idx === state.messages.length - 1, state))
          .join("");

  const steerHtml = state.isStreaming
    ? `
      <div class="steer-bar">
        <input class="steer-input" id="steer-input" placeholder="Réorienter MOX en cours de route…" value="${escapeHtml(state.steerText)}" />
        <button class="btn sm" id="steer-send-btn">Réorienter</button>
      </div>
    `
    : "";

  const attachHtml = state.attachedImageDataUrl
    ? `
      <div class="attached-preview">
        <img src="${state.attachedImageDataUrl}" alt="pièce jointe" />
        <span style="flex:1">${escapeHtml(state.attachedFileName || "Image jointe")}</span>
        <button class="btn sm" id="clear-attachment-btn">Retirer</button>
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
          <textarea class="composer-textarea" id="composer-input" rows="1" placeholder="Écrire à MOX… (⌘K palette · Esc stop)">${escapeHtml(state.draftText)}</textarea>
          <div class="composer-bar">
            <div class="composer-controls">
              <button class="icon-btn bordered" id="attach-btn" title="Joindre une image ou un fichier">+</button>
              <input type="file" id="attach-file-input" style="display:none" accept="image/*,.pdf,.txt,.md,.json,.csv" />
              <select class="pill-select" id="effort-select" title="Effort de réflexion">
                <option value="none" ${state.reasoningEffort === "none" ? "selected" : ""}>Direct</option>
                <option value="low" ${state.reasoningEffort === "low" ? "selected" : ""}>Low</option>
                <option value="medium" ${state.reasoningEffort === "medium" ? "selected" : ""}>Medium</option>
                <option value="high" ${state.reasoningEffort === "high" ? "selected" : ""}>High</option>
                <option value="xhigh" ${state.reasoningEffort === "xhigh" ? "selected" : ""}>XHigh</option>
              </select>
              <select class="pill-select" id="profile-select" title="Profil Hermes">
                <option value="default" ${state.activeProfile === "default" ? "selected" : ""}>Principal</option>
                <option value="discord-projet" ${state.activeProfile === "discord-projet" ? "selected" : ""}>discord-projet</option>
              </select>
              ${
                state.isNewDraft
                  ? `<select class="pill-select workspace-select" id="composer-workspace-select" title="Contexte de la nouvelle conversation">
                      <option value="" ${!ws ? "selected" : ""}>✦ Playground (sans dossier)</option>
                      ${state.workspaces
                        .map(
                          (p) => `<option value="${escapeHtml(p.id)}" ${ws?.id === p.id ? "selected" : ""}>📁 ${escapeHtml(p.name)}</option>`
                        )
                        .join("")}
                      <option value="__new__">+ Ouvrir / créer un projet…</option>
                    </select>`
                  : ws
                    ? `<button class="ctx-pill ws clickable" id="composer-ws-open" title="${escapeHtml(ws.path)}">📁 ${escapeHtml(ws.name)}</button>`
                    : `<span class="ctx-pill">✦ Playground</span>`
              }
            </div>
            <div class="row">
              ${
                state.isStreaming
                  ? `<button class="send-btn stop" id="stop-btn">■ Stop <span style="opacity:.8;font-weight:400">Esc</span></button>`
                  : `<button class="send-btn" id="send-btn">↑ Envoyer</button>`
              }
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
