package com.boardgame.app.engine

import android.content.res.AssetManager
import android.util.Base64
import com.boardgame.app.js.QuickJs
import org.json.JSONObject
import java.io.File

data class GameInfo(
    val id: String,
    val title: String,
    val description: String,
    val icon: String,
    val minPlayers: Int,
    val maxPlayers: Int,
    val assetPath: String? = null,
    val iconAssetPath: String? = null,
    val bundleFile: File? = null,
    val version: String? = null,
)

object GameCatalog {
    /** Load installed versions first, then fill in games bundled in the APK. */
    fun load(assets: AssetManager, filesDir: File): List<GameInfo> {
        val games = linkedMapOf<String, GameInfo>()
        val cacheDir = File(filesDir, "game-cache")
        cacheDir.listFiles()?.filter { it.isDirectory }?.sortedBy { it.name }?.forEach { gameDir ->
            val latest = gameDir.listFiles()
                ?.filter { it.isFile && it.extension == "js" }
                ?.maxByOrNull { it.lastModified() }
                ?: return@forEach
            runCatching { gameInfo(latest.readText(), bundleFile = latest, version = latest.nameWithoutExtension) }
                .getOrNull()
                ?.takeIf { it.id == gameDir.name }
                ?.let { games[it.id] = it }
        }

        val entries = assets.list("games")?.sorted() ?: emptyList()
        entries.forEach { entry ->
            if (entry.endsWith(".js")) {
                val path = "games/$entry"
                if (games.values.none { it.assetPath == path }) {
                    val js = readAssetBundle(assets, path)
                    runCatching { gameInfo(js, assetPath = path) }.getOrNull()?.let { games.putIfAbsent(it.id, it) }
                }
            } else {
                val sub = assets.list("games/$entry") ?: return@forEach
                val bundleName = sub.firstOrNull { it.endsWith(".js") } ?: return@forEach
                val bundlePath = "games/$entry/$bundleName"
                if (games.values.any { it.assetPath == bundlePath }) return@forEach
                val iconPath = if (sub.contains("icon.png")) "games/$entry/icon.png" else null
                val info = if (sub.contains("meta.json")) {
                    runCatching {
                        val meta = JSONObject(readAssetBundle(assets, "games/$entry/meta.json"))
                        gameInfoFromJson(meta, assetPath = bundlePath, iconAssetPath = iconPath)
                    }.getOrNull()
                } else {
                    runCatching {
                        val js = readAssetBundle(assets, bundlePath)
                        gameInfo(js, assetPath = bundlePath, iconAssetPath = iconPath)
                    }.getOrNull()
                }
                info?.let { games.putIfAbsent(it.id, it) }
            }
        }
        return games.values.map { info ->
            if (info.iconAssetPath != null) info
            else {
                val candidate = "games/${info.id}/icon.png"
                val hasIcon = runCatching { assets.list("games/${info.id}")?.contains("icon.png") == true }.getOrDefault(false)
                if (hasIcon) info.copy(iconAssetPath = candidate) else info
            }
        }.sortedBy { it.title }
    }

    fun readBundle(assets: AssetManager, game: GameInfo): String =
        game.bundleFile?.readText() ?: game.assetPath?.let { readAssetBundle(assets, it) }
        ?: error("У игры ${game.id} нет установленного бандла")

    private fun readAssetBundle(assets: AssetManager, path: String): String =
        assets.open(path).bufferedReader().use { it.readText() }

    private fun gameInfoFromJson(
        meta: JSONObject,
        assetPath: String? = null,
        iconAssetPath: String? = null,
        bundleFile: File? = null,
        version: String? = null,
    ): GameInfo = GameInfo(
        id = meta.getString("id"),
        title = meta.getString("title"),
        description = meta.optString("description"),
        icon = meta.optString("icon", "🎲"),
        minPlayers = meta.getInt("minPlayers"),
        maxPlayers = meta.getInt("maxPlayers"),
        assetPath = assetPath,
        iconAssetPath = iconAssetPath,
        bundleFile = bundleFile,
        version = version,
    )

    private fun gameInfo(
        js: String,
        assetPath: String? = null,
        iconAssetPath: String? = null,
        bundleFile: File? = null,
        version: String? = null,
    ): GameInfo {
        val prefix = "/*!__GAME_META__:"
        val start = js.lastIndexOf(prefix)
        val meta = if (start >= 0) {
            val end = js.indexOf("__*/", start + prefix.length)
            val b64 = if (end > start) js.substring(start + prefix.length, end) else ""
            JSONObject(String(Base64.decode(b64, Base64.DEFAULT), Charsets.UTF_8))
        } else {
            QuickJs.eval(js)
            JSONObject(QuickJs.eval("JSON.stringify(__gameMeta)"))
        }
        return gameInfoFromJson(meta, assetPath, iconAssetPath, bundleFile, version)
    }
}
