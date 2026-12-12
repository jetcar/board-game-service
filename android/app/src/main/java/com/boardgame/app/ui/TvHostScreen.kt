package com.boardgame.app.ui

import android.content.Context
import android.os.Build
import android.util.Log
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.focusable
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.ui.graphics.Color
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.boardgame.app.engine.GameCatalog
import com.boardgame.app.engine.GameEngine
import com.boardgame.app.engine.GameInfo
import com.boardgame.app.engine.GameRepository
import com.boardgame.app.net.LanIp
import com.boardgame.app.net.Qr
import com.boardgame.app.net.TvServer
import com.boardgame.app.net.WebPhoneHttpServer
import java.net.URLEncoder
import com.boardgame.app.scene.SceneJson
import com.boardgame.app.scene.SceneNode
import kotlinx.coroutines.delay
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

private const val PORT = 8081
private const val WEB_PORT = 8082
private const val DEFAULT_RELAY_URL = "wss://relay.passi.cloud/relay"

private fun buildUniversalJoinUrl(catalogUrl: String, tvIp: String, wsPort: Int, webPort: Int, roomCode: String, relayUri: String?): String {
    val enc = { s: String -> URLEncoder.encode(s, "UTF-8") }
    val cleanCatalog = catalogUrl.trim().trimEnd('/')
    val useCatalogWeb = cleanCatalog.startsWith("http://", ignoreCase = true) || cleanCatalog.startsWith("https://", ignoreCase = true)
    val isLocalEmulatorCatalog = cleanCatalog.contains("10.0.2.2") || cleanCatalog.contains("127.0.0.1") || cleanCatalog.contains("localhost")
    val relayWebBase = relayUri?.trim()?.takeIf { it.isNotEmpty() }
        ?.replaceFirst(Regex("^wss://", RegexOption.IGNORE_CASE), "https://")
        ?.replaceFirst(Regex("^ws://", RegexOption.IGNORE_CASE), "http://")
        ?.replace(Regex("/relay/?$", RegexOption.IGNORE_CASE), "")
        ?.trimEnd('/')
    val base = when {
        !relayWebBase.isNullOrBlank() -> "$relayWebBase/play"
        useCatalogWeb && !isLocalEmulatorCatalog -> "$cleanCatalog/play"
        else -> "http://$tvIp:$webPort/play"
    }
    val params = mutableListOf("room=${enc(roomCode)}")
    if (!relayUri.isNullOrBlank()) params += "relay=${enc(relayUri)}"
    params += "host=${enc(tvIp)}"
    params += "port=$wsPort"
    return "$base?${params.joinToString("&")}"
}

