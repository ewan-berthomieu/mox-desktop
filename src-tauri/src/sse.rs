use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SseFrame {
    pub event: Option<String>,
    pub id: Option<String>,
    pub data: String,
}

#[derive(Debug, Default)]
pub struct SseParser {
    current_event: Option<String>,
    current_id: Option<String>,
    data_lines: Vec<String>,
}

impl SseParser {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn feed_line(&mut self, raw_line: &str) -> Option<SseFrame> {
        let line = raw_line.strip_suffix('\r').unwrap_or(raw_line);
        if line.is_empty() {
            return self.flush();
        }
        if line.starts_with(':') {
            return None;
        }
        let (field, value) = match line.find(':') {
            Some(idx) => {
                let f = &line[..idx];
                let rest = &line[idx + 1..];
                let v = rest.strip_prefix(' ').unwrap_or(rest);
                (f, v)
            }
            None => (line, ""),
        };

        match field {
            "event" => self.current_event = Some(value.to_string()),
            "data" => self.data_lines.push(value.to_string()),
            "id" => self.current_id = Some(value.to_string()),
            _ => {}
        }
        None
    }

    pub fn flush(&mut self) -> Option<SseFrame> {
        if self.data_lines.is_empty() {
            self.current_event = None;
            self.current_id = None;
            return None;
        }
        let frame = SseFrame {
            event: self.current_event.take(),
            id: self.current_id.take(),
            data: self.data_lines.join("\n"),
        };
        self.data_lines.clear();
        Some(frame)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum HermesRunEvent {
    RunStarted {
        run_id: Option<String>,
        session_id: Option<String>,
    },
    MessageDelta {
        delta: String,
    },
    ThinkingDelta {
        delta: String,
    },
    Commentary {
        text: String,
    },
    ToolStarted {
        id: String,
        name: String,
        args_preview: String,
        preview: String,
    },
    ToolCompleted {
        id: String,
        name: String,
        preview: String,
    },
    ToolFailed {
        id: String,
        name: String,
        preview: String,
    },
    SubagentStart {
        name: String,
    },
    SubagentComplete {
        name: String,
    },
    ApprovalRequest {
        run_id: String,
        request_id: String,
        command: String,
        description: String,
        choices: Vec<String>,
    },
    ApprovalResponded {
        choice: String,
    },
    RunSteered {
        accepted: bool,
    },
    RunCompleted {
        final_response: Option<String>,
        session_id: Option<String>,
    },
    RunFailed {
        message: String,
    },
    RunCancelled,
    Unknown {
        event_type: String,
        raw: String,
    },
}

fn truncate_chars(s: &str, max_chars: usize) -> String {
    s.chars().take(max_chars).collect()
}

fn pick_str(payload: &Value, root: &Value, keys: &[&str]) -> String {
    for k in keys {
        if let Some(s) = payload.get(*k).and_then(|v| v.as_str()) {
            if !s.is_empty() {
                return s.to_string();
            }
        }
        if let Some(s) = root.get(*k).and_then(|v| v.as_str()) {
            if !s.is_empty() {
                return s.to_string();
            }
        }
    }
    String::new()
}

fn args_to_string(v: Option<&Value>) -> String {
    match v {
        None | Some(Value::Null) => String::new(),
        Some(Value::String(s)) => s.clone(),
        Some(other) => serde_json::to_string(other).unwrap_or_else(|_| other.to_string()),
    }
}

pub fn parse_hermes_event(frame: &SseFrame) -> HermesRunEvent {
    let raw = &frame.data;
    let Ok(root) = serde_json::from_str::<Value>(raw) else {
        let et = frame.event.clone().unwrap_or_else(|| "raw".to_string());
        return HermesRunEvent::Unknown {
            event_type: et,
            raw: truncate_chars(raw, 400),
        };
    };

    let payload = root.get("payload").filter(|v| v.is_object()).unwrap_or(&root);
    let event_type = root
        .get("event")
        .and_then(|v| v.as_str())
        .or_else(|| root.get("type").and_then(|v| v.as_str()))
        .or(frame.event.as_deref())
        .unwrap_or("")
        .to_string();

    let run_id = {
        let s = pick_str(payload, &root, &["run_id"]);
        if s.is_empty() { None } else { Some(s) }
    };
    let session_id = {
        let s = pick_str(payload, &root, &["session_id"]);
        if s.is_empty() { None } else { Some(s) }
    };

    match event_type.as_str() {
        "run.started" | "message.started" => HermesRunEvent::RunStarted { run_id, session_id },
        "message.delta" | "assistant.delta" => HermesRunEvent::MessageDelta {
            delta: pick_str(payload, &root, &["delta", "text", "content"]),
        },
        "assistant.commentary" => HermesRunEvent::Commentary {
            text: pick_str(payload, &root, &["text", "delta"]),
        },
        "reasoning.available" => HermesRunEvent::ThinkingDelta {
            delta: pick_str(payload, &root, &["delta", "preview", "text"]),
        },
        "tool.progress" => {
            let id = pick_str(payload, &root, &["tool_call_id", "call_id", "id"]);
            let name = pick_str(payload, &root, &["tool_name", "name"]);
            let delta = pick_str(payload, &root, &["delta", "preview", "text"]);
            if name == "_thinking" || name == "thinking" {
                return HermesRunEvent::ThinkingDelta { delta };
            }
            if name.is_empty() && id.is_empty() {
                return HermesRunEvent::Unknown {
                    event_type: "tool.progress".to_string(),
                    raw: truncate_chars(raw, 200),
                };
            }
            HermesRunEvent::ToolStarted {
                id,
                name: if name.is_empty() { "tool".to_string() } else { name },
                args_preview: String::new(),
                preview: delta,
            }
        }
        "tool.started" => {
            let id = pick_str(payload, &root, &["tool_call_id", "call_id", "id"]);
            let name = pick_str(payload, &root, &["tool_name", "name"]);
            let args = args_to_string(payload.get("args").or_else(|| root.get("args")));
            HermesRunEvent::ToolStarted {
                id,
                name: if name.is_empty() { "tool".to_string() } else { name },
                args_preview: truncate_chars(&args, 500),
                preview: pick_str(payload, &root, &["preview"]),
            }
        }
        "tool.completed" => HermesRunEvent::ToolCompleted {
            id: pick_str(payload, &root, &["tool_call_id", "call_id", "id"]),
            name: {
                let n = pick_str(payload, &root, &["tool_name", "name"]);
                if n.is_empty() { "tool".to_string() } else { n }
            },
            preview: truncate_chars(&pick_str(payload, &root, &["preview", "result", "output"]), 900),
        },
        "tool.failed" => HermesRunEvent::ToolFailed {
            id: pick_str(payload, &root, &["tool_call_id", "call_id", "id"]),
            name: {
                let n = pick_str(payload, &root, &["tool_name", "name"]);
                if n.is_empty() { "tool".to_string() } else { n }
            },
            preview: truncate_chars(&pick_str(payload, &root, &["preview", "error", "message"]), 900),
        },
        "subagent.start" => HermesRunEvent::SubagentStart {
            name: pick_str(payload, &root, &["name", "role", "agent", "task"]),
        },
        "subagent.complete" => HermesRunEvent::SubagentComplete {
            name: pick_str(payload, &root, &["name", "role", "agent", "task"]),
        },
        "approval.request" => {
            let req_id = {
                let s = pick_str(payload, &root, &["request_id", "approval_id", "id"]);
                if s.is_empty() { "approval".to_string() } else { s }
            };
            let choices = payload
                .get("choices")
                .or_else(|| root.get("choices"))
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(|s| s.to_string()))
                        .collect::<Vec<_>>()
                })
                .filter(|v| !v.is_empty())
                .unwrap_or_else(|| vec!["once".to_string(), "session".to_string(), "deny".to_string()]);
            HermesRunEvent::ApprovalRequest {
                run_id: run_id.unwrap_or_default(),
                request_id: req_id,
                command: pick_str(payload, &root, &["command"]),
                description: pick_str(payload, &root, &["description", "message", "reason"]),
                choices,
            }
        }
        "approval.responded" => HermesRunEvent::ApprovalResponded {
            choice: pick_str(payload, &root, &["choice"]),
        },
        "run.steered" => HermesRunEvent::RunSteered {
            accepted: payload
                .get("accepted")
                .or_else(|| root.get("accepted"))
                .and_then(|v| v.as_bool())
                .unwrap_or(true),
        },
        "run.completed" | "assistant.completed" => {
            let mut final_resp = pick_str(payload, &root, &["final_response", "output", "response", "text"]);
            if final_resp.is_empty() {
                if let Some(c) = payload
                    .get("message")
                    .and_then(|m| m.get("content"))
                    .and_then(|v| v.as_str())
                {
                    final_resp = c.to_string();
                }
            }
            HermesRunEvent::RunCompleted {
                final_response: if final_resp.is_empty() { None } else { Some(final_resp) },
                session_id,
            }
        }
        "run.failed" | "error" => HermesRunEvent::RunFailed {
            message: pick_str(payload, &root, &["error", "message", "detail"]),
        },
        "run.cancelled" | "run.interrupted" | "run.stopped" => HermesRunEvent::RunCancelled,
        other => HermesRunEvent::Unknown {
            event_type: if other.is_empty() { "unknown".to_string() } else { other.to_string() },
            raw: truncate_chars(raw, 400),
        },
    }
}

