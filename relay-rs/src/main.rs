use axum::{
    extract::{
        ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade},
        State,
    },
    http::StatusCode,
    response::{Html, IntoResponse},
    routing::get,
    Json, Router,
};
use chrono::{Duration as ChronoDuration, Utc};
use futures_util::{SinkExt, StreamExt};
use redis::aio::MultiplexedConnection;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    env,
    net::SocketAddr,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};
use tokio::sync::{mpsc, Notify, RwLock};
use tracing::{info, warn};
use uuid::Uuid;

const DEFAULT_MAX_PAYLOAD: usize = 16 * 1024 * 1024;
const DEFAULT_MAX_PHONES: usize = 32;
const PEER_QUEUE_CAPACITY: usize = 64;
const JOIN_TIMEOUT: Duration = Duration::from_secs(10);
const DAILY_TTL_SECONDS: i64 = 90 * 24 * 3600;
const PLAY_HTML: &str = include_str!("play.html");
const STATS_HTML: &str = include_str!("stats.html");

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

struct CounterGroup {
    http_requests: AtomicU64,
    ws_connections: AtomicU64,
    rooms_created: AtomicU64,
    tv_joins: AtomicU64,
    phone_joins: AtomicU64,
    messages_forwarded: AtomicU64,
    bytes_forwarded: AtomicU64,
}

impl Default for CounterGroup {
    fn default() -> Self {
        Self {
            http_requests: AtomicU64::new(0),
            ws_connections: AtomicU64::new(0),
            rooms_created: AtomicU64::new(0),
            tv_joins: AtomicU64::new(0),
            phone_joins: AtomicU64::new(0),
            messages_forwarded: AtomicU64::new(0),
            bytes_forwarded: AtomicU64::new(0),
        }
    }
}

struct Metrics {
    started_at: Instant,
    totals: CounterGroup,
    pending: CounterGroup,
    active_tvs: AtomicU64,
    active_phones: AtomicU64,
    redis_connected: AtomicBool,
}

impl Default for Metrics {
    fn default() -> Self {
        Self {
            started_at: Instant::now(),
            totals: CounterGroup::default(),
            pending: CounterGroup::default(),
            active_tvs: AtomicU64::new(0),
            active_phones: AtomicU64::new(0),
            redis_connected: AtomicBool::new(false),
        }
    }
}

impl Metrics {
    fn inc_http(&self) {
        self.totals.http_requests.fetch_add(1, Ordering::Relaxed);
        self.pending.http_requests.fetch_add(1, Ordering::Relaxed);
    }
    fn inc_ws(&self) {
        self.totals.ws_connections.fetch_add(1, Ordering::Relaxed);
        self.pending.ws_connections.fetch_add(1, Ordering::Relaxed);
    }
    fn inc_room_created(&self) {
        self.totals.rooms_created.fetch_add(1, Ordering::Relaxed);
        self.pending.rooms_created.fetch_add(1, Ordering::Relaxed);
    }
    fn inc_tv_join(&self) {
        self.totals.tv_joins.fetch_add(1, Ordering::Relaxed);
        self.pending.tv_joins.fetch_add(1, Ordering::Relaxed);
    }
    fn inc_phone_join(&self) {
        self.totals.phone_joins.fetch_add(1, Ordering::Relaxed);
        self.pending.phone_joins.fetch_add(1, Ordering::Relaxed);
    }
    fn add_forwarded(&self, bytes: u64) {
        self.totals.messages_forwarded.fetch_add(1, Ordering::Relaxed);
        self.pending.messages_forwarded.fetch_add(1, Ordering::Relaxed);
        self.totals.bytes_forwarded.fetch_add(bytes, Ordering::Relaxed);
        self.pending.bytes_forwarded.fetch_add(bytes, Ordering::Relaxed);
    }
}

struct AppState {
    rooms: RwLock<HashMap<String, Room>>,
    max_payload: usize,
    max_phones: usize,
    metrics: Metrics,
    redis_client: Option<redis::Client>,
}

