package com.boardgame.app.net

import android.util.Log
import com.boardgame.app.engine.GameEngine
import org.java_websocket.WebSocket
import org.java_websocket.client.WebSocketClient
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.handshake.ServerHandshake
import org.java_websocket.server.WebSocketServer
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.URI
import java.util.Timer
import java.util.TimerTask

/** TV remains authoritative; phones may connect directly or through the message-only relay. */
class TvServer(
    private val engine: GameEngine,
    val port: Int,
    private val relayUri: String? = null,
) {
    val roomCode: String = RoomCode.new()
    private data class PhonePeer(val id: String, val direct: WebSocket? = null)
    private val phones = mutableMapOf<String, PhonePeer>()
    private val playerByPeer = mutableMapOf<String, String>()
    private val pidByName = mutableMapOf<String, String>()
    private val nameByPid = mutableMapOf<String, String>()
    private val tokenByPid = mutableMapOf<String, String>()
    private val lastPhoneScenes = mutableMapOf<String, String>()
    @Volatile private var phoneCount = 0
    val connectedPhoneCount: Int get() = phoneCount
    private var server: WebSocketServer? = null
    private var relay: WebSocketClient? = null
    private var lastRelayPingAt = 0L
    private var stopped = false
    private var relayReconnect: Timer? = null

    fun start() {
        server = object : WebSocketServer(InetSocketAddress(port)) {
            override fun onOpen(conn: WebSocket, handshake: ClientHandshake) {}
            override fun onClose(conn: WebSocket, code: Int, reason: String, remote: Boolean) {
                removePeer("direct:${conn.hashCode()}")
            }
            override fun onMessage(conn: WebSocket, message: String) {
                handlePhoneMessage(PhonePeer("direct:${conn.hashCode()}", conn), message)
            }
            override fun onError(conn: WebSocket?, ex: Exception) { Log.e("BoardGame", "Direct WS error", ex) }
            override fun onStart() {}
        }.apply { isReuseAddr = true }
        server?.start()
        stopped = false
        connectRelay()
    }

    private fun connectRelay() {
        val uri = relayUri ?: return
        val socket = object : WebSocketClient(URI(uri)) {
                override fun onOpen(handshake: ServerHandshake) {
                    send(JSONObject().put("type", "relay-join").put("role", "tv").put("room", roomCode).toString())
                }
                override fun onMessage(message: String) {
                    try {
                        val envelope = JSONObject(message)
                        when (envelope.optString("type")) {
                            "relay-ready" -> Log.i("BoardGame", "Relay ready for room $roomCode")
                            "relay-left" -> removePeer("relay:${envelope.optString("clientId")}")
                            "relay-message" -> {
                                val id = envelope.optString("clientId")
                                val data = envelope.optString("data")
                                if (id.isNotBlank() && data.isNotBlank()) handlePhoneMessage(PhonePeer("relay:$id"), data)
                            }
                            "error" -> Log.e("BoardGame", "Relay: ${envelope.optString("message")}")
                        }
                    } catch (e: Exception) { Log.e("BoardGame", "Invalid relay message", e) }
                }
                override fun onClose(code: Int, reason: String, remote: Boolean) {
                    Log.w("BoardGame", "Relay disconnected: $reason")
                    scheduleRelayReconnect(this)
                }
                override fun onError(ex: Exception) {
                    Log.e("BoardGame", "Relay connection error", ex)
                    scheduleRelayReconnect(this)
                }
        }
        relay = socket
        socket.setConnectionLostTimeout(0)
        socket.connect()
    }

    private fun scheduleRelayReconnect(socket: WebSocketClient) {
        if (stopped || relay !== socket || relayReconnect != null) return
        relayReconnect = Timer("tv-relay-reconnect", true).apply {
            schedule(object : TimerTask() {
                override fun run() {
                    relayReconnect?.cancel()
                    relayReconnect = null
                    if (!stopped && relay === socket) connectRelay()
                }
            }, 2_000)
        }
    }

    private fun handlePhoneMessage(peer: PhonePeer, message: String) {
        try {
            val msg = JSONObject(message)
            when (msg.optString("type")) {
                "hello" -> if (msg.optString("role") == "phone" && msg.optString("room").uppercase() == roomCode) handleHello(peer, msg)
                "action" -> {
                    val pid = playerByPeer[peer.id] ?: return
                    val a = msg.optJSONObject("action") ?: return
                    engine.dispatch(pid, a.optString("type"), a.opt("payload").takeIf { a.has("payload") })
                    broadcastToPhones()
                }
            }
        } catch (e: Exception) { Log.e("BoardGame", "WS error", e) }
    }

    private fun handleHello(peer: PhonePeer, msg: JSONObject) {
        if (playerByPeer.containsKey(peer.id)) return
        val name = msg.optString("name", "").trim()
        if (name.isEmpty()) {
            sendTo(peer, JSONObject().put("type", "error").put("message", "Введите имя игрока."))
            return
        }
        val key = name.lowercase()
        val token = msg.optString("token", "").trim()
        val existingPid = pidByName[key]
        if (existingPid != null && phones.containsKey(existingPid)) {
            if (token.isNotEmpty() && tokenByPid[existingPid] == token) {
                phones.remove(existingPid)?.let { old ->
                    playerByPeer.remove(old.id)
                    runCatching { old.direct?.close() }
                }
                Log.i("BoardGame", "player replaced active session: $name -> $existingPid")
            } else {
                sendTo(peer, JSONObject().put("type", "error").put("message", "Имя «$name» уже занято."))
                return
            }
        }
        val pid = if (existingPid != null) {
            Log.i("BoardGame", "player rejoined: $name -> $existingPid")
            existingPid
        } else {
            val created = engine.addPlayer(name)
            Log.i("BoardGame", "player joined: $name -> $created")
            pidByName[key] = created
            nameByPid[created] = key
            created
        }
        if (token.isNotEmpty()) tokenByPid[pid] = token
        phones[pid] = peer
        phoneCount = phones.size
        playerByPeer[peer.id] = pid
        lastPhoneScenes.remove(pid)
        sendTo(peer, JSONObject().put("type", "welcome").put("role", "phone").put("playerId", pid).put("room", roomCode))
        sendTo(peer, JSONObject().put("type", "assets").put("assets", engine.assets()))
        sendPhone(peer, pid)
        broadcastToPhones()
    }

    private fun removePeer(peerId: String) {
        val pid = playerByPeer.remove(peerId) ?: return
        phones.remove(pid)
        lastPhoneScenes.remove(pid)
        phoneCount = phones.size
        val inLobby = runCatching { engine.snapshot().optBoolean("lobby", false) }.getOrDefault(false)
        if (inLobby) {
            nameByPid.remove(pid)?.let { pidByName.remove(it) }
            tokenByPid.remove(pid)
            engine.removePlayer(pid)
        } else {
            Log.i("BoardGame", "player disconnected mid-game (kept slot for rejoin): $pid")
        }
        broadcastToPhones()
    }

    private fun sendTo(peer: PhonePeer, data: JSONObject) {
        val encoded = data.toString()
        val direct = peer.direct
        if (direct != null) {
            if (direct.isOpen) direct.send(encoded)
        } else {
            relay?.takeIf { it.isOpen }?.send(JSONObject().put("type", "relay-message").put("clientId", peer.id.removePrefix("relay:")).put("data", encoded).toString())
        }
    }

    fun publicScene(): JSONObject = engine.publicScene()
    fun displaySnapshot(): JSONObject = engine.snapshot()
    fun assets(): JSONObject = engine.assets()
    fun hostAction(action: String, payload: Any? = null) {
        val hostPlayer = phones.keys.firstOrNull() ?: return
        engine.dispatch(hostPlayer, action, payload)
        broadcastToPhones()
    }
    fun tick(dtMs: Long) {
        engine.tick(dtMs)
        val now = System.currentTimeMillis()
        if (now - lastRelayPingAt >= 20_000) {
            relay?.takeIf { it.isOpen }?.send(JSONObject().put("type", "relay-ping").toString())
            lastRelayPingAt = now
        }
        broadcastToPhones()
    }

    private fun broadcastToPhones() {
        val snap = engine.snapshot()
        val public = snap.getJSONObject("public")
        val players = snap.optJSONObject("players") ?: JSONObject()
        for ((pid, peer) in phones) {
            if (peer.direct == null && relay?.isOpen != true) continue
            val scene = players.optJSONObject(pid) ?: public
            val encoded = scene.toString()
            if (lastPhoneScenes[pid] == encoded) continue
            lastPhoneScenes[pid] = encoded
            sendTo(peer, JSONObject().put("type", "snapshot").put("screen", "phone").put("scene", scene))
        }
    }

    private fun sendPhone(peer: PhonePeer, pid: String) {
        val snap = engine.snapshot()
        val scene = snap.optJSONObject("players")?.optJSONObject(pid) ?: snap.getJSONObject("public")
        lastPhoneScenes[pid] = scene.toString()
        sendTo(peer, JSONObject().put("type", "snapshot").put("screen", "phone").put("scene", scene))
    }

    fun stop() {
        stopped = true
        relayReconnect?.cancel()
        relayReconnect = null
        try { relay?.close() } catch (_: Exception) {}
        try { server?.stop() } catch (_: Exception) {}
    }
}
