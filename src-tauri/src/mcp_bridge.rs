use crate::auth::CompanionAuth;
use crate::server::COMPANION_PORT;
use serde_json::{json, Value};
use std::io::{self, BufRead, Write};

/// Native JSON-RPC 2.0 MCP stdio server (`--mcp-iphone-bridge`).
/// Exposes the exact 12 iPhone tools and forwards them to MOX's local companion server.
pub fn run_stdio_loop() {
    let stdin = io::stdin();
    let mut stdout = io::stdout();
    for line in stdin.lock().lines().flatten() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Some(resp) = handle_request_line(trimmed) {
            let _ = writeln!(stdout, "{resp}");
            let _ = stdout.flush();
        }
    }
}

pub fn handle_request_line(line: &str) -> Option<String> {
    let req: Value = match serde_json::from_str(line) {
        Ok(v) => v,
        Err(_) => {
            return Some(
                json!({
                    "jsonrpc": "2.0",
                    "id": null,
                    "error": { "code": -32700, "message": "Parse error" }
                })
                .to_string(),
            );
        }
    };

    let method = req.get("method").and_then(|v| v.as_str()).unwrap_or("");
    let id = req.get("id").cloned();
    if id.is_none() && method.starts_with("notifications/") {
        return None;
    }
    let id_val = id.unwrap_or(Value::Null);
    let params = req.get("params").cloned().unwrap_or_else(|| json!({}));

    match method {
        "initialize" => Some(
            json!({
                "jsonrpc": "2.0",
                "id": id_val,
                "result": {
                    "protocolVersion": "2024-11-05",
                    "capabilities": { "tools": {} },
                    "serverInfo": { "name": "mox-iphone-bridge", "version": "4.2.0" }
                }
            })
            .to_string(),
        ),
        "notifications/initialized" | "initialized" => None,
        "ping" => Some(json!({ "jsonrpc": "2.0", "id": id_val, "result": {} }).to_string()),
        "tools/list" => Some(
            json!({
                "jsonrpc": "2.0",
                "id": id_val,
                "result": { "tools": tool_definitions() }
            })
            .to_string(),
        ),
        "tools/call" => {
            let name = params.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let args = params.get("arguments").cloned().unwrap_or_else(|| json!({}));
            Some(handle_tool_call(id_val, name, args))
        }
        _ => Some(
            json!({
                "jsonrpc": "2.0",
                "id": id_val,
                "error": { "code": -32601, "message": format!("Method not found: {method}") }
            })
            .to_string(),
        ),
    }
}

fn handle_tool_call(id: Value, name: &str, args: Value) -> String {
    let auth = CompanionAuth::new(CompanionAuth::default_home());
    let token = auth.load_or_create_token();
    let client = match reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
    {
        Ok(c) => c,
        Err(e) => return tool_text(id, &format!("Erreur client HTTP: {e}"), true),
    };

    if name == "iphone_status" {
        let url = format!("http://127.0.0.1:{COMPANION_PORT}/api/phone/status");
        return match client.get(url).bearer_auth(&token).send() {
            Ok(resp) => {
                let ok = resp.status().is_success();
                let txt = resp.text().unwrap_or_default();
                tool_text(id, &txt, !ok)
            }
            Err(e) => tool_text(id, &format!("MOX injoignable: {e}"), true),
        };
    }

    let valid: Vec<String> = tool_definitions()
        .into_iter()
        .filter_map(|t| t.get("name").and_then(|v| v.as_str()).map(|s| s.to_string()))
        .collect();
    if !valid.iter().any(|t| t == name) {
        return tool_text(id, &format!("Outil iPhone inconnu : {name}"), true);
    }

    let args_json = serde_json::to_string(&args).unwrap_or_else(|_| "{}".into());
    let url = format!("http://127.0.0.1:{COMPANION_PORT}/api/phone/invoke");
    match client
        .post(url)
        .bearer_auth(&token)
        .json(&json!({ "tool": name, "argumentsJSON": args_json }))
        .send()
    {
        Ok(resp) => {
            let status_ok = resp.status().is_success();
            let body = resp.text().unwrap_or_default();
            if !status_ok {
                return tool_text(id, &body, true);
            }
            if let Ok(val) = serde_json::from_str::<Value>(&body) {
                let ok = val.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
                if !ok {
                    let err = val.get("error").and_then(|v| v.as_str()).unwrap_or("Action iPhone échouée");
                    return tool_text(id, err, true);
                }
                let result_json = val.get("resultJSON").and_then(|v| v.as_str()).unwrap_or("{}");
                return tool_text(id, result_json, false);
            }
            tool_text(id, &body, false)
        }
        Err(e) => tool_text(id, &format!("Erreur vers MOX Companion: {e}"), true),
    }
}

