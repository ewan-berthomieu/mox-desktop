import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { t } from "./i18n";

export interface DeckSnapshot {
  timestamp?: string;
  hostName: string;
  cpuPercent: number;
  gpuPercent: number;
  gpuMemGB: number;
  ramUsedGB: number;
  ramTotalGB: number;
  powerWatts: number;
  batteryPercent: number;
  onAC: boolean;
  bypassActive: boolean;
  thermalLabel: string;
  thermalWarning: boolean;
  gatewayRunning: boolean;
  splashHealthy: boolean;
  splashUnloaded: boolean;
  activeEngine: string;
  activeModel: string;
  maxContextLabel: string;
  gpuShare: number;
  decodeTokS?: number | null;
  prefillTokS?: number | null;
  ttftMs?: number | null;
  decodeAvgTokS?: number | null;
  prefillAvgTokS?: number | null;
  brainTotal: number;
  brainArchived: number;
  cronCount: number;
  companionClientsCount: number;
  itlMs?: number | null;
}

export interface PowerDetailsDTO {
  valid: boolean;
  onAC: boolean;
  percent: number;
  isCharging: boolean;
  bypassActive: boolean;
  cycleCount: number;
  adapterWatts: number;
  systemLoadWatts: number;
  systemPowerInWatts: number;
  batteryPowerWatts: number;
  voltageInV: number;
  currentInA: number;
  maxCapacityMah: number;
  designCapacityMah: number;
  healthPercent: number;
}

export interface PowerPolicyDTO {
  mode: "auto" | "eco" | "perf" | string;
  acGpuShare: number;
  highBattThreshold: number;
  highBattGpuShare: number;
  midBattThreshold: number;
  midBattGpuShare: number;
  lowBattGpuShare: number;
  hysteresis: number;
  interactiveBoostEnabled: boolean;
  autoUnloadEnabled: boolean;
  autoUnloadThreshold: number;
  keepAwakeOnBatteryWithNetwork?: boolean;
}

export interface AppConfigDTO {
  inferenceEngine: string;
  splashUrl: string;
  splashLaunchAgent: string;
  hermesAppPath: string;
  webAppUrl: string;
  appearanceMode: string;
  glassStyle: string;
  accentStyle: string;
  ambientBackdrop: boolean;
  companionEnabled: boolean;
  companionPort: number;
}

export interface ChannelsStatusDTO {
  imessageOk: boolean;
  whatsappOk: boolean;
  discordOk: boolean;
}

export interface DeckFullStateDTO {
  snapshot: DeckSnapshot;
  power: PowerDetailsDTO;
  channels: ChannelsStatusDTO;
  ecoForced: boolean;
  discordAllowedOnBattery: boolean;
  launchAtLogin: boolean;
  config: AppConfigDTO;
  powerPolicy: PowerPolicyDTO;
  companionUrls: string[];
  companionBoundHosts: string[];
  phoneConnected: boolean;
  phoneDeviceName: string;
  inferenceActive: boolean;
  keepAwakeActive?: boolean;
  networkOnline?: boolean;
}

export interface ProjectDTO {
  id: string;
  name: string;
  folderName: string;
  path: string;
  description: string;
  createdAt: string;
  exists: boolean;
  fileCount: number;
  isGitRepo: boolean;
  managed: boolean;
}

export interface AvailableFolderDTO {
  name: string;
  path: string;
  fileCount: number;
  isGitRepo: boolean;
}

export interface ProjectsListResponse {
  projectsRoot: string;
  projects: ProjectDTO[];
  availableFolders: AvailableFolderDTO[];
  sessionProjects: Record<string, string>;
}

export interface ProjectFileEntry {
  name: string;
  isDir: boolean;
  sizeBytes: number;
  path: string;
}

export interface SessionDTO {
  id: string;
  title: string;
  source: string;
  profile: string;
  model: string;
  updatedAt: string;
  messageCount: number;
  pinned: boolean;
}

export interface ToolCallDTO {
  id: string;
  name: string;
  argsPreview: string;
  resultPreview: string;
  status: "running" | "completed" | "failed";
}

export interface ApprovalDTO {
  runId: string;
  requestId: string;
  command: string;
  description: string;
  choices: string[];
}

