export type Lang = "fr" | "en";

const LANG_STORAGE_KEY = "mox_lang";

export function getLang(): Lang {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(LANG_STORAGE_KEY) : null;
    return raw === "en" ? "en" : "fr";
  } catch {
    return "fr";
  }
}

export function setLang(lang: Lang): void {
  const normalized: Lang = lang === "en" ? "en" : "fr";
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LANG_STORAGE_KEY, normalized);
    }
  } catch {
    // ignore storage errors
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = normalized;
  }
}

// Keep <html lang> aligned on module load
if (typeof document !== "undefined") {
  document.documentElement.lang = getLang();
}

const DICT_FR = {
  // Brand & Shell
  app_name: "MOX",
  live_working: "MOX travaille",
  sidebar_toggle_title: "Barre latérale (⌘B)",
  palette_btn_title: "Palette (⌘K)",
  theme_toggle_title: "Thème clair/sombre",
  inspector_toggle_title: "Inspecteur (⌘J)",

  // Views / Navigation
  view_chat: "Conversations",
  view_new_chat: "Nouvelle conversation",
  view_inbox: "Inbox",
  view_brain: "Cerveau",
  view_crons: "Routines",
  view_sentinel: "Sécurité Sentinel",
  view_media: "Studio Photo",
  view_browser: "Navigateur isolé",
  view_deck: "Deck & Énergie",
  view_settings: "Paramètres",

  // Sidebar
  new_chat_title: "Nouvelle conversation (⌘N)",
  sidebar_search_placeholder: "Rechercher une conversation…",
  workspaces_heading: "Workspaces",
  ws_open_create_title: "Ouvrir ou créer un workspace",
  ws_open_folder_empty: "+ Ouvrir un dossier projet…",
  ws_new_chat_in: "Nouvelle conversation dans {name}",
  ws_actions: "Actions",
  ws_open_in_finder: "Ouvrir dans le Finder",
  ws_close: "Fermer le workspace",
  ws_empty_conversations: "Aucune conversation",
  playground_heading: "Playground",
  playground_new_title: "Nouvelle conversation libre (sans projet)",
  playground_empty_conversations: "Aucune conversation libre",
  session_delete_title: "Supprimer",
  new_session_default: "Nouvelle session",

  // Command Palette
  palette_placeholder: "Commande, workspace, vue ou conversation…",
  palette_empty: "Aucun résultat.",
  cmd_new_draft: "Nouvelle conversation (brouillon)",
  cmd_new_free: "Nouveau chat Playground (sans dossier)",
  cmd_open_ws: "Ouvrir ou créer un Workspace…",
  cmd_go_chat: "Aller à Conversations",
  cmd_go_inbox: "Aller à Inbox",
  cmd_go_brain: "Aller à Cerveau",
  cmd_go_crons: "Aller à Routines",
  cmd_go_sentinel: "Aller à Sécurité Sentinel",
  cmd_go_media: "Ouvrir Studio Photo",
  cmd_go_browser: "Ouvrir Navigateur isolé",
  cmd_go_deck: "Aller à Deck & Énergie",
  cmd_go_settings: "Ouvrir Paramètres",
  cmd_pair_qr: "Appairer iPhone (QR code)",
  cmd_theme_light: "Passer en mode clair",
  cmd_theme_dark: "Passer en mode sombre",
  cmd_toggle_left: "Afficher / masquer la barre latérale",
  cmd_toggle_right: "Afficher / masquer l'inspecteur",
  cmd_new_in_ws: "Nouvelle conversation dans : {name}",
  cmd_open_session: "Session : {title}",
  hint_free: "libre",
  hint_folder: "dossier",
  hint_view: "vue",
  hint_telemetry: "télémétrie",
  hint_settings: "réglages",
  hint_theme: "thème",
  hint_workspace: "workspace",
  hint_open: "ouvrir",
  hint_ios: "iOS",

  // Workspace Modal & Folder Picker
  ws_modal_title: "Ouvrir ou créer un Workspace",
  ws_modal_create_label: "Créer un nouveau projet dans",
  ws_modal_name_placeholder: "Nom du projet (ex. MonAppRust)",
  ws_modal_create_submit: "Créer & ouvrir",
  ws_modal_existing_label: "Ouvrir un dossier existant ({count})",
  ws_modal_filter_placeholder: "Filtrer les dossiers de Projets-IA…",
  ws_modal_files_short: "{count} fich.",
  ws_modal_no_folder: "Aucun dossier disponible correspondant.",
  ws_modal_browse_hint: "Ou choisis n'importe quel dossier sur ton Mac :",
  ws_modal_browse_btn: "Parcourir le Mac…",
  pick_folder_prompt: "Choisir un dossier de travail MOX",

  // QR Modal
  qr_modal_title: "Appairer MOX iPhone",
  qr_valid_for: "Code à usage unique valide {min} min",
  qr_new_btn: "Nouveau QR",
  qr_revoke_btn: "Révoquer jeton",
  qr_generating: "Génération du QR…",

  // Routine Modal (#cron-modal)
  cron_modal_new_title: "Nouvelle routine",
  cron_modal_edit_title: "Modifier la routine",
  cron_field_name: "Nom",
  cron_field_name_placeholder: "Ex. veille-systeme",
  cron_field_schedule: "Planification",
  cron_field_schedule_placeholder: "Ex. */30 * * * * ou every 15m",
  cron_field_desc: "Description",
  cron_field_desc_placeholder: "Décrivez clairement le rôle de cette routine…",
  cron_field_script: "Script (optionnel)",
  cron_field_script_placeholder: "Ex. brain-sync.sh",
  cron_field_prompt: "Prompt",
  cron_field_prompt_placeholder: "Instructions pour l'agent (requis si Script est vide)",
  cron_field_enabled_create: "Active dès création",
  cron_field_enabled: "Routine active",

  // Common buttons & labels
  close: "Fermer",
  cancel: "Annuler",
  save: "Enregistrer",
  create: "Créer",
  edit: "Éditer",
  refresh: "Actualiser",
  copy: "Copier",
  copied: "Copié",
  remove: "Retirer",
  delete_short: "Suppr.",
  loading: "Chargement…",
  none_details: "Aucun détail.",

  // Chat
  chat_live_running_tool: "En cours : {tool}…",
  chat_live_writing: "MOX rédige…",
  chat_live_thinking: "MOX réfléchit…",
  chat_status_running: "en cours",
  chat_status_failed: "erreur",
  chat_status_ok: "ok",
  chat_reasoning: "Réflexion",
  chat_actions_done: "{count} actions effectuées",
  chat_remember: "Mémoriser",
  chat_attached_image: "Image jointe",
  chat_analyze_image: "Analyse cette image.",
  chat_approval_required: "Approbation requise",
  chat_approval_once: "Autoriser 1×",
  chat_approval_session: "Session",
  chat_approval_deny: "Refuser",
  chat_ws_badge: "Workspace",
  chat_pg_badge: "Playground",
  chat_pg_subtitle: "Conversation libre sans dossier projet",
  chat_connected_local: "Connecté à {host} · 100 % local",
  chat_server_offline: "Serveur local MOX hors ligne",
  chat_steer_placeholder: "Réorienter MOX en cours de route…",
  chat_steer_btn: "Réorienter",
  chat_attachment_alt: "pièce jointe",
  chat_composer_placeholder: "Écrire à MOX… (⌘K palette · Esc stop)",
  chat_attach_title: "Joindre une image ou un fichier",
  chat_effort_title: "Effort de réflexion",
  chat_effort_none: "Direct",
  chat_effort_low: "Low",
  chat_effort_medium: "Medium",
  chat_effort_high: "High",
  chat_effort_xhigh: "XHigh",
  chat_profile_title: "Profil Hermes",
  chat_profile_default: "Principal",
  chat_profile_discord: "discord-projet",
  chat_context_title: "Contexte de la nouvelle conversation",
  chat_context_playground: "Playground (sans dossier)",
  chat_context_new_project: "Ouvrir / créer un projet…",
  chat_stop: "Stop",
  chat_send: "Envoyer",

  // Chat Suggestions
  sug_ws_1_title: "Analyser le projet",
  sug_ws_1_desc: "Architecture & fichiers clés",
  sug_ws_1_prompt: "Analyse la structure de ce projet et résume son architecture.",
  sug_ws_2_title: "Prise en main",
  sug_ws_2_desc: "Build, tests & commandes",
  sug_ws_2_prompt: "Liste les fichiers importants et explique comment lancer ou compiler ce projet.",
  sug_ws_3_title: "Revue & prochaines étapes",
  sug_ws_3_desc: "Qualité, bugs & roadmap",
  sug_ws_3_prompt: "Vérifie l'état actuel du projet et propose les améliorations prioritaires.",

  sug_pg_1_title: "Bilan du jour",
  sug_pg_1_desc: "Rappels, tâches et priorités",
  sug_pg_1_prompt: "Fais-moi un bilan rapide de ma journée, mes rappels et mes priorités.",
  sug_pg_2_title: "Factures & budget",
  sug_pg_2_desc: "Dernières dépenses détectées",
  sug_pg_2_prompt: "Résume mes dernières factures et dépenses importantes.",
  sug_pg_3_title: "Mails importants",
  sug_pg_3_desc: "Tri Outlook en cours",
  sug_pg_3_prompt: "Quels sont mes mails urgents ou importants à traiter ?",

  // Inbox Panel
  inbox_sub: "{count} non lue(s) · 100 % local",
  inbox_read_all: "Tout lire",
  inbox_empty: "Aucune alerte en attente.",
  inbox_reply: "Répondre dans MOX",
  inbox_archive: "Archiver",
  inbox_reply_prefix: "À propos de \"{title}\" ({message}) : ",

  // Brain Panel
  brain_stats: "{active} actifs · {archived} archivés · {edges} liens graphe",
  brain_export: "Export Markdown",
  brain_forget_topic: "Oublier un sujet",
  brain_search_placeholder: "Recherche FTS5 dans les souvenirs…",
  brain_search_btn: "Chercher",
  brain_new_subject: "Sujet",
  brain_new_content: "Nouveau souvenir durable…",
  brain_add_btn: "Ajouter",
  brain_empty: "Aucun souvenir trouvé.",
  brain_forget_btn: "Oublier",
  brain_filter_all: "Tous ({count})",
  brain_kind_fact: "Fait",
  brain_kind_infra: "Infra",
  brain_kind_procedure: "Procédure",
  brain_kind_preference: "Préférence",
  brain_kind_decision: "Décision",
  brain_kind_error_fix: "Correctif",
  brain_tab_memories: "Souvenirs ({count})",
  brain_tab_graph: "Relations ({count})",
  brain_tab_proactive: "Questions & Idées ({count})",
  brain_graph_enrich: "Enrichir les liens",
  brain_graph_filter_ph: "Filtrer entités, souvenirs ou relations…",
  brain_graph_mem_links: "Liens entre souvenirs",
  brain_graph_entity_edges: "Relations d'entités",
  brain_graph_empty: "Aucune relation enregistrée pour l'instant.",
  brain_proactive_run: "Réfléchir maintenant",
  brain_questions_title: "Questions de MOX",
  brain_questions_empty: "Aucune question ouverte — MOX te demandera dès qu'il a un doute.",
  brain_answer_ph: "Ta réponse (MOX s'en souviendra)…",
  brain_answer_btn: "Répondre",
  brain_dismiss_btn: "Ignorer",
  brain_proposals_title: "Propositions proactives",
  brain_proposals_empty: "Aucune proposition en attente.",
  brain_proposal_launch: "Lancer avec MOX",

  // Crons Panel
  crons_sub: "{active} active(s) / {total} total",
  crons_new_btn: "+ Nouvelle routine",
  crons_col_name: "Nom",
  crons_col_schedule: "Planification",
  crons_col_status: "Statut",
  crons_col_actions: "Actions",
  crons_status_active: "actif",
  crons_status_paused: "pause",
  crons_btn_pause: "Pause",
  crons_btn_enable: "Activer",
  crons_btn_run: "Lancer",
  crons_no_desc: "Aucune description",
  crons_empty: "Aucune routine configurée.",

  // Sentinel Panel
  sentinel_sub: "{count} règles actives · audit local sans secrets",
  sentinel_rules_title: "Règles d'accès",
  sentinel_col_pattern: "Outil / Motif",
  sentinel_col_level: "Niveau",
  sentinel_col_policy: "Politique",
  sentinel_policy_auto: "Auto",
  sentinel_policy_ask: "Demander",
  sentinel_policy_deny: "Bloqué",
  sentinel_level_read: "read",
  sentinel_level_write: "write",
  sentinel_level_external: "external",
  sentinel_audit_title: "Journal d'audit récent",
  sentinel_audit_empty: "Aucune entrée d'audit.",
  sentinel_col_tool: "Outil",
  sentinel_col_decision: "Décision",
  sentinel_col_source: "Source",
  sentinel_col_summary: "Résumé",
  sentinel_decision_allowed: "autorisé",
  sentinel_decision_denied: "bloqué",
  sentinel_decision_asked: "demandé",

  // Media Panel
  media_sub: "Génération & retouche 100 % locales (éphémère, zéro historique)",
  media_resume_glimmer: "Relancer Glimmer ({sec}s)",
  media_tier_fast: "Rapide (Z-Image Q4)",
  media_tier_ultra: "Ultra Libre (Qwen 2.1 8-bit)",
  media_mode_create: "Créer",
  media_mode_edit: "Retoucher",
  media_prompt_placeholder: "Décris l'image ou la retouche voulue…",
  media_pick_source: "Choisir image source",
  media_no_source: "Aucune image sélectionnée",
  media_generating: "Génération…",
  media_generate_btn: "Générer",
  media_generated_local: "Image générée localement",
  media_save_downloads: "Enregistrer dans Téléchargements",
  media_detail_ultra_ready: "Z-Image-Turbo Q4 (rapide) + Qwen-Image-2.1 8-bit Ultra (auto-swap)",
  media_detail_fast_ready: "Z-Image-Turbo Q4 (rapide) prêt",
  media_detail_not_installed: "mflux non installé",
  media_status_generating: "Génération locale en cours…",

  // Browser Panel
  browser_stopped: "Chromium sandboxé arrêté",
  browser_snapshot: "Capture",
  browser_resume_agent: "Reprendre agent",
  browser_pause_user: "Pause / Prendre la main",
  browser_go: "Aller",
  browser_empty: "Aucune capture disponible. Lance une URL pour démarrer le navigateur isolé.",

  // Inspector
  insp_ws_files: "Fichiers du workspace",
  insp_git: "git",
  insp_folder: "dossier",
  insp_finder: "Finder",
  insp_empty_folder: "Dossier vide.",
  insp_generated_files: "Fichiers générés",
  insp_empty_hint: "Sélectionne un Workspace pour explorer ses fichiers.",

  // Deck & Energy Panel
  deck_loading_sensors: "Chargement des capteurs…",
  deck_status_unloaded: "Déchargé",
  deck_status_splash_active: "Splash actif",
  deck_status_offline: "Hors ligne",
  deck_cpu: "CPU",
  deck_mac_global: "Charge globale Mac",
  deck_gpu: "GPU",
  deck_cap_short: "plaf.",
  deck_ram_unified: "RAM unifiée",
  deck_ram_sub: "{pct}% de {total} Go",
  deck_unit_gb: "Go",
  deck_decode: "Decode",
  deck_ctx_label: "Ctx {ctx}",
  deck_inference_engine: "Inférence {engine}",
  deck_cap_badge: "Plafond {pct}%",
  deck_decode_live: "Decode live",
  deck_prefill_live: "Prefill live",
  deck_ttft_p50: "TTFT p50",
  deck_decode_avg: "Decode moy.",
  deck_prefill_avg: "Prefill moy.",
  deck_itl_p50: "ITL p50",
  deck_real_power: "Puissance réelle",
  deck_power_bypass: "Bypass actif · {pct}% · 0,0 W batt.",
  deck_power_charging: "Charge · {pct}%",
  deck_power_battery: "Batterie · {pct}%",
  deck_power_adapter: "Chargeur {watts} W",
  deck_power_input: "Entrée {w} W ({v} V · {a} A)",
  deck_power_cycles: "{n} cycles",
  deck_power_health: "Santé {pct}% ({max}/{design} mAh)",
  deck_gpu_cap_title: "Plafond GPU alloué à Splash",
  deck_gpu_cap_sub: "Politique instantanée : Auto (selon batterie), Éco 50%, ou Perf / Manuel.",
  deck_limit_badge: "Limite {pct}%",
  deck_mode_auto: "Auto (selon batterie)",
  deck_mode_eco: "Éco forcé (50%)",
  deck_mode_perf: "Perf / Manuel",
  deck_manual_cap: "Plafond manuel immédiat",
  deck_battery_rules: "Règles automatiques sur batterie",
  deck_reset: "Réinitialiser",
  deck_rule_ac: "Secteur (AC)",
  deck_rule_batt_gt: "Batterie > {pct}%",
  deck_rule_high_thresh: "Seuil batterie haute",
  deck_rule_batt_range: "Batterie {low}–{high}%",
  deck_rule_mid_thresh: "Seuil batterie moyenne",
  deck_rule_batt_le: "Batterie ≤ {pct}%",
  deck_rule_hysteresis: "Hystérésis anti-yoyo",
  deck_rule_auto_unload_thresh: "Seuil déchargement auto",
  deck_check_boost: "Boost interactif (+15%)",
  deck_check_auto_unload: "Décharger auto sur batterie faible",
  deck_check_keep_awake_net: "Rester actif sur batterie si réseau connecté (pour iPhone)",
  deck_awake_active: "Veille bloquée · Prêt iPhone",
  deck_awake_idle: "Veille libre",
  deck_check_discord_batt: "Discord sur batterie",
  deck_check_eco_forced: "Mode Cinéma / Éco (suspend crons)",
  deck_quick_actions: "Actions rapides",
  deck_load_llm: "Charger LLM",
  deck_unload_llm: "Décharger LLM",
  deck_restart_splash: "Redémarrer Splash",
  deck_pause_gw: "Pause GW",
  deck_start_gw: "Start GW",
  deck_restart_gw: "Redémarrer GW",
  deck_open_logs: "Journaux",
  deck_run_doctor: "Diagnostic",
  deck_open_projects: "Ouvrir Projets-IA",

  // Thermal labels
  thermal_nominal: "Nominal",
  thermal_warm: "Tiède",
  thermal_hot: "Chaud",
  thermal_critical: "Critique",

  // Settings Panel
  settings_sub: "MOX v4.2.0 — tous les réglages HermesDeck & MOX réunis",
  settings_launch_login_title: "Lancer MOX à l'ouverture de session",
  settings_launch_login_sub: "Démarre MOX dans la barre des menus macOS (LaunchAgent ai.hermes.menubar).",
  settings_enabled: "Actif",
  settings_disabled: "Désactivé",
  settings_appearance_title: "Apparence & Chat MOX",
  settings_theme: "Thème",
  settings_theme_dark: "Sombre",
  settings_theme_light: "Clair",
  settings_accent: "Accentuation",
  settings_accent_cobalt: "Cobalt",
  settings_accent_emerald: "Émeraude",
  settings_accent_graphite: "Graphite",
  settings_language: "Langue",
  settings_lang_fr: "Français",
  settings_lang_en: "English",
  settings_default_effort: "Réflexion par défaut",
  settings_effort_none: "Direct (none)",
  settings_effort_low: "Rapide (low)",
  settings_effort_medium: "Équilibré (medium)",
  settings_effort_high: "Profond (high)",
  settings_active_profile: "Profil Hermes actif",
  settings_profile_default: "default (1M ctx)",
  settings_profile_discord: "discord-projet (isolé)",
  settings_projects_root_title: "Dossier racine Projets IA",
  settings_projects_root_sub: "Chaque nouveau projet crée un sous-dossier ici ; les dossiers existants sont auto-découverts.",
  settings_inference_title: "Moteur d'inférence",
  settings_inference_sub: "Compatible Splash, Ollama, LM Studio, llama.cpp et serveurs OpenAI-compatibles.",
  settings_detected_engine: "Détecté : {engine}",
  settings_engine: "Moteur",
  settings_engine_auto: "Auto",
  settings_engine_openai: "OpenAI-compatible",
  settings_server_url: "URL serveur",
  settings_splash_agent: "LaunchAgent Splash",
  settings_auto_detected: "auto-détecté",
  settings_webapp: "WebApp (optionnel)",
  settings_save_refresh: "Enregistrer & actualiser",
  settings_companion_title: "Compagnon iPhone (VPN / LAN)",
  settings_companion_sub: "Serveur local intégré (:8742) — écoute uniquement sur loopback, LAN et WireGuard (jamais 0.0.0.0).",
  settings_phone_connected: "iPhone connecté",
  settings_phone_standby: "Nœud en attente",
  settings_interfaces: "Interfaces : {hosts}",
  settings_copy_url: "Copier URL",
  settings_gen_qr: "Générer QR d'appairage",
  settings_scan_ios: "Scannez depuis MOX iOS",
  settings_suite_title: "Suite Muse Locale",
  settings_suite_sentinel: "Sentinel",
  settings_suite_rules: "{n} règles",
  settings_suite_audit: "Audit",
  settings_suite_logs: "{n} logs",
  settings_suite_artifacts: "Artifacts",
  settings_suite_files: "{n} fichiers",
  settings_suite_media: "Studio Média",
  settings_suite_ready: "Prêt",
  settings_suite_setup: "Config",

  // Deck Popover
  popover_title: "MOX Deck",
  popover_mem_count: "{count} mém.",
  popover_connecting: "Connexion…",
  popover_paused: "En pause",
  popover_eco: "Éco",
  popover_active: "Actif",
  popover_idle: "En veille",
  popover_inferring: "Inférence",
  popover_ac: "Secteur",
  popover_battery: "Batterie",
  popover_power_bypass: "{pct}% · Bypass",
  popover_power_charge: "{pct}% · Charge",
  popover_power_batt: "Batt. {pct}%",
  popover_mac_global: "Mac global",
  popover_cap_short: "Plaf. {pct}%",
  popover_cycles_short: "{n} cyc.",
  popover_vram: "Go VRAM",
  popover_gpu_cap: "Plafond GPU Splash",
  popover_limit: "Limite : {pct}%",
  popover_mode_auto: "Auto",
  popover_mode_eco: "Éco 50%",
  popover_mode_perf: "Perf {pct}%",
  popover_open_mox: "Ouvrir MOX",
  popover_load: "Charger",
  popover_unload: "Décharger",
  popover_quit_title: "Quitter complètement MOX",

  // Markdown / Formatters / Tool humanizer
  tool_brain_search: "Recherche mémoire",
  tool_brain_remember: "Enregistrement mémoire",
  tool_brain_forget: "Archivage mémoire",
  tool_brain_link: "Lien graphe mémoire",
  tool_mail: "Lecture / tri mails",
  tool_terminal: "Commande terminal",
  tool_files: "Fichiers",
  tool_browser: "Recherche web",
  tool_calendar: "Calendrier",
  tool_reminders: "Rappels",
  tool_location: "Position GPS",
  tool_contacts: "Contacts",
  tool_secret: "Coffre de secrets",
  tool_vm110: "Pont VM 110",
  tool_immich: "Galerie Immich",
  immich_open: "Ouvrir dans Immich",
  immich_video_at: "Vidéo à {tc}",
  immich_close: "Fermer",
  immich_loading: "Chargement…",
  bytes_b: "o",
  bytes_kb: "Ko",
  bytes_mb: "Mo",
  bytes_gb: "Go",
  time_just_now: "à l'instant",
  time_min_ago: "il y a {n} min",
  time_h_ago: "il y a {n} h",
  time_d_ago: "il y a {n} j",

  // Toasts, Prompts & Errors
  toast_ws_closed: "Workspace fermé (dossier intact sur disque)",
  toast_enter_project_name: "Entre un nom de projet",
  toast_ws_created: "Workspace créé : {name}",
  toast_ws_opened: "Workspace ouvert : {name}",
  toast_steer_sent: "Consigne envoyée",
  toast_file_uploaded: "Importé : {name}",
  toast_code_copied: "Code copié",
  toast_copy_failed: "Copie impossible",
  toast_reply_copied: "Réponse copiée",
  toast_remembered: "Mémorisé",
  toast_memory_saved: "Souvenir enregistré",
  prompt_forget_topic: "Quel sujet oublier ?",
  toast_exported: "Exporté : {path}",
  toast_cron_created: "Routine créée",
  toast_cron_updated: "Routine mise à jour",
  toast_cron_started: "Routine lancée",
  toast_cron_deleted: "Routine supprimée",
  toast_cron_toggled_on: "Routine activée",
  toast_cron_toggled_off: "Routine en pause",
  toast_cron_validation: "Nom et planification requis",
  toast_cron_prompt_required: "Prompt requis si aucun script n'est défini",
  toast_sentinel_updated: "Règle Sentinel mise à jour",
  toast_saved_path: "Enregistré : {path}",
  toast_downloaded_path: "Téléchargé : {path}",
  toast_effort_updated: "Effort de réflexion mis à jour",
  toast_profile_active: "Profil actif : {profile}",
  toast_projects_root_saved: "Dossier racine Projets IA enregistré",
  toast_url_copied: "URL copiée",
  toast_lang_updated: "Langue mise à jour",
  toast_config_saved: "Configuration enregistrée",
  toast_policy_saved: "Politique énergie enregistrée",
  toast_policy_reset: "Politique énergie réinitialisée",
  toast_power_mode: "Mode énergie : {mode}",
  toast_eco_on: "Mode Cinéma / Éco activé",
  toast_eco_off: "Mode Cinéma / Éco désactivé",
  toast_discord_batt_on: "Discord autorisé sur batterie",
  toast_discord_batt_off: "Discord bloqué sur batterie",
  toast_login_on: "Lancement à la session activé",
  toast_login_off: "Lancement à la session désactivé",
  toast_gpu_cap: "Plafond GPU : {pct}%",
  toast_model_unloaded: "Modèle déchargé",
  toast_model_loading: "Chargement du modèle",
  toast_engine_restarting: "Redémarrage du moteur lancé",
  toast_gw_starting: "Démarrage gateway demandé",
  toast_gw_pausing: "Pause gateway demandée",
  toast_gw_restarting: "Redémarrage gateway demandé",
  toast_token_revoked: "Jeton révoqué et régénéré — ré-appairez l'iPhone.",
  err_run_failed: "Erreur pendant le run",
  err_startup_title: "Erreur au démarrage de MOX",
  err_missing_session_id: "Identifiant de session manquant",
} as const;

