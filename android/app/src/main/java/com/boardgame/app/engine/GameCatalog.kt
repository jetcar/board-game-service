package com.boardgame.app.engine

import android.content.res.AssetManager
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
            val paths = if (entry.endsWith(".js")) {
                listOf("games/$entry") // Backward compatibility with older APKs.
            } else {
                assets.list("games/$entry")?.filter { it.endsWith(".js") }?.map { "games/$entry/$it" } ?: emptyList()
            }
            paths.forEach { path ->
                if (games.values.none { it.assetPath == path }) {
                    val js = readAssetBundle(assets, path)
                    runCatching { gameInfo(js, assetPath = path) }.getOrNull()?.let { games.putIfAbsent(it.id, it) }
                }
            }
        }
        return games.values.sortedBy { it.title }
    }

    fun readBundle(assets: AssetManager, game: GameInfo): String =
        game.bundleFile?.readText() ?: game.assetPath?.let { readAssetBundle(assets, it) }
        ?: error("У игры ${game.id} нет установленного бандла")

    private fun readAssetBundle(assets: AssetManager, path: String): String =
        assets.open(path).bufferedReader().use { it.readText() }

    private fun gameInfo(js: String, assetPath: String? = null, bundleFile: File? = null, version: String? = null): GameInfo {
        QuickJs.eval(js)
        val meta = JSONObject(QuickJs.eval("JSON.stringify(__gameMeta)"))
        return GameInfo(
            id = meta.getString("id"),
            title = meta.getString("title"),
            description = meta.optString("description"),
            icon = meta.optString("icon", "🎲"),
            minPlayers = meta.getInt("minPlayers"),
            maxPlayers = meta.getInt("maxPlayers"),
            assetPath = assetPath,
            bundleFile = bundleFile,
            version = version,
        )
    }
}
