package com.boardgame.app.ui

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import android.os.Handler
import android.os.Looper
import java.util.UUID
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.verticalScroll
import com.boardgame.app.net.PhoneClient
import com.boardgame.app.scene.SceneJson
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import org.json.JSONObject

private const val DEFAULT_RELAY_URL = "wss://relay.passi.cloud/relay"

private data class JoinLink(val host: String, val room: String, val relay: String?)

private fun parseJoinContent(content: String): JoinLink? {
    val trimmed = content.trim()
    if (trimmed.startsWith("http://", ignoreCase = true) ||
        trimmed.startsWith("https://", ignoreCase = true) ||
        trimmed.startsWith("boardgame://", ignoreCase = true)
    ) {
        val uri = runCatching { Uri.parse(trimmed) }.getOrNull() ?: return null
        val room = uri.getQueryParameter("room")?.trim()?.uppercase().orEmpty()
        val hostParam = uri.getQueryParameter("host")?.trim().orEmpty()
        val portParam = uri.getQueryParameter("port")?.trim()?.ifBlank { "8081" } ?: "8081"
        val relay = uri.getQueryParameter("relay")?.trim()?.takeIf { it.isNotBlank() && it != "null" }
        val resolvedHost = when {
            hostParam.contains(":") -> hostParam
            hostParam.isNotBlank() -> "$hostParam:$portParam"
            !uri.host.isNullOrBlank() -> "${uri.host}:$portParam"
            else -> ""
        }
        if (room.isBlank() || resolvedHost.isBlank()) return null
        return JoinLink(resolvedHost, room, relay)
    }
    return runCatching {
        val j = JSONObject(trimmed)
        JoinLink(
            host = "${j.getString("host")}:${j.getInt("port")}",
            room = j.getString("room"),
            relay = j.optString("relay").takeIf { it.isNotBlank() && it != "null" },
        )
    }.getOrNull()
}