export type I18nKey = keyof typeof DICT_FR;

const DICT_EN: Record<I18nKey, string> = {
  // Brand & Shell
  app_name: "MOX",
  live_working: "MOX is working",
  sidebar_toggle_title: "Sidebar (⌘B)",
  palette_btn_title: "Command Palette (⌘K)",
  theme_toggle_title: "Toggle light/dark theme",
  inspector_toggle_title: "Inspector (⌘J)",

  // Views / Navigation
  view_chat: "Conversations",
  view_new_chat: "New conversation",
  view_inbox: "Inbox",
  view_brain: "Brain",
  view_crons: "Routines",
  view_sentinel: "Sentinel Security",
  view_media: "Photo Studio",
  view_browser: "Isolated Browser",
  view_deck: "Deck & Energy",
  view_settings: "Settings",

  // Sidebar
  new_chat_title: "New conversation (⌘N)",
  sidebar_search_placeholder: "Search conversations…",
  workspaces_heading: "Workspaces",
  ws_open_create_title: "Open or create a workspace",
  ws_open_folder_empty: "+ Open a project folder…",
  ws_new_chat_in: "New conversation in {name}",
  ws_actions: "Actions",
  ws_open_in_finder: "Open in Finder",
  ws_close: "Close workspace",
  ws_empty_conversations: "No conversations",
  playground_heading: "Playground",
  playground_new_title: "New free chat (no project)",
  playground_empty_conversations: "No free conversations",
  session_delete_title: "Delete",
  new_session_default: "New session",

  // Command Palette
  palette_placeholder: "Command, workspace, view, or conversation…",
  palette_empty: "No results.",
  cmd_new_draft: "New conversation (draft)",
  cmd_new_free: "New Playground chat (no folder)",
  cmd_open_ws: "Open or create a Workspace…",
  cmd_go_chat: "Go to Conversations",
  cmd_go_inbox: "Go to Inbox",
  cmd_go_brain: "Go to Brain",
  cmd_go_crons: "Go to Routines",
  cmd_go_sentinel: "Go to Sentinel Security",
  cmd_go_media: "Open Photo Studio",
  cmd_go_browser: "Open Isolated Browser",
  cmd_go_deck: "Go to Deck & Energy",
  cmd_go_settings: "Open Settings",
  cmd_pair_qr: "Pair iPhone (QR code)",
  cmd_theme_light: "Switch to light mode",
  cmd_theme_dark: "Switch to dark mode",
  cmd_toggle_left: "Toggle sidebar",
  cmd_toggle_right: "Toggle inspector",
  cmd_new_in_ws: "New conversation in: {name}",
  cmd_open_session: "Session: {title}",
  hint_free: "free",
  hint_folder: "folder",
  hint_view: "view",
  hint_telemetry: "telemetry",
  hint_settings: "settings",
  hint_theme: "theme",
  hint_workspace: "workspace",
  hint_open: "open",
  hint_ios: "iOS",

  // Workspace Modal & Folder Picker
  ws_modal_title: "Open or create a Workspace",
  ws_modal_create_label: "Create a new project in",
  ws_modal_name_placeholder: "Project name (e.g. MyRustApp)",
  ws_modal_create_submit: "Create & Open",
  ws_modal_existing_label: "Open an existing folder ({count})",
  ws_modal_filter_placeholder: "Filter folders in Projets-IA…",
  ws_modal_files_short: "{count} files",
  ws_modal_no_folder: "No matching folder available.",
  ws_modal_browse_hint: "Or choose any folder on your Mac:",
  ws_modal_browse_btn: "Browse Mac…",
  pick_folder_prompt: "Choose a MOX working folder",

  // QR Modal
  qr_modal_title: "Pair MOX iPhone",
  qr_valid_for: "One-time code valid for {min} min",
  qr_new_btn: "New QR",
  qr_revoke_btn: "Revoke token",
  qr_generating: "Generating QR…",

  // Routine Modal (#cron-modal)
  cron_modal_new_title: "New routine",
  cron_modal_edit_title: "Edit routine",
  cron_field_name: "Name",
  cron_field_name_placeholder: "e.g. system-watch",
  cron_field_schedule: "Schedule",
  cron_field_schedule_placeholder: "e.g. */30 * * * * or every 15m",
  cron_field_desc: "Description",
  cron_field_desc_placeholder: "Clearly describe what this routine does…",
  cron_field_script: "Script (optional)",
  cron_field_script_placeholder: "e.g. brain-sync.sh",
  cron_field_prompt: "Prompt",
  cron_field_prompt_placeholder: "Instructions for the agent (required if Script is empty)",
  cron_field_enabled_create: "Enabled on creation",
  cron_field_enabled: "Routine enabled",

  // Common buttons & labels
  close: "Close",
  cancel: "Cancel",
  save: "Save",
  create: "Create",
  edit: "Edit",
  refresh: "Refresh",
  copy: "Copy",
  copied: "Copied",
  remove: "Remove",
  delete_short: "Delete",
  loading: "Loading…",
  none_details: "No details.",

  // Chat
  chat_live_running_tool: "Running: {tool}…",
  chat_live_writing: "MOX is writing…",
  chat_live_thinking: "MOX is thinking…",
  chat_status_running: "running",
  chat_status_failed: "failed",
  chat_status_ok: "ok",
  chat_reasoning: "Reasoning",
  chat_actions_done: "{count} actions completed",
  chat_remember: "Remember",
  chat_attached_image: "Attached image",
  chat_analyze_image: "Analyze this image.",
  chat_approval_required: "Approval required",
  chat_approval_once: "Allow once",
  chat_approval_session: "Session",
  chat_approval_deny: "Deny",
  chat_ws_badge: "Workspace",
  chat_pg_badge: "Playground",
  chat_pg_subtitle: "Free conversation without a project folder",
  chat_connected_local: "Connected to {host} · 100% local",
  chat_server_offline: "Local MOX server offline",
  chat_steer_placeholder: "Steer MOX mid-run…",
  chat_steer_btn: "Steer",
  chat_attachment_alt: "attachment",
  chat_composer_placeholder: "Message MOX… (⌘K palette · Esc stop)",
  chat_attach_title: "Attach an image or file",
  chat_effort_title: "Reasoning effort",
  chat_effort_none: "None",
  chat_effort_low: "Low",
  chat_effort_medium: "Medium",
  chat_effort_high: "High",
  chat_effort_xhigh: "XHigh",
  chat_profile_title: "Hermes profile",
  chat_profile_default: "Default",
  chat_profile_discord: "discord-projet",
  chat_context_title: "New conversation context",
  chat_context_playground: "Playground (no folder)",
  chat_context_new_project: "Open / create a project…",
  chat_stop: "Stop",
  chat_send: "Send",

  // Chat Suggestions
  sug_ws_1_title: "Analyze Project",
  sug_ws_1_desc: "Architecture & key files",
  sug_ws_1_prompt: "Analyze this project's structure and summarize its architecture.",
  sug_ws_2_title: "Getting Started",
  sug_ws_2_desc: "Build, tests & commands",
  sug_ws_2_prompt: "List the key files and explain how to run or build this project.",
  sug_ws_3_title: "Review & Next Steps",
  sug_ws_3_desc: "Quality, bugs & roadmap",
  sug_ws_3_prompt: "Check the current state of the project and suggest priority improvements.",

  sug_pg_1_title: "Daily Briefing",
  sug_pg_1_desc: "Reminders, tasks & priorities",
  sug_pg_1_prompt: "Give me a quick summary of my day, reminders, and priorities.",
  sug_pg_2_title: "Invoices & Budget",
  sug_pg_2_desc: "Latest detected expenses",
  sug_pg_2_prompt: "Summarize my latest invoices and major expenses.",
  sug_pg_3_title: "Important Emails",
  sug_pg_3_desc: "Current Outlook triage",
  sug_pg_3_prompt: "Which urgent or important emails need my attention?",

  // Inbox Panel
  inbox_sub: "{count} unread · 100% local",
  inbox_read_all: "Mark all read",
  inbox_empty: "No pending alerts.",
  inbox_reply: "Reply in MOX",
  inbox_archive: "Archive",
  inbox_reply_prefix: "Regarding \"{title}\" ({message}): ",

  // Brain Panel
  brain_stats: "{active} active · {archived} archived · {edges} graph links",
  brain_export: "Export Markdown",
  brain_forget_topic: "Forget a topic",
  brain_search_placeholder: "FTS5 search across memories…",
  brain_search_btn: "Search",
  brain_new_subject: "Subject",
  brain_new_content: "New lasting memory…",
  brain_add_btn: "Add",
  brain_empty: "No memories found.",
  brain_forget_btn: "Forget",
  brain_filter_all: "All ({count})",
  brain_kind_fact: "Fact",
  brain_kind_infra: "Infra",
  brain_kind_procedure: "Procedure",
  brain_kind_preference: "Preference",
  brain_kind_decision: "Decision",
  brain_kind_error_fix: "Error fix",
  brain_tab_memories: "Memories ({count})",
  brain_tab_graph: "Relations ({count})",
  brain_tab_proactive: "Questions & Ideas ({count})",
  brain_graph_enrich: "Enrich links",
  brain_graph_filter_ph: "Filter entities, memories or relations…",
  brain_graph_mem_links: "Links between memories",
  brain_graph_entity_edges: "Entity relations",
  brain_graph_empty: "No relations recorded yet.",
  brain_proactive_run: "Think now",
  brain_questions_title: "MOX Questions",
  brain_questions_empty: "No open questions — MOX will ask whenever it has a doubt.",
  brain_answer_ph: "Your answer (MOX will remember it)…",
  brain_answer_btn: "Answer",
  brain_dismiss_btn: "Dismiss",
  brain_proposals_title: "Proactive proposals",
  brain_proposals_empty: "No pending proposals.",
  brain_proposal_launch: "Run with MOX",

  // Crons Panel
  crons_sub: "{active} active / {total} total",
  crons_new_btn: "+ New routine",
  crons_col_name: "Name",
  crons_col_schedule: "Schedule",
  crons_col_status: "Status",
  crons_col_actions: "Actions",
  crons_status_active: "active",
  crons_status_paused: "paused",
  crons_btn_pause: "Pause",
  crons_btn_enable: "Enable",
  crons_btn_run: "Run",
  crons_no_desc: "No description",
  crons_empty: "No routines configured.",

  // Sentinel Panel
  sentinel_sub: "{count} active rules · local secret-free audit",
  sentinel_rules_title: "Access rules",
  sentinel_col_pattern: "Tool / Pattern",
  sentinel_col_level: "Level",
  sentinel_col_policy: "Policy",
  sentinel_policy_auto: "Auto",
  sentinel_policy_ask: "Ask",
  sentinel_policy_deny: "Deny",
  sentinel_level_read: "read",
  sentinel_level_write: "write",
  sentinel_level_external: "external",
  sentinel_audit_title: "Recent audit log",
  sentinel_audit_empty: "No audit entries.",
  sentinel_col_tool: "Tool",
  sentinel_col_decision: "Decision",
  sentinel_col_source: "Source",
  sentinel_col_summary: "Summary",
  sentinel_decision_allowed: "allowed",
  sentinel_decision_denied: "denied",
  sentinel_decision_asked: "asked",

  // Media Panel
  media_sub: "100% local generation & editing (ephemeral, zero history)",
  media_resume_glimmer: "Resume Glimmer ({sec}s)",
  media_tier_fast: "Fast (Z-Image Q4)",
  media_tier_ultra: "Ultra Free (Qwen 2.1 8-bit)",
  media_mode_create: "Create",
  media_mode_edit: "Edit",
  media_prompt_placeholder: "Describe the image or edit you want…",
  media_pick_source: "Choose source image",
  media_no_source: "No image selected",
  media_generating: "Generating…",
  media_generate_btn: "Generate",
  media_generated_local: "Image generated locally",
  media_save_downloads: "Save to Downloads",
  media_detail_ultra_ready: "Z-Image-Turbo Q4 (fast) + Qwen-Image-2.1 8-bit Ultra (auto-swap)",
  media_detail_fast_ready: "Z-Image-Turbo Q4 (fast) ready",
  media_detail_not_installed: "mflux not installed",
  media_status_generating: "Local generation in progress…",

  // Browser Panel
  browser_stopped: "Sandboxed Chromium stopped",
  browser_snapshot: "Snapshot",
  browser_resume_agent: "Resume agent",
  browser_pause_user: "Pause / Take over",
  browser_go: "Go",
  browser_empty: "No snapshot available. Open a URL to start the isolated browser.",

  // Inspector
  insp_ws_files: "Workspace files",
  insp_git: "git",
  insp_folder: "folder",
  insp_finder: "Finder",
  insp_empty_folder: "Empty folder.",
  insp_generated_files: "Generated files",
  insp_empty_hint: "Select a Workspace to browse its files.",

  // Deck & Energy Panel
  deck_loading_sensors: "Loading sensors…",
  deck_status_unloaded: "Unloaded",
  deck_status_splash_active: "Splash active",
  deck_status_offline: "Offline",
  deck_cpu: "CPU",
  deck_mac_global: "Mac global load",
  deck_gpu: "GPU",
  deck_cap_short: "cap",
  deck_ram_unified: "Unified RAM",
  deck_ram_sub: "{pct}% of {total} GB",
  deck_unit_gb: "GB",
  deck_decode: "Decode",
  deck_ctx_label: "Ctx {ctx}",
  deck_inference_engine: "{engine} Inference",
  deck_cap_badge: "Cap {pct}%",
  deck_decode_live: "Live decode",
  deck_prefill_live: "Live prefill",
  deck_ttft_p50: "TTFT p50",
  deck_decode_avg: "Avg decode",
  deck_prefill_avg: "Avg prefill",
  deck_itl_p50: "ITL p50",
  deck_real_power: "Real power",
  deck_power_bypass: "Bypass active · {pct}% · 0.0 W batt.",
  deck_power_charging: "Charging · {pct}%",
  deck_power_battery: "Battery · {pct}%",
  deck_power_adapter: "Adapter {watts} W",
  deck_power_input: "Input {w} W ({v} V · {a} A)",
  deck_power_cycles: "{n} cycles",
  deck_power_health: "Health {pct}% ({max}/{design} mAh)",
  deck_gpu_cap_title: "GPU cap allocated to Splash",
  deck_gpu_cap_sub: "Instant policy: Auto (battery-based), Eco 50%, or Perf / Manual.",
  deck_limit_badge: "Limit {pct}%",
  deck_mode_auto: "Auto (by battery)",
  deck_mode_eco: "Forced Eco (50%)",
  deck_mode_perf: "Perf / Manual",
  deck_manual_cap: "Immediate manual cap",
  deck_battery_rules: "Automatic battery rules",
  deck_reset: "Reset",
  deck_rule_ac: "AC Power",
  deck_rule_batt_gt: "Battery > {pct}%",
  deck_rule_high_thresh: "High battery threshold",
  deck_rule_batt_range: "Battery {low}–{high}%",
  deck_rule_mid_thresh: "Mid battery threshold",
  deck_rule_batt_le: "Battery ≤ {pct}%",
  deck_rule_hysteresis: "Anti-yoyo hysteresis",
  deck_rule_auto_unload_thresh: "Auto-unload threshold",
  deck_check_boost: "Interactive boost (+15%)",
  deck_check_auto_unload: "Auto-unload on low battery",
  deck_check_keep_awake_net: "Stay awake on battery when network is online (for iPhone)",
  deck_awake_active: "Awake · iPhone ready",
  deck_awake_idle: "Sleep allowed",
  deck_check_discord_batt: "Discord on battery",
  deck_check_eco_forced: "Cinema / Eco Mode (pauses crons)",
  deck_quick_actions: "Quick actions",
  deck_load_llm: "Load LLM",
  deck_unload_llm: "Unload LLM",
  deck_restart_splash: "Restart Splash",
  deck_pause_gw: "Pause GW",
  deck_start_gw: "Start GW",
  deck_restart_gw: "Restart GW",
  deck_open_logs: "Logs",
  deck_run_doctor: "Diagnostics",
  deck_open_projects: "Open Projets-IA",

  // Thermal labels
  thermal_nominal: "Nominal",
  thermal_warm: "Warm",
  thermal_hot: "Hot",
  thermal_critical: "Critical",

  // Settings Panel
  settings_sub: "MOX v4.2.0 — all HermesDeck & MOX settings in one place",
  settings_launch_login_title: "Launch MOX at login",
  settings_launch_login_sub: "Starts MOX in the macOS menu bar (LaunchAgent ai.hermes.menubar).",
  settings_enabled: "Enabled",
  settings_disabled: "Disabled",
  settings_appearance_title: "Appearance & MOX Chat",
  settings_theme: "Theme",
  settings_theme_dark: "Dark",
  settings_theme_light: "Light",
  settings_accent: "Accent",
  settings_accent_cobalt: "Cobalt",
  settings_accent_emerald: "Emerald",
  settings_accent_graphite: "Graphite",
  settings_language: "Language",
  settings_lang_fr: "Français",
  settings_lang_en: "English",
  settings_default_effort: "Default reasoning",
  settings_effort_none: "Direct (none)",
  settings_effort_low: "Fast (low)",
  settings_effort_medium: "Balanced (medium)",
  settings_effort_high: "Deep (high)",
  settings_active_profile: "Active Hermes profile",
  settings_profile_default: "default (1M ctx)",
  settings_profile_discord: "discord-projet (isolated)",
  settings_projects_root_title: "AI Projects root folder",
  settings_projects_root_sub: "Each new project creates a subfolder here; existing folders are auto-discovered.",
  settings_inference_title: "Inference engine",
  settings_inference_sub: "Compatible with Splash, Ollama, LM Studio, llama.cpp, and OpenAI-compatible servers.",
  settings_detected_engine: "Detected: {engine}",
  settings_engine: "Engine",
  settings_engine_auto: "Auto",
  settings_engine_openai: "OpenAI-compatible",
  settings_server_url: "Server URL",
  settings_splash_agent: "Splash LaunchAgent",
  settings_auto_detected: "auto-detected",
  settings_webapp: "WebApp (optional)",
  settings_save_refresh: "Save & refresh",
  settings_companion_title: "iPhone Companion (VPN / LAN)",
  settings_companion_sub: "Built-in local server (:8742) — listens only on loopback, LAN, and WireGuard (never 0.0.0.0).",
  settings_phone_connected: "iPhone connected",
  settings_phone_standby: "Node standby",
  settings_interfaces: "Interfaces: {hosts}",
  settings_copy_url: "Copy URL",
  settings_gen_qr: "Generate pairing QR",
  settings_scan_ios: "Scan from MOX iOS",
  settings_suite_title: "Local Muse Suite",
  settings_suite_sentinel: "Sentinel",
  settings_suite_rules: "{n} rules",
  settings_suite_audit: "Audit",
  settings_suite_logs: "{n} logs",
  settings_suite_artifacts: "Artifacts",
  settings_suite_files: "{n} files",
  settings_suite_media: "Media Studio",
  settings_suite_ready: "Ready",
  settings_suite_setup: "Setup",

  // Deck Popover
  popover_title: "MOX Deck",
  popover_mem_count: "{count} mem.",
  popover_connecting: "Connecting…",
  popover_paused: "Paused",
  popover_eco: "Eco",
  popover_active: "Active",
  popover_idle: "Idle",
  popover_inferring: "Inferring",
  popover_ac: "AC",
  popover_battery: "Battery",
  popover_power_bypass: "{pct}% · Bypass",
  popover_power_charge: "{pct}% · Charging",
  popover_power_batt: "Batt. {pct}%",
  popover_mac_global: "Mac global",
  popover_cap_short: "Cap {pct}%",
  popover_cycles_short: "{n} cyc.",
  popover_vram: "GB VRAM",
  popover_gpu_cap: "Splash GPU cap",
  popover_limit: "Limit: {pct}%",
  popover_mode_auto: "Auto",
  popover_mode_eco: "Eco 50%",
  popover_mode_perf: "Perf {pct}%",
  popover_open_mox: "Open MOX",
  popover_load: "Load",
  popover_unload: "Unload",
  popover_quit_title: "Quit MOX completely",

  // Markdown / Formatters / Tool humanizer
  tool_brain_search: "Memory search",
  tool_brain_remember: "Save memory",
  tool_brain_forget: "Archive memory",
  tool_brain_link: "Memory graph link",
  tool_mail: "Read / triage emails",
  tool_terminal: "Terminal command",
  tool_files: "Files",
  tool_browser: "Web search",
  tool_calendar: "Calendar",
  tool_reminders: "Reminders",
  tool_location: "GPS location",
  tool_contacts: "Contacts",
  tool_secret: "Secrets vault",
  tool_vm110: "VM 110 bridge",
  tool_immich: "Immich gallery",
  immich_open: "Open in Immich",
  immich_video_at: "Video at {tc}",
  immich_close: "Close",
  immich_loading: "Loading…",
  bytes_b: "B",
  bytes_kb: "KB",
  bytes_mb: "MB",
  bytes_gb: "GB",
  time_just_now: "just now",
  time_min_ago: "{n} min ago",
  time_h_ago: "{n} h ago",
  time_d_ago: "{n} d ago",

  // Toasts, Prompts & Errors
  toast_ws_closed: "Workspace closed (folder kept on disk)",
  toast_enter_project_name: "Enter a project name",
  toast_ws_created: "Workspace created: {name}",
  toast_ws_opened: "Workspace opened: {name}",
  toast_steer_sent: "Instruction sent",
  toast_file_uploaded: "Uploaded: {name}",
  toast_code_copied: "Code copied",
  toast_copy_failed: "Copy failed",
  toast_reply_copied: "Response copied",
  toast_remembered: "Saved to Brain",
  toast_memory_saved: "Memory saved",
  prompt_forget_topic: "Which topic should be forgotten?",
  toast_exported: "Exported: {path}",
  toast_cron_created: "Routine created",
  toast_cron_updated: "Routine updated",
  toast_cron_started: "Routine started",
  toast_cron_deleted: "Routine deleted",
  toast_cron_toggled_on: "Routine enabled",
  toast_cron_toggled_off: "Routine paused",
  toast_cron_validation: "Name and schedule are required",
  toast_cron_prompt_required: "Prompt is required when no script is set",
  toast_sentinel_updated: "Sentinel rule updated",
  toast_saved_path: "Saved: {path}",
  toast_downloaded_path: "Downloaded: {path}",
  toast_effort_updated: "Reasoning effort updated",
  toast_profile_active: "Active profile: {profile}",
  toast_projects_root_saved: "AI Projects root folder saved",
  toast_url_copied: "URL copied",
  toast_lang_updated: "Language updated",
  toast_config_saved: "Configuration saved",
  toast_policy_saved: "Power policy saved",
  toast_policy_reset: "Power policy reset",
  toast_power_mode: "Power mode: {mode}",
  toast_eco_on: "Cinema / Eco Mode enabled",
  toast_eco_off: "Cinema / Eco Mode disabled",
  toast_discord_batt_on: "Discord allowed on battery",
  toast_discord_batt_off: "Discord blocked on battery",
  toast_login_on: "Launch at login enabled",
  toast_login_off: "Launch at login disabled",
  toast_gpu_cap: "GPU cap: {pct}%",
  toast_model_unloaded: "Model unloaded",
  toast_model_loading: "Loading model",
  toast_engine_restarting: "Engine restart triggered",
  toast_gw_starting: "Gateway start requested",
  toast_gw_pausing: "Gateway pause requested",
  toast_gw_restarting: "Gateway restart requested",
  toast_token_revoked: "Token revoked and regenerated — re-pair your iPhone.",
  err_run_failed: "Error during run",
  err_startup_title: "Error starting MOX",
  err_missing_session_id: "Missing session ID",
};

