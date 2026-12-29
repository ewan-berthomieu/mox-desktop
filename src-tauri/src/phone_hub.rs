use crate::brain::AgentNotificationDTO;
use axum::extract::ws::{Message, WebSocket};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::{mpsc, oneshot};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PhoneNodeStatusDTO {
    pub connected: bool,
    pub device_name: String,
    pub ios_version: String,
    pub battery_percent: i64,
    pub battery_state: String,
    pub capabilities: Vec<String>,
    pub allowed_shortcuts: Vec<String>,
    pub last_seen: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PhoneNodeInvokeResponse {
    pub ok: bool,
    #[serde(rename = "resultJSON")]
    pub result_json: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PhoneNodeEnvelope {
    #[serde(rename = "type")]
    pub msg_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub request_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool: Option<String>,
    #[serde(rename = "argumentsJSON", skip_serializing_if = "Option::is_none")]
    pub arguments_json: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ok: Option<bool>,
    #[serde(rename = "resultJSON", skip_serializing_if = "Option::is_none")]
    pub result_json: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<PhoneNodeStatusDTO>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub notification: Option<AgentNotificationDTO>,
}

struct Inner {
    status: PhoneNodeStatusDTO,
    tx: Option<mpsc::UnboundedSender<String>>,
    pending: HashMap<String, oneshot::Sender<PhoneNodeInvokeResponse>>,
}

pub struct PhoneNodeHub {
    inner: Mutex<Inner>,
}

impl PhoneNodeHub {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(Inner {
                status: PhoneNodeStatusDTO {
                    battery_percent: -1,
                    battery_state: "unknown".into(),
                    ..Default::default()
                },
                tx: None,
                pending: HashMap::new(),
            }),
        }
    }

    pub fn current_status(&self) -> PhoneNodeStatusDTO {
        self.inner.lock().unwrap().status.clone()
    }

    pub fn broadcast_notification(&self, notif: &AgentNotificationDTO) -> bool {
        let tx = self.inner.lock().unwrap().tx.clone();
        let Some(tx) = tx else {
            return false;
        };
        let env = PhoneNodeEnvelope {
            msg_type: "notification".into(),
            request_id: None,
            tool: None,
            arguments_json: None,
            ok: None,
            result_json: None,
            error: None,
            status: None,
            notification: Some(notif.clone()),
        };
        if let Ok(json) = serde_json::to_string(&env) {
            return tx.send(json).is_ok();
        }
        false
    }

    pub async fn invoke(&self, tool: &str, args_json: &str, timeout_secs: u64) -> PhoneNodeInvokeResponse {
        let req_id = uuid::Uuid::new_v4().to_string();
        let (rx, tx_opt) = {
            let mut inner = self.inner.lock().unwrap();
            let Some(tx) = inner.tx.clone() else {
                return PhoneNodeInvokeResponse {
                    ok: false,
                    result_json: "{}".into(),
                    error: Some("iPhone non connecté — ouvrez MOX sur l'iPhone (Wi-Fi/VPN actif).".into()),
                };
            };
            let (resp_tx, resp_rx) = oneshot::channel();
            inner.pending.insert(req_id.clone(), resp_tx);
            (resp_rx, Some(tx))
        };

        let env = PhoneNodeEnvelope {
            msg_type: "command".into(),
            request_id: Some(req_id.clone()),
            tool: Some(tool.to_string()),
            arguments_json: Some(args_json.to_string()),
            ok: None,
            result_json: None,
            error: None,
            status: None,
            notification: None,
        };
        let Ok(payload) = serde_json::to_string(&env) else {
            self.inner.lock().unwrap().pending.remove(&req_id);
            return PhoneNodeInvokeResponse {
                ok: false,
                result_json: "{}".into(),
                error: Some("Erreur sérialisation".into()),
            };
        };

        if tx_opt.unwrap().send(payload).is_err() {
            self.inner.lock().unwrap().pending.remove(&req_id);
            return PhoneNodeInvokeResponse {
                ok: false,
                result_json: "{}".into(),
                error: Some("iPhone déconnecté".into()),
            };
        }

        match tokio::time::timeout(Duration::from_secs(timeout_secs), rx).await {
            Ok(Ok(res)) => res,
            Ok(Err(_)) => PhoneNodeInvokeResponse {
                ok: false,
                result_json: "{}".into(),
                error: Some("Connexion iPhone interrompue".into()),
            },
            Err(_) => {
                self.inner.lock().unwrap().pending.remove(&req_id);
                PhoneNodeInvokeResponse {
                    ok: false,
                    result_json: "{}".into(),
                    error: Some(format!("Timeout ({timeout_secs}s) en attendant l'iPhone.")),
                }
            }
        }
    }

    pub async fn handle_socket(self: Arc<Self>, socket: WebSocket) {
        let (mut ws_tx, mut ws_rx) = socket.split();
        let (tx, mut rx) = mpsc::unbounded_channel::<String>();

        {
            let mut inner = self.inner.lock().unwrap();
            inner.tx = Some(tx);
            inner.status.connected = true;
            inner.status.last_seen = Some(chrono::Utc::now().to_rfc3339());
            for (_, w) in inner.pending.drain() {
                let _ = w.send(PhoneNodeInvokeResponse {
                    ok: false,
                    result_json: "{}".into(),
                    error: Some("iPhone reconnecté; réessayez.".into()),
                });
            }
        }

        let send_task = tokio::spawn(async move {
            while let Some(text) = rx.recv().await {
                if ws_tx.send(Message::Text(text.into())).await.is_err() {
                    break;
                }
            }
        });

        while let Some(Ok(msg)) = ws_rx.next().await {
            match msg {
                Message::Text(text) => {
                    self.handle_text(&text);
                }
                Message::Close(_) => break,
                _ => {}
            }
        }

        send_task.abort();
        let mut inner = self.inner.lock().unwrap();
        inner.tx = None;
        inner.status.connected = false;
        for (_, w) in inner.pending.drain() {
            let _ = w.send(PhoneNodeInvokeResponse {
                ok: false,
                result_json: "{}".into(),
                error: Some("iPhone déconnecté".into()),
            });
        }
    }

    fn handle_text(&self, raw: &str) {
        let Ok(env) = serde_json::from_str::<PhoneNodeEnvelope>(raw) else {
            return;
        };
        match env.msg_type.as_str() {
            "hello" | "status" => {
                let mut inner = self.inner.lock().unwrap();
                if let Some(mut st) = env.status {
                    st.connected = true;
                    st.last_seen = Some(chrono::Utc::now().to_rfc3339());
                    inner.status = st;
                } else {
                    inner.status.connected = true;
                    inner.status.last_seen = Some(chrono::Utc::now().to_rfc3339());
                }
            }
            "ping" => {
                let mut inner = self.inner.lock().unwrap();
                inner.status.last_seen = Some(chrono::Utc::now().to_rfc3339());
                if let Some(ref tx) = inner.tx {
                    let _ = tx.send(r#"{"type":"pong"}"#.to_string());
                }
            }
            "result" => {
                let Some(rid) = env.request_id else {
                    return;
                };
                let waiter = self.inner.lock().unwrap().pending.remove(&rid);
                if let Some(w) = waiter {
                    let _ = w.send(PhoneNodeInvokeResponse {
                        ok: env.ok.unwrap_or(false),
                        result_json: env.result_json.unwrap_or_else(|| "{}".into()),
                        error: env.error,
                    });
                }
            }
            _ => {}
        }
    }
}
