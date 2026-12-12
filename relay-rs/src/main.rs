use axum::{
    extract::{
        ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::StatusCode,
    response::IntoResponse,
    routing::get,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use std::{collections::HashMap, env, net::SocketAddr, sync::Arc, time::Duration};
use tokio::sync::{mpsc, RwLock};
use tracing::{info, warn};
use uuid::Uuid;

const DEFAULT_MAX_PAYLOAD: usize = 16 * 1024 * 1024;
const DEFAULT_MAX_PHONES: usize = 32;
const JOIN_TIMEOUT: Duration = Duration::from_secs(10);

type PeerTx = mpsc::UnboundedSender<Message>;

struct Room {
    id: Uuid,
    tv: Option<PeerTx>,
    phones: HashMap<String, PeerTx>,
}

impl Default for Room {
    fn default() -> Self {
        Self {
            id: Uuid::new_v4(),
            tv: None,
            phones: HashMap::new(),
        }
    }
}

struct AppState {
    rooms: RwLock<HashMap<String, Room>>,
    max_payload: usize,
    max_phones: usize,
}

#[derive(Clone)]
enum Role {
    Tv,
    Phone { client_id: String },
}

struct Joined {
    room_name: String,
    room_id: Uuid,
    role: Role,
}

fn is_valid_room(room: &str) -> bool {
    !room.is_empty()
        && room.len() <= 64
        && room
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
}

async fn health() -> impl IntoResponse {
    (StatusCode::OK, "ok")
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.max_message_size(state.max_payload + 4096)
        .max_frame_size(state.max_payload + 4096)
        .on_upgrade(move |socket| handle_socket(socket, state))
}

fn send_json(tx: &PeerTx, value: Value) {
    let _ = tx.send(Message::Text(value.to_string()));
}

async fn handle_socket(socket: WebSocket, state: Arc<AppState>) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();

    let writer = tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            let is_close = matches!(msg, Message::Close(_));
            if ws_tx.send(msg).await.is_err() {
                break;
            }
            if is_close {
                let _ = ws_tx.flush().await;
                break;
            }
        }
        let _ = ws_tx.close().await;
    });

    let mut joined: Option<Joined> = None;
    let join_deadline = tokio::time::sleep(JOIN_TIMEOUT);
    tokio::pin!(join_deadline);

    loop {
        let next_msg = if joined.is_none() {
            tokio::select! {
                _ = &mut join_deadline => {
                    let _ = tx.send(Message::Close(Some(CloseFrame {
                        code: 1008,
                        reason: "relay-join required".into(),
                    })));
                    break;
                }
                msg = ws_rx.next() => msg,
            }
        } else {
            ws_rx.next().await
        };

        let msg = match next_msg {
            Some(Ok(msg)) => msg,
            Some(Err(err)) => {
                let err_text = err.to_string();
                if err_text.contains("Capacity") || err_text.contains("too long") || err_text.contains("too big") {
                    let _ = tx.send(Message::Close(Some(CloseFrame {
                        code: 1009,
                        reason: "Message too big".into(),
                    })));
                }
                break;
            }
            None => break,
        };

        match msg {
            Message::Text(raw) => {
                let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&raw) else {
                    let _ = tx.send(Message::Close(Some(CloseFrame {
                        code: 1007,
                        reason: "Invalid JSON".into(),
                    })));
                    break;
                };

                if joined.is_none() {
                    let msg_type = map.get("type").and_then(Value::as_str);
                    let role = map.get("role").and_then(Value::as_str);
                    let room_name = map.get("room").and_then(Value::as_str);

                    let (Some("relay-join"), Some(role), Some(room_name)) =
                        (msg_type, role, room_name)
                    else {
                        let _ = tx.send(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "Invalid relay-join".into(),
                        })));
                        break;
                    };

                    if !is_valid_room(room_name) || (role != "tv" && role != "phone") {
                        let _ = tx.send(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "Invalid relay-join".into(),
                        })));
                        break;
                    }

                    let mut rooms = state.rooms.write().await;
                    let room = rooms.entry(room_name.to_string()).or_default();

                    if role == "phone" && room.tv.is_none() {
                        send_json(
                            &tx,
                            json!({
                                "type": "error",
                                "message": "Телевизор не подключён к комнате. Подключитесь напрямую или повторите позже."
                            }),
                        );
                        let _ = tx.send(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "TV not connected".into(),
                        })));
                        if room.tv.is_none() && room.phones.is_empty() {
                            rooms.remove(room_name);
                        }
                        break;
                    }

                    if role == "tv" && room.tv.is_some() {
                        let _ = tx.send(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "TV already joined".into(),
                        })));
                        break;
                    }

                    if role == "phone" && room.phones.len() >= state.max_phones {
                        let _ = tx.send(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "Room is full".into(),
                        })));
                        break;
                    }

                    if role == "tv" {
                        room.id = Uuid::new_v4();
                        room.tv = Some(tx.clone());
                        joined = Some(Joined {
                            room_name: room_name.to_string(),
                            room_id: room.id,
                            role: Role::Tv,
                        });
                        send_json(&tx, json!({ "type": "relay-ready" }));
                        info!(room = room_name, "tv joined");
                    } else {
                        let client_id = Uuid::new_v4().to_string();
                        room.phones.insert(client_id.clone(), tx.clone());
                        joined = Some(Joined {
                            room_name: room_name.to_string(),
                            room_id: room.id,
                            role: Role::Phone {
                                client_id: client_id.clone(),
                            },
                        });
                        send_json(&tx, json!({ "type": "relay-ready", "clientId": client_id }));
                        info!(room = room_name, client_id = %client_id, "phone joined");
                    }
                    continue;
                }

                let Some(ref j) = joined else { continue };
                let msg_type = map.get("type").and_then(Value::as_str).unwrap_or("");

                if msg_type == "relay-ping" {
                    send_json(&tx, json!({ "type": "relay-pong" }));
                    continue;
                }

                let Some(data) = map.get("data").and_then(Value::as_str) else {
                    let _ = tx.send(Message::Close(Some(CloseFrame {
                        code: 1008,
                        reason: "Invalid relay-message".into(),
                    })));
                    break;
                };

                if msg_type != "relay-message" || data.len() > state.max_payload {
                    let _ = tx.send(Message::Close(Some(CloseFrame {
                        code: 1008,
                        reason: "Invalid relay-message".into(),
                    })));
                    break;
                }

                let rooms = state.rooms.read().await;
                let Some(room) = rooms.get(&j.room_name) else {
                    break;
                };
                if room.id != j.room_id {
                    break;
                }

                match &j.role {
                    Role::Phone { client_id } => {
                        if let Some(tv_tx) = &room.tv {
                            send_json(
                                tv_tx,
                                json!({
                                    "type": "relay-message",
                                    "clientId": client_id,
                                    "data": data
                                }),
                            );
                        }
                    }
                    Role::Tv => {
                        if let Some(target_id) = map.get("clientId").and_then(Value::as_str) {
                            if let Some(phone_tx) = room.phones.get(target_id) {
                                send_json(phone_tx, json!({ "type": "relay-message", "data": data }));
                            }
                        } else {
                            for phone_tx in room.phones.values() {
                                send_json(
                                    phone_tx,
                                    json!({ "type": "relay-message", "data": data }),
                                );
                            }
                        }
                    }
                }
            }
            Message::Binary(_) => {
                let _ = tx.send(Message::Close(Some(CloseFrame {
                    code: 1003,
                    reason: "Text messages only".into(),
                })));
                break;
            }
            Message::Close(frame) => {
                let _ = tx.send(Message::Close(frame));
                break;
            }
            Message::Ping(_) | Message::Pong(_) => {}
        }
    }

    if let Some(j) = joined {
        let mut rooms = state.rooms.write().await;
        if let Some(room) = rooms.get_mut(&j.room_name) {
            if room.id == j.room_id {
                match j.role {
                    Role::Tv => {
                        room.tv = None;
                        for (_, phone_tx) in room.phones.drain() {
                            let _ = phone_tx.send(Message::Close(Some(CloseFrame {
                                code: 1012,
                                reason: "TV disconnected".into(),
                            })));
                        }
                        info!(room = %j.room_name, "tv disconnected");
                    }
                    Role::Phone { client_id } => {
                        room.phones.remove(&client_id);
                        if let Some(tv_tx) = &room.tv {
                            send_json(
                                tv_tx,
                                json!({ "type": "relay-left", "clientId": client_id }),
                            );
                        }
                        info!(room = %j.room_name, client_id = %client_id, "phone left");
                    }
                }
                if room.tv.is_none() && room.phones.is_empty() {
                    rooms.remove(&j.room_name);
                }
            }
        }
    }

    drop(tx);
    let _ = writer.await;
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            env::var("RUST_LOG").unwrap_or_else(|_| "boardgame_relay=info".to_string()),
        )
        .init();

    let port: u16 = env::var("PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(8080);
    let max_payload: usize = env::var("RELAY_MAX_PAYLOAD")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_MAX_PAYLOAD);
    let max_phones: usize = env::var("RELAY_MAX_PHONES")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(DEFAULT_MAX_PHONES);

    let state = Arc::new(AppState {
        rooms: RwLock::new(HashMap::new()),
        max_payload,
        max_phones,
    });

    let app = Router::new()
        .route("/health", get(health))
        .route("/relay", get(ws_handler))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    info!("boardgame-relay listening on {addr} (max_payload={max_payload}, max_phones={max_phones})");

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind TCP listener");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("server error");
}

async fn shutdown_signal() {
    if let Err(err) = tokio::signal::ctrl_c().await {
        warn!("ctrl_c handler error: {err}");
    }
}

#[cfg(test)]
mod tests {
    use super::is_valid_room;

    #[test]
    fn validates_room_names() {
        assert!(is_valid_room("ABCD"));
        assert!(is_valid_room("room_1-test"));
        assert!(!is_valid_room(""));
        assert!(!is_valid_room("bad room"));
        assert!(!is_valid_room("bad/room"));
        assert!(!is_valid_room(&"a".repeat(65)));
    }
}
