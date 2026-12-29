import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { apiRequest, fetchDeckFull, setPowerMode, type DeckFullStateDTO } from "../api";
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

export function initDeckPopover() {
  document.documentElement.dataset.theme = localStorage.getItem("mox_theme") || "dark";
  document.documentElement.dataset.accent = localStorage.getItem("mox_accent") || "cobalt";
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

  function statusMeta(f: DeckFullStateDTO | null) {
    if (!f) return { color: "var(--text-dim)", label: "Connexion…" };
    if (!f.snapshot.gatewayRunning) return { color: "var(--warn)", label: "En pause" };
    if (f.snapshot.splashUnloaded) return { color: "var(--text-muted)", label: "Déchargé" };
    if (!f.snapshot.splashHealthy) return { color: "var(--warn)", label: "Hors ligne" };
    if (f.ecoForced) return { color: "var(--text-muted)", label: "Éco" };
    return { color: "var(--ok)", label: "Actif" };
  }

  function draw() {
    const app = document.getElementById("app")!;
    const s = full?.snapshot;
    const p = full?.power;
    const ch = full?.channels;
    const st = statusMeta(full);
    const modelShort = s?.activeModel
      ? s.activeModel.length > 26
        ? `${s.activeModel.slice(0, 25)}…`
        : s.activeModel
      : "—";
    const powerTitle = !p?.valid
      ? s?.onAC
        ? "Secteur"
        : "Batterie"
      : p.bypassActive
        ? `${p.percent}% · Bypass`
        : p.onAC
          ? `${p.percent}% · Charge`
          : `Batt. ${p.percent}%`;
    const ramPct = s && s.ramTotalGB > 0 ? Math.round((s.ramUsedGB / s.ramTotalGB) * 100) : 0;
    const mode = full?.powerPolicy.mode || "auto";
    const acShare = full?.powerPolicy.acGpuShare ?? 100;
    const infLabel = !s?.splashHealthy
      ? "Hors ligne"
      : full?.inferenceActive
        ? "Inférence"
        : "En veille";
    const decMax = Math.max(200, ...history.decode) * 1.1;
    const wattsMax = Math.max(25, ...history.watts) * 1.25;

    app.innerHTML = `
      <div class="deck-shell">
        <div class="deck-header">
          <div class="deck-brand">
            <span class="deck-logo">M</span>
            <div style="min-width:0">
              <div class="deck-title">MOX Deck</div>
              <div class="deck-sub">${escapeHtml(modelShort)} · ${s?.brainTotal ?? 0} mém.</div>
            </div>
          </div>
          <span class="deck-status-pill" style="--st:${st.color}">
            <span class="deck-dot"></span>${escapeHtml(st.label)}
          </span>
        </div>

        <div class="deck-card">
          <div class="row between" style="margin-bottom:6px">
            <span class="deck-card-title">Inférence ${escapeHtml(s?.activeEngine || "Splash")}</span>
            <span style="font-size:10.5px;font-weight:600;color:${s?.splashHealthy ? "var(--ok)" : "var(--warn)"}">${escapeHtml(infLabel)}</span>
          </div>
          <div class="deck-mini-grid">
            <div class="deck-mini"><span class="l">Decode live</span><span class="v c-accent">${s?.decodeTokS ? `${Math.round(s.decodeTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">Prefill live</span><span class="v">${s?.prefillTokS ? `${Math.round(s.prefillTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">TTFT</span><span class="v">${s?.ttftMs ? `${Math.round(s.ttftMs)} ms` : "—"}</span></div>
            <div class="deck-mini"><span class="l">Decode moy.</span><span class="v c-accent">${s?.decodeAvgTokS ? `${Math.round(s.decodeAvgTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">Prefill moy.</span><span class="v">${s?.prefillAvgTokS ? `${Math.round(s.prefillAvgTokS)} t/s` : "—"}</span></div>
            <div class="deck-mini"><span class="l">ITL</span><span class="v">${s?.itlMs ? `${s.itlMs.toFixed(1)} ms` : "—"}</span></div>
          </div>
          <div style="margin-top:6px">${renderSparkline(history.decode, "#3b82f6", decMax, 28)}</div>
        </div>

        <div class="deck-tri">
          <div class="deck-tile">
            <div class="deck-tile-top"><span>CPU</span><strong>${s ? `${Math.round(s.cpuPercent)}%` : "—"}</strong></div>
            <div class="deck-tile-sub">Mac global</div>
            ${renderSparkline(history.cpu, "#60a5fa", 100, 24)}
          </div>
          <div class="deck-tile">
            <div class="deck-tile-top"><span>GPU</span><strong>${s ? `${Math.round(s.gpuPercent)}%` : "—"}</strong></div>
            <div class="deck-tile-sub">${s ? `Plaf. ${s.gpuShare}%` : "—"}</div>
            ${renderSparkline(history.gpu, "#a78bfa", 100, 24)}
          </div>
          <div class="deck-tile">
            <div class="deck-tile-top"><span>RAM</span><strong>${s ? `${Math.round(s.ramUsedGB)} Go` : "—"}</strong></div>
            <div class="deck-tile-sub">${s ? `${ramPct}% / ${Math.round(s.ramTotalGB)} Go` : "—"}</div>
            ${renderSparkline(history.ram, "#34d399", s?.ramTotalGB || 48, 24)}
          </div>
        </div>

        <div class="deck-card deck-power-row">
          <div style="min-width:0;flex:1">
            <div class="deck-power-title">${escapeHtml(powerTitle)}</div>
            <div class="deck-power-sub">${p?.systemLoadWatts.toFixed(1) ?? "0.0"} W · ${escapeHtml(s?.thermalLabel || "Nominal")} · ${p?.cycleCount ?? 0} cyc. · ${s?.gpuMemGB.toFixed(1) ?? "0.0"} Go VRAM</div>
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
            <span>Plafond GPU Splash</span>
            <span style="font-family:var(--mono);font-weight:600">Limite : ${s?.gpuShare ?? 100}%</span>
          </div>
          <div class="deck-seg">
            <button class="${mode === "auto" ? "active" : ""}" data-deck-mode="auto">Auto</button>
            <button class="${mode === "eco" ? "active" : ""}" data-deck-mode="eco">Éco 50%</button>
            <button class="${mode === "perf" ? "active" : ""}" data-deck-mode="perf">Perf ${acShare}%</button>
          </div>
        </div>

        <button class="btn primary deck-open-btn" id="deck-open-main">Ouvrir MOX</button>

        ${toast ? `<div class="deck-toast">${escapeHtml(toast)}</div>` : ""}

        <div class="deck-footer">
          <button class="btn sm" id="deck-unload">${s?.splashUnloaded ? "Charger" : "Décharger"}</button>
          <button class="btn sm" id="deck-restart-splash" title="Redémarrer Splash">↻</button>
          <div style="flex:1"></div>
          <button class="btn sm" id="deck-open-settings">⚙ Paramètres</button>
          <button class="btn sm danger" id="deck-quit" title="Quitter complètement MOX">⏻</button>
        </div>
      </div>
    `;

    document.querySelectorAll<HTMLElement>("[data-deck-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const m = btn.dataset.deckMode as "auto" | "eco" | "perf";
        try {
          const res = await setPowerMode(m);
          setToast(res.message);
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
        setToast(res.message);
        await poll();
      } catch (e: any) {
        setToast(String(e));
      }
    });
    document.getElementById("deck-restart-splash")?.addEventListener("click", async () => {
      try {
        const res = await apiRequest<{ message: string }>("POST", "/api/deck/splash/restart", {});
        setToast(res.message);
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
    void poll();
  });
  void listen<string>("mox://theme-changed", (e) => {
    if (e.payload) document.documentElement.dataset.theme = e.payload;
  });

  draw();
  void poll();
  window.setInterval(() => {
    if (document.visibilityState === "visible") void poll();
  }, 2000);
}
