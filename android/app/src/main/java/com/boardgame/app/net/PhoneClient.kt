package com.boardgame.app.net

import org.java_websocket.client.WebSocketClient
import org.java_websocket.handshake.ServerHandshake
import org.java_websocket.drafts.Draft_6455
import org.json.JSONObject
import java.net.URI
import java.util.Timer
import java.util.TimerTask

/** Bounded room handshake with one fallback transport; a scene confirms a successful join. */
class PhoneClient(
    private val uri: String,
    private val relayUri: String?,
    private val roomCode: String,
    private val name: String,
    private val onScene: (JSONObject) -> Unit,
    private val onAssets: (JSONObject) -> Unit,
    private val onError: (String) -> Unit,
    private val onHostLeft: () -> Unit,
    private val joinTimeoutMs: Long = 6_000,
    private val token: String? = null,
) {
    @Volatile private var ws: WebSocketClient? = null
    private var relayMode = false
    private var clientId: String? = null
    @Volatile private var appConnected = false
    @Volatile private var closed = false
    private var heartbeat: Timer? = null
    private var joinDeadline: Timer? = null
    private var deadlineGeneration = 0L
    private val attempted = mutableSetOf<Boolean>()

    fun connect() = connectTo(uri, false)

    fun connectViaRelayFirst() {
        connectTo(relayUri ?: uri, relayUri != null)
    }

    @Synchronized
    private fun connectTo(address: String, viaRelay: Boolean) {
        if (closed) return
        attempted.add(viaRelay)
        val endpoint = try {
            URI(address).also { require(it.scheme in listOf("ws", "wss") && !it.host.isNullOrBlank()) }
        } catch (_: Exception) {
            val fallback = !viaRelay
            if (!attempted.contains(fallback) && (!fallback || relayUri != null)) {
                connectTo(if (fallback) relayUri!! else uri, fallback)
            } else {
                close()
                onError("Некорректный адрес комнаты. Отсканируйте QR на ТВ заново.")
            }
            return
        }
        appConnected = false
        joinDeadline?.cancel()
        heartbeat?.cancel()
        val previous = ws
        ws = null
        previous?.close()
        relayMode = viaRelay
        clientId = null
        val socket = object : WebSocketClient(endpoint, Draft_6455(), null, joinTimeoutMs.toInt()) {
            override fun onOpen(handshake: ServerHandshake) {
                synchronized(this@PhoneClient) {
                if (ws !== this || closed) { close(); return }
                if (viaRelay) {
                    send(JSONObject().put("type", "relay-join").put("role", "phone").put("room", roomCode).toString())
                } else sendHello()
                }
            }

            override fun onMessage(message: String) {
                synchronized(this@PhoneClient) {
                if (ws !== this || closed) return
                try {
                    val envelope = JSONObject(message)
                    if (viaRelay) {
                        when (envelope.optString("type")) {
                            "relay-ready" -> {
                                clientId = envelope.optString("clientId").takeIf { it.isNotBlank() }
                                sendHello()
                                startHeartbeat(this)
                            }
                            "relay-message" -> handleAppMessage(envelope.optString("data"))
                            "relay-pong" -> Unit
                            "error" -> failed(this, envelope.optString("message", "Комната недоступна"))
                        }
                    } else handleAppMessage(message)
                } catch (_: Exception) { failed(this, "Не удалось прочитать ответ комнаты") }
                }
            }

            override fun onClose(code: Int, reason: String, remote: Boolean) {
                if (ws !== this || closed) return
                failed(this, "Соединение с комнатой закрыто")
            }

            override fun onError(ex: Exception) {
                if (ws !== this || closed) return
                failed(this, "Не удалось подключиться к комнате")
            }
        }
        ws = socket
        socket.setConnectionLostTimeout(0)
        armJoinDeadline(socket, joinTimeoutMs)
        socket.connect()
    }

    @Synchronized
    private fun armJoinDeadline(socket: WebSocketClient, timeoutMs: Long) {
        joinDeadline?.cancel()
        val generation = ++deadlineGeneration
        joinDeadline = Timer("phone-join-deadline", true).apply {
            schedule(object : TimerTask() {
                override fun run() {
                    synchronized(this@PhoneClient) {
                        if (generation == deadlineGeneration) failed(socket, "Комната не ответила. Проверьте, что игра открыта на ТВ, и отсканируйте QR ещё раз.")
                    }
                }
            }, timeoutMs)
        }
    }

    @Synchronized
    private fun failed(socket: WebSocketClient, message: String) {
        if (ws !== socket || closed) return
        deadlineGeneration++
        joinDeadline?.cancel()
        heartbeat?.cancel()
        if (!appConnected) {
            val fallback = !relayMode
            if (!attempted.contains(fallback) && (!fallback || relayUri != null)) {
                connectTo(if (fallback) relayUri!! else uri, fallback)
                return
            }
        }
        val wasConnected = appConnected
        ws = null
        socket.close()
        if (wasConnected) onHostLeft() else onError(message)
    }

    private fun startHeartbeat(socket: WebSocketClient) {
        heartbeat?.cancel()
        heartbeat = Timer("relay-heartbeat", true).apply {
            scheduleAtFixedRate(object : TimerTask() {
                override fun run() {
                    if (ws === socket && socket.isOpen && !closed) {
                        socket.send(JSONObject().put("type", "relay-ping").toString())
                    }
                }
            }, 20_000, 20_000)
        }
    }

    private fun sendHello() {
        val hello = JSONObject()
            .put("type", "hello")
            .put("role", "phone")
            .put("room", roomCode)
            .put("name", name)
            .apply { if (!token.isNullOrBlank()) put("token", token) }
            .toString()
        sendApp(hello)
    }

    fun isOpen(): Boolean = !closed && ws?.isOpen == true

    private fun handleAppMessage(message: String) {
        val msg = JSONObject(message)
        when (msg.optString("type")) {
            "welcome" -> ws?.let { armJoinDeadline(it, joinTimeoutMs * 3) }
            "assets" -> onAssets(msg.optJSONObject("assets") ?: JSONObject())
            "snapshot" -> {
                val scene = msg.optJSONObject("scene") ?: return
                appConnected = true
                deadlineGeneration++
                joinDeadline?.cancel()
                onScene(scene)
            }
            "host-left" -> onHostLeft()
            "error" -> ws?.let { failed(it, msg.optString("message")) }
        }
    }

    private fun sendApp(message: String) {
        val socket = ws?.takeIf { it.isOpen } ?: return
        if (relayMode) socket.send(JSONObject().put("type", "relay-message").put("data", message).toString())
        else socket.send(message)
    }

    fun action(type: String, payload: Any?) {
        val action = JSONObject().put("type", type).apply { if (payload != null) put("payload", payload) }
        sendApp(JSONObject().put("type", "action").put("action", action).toString())
    }

    @Synchronized
    fun close() {
        closed = true
        deadlineGeneration++
        joinDeadline?.cancel()
        heartbeat?.cancel()
        try { ws?.close() } catch (_: Exception) {}
    }
}
