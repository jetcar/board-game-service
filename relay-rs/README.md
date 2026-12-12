# boardgame-relay (Rust)

Лёгкий message-only WebSocket relay-сервер для платформы «ТВ + телефоны». Полностью совместим с `/relay` из [server.ts](../src/host/server.ts).

## Эндпоинты

- `GET /health` — `200 ok` (health check для облака / Kubernetes)
- `GET /relay` — WebSocket upgrade (`relay-join`, `relay-ping`, `relay-message`, `relay-left`)

## Переменные окружения

| Переменная | По умолчанию | Описание |
| --- | --- | --- |
| `PORT` | `8080` | Порт HTTP/WebSocket сервера |
| `RELAY_MAX_PAYLOAD` | `16777216` (16 MiB) | Максимальный размер поля `data` в `relay-message` |
| `RELAY_MAX_PHONES` | `32` | Максимум телефонов в одной комнате |
| `RUST_LOG` | `boardgame_relay=info` | Уровень логирования |

## Локальный запуск

```bash
cargo test
cargo run --release
```

## Docker

```bash
docker build -t boardgame-relay .
docker run -p 8080:8080 boardgame-relay
```
