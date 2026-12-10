package com.boardgame.app.engine

import com.boardgame.app.js.QuickJs
import org.json.JSONObject

/**
 * Drives one game bundle (the IIFE JS produced by scripts/bundle-games.mjs).
 * The bundle defines __gameMeta and __createRuntime(seed); the whole game
 * runtime (state, actions, render) lives inside QuickJS.
 */
class GameEngine(bundleJs: String) {
    init {
        QuickJs.eval(bundleJs)
    }

    fun meta(): JSONObject = JSONObject(QuickJs.eval("JSON.stringify(__gameMeta)"))

    fun assets(): JSONObject = JSONObject(QuickJs.eval("JSON.stringify(__gameAssets || {})"))

    fun start(seed: Long) {
        QuickJs.eval("__runtime = __createRuntime($seed)")
    }

    fun addPlayer(name: String): String {
        val json = QuickJs.eval("JSON.stringify(__runtime.addPlayer(${JSONObject.quote(name)}))")
        return JSONObject("""{"v":$json}""").getString("v")
    }

    fun removePlayer(playerId: String) {
        QuickJs.eval("__runtime.removePlayer(${JSONObject.quote(playerId)})")
    }

    fun dispatch(playerId: String, type: String, payload: Any?) {
        val action = JSONObject()
            .put("playerId", playerId)
            .put("type", type)
            .apply { if (payload != null) put("payload", payload) }
        QuickJs.eval("__runtime.dispatch($action)")
    }

    fun tick(dtMs: Long) {
        QuickJs.eval("__runtime.tick($dtMs)")
    }

    fun snapshot(): JSONObject = JSONObject(QuickJs.eval("JSON.stringify(__runtime.snapshot())"))

    fun publicScene(): JSONObject = snapshot().getJSONObject("public")

    fun privateScene(playerId: String): JSONObject =
        snapshot().getJSONObject("players").optJSONObject(playerId) ?: publicScene()
}
