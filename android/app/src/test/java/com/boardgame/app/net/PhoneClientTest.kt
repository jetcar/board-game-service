package com.boardgame.app.net

import org.java_websocket.WebSocket
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.WebSocketServer
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.net.InetSocketAddress
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import java.util.Timer
import java.util.TimerTask

class PhoneClientTest {
    private class Endpoint(val receive: (WebSocket, JSONObject) -> Unit) : WebSocketServer(InetSocketAddress("127.0.0.1", 0), 1) {
        val ready = CountDownLatch(1)
        override fun onStart() { ready.countDown() }
        override fun onOpen(conn: WebSocket, handshake: ClientHandshake) {}
        override fun onClose(conn: WebSocket, code: Int, reason: String, remote: Boolean) {}
        override fun onError(conn: WebSocket?, ex: Exception) {}
        override fun onMessage(conn: WebSocket, message: String) { receive(conn, JSONObject(message)) }
        fun open(): Endpoint { start(); assertTrue(ready.await(3, TimeUnit.SECONDS)); return this }
        val uri: String get() = "ws://127.0.0.1:$port"
    }
    private fun snapshot(conn: WebSocket) {
        conn.send("""{"type":"welcome"}""")
        conn.send("""{"type":"assets","assets":{"card":"data:image/png;base64,AAAA"}}""")
        conn.send("""{"type":"snapshot","scene":{"kind":"text","text":"Joined"}}""")
    }

    @Test fun directJoinPreservesStructuredButtonPayload() {
        val joined = CountDownLatch(1); val action = CountDownLatch(1)
        var received: JSONObject? = null
        val server = Endpoint { conn, msg ->
            if (msg.optString("type") == "hello") snapshot(conn)
            else { received = msg.getJSONObject("action"); action.countDown() }
        }.open()
        val client = PhoneClient(server.uri, null, "ROOM", "Test", { joined.countDown() }, {}, {}, {}, 500)
        try {
            client.connect(); assertTrue(joined.await(3, TimeUnit.SECONDS))
            client.action("buy", JSONObject().put("what", "barn").put("region", "4"))
            assertTrue(action.await(3, TimeUnit.SECONDS))
            assertEquals("barn", received!!.getJSONObject("payload").getString("what"))
        } finally { client.close(); server.stop(1000) }
    }

    @Test fun silentRelayFallsBackEvenAfterHelloWasSent() {
        val joined = CountDownLatch(1); val errors = AtomicInteger()
        val tv = Endpoint { conn, msg -> if (msg.optString("type") == "hello") snapshot(conn) }.open()
        val relay = Endpoint { conn, msg ->
            if (msg.optString("type") == "relay-join") conn.send("""{"type":"relay-ready","clientId":"test"}""")
            // Deliberately drop hello: the room has no responding TV.
        }.open()
        val client = PhoneClient(tv.uri, relay.uri, "ROOM", "Test", { joined.countDown() }, {}, { errors.incrementAndGet() }, {}, 250)
        try {
            client.connectViaRelayFirst(); assertTrue(joined.await(4, TimeUnit.SECONDS)); assertEquals(0, errors.get())
        } finally { client.close(); relay.stop(1000); tv.stop(1000) }
    }

    @Test fun relayRejectionFallsBackToDirect() {
        val joined = CountDownLatch(1)
        val tv = Endpoint { conn, msg -> if (msg.optString("type") == "hello") snapshot(conn) }.open()
        val relay = Endpoint { conn, _ -> conn.send("""{"type":"error","message":"No TV"}""") }.open()
        val client = PhoneClient(tv.uri, relay.uri, "ROOM", "Test", { joined.countDown() }, {}, {}, {}, 500)
        try { client.connectViaRelayFirst(); assertTrue(joined.await(3, TimeUnit.SECONDS)) }
        finally { client.close(); relay.stop(1000); tv.stop(1000) }
    }

    @Test fun twoSilentEndpointsReportFailureOnceInsteadOfWaitingForever() {
        val failure = CountDownLatch(1); val errors = AtomicInteger()
        val tv = Endpoint { _, _ -> }.open(); val relay = Endpoint { _, _ -> }.open()
        val client = PhoneClient(tv.uri, relay.uri, "ROOM", "Test", {}, {}, { errors.incrementAndGet(); failure.countDown() }, {}, 250)
        try {
            client.connect(); assertTrue(failure.await(3, TimeUnit.SECONDS)); assertEquals(1, errors.get())
        } finally { client.close(); relay.stop(1000); tv.stop(1000) }
    }

    @Test fun malformedRelayReportsFailureAfterDirectTimeout() {
        val failure = CountDownLatch(1)
        val tv = Endpoint { _, _ -> }.open()
        val client = PhoneClient(tv.uri, "not a uri", "ROOM", "Test", {}, {}, { failure.countDown() }, {}, 200)
        try { client.connect(); assertTrue(failure.await(3, TimeUnit.SECONDS)) }
        finally { client.close(); tv.stop(1000) }
    }

    @Test fun welcomeExtendsDeadlineUntilAssetsAndSceneArrive() {
        val joined = CountDownLatch(1); val errors = AtomicInteger(); val timer = Timer(true)
        val tv = Endpoint { conn, msg ->
            if (msg.optString("type") == "hello") {
                conn.send("""{"type":"welcome"}""")
                timer.schedule(object : TimerTask() { override fun run() {
                    conn.send("""{"type":"snapshot","scene":{"kind":"text","text":"Ready"}}""")
                } }, 600)
            }
        }.open()
        val client = PhoneClient(tv.uri, null, "ROOM", "Test", { joined.countDown() }, {}, { errors.incrementAndGet() }, {}, 400)
        try { client.connect(); assertTrue(joined.await(3, TimeUnit.SECONDS)); assertEquals(0, errors.get()) }
        finally { client.close(); timer.cancel(); tv.stop(1000) }
    }
}