export interface MessageDTO {
  id: string;
  role: "user" | "assistant" | string;
  content: string;
  reasoning: string;
  toolCalls: ToolCallDTO[];
  hasImage: boolean;
}

export interface NotificationDTO {
  id: number;
  title: string;
  subtitle: string;
  message: string;
  category: string;
  source: string;
  sessionId?: string | null;
  runId?: string | null;
  status: string;
  createdAt: string;
}

export interface BrainStatsDTO {
  active: number;
  archived: number;
  edges: number;
  memoryLinks?: number;
  openQuestions?: number;
  openProposals?: number;
  byKind: Record<string, number>;
}

export interface BrainEdgeDTO {
  id: number;
  src: string;
  rel: string;
  dst: string;
  evidence: string;
  confidence: number;
  createdAt: string;
}

export interface MemoryLinkDTO {
  id: number;
  srcId: number;
  srcSubject: string;
  dstId: number;
  dstSubject: string;
  rel: string;
  rationale: string;
  strength: number;
  createdAt: string;
}

export interface BrainGraphDTO {
  edges: BrainEdgeDTO[];
  memoryLinks: MemoryLinkDTO[];
}

export interface BrainQuestionDTO {
  id: number;
  question: string;
  context: string;
  category: string;
  suggestedOptions: string[];
  relatedMemoryIds: number[];
  status: string;
  answer: string;
  createdAt: string;
}

export interface ProactiveProposalDTO {
  id: number;
  title: string;
  summary: string;
  rationale: string;
  actionPlan: string;
  category: string;
  priority: number;
  status: string;
  createdAt: string;
}

export interface BrainMemoryDTO {
  id: number;
  kind: string;
  subject: string;
  content: string;
  tags: string;
  importance: number;
  source: string;
  createdAt: string;
  eventDate?: string;
}

export interface CronJobDTO {
  id: string;
  name: string;
  schedule: string;
  description: string;
  prompt: string;
  script: string;
  enabled: boolean;
  state: string;
  lastStatus: string;
  lastRun: string;
}

export interface CronCreatePayload {
  name: string;
  schedule: string;
  description?: string;
  prompt?: string;
  script?: string;
  enabled?: boolean;
}

export interface CronUpdatePayload {
  name?: string;
  schedule?: string;
  description?: string;
  prompt?: string;
  script?: string;
  enabled?: boolean;
}

export interface SentinelRuleDTO {
  toolPattern: string;
  accessLevel: string;
  policy: string;
  note: string;
  updatedAt: string;
}

export interface SentinelAuditDTO {
  id: number;
  tool: string;
  accessLevel: string;
  decision: string;
  summary: string;
  source: string;
  createdAt: string;
}

export interface ArtifactDTO {
  name: string;
  sizeBytes: number;
  mimeType: string;
  modifiedAt: string;
  urlPath: string;
}

export interface MediaStatusDTO {
  available: boolean;
  backend: string;
  detail: string;
  ultraAvailable: boolean;
  ultraModel: string;
  editAvailable: boolean;
  glimmerPaused: boolean;
  graceSecondsRemaining: number;
}

export interface MediaGenerateResponse {
  ok: boolean;
  artifact?: ArtifactDTO | null;
  message: string;
  imageBase64?: string | null;
}

export interface LiveBrowserStatusDTO {
  running: boolean;
  url: string;
  title: string;
  pausedForUser: boolean;
  hasScreenshot: boolean;
  updatedAt?: string | null;
}

export type RunEventPayload =
  | { kind: "run_started"; run_id?: string | null; session_id?: string | null }
  | { kind: "message_delta"; delta: string }
  | { kind: "thinking_delta"; delta: string }
  | { kind: "commentary"; text: string }
  | { kind: "tool_started"; id: string; name: string; args_preview: string; preview: string }
  | { kind: "tool_completed"; id: string; name: string; preview: string }
  | { kind: "tool_failed"; id: string; name: string; preview: string }
  | { kind: "subagent_start"; name: string }
  | { kind: "subagent_complete"; name: string }
  | { kind: "approval_request"; run_id: string; request_id: string; command: string; description: string; choices: string[] }
  | { kind: "approval_responded"; choice: string }
  | { kind: "run_steered"; accepted: boolean }
  | { kind: "run_completed"; final_response?: string | null; session_id?: string | null }
  | { kind: "run_failed"; message: string }
  | { kind: "run_cancelled" }
  | { kind: "unknown"; event_type: string; raw: string };

