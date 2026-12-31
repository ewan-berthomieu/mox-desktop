import { Marked } from "marked";
import { getLang, t, type Lang } from "./i18n";

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const markedByLang = new Map<Lang, Marked>();

interface ImmichCard {
  id: string;
  type?: string;
  date?: string;
  city?: string;
  caption?: string;
  timecode?: number | null;
  snippet?: string;
  immich_url?: string;
  immichUrl?: string;
}

export function formatTimecode(sec?: number | null): string {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return "";
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function renderImmichGallery(rawJson: string, lang: Lang): string | null {
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const cards = (parsed as ImmichCard[]).filter((c) => c && typeof c.id === "string" && c.id.length > 0);
    if (!cards.length) return null;
    const html = cards
      .slice(0, 12)
      .map((c) => {
        const isVideo = (c.type || "").toUpperCase() === "VIDEO";
        const tcNum = typeof c.timecode === "number" && c.timecode >= 0 ? c.timecode : null;
        const tcText = isVideo && tcNum !== null ? formatTimecode(tcNum) : "";
        const meta = [c.date || "", c.city || ""].filter(Boolean).join(" · ");
        const url = c.immich_url || c.immichUrl || "";
        const safeUrl = url && /^https?:\/\//i.test(url) ? url : "";
        const caption = c.caption || "";
        const snippet = c.snippet || "";
        return `<button type="button" class="mox-immich-card"
          data-immich-id="${escapeHtml(c.id)}"
          data-immich-type="${isVideo ? "VIDEO" : "IMAGE"}"
          data-immich-timecode="${tcNum !== null ? String(tcNum) : ""}"
          data-immich-url="${escapeHtml(safeUrl)}"
          data-immich-caption="${escapeHtml(caption)}"
          data-immich-meta="${escapeHtml(meta)}"
          data-immich-snippet="${escapeHtml(snippet)}">
          <div class="mox-immich-thumb-wrap">
            <img class="mox-immich-thumb" data-immich-thumb-id="${escapeHtml(c.id)}" alt="${escapeHtml(caption)}" loading="lazy" />
            <span class="mox-immich-loading">${escapeHtml(t("immich_loading", undefined, lang))}</span>
            ${
              isVideo
                ? `<span class="mox-immich-video-badge"><svg viewBox="0 0 16 16" fill="currentColor"><path d="M5 3.5l7.5 4.5L5 12.5V3.5z"/></svg>${tcText ? `<span>${escapeHtml(tcText)}</span>` : `<span>VIDEO</span>`}</span>`
                : ""
            }
          </div>
          <div class="mox-immich-body">
            ${meta ? `<div class="mox-immich-meta">${escapeHtml(meta)}</div>` : ""}
            ${caption ? `<div class="mox-immich-caption">${escapeHtml(caption)}</div>` : ""}
            ${snippet ? `<div class="mox-immich-snippet">${escapeHtml(snippet)}</div>` : ""}
          </div>
        </button>`;
      })
      .join("");
    return `<div class="mox-immich-grid">${html}</div>`;
  } catch {
    return null;
  }
}

function getMarkedInstance(lang: Lang): Marked {
  const existing = markedByLang.get(lang);
  if (existing) return existing;

  const copyLabel = escapeHtml(t("copy", undefined, lang));
  const instance = new Marked({
    breaks: true,
    gfm: true,
    renderer: {
      code({ text, lang: codeLang }) {
        const cleanLang = (codeLang || "text").trim().toLowerCase();
        if (cleanLang === "mox-immich") {
          const gallery = renderImmichGallery(text, lang);
          if (gallery) return gallery;
        }
        const language = escapeHtml(cleanLang || "text");
        const escaped = escapeHtml(text);
        const b64 = btoa(unescape(encodeURIComponent(text)));
        return `<div class="code-block"><div class="code-header"><span>${language}</span><button class="code-copy" data-copy-b64="${b64}">${copyLabel}</button></div><pre><code>${escaped}</code></pre></div>`;
      },
      html({ text }) {
        return escapeHtml(text);
      },
      link({ href, text }) {
        const safeHref = href && /^https?:\/\//i.test(href) ? escapeHtml(href) : "#";
        return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${text}</a>`;
      },
    },
  });

  markedByLang.set(lang, instance);
  return instance;
}

export function renderMarkdown(raw: string, lang: Lang = getLang()): string {
  const result = getMarkedInstance(lang).parse(raw || "");
  return typeof result === "string" ? result : "";
}

export function humanizeToolName(name: string, lang: Lang = getLang()): string {
  const n = name.toLowerCase();
  if (n.includes("brain_recall") || n.includes("brain_search")) return t("tool_brain_search", undefined, lang);
  if (n.includes("brain_remember")) return t("tool_brain_remember", undefined, lang);
  if (n.includes("brain_forget")) return t("tool_brain_forget", undefined, lang);
  if (n.includes("brain_link")) return t("tool_brain_link", undefined, lang);
  if (n.includes("mail")) return t("tool_mail", undefined, lang);
  if (n.includes("terminal") || n.includes("shell") || n.includes("exec")) return t("tool_terminal", undefined, lang);
  if (n.includes("file") || n.includes("read") || n.includes("write")) return t("tool_files", undefined, lang);
  if (n.includes("browser") || n.includes("web") || n.includes("search")) return t("tool_browser", undefined, lang);
  if (n.includes("calendar")) return t("tool_calendar", undefined, lang);
  if (n.includes("reminder")) return t("tool_reminders", undefined, lang);
  if (n.includes("location")) return t("tool_location", undefined, lang);
  if (n.includes("contact")) return t("tool_contacts", undefined, lang);
  if (n.includes("secret")) return t("tool_secret", undefined, lang);
  if (n.includes("vm110")) return t("tool_vm110", undefined, lang);
  if (n.includes("immich")) return t("tool_immich", undefined, lang);
  return name;
}

export function formatBytes(bytes: number, lang: Lang = getLang()): string {
  if (bytes < 1024) return `${bytes} ${t("bytes_b", undefined, lang)}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${t("bytes_kb", undefined, lang)}`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} ${t("bytes_mb", undefined, lang)}`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} ${t("bytes_gb", undefined, lang)}`;
}

export function formatRelativeTime(isoOrDate: string | number | Date, lang: Lang = getLang()): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "";
  const diffS = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffS < 60) return t("time_just_now", undefined, lang);
  const diffM = Math.floor(diffS / 60);
  if (diffM < 60) return t("time_min_ago", { n: diffM }, lang);
  const diffH = Math.floor(diffM / 60);
  if (diffH < 24) return t("time_h_ago", { n: diffH }, lang);
  const diffD = Math.floor(diffH / 24);
  return t("time_d_ago", { n: diffD }, lang);
}

export function formatTimer(startedAtMs: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
