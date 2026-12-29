import { Marked } from "marked";

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const markedInstance = new Marked({
  breaks: true,
  gfm: true,
  renderer: {
    code({ text, lang }) {
      const language = escapeHtml((lang || "text").trim());
      const escaped = escapeHtml(text);
      const b64 = btoa(unescape(encodeURIComponent(text)));
      return `<div class="code-block"><div class="code-header"><span>${language}</span><button class="code-copy" data-copy-b64="${b64}">Copier</button></div><pre><code>${escaped}</code></pre></div>`;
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

export function renderMarkdown(raw: string): string {
  const result = markedInstance.parse(raw || "");
  return typeof result === "string" ? result : "";
}

export function humanizeToolName(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("brain_recall") || n.includes("brain_search")) return "Recherche mémoire";
  if (n.includes("brain_remember")) return "Enregistrement mémoire";
  if (n.includes("brain_forget")) return "Archivage mémoire";
  if (n.includes("brain_link")) return "Lien graphe mémoire";
  if (n.includes("mail")) return "Lecture / tri mails";
  if (n.includes("terminal") || n.includes("shell") || n.includes("exec")) return "Commande terminal";
  if (n.includes("file") || n.includes("read") || n.includes("write")) return "Fichiers";
  if (n.includes("browser") || n.includes("web") || n.includes("search")) return "Recherche web";
  if (n.includes("calendar")) return "Calendrier";
  if (n.includes("reminder")) return "Rappels";
  if (n.includes("location")) return "Position GPS";
  if (n.includes("contact")) return "Contacts";
  if (n.includes("secret")) return "Coffre de secrets";
  if (n.includes("vm110")) return "Pont VM 110";
  return name;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function formatRelativeTime(isoOrDate: string | number | Date): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return "";
  const diffS = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffS < 60) return "à l'instant";
  const diffM = Math.floor(diffS / 60);
  if (diffM < 60) return `il y a ${diffM} min`;
  const diffH = Math.floor(diffM / 60);
  if (diffH < 24) return `il y a ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  return `il y a ${diffD} j`;
}

export function formatTimer(startedAtMs: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