fn tool_text(id: Value, text: &str, is_error: bool) -> String {
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": {
            "content": [{ "type": "text", "text": text }],
            "isError": is_error
        }
    })
    .to_string()
}

pub fn tool_definitions() -> Vec<Value> {
    vec![
        json!({ "name": "iphone_status", "description": "État du nœud iPhone MOX.", "inputSchema": { "type": "object", "properties": {} } }),
        json!({ "name": "iphone_calendar_list", "description": "Liste les événements du calendrier iPhone.", "inputSchema": { "type": "object", "properties": { "days_ahead": { "type": "integer" } } } }),
        json!({ "name": "iphone_calendar_create", "description": "Crée un événement calendrier iOS.", "inputSchema": { "type": "object", "properties": { "title": { "type": "string" }, "start_iso": { "type": "string" }, "end_iso": { "type": "string" }, "location": { "type": "string" }, "notes": { "type": "string" } }, "required": ["title", "start_iso", "end_iso"] } }),
        json!({ "name": "iphone_reminders_list", "description": "Liste les rappels incomplets sur l'iPhone.", "inputSchema": { "type": "object", "properties": { "list_name": { "type": "string" } } } }),
        json!({ "name": "iphone_reminders_create", "description": "Crée un rappel iPhone.", "inputSchema": { "type": "object", "properties": { "title": { "type": "string" }, "due_iso": { "type": "string" }, "notes": { "type": "string" }, "priority": { "type": "integer" } }, "required": ["title"] } }),
        json!({ "name": "iphone_reminders_complete", "description": "Marque un rappel iPhone comme terminé.", "inputSchema": { "type": "object", "properties": { "id": { "type": "string" }, "title": { "type": "string" } } } }),
        json!({ "name": "iphone_location_get", "description": "Position GPS actuelle de l'iPhone.", "inputSchema": { "type": "object", "properties": {} } }),
        json!({ "name": "iphone_activity_get", "description": "Activité physique du jour (CoreMotion).", "inputSchema": { "type": "object", "properties": {} } }),
        json!({ "name": "iphone_contacts_search", "description": "Recherche un contact sur l'iPhone.", "inputSchema": { "type": "object", "properties": { "query": { "type": "string" } }, "required": ["query"] } }),
        json!({ "name": "iphone_clipboard_get", "description": "Lit le presse-papiers de l'iPhone.", "inputSchema": { "type": "object", "properties": {} } }),
        json!({ "name": "iphone_clipboard_set", "description": "Copie un texte dans le presse-papiers iPhone.", "inputSchema": { "type": "object", "properties": { "text": { "type": "string" } }, "required": ["text"] } }),
        json!({ "name": "iphone_shortcut_run", "description": "Exécute un raccourci Apple autorisé sur l'iPhone.", "inputSchema": { "type": "object", "properties": { "name": { "type": "string" }, "input": { "type": "string" } }, "required": ["name"] } }),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mcp_bridge_initialize_and_12_tools() {
        let init_resp: Value = serde_json::from_str(&handle_request_line(r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}"#).unwrap()).unwrap();
        assert_eq!(init_resp["result"]["serverInfo"]["name"], "mox-iphone-bridge");

        let list_resp: Value = serde_json::from_str(&handle_request_line(r#"{"jsonrpc":"2.0","id":2,"method":"tools/list"}"#).unwrap()).unwrap();
        let tools = list_resp["result"]["tools"].as_array().unwrap();
        assert_eq!(tools.len(), 12);
    }
}
