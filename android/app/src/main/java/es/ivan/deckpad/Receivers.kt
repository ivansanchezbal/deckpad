package es.ivan.deckpad

import android.app.admin.DeviceAdminReceiver
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Arranca la vigilancia del PC al encender la tableta (o tras actualizar la app). */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            "android.intent.action.QUICKBOOT_POWERON" -> WatchService.start(context)
        }
    }
}

/** Solo se usa para poder bloquear la pantalla (lockNow) cuando el PC se apaga. */
class DeckAdminReceiver : DeviceAdminReceiver()