export function profilePrefix(profile: string): string {
  const p = profile.trim();
  return !p || p === "default" ? "" : `/p/${p}`;
}

export async function apiRequest<T = any>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown
): Promise<T> {
  return await invoke<T>("api_request", {
    method,
    path,
    body: body === undefined ? null : body,
  });
}

export async function apiGetBinaryBase64(path: string): Promise<string> {
  return await invoke<string>("api_get_binary_base64", { path });
}

export async function startChatRun(params: {
  sessionId: string;
  input: string;
  imageDataUrl?: string | null;
  reasoningEffort: string;
  profile: string;
  projectId?: string | null;
}): Promise<string> {
  return await invoke<string>("start_chat_run", {
    sessionId: params.sessionId,
    input: params.input,
    imageDataUrl: params.imageDataUrl ?? null,
    reasoningEffort: params.reasoningEffort,
    profile: params.profile,
    projectId: params.projectId ?? null,
  });
}

export async function stopChatRun(runId: string, profile: string): Promise<void> {
  await invoke("stop_chat_run", { runId, profile });
}

export async function steerChatRun(runId: string, message: string, profile: string): Promise<void> {
  await invoke("steer_chat_run", { runId, message, profile });
}

export async function respondApproval(
  runId: string,
  requestId: string,
  choice: string,
  profile: string
): Promise<void> {
  await invoke("respond_approval", { runId, requestId, choice, profile });
}

export async function saveBase64File(filename: string, base64Data: string): Promise<string> {
  return await invoke<string>("save_base64_file", { filename, base64Data });
}

export function onRunEvent(
  cb: (data: { run_id: string; event: RunEventPayload }) => void
): Promise<UnlistenFn> {
  return listen<{ run_id: string; event: RunEventPayload }>("mox://run-event", (e) => cb(e.payload));
}

export async function listSessions(profile = "default", limit = 60): Promise<SessionDTO[]> {
  const prefix = profilePrefix(profile);
  const [apiRes, localRes] = await Promise.all([
    apiRequest<any>("GET", `/api/hermes${prefix}/api/sessions?source=api_server&limit=${limit}`).catch(() => null),
    apiRequest<any>("GET", `/api/hermes${prefix}/api/sessions?source=local&limit=${limit}`).catch(() => null),
  ]);

  const rawRows: any[] = [
    ...(apiRes?.sessions ?? apiRes?.data ?? []),
    ...(localRes?.sessions ?? localRes?.data ?? []),
  ];

  const byId = new Map<string, SessionDTO>();
  for (const r of rawRows) {
    const id = String(r?.id ?? r?.session_id ?? "").trim();
    if (!id || byId.has(id)) continue;
    const src = String(r?.source ?? "api_server").toLowerCase();
    if (src === "cron" || src === "heartbeat" || src === "subagent") continue;
    const rawTitle = String(r?.title ?? "").trim();
    byId.set(id, {
      id,
      title: rawTitle || `Session ${id.slice(0, 8)}`,
      source: src,
      profile,
      model: String(r?.model ?? ""),
      updatedAt: String(r?.last_active ?? r?.updated_at ?? ""),
      messageCount: Number(r?.message_count ?? r?.turn_count ?? 0),
      pinned: Boolean(r?.pinned),
    });
  }

  return Array.from(byId.values()).sort((a, b) => {
    const ta = Date.parse(a.updatedAt) || 0;
    const tb = Date.parse(b.updatedAt) || 0;
    return tb - ta;
  });
}

