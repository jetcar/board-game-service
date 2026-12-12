use axum::{
    extract::{
        ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::StatusCode,
    response::{Html, IntoResponse},
    routing::get,
    Router,
};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use std::{collections::HashMap, env, net::SocketAddr, sync::Arc, time::Duration};
use tokio::sync::{mpsc, Notify, RwLock};
use tracing::{info, warn};
use uuid::Uuid;

const DEFAULT_MAX_PAYLOAD: usize = 16 * 1024 * 1024;
const DEFAULT_MAX_PHONES: usize = 32;
const PEER_QUEUE_CAPACITY: usize = 64;
const JOIN_TIMEOUT: Duration = Duration::from_secs(10);
const PLAY_HTML: &str = include_str!("play.html");

#[derive(Clone)]
struct PeerHandle {
    tx: mpsc::Sender<Message>,
    overflow: Arc<Notify>,
}

impl PeerHandle {
    fn send_msg(&self, msg: Message) {
        match self.tx.try_send(msg) {
            Ok(()) | Err(mpsc::error::TrySendError::Closed(_)) => {}
            Err(mpsc::error::TrySendError::Full(_)) => {
                self.overflow.notify_one();
            }
        }
    }

    fn send_json(&self, value: Value) {
        self.send_msg(Message::Text(value.to_string()));
    }
}

struct Room {
    id: Uuid,
    tv: Option<PeerHandle>,
    phones: HashMap<String, PeerHandle>,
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

async fn play_page() -> impl IntoResponse {
    Html(PLAY_HTML)
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.max_message_size(state.max_payload + 4096)
        .max_frame_size(state.max_payload + 4096)
        .on_upgrade(move |socket| handle_socket(socket, state))
}

async fn handle_socket(socket: WebSocket, state: Arc<AppState>) {
    let (mut ws_tx, mut ws_rx) = socket.split();
    let (tx, mut rx) = mpsc::channel::<Message>(PEER_QUEUE_CAPACITY);
    let overflow = Arc::new(Notify::new());
    let peer = PeerHandle {
        tx,
        overflow: overflow.clone(),
    };

    let mut writer = tokio::spawn(async move {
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
    let writer_abort = writer.abort_handle();

    let mut joined: Option<Joined> = None;
    let mut slow_disconnect = false;
    let mut writer_done = false;
    let mut graceful_error_close = false;
    let join_deadline = tokio::time::sleep(JOIN_TIMEOUT);
    tokio::pin!(join_deadline);

    loop {
        let next_msg = if joined.is_none() {
            tokio::select! {
                _ = &mut join_deadline => {
                    peer.send_msg(Message::Close(Some(CloseFrame {
                        code: 1008,
                        reason: "relay-join required".into(),
                    })));
                    break;
                }
                _ = overflow.notified() => {
                    warn!("dropping slow unjoined peer");
                    slow_disconnect = true;
                    break;
                }
                _ = &mut writer => {
                    writer_done = true;
                    break;
                }
                msg = ws_rx.next() => msg,
            }
        } else {
            tokio::select! {
                _ = overflow.notified() => {
                    warn!("disconnecting slow peer (outgoing queue full)");
                    slow_disconnect = true;
                    break;
                }
                _ = &mut writer => {
                    writer_done = true;
                    break;
                }
                msg = ws_rx.next() => msg,
            }
        };

        let msg = match next_msg {
            Some(Ok(msg)) => msg,
            Some(Err(err)) => {
                let err_text = err.to_string();
                if err_text.contains("Capacity") || err_text.contains("too long") || err_text.contains("too big") {
                    peer.send_msg(Message::Close(Some(CloseFrame {
                        code: 1009,
                        reason: "Message too big".into(),
                    })));
                    graceful_error_close = true;
                }
                break;
            }
            None => break,
        };

        match msg {
            Message::Text(raw) => {
                let Ok(Value::Object(map)) = serde_json::from_str::<Value>(&raw) else {
                    peer.send_msg(Message::Close(Some(CloseFrame {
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
                        peer.send_msg(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "Invalid relay-join".into(),
                        })));
                        break;
                    };

                    if !is_valid_room(room_name) || (role != "tv" && role != "phone") {
                        peer.send_msg(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "Invalid relay-join".into(),
                        })));
                        break;
                    }

                    let mut rooms = state.rooms.write().await;
                    let room = rooms.entry(room_name.to_string()).or_default();

                    if role == "phone" && room.tv.is_none() {
                        peer.send_json(
                            json!({
                                "type": "error",
                                "message": "Телевизор не подключён к комнате. Подключитесь напрямую или повторите позже."
                            }),
                        );
                        peer.send_msg(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "TV not connected".into(),
                        })));
                        if room.tv.is_none() && room.phones.is_empty() {
                            rooms.remove(room_name);
                        }
                        break;
                    }

                    if role == "tv" && room.tv.is_some() {
                        peer.send_msg(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "TV already joined".into(),
                        })));
                        break;
                    }

                    if role == "phone" && room.phones.len() >= state.max_phones {
                        peer.send_msg(Message::Close(Some(CloseFrame {
                            code: 1008,
                            reason: "Room is full".into(),
                        })));
                        break;
                    }

                    if role == "tv" {
                        room.id = Uuid::new_v4();
                        room.tv = Some(peer.clone());
                        joined = Some(Joined {
                            room_name: room_name.to_string(),
                            room_id: room.id,
                            role: Role::Tv,
                        });
                        peer.send_json(json!({ "type": "relay-ready" }));
                        info!(room = room_name, "tv joined");
                    } else {
                        let client_id = Uuid::new_v4().to_string();
                        room.phones.insert(client_id.clone(), peer.clone());
                        joined = Some(Joined {
                            room_name: room_name.to_string(),
                            room_id: room.id,
                            role: Role::Phone {
                                client_id: client_id.clone(),
                            },
                        });
                        peer.send_json(json!({ "type": "relay-ready", "clientId": client_id }));
                        info!(room = room_name, client_id = %client_id, "phone joined");
                    }
                    continue;
                }

                let Some(ref j) = joined else { continue };
                let msg_type = map.get("type").and_then(Value::as_str).unwrap_or("");

                if msg_type == "relay-ping" {
                    peer.send_json(json!({ "type": "relay-pong" }));
                    continue;
                }

                let Some(data) = map.get("data").and_then(Value::as_str) else {
                    peer.send_msg(Message::Close(Some(CloseFrame {
                        code: 1008,
                        reason: "Invalid relay-message".into(),
                    })));
                    break;
                };

                if msg_type != "relay-message" || data.len() > state.max_payload {
                    peer.send_msg(Message::Close(Some(CloseFrame {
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
                        if let Some(tv_peer) = &room.tv {
                            tv_peer.send_json(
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
                            if let Some(phone_peer) = room.phones.get(target_id) {
                                phone_peer.send_json(json!({ "type": "relay-message", "data": data }));
                            }
                        } else {
                            for phone_peer in room.phones.values() {
                                phone_peer.send_json(
                                    json!({ "type": "relay-message", "data": data }),
                                );
                            }
                        }
                    }
                }
            }
            Message::Binary(_) => {
                peer.send_msg(Message::Close(Some(CloseFrame {
                    code: 1003,
                    reason: "Text messages only".into(),
                })));
                break;
            }
            Message::Close(frame) => {
                peer.send_msg(Message::Close(frame));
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
                        for (_, phone_peer) in room.phones.drain() {
                            phone_peer.send_msg(Message::Close(Some(CloseFrame {
                                code: 1012,
                                reason: "TV disconnected".into(),
                            })));
                        }
                        info!(room = %j.room_name, "tv disconnected");
                    }
                    Role::Phone { client_id } => {
                        room.phones.remove(&client_id);
                        if let Some(tv_peer) = &room.tv {
                            tv_peer.send_json(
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

    drop(peer);
    if !writer_done {
        if slow_disconnect {
            writer_abort.abort();
            let _ = writer.await;
        } else if tokio::time::timeout(Duration::from_secs(2), &mut writer)
            .await
            .is_err()
        {
            writer_abort.abort();
            let _ = writer.await;
        }
    }
    if graceful_error_close {
        // Give the peer a brief window to read the close frame before dropping ws_rx
        // so Windows TCP does not send RST over unread oversized-frame tail bytes.
        tokio::time::sleep(Duration::from_millis(150)).await;
    }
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

    let app = build_app(state);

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

fn build_app(state: Arc<AppState>) -> Router {
    Router::new()
        .route("/", get(play_page))
        .route("/play", get(play_page))
        .route("/health", get(health))
        .route("/relay", get(ws_handler))
        .with_state(state)
}

async fn shutdown_signal() {
    if let Err(err) = tokio::signal::ctrl_c().await {
        warn!("ctrl_c handler error: {err}");
    }
}

#[cfg(test)]
mod tests {
    use super::{build_app, is_valid_room, AppState, DEFAULT_MAX_PAYLOAD, DEFAULT_MAX_PHONES};
    use futures_util::{SinkExt, StreamExt};
    use serde_json::json;
    use std::collections::HashMap;
    use std::sync::Arc;
    use tokio::sync::RwLock;
    use tokio_tungstenite::{connect_async, tungstenite::Message as TMsg};

    #[test]
    fn validates_room_names() {
        assert!(is_valid_room("ABCD"));
        assert!(is_valid_room("room_1-test"));
        assert!(!is_valid_room(""));
        assert!(!is_valid_room("bad room"));
        assert!(!is_valid_room("bad/room"));
        assert!(!is_valid_room(&"a".repeat(65)));
    }

    #[tokio::test]
    async fn oversized_frame_returns_close_1009() {
        let state = Arc::new(AppState {
            rooms: RwLock::new(HashMap::new()),
            max_payload: DEFAULT_MAX_PAYLOAD,
            max_phones: DEFAULT_MAX_PHONES,
        });
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app = build_app(state);
        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        let url = format!("ws://{addr}/relay");
        let (mut ws, _) = connect_async(&url).await.unwrap();
        ws.send(TMsg::Text(
            json!({ "type": "relay-join", "role": "tv", "room": "OVERSIZE" }).to_string(),
        ))
        .await
        .unwrap();
        let _ready = ws.next().await.unwrap().unwrap();

        let big = json!({
            "type": "relay-message",
            "data": "x".repeat(DEFAULT_MAX_PAYLOAD + 4096)
        })
        .to_string();
        let _ = ws.send(TMsg::Text(big)).await;

        let mut close_code = None;
        while let Some(item) = ws.next().await {
            if let Ok(TMsg::Close(frame)) = item {
                close_code = frame.map(|f| f.code.into());
                break;
            }
        }
        assert_eq!(close_code, Some(1009u16));
    }
}
