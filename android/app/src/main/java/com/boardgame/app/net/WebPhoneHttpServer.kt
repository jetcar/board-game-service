package com.boardgame.app.net

import android.util.Log
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors

/** Minimal LAN HTTP server on the TV that serves the browser phone client (play.html). */
class WebPhoneHttpServer(
    val port: Int,
    private val htmlBytes: ByteArray,
) {
    @Volatile private var running = false
    private var serverSocket: ServerSocket? = null
    private val pool = Executors.newCachedThreadPool()

    fun start() {
        if (running) return
        running = true
        pool.execute {
            try {
                val ss = ServerSocket(port)
                serverSocket = ss
                Log.i("BoardGame", "TV web phone server listening on port $port")
                while (running) {
                    val client = try { ss.accept() } catch (_: Exception) { break }
                    pool.execute { handle(client) }
                }
            } catch (e: Exception) {
                if (running) Log.e("BoardGame", "TV web HTTP server error", e)
            }
        }
    }

    private fun handle(socket: Socket) {
        socket.use { s ->
            try {
                s.soTimeout = 3_000
                val reader = BufferedReader(InputStreamReader(s.getInputStream()))
                val requestLine = reader.readLine() ?: return
                while (true) {
                    val line = reader.readLine()
                    if (line.isNullOrEmpty()) break
                }
                val path = requestLine.split(" ").getOrNull(1)?.substringBefore("?") ?: "/"
                val out = s.getOutputStream()
                if (path == "/" || path == "/play") {
                    val header = buildString {
                        append("HTTP/1.1 200 OK\r\n")
                        append("Content-Type: text/html; charset=utf-8\r\n")
                        append("Content-Length: ${htmlBytes.size}\r\n")
                        append("Cache-Control: no-cache\r\n")
                        append("Connection: close\r\n\r\n")
                    }.toByteArray(Charsets.UTF_8)
                    out.write(header)
                    out.write(htmlBytes)
                } else {
                    val body = "Not Found".toByteArray(Charsets.UTF_8)
                    val header = "HTTP/1.1 404 Not Found\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n".toByteArray(Charsets.UTF_8)
                    out.write(header)
                    out.write(body)
                }
                out.flush()
            } catch (_: Exception) {
                // ignore aborted browser prefetch
            }
        }
    }

    fun stop() {
        running = false
        try { serverSocket?.close() } catch (_: Exception) {}
        serverSocket = null
        pool.shutdownNow()
    }
}
