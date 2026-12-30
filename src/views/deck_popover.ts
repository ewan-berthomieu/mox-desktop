import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { apiRequest, fetchDeckFull, setPowerMode, type DeckFullStateDTO } from "../api";
import { getLang, setLang, t, translateBackendToast, translateThermal, type Lang } from "../i18n";
import { escapeHtml } from "../markdown";

export interface TelemetryHistory {
  cpu: number[];
  gpu: number[];
  ram: number[];
  decode: number[];
  watts: number[];
}

export function pushHistory(arr: number[], val: number, maxLen = 36) {
  arr.push(Number.isFinite(val) ? val : 0);
  if (arr.length > maxLen) arr.splice(0, arr.length - maxLen);
}

export function renderSparkline(
  values: number[],
  color: string,
  maxVal?: number,
  height = 28
): string {
  const w = 160;
  const h = height;
  if (values.length < 2) {
    return `<svg class="sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px">
      <line x1="0" y1="${h - 2}" x2="${w}" y2="${h - 2}" stroke="${color}" stroke-opacity="0.25" stroke-width="1.5" stroke-dasharray="3 3"/>
    </svg>`;
  }
  const mx = Math.max(maxVal ?? 1, ...values, 1);
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => {
    const x = (i * step).toFixed(1);
    const y = (h - 2 - (Math.min(Math.max(v, 0), mx) / mx) * (h - 4)).toFixed(1);
    return `${x},${y}`;
  });
  const line = pts.join(" ");
  const area = `0,${h} ${line} ${w},${h}`;
  return `<svg class="sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px">
    <polygon points="${area}" fill="${color}" fill-opacity="0.14"/>
    <polyline points="${line}" fill="none" stroke="${color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

const SVG_RESTART = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7"/><polyline points="13.5 2.5 13.5 5.5 10.5 5.5"/></svg>`;
const SVG_SETTINGS = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.2"/><path d="M13.1 10a1.1 1.1 0 0 0 .2 1.2l.04.04a1.33 1.33 0 1 1-1.88 1.88l-.04-.04a1.1 1.1 0 0 0-1.2-.2 1.1 1.1 0 0 0-.67 1.01v.11a1.33 1.33 0 1 1-2.66 0v-.06a1.1 1.1 0 0 0-.72-1.01 1.1 1.1 0 0 0-1.2.2l-.04.04a1.33 1.33 0 1 1-1.88-1.88l.04-.04a1.1 1.1 0 0 0 .2-1.2 1.1 1.1 0 0 0-1.01-.67h-.06a1.33 1.33 0 1 1 0-2.66h.06a1.1 1.1 0 0 0 1.01-.72 1.1 1.1 0 0 0-.2-1.2l-.04-.04a1.33 1.33 0 1 1 1.88-1.88l.04.04a1.1 1.1 0 0 0 1.2.2h.05a1.1 1.1 0 0 0 .67-1.01v-.06a1.33 1.33 0 1 1 2.66 0v.06a1.1 1.1 0 0 0 .67 1.01 1.1 1.1 0 0 0 1.2-.2l.04-.04a1.33 1.33 0 1 1 1.88 1.88l-.04.04a1.1 1.1 0 0 0-.2 1.2v.05a1.1 1.1 0 0 0 1.01.67h.06a1.33 1.33 0 1 1 0 2.66h-.06a1.1 1.1 0 0 0-1.01.67z"/></svg>`;
const SVG_POWER = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M8 2.5v5"/><path d="M11.6 4.4a5.2 5.2 0 1 1-7.2 0"/></svg>`;

