package es.ivan.deckpad

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Autoactualización desde GitHub Releases (repo público).
 * Cada push a main compila una APK firmada y la publica como release "v<n>";
 * la tableta compara n con su versionCode y, si es mayor, la descarga e instala.
 * Android 12+: sin preguntar a partir de la segunda actualización (DeckPad pasa a ser
 * su propio instalador). Versiones anteriores: un toque en «Actualizar».
 */
object Updater {
    private const val EVERY_MS = 6L * 60 * 60 * 1000
    @Volatile private var busy = false

    fun maybeCheck(c: Context, force: Boolean = false) {
        val sp = c.getSharedPreferences("deckpad", Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        if (busy || (!force && now - sp.getLong("last_update_check", 0) < EVERY_MS)) return
        sp.edit().putLong("last_update_check", now).apply()
        busy = true
        Thread({
            try { check(c.applicationContext) } catch (e: Exception) { } finally { busy = false }
        }, "deckpad-update").start()
    }

    private fun get(url: String): HttpURLConnection {
        val con = URL(url).openConnection() as HttpURLConnection
        con.connectTimeout = 15000
        con.readTimeout = 30000
        con.setRequestProperty("Accept", "application/vnd.github+json")
        con.setRequestProperty("User-Agent", "DeckPad/${BuildConfig.VERSION_NAME}")
        con.instanceFollowRedirects = true
        return con
    }

    private fun check(c: Context) {
        val con = get("https://api.github.com/repos/${BuildConfig.UPDATE_REPO}/releases/latest")
        if (con.responseCode != 200) return
        val j = JSONObject(con.inputStream.bufferedReader().use { it.readText() })
        val remote = j.optString("tag_name").removePrefix("v").toIntOrNull() ?: return
        if (remote <= BuildConfig.VERSION_CODE) return
        val assets = j.getJSONArray("assets")
        var apkUrl: String? = null
        for (i in 0 until assets.length()) {
            val a = assets.getJSONObject(i)
            if (a.optString("name").endsWith(".apk")) { apkUrl = a.optString("browser_download_url"); break }
        }
        val url = apkUrl ?: return
        val file = File(c.cacheDir, "deckpad-update.apk")
        val dl = get(url)
        if (dl.responseCode != 200) return
        dl.inputStream.use { input -> file.outputStream().use { input.copyTo(it) } }
        install(c, file)
    }

    private fun install(c: Context, file: File) {
        val installer = c.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        if (Build.VERSION.SDK_INT >= 31) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        }
        val id = installer.createSession(params)
        installer.openSession(id).use { s ->
            s.openWrite("deckpad", 0, file.length()).use { out ->
                file.inputStream().use { it.copyTo(out) }
                s.fsync(out)
            }
            val flags = if (Build.VERSION.SDK_INT >= 31)
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            else PendingIntent.FLAG_UPDATE_CURRENT
            val pi = PendingIntent.getBroadcast(c, id, Intent(c, UpdateReceiver::class.java), flags)
            s.commit(pi.intentSender)
        }
    }
}

/** Recibe el resultado de la instalación; si Android pide confirmación, la muestra. */
class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            @Suppress("DEPRECATION")
            val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT) ?: return
            confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try { context.startActivity(confirm) } catch (e: Exception) { }
        }
    }
}
