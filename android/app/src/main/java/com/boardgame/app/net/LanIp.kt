package com.boardgame.app.net

import java.net.Inet4Address
import java.net.NetworkInterface

object LanIp {
    /** Best-effort first non-loopback IPv4 address of this device on the LAN. */
    fun get(): String? = try {
        NetworkInterface.getNetworkInterfaces()?.toList()?.asSequence()
            ?.filter { it.isUp && !it.isLoopback }
            ?.flatMap { it.inetAddresses.toList().asSequence() }
            ?.filterIsInstance<Inet4Address>()
            ?.filter { !it.isLoopbackAddress }
            ?.map { it.hostAddress }
            ?.firstOrNull()
    } catch (_: Exception) {
        null
    }
}