export function t(
  key: I18nKey,
  vars?: Record<string, string | number>,
  lang: Lang = getLang()
): string {
  const dict = lang === "en" ? DICT_EN : DICT_FR;
  let str: string = dict[key] ?? DICT_FR[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

const KNOWN_KINDS: Record<string, I18nKey> = {
  fact: "brain_kind_fact",
  infra: "brain_kind_infra",
  procedure: "brain_kind_procedure",
  preference: "brain_kind_preference",
  decision: "brain_kind_decision",
  error_fix: "brain_kind_error_fix",
};

export function translateKind(kind: string, lang: Lang = getLang()): string {
  const normalized = String(kind || "").trim().toLowerCase();
  const key = KNOWN_KINDS[normalized];
  if (key) return t(key, undefined, lang);
  const pretty = String(kind || "").trim().replace(/[_-]+/g, " ");
  if (!pretty) return t("brain_kind_fact", undefined, lang);
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
}

export function translateThermal(label: string, lang: Lang = getLang()): string {
  const norm = String(label || "").trim().toLowerCase();
  if (norm === "nominal") return t("thermal_nominal", undefined, lang);
  if (norm === "tiède" || norm === "tiede" || norm === "warm") {
    return t("thermal_warm", undefined, lang);
  }
  if (norm === "chaud" || norm === "hot") return t("thermal_hot", undefined, lang);
  if (norm === "critique" || norm === "critical") return t("thermal_critical", undefined, lang);
  return label || t("thermal_nominal", undefined, lang);
}

export function translateMediaDetail(detail: string, lang: Lang = getLang()): string {
  const raw = String(detail || "").trim();
  if (!raw) return "";
  if (lang === "fr") return raw;
  const low = raw.toLowerCase();
  if (low.includes("qwen-image-2.1") && low.includes("auto-swap")) {
    return t("media_detail_ultra_ready", undefined, lang);
  }
  if (low.includes("z-image-turbo") && (low.includes("prêt") || low.includes("ready"))) {
    return t("media_detail_fast_ready", undefined, lang);
  }
  if (low.includes("mflux non installé") || low.includes("not installed")) {
    return t("media_detail_not_installed", undefined, lang);
  }
  return raw;
}

export function translateMediaResult(msg: string, lang: Lang = getLang()): string {
  const raw = String(msg || "").trim();
  if (!raw || lang === "fr") return raw;

  if (raw === "Génération locale en cours…") {
    return t("media_status_generating", undefined, lang);
  }
  if (raw === "Binaire mflux-generate-z-image-turbo introuvable.") {
    return "mflux-generate-z-image-turbo binary not found.";
  }
  if (raw === "LoRA Ultra non installé.") {
    return "Ultra LoRA not installed.";
  }
  if (raw === "Une génération Ultra est déjà en cours.") {
    return "An Ultra generation is already in progress.";
  }
  if (raw === "Relance de Muse Glimmer en cours…") {
    return "Resuming Muse Glimmer…";
  }
  if (raw === "LaunchAgent Splash introuvable") {
    return "Splash LaunchAgent not found";
  }

  let m = raw.match(/^Image rapide générée \(([^)]+)\) — éphémère$/);
  if (m) return `Fast image generated (${m[1]}) — ephemeral`;

  m = raw.match(/^Image Ultra générée \(([^)]+)\) · Glimmer en pause 2 min$/);
  if (m) return `Ultra image generated (${m[1]}) · Glimmer paused 2 min`;

  m = raw.match(/^Retouche Ultra générée \(([^)]+)\) · Glimmer en pause 2 min$/);
  if (m) return `Ultra edit generated (${m[1]}) · Glimmer paused 2 min`;

  if (raw.startsWith("Binaire introuvable : ")) {
    return `Binary not found: ${raw.slice("Binaire introuvable : ".length)}`;
  }
  if (raw.startsWith("Erreur mflux : ")) {
    return `mflux error: ${raw.slice("Erreur mflux : ".length)}`;
  }
  if (raw.startsWith("Erreur Ultra : ")) {
    return `Ultra error: ${raw.slice("Erreur Ultra : ".length)}`;
  }
  if (raw.startsWith("Lancement impossible : ")) {
    return `Failed to launch: ${raw.slice("Lancement impossible : ".length)}`;
  }

  return raw;
}