export async function createSession(
  title?: string,
  profile = "default",
  systemPrompt?: string
): Promise<SessionDTO> {
  const payload: Record<string, unknown> = {};
  if (title) payload.title = title;
  if (systemPrompt) payload.system_prompt = systemPrompt;
  const obj = await apiRequest<any>(
    "POST",
    `/api/hermes${profilePrefix(profile)}/api/sessions`,
    payload
  );
  const row = obj?.session ?? obj;
  const id = String(row?.id ?? row?.session_id ?? "");
  if (!id) throw new Error(t("err_missing_session_id"));
  return {
    id,
    title: String(row?.title ?? title ?? t("new_session_default")),
    source: String(row?.source ?? "api_server"),
    profile,
    model: String(row?.model ?? ""),
    updatedAt: "",
    messageCount: 0,
    pinned: false,
  };
}

export async function fetchDeckFull(): Promise<DeckFullStateDTO> {
  return await apiRequest<DeckFullStateDTO>("GET", "/api/deck/full");
}

export async function saveDeckConfig(config: AppConfigDTO): Promise<{ ok: boolean; config: AppConfigDTO; message: string }> {
  return await apiRequest("POST", "/api/deck/config", config);
}

export async function savePowerPolicy(policy: PowerPolicyDTO): Promise<{ ok: boolean; powerPolicy: PowerPolicyDTO; message: string }> {
  return await apiRequest("POST", "/api/deck/power-policy", policy);
}

export async function resetPowerPolicy(): Promise<{ ok: boolean; powerPolicy: PowerPolicyDTO; message: string }> {
  return await apiRequest("POST", "/api/deck/power-policy/reset", {});
}

export async function setPowerMode(mode: "auto" | "eco" | "perf"): Promise<{ ok: boolean; powerPolicy: PowerPolicyDTO; message: string }> {
  return await apiRequest("POST", "/api/deck/power-mode", { mode });
}

export async function setEcoMode(enabled: boolean): Promise<{ ok: boolean; ecoForced: boolean; message: string }> {
  return await apiRequest("POST", "/api/deck/eco-mode", { enabled });
}

export async function setDiscordBattery(allowed: boolean): Promise<{ ok: boolean; discordAllowedOnBattery: boolean; message: string }> {
  return await apiRequest("POST", "/api/deck/discord-battery", { allowed });
}

export async function setLaunchAtLogin(enabled: boolean): Promise<{ ok: boolean; launchAtLogin: boolean; message: string }> {
  return await apiRequest("POST", "/api/deck/launch-at-login", { enabled });
}

export async function listProjects(): Promise<ProjectsListResponse> {
  return await apiRequest<ProjectsListResponse>("GET", "/api/projects");
}

export async function createProject(
  name: string,
  description?: string
): Promise<{ ok: boolean; project: ProjectDTO; message?: string }> {
  return await apiRequest("POST", "/api/projects", { name, description: description || "" });
}

export async function openExistingFolder(
  path: string
): Promise<{ ok: boolean; project: ProjectDTO; message?: string }> {
  return await apiRequest("POST", "/api/projects/open", { path });
}

export async function closeWorkspace(projectId: string): Promise<{ ok: boolean }> {
  return await apiRequest("POST", `/api/projects/${encodeURIComponent(projectId)}/close`, {});
}

export async function setProjectsRoot(path: string): Promise<{ ok: boolean; projectsRoot: string; message?: string }> {
  return await apiRequest("POST", "/api/projects/root", { path });
}

export async function bindSessionProject(sessionId: string, projectId: string | null): Promise<{ ok: boolean }> {
  return await apiRequest("POST", "/api/projects/bind", { sessionId, projectId });
}

export async function listProjectFiles(projectId: string): Promise<ProjectFileEntry[]> {
  const res = await apiRequest<{ ok: boolean; files: ProjectFileEntry[] }>(
    "GET",
    `/api/projects/${encodeURIComponent(projectId)}/files`
  );
  return res.files ?? [];
}

export async function createCron(
  payload: CronCreatePayload
): Promise<{ ok: boolean; id?: string; message?: string }>;
export async function createCron(
  name: string,
  schedule: string,
  prompt?: string,
  enabled?: boolean
): Promise<{ ok: boolean; id?: string; message?: string }>;
export async function createCron(
  nameOrPayload: string | CronCreatePayload,
  schedule?: string,
  prompt?: string,
  enabled = true
): Promise<{ ok: boolean; id?: string; message?: string }> {
  const body: CronCreatePayload =
    typeof nameOrPayload === "string"
      ? {
          name: nameOrPayload,
          schedule: schedule ?? "",
          description: "",
          prompt: prompt ?? "",
          script: "",
          enabled,
        }
      : {
          name: nameOrPayload.name,
          schedule: nameOrPayload.schedule,
          description: nameOrPayload.description ?? "",
          prompt: nameOrPayload.prompt ?? "",
          script: nameOrPayload.script ?? "",
          enabled: nameOrPayload.enabled ?? true,
        };
  return await apiRequest("POST", "/api/crons", body);
}

