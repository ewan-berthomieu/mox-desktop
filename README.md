<p align="center">
  <img src="src-tauri/icons/icon.png" width="88" alt="MOX icon">
</p>

<h1 align="center">MOX (<code>mox-desktop</code>)</h1>

<p align="center">
  A 100% local, private AI desktop workspace, macOS menu bar hardware control deck, and secure LAN/VPN Companion Server for <strong>Hermes Agent</strong> on Apple Silicon — built in <strong>Rust + Tauri v2</strong> for a low memory footprint and native performance.
</p>

## Why MOX?

Modern AI assistants typically live in the cloud or inside heavy Electron shells. **MOX** fuses three tools into one lightweight native macOS application (`MOX.app`, ~115 MB total footprint including WebKit):

1. **Workspace & Chat Desktop** — Antigravity-inspired project workspaces (`~/Documents/Projets-IA` or any folder) alongside zero-folder Playground chats, powered directly by your local Hermes Agent.
2. **Menu Bar Hardware Deck** — Instant macOS menu bar popover with real-time Apple Silicon CPU/GPU/RAM/Wattage telemetry, battery-aware power policies, and live inference GPU-cap controls.
3. **Companion Server & iPhone MCP Bridge** — Embedded Axum HTTP/SSE/WebSocket server (`:8742`) strictly bound to private interfaces (loopback, LAN, VPN — **never `0.0.0.0`**) so the native SwiftUI [**MOX iOS**](https://github.com/ewan-berthomieu/HermesDeck) app can control your Mac, share sessions, and act as a 12-tool MCP node.

## How It Works

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                             Apple Silicon Mac                           │
│                                                                         │
│  ┌──────────────────────┐    ┌──────────────────┐                       │
│  │ Local LLM Engine     │◄──►│  Hermes Agent    │                       │
│  │ (Splash / Ollama /   │    │  api_server      │                       │
│  │  LM Studio / llama)  │    │  127.0.0.1:8642  │                       │
│  └──────────┬───────────┘    └────────┬─────────┘                       │
│             │ /metrics &              │ HTTP + SSE                      │
│             │ /v1/gpu-share           │ (Last-Event-ID)                 │
│             ▼                         ▼                                 │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │                     MOX.app (Rust + Tauri v2)                     │  │
│  │  • Desktop UI (Workspaces, Playground, Brain, Sentinel, Routines) │  │
│  │  • Menu Bar Deck Popover (?view=deck) + IOKit / SmartBattery      │  │
│  │  • SQLite + FTS5 Brain (~/.hermes/brain/brain.db)                 │  │
│  │  • Embedded Axum Companion Server (:8742, private bind only)      │  │
│  │  • --mcp-iphone-bridge (stdio JSON-RPC 2.0, 12 tools)             │  │
│  └─────────────────────────────────┬─────────────────────────────────┘  │
└────────────────────────────────────┼────────────────────────────────────┘
                                     │ Private LAN / WireGuard / Bonjour
                                     │ Bearer Auth + WS /ws/phone-node
                                     ▼
                         ┌───────────────────────┐
                         │   MOX iOS (SwiftUI)   │
                         │  HermesDeck companion │
                         └───────────────────────┘
```

## Core Features

### Workspaces & Playground
- **Project-scoped & free chats**: Open or create project folders (defaulting to `~/Documents/Projets-IA`) in **Workspaces**, or start quick zero-folder conversations in **Playground**. Sessions are created lazily on your first message.
- **Focused conversation UX**: Collapsible reasoning traces, structured tool-call cards, live streaming indicator with timer and Stop button, workspace file inspector, and automatic filtering out of noisy background cron sessions.
- **Resilient SSE streaming**: Tracks `Last-Event-ID` through the local proxy and automatically resyncs via `GET /v1/runs/{run_id}` when returning from background or sleep — preventing stale timeouts.

### Menu Bar Deck & Hardware Telemetry
- **Compact Deck Popover (`?view=deck`)**: Click the menu bar icon for live CPU, GPU, RAM, wall power draw (Watts), battery bypass state, and LLM decode/prefill throughput.
- **Zero-`sudo` Apple Silicon telemetry**: Reads native Mach, IOKit `IOAccelerator`, `AppleSmartBattery`, and engine `/metrics` endpoints directly.
- **Live power controls**: Adjust Splash `/v1/gpu-share` (50–100%), monitor active models, and apply automatic battery-aware GPU/unload policies in the full **Deck & Energy** tab.

### Built-in SQLite + FTS5 Brain
- Direct read/write integration with `~/.hermes/brain/brain.db` featuring BM25 full-text search (with fallback), **category/kind filter pills**, inline editing, topic forgetting, and Markdown export.

### Sentinel, Security & Private Networking
- **Tool governance**: Configure per-tool policies (`Auto` / `Ask` / `Blocked`), approve pending actions live, and inspect the audit trail.
- **Strict private binding**: The embedded Companion Server binds only to `127.0.0.1`, active VPN tunnels (`utun*` / `wg*` / `tun*`), and primary LAN (`en0`) — **never `0.0.0.0`**.
- **Authentication & pairing**: Persistent 256-bit Bearer token stored at `~/.hermes/companion-token` (`chmod 600`) plus ephemeral 5-minute QR code pairing for iOS.

### Routines (Crons) & Inbox
- Manage scheduled Hermes routines with human-readable descriptions, create/edit modals, and one-click run/pause controls.
- Inbox view with automatic **3-day purge** of ephemeral agent notifications to keep noise down.

### Studio Photo & Live Browser
- On-demand local image generation/editing frontend and isolated live browser preview powered by the local backend.

### Bilingual UI & Theme
- Full **French / English** internationalization (`src/i18n.ts`) across the desktop app, menu bar Deck Popover, and macOS tray menu.
- Clean neutral Dark & Light modes with adaptive contrast.

## iPhone MCP Bridge (`--mcp-iphone-bridge`)

The `mox-desktop` binary includes a native zero-dependency JSON-RPC 2.0 stdio MCP server exposing 12 iPhone tools forwarded over the paired `/ws/phone-node` WebSocket:

- `iphone_status`
- `iphone_calendar_list`, `iphone_calendar_create`
- `iphone_reminders_list`, `iphone_reminders_create`, `iphone_reminders_complete`
- `iphone_location_get`, `iphone_activity_get`
- `iphone_contacts_search`
- `iphone_clipboard_get`, `iphone_clipboard_set`
- `iphone_shortcut_run` (whitelist enforced on iOS)

Add it to `~/.hermes/config.yaml`:

```yaml
mcp_servers:
  iphone-bridge:
    command: ~/Applications/MOX.app/Contents/MacOS/mox-desktop
    args:
      - --mcp-iphone-bridge
    enabled: true
```

## Requirements

- **macOS 14+** (Apple Silicon recommended)
- **Rust toolchain** (via `rustup` / Homebrew)
- **Node.js 20+** and `npm`
- A running local **Hermes Agent** (`api_server` on `127.0.0.1:8642`) and a local inference engine (Splash, Ollama, LM Studio, or llama.cpp)

## Quick Start

```bash
git clone https://github.com/ewan-berthomieu/mox-desktop.git
cd mox-desktop

# Install frontend dependencies
npm install

# Run Rust unit tests (brain, auth, server, projects, MCP bridge, SSE)
cargo test --manifest-path src-tauri/Cargo.toml

# Type-check and build frontend
npm run build

# Development mode (hot reload)
npm run tauri dev

# Build production macOS app bundle
npx tauri build --bundles app

# Install to ~/Applications/
cp -R src-tauri/target/release/bundle/macos/MOX.app ~/Applications/MOX.app
```

If macOS blocks an ad-hoc local build on first launch, remove the quarantine attribute:

```bash
xattr -cr ~/Applications/MOX.app
```

## Project Structure

```text
src/
  api.ts                    # Typed Tauri invoke wrapper & DTOs
  i18n.ts                   # Complete FR / EN dictionary
  main.ts                   # App bootstrap, Activity Rail, routing & visibility resync
  markdown.ts               # Safe Markdown & tool-label renderer
  styles.css                # Adaptive Dark/Light neutral design system
  views/
    chat.ts                 # Workspaces, Playground, streaming chat & composer
    deck_popover.ts         # Compact menu bar Deck Popover (?view=deck)
    deck_settings.ts        # Full Deck & Energy + Settings views
    panels.ts               # Brain, Sentinel, Routines, Inbox, Studio & Browser views
src-tauri/src/
  main.rs                   # Entry point + --mcp-iphone-bridge stdio mode
  lib.rs                    # Tauri builder, tray menu, Deck popover & commands
  auth.rs                   # 256-bit Bearer token & 5-minute QR pairing manager
  brain.rs                  # SQLite + FTS5 memory DB, category filters & 3-day inbox purge
  client.rs                 # Hermes HTTP/SSE client with Last-Event-ID resume & fallback
  mcp_bridge.rs             # Zero-dependency JSON-RPC 2.0 MCP server (12 iPhone tools)
  phone_hub.rs              # Bidirectional WebSocket hub for MOX iOS
  projects.rs               # Antigravity-style Workspaces & folder picker management
  server.rs                 # Private-bind Axum Companion Server (:8742) & SSE proxy
  services.rs               # Local LaunchAgent & service lifecycle helpers
  sse.rs                    # Incremental SSE frame parser
  telemetry.rs              # Native Apple Silicon CPU/GPU/RAM/Battery & power policy
```

## Companion App

Pair MOX Desktop with [**MOX iOS** (in `HermesDeck`)](https://github.com/ewan-berthomieu/HermesDeck) for a native SwiftUI mobile companion featuring shared sessions, Live Voice, Vision, Studio Photo, Sentinel approvals, and iPhone-as-MCP-Node tools.

## License

MIT — see [LICENSE](LICENSE).