@Composable
fun TvHostScreen(initialGameId: String? = null, onBack: () -> Unit = {}) {
    val context = LocalContext.current
    var lang by remember { mutableStateOf(AppLang.load(context)) }
    val t = { ru: String, en: String -> AppStrings.tr(lang, ru, en) }
    var games by remember { mutableStateOf<List<GameInfo>>(emptyList()) }
    var game by remember { mutableStateOf<GameInfo?>(null) }
    val preferences = remember(context) { context.getSharedPreferences("game-catalog", Context.MODE_PRIVATE) }
    var catalogUrl by remember { mutableStateOf(preferences.getString("server-url", "http://10.0.2.2:8080") ?: "") }
    var isSyncing by remember { mutableStateOf(false) }
    var syncMessage by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        val list = withContext(Dispatchers.IO) { GameCatalog.load(context.assets, context.filesDir) }
        games = list
        if (initialGameId != null) game = list.find { it.id == initialGameId }
    }

    val refreshCatalog = {
        if (!isSyncing) {
            preferences.edit().putString("server-url", catalogUrl.trim()).apply()
            isSyncing = true
            syncMessage = t("Подключаемся к каталогу…", "Connecting to catalog…")
            scope.launch {
                val result = runCatching {
                    withContext(Dispatchers.IO) { GameRepository.sync(catalogUrl, context.filesDir) }
                }
                games = withContext(Dispatchers.IO) { GameCatalog.load(context.assets, context.filesDir) }
                syncMessage = result.fold(
                    onSuccess = { sync ->
                        val summary = t(
                            "Скачано: ${sync.downloaded} · уже актуальны: ${sync.alreadyCurrent}",
                            "Downloaded: ${sync.downloaded} · up to date: ${sync.alreadyCurrent}",
                        )
                        if (sync.errors.isEmpty()) summary else "$summary · ${sync.errors.first()}"
                    },
                    onFailure = {
                        t(
                            "Каталог недоступен: ${it.message ?: "проверь адрес сервера"}. Сохранённые игры доступны офлайн.",
                            "Catalog unavailable: ${it.message ?: "check server URL"}. Bundled games work offline.",
                        )
                    },
                )
                isSyncing = false
            }
        }
    }

    var focusedGame by remember { mutableStateOf<GameInfo?>(null) }

    val current = game
    if (current == null) {
        val activeDescription = (focusedGame ?: games.firstOrNull())?.let {
            "${AppStrings.gameTitle(it.id, it.title, lang)} — ${AppStrings.gameDescription(it.id, it.description, lang)}"
        } ?: t("Каталог игр для компании", "Board games for TV + phones")
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 32.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                Box(Modifier.weight(1f)) { ScreenHeading(t("Выбери игру", "Choose a game"), activeDescription) }
                androidx.compose.material3.OutlinedButton(onClick = {
                    lang = if (lang == AppLang.RU) AppLang.EN else AppLang.RU
                    AppLang.save(context, lang)
                }) {
                    Text(if (lang == AppLang.RU) "🌐 RU → EN" else "🌐 EN → RU")
                }
            }
            val cols = 5
            games.chunked(cols).forEach { rowGames ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    rowGames.forEach { g ->
                        GameIconTile(
                            icon = g.icon,
                            iconAssetPath = g.iconAssetPath,
                            title = AppStrings.gameTitle(g.id, g.title, lang),
                            players = "${g.minPlayers}–${g.maxPlayers} ${t("игр.", "pl.")}",
                            onFocused = { focusedGame = g },
                            onClick = { game = g },
                            modifier = Modifier.weight(1f),
                        )
                    }
                    repeat(cols - rowGames.size) {
                        Box(Modifier.weight(1f))
                    }
                }
            }
            PanelCard {
                Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(t("ОБЩИЙ КАТАЛОГ", "GAME CATALOG"), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, letterSpacing = 2.sp)
                    PrimaryAction(
                        label = if (isSyncing) t("Загружаем игры…", "Syncing…") else t("Обновить каталог", "Sync catalog"),
                        onClick = refreshCatalog,
                    )
                    OutlinedTextField(
                        value = catalogUrl,
                        onValueChange = { catalogUrl = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(t("Адрес сервера игр", "Game server URL")) },
                        placeholder = { Text("http://192.168.1.10:8080") },
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = Color(0xFFFFD54F),
                            focusedTextColor = Color(0xFF101827),
                            focusedBorderColor = Color.White,
                            focusedLabelColor = Color.White,
                            focusedPlaceholderColor = Color(0xFF263238),
                            cursorColor = Color(0xFF101827),
                        ),
                    )
                    syncMessage?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
                }
            }
        }
    } else {
        val cleanCatalog = catalogUrl.trim()
        val isLocalCatalog = cleanCatalog.isBlank() ||
            cleanCatalog.contains("10.0.2.2") ||
            cleanCatalog.contains("127.0.0.1") ||
            cleanCatalog.contains("localhost")
        val relayUri = if (isLocalCatalog) {
            DEFAULT_RELAY_URL
        } else {
            cleanCatalog.replaceFirst(Regex("^http://", RegexOption.IGNORE_CASE), "ws://")
                .replaceFirst(Regex("^https://", RegexOption.IGNORE_CASE), "wss://")
                .trimEnd('/') + "/relay"
        }
        HostSession(context, current, catalogUrl, relayUri, lang, onBack = { game = null })
    }
}