export async function updateCron(
  id: string,
  payload: CronUpdatePayload
): Promise<{ ok: boolean; job?: CronJobDTO; message?: string }> {
  return await apiRequest("PATCH", `/api/crons/${encodeURIComponent(id)}`, payload);
}

export async function deleteSession(sessionId: string, profile = "default"): Promise<void> {
  await apiRequest("DELETE", `/api/hermes${profilePrefix(profile)}/api/sessions/${encodeURIComponent(sessionId)}`);
}

export async function fetchSessionMessages(sessionId: string, profile = "default"): Promise<MessageDTO[]> {
  const obj = await apiRequest<any>(
    "GET",
    `/api/hermes${profilePrefix(profile)}/api/sessions/${encodeURIComponent(sessionId)}/messages`
  );
  return decodeSessionMessages(obj);
}

export function decodeSessionMessages(obj: any): MessageDTO[] {
  const rows: any[] = obj?.messages ?? obj?.data ?? [];
  const toolOutputs = new Map<string, string>();

  for (const row of rows) {
    if (String(row?.role ?? "") !== "tool") continue;
    const callId = String(row?.tool_call_id ?? row?.call_id ?? "");
    if (!callId) continue;
    let outText = "";
    if (typeof row?.content === "string") {
      outText = row.content;
    } else if (Array.isArray(row?.content)) {
      outText = row.content.map((p: any) => (typeof p?.text === "string" ? p.text : "")).filter(Boolean).join("\n");
    }
    toolOutputs.set(callId, outText.slice(0, 900));
  }

  const result: MessageDTO[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const role = String(row?.role ?? "assistant");
    if (role === "tool") continue;

    const id = row?.id != null ? String(row.id) : `msg_${i}`;
    let content = "";
    let hasImage = false;
    if (typeof row?.content === "string") {
      content = row.content;
    } else if (Array.isArray(row?.content)) {
      content = row.content
        .map((part: any) => {
          const t = String(part?.type ?? "");
          if (t === "image_url" || t === "input_image") {
            hasImage = true;
            return "";
          }
          return typeof part?.text === "string" ? part.text : "";
        })
        .filter(Boolean)
        .join("\n");
    }

    const reasoning = String(row?.reasoning ?? row?.reasoning_content ?? "");
    const tools: ToolCallDTO[] = [];
    if (Array.isArray(row?.tool_calls)) {
      for (let j = 0; j < row.tool_calls.length; j++) {
        const call = row.tool_calls[j];
        const fn = call?.function;
        const name = String(fn?.name ?? call?.name ?? "tool");
        const args = typeof fn?.arguments === "string"
          ? fn.arguments
          : typeof call?.arguments === "string"
          ? call.arguments
          : call?.arguments
          ? JSON.stringify(call.arguments)
          : "";
        const callId = String(call?.id ?? call?.call_id ?? `${id}_tc_${j}`);
        tools.push({
          id: callId,
          name,
          argsPreview: args.slice(0, 500),
          resultPreview: toolOutputs.get(callId) ?? "",
          status: "completed",
        });
      }
    }

    if (!content && !reasoning && tools.length === 0 && !hasImage) continue;

    const prev = result[result.length - 1];
    if (role === "assistant" && prev && prev.role === "assistant" && (prev.toolCalls.length > 0 || tools.length > 0)) {
      if (reasoning) prev.reasoning = prev.reasoning ? `${prev.reasoning}\n\n${reasoning}` : reasoning;
      if (tools.length > 0) prev.toolCalls.push(...tools);
      if (content) prev.content = prev.content ? `${prev.content}\n\n${content}` : content;
    } else {
      result.push({ id, role, content, reasoning, toolCalls: tools, hasImage });
    }
  }
  return result;
}