@Composable
fun PhoneScreen(initialJoinUri: String? = null, onBack: () -> Unit = {}) {
    val context = LocalContext.current
    var lang by remember { mutableStateOf(AppLang.load(context)) }
    val t = { ru: String, en: String -> AppStrings.tr(lang, ru, en) }
    val lifecycleOwner = LocalLifecycleOwner.current
    val preferences = remember(context) { context.getSharedPreferences("player-profile", Context.MODE_PRIVATE) }
    val clientToken = remember(preferences) {
        preferences.getString("client-token", null)?.takeIf { it.isNotBlank() }
            ?: java.util.UUID.randomUUID().toString().also { preferences.edit().putString("client-token", it).apply() }
    }
    var stage by remember { mutableStateOf("join") }
    var name by remember(preferences) { mutableStateOf(preferences.getString("name", "") ?: "") }
    var host by remember(preferences) { mutableStateOf(preferences.getString("last-host", "") ?: "") }
    var room by remember(preferences) { mutableStateOf(preferences.getString("last-room", "") ?: "") }
    var savedRelay by remember(preferences) { mutableStateOf(preferences.getString("last-relay", null)) }
    var sceneJson by remember { mutableStateOf<String?>(null) }
    var assetJson by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    var error by remember { mutableStateOf<String?>(null) }
    var client by remember { mutableStateOf<PhoneClient?>(null) }
    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    var showManualAddress by remember { mutableStateOf(false) }
    var connectionAttempt by remember { mutableStateOf(0) }

    fun saveActiveRoom(h: String, r: String, rel: String?) {
        preferences.edit()
            .putString("last-host", h)
            .putString("last-room", r)
            .apply { if (rel != null) putString("last-relay", rel) else remove("last-relay") }
            .apply()
    }

    fun clearActiveRoom() {
        preferences.edit().remove("last-host").remove("last-room").remove("last-relay").apply()
    }

    fun connectToRoom(hostAddress: String, roomCode: String, relayAddress: String? = null) {
        val cleanHost = hostAddress.trim()
        val cleanRoom = roomCode.trim().uppercase()
        val effectiveRelay = relayAddress?.trim()?.takeIf { it.isNotBlank() } ?: DEFAULT_RELAY_URL
        host = cleanHost
        room = cleanRoom
        savedRelay = effectiveRelay
        saveActiveRoom(cleanHost, cleanRoom, effectiveRelay)
        connectionAttempt++
        val attempt = connectionAttempt
        client?.close()
        sceneJson = null
        assetJson = emptyMap()
        error = null
        stage = "connecting"
        try {
        val c = PhoneClient(
            uri = if (cleanHost.isNotBlank()) "ws://$cleanHost" else effectiveRelay,
            relayUri = effectiveRelay,
            roomCode = cleanRoom,
            name = name.trim().ifBlank { t("Игрок", "Player") },
            onScene = { scene -> mainHandler.post { if (attempt == connectionAttempt) { sceneJson = scene.toString(); error = null; stage = "playing" } } },
            onAssets = { assets -> mainHandler.post { if (attempt == connectionAttempt) assetJson = assets.keys().asSequence().associateWith { assets.optString(it) } } },
            onError = { e -> mainHandler.post { if (attempt == connectionAttempt) { error = e; stage = "join" } } },
            onHostLeft = { mainHandler.post { if (attempt == connectionAttempt) { stage = "join"; sceneJson = null; error = t("Связь с ТВ прервалась. Нажмите «Вернуться в игру».", "Lost connection to TV. Tap Rejoin game.") } } },
            token = clientToken,
        )
        client = c
        // A QR contains the TV's LAN address. Try direct first; relay is the automatic fallback.
        if (cleanHost.isNotBlank()) c.connect() else c.connectViaRelayFirst()
        } catch (_: Exception) {
            client?.close()
            stage = "join"
            error = t("Не удалось подключиться. Проверьте адрес ТВ и код комнаты.", "Failed to connect. Check TV address and room code.")
        }
    }

    val scanLauncher = rememberLauncherForActivityResult(ScanContract()) { result ->
        result.contents?.let { content ->
            val link = parseJoinContent(content)
            if (link != null) {
                host = link.host
                room = link.room
                connectToRoom(link.host, link.room, link.relay)
            } else {
                error = t("Не удалось распознать QR", "Could not read QR code")
            }
        }
    }

    LaunchedEffect(initialJoinUri) {
        val link = initialJoinUri?.let { parseJoinContent(it) } ?: return@LaunchedEffect
        host = link.host
        room = link.room
        connectToRoom(link.host, link.room, link.relay)
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                val h = preferences.getString("last-host", "").orEmpty()
                val r = preferences.getString("last-room", "").orEmpty()
                val rel = preferences.getString("last-relay", null)
                if (r.isNotBlank() && client?.isOpen() != true) {
                    connectToRoom(h, r, rel)
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            connectionAttempt++
            client?.close()
        }
    }

    val leaveSession = {
        clearActiveRoom()
        connectionAttempt++
        client?.close()
        client = null
        sceneJson = null
        stage = "join"
    }

    if (stage == "join") {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp),
        ) {
            androidx.compose.foundation.layout.Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.SpaceBetween,
                verticalAlignment = androidx.compose.ui.Alignment.Top,
            ) {
                androidx.compose.foundation.layout.Box(Modifier.weight(1f)) {
                    ScreenHeading(t("Присоединиться\nк игре", "Join\nthe game"), t("Отсканируй QR-код на телевизоре", "Scan the QR code on your TV"), onBack)
                }
                OutlinedButton(onClick = {
                    lang = if (lang == AppLang.RU) AppLang.EN else AppLang.RU
                    AppLang.save(context, lang)
                }) { Text(lang.label) }
            }
            PanelCard {
                Column(
                    Modifier.fillMaxWidth().padding(18.dp),
                    verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedTextField(
                        value = name,
                        onValueChange = {
                            name = it
                            preferences.edit().putString("name", it).apply()
                        },
                        label = { Text(t("Имя", "Name")) },
                        placeholder = { Text(t("Твоё имя", "Your name")) },
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                    )
                }
            }
            if (room.isNotBlank()) {
                Button(
                    onClick = { connectToRoom(host, room, savedRelay) },
                    modifier = Modifier.fillMaxWidth().height(56.dp),
                    shape = RoundedCornerShape(18.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.secondary,
                        contentColor = MaterialTheme.colorScheme.onSecondary,
                    ),
                ) {
                    Text(t("↩  Вернуться в игру ($room)", "↩  Rejoin game ($room)"))
                }
            }
            Button(
                onClick = { scanLauncher.launch(ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)) },
                modifier = Modifier.fillMaxWidth().height(56.dp),
                shape = RoundedCornerShape(18.dp),
            ) {
                Text(t("▦   Сканировать QR и войти", "▦   Scan QR to join"))
            }
            OutlinedButton(onClick = { showManualAddress = !showManualAddress }, modifier = Modifier.fillMaxWidth()) {
                Text(if (showManualAddress) t("Скрыть ручное подключение", "Hide manual join") else t("Подключиться вручную", "Enter room manually"))
            }
            if (showManualAddress) {
                PanelCard {
                    Column(
                        Modifier.fillMaxWidth().padding(18.dp),
                        verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedTextField(
                            value = host,
                            onValueChange = { host = it },
                            label = { Text(t("Хост / адрес (необязательно для relay)", "Host / address (optional for relay)")) },
                            placeholder = { Text(t("Например, 192.168.1.10:8081", "e.g. 192.168.1.10:8081")) },
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                        )
                        OutlinedTextField(
                            value = room,
                            onValueChange = { room = it.uppercase() },
                            label = { Text(t("Код комнаты", "Room code")) },
                            placeholder = { Text(t("Например, DBPC", "e.g. DBPC")) },
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                        )
                        Button(
                            onClick = { connectToRoom(host, room) },
                            enabled = room.isNotBlank(),
                            modifier = Modifier.fillMaxWidth().height(56.dp),
                            shape = RoundedCornerShape(18.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.secondary,
                                contentColor = MaterialTheme.colorScheme.onSecondary,
                            ),
                        ) {
                            Text(t("Подключиться", "Connect"))
                        }
                    }
                }
            }
            error?.let {
                Surface(color = MaterialTheme.colorScheme.error.copy(alpha = 0.12f), shape = RoundedCornerShape(14.dp)) {
                    Text(it, modifier = Modifier.padding(14.dp), color = MaterialTheme.colorScheme.error)
                }
            }
        }
    } else if (stage == "connecting") {
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(16.dp)) {
            ScreenHeading(t("Подключение к комнате", "Connecting to room"), null, leaveSession)
            Text(t("Ждём ответ телевизора…", "Waiting for TV…"), color = MaterialTheme.colorScheme.onSurfaceVariant)
            OutlinedButton(onClick = leaveSession, modifier = Modifier.fillMaxWidth()) { Text(t("Отменить", "Cancel")) }
        }
    } else {
        val parsedScene = remember(sceneJson) { sceneJson?.let(SceneJson::parse) }
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
        ) {
            val sceneLangEn = sceneJson?.let { JSONObject(it).optString("key") } == "language:en"
            ScreenHeading(if (sceneLangEn || lang == AppLang.EN) "Player screen" else "План игрока", null, leaveSession)
            PanelCard {
                Column(Modifier.fillMaxWidth().padding(10.dp)) {
                    parsedScene?.let { Scene(it, { action, payload -> client?.action(action, payload) }, assetJson) }
                        ?: Text(t("Подключение…", "Connecting…"), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

