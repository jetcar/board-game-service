package com.boardgame.app.js

import java.util.concurrent.Callable
import java.util.concurrent.Executors

/**
 * JNI bridge to the embedded QuickJS runtime.
 *
 * QuickJS is single-threaded and its stack bookkeeping is thread-dependent, so
 * ALL eval calls are marshalled onto one dedicated thread. This keeps the
 * context created and used on a single thread regardless of the caller
 * (main thread tick loop, WebSocket worker, etc.).
 */
object QuickJs {
    private val executor = Executors.newSingleThreadExecutor { r ->
        Thread(r, "quickjs").apply { isDaemon = true }
    }

    init {
        System.loadLibrary("quickjs")
    }

    private external fun nativeEval(code: String): String

    fun eval(code: String): String = executor.submit(Callable { nativeEval(code) }).get()
}
