package com.boardgame.app.engine

import com.sun.net.httpserver.HttpServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.Assert.assertThrows
import org.json.JSONArray
import org.json.JSONObject
import java.net.InetSocketAddress
import java.nio.file.Files

class GameRepositoryTest {

    @Test
    fun downloadsVerifiesCachesAndKeepsPreviousVersions() {
        val oldBundle = "old bundle".toByteArray()
        val newBundle = "new official bundle".toByteArray()
        val gameAsset = "checked resource asset".toByteArray()
        val oldHash = GameRepository.sha256(oldBundle)
        val newHash = GameRepository.sha256(newBundle)
        val assetHash = GameRepository.sha256(gameAsset)
        val filesDir = Files.createTempDirectory("game-repository-test").toFile()
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        val entry = JSONObject()
            .put("id", "demo")
            .put("title", "Demo")
            .put("version", newHash.take(16))
            .put("sha256", newHash)
            .put("sizeBytes", newBundle.size)
            .put("downloadUrl", "/api/games/demo/bundle")
            .put("files", JSONArray()
                .put(JSONObject().put("name", "bundle.js").put("sha256", newHash).put("sizeBytes", newBundle.size).put("downloadUrl", "/api/games/demo/files/bundle.js"))
                .put(JSONObject().put("name", "board.dat").put("sha256", assetHash).put("sizeBytes", gameAsset.size).put("downloadUrl", "/api/games/demo/files/board.dat")))
        server.createContext("/api/games") { exchange ->
            val body = if (exchange.requestURI.path == "/api/games") {
                JSONArray().put(entry).toString().toByteArray()
            } else if (exchange.requestURI.path.endsWith("/board.dat")) {
                gameAsset
            } else {
                newBundle
            }
            exchange.sendResponseHeaders(200, body.size.toLong())
            exchange.responseBody.use { it.write(body) }
        }
        server.start()

        try {
            GameRepository.storeBundle(filesDir, "demo", oldHash, oldBundle.size.toLong(), oldBundle)
            val url = "http://127.0.0.1:${server.address.port}"

            val first = GameRepository.sync(url, filesDir)
            assertEquals(1, first.downloaded)
            assertEquals(0, first.alreadyCurrent)
            assertTrue(first.errors.isEmpty())
            val cachedAsset = filesDir.resolve("game-cache/demo/$newHash.files/board.dat")
            assertTrue(cachedAsset.isFile)
            assertEquals(assetHash, GameRepository.sha256(cachedAsset.readBytes()))

            val second = GameRepository.sync(url, filesDir)
            assertEquals(0, second.downloaded)
            assertEquals(1, second.alreadyCurrent)
            assertTrue(second.errors.isEmpty())

            val versions = Files.list(filesDir.toPath().resolve("game-cache/demo")).use { it.count() }
            assertEquals(3, versions)
        } finally {
            server.stop(0)
            filesDir.deleteRecursively()
        }
    }

    @Test
    fun rejectsBundleWithWrongHashAndUnsafeId() {
        val filesDir = Files.createTempDirectory("game-repository-invalid-test").toFile()
        try {
            assertThrows(IllegalArgumentException::class.java) {
                GameRepository.storeBundle(filesDir, "../outside", "0".repeat(64), 1, byteArrayOf(1))
            }
            assertThrows(IllegalArgumentException::class.java) {
                GameRepository.storeBundle(filesDir, "demo", "0".repeat(64), 1, byteArrayOf(1))
            }
            assertTrue(filesDir.walkTopDown().none { it.isFile })
        } finally {
            filesDir.deleteRecursively()
        }
    }
}