@Composable
private fun HostSession(context: Context, game: GameInfo, catalogUrl: String, relayUri: String?, lang: AppLang, onBack: () -> Unit) {
    val t = { ru: String, en: String -> AppStrings.tr(lang, ru, en) }
    var roomCode by remember { mutableStateOf("") }
    var ip by remember { mutableStateOf("127.0.0.1") }
    var port by remember { mutableStateOf(0) }
    var sceneJson by remember { mutableStateOf<String?>(null) }
    var assetJson by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    var error by remember { mutableStateOf<String?>(null) }
    var inLobby by remember { mutableStateOf<Boolean?>(null) }
    var server by remember { mutableStateOf<TvServer?>(null) }
    var webServer by remember { mutableStateOf<WebPhoneHttpServer?>(null) }
    var showJoin by remember { mutableStateOf(true) }
    val remoteFocus = remember { FocusRequester() }
    BackHandler { onBack() }
    LaunchedEffect(Unit) { remoteFocus.requestFocus() }
    LaunchedEffect(inLobby) { inLobby?.let { showJoin = it } }

    DisposableEffect(Unit) {
        onDispose {
            webServer?.stop()
            server?.stop()
        }
    }

    LaunchedEffect(game.id) {
        try {
            val js = GameCatalog.readBundle(context.assets, game)
            val engine = GameEngine(js)
            assetJson = engine.assets().let { a -> a.keys().asSequence().associateWith { a.optString(it) } }
            engine.start(System.currentTimeMillis())
            runCatching { engine.dispatch("host", "language", lang.code) }
            val srv = TvServer(engine, PORT, relayUri)
            server = srv
            roomCode = srv.roomCode
            port = srv.port
            // Android emulators are isolated behind their own NAT. A second AVD
            // reaches the host machine through 10.0.2.2, where adb forward
            // exposes this TV server. Real TVs continue to advertise their LAN IP.
            ip = if (Build.FINGERPRINT.startsWith("google/sdk_gphone") || Build.PRODUCT.startsWith("sdk_gphone")) {
                "10.0.2.2"
            } else {
                LanIp.get() ?: "127.0.0.1"
            }
            srv.start()
            runCatching {
                val htmlBytes = context.assets.open("web/play.html").use { it.readBytes() }
                WebPhoneHttpServer(WEB_PORT, htmlBytes).also { it.start(); webServer = it }
            }.onFailure { Log.w("BoardGame", "TV web phone HTTP server not started: ${it.message}") }
            Log.i("BoardGame", "TV server on $ip:$port (web:$WEB_PORT) room=$roomCode")
            while (true) {
                srv.tick(500)
                val snapshot = srv.displaySnapshot()
                inLobby = if (snapshot.has("lobby")) snapshot.optBoolean("lobby", true) else null
                sceneJson = snapshot.getJSONObject("public").toString()
                delay(500)
            }
        } catch (e: Throwable) {
            error = e.message ?: e.toString()
            Log.e("BoardGame", "host error", e)
        }
    }

    val parsedScene = remember(sceneJson) { sceneJson?.let { runCatching { SceneJson.parse(it) }.getOrNull() } }
    Row(
        Modifier.fillMaxSize().padding(6.dp)
            .focusRequester(remoteFocus)
            .onPreviewKeyEvent {
                if (it.nativeKeyEvent.keyCode == android.view.KeyEvent.KEYCODE_MENU) {
                    if (it.nativeKeyEvent.action == android.view.KeyEvent.ACTION_UP && inLobby != true) showJoin = !showJoin
                    true
                } else false
            }.focusable(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
    ) {
        if (inLobby == true || showJoin) Column(
            Modifier.width(210.dp),
            horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(roomCode, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            if (port != 0) {
                val payload = buildUniversalJoinUrl(catalogUrl, ip, port, WEB_PORT, roomCode, relayUri)
                val bitmap = remember(payload) { Qr.make(payload, 512) }
                Surface(color = androidx.compose.ui.graphics.Color.White, shape = RoundedCornerShape(8.dp)) {
                    Image(bitmap.asImageBitmap(), "QR-код подключения", Modifier.padding(8.dp).size(152.dp))
                }
            }
            Text(t("Сканируйте телефоном", "Scan with your phone"), style = MaterialTheme.typography.bodyMedium)
            Text(if (inLobby == true) t("QR виден до начала игры", "QR visible until start") else t("MENU на пульте — QR", "MENU on remote — QR"), style = MaterialTheme.typography.bodySmall)
        }
        Box(Modifier.weight(1f).fillMaxSize(), contentAlignment = androidx.compose.ui.Alignment.Center) {
            when {
                error != null -> Text("${t("Ошибка", "Error")}: $error", color = MaterialTheme.colorScheme.error)
                parsedScene != null -> FittedScene(parsedScene, { action, payload -> server?.hostAction(action, payload) }, assetJson, Modifier.fillMaxSize())
                else -> Text(t("Запуск игры…", "Starting game…"), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
