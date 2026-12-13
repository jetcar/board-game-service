package com.boardgame.app.ui

import android.content.Context
import java.util.Locale

enum class AppLang(val code: String, val label: String) {
    RU("ru", "RU"),
    EN("en", "EN");

    companion object {
        fun fromCode(code: String?): AppLang = if (code?.lowercase() == "en") EN else RU

        fun load(context: Context): AppLang {
            val prefs = context.getSharedPreferences("app-settings", Context.MODE_PRIVATE)
            val saved = prefs.getString("app-lang", null)
            if (saved != null) return fromCode(saved)
            val sys = Locale.getDefault().language.lowercase()
            return if (sys == "ru" || sys == "uk" || sys == "be") RU else EN
        }

        fun save(context: Context, lang: AppLang) {
            context.getSharedPreferences("app-settings", Context.MODE_PRIVATE)
                .edit()
                .putString("app-lang", lang.code)
                .apply()
        }
    }
}

object AppStrings {
    fun tr(lang: AppLang, ru: String, en: String): String = if (lang == AppLang.EN) en else ru

    private val gameTitlesEn = mapOf(
        "card-battle" to "Card Battle",
        "coup" to "Coup",
        "crown-shards" to "Crown Shards",
        "explain-it" to "Explain It",
        "farmfront" to "Farmfront",
        "majority" to "Majority",
        "midnight-express" to "Midnight Express",
        "mists-of-citadel" to "Mists of the Citadel",
        "roads-and-citadels" to "Roads & Citadels",
        "settlers-isle" to "Settlers Isle",
    )

    private val gameDescriptionsEn = mapOf(
        "card-battle" to "Tactical card duels on phones with shared TV arena.",
        "coup" to "Bluff, hidden roles, and court intrigue. Be the last player with influence.",
        "crown-shards" to "Collect crown shards across islands and outsmart rivals.",
        "explain-it" to "Explain words to your team before the timer runs out.",
        "farmfront" to "Animal uprising strategy: territories, mutations, spies, and nukes.",
        "majority" to "Vote and predict the majority to score points.",
        "midnight-express" to "Western train heist: climb roofs, dodge the Marshal, grab loot.",
        "mists-of-citadel" to "Co-op adventure: explore tiles, close mists, and banish ghosts.",
        "roads-and-citadels" to "Build medieval roads, cities, and monasteries tile by tile.",
        "settlers-isle" to "Build roads, settlements, and cities on the hex island. First to 10 VP wins.",
    )

    fun gameTitle(id: String, fallback: String, lang: AppLang): String =
        if (lang == AppLang.EN) gameTitlesEn[id] ?: fallback else fallback

    fun gameDescription(id: String, fallback: String, lang: AppLang): String =
        if (lang == AppLang.EN) gameDescriptionsEn[id] ?: fallback else fallback
}
