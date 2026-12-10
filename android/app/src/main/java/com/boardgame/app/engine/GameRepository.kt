package com.boardgame.app.engine

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.file.AtomicMoveNotSupportedException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest

data class GameSyncResult(
    val downloaded: Int,
    val alreadyCurrent: Int,
    val total: Int,
    val errors: List<String>,
)

object GameRepository {
    private const val MAX_CATALOG_BYTES = 1024 * 1024
    private const val MAX_BUNDLE_BYTES = 10 * 1024 * 1024
    private const val MAX_GAME_FILE_BYTES = 15 * 1024 * 1024
    private val gameIdPattern = Regex("[a-z0-9][a-z0-9-]{0,63}")
    private val sha256Pattern = Regex("[a-f0-9]{64}")
    private val fileNamePattern = Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,99}")

    fun sync(serverUrl: String, filesDir: File): GameSyncResult {
        val baseUrl = normalizeServerUrl(serverUrl)
        val catalogBytes = requestBytes(URL("$baseUrl/api/games"), MAX_CATALOG_BYTES)
        val catalog = JSONArray(String(catalogBytes, Charsets.UTF_8))
        var downloaded = 0
        var alreadyCurrent = 0
        val errors = mutableListOf<String>()

        for (index in 0 until catalog.length()) {
            val entry = catalog.optJSONObject(index)
            if (entry == null) {
                errors += "В каталоге есть некорректная запись"
                continue
            }
            val id = entry.optString("id")
            try {
                val sha256 = entry.optString("sha256")
                val version = entry.optString("version")
                val sizeBytes = entry.optLong("sizeBytes", -1)
                val downloadUrl = entry.optString("downloadUrl")
                require(gameIdPattern.matches(id)) { "Некорректный id игры" }
                require(sha256Pattern.matches(sha256) && version == sha256.take(16)) { "Некорректная версия игры" }
                require(sizeBytes in 1..MAX_BUNDLE_BYTES.toLong()) { "Недопустимый размер бандла" }
                require(downloadUrl == "/api/games/$id/bundle") { "Недопустимый адрес загрузки" }

                val files = entry.optJSONArray("files") ?: JSONArray()
                val additional = mutableListOf<RemoteFile>()
                for (fileIndex in 0 until files.length()) {
                    val file = files.optJSONObject(fileIndex) ?: error("Некорректный файл игры")
                    val name = file.optString("name")
                    val fileHash = file.optString("sha256")
                    val fileSize = file.optLong("sizeBytes", -1)
                    val fileUrl = file.optString("downloadUrl")
                    require(fileNamePattern.matches(name) && name != "..") { "Некорректное имя файла игры" }
                    require(sha256Pattern.matches(fileHash) && fileSize in 1..MAX_GAME_FILE_BYTES.toLong()) { "Некорректные данные файла игры" }
                    require(fileUrl == "/api/games/$id/files/$name") { "Недопустимый адрес файла игры" }
                    if (name == "bundle.js") {
                        require(fileHash == sha256 && fileSize == sizeBytes) { "Бандл не совпадает с записью каталога" }
                    } else {
                        additional += RemoteFile(name, fileHash, fileSize, fileUrl)
                    }
                }

                val gameDir = File(File(filesDir, "game-cache"), id)
                val target = File(gameDir, "$sha256.js")
                val resourcesReady = additional.all { remote ->
                    val resource = File(File(gameDir, "$sha256.files"), remote.name)
                    resource.isFile && resource.length() == remote.sizeBytes && sha256(resource.readBytes()) == remote.sha256
                }
                if (target.isFile && sha256(target.readBytes()) == sha256 && resourcesReady) {
                    alreadyCurrent++
                    continue
                }

                val bundleUrl = URL("$baseUrl$downloadUrl?version=$version")
                val bytes = requestBytes(bundleUrl, MAX_BUNDLE_BYTES)
                storeBundle(filesDir, id, sha256, sizeBytes, bytes)
                for (remote in additional) {
                    val resourceBytes = requestBytes(URL("$baseUrl${remote.downloadUrl}?version=${remote.sha256.take(16)}"), MAX_GAME_FILE_BYTES)
                    storeResource(filesDir, id, sha256, remote, resourceBytes)
                }
                downloaded++
            } catch (e: Exception) {
                errors += "${entry.optString("title", id)}: ${e.message ?: "ошибка загрузки"}"
            }
        }
        return GameSyncResult(downloaded, alreadyCurrent, catalog.length(), errors)
    }

    private data class RemoteFile(val name: String, val sha256: String, val sizeBytes: Long, val downloadUrl: String)

    private fun storeResource(filesDir: File, id: String, bundleHash: String, remote: RemoteFile, bytes: ByteArray) {
        require(fileNamePattern.matches(remote.name) && remote.name != "..") { "Некорректное имя файла игры" }
        require(bytes.size.toLong() == remote.sizeBytes && sha256(bytes) == remote.sha256) { "Файл ${remote.name} не прошёл проверку целостности" }
        val dir = File(File(File(filesDir, "game-cache"), id), "$bundleHash.files")
        check(dir.mkdirs() || dir.isDirectory) { "Не удалось создать кэш файлов игры" }
        val target = File(dir, remote.name)
        val temporary = File(dir, "${remote.name}.part")
        try {
            temporary.writeBytes(bytes)
            try {
                Files.move(temporary.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
            } catch (_: AtomicMoveNotSupportedException) {
                Files.move(temporary.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
        } finally {
            if (temporary.exists()) temporary.delete()
        }
    }

    internal fun storeBundle(filesDir: File, id: String, expectedSha256: String, expectedSize: Long, bytes: ByteArray): File {
        require(gameIdPattern.matches(id)) { "Некорректный id игры" }
        require(sha256Pattern.matches(expectedSha256)) { "Некорректный SHA-256" }
        require(expectedSize in 1..MAX_BUNDLE_BYTES.toLong()) { "Недопустимый размер бандла" }
        require(bytes.size.toLong() == expectedSize) { "Размер бандла не совпадает с каталогом" }
        require(sha256(bytes) == expectedSha256) { "SHA-256 бандла не совпадает с каталогом" }

        val gameDir = File(File(filesDir, "game-cache"), id)
        check(gameDir.mkdirs() || gameDir.isDirectory) { "Не удалось создать кэш игр" }
        val target = File(gameDir, "$expectedSha256.js")
        val temporary = File(gameDir, "$expectedSha256.js.part")
        try {
            temporary.writeBytes(bytes)
            try {
                Files.move(
                    temporary.toPath(),
                    target.toPath(),
                    StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING,
                )
            } catch (_: AtomicMoveNotSupportedException) {
                Files.move(temporary.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
            }
        } finally {
            if (temporary.exists()) temporary.delete()
        }
        return target
    }

    internal fun normalizeServerUrl(serverUrl: String): String {
        val url = URL(serverUrl.trim())
        require(url.protocol == "http" || url.protocol == "https") { "Используй адрес http:// или https://" }
        require(url.host.isNotBlank() && url.userInfo == null) { "Некорректный адрес сервера" }
        require(url.path.isEmpty() || url.path == "/") { "Укажи адрес сервера без пути" }
        require(url.query == null && url.ref == null) { "Укажи адрес сервера без параметров" }
        return "${url.protocol}://${url.authority}"
    }

    private fun requestBytes(url: URL, maxBytes: Int): ByteArray {
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 5_000
            readTimeout = 15_000
            setRequestProperty("Accept", "application/json, text/javascript")
        }
        try {
            val status = connection.responseCode
            check(status in 200..299) { "Сервер ответил HTTP $status" }
            val contentLength = connection.getHeaderFieldLong("Content-Length", -1)
            require(contentLength <= maxBytes) { "Ответ сервера слишком большой" }
            return connection.inputStream.use { input ->
                val output = ByteArrayOutputStream()
                val buffer = ByteArray(8_192)
                var total = 0
                while (true) {
                    val count = input.read(buffer)
                    if (count < 0) break
                    total += count
                    require(total <= maxBytes) { "Ответ сервера слишком большой" }
                    output.write(buffer, 0, count)
                }
                output.toByteArray()
            }
        } finally {
            connection.disconnect()
        }
    }

    internal fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}
