package es.ivan.deckpad

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.provider.Settings
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Servicio en primer plano que vigila el PC:
 *  - PC pasa a encendido -> despierta la pantalla y abre DeckPad
 *  - PC deja de responder (~15 s) -> pone DeckPad en reposo y bloquea la tableta
 */
class WatchService : Service() {

    companion object {
        /** null = aún no se sabe, true = encendido, false = apagado */
        @Volatile var pcOnline: Boolean? = null

        private const val CH_STATUS = "status"
        private const val CH_WAKE = "wake"
        private const val ID_STATUS = 1
        private const val ID_WAKE = 2
        /** Sin respuesta durante este tiempo = PC apagado (tolera reinicios y cortes de wifi). */
        private const val OFF_AFTER_MS = 45_000L

        fun start(c: Context) {
            if (Prefs.url(c) == null) return
            val i = Intent(c, WatchService::class.java)
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i)
        }
    }

    @Volatile private var running = false
    private var cpuLock: PowerManager.WakeLock? = null
    private val pm by lazy { getSystemService(Context.POWER_SERVICE) as PowerManager }
    private val nm by lazy { getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createChannels()
        val n = statusNotification("Vigilando el PC…")
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(ID_STATUS, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(ID_STATUS, n)
        }
        // mantiene la CPU despierta para poder sondear con la pantalla apagada
        cpuLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "deckpad:watch").apply {
            setReferenceCounted(false)
            acquire()
        }
        running = true
        Thread({ loop() }, "deckpad-watch").start()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

    override fun onDestroy() {
        running = false
        cpuLock?.let { if (it.isHeld) it.release() }
        super.onDestroy()
    }

    // ------------------------------------------------------------------ bucle
    private fun loop() {
        var lastOk = 0L
        while (running) {
            val base = Prefs.base(this)
            if (base != null) {
                // un reintento rápido antes de contar el fallo
                val ok = probe("$base/api/ping?watch=${Prefs.watch(this)}") ||
                    (sleepQuiet(1000) && probe("$base/api/ping?watch=${Prefs.watch(this)}"))
                val now = System.currentTimeMillis()
                if (ok) {
                    lastOk = now
                    Updater.maybeCheck(this)   // como mucho cada 6 h
                    if (pcOnline != true) {
                        pcOnline = true
                        onPcOn()
                    }
                } else if (pcOnline != false && (lastOk == 0L || now - lastOk >= OFF_AFTER_MS)) {
                    val wasOn = pcOnline == true
                    pcOnline = false
                    if (wasOn) onPcOff() else updateStatus("PC apagado")
                }
            }
            if (!sleepQuiet(5000)) return
        }
    }

    private fun sleepQuiet(ms: Long): Boolean = try { Thread.sleep(ms); true } catch (e: InterruptedException) { false }

    private fun probe(url: String): Boolean = try {
        val con = URL(url).openConnection() as HttpURLConnection
        con.connectTimeout = 2500
        con.readTimeout = 2500
        con.useCaches = false
        // conexión nueva en cada sondeo: evita reutilizar una que el servidor acaba de cerrar
        con.setRequestProperty("Connection", "close")
        val ok = con.responseCode == 200 &&
            JSONObject(con.inputStream.bufferedReader().use { it.readText() }).optBoolean("online", false)
        con.disconnect()
        ok
    } catch (e: Exception) {
        false
    }

    // ------------------------------------------------------------------ transiciones
    @Suppress("DEPRECATION")
    private fun onPcOn() {
        updateStatus("PC encendido")
        // 1) enciende la pantalla
        try {
            pm.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or
                    PowerManager.ON_AFTER_RELEASE, "deckpad:wake"
            ).acquire(10_000)
        } catch (e: Exception) { }
        // 2) abre DeckPad (o lo despierta si ya estaba abierto)
        val open = Intent(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("pc_on", true)
        val canStart = Build.VERSION.SDK_INT < 29 || Settings.canDrawOverlays(this)
        if (canStart) {
            try { startActivity(open) } catch (e: Exception) { }
        } else {
            // sin "Mostrar sobre otras apps": notificación a pantalla completa como alternativa
            val pi = PendingIntent.getActivity(this, 1, open,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            val n = builder(CH_WAKE)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("PC encendido")
                .setContentText("Toca para abrir DeckPad")
                .setContentIntent(pi)
                .setFullScreenIntent(pi, true)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_ALARM)
                .build()
            nm.notify(ID_WAKE, n)
        }
        MainActivity.instance?.let { a -> a.runOnUiThread { a.onPcState(true) } }
    }

    private fun onPcOff() {
        updateStatus("PC apagado")
        nm.cancel(ID_WAKE)
        val a = MainActivity.instance
        if (a != null) a.runOnUiThread { a.onPcState(false) } else lockNow(this)
    }

    // ------------------------------------------------------------------ notificaciones
    private fun createChannels() {
        if (Build.VERSION.SDK_INT < 26) return
        nm.createNotificationChannel(
            NotificationChannel(CH_STATUS, "Estado del PC", NotificationManager.IMPORTANCE_MIN)
        )
        nm.createNotificationChannel(
            NotificationChannel(CH_WAKE, "Abrir al encender el PC", NotificationManager.IMPORTANCE_HIGH)
        )
    }

    @Suppress("DEPRECATION")
    private fun builder(channel: String): Notification.Builder =
        if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel)
        else Notification.Builder(this).setPriority(
            if (channel == CH_WAKE) Notification.PRIORITY_MAX else Notification.PRIORITY_MIN)

    private fun statusNotification(text: String): Notification {
        val pi = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return builder(CH_STATUS)
            .setSmallIcon(android.R.drawable.ic_menu_view)
            .setContentTitle("DeckPad")
            .setContentText(text)
            .setContentIntent(pi)
            .setOngoing(true)
            .build()
    }

    private fun updateStatus(text: String) = nm.notify(ID_STATUS, statusNotification(text))
}

/** Bloquea la tableta si DeckPad es administrador del dispositivo. */
fun lockNow(c: Context): Boolean {
    val dpm = c.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    val admin = ComponentName(c, DeckAdminReceiver::class.java)
    return if (dpm.isAdminActive(admin)) {
        try { dpm.lockNow(); true } catch (e: Exception) { false }
    } else false
}