pub fn wrap_event_payload(run_id: &str, event: &HermesRunEvent) -> Value {
    json!({
        "run_id": run_id,
        "event": event,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sse_multiline_and_keepalive() {
        let mut p = SseParser::new();
        assert!(p.feed_line(": keep-alive").is_none());
        assert!(p.feed_line("event: message.delta").is_none());
        assert!(p.feed_line("data: {\"delta\":").is_none());
        assert!(p.feed_line("data: \"hello\"}").is_none());
        let frame = p.feed_line("").expect("expected frame");
        assert_eq!(frame.event.as_deref(), Some("message.delta"));
        assert_eq!(frame.data, "{\"delta\":\n\"hello\"}");
    }

    #[test]
    fn test_sse_preserves_event_id_for_resume() {
        let mut p = SseParser::new();
        assert!(p.feed_line("id: 42").is_none());
        assert!(p.feed_line("event: message.delta").is_none());
        assert!(p.feed_line("data: {\"delta\":\"hi\"}").is_none());
        let frame = p.feed_line("").expect("expected frame");
        assert_eq!(frame.id.as_deref(), Some("42"));
        assert_eq!(frame.event.as_deref(), Some("message.delta"));
    }

    #[test]
    fn test_parse_thinking_progress() {
        let frame = SseFrame {
            event: Some("tool.progress".into()),
            id: None,
            data: r#"{"tool_name":"_thinking","delta":"Analyse..."}"#.into(),
        };
        assert_eq!(
            parse_hermes_event(&frame),
            HermesRunEvent::ThinkingDelta {
                delta: "Analyse...".into()
            }
        );
    }

    #[test]
    fn test_parse_tool_lifecycle() {
        let start = SseFrame {
            event: Some("tool.started".into()),
            id: None,
            data: r#"{"tool_call_id":"tc1","tool_name":"brain_recall","args":{"query":"mox"}}"#.into(),
        };
        match parse_hermes_event(&start) {
            HermesRunEvent::ToolStarted { id, name, args_preview, .. } => {
                assert_eq!(id, "tc1");
                assert_eq!(name, "brain_recall");
                assert!(args_preview.contains("mox"));
            }
            other => panic!("unexpected: {:?}", other),
        }

        let done = SseFrame {
            event: Some("tool.completed".into()),
            id: None,
            data: r#"{"tool_call_id":"tc1","tool_name":"brain_recall","result":"ok"}"#.into(),
        };
        assert_eq!(
            parse_hermes_event(&done),
            HermesRunEvent::ToolCompleted {
                id: "tc1".into(),
                name: "brain_recall".into(),
                preview: "ok".into(),
            }
        );
    }

    #[test]
    fn test_parse_approval_and_completed() {
        let ap = SseFrame {
            event: Some("approval.request".into()),
            id: None,
            data: r#"{"run_id":"r1","request_id":"req9","command":"ls","description":"Lister"}"#.into(),
        };
        match parse_hermes_event(&ap) {
            HermesRunEvent::ApprovalRequest { run_id, request_id, command, choices, .. } => {
                assert_eq!(run_id, "r1");
                assert_eq!(request_id, "req9");
                assert_eq!(command, "ls");
                assert_eq!(choices, vec!["once", "session", "deny"]);
            }
            other => panic!("unexpected: {:?}", other),
        }

        let fin = SseFrame {
            event: Some("run.completed".into()),
            id: None,
            data: r#"{"payload":{"final_response":"Terminé.","session_id":"s42"}}"#.into(),
        };
        assert_eq!(
            parse_hermes_event(&fin),
            HermesRunEvent::RunCompleted {
                final_response: Some("Terminé.".into()),
                session_id: Some("s42".into()),
            }
        );
    }
}