export function translateBackendToast(msg: string, lang: Lang = getLang()): string {
  const raw = String(msg || "").trim();
  if (!raw || lang === "fr") return raw;

  const exactMap: Record<string, I18nKey> = {
    "Configuration enregistrée": "toast_config_saved",
    "Politique énergie enregistrée": "toast_policy_saved",
    "Politique énergie réinitialisée": "toast_policy_reset",
    "Mode Cinéma / Éco activé": "toast_eco_on",
    "Mode Cinéma / Éco désactivé": "toast_eco_off",
    "Discord autorisé sur batterie": "toast_discord_batt_on",
    "Discord bloqué sur batterie": "toast_discord_batt_off",
    "Lancement à la session activé": "toast_login_on",
    "Lancement à la session désactivé": "toast_login_off",
    "Modèle déchargé": "toast_model_unloaded",
    "Chargement du modèle": "toast_model_loading",
    "Redémarrage du moteur lancé": "toast_engine_restarting",
    "Démarrage gateway demandé": "toast_gw_starting",
    "Pause gateway demandée": "toast_gw_pausing",
    "Redémarrage gateway demandé": "toast_gw_restarting",
    "Jeton révoqué et régénéré — ré-appairez l'iPhone.": "toast_token_revoked",
    "Routine supprimée": "toast_cron_deleted",
    "Routine lancée": "toast_cron_started",
    "Routine activée": "toast_cron_toggled_on",
    "Routine en pause": "toast_cron_toggled_off",
    "Routine mise à jour": "toast_cron_updated",
    "Règle Sentinel mise à jour": "toast_sentinel_updated",
  };
  if (exactMap[raw]) return t(exactMap[raw], undefined, lang);

  let m = raw.match(/^Mode énergie : (.+)$/);
  if (m) return t("toast_power_mode", { mode: m[1] }, lang);

  m = raw.match(/^Plafond GPU : (\d+)%$/);
  if (m) return t("toast_gpu_cap", { pct: m[1] }, lang);

  m = raw.match(/^Souvenir #(\d+) enregistré$/);
  if (m) return `Memory #${m[1]} saved`;

  m = raw.match(/^(\d+) souvenir\(s\) oublié\(s\)$/);
  if (m) return `${m[1]} memory item(s) forgotten`;

  if (raw === "Aucun souvenir correspondant") return "No matching memories";
  if (raw === "Souvenir mis à jour") return "Memory updated";
  if (raw === "Souvenir oublié") return "Memory forgotten";
  if (raw === "Introuvable") return "Not found";
  if (raw === "Binaire hermes introuvable") return "hermes binary not found";

  m = raw.match(/^Routine créée \((.+)\)$/);
  if (m) return `Routine created (${m[1]})`;

  m = raw.match(/^(\d+) notification\(s\) lue\(s\)$/);
  if (m) return `${m[1]} notification(s) marked as read`;

  return translateMediaResult(raw, lang);
}
