import type { DeckFullStateDTO } from "../api";
import { getLang, t, translateThermal } from "../i18n";
import { escapeHtml } from "../markdown";
import { renderSparkline, type TelemetryHistory } from "./deck_popover";

export interface DeckSettingsState {
  deckFull: DeckFullStateDTO | null;
  history: TelemetryHistory;
  projectsRoot: string;
  theme: "dark" | "light";
  accent: string;
  reasoningEffort: string;
  activeProfile: string;
  qrData: {
    svg: string;
    code: string;
    base_url: string;
    fallbacks: string[];
    expires_in: number;
    host_name: string;
  } | null;
  sentinelCount: number;
  auditCount: number;
  artifactCount: number;
  mediaReady: boolean;
}

const DS_ICONS = {
  deck: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  cpu: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>`,
  gpu: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="8" cy="12" r="2.5"/><circle cx="15.5" cy="12" r="2.5"/></svg>`,
  ram: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="10" rx="2"/><line x1="7" y1="11" x2="7" y2="13"/><line x1="12" y1="11" x2="12" y2="13"/><line x1="17" y1="11" x2="17" y2="13"/></svg>`,
  speed: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>`,
  power: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  sliders: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`,
  settings: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.63.16 1.15.61 1.38 1.22H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  palette: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
  folder: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`,
  smartphone: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`,
  layers: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
};

export function renderDeckEnergyPanel(s: DeckSettingsState): string {
  const f = s.deckFull;
  const snap = f?.snapshot;
  const p = f?.power;
  const pol = f?.powerPolicy;
  const gbUnit = t("deck_unit_gb");
  const ramPct = snap && snap.ramTotalGB > 0 ? Math.round((snap.ramUsedGB / snap.ramTotalGB) * 100) : 0;
  const decMax = Math.max(200, ...s.history.decode) * 1.1;
  const wattsMax = Math.max(30, ...s.history.watts) * 1.25;

  const statusText = snap?.splashUnloaded
    ? t("deck_status_unloaded")
    : snap?.splashHealthy
      ? t("deck_status_splash_active")
      : t("deck_status_offline");

  const powerSub = p?.bypassActive
    ? t("deck_power_bypass", { pct: p.percent })
    : p?.onAC
      ? t("deck_power_charging", { pct: p.percent })
      : t("deck_power_battery", { pct: p?.percent ?? 100 });

  return `
    <div class="panel-scroll">
      <div class="panel-inner wide">
        <div class="panel-header">
          <div class="row" style="gap:12px;align-items:center">
            <span class="icon-tile">${DS_ICONS.deck}</span>
            <div>
              <div class="panel-title">${escapeHtml(t("view_deck"))}</div>
              <div class="panel-sub">${snap ? `${escapeHtml(snap.activeEngine)} · ${escapeHtml(snap.activeModel || "—")} · ${escapeHtml(snap.maxContextLabel)}` : escapeHtml(t("deck_loading_sensors"))}</div>
            </div>
          </div>
          <div class="row">
            <span class="tag ${snap?.splashHealthy ? "ok" : "warn"}">${escapeHtml(statusText)}</span>
            <button class="btn sm" id="de-refresh">${escapeHtml(t("refresh"))}</button>
          </div>
        </div>

        <div class="hero-grid-4">
          <div class="card hero-card">
            <div class="row between">
              <div class="row" style="gap:7px">
                <span class="icon-tile">${DS_ICONS.cpu}</span>
                <span class="metric-label">${escapeHtml(t("deck_cpu"))}</span>
              </div>
              <span class="metric-val" style="font-variant-numeric:tabular-nums">${snap ? `${Math.round(snap.cpuPercent)}%` : "—"}</span>
            </div>
            <div class="metric-sub">${escapeHtml(t("deck_mac_global"))}</div>
            ${renderSparkline(s.history.cpu, "#60a5fa", 100, 34)}
          </div>

          <div class="card hero-card">
            <div class="row between">
              <div class="row" style="gap:7px">
                <span class="icon-tile">${DS_ICONS.gpu}</span>
                <span class="metric-label">${escapeHtml(t("deck_gpu"))}</span>
              </div>
              <span class="metric-val" style="font-variant-numeric:tabular-nums">${snap ? `${Math.round(snap.gpuPercent)}%` : "—"}</span>
            </div>
            <div class="metric-sub" style="font-variant-numeric:tabular-nums">${snap ? `${snap.gpuMemGB.toFixed(1)} ${escapeHtml(gbUnit)} · ${escapeHtml(t("deck_cap_short"))} ${snap.gpuShare}%` : "—"}</div>
            ${renderSparkline(s.history.gpu, "#a78bfa", 100, 34)}
          </div>

          <div class="card hero-card">
            <div class="row between">
              <div class="row" style="gap:7px">
                <span class="icon-tile">${DS_ICONS.ram}</span>
                <span class="metric-label">${escapeHtml(t("deck_ram_unified"))}</span>
              </div>
              <span class="metric-val" style="font-variant-numeric:tabular-nums">${snap ? `${snap.ramUsedGB.toFixed(1)} ${escapeHtml(gbUnit)}` : "—"}</span>
            </div>
            <div class="metric-sub" style="font-variant-numeric:tabular-nums">${snap ? escapeHtml(t("deck_ram_sub", { pct: ramPct, total: snap.ramTotalGB.toFixed(0) })) : "—"}</div>
            ${renderSparkline(s.history.ram, "#34d399", snap?.ramTotalGB || 48, 34)}
          </div>

          <div class="card hero-card">
            <div class="row between">
              <div class="row" style="gap:7px">
                <span class="icon-tile">${DS_ICONS.speed}</span>
                <span class="metric-label">${escapeHtml(t("deck_decode"))}</span>
              </div>
              <span class="metric-val" style="font-variant-numeric:tabular-nums">${snap?.decodeTokS ? `${Math.round(snap.decodeTokS)} t/s` : snap?.decodeAvgTokS ? `${Math.round(snap.decodeAvgTokS)} t/s` : "—"}</span>
            </div>
            <div class="metric-sub">${escapeHtml(t("deck_ctx_label", { ctx: snap?.maxContextLabel || "1M" }))}</div>
            ${renderSparkline(s.history.decode, "#3b82f6", decMax, 34)}
          </div>
        </div>

        <div class="two-col-grid">
          <div class="card">
            <div class="row between">
              <div class="row" style="gap:8px">
                <span class="icon-tile">${DS_ICONS.speed}</span>
                <strong>${escapeHtml(t("deck_inference_engine", { engine: snap?.activeEngine || "Splash" }))}</strong>
              </div>
              <span class="tag accent" style="font-variant-numeric:tabular-nums">${escapeHtml(t("deck_cap_badge", { pct: snap?.gpuShare ?? 100 }))}</span>
            </div>
            <div class="metric-grid cols-3">
              <div class="metric"><div class="metric-label">${escapeHtml(t("deck_decode_live"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${snap?.decodeTokS ? `${Math.round(snap.decodeTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">${escapeHtml(t("deck_prefill_live"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${snap?.prefillTokS ? `${Math.round(snap.prefillTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">${escapeHtml(t("deck_ttft_p50"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${snap?.ttftMs ? `${Math.round(snap.ttftMs)} ms` : "—"}</div></div>
              <div class="metric"><div class="metric-label">${escapeHtml(t("deck_decode_avg"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${snap?.decodeAvgTokS ? `${Math.round(snap.decodeAvgTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">${escapeHtml(t("deck_prefill_avg"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${snap?.prefillAvgTokS ? `${Math.round(snap.prefillAvgTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">${escapeHtml(t("deck_itl_p50"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${snap?.itlMs ? `${snap.itlMs.toFixed(1)} ms` : "—"}</div></div>
            </div>
          </div>

          <div class="card">
            <div class="row between">
              <div class="row" style="gap:8px">
                <span class="icon-tile">${DS_ICONS.power}</span>
                <strong>${escapeHtml(t("deck_real_power"))}</strong>
              </div>
              <div class="row" style="gap:6px">
                <span class="tag ${f?.keepAwakeActive ? "ok" : ""}">${escapeHtml(f?.keepAwakeActive ? t("deck_awake_active") : t("deck_awake_idle"))}</span>
                <span class="tag ${snap?.thermalWarning ? "warn" : ""}">${escapeHtml(translateThermal(snap?.thermalLabel || "Nominal"))}</span>
              </div>
            </div>
            <div style="font-size:24px;font-weight:650;font-variant-numeric:tabular-nums">${p?.systemLoadWatts.toFixed(2) ?? "0.00"} W</div>
            <div class="metric-sub" style="font-variant-numeric:tabular-nums">
              ${escapeHtml(powerSub)} · ${escapeHtml(t("deck_power_adapter", { watts: p?.adapterWatts ?? 0 }))}
            </div>
            ${renderSparkline(s.history.watts, "#f59e0b", wattsMax, 28)}
            <div class="row wrap" style="font-size:11.5px;color:var(--text-muted);font-variant-numeric:tabular-nums">
              <span>${escapeHtml(t("deck_power_input", { w: p?.systemPowerInWatts.toFixed(1) ?? "0.0", v: p?.voltageInV.toFixed(1) ?? "0", a: p?.currentInA.toFixed(2) ?? "0" }))}</span>
              <span>· ${escapeHtml(t("deck_power_cycles", { n: p?.cycleCount ?? 0 }))}</span>
              <span>· ${escapeHtml(t("deck_power_health", { pct: p?.healthPercent ?? 100, max: p?.maxCapacityMah ?? 0, design: p?.designCapacityMah ?? 0 }))}</span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div class="row" style="gap:8px">
              <span class="icon-tile">${DS_ICONS.sliders}</span>
              <div>
                <strong>${escapeHtml(t("deck_gpu_cap_title"))}</strong>
                <div class="metric-sub">${escapeHtml(t("deck_gpu_cap_sub"))}</div>
              </div>
            </div>
            <span class="tag accent" style="font-variant-numeric:tabular-nums">${escapeHtml(t("deck_limit_badge", { pct: snap?.gpuShare ?? 100 }))}</span>
          </div>
          <div class="deck-seg wide">
            <button class="${(pol?.mode || "auto") === "auto" ? "active" : ""}" data-de-mode="auto">${escapeHtml(t("deck_mode_auto"))}</button>
            <button class="${pol?.mode === "eco" ? "active" : ""}" data-de-mode="eco">${escapeHtml(t("deck_mode_eco"))}</button>
            <button class="${pol?.mode === "perf" ? "active" : ""}" data-de-mode="perf">${escapeHtml(t("deck_mode_perf"))}</button>
          </div>
          <div class="policy-row">
            <span>${escapeHtml(t("deck_manual_cap"))}</span>
            <input type="range" id="de-gpu-manual" min="50" max="100" step="5" value="${snap?.gpuShare ?? 100}" />
            <span class="policy-val" id="de-gpu-manual-val" style="font-variant-numeric:tabular-nums">${snap?.gpuShare ?? 100}%</span>
          </div>
        </div>

        ${
          pol
            ? `<div class="card">
                <div class="row between">
                  <strong>${escapeHtml(t("deck_battery_rules"))}</strong>
                  <div class="row">
                    <button class="btn sm" id="de-policy-reset">${escapeHtml(t("deck_reset"))}</button>
                    <button class="btn sm primary" id="de-policy-save">${escapeHtml(t("save"))}</button>
                  </div>
                </div>
                <div class="policy-grid">
                  ${policySlider("acGpuShare", t("deck_rule_ac"), pol.acGpuShare, 50, 100, 5, "%")}
                  ${policySlider("highBattGpuShare", t("deck_rule_batt_gt", { pct: pol.highBattThreshold }), pol.highBattGpuShare, 50, 100, 5, "%")}
                  ${policySlider("highBattThreshold", t("deck_rule_high_thresh"), pol.highBattThreshold, 35, 95, 1, "%")}
                  ${policySlider("midBattGpuShare", t("deck_rule_batt_range", { low: pol.midBattThreshold, high: pol.highBattThreshold }), pol.midBattGpuShare, 50, 100, 5, "%")}
                  ${policySlider("midBattThreshold", t("deck_rule_mid_thresh"), pol.midBattThreshold, 10, 55, 1, "%")}
                  ${policySlider("lowBattGpuShare", t("deck_rule_batt_le", { pct: pol.midBattThreshold }), pol.lowBattGpuShare, 50, 100, 5, "%")}
                  ${policySlider("hysteresis", t("deck_rule_hysteresis"), pol.hysteresis, 0, 15, 1, "%")}
                  ${policySlider("autoUnloadThreshold", t("deck_rule_auto_unload_thresh"), pol.autoUnloadThreshold, 5, 40, 1, "%")}
                </div>
                <div class="row wrap" style="gap:16px;padding-top:6px;border-top:1px solid var(--border)">
                  <label class="check-row"><input type="checkbox" id="de-boost" ${pol.interactiveBoostEnabled ? "checked" : ""} /> ${escapeHtml(t("deck_check_boost"))}</label>
                  <label class="check-row"><input type="checkbox" id="de-auto-unload" ${pol.autoUnloadEnabled ? "checked" : ""} /> ${escapeHtml(t("deck_check_auto_unload"))}</label>
                  <label class="check-row"><input type="checkbox" id="de-keep-awake-net" ${pol.keepAwakeOnBatteryWithNetwork !== false ? "checked" : ""} /> ${escapeHtml(t("deck_check_keep_awake_net"))}</label>
                  <label class="check-row"><input type="checkbox" id="de-discord-batt" ${f?.discordAllowedOnBattery ? "checked" : ""} /> ${escapeHtml(t("deck_check_discord_batt"))}</label>
                  <label class="check-row"><input type="checkbox" id="de-eco-forced" ${f?.ecoForced ? "checked" : ""} /> ${escapeHtml(t("deck_check_eco_forced"))}</label>
                </div>
              </div>`
            : ""
        }

        <div class="card">
          <strong style="font-size:12.5px">${escapeHtml(t("deck_quick_actions"))}</strong>
          <div class="row wrap">
            <button class="btn sm" id="de-splash-unload">${escapeHtml(snap?.splashUnloaded ? t("deck_load_llm") : t("deck_unload_llm"))}</button>
            <button class="btn sm" id="de-splash-restart">${escapeHtml(t("deck_restart_splash"))}</button>
            <button class="btn sm" id="de-gw-toggle">${escapeHtml(snap?.gatewayRunning ? t("deck_pause_gw") : t("deck_start_gw"))}</button>
            <button class="btn sm" id="de-gw-restart">${escapeHtml(t("deck_restart_gw"))}</button>
            <button class="btn sm" id="de-open-logs">${escapeHtml(t("deck_open_logs"))}</button>
            <button class="btn sm" id="de-run-doctor">${escapeHtml(t("deck_run_doctor"))}</button>
            <button class="btn sm" id="de-open-projects-dir">${escapeHtml(t("deck_open_projects"))}</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function policySlider(key: string, label: string, val: number, min: number, max: number, step: number, suffix: string): string {
  return `<div class="policy-row">
    <span>${escapeHtml(label)}</span>
    <input type="range" data-policy-key="${key}" min="${min}" max="${max}" step="${step}" value="${val}" />
    <span class="policy-val" data-policy-val="${key}" style="font-variant-numeric:tabular-nums">${val}${suffix}</span>
  </div>`;
}

export function renderSettingsPanel(s: DeckSettingsState): string {
  const f = s.deckFull;
  const cfg = f?.config;
  const urls = f?.companionUrls ?? ["http://127.0.0.1:8742"];
  const hosts = f?.companionBoundHosts ?? ["127.0.0.1"];
  const lang = getLang();

  return `
    <div class="panel-scroll">
      <div class="panel-inner wide">
        <div class="panel-header">
          <div class="row" style="gap:12px;align-items:center">
            <span class="icon-tile">${DS_ICONS.settings}</span>
            <div>
              <div class="panel-title">${escapeHtml(t("view_settings"))}</div>
              <div class="panel-sub">${escapeHtml(t("settings_sub"))}</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div>
              <strong>${escapeHtml(t("settings_launch_login_title"))}</strong>
              <div class="metric-sub">${escapeHtml(t("settings_launch_login_sub"))}</div>
            </div>
            <label class="switch-row">
              <input type="checkbox" id="set-launch-login" ${f?.launchAtLogin ? "checked" : ""} />
              <span>${escapeHtml(f?.launchAtLogin ? t("settings_enabled") : t("settings_disabled"))}</span>
            </label>
          </div>
        </div>

        <div class="card">
          <div class="row" style="gap:8px">
            <span class="icon-tile">${DS_ICONS.palette}</span>
            <strong>${escapeHtml(t("settings_appearance_title"))}</strong>
          </div>
          <div class="settings-grid">
            <label>${escapeHtml(t("settings_theme"))}</label>
            <div class="deck-seg compact cols-2" style="grid-template-columns: repeat(2, 1fr);">
              <button class="${s.theme === "dark" ? "active" : ""}" data-set-theme="dark">${escapeHtml(t("settings_theme_dark"))}</button>
              <button class="${s.theme === "light" ? "active" : ""}" data-set-theme="light">${escapeHtml(t("settings_theme_light"))}</button>
            </div>

            <label>${escapeHtml(t("settings_accent"))}</label>
            <div class="deck-seg compact">
              <button class="${s.accent === "cobalt" ? "active" : ""}" data-set-accent="cobalt">${escapeHtml(t("settings_accent_cobalt"))}</button>
              <button class="${s.accent === "emerald" ? "active" : ""}" data-set-accent="emerald">${escapeHtml(t("settings_accent_emerald"))}</button>
              <button class="${s.accent === "graphite" ? "active" : ""}" data-set-accent="graphite">${escapeHtml(t("settings_accent_graphite"))}</button>
            </div>

            <label>${escapeHtml(t("settings_language"))}</label>
            <div class="deck-seg compact" style="grid-template-columns: repeat(2, 1fr);">
              <button class="${lang === "fr" ? "active" : ""}" data-set-lang="fr">${escapeHtml(t("settings_lang_fr"))}</button>
              <button class="${lang === "en" ? "active" : ""}" data-set-lang="en">${escapeHtml(t("settings_lang_en"))}</button>
            </div>

            <label>${escapeHtml(t("settings_default_effort"))}</label>
            <select class="pill-select" id="set-effort">
              <option value="none" ${s.reasoningEffort === "none" ? "selected" : ""}>${escapeHtml(t("settings_effort_none"))}</option>
              <option value="low" ${s.reasoningEffort === "low" ? "selected" : ""}>${escapeHtml(t("settings_effort_low"))}</option>
              <option value="medium" ${s.reasoningEffort === "medium" ? "selected" : ""}>${escapeHtml(t("settings_effort_medium"))}</option>
              <option value="high" ${s.reasoningEffort === "high" ? "selected" : ""}>${escapeHtml(t("settings_effort_high"))}</option>
            </select>

            <label>${escapeHtml(t("settings_active_profile"))}</label>
            <select class="pill-select" id="set-profile">
              <option value="default" ${s.activeProfile === "default" ? "selected" : ""}>${escapeHtml(t("settings_profile_default"))}</option>
              <option value="discord-projet" ${s.activeProfile === "discord-projet" ? "selected" : ""}>${escapeHtml(t("settings_profile_discord"))}</option>
            </select>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div class="row" style="gap:8px">
              <span class="icon-tile">${DS_ICONS.folder}</span>
              <div>
                <strong>${escapeHtml(t("settings_projects_root_title"))}</strong>
                <div class="metric-sub">${escapeHtml(t("settings_projects_root_sub"))}</div>
              </div>
            </div>
            <button class="btn sm" id="set-open-projects-root">${escapeHtml(t("ws_open_in_finder"))}</button>
          </div>
          <div class="row">
            <input class="input" id="set-projects-root" value="${escapeHtml(s.projectsRoot)}" placeholder="~/Documents/Projets-IA" />
            <button class="btn sm primary" id="set-save-projects-root">${escapeHtml(t("save"))}</button>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div class="row" style="gap:8px">
              <span class="icon-tile">${DS_ICONS.cpu}</span>
              <div>
                <strong>${escapeHtml(t("settings_inference_title"))}</strong>
                <div class="metric-sub">${escapeHtml(t("settings_inference_sub"))}</div>
              </div>
            </div>
            <span class="tag ${f?.snapshot.splashHealthy ? "ok" : "warn"}">${escapeHtml(t("settings_detected_engine", { engine: f?.snapshot.activeEngine || "Splash" }))}</span>
          </div>
          <div class="settings-grid">
            <label>${escapeHtml(t("settings_engine"))}</label>
            <select class="pill-select" id="set-inf-engine">
              <option value="auto" ${cfg?.inferenceEngine === "auto" ? "selected" : ""}>${escapeHtml(t("settings_engine_auto"))}</option>
              <option value="splash" ${cfg?.inferenceEngine === "splash" ? "selected" : ""}>Splash</option>
              <option value="ollama" ${cfg?.inferenceEngine === "ollama" ? "selected" : ""}>Ollama</option>
              <option value="lmStudio" ${cfg?.inferenceEngine === "lmStudio" ? "selected" : ""}>LM Studio</option>
              <option value="llamaCpp" ${cfg?.inferenceEngine === "llamaCpp" ? "selected" : ""}>llama.cpp</option>
              <option value="openAICompatible" ${cfg?.inferenceEngine === "openAICompatible" ? "selected" : ""}>${escapeHtml(t("settings_engine_openai"))}</option>
            </select>

            <label>${escapeHtml(t("settings_server_url"))}</label>
            <input class="input" id="set-splash-url" value="${escapeHtml(cfg?.splashUrl || "http://127.0.0.1:8000")}" />

            <label>${escapeHtml(t("settings_splash_agent"))}</label>
            <input class="input" id="set-splash-agent" value="${escapeHtml(cfg?.splashLaunchAgent || "")}" placeholder="${escapeHtml(t("settings_auto_detected"))}" />

            <label>${escapeHtml(t("settings_webapp"))}</label>
            <input class="input" id="set-webapp-url" value="${escapeHtml(cfg?.webAppUrl || "")}" placeholder="http://127.0.0.1:..." />
          </div>
          <div class="row" style="justify-content:flex-end">
            <button class="btn sm primary" id="set-save-config">${escapeHtml(t("settings_save_refresh"))}</button>
          </div>
        </div>

        <div class="card">
          <div class="row between wrap">
            <div class="row" style="gap:8px">
              <span class="icon-tile">${DS_ICONS.smartphone}</span>
              <div>
                <strong>${escapeHtml(t("settings_companion_title"))}</strong>
                <div class="metric-sub">${escapeHtml(t("settings_companion_sub"))}</div>
              </div>
            </div>
            <div class="row">
              <span class="tag ${f?.phoneConnected ? "ok" : "warn"}">${escapeHtml(f?.phoneConnected ? t("settings_phone_connected") : t("settings_phone_standby"))}</span>
            </div>
          </div>
          <div class="metric-sub" style="font-family:var(--mono);word-break:break-all">
            ${escapeHtml(urls.join("  ·  "))}
          </div>
          <div class="metric-sub" style="font-family:var(--mono)">
            ${escapeHtml(t("settings_interfaces", { hosts: hosts.join(", ") }))}
          </div>
          <div class="row wrap">
            <button class="btn sm" id="set-copy-url">${escapeHtml(t("settings_copy_url"))}</button>
            <button class="btn sm primary" id="set-gen-qr">${escapeHtml(t("settings_gen_qr"))}</button>
            <button class="btn sm ghost-danger" id="set-revoke-token">${escapeHtml(t("qr_revoke_btn"))}</button>
          </div>
          ${
            s.qrData
              ? `<div class="row" style="gap:18px;padding-top:10px;border-top:1px solid var(--border);align-items:center">
                  <div style="background:#fff;padding:10px;border-radius:10px;line-height:0">${s.qrData.svg}</div>
                  <div style="display:flex;flex-direction:column;gap:4px">
                    <strong>${escapeHtml(t("settings_scan_ios"))}</strong>
                    <span class="metric-sub">${escapeHtml(t("qr_valid_for", { min: Math.round(s.qrData.expires_in / 60) }))}</span>
                    <span class="metric-sub" style="font-family:var(--mono)">${escapeHtml(s.qrData.base_url)}</span>
                  </div>
                </div>`
              : ""
          }
        </div>

        <div class="card">
          <div class="row" style="gap:8px">
            <span class="icon-tile">${DS_ICONS.layers}</span>
            <strong>${escapeHtml(t("settings_suite_title"))}</strong>
          </div>
          <div class="hero-grid-4">
            <div class="metric"><div class="metric-label">${escapeHtml(t("settings_suite_sentinel"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${escapeHtml(t("settings_suite_rules", { n: s.sentinelCount }))}</div></div>
            <div class="metric"><div class="metric-label">${escapeHtml(t("settings_suite_audit"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${escapeHtml(t("settings_suite_logs", { n: s.auditCount }))}</div></div>
            <div class="metric"><div class="metric-label">${escapeHtml(t("settings_suite_artifacts"))}</div><div class="metric-val sm" style="font-variant-numeric:tabular-nums">${escapeHtml(t("settings_suite_files", { n: s.artifactCount }))}</div></div>
            <div class="metric"><div class="metric-label">${escapeHtml(t("settings_suite_media"))}</div><div class="metric-val sm">${escapeHtml(s.mediaReady ? t("settings_suite_ready") : t("settings_suite_setup"))}</div></div>
          </div>
        </div>
      </div>
    </div>
  `;
}