impl AppState {
    fn new(max_payload: usize, max_phones: usize, redis_client: Option<redis::Client>) -> Self {
        Self {
            rooms: RwLock::new(HashMap::new()),
            max_payload,
            max_phones,
            metrics: Metrics::default(),
            redis_client,
        }
    }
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

async fn play_page(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    state.metrics.inc_http();
    Html(PLAY_HTML)
}

async fn stats_page() -> impl IntoResponse {
    Html(STATS_HTML)
}

fn parse_stat_map(map: &HashMap<String, u64>, key: &str) -> u64 {
    map.get(key).copied().unwrap_or(0)
}

async fn stats_api(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let active_rooms = state.rooms.read().await.len() as u64;
    let active_tvs = state.metrics.active_tvs.load(Ordering::Relaxed);
    let active_phones = state.metrics.active_phones.load(Ordering::Relaxed);
    let uptime_seconds = state.metrics.started_at.elapsed().as_secs();

    let mut daily = Vec::new();
    let mut redis_ok = state.metrics.redis_connected.load(Ordering::Relaxed);

    if let Some(client) = &state.redis_client {
        if let Ok(mut conn) = client.get_multiplexed_async_connection().await {
            redis_ok = true;
            state.metrics.redis_connected.store(true, Ordering::Relaxed);
            let today = Utc::now().date_naive();
            for offset in 0..14 {
                let d = (today - ChronoDuration::days(offset))
                    .format("%Y-%m-%d")
                    .to_string();
                let key = format!("boardgame:relay:daily:{d}");
                let map: HashMap<String, u64> = redis::cmd("HGETALL")
                    .arg(&key)
                    .query_async(&mut conn)
                    .await
                    .unwrap_or_default();
                if !map.is_empty() || offset == 0 {
                    daily.push(json!({
                        "date": d,
                        "httpRequests": parse_stat_map(&map, "http_requests"),
                        "wsConnections": parse_stat_map(&map, "ws_connections"),
                        "roomsCreated": parse_stat_map(&map, "rooms_created"),
                        "tvJoins": parse_stat_map(&map, "tv_joins"),
                        "phoneJoins": parse_stat_map(&map, "phone_joins"),
                        "messagesForwarded": parse_stat_map(&map, "messages_forwarded"),
                        "bytesForwarded": parse_stat_map(&map, "bytes_forwarded"),
                    }));
                }
            }
        }
    }

    if daily.is_empty() {
        let today = Utc::now().date_naive().format("%Y-%m-%d").to_string();
        daily.push(json!({
            "date": today,
            "httpRequests": state.metrics.totals.http_requests.load(Ordering::Relaxed),
            "wsConnections": state.metrics.totals.ws_connections.load(Ordering::Relaxed),
            "roomsCreated": state.metrics.totals.rooms_created.load(Ordering::Relaxed),
            "tvJoins": state.metrics.totals.tv_joins.load(Ordering::Relaxed),
            "phoneJoins": state.metrics.totals.phone_joins.load(Ordering::Relaxed),
            "messagesForwarded": state.metrics.totals.messages_forwarded.load(Ordering::Relaxed),
            "bytesForwarded": state.metrics.totals.bytes_forwarded.load(Ordering::Relaxed),
        }));
    }

    Json(json!({
        "live": {
            "activeRooms": active_rooms,
            "activeTvs": active_tvs,
            "activePhones": active_phones,
            "uptimeSeconds": uptime_seconds,
            "redisConnected": redis_ok,
        },
        "totals": {
            "httpRequests": state.metrics.totals.http_requests.load(Ordering::Relaxed),
            "wsConnections": state.metrics.totals.ws_connections.load(Ordering::Relaxed),
            "roomsCreated": state.metrics.totals.rooms_created.load(Ordering::Relaxed),
            "tvJoins": state.metrics.totals.tv_joins.load(Ordering::Relaxed),
            "phoneJoins": state.metrics.totals.phone_joins.load(Ordering::Relaxed),
            "messagesForwarded": state.metrics.totals.messages_forwarded.load(Ordering::Relaxed),
            "bytesForwarded": state.metrics.totals.bytes_forwarded.load(Ordering::Relaxed),
        },
        "daily": daily,
    }))
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    state.metrics.inc_ws();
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
                        state.metrics.inc_room_created();
                        state.metrics.inc_tv_join();
                        state.metrics.active_tvs.fetch_add(1, Ordering::Relaxed);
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
                        state.metrics.inc_phone_join();
                        state.metrics.active_phones.fetch_add(1, Ordering::Relaxed);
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
                            state.metrics.add_forwarded(data.len() as u64);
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
                                state.metrics.add_forwarded(data.len() as u64);
                                phone_peer.send_json(json!({ "type": "relay-message", "data": data }));
                            }
                        } else {
                            for phone_peer in room.phones.values() {
                                state.metrics.add_forwarded(data.len() as u64);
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
                        if room.tv.take().is_some() {
                            state.metrics.active_tvs.fetch_sub(1, Ordering::Relaxed);
                        }
                        let mut drained = 0u64;
                        for (_, phone_peer) in room.phones.drain() {
                            drained += 1;
                            phone_peer.send_msg(Message::Close(Some(CloseFrame {
                                code: 1012,
                                reason: "TV disconnected".into(),
                            })));
                        }
                        if drained > 0 {
                            state.metrics.active_phones.fetch_sub(drained, Ordering::Relaxed);
                        }
                        info!(room = %j.room_name, "tv disconnected");
                    }
                    Role::Phone { client_id } => {
                        if room.phones.remove(&client_id).is_some() {
                            state.metrics.active_phones.fetch_sub(1, Ordering::Relaxed);
                        }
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

async fn load_redis_totals(conn: &mut MultiplexedConnection, state: &AppState) {
    let Ok(map): Result<HashMap<String, u64>, _> =
        redis::cmd("HGETALL").arg("boardgame:relay:totals").query_async(conn).await
    else {
        return;
    };
    let load = |dst: &AtomicU64, k: &str| {
        if let Some(&v) = map.get(k) {
            dst.fetch_add(v, Ordering::Relaxed);
        }
    };
    load(&state.metrics.totals.http_requests, "http_requests");
    load(&state.metrics.totals.ws_connections, "ws_connections");
    load(&state.metrics.totals.rooms_created, "rooms_created");
    load(&state.metrics.totals.tv_joins, "tv_joins");
    load(&state.metrics.totals.phone_joins, "phone_joins");
    load(&state.metrics.totals.messages_forwarded, "messages_forwarded");
    load(&state.metrics.totals.bytes_forwarded, "bytes_forwarded");
}

async fn flush_redis_once(conn: &mut MultiplexedConnection, state: &AppState) -> redis::RedisResult<()> {
    let http = state.metrics.pending.http_requests.swap(0, Ordering::Relaxed);
    let ws = state.metrics.pending.ws_connections.swap(0, Ordering::Relaxed);
    let rooms_c = state.metrics.pending.rooms_created.swap(0, Ordering::Relaxed);
    let tvs = state.metrics.pending.tv_joins.swap(0, Ordering::Relaxed);
    let phones = state.metrics.pending.phone_joins.swap(0, Ordering::Relaxed);
    let msgs = state.metrics.pending.messages_forwarded.swap(0, Ordering::Relaxed);
    let bytes = state.metrics.pending.bytes_forwarded.swap(0, Ordering::Relaxed);

    let active_rooms = state.rooms.read().await.len() as u64;
    let active_tvs = state.metrics.active_tvs.load(Ordering::Relaxed);
    let active_phones = state.metrics.active_phones.load(Ordering::Relaxed);
    let today = Utc::now().date_naive().format("%Y-%m-%d").to_string();
    let daily_key = format!("boardgame:relay:daily:{today}");

    let mut pipe = redis::pipe();
    pipe.cmd("HSET")
        .arg("boardgame:relay:live")
        .arg("active_rooms")
        .arg(active_rooms)
        .arg("active_tvs")
        .arg(active_tvs)
        .arg("active_phones")
        .arg(active_phones)
        .arg("updated_at")
        .arg(Utc::now().to_rfc3339())
        .ignore();

    let deltas = [
        ("http_requests", http),
        ("ws_connections", ws),
        ("rooms_created", rooms_c),
        ("tv_joins", tvs),
        ("phone_joins", phones),
        ("messages_forwarded", msgs),
        ("bytes_forwarded", bytes),
    ];
    let mut any_delta = false;
    for (field, val) in deltas {
        if val > 0 {
            any_delta = true;
            pipe.cmd("HINCRBY").arg("boardgame:relay:totals").arg(field).arg(val).ignore();
            pipe.cmd("HINCRBY").arg(&daily_key).arg(field).arg(val).ignore();
        }
    }
    if any_delta {
        pipe.cmd("EXPIRE").arg(&daily_key).arg(DAILY_TTL_SECONDS).ignore();
    }

    if let Err(err) = pipe.query_async::<()>(conn).await {
        // Restore unflushed deltas on error so no counts are lost.
        state.metrics.pending.http_requests.fetch_add(http, Ordering::Relaxed);
        state.metrics.pending.ws_connections.fetch_add(ws, Ordering::Relaxed);
        state.metrics.pending.rooms_created.fetch_add(rooms_c, Ordering::Relaxed);
        state.metrics.pending.tv_joins.fetch_add(tvs, Ordering::Relaxed);
        state.metrics.pending.phone_joins.fetch_add(phones, Ordering::Relaxed);
        state.metrics.pending.messages_forwarded.fetch_add(msgs, Ordering::Relaxed);
        state.metrics.pending.bytes_forwarded.fetch_add(bytes, Ordering::Relaxed);
        return Err(err);
    }
    Ok(())
}

async fn redis_worker(client: redis::Client, state: Arc<AppState>) {
    let mut loaded = false;
    loop {
        match client.get_multiplexed_async_connection().await {
            Ok(mut conn) => {
                state.metrics.redis_connected.store(true, Ordering::Relaxed);
                if !loaded {
                    load_redis_totals(&mut conn, &state).await;
                    loaded = true;
                }
                loop {
                    tokio::time::sleep(Duration::from_secs(5)).await;
                    if let Err(err) = flush_redis_once(&mut conn, &state).await {
                        warn!("redis flush error: {err}");
                        state.metrics.redis_connected.store(false, Ordering::Relaxed);
                        break;
                    }
                }
            }
            Err(err) => {
                state.metrics.redis_connected.store(false, Ordering::Relaxed);
                warn!("redis connect error: {err}");
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        }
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
    let redis_client = env::var("REDIS_URL")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .and_then(|url| match redis::Client::open(url) {
            Ok(c) => Some(c),
            Err(err) => {
                warn!("invalid REDIS_URL: {err}");
                None
            }
        });

    let state = Arc::new(AppState::new(max_payload, max_phones, redis_client.clone()));
    if let Some(client) = redis_client {
        tokio::spawn(redis_worker(client, state.clone()));
    }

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
        .route("/stats", get(stats_page))
        .route("/api/stats", get(stats_api))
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
    use serde_json::{json, Value};
    use std::sync::Arc;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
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
    async fn stats_endpoints_track_http_and_ws_activity() {
        let state = Arc::new(AppState::new(DEFAULT_MAX_PAYLOAD, DEFAULT_MAX_PHONES, None));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let app = build_app(state);
        tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        // Hit /play and /stats
        let mut s1 = tokio::net::TcpStream::connect(addr).await.unwrap();
        s1.write_all(b"GET /play HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n").await.unwrap();
        let mut buf = String::new();
        s1.read_to_string(&mut buf).await.unwrap();
        assert!(buf.starts_with("HTTP/1.1 200 OK"));

        let mut s2 = tokio::net::TcpStream::connect(addr).await.unwrap();
        s2.write_all(b"GET /api/stats HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n").await.unwrap();
        let mut api_buf = String::new();
        s2.read_to_string(&mut api_buf).await.unwrap();
        let body = api_buf.split("\r\n\r\n").nth(1).unwrap();
        let v: Value = serde_json::from_str(body).unwrap();
        assert_eq!(v["totals"]["httpRequests"].as_u64(), Some(1));
    }

    #[tokio::test]
    async fn oversized_frame_returns_close_1009() {
        let state = Arc::new(AppState::new(DEFAULT_MAX_PAYLOAD, DEFAULT_MAX_PHONES, None));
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
