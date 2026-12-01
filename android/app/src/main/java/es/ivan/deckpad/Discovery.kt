package es.ivan.deckpad

import android.content.Context
import android.net.wifi.WifiManager
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.SocketTimeoutException

/** Busca agentes DeckPad en la red local por broadcast UDP (puerto 8766). */
object Discovery {
    data class Found(val ip: String, val port: Int, val name: String, val hub: Boolean) {
        val url get() = "http://$ip:$port/"
    }

    private const val PORT = 8766

    @Suppress("DEPRECATION")
    private fun subnetBroadcast(c: Context): InetAddress? = try {
        val wm = c.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val d = wm.dhcpInfo
        if (d == null || d.ipAddress == 0 || d.netmask == 0) null else {
            val b = (d.ipAddress and d.netmask) or d.netmask.inv()
            InetAddress.getByAddress(ByteArray(4) { i -> (b shr (i * 8) and 0xFF).toByte() })
        }
    } catch (e: Exception) { null }

    /** Bloqueante: llamar desde un hilo secundario. */
    fun search(c: Context, timeoutMs: Long = 2500): List<Found> {
        val out = mutableListOf<Found>()
        try {
            DatagramSocket().use { s ->
                s.broadcast = true
                s.soTimeout = 300
                val msg = "DECKPAD_DISCOVER".toByteArray()
                val targets = listOfNotNull(InetAddress.getByName("255.255.255.255"), subnetBroadcast(c))
                repeat(2) { targets.forEach { t -> s.send(DatagramPacket(msg, msg.size, t, PORT)) } }
                val end = System.currentTimeMillis() + timeoutMs
                val buf = ByteArray(512)
                while (System.currentTimeMillis() < end) {
                    try {
                        val p = DatagramPacket(buf, buf.size)
                        s.receive(p)
                        val j = JSONObject(String(p.data, 0, p.length))
                        val ip = p.address.hostAddress
                        if (ip != null && out.none { it.ip == ip }) {
                            out.add(Found(ip, j.optInt("port", 8765), j.optString("name", ip), j.optBoolean("hub")))
                        }
                    } catch (e: SocketTimeoutException) {
                        // seguimos escuchando hasta el final del plazo
                    } catch (e: Exception) {
                        // respuesta no válida: la ignoramos
                    }
                }
            }
        } catch (e: Exception) {
            // sin red: lista vacía
        }
        // primero el hub (la Raspberry, si existe), luego el resto
        return out.sortedByDescending { it.hub }
    }
}
