package com.boardgame.app.net

object RoomCode {
    private const val ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

    fun new(): String = buildString {
        repeat(4) { append(ALPHABET.random()) }
    }
}