export function initDeckPopover() {
  document.documentElement.dataset.theme = localStorage.getItem("mox_theme") || "dark";
  document.documentElement.dataset.accent = localStorage.getItem("mox_accent") || "cobalt";
  document.documentElement.lang = getLang();
  document.body.classList.add("deck-mode");

  const history: TelemetryHistory = { cpu: [], gpu: [], ram: [], decode: [], watts: [] };
  let full: DeckFullStateDTO | null = null;
  let toast = "";
  let toastTimer: number | null = null;

  function setToast(msg: string) {
    toast = msg;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast = "";
      draw();
    }, 2400);
    draw();
  }

  function statusMeta(f: DeckFullStateDTO | null, lang: Lang) {
    if (!f) return { color: "var(--text-dim)", label: t("popover_connecting", undefined, lang) };
    if (!f.snapshot.gatewayRunning) return { color: "var(--warn)", label: t("popover_paused", undefined, lang) };
    if (f.snapshot.splashUnloaded) return { color: "var(--text-muted)", label: t("deck_status_unloaded", undefined, lang) };
    if (!f.snapshot.splashHealthy) return { color: "var(--warn)", label: t("deck_status_offline", undefined, lang) };
    if (f.ecoForced) return { color: "var(--text-muted)", label: t("popover_eco", undefined, lang) };
    return { color: "var(--ok)", label: t("popover_active", undefined, lang) };
  }

  function draw() {
    const lang = getLang();
    const app = document.getElementById("app")!;
    const s = full?.snapshot;
    const p = full?.power;
    const ch = full?.channels;
    const st = statusMeta(full, lang);
    const modelShort = s?.activeModel
      ? s.activeModel.length > 26
        ? `${s.activeModel.slice(0, 25)}…`
        : s.activeModel
      : "—";
    const powerTitle = !p?.valid
      ? s?.onAC
        ? t("popover_ac", undefined, lang)
        : t("popover_battery", undefined, lang)
      : p.bypassActive
        ? t("popover_power_bypass", { pct: p.percent }, lang)
        : p.onAC
          ? t("popover_power_charge", { pct: p.percent }, lang)
          : t("popover_power_batt", { pct: p.percent }, lang);
    const ramPct = s && s.ramTotalGB > 0 ? Math.round((s.ramUsedGB / s.ramTotalGB) * 100) : 0;
    const mode = full?.powerPolicy.mode || "auto";
    const acShare = full?.powerPolicy.acGpuShare ?? 100;
    const infLabel = !s?.splashHealthy
      ? t("deck_status_offline", undefined, lang)
      : full?.inferenceActive
        ? t("popover_inferring", undefined, lang)
        : t("popover_idle", undefined, lang);
    const decMax = Math.max(200, ...history.decode) * 1.1;
    const wattsMax = Math.max(25, ...history.watts) * 1.25;
    const gbUnit = t("deck_unit_gb", undefined, lang);
    const thermalLabel = translateThermal(s?.thermalLabel || "Nominal", lang);

    app.innerHTML = `
      <div class="deck-shell">
        <div class="deck-header">
          <div class="deck-brand">
            <span class="deck-logo">M</span>
            <div style="min-width:0">
              <div class="deck-title">${escapeHtml(t("popover_title", undefined, lang))}</div>
              <div class="deck-sub">${escapeHtml(modelShort)} · ${escapeHtml(t("popover_mem_count", { count: s?.brainTotal ?? 0 }, lang))}</div>
            </div>
          </div>
          <span class="deck-status-pill" style="--st:${st.color}">
            <span class="deck-dot"></span>${escapeHtml(st.label)}
          </span>
        </div>

        <div class="deck-card">
          <div class="row between" style="margin-bottom:6px">
            <span class="deck-card-title">${escapeHtml(t("deck_inference_engine", { engine: s?.activeEngine || "Splash" }, lang))}</span>
            <span style="font-size:10.5px;font-weight:600;color:${s?.splashHealthy ? "var(--ok)" : "var(--warn)"}">${escapeHtml(infLabel)}</span>
          </div>
          <div class="deck-mini-grid">
            <div class="deck-mini"><span class="l">${escapeHtml(t("deck_decode_live", undefined, lang))}</span><span class="v c-accent">${s?.decodeTokS ? `${Math.round(s.decodeTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">${escapeHtml(t("deck_prefill_live", undefined, lang))}</span><span class="v">${s?.prefillTokS ? `${Math.round(s.prefillTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">TTFT</span><span class="v">${s?.ttftMs ? `${Math.round(s.ttftMs)} ms` : "—"}</span></div>
            <div class="deck-mini"><span class="l">${escapeHtml(t("deck_decode_avg", undefined, lang))}</span><span class="v c-accent">${s?.decodeAvgTokS ? `${Math.round(s.decodeAvgTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">${escapeHtml(t("deck_prefill_avg", undefined, lang))}</span><span class="v">${s?.prefillAvgTokS ? `${Math.round(s.prefillAvgTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">ITL</span><span class="v">${s?.itlMs ? `${s.itlMs.toFixed(1)} ms` : "—"}</span></div>
          </div>
          <div style="margin-top:6px">${renderSparkline(history.decode, "#3b82f6", decMax, 28)}</div>
        </div>

        <div class="deck-tri">
          <div class="deck-tile">
            <div class="deck-tile-top"><span>${escapeHtml(t("deck_cpu", undefined, lang))}</span><strong>${s ? `${Math.round(s.cpuPercent)}%` : "—"}</strong></div>
            <div class="deck-tile-sub">${escapeHtml(t("popover_mac_global", undefined, lang))}</div>
            ${renderSparkline(history.cpu, "#60a5fa", 100, 24)}
          </div>
          <div class="deck-tile">
            <div class="deck-tile-top"><span>${escapeHtml(t("deck_gpu", undefined, lang))}</span><strong>${s ? `${Math.round(s.gpuPercent)}%` : "—"}</strong></div>
            <div class="deck-tile-sub">${s ? escapeHtml(t("popover_cap_short", { pct: s.gpuShare }, lang)) : "—"}</div>
            ${renderSparkline(history.gpu, "#a78bfa", 100, 24)}
          </div>
          <div class="deck-tile">
            <div class="deck-tile-top"><span>RAM</span><strong>${s ? `${Math.round(s.ramUsedGB)} ${escapeHtml(gbUnit)}` : "—"}</strong></div>
            <div class="deck-tile-sub">${s ? `${ramPct}% / ${Math.round(s.ramTotalGB)} ${escapeHtml(gbUnit)}` : "—"}</div>
            ${renderSparkline(history.ram, "#34d399", s?.ramTotalGB || 48, 24)}
          </div>
        </div>

        <div class="deck-card deck-power-row">
          <div style="min-width:0;flex:1">
            <div class="deck-power-title">${escapeHtml(powerTitle)}</div>
            <div class="deck-power-sub">${p?.systemLoadWatts.toFixed(1) ?? "0.0"} W · ${escapeHtml(thermalLabel)} · ${escapeHtml(t("popover_cycles_short", { n: p?.cycleCount ?? 0 }, lang))} · ${s?.gpuMemGB.toFixed(1) ?? "0.0"} ${escapeHtml(t("popover_vram", undefined, lang))}</div>
          </div>
          <div style="width:82px;flex-shrink:0">${renderSparkline(history.watts, "#f59e0b", wattsMax, 22)}</div>
        </div>

        <div class="deck-channels">
          <span class="deck-ch-pill ${ch?.imessageOk ? "ok" : ""}"><span class="deck-dot"></span>iMessage</span>
          <span class="deck-ch-pill ${ch?.whatsappOk ? "ok" : ""}"><span class="deck-dot"></span>WhatsApp</span>
          <span class="deck-ch-pill ${ch?.discordOk ? "ok" : ""}"><span class="deck-dot"></span>Discord</span>
        </div>

        <div class="deck-seg-wrap">
          <div class="row between" style="font-size:10.5px;color:var(--text-muted)">
            <span>${escapeHtml(t("popover_gpu_cap", undefined, lang))}</span>
            <span style="font-family:var(--mono);font-weight:600;font-variant-numeric:tabular-nums">${escapeHtml(t("popover_limit", { pct: s?.gpuShare ?? 100 }, lang))}</span>
          </div>
          <div class="deck-seg">
            <button class="${mode === "auto" ? "active" : ""}" data-deck-mode="auto">${escapeHtml(t("popover_mode_auto", undefined, lang))}</button>
            <button class="${mode === "eco" ? "active" : ""}" data-deck-mode="eco">${escapeHtml(t("popover_mode_eco", undefined, lang))}</button>
            <button class="${mode === "perf" ? "active" : ""}" data-deck-mode="perf">${escapeHtml(t("popover_mode_perf", { pct: acShare }, lang))}</button>
          </div>
        </div>

        <button class="btn primary deck-open-btn" id="deck-open-main">${escapeHtml(t("popover_open_mox", undefined, lang))}</button>

        ${toast ? `<div class="deck-toast">${escapeHtml(toast)}</div>` : ""}

        <div class="deck-footer">
          <button class="btn sm" id="deck-unload">${escapeHtml(s?.splashUnloaded ? t("popover_load", undefined, lang) : t("popover_unload", undefined, lang))}</button>
          <button class="btn sm" id="deck-restart-splash" title="${escapeHtml(t("deck_restart_splash", undefined, lang))}">${SVG_RESTART}</button>
          <div style="flex:1"></div>
          <button class="btn sm" id="deck-open-settings">${SVG_SETTINGS}<span>${escapeHtml(t("view_settings", undefined, lang))}</span></button>
          <button class="btn sm ghost-danger" id="deck-quit" title="${escapeHtml(t("popover_quit_title", undefined, lang))}">${SVG_POWER}</button>
        </div>
      </div>
    `;

    document.querySelectorAll<HTMLElement>("[data-deck-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const m = btn.dataset.deckMode as "auto" | "eco" | "perf";
        try {
          const res = await setPowerMode(m);
          setToast(translateBackendToast(res.message, getLang()));
          await poll();
        } catch (e: any) {
          setToast(String(e));
        }
      });
    });

    document.getElementById("deck-open-main")?.addEventListener("click", () => {
      void invoke("open_main_window", { view: null });
    });
    document.getElementById("deck-open-settings")?.addEventListener("click", () => {
      void invoke("open_main_window", { view: "settings" });
    });
    document.getElementById("deck-unload")?.addEventListener("click", async () => {
      try {
        const res = await apiRequest<{ message: string }>("POST", "/api/deck/splash/unload", {});
        setToast(translateBackendToast(res.message, getLang()));
        await poll();
      } catch (e: any) {
        setToast(String(e));
      }
    });
    document.getElementById("deck-restart-splash")?.addEventListener("click", async () => {
      try {
        const res = await apiRequest<{ message: string }>("POST", "/api/deck/splash/restart", {});
        setToast(translateBackendToast(res.message, getLang()));
      } catch (e: any) {
        setToast(String(e));
      }
    });
    document.getElementById("deck-quit")?.addEventListener("click", () => {
      void invoke("quit_app");
    });
  }

  async function poll() {
    try {
      const f = await fetchDeckFull();
      full = f;
      pushHistory(history.cpu, f.snapshot.cpuPercent);
      pushHistory(history.gpu, f.snapshot.gpuPercent);
      pushHistory(history.ram, f.snapshot.ramUsedGB);
      pushHistory(history.decode, f.snapshot.decodeTokS ?? f.snapshot.decodeAvgTokS ?? 0);
      pushHistory(history.watts, f.power.systemLoadWatts);
      draw();
    } catch {
      draw();
    }
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") void invoke("hide_deck_window");
  });

  void listen("mox://deck-opened", () => {
    document.documentElement.dataset.theme = localStorage.getItem("mox_theme") || "dark";
    document.documentElement.dataset.accent = localStorage.getItem("mox_accent") || "cobalt";
    document.documentElement.lang = getLang();
    void poll();
  });
  void listen<string>("mox://theme-changed", (e) => {
    if (e.payload) document.documentElement.dataset.theme = e.payload;
  });
  void listen<string | { lang?: string }>("mox://lang-changed", (e) => {
    const nextLang =
      typeof e.payload === "string"
        ? e.payload
        : (e.payload as { lang?: string } | null)?.lang;
    if (nextLang === "fr" || nextLang === "en") {
      setLang(nextLang);
    } else {
      document.documentElement.lang = getLang();
    }
    draw();
  });

  draw();
  void poll();
  window.setInterval(() => {
    if (document.visibilityState === "visible") void poll();
  }, 2000);
}
