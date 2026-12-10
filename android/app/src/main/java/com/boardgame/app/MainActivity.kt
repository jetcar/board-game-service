package com.boardgame.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.imePadding
import androidx.compose.ui.Modifier
import com.boardgame.app.ui.AppBackground
import com.boardgame.app.ui.BoardGameTheme
import com.boardgame.app.ui.PhoneScreen
import com.boardgame.app.ui.TvHostScreen

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (BuildConfig.APP_DEVICE_TYPE == "phone") enableEdgeToEdge()
        val initialGameId = intent.getStringExtra("game")
        val initialJoinUri = intent.data?.toString()
        setContent {
            BoardGameTheme {
                AppBackground {
                    if (BuildConfig.APP_DEVICE_TYPE == "tv") {
                        TvHostScreen(initialGameId, onBack = { finish() })
                    } else {
                        Box(Modifier.fillMaxSize().safeDrawingPadding().imePadding()) {
                            PhoneScreen(initialJoinUri = initialJoinUri, onBack = { finish() })
                        }
                    }
                }
            }
        }
    }
}
