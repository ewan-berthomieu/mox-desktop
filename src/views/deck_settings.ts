import type { DeckFullStateDTO } from "../api";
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

export function renderDeckEnergyPanel(s: DeckSettingsState): string {
  const f = s.deckFull;
  const snap = f?.snapshot;
  const p = f?.power;
  const pol = f?.powerPolicy;
  const ramPct = snap && snap.ramTotalGB > 0 ? Math.round((snap.ramUsedGB / snap.ramTotalGB) * 100) : 0;
  const decMax = Math.max(200, ...s.history.decode) * 1.1;
  const wattsMax = Math.max(30, ...s.history.watts) * 1.25;

  return `
    <div class="panel-scroll">
      <div class="panel-inner wide">
        <div class="panel-header">
          <div>
            <div class="panel-title">Deck & Énergie</div>
            <div class="panel-sub">${snap ? `${escapeHtml(snap.activeEngine)} · ${escapeHtml(snap.activeModel || "—")} · ${escapeHtml(snap.maxContextLabel)}` : "Chargement des capteurs…"}</div>
          </div>
          <div class="row">
            <span class="tag ${snap?.splashHealthy ? "ok" : "warn"}">${snap?.splashUnloaded ? "Déchargé" : snap?.splashHealthy ? "Splash actif" : "Hors ligne"}</span>
            <button class="btn sm" id="de-refresh">Actualiser</button>
          </div>
        </div>

        <div class="hero-grid-4">
          <div class="card hero-card">
            <div class="row between"><span class="metric-label">CPU</span><span class="metric-val">${snap ? `${Math.round(snap.cpuPercent)}%` : "—"}</span></div>
            <div class="metric-sub">Charge globale Mac</div>
            ${renderSparkline(s.history.cpu, "#60a5fa", 100, 34)}
          </div>
          <div class="card hero-card">
            <div class="row between"><span class="metric-label">GPU</span><span class="metric-val">${snap ? `${Math.round(snap.gpuPercent)}%` : "—"}</span></div>
            <div class="metric-sub">${snap ? `${snap.gpuMemGB.toFixed(1)} Go · plaf. ${snap.gpuShare}%` : "—"}</div>
            ${renderSparkline(s.history.gpu, "#a78bfa", 100, 34)}
          </div>
          <div class="card hero-card">
            <div class="row between"><span class="metric-label">RAM unifiée</span><span class="metric-val">${snap ? `${snap.ramUsedGB.toFixed(1)} Go` : "—"}</span></div>
            <div class="metric-sub">${snap ? `${ramPct}% de ${snap.ramTotalGB.toFixed(0)} Go` : "—"}</div>
            ${renderSparkline(s.history.ram, "#34d399", snap?.ramTotalGB || 48, 34)}
          </div>
          <div class="card hero-card">
            <div class="row between"><span class="metric-label">Decode</span><span class="metric-val">${snap?.decodeTokS ? `${Math.round(snap.decodeTokS)} t/s` : snap?.decodeAvgTokS ? `${Math.round(snap.decodeAvgTokS)} t/s` : "—"}</span></div>
            <div class="metric-sub">Ctx ${escapeHtml(snap?.maxContextLabel || "1M")}</div>
            ${renderSparkline(s.history.decode, "#3b82f6", decMax, 34)}
          </div>
        </div>

        <div class="two-col-grid">
          <div class="card">
            <div class="row between">
              <strong>Inférence ${escapeHtml(snap?.activeEngine || "Splash")}</strong>
              <span class="tag accent">Plafond ${snap?.gpuShare ?? 100}%</span>
            </div>
            <div class="metric-grid cols-3">
              <div class="metric"><div class="metric-label">Decode live</div><div class="metric-val sm">${snap?.decodeTokS ? `${Math.round(snap.decodeTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">Prefill live</div><div class="metric-val sm">${snap?.prefillTokS ? `${Math.round(snap.prefillTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">TTFT p50</div><div class="metric-val sm">${snap?.ttftMs ? `${Math.round(snap.ttftMs)} ms` : "—"}</div></div>
              <div class="metric"><div class="metric-label">Decode moy.</div><div class="metric-val sm">${snap?.decodeAvgTokS ? `${Math.round(snap.decodeAvgTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">Prefill moy.</div><div class="metric-val sm">${snap?.prefillAvgTokS ? `${Math.round(snap.prefillAvgTokS)} t/s` : "—"}</div></div>
              <div class="metric"><div class="metric-label">ITL p50</div><div class="metric-val sm">${snap?.itlMs ? `${snap.itlMs.toFixed(1)} ms` : "—"}</div></div>
            </div>
          </div>

          <div class="card">
            <div class="row between">
              <strong>Puissance réelle</strong>
              <span class="tag ${snap?.thermalWarning ? "warn" : ""}">${escapeHtml(snap?.thermalLabel || "Nominal")}</span>
            </div>
            <div style="font-size:24px;font-weight:650;font-variant-numeric:tabular-nums">${p?.systemLoadWatts.toFixed(2) ?? "0.00"} W</div>
            <div class="metric-sub">
              ${p?.bypassActive ? `Bypass actif · ${p.percent}% · 0,0 W batt.` : p?.onAC ? `Charge · ${p.percent}%` : `Batterie · ${p?.percent ?? 100}%`}
              · Chargeur ${p?.adapterWatts ?? 0} W
            </div>
            ${renderSparkline(s.history.watts, "#f59e0b", wattsMax, 28)}
            <div class="row wrap" style="font-size:11.5px;color:var(--text-muted)">
              <span>Entrée ${p?.systemPowerInWatts.toFixed(1) ?? "0.0"} W (${p?.voltageInV.toFixed(1) ?? "0"} V · ${p?.currentInA.toFixed(2) ?? "0"} A)</span>
              <span>· ${p?.cycleCount ?? 0} cycles</span>
              <span>· Santé ${p?.healthPercent ?? 100}% (${p?.maxCapacityMah ?? 0}/${p?.designCapacityMah ?? 0} mAh)</span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div>
              <strong>Plafond GPU alloué à Splash</strong>
              <div class="metric-sub">Politique instantanée : Auto (selon batterie), Éco 50%, ou Perf / Manuel.</div>
            </div>
            <span class="tag accent">Limite ${snap?.gpuShare ?? 100}%</span>
          </div>
          <div class="deck-seg wide">
            <button class="${(pol?.mode || "auto") === "auto" ? "active" : ""}" data-de-mode="auto">Auto (selon batterie)</button>
            <button class="${pol?.mode === "eco" ? "active" : ""}" data-de-mode="eco">Éco forcé (50%)</button>
            <button class="${pol?.mode === "perf" ? "active" : ""}" data-de-mode="perf">Perf / Manuel</button>
          </div>
          <div class="policy-row">
            <span>Plafond manuel immédiat</span>
            <input type="range" id="de-gpu-manual" min="50" max="100" step="5" value="${snap?.gpuShare ?? 100}" />
            <span class="policy-val" id="de-gpu-manual-val">${snap?.gpuShare ?? 100}%</span>
          </div>
        </div>

        ${
          pol
            ? `<div class="card">
                <div class="row between">
                  <strong>Règles automatiques sur batterie</strong>
                  <div class="row">
                    <button class="btn sm" id="de-policy-reset">Réinitialiser</button>
                    <button class="btn sm primary" id="de-policy-save">Enregistrer</button>
                  </div>
                </div>
                <div class="policy-grid">
                  ${policySlider("acGpuShare", "Secteur (AC)", pol.acGpuShare, 50, 100, 5, "%")}
                  ${policySlider("highBattGpuShare", `Batterie > ${pol.highBattThreshold}%`, pol.highBattGpuShare, 50, 100, 5, "%")}
                  ${policySlider("highBattThreshold", "Seuil batterie haute", pol.highBattThreshold, 35, 95, 1, "%")}
                  ${policySlider("midBattGpuShare", `Batterie ${pol.midBattThreshold}–${pol.highBattThreshold}%`, pol.midBattGpuShare, 50, 100, 5, "%")}
                  ${policySlider("midBattThreshold", "Seuil batterie moyenne", pol.midBattThreshold, 10, 55, 1, "%")}
                  ${policySlider("lowBattGpuShare", `Batterie ≤ ${pol.midBattThreshold}%`, pol.lowBattGpuShare, 50, 100, 5, "%")}
                  ${policySlider("hysteresis", "Hystérésis anti-yoyo", pol.hysteresis, 0, 15, 1, "%")}
                  ${policySlider("autoUnloadThreshold", "Seuil déchargement auto", pol.autoUnloadThreshold, 5, 40, 1, "%")}
                </div>
                <div class="row wrap" style="gap:16px;padding-top:6px;border-top:1px solid var(--border)">
                  <label class="check-row"><input type="checkbox" id="de-boost" ${pol.interactiveBoostEnabled ? "checked" : ""} /> Boost interactif (+15%)</label>
                  <label class="check-row"><input type="checkbox" id="de-auto-unload" ${pol.autoUnloadEnabled ? "checked" : ""} /> Décharger auto sur batterie faible</label>
                  <label class="check-row"><input type="checkbox" id="de-discord-batt" ${f?.discordAllowedOnBattery ? "checked" : ""} /> Discord sur batterie</label>
                  <label class="check-row"><input type="checkbox" id="de-eco-forced" ${f?.ecoForced ? "checked" : ""} /> Mode Cinéma / Éco (suspend crons)</label>
                </div>
              </div>`
            : ""
        }

        <div class="card">
          <strong style="font-size:12.5px">Actions rapides</strong>
          <div class="row wrap">
            <button class="btn sm" id="de-splash-unload">${snap?.splashUnloaded ? "Charger LLM" : "Décharger LLM"}</button>
            <button class="btn sm" id="de-splash-restart">Redémarrer Splash</button>
            <button class="btn sm" id="de-gw-toggle">${snap?.gatewayRunning ? "Pause GW" : "Start GW"}</button>
            <button class="btn sm" id="de-gw-restart">Redémarrer GW</button>
            <button class="btn sm" id="de-open-logs">Journaux</button>
            <button class="btn sm" id="de-run-doctor">Diagnostic</button>
            <button class="btn sm" id="de-open-projects-dir">Ouvrir Projets-IA</button>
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
    <span class="policy-val" data-policy-val="${key}">${val}${suffix}</span>
  </div>`;
}

export function renderSettingsPanel(s: DeckSettingsState): string {
  const f = s.deckFull;
  const cfg = f?.config;
  const urls = f?.companionUrls ?? ["http://127.0.0.1:8742"];
  const hosts = f?.companionBoundHosts ?? ["127.0.0.1"];

  return `
    <div class="panel-scroll">
      <div class="panel-inner wide">
        <div class="panel-header">
          <div>
            <div class="panel-title">Paramètres</div>
            <div class="panel-sub">MOX v4.1.0 — tous les réglages HermesDeck & MOX réunis</div>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div>
              <strong>Lancer MOX à l'ouverture de session</strong>
              <div class="metric-sub">Démarre MOX dans la barre des menus macOS (LaunchAgent ai.hermes.menubar).</div>
            </div>
            <label class="switch-row">
              <input type="checkbox" id="set-launch-login" ${f?.launchAtLogin ? "checked" : ""} />
              <span>${f?.launchAtLogin ? "Actif" : "Désactivé"}</span>
            </label>
          </div>
        </div>

        <div class="card">
          <strong>Apparence & Chat MOX</strong>
          <div class="settings-grid">
            <label>Thème</label>
            <div class="deck-seg compact">
              <button class="${s.theme === "dark" ? "active" : ""}" data-set-theme="dark">Sombre</button>
              <button class="${s.theme === "light" ? "active" : ""}" data-set-theme="light">Clair</button>
            </div>

            <label>Accentuation</label>
            <div class="deck-seg compact">
              <button class="${s.accent === "cobalt" ? "active" : ""}" data-set-accent="cobalt">Cobalt</button>
              <button class="${s.accent === "emerald" ? "active" : ""}" data-set-accent="emerald">Émeraude</button>
              <button class="${s.accent === "graphite" ? "active" : ""}" data-set-accent="graphite">Graphite</button>
            </div>

            <label>Réflexion par défaut</label>
            <select class="pill-select" id="set-effort">
              <option value="none" ${s.reasoningEffort === "none" ? "selected" : ""}>Direct (none)</option>
              <option value="low" ${s.reasoningEffort === "low" ? "selected" : ""}>Rapide (low)</option>
              <option value="medium" ${s.reasoningEffort === "medium" ? "selected" : ""}>Équilibré (medium)</option>
              <option value="high" ${s.reasoningEffort === "high" ? "selected" : ""}>Profond (high)</option>
            </select>

            <label>Profil Hermes actif</label>
            <select class="pill-select" id="set-profile">
              <option value="default" ${s.activeProfile === "default" ? "selected" : ""}>default (1M ctx)</option>
              <option value="discord-projet" ${s.activeProfile === "discord-projet" ? "selected" : ""}>discord-projet (isolé)</option>
            </select>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div>
              <strong>Dossier racine Projets IA</strong>
              <div class="metric-sub">Chaque nouveau projet crée un sous-dossier ici ; les dossiers existants sont auto-découverts.</div>
            </div>
            <button class="btn sm" id="set-open-projects-root">Ouvrir dans le Finder</button>
          </div>
          <div class="row">
            <input class="input" id="set-projects-root" value="${escapeHtml(s.projectsRoot)}" placeholder="~/Documents/Projets-IA" />
            <button class="btn sm primary" id="set-save-projects-root">Enregistrer</button>
          </div>
        </div>

        <div class="card">
          <div class="row between">
            <div>
              <strong>Moteur d'inférence</strong>
              <div class="metric-sub">Compatible Splash, Ollama, LM Studio, llama.cpp et serveurs OpenAI-compatibles.</div>
            </div>
            <span class="tag ${f?.snapshot.splashHealthy ? "ok" : "warn"}">Détecté : ${escapeHtml(f?.snapshot.activeEngine || "Splash")}</span>
          </div>
          <div class="settings-grid">
            <label>Moteur</label>
            <select class="pill-select" id="set-inf-engine">
              <option value="auto" ${cfg?.inferenceEngine === "auto" ? "selected" : ""}>Auto</option>
              <option value="splash" ${cfg?.inferenceEngine === "splash" ? "selected" : ""}>Splash</option>
              <option value="ollama" ${cfg?.inferenceEngine === "ollama" ? "selected" : ""}>Ollama</option>
              <option value="lmStudio" ${cfg?.inferenceEngine === "lmStudio" ? "selected" : ""}>LM Studio</option>
              <option value="llamaCpp" ${cfg?.inferenceEngine === "llamaCpp" ? "selected" : ""}>llama.cpp</option>
              <option value="openAICompatible" ${cfg?.inferenceEngine === "openAICompatible" ? "selected" : ""}>OpenAI-compatible</option>
            </select>

            <label>URL serveur</label>
            <input class="input" id="set-splash-url" value="${escapeHtml(cfg?.splashUrl || "http://127.0.0.1:8000")}" />

            <label>LaunchAgent Splash</label>
            <input class="input" id="set-splash-agent" value="${escapeHtml(cfg?.splashLaunchAgent || "")}" placeholder="auto-détecté" />

            <label>WebApp (optionnel)</label>
            <input class="input" id="set-webapp-url" value="${escapeHtml(cfg?.webAppUrl || "")}" placeholder="http://127.0.0.1:..." />
          </div>
          <div class="row" style="justify-content:flex-end">
            <button class="btn sm primary" id="set-save-config">Enregistrer & actualiser</button>
          </div>
        </div>

        <div class="card">
          <div class="row between wrap">
            <div>
              <strong>Compagnon iPhone (VPN / LAN)</strong>
              <div class="metric-sub">Serveur local intégré (:8742) — écoute uniquement sur loopback, LAN et WireGuard (jamais 0.0.0.0).</div>
            </div>
            <div class="row">
              <span class="tag ${f?.phoneConnected ? "ok" : "warn"}">${f?.phoneConnected ? `iPhone connecté` : "Nœud en attente"}</span>
            </div>
          </div>
          <div class="metric-sub" style="font-family:var(--mono);word-break:break-all">
            ${escapeHtml(urls.join("  ·  "))}
          </div>
          <div class="metric-sub" style="font-family:var(--mono)">
            Interfaces : ${escapeHtml(hosts.join(", "))}
          </div>
          <div class="row wrap">
            <button class="btn sm" id="set-copy-url">Copier URL</button>
            <button class="btn sm primary" id="set-gen-qr">Générer QR d'appairage</button>
            <button class="btn sm danger" id="set-revoke-token">Révoquer jeton</button>
          </div>
          ${
            s.qrData
              ? `<div class="row" style="gap:18px;padding-top:10px;border-top:1px solid var(--border);align-items:center">
                  <div style="background:#fff;padding:10px;border-radius:10px;line-height:0">${s.qrData.svg}</div>
                  <div style="display:flex;flex-direction:column;gap:4px">
                    <strong>Scannez depuis MOX iOS</strong>
                    <span class="metric-sub">Code à usage unique valable ${Math.round(s.qrData.expires_in / 60)} min</span>
                    <span class="metric-sub" style="font-family:var(--mono)">${escapeHtml(s.qrData.base_url)}</span>
                  </div>
                </div>`
              : ""
          }
        </div>

        <div class="card">
          <strong>Suite Muse Locale</strong>
          <div class="hero-grid-4">
            <div class="metric"><div class="metric-label">Sentinel</div><div class="metric-val sm">${s.sentinelCount} règles</div></div>
            <div class="metric"><div class="metric-label">Audit</div><div class="metric-val sm">${s.auditCount} logs</div></div>
            <div class="metric"><div class="metric-label">Artifacts</div><div class="metric-val sm">${s.artifactCount} fichiers</div></div>
            <div class="metric"><div class="metric-label">Studio Média</div><div class="metric-val sm">${s.mediaReady ? "Prêt" : "Config"}</div></div>
          </div>
        </div>
      </div>
    </div>
  `;
}
