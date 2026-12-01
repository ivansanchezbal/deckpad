package es.ivan.deckpad

import android.content.Context
import android.net.Uri

/** Ajustes guardados en la tableta. */
object Prefs {
    private fun sp(c: Context) = c.getSharedPreferences("deckpad", Context.MODE_PRIVATE)

    /** URL que carga la interfaz, p.ej. http://192.168.1.50:8765/ */
    fun url(c: Context): String? = sp(c).getString("url", null)?.takeIf { it.isNotBlank() }

    fun setUrl(c: Context, raw: String) {
        var u = raw.trim()
        if (!u.contains("://")) u = "http://$u"
        var uri = Uri.parse(u)
        if (uri.port == -1) uri = uri.buildUpon().encodedAuthority("${uri.host}:8765").build()
        if (uri.path.isNullOrEmpty()) uri = uri.buildUpon().path("/").build()
        sp(c).edit().putString("url", uri.toString()).apply()
    }

    /** Base sin ruta ni token, para el ping del servicio: http://ip:puerto */
    fun base(c: Context): String? {
        val u = url(c) ?: return null
        val uri = Uri.parse(u)
        val port = if (uri.port != -1) ":${uri.port}" else ""
        return "${uri.scheme}://${uri.host}$port"
    }

    /** Host que se vigila para despertar/bloquear la tableta (el PC). */
    fun watch(c: Context): String = sp(c).getString("watch", "pc") ?: "pc"

    fun skipped(c: Context, step: String) = sp(c).getBoolean("skip_$step", false)
    fun skip(c: Context, step: String) = sp(c).edit().putBoolean("skip_$step", true).apply()
    fun resetSkips(c: Context) {
        val e = sp(c).edit()
        sp(c).all.keys.filter { it.startsWith("skip_") }.forEach { e.remove(it) }
        e.apply()
    }
}
