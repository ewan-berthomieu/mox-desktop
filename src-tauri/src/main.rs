#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::args().any(|a| a == "--mcp-iphone-bridge") {
        mox_desktop_lib::mcp_bridge::run_stdio_loop();
        return;
    }
    mox_desktop_lib::run();
}
