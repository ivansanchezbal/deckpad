package es.ivan.deckpad

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.KeyguardManager
import android.app.ProgressDialog
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText

/**
 * Pantalla principal: la interfaz web de DeckPad a pantalla completa.
 * Primera vez: busca el PC en la red, el usuario mete el PIN y se queda configurado.
 */
class MainActivity : Activity() {

    companion object {
        @Volatile var instance: MainActivity? = null
    }

    private lateinit var web: WebView
    private val handler = Handler(Looper.getMainLooper())
    private var retry: Runnable? = null
    private var sleeping = false
    private var dialogOpen = false
    private var pageLoaded = false

    // ------------------------------------------------------------------ ciclo de vida
    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instance = this
        showOverLockScreen()

        web = WebView(this).apply {
            setBackgroundColor(0xFF0E1116.toInt())
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            overScrollMode = View.OVER_SCROLL_NEVER
            addJavascriptInterface(Bridge(), "DeckPadAndroid")
            webViewClient = object : WebViewClient() {
                override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
                    if (req.isForMainFrame) showOffline(err.description?.toString() ?: "error")
                }
                @Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")  // Android 5-5.1
                override fun onReceivedError(view: WebView, code: Int, description: String?, failingUrl: String?) {
                    if (Build.VERSION.SDK_INT < 23) showOffline(description ?: "error")
                }
                override fun onPageFinished(view: WebView, url: String) {
                    if (url.startsWith("http")) {
                        pageLoaded = true
                        handler.postDelayed({ checkSetup() }, 1500)
                    }
                }
            }
        }
        setContentView(web)
        web.clearCache(true)   // la interfaz vive en el PC: nunca usar una copia vieja guardada
        immersive()

        if (Prefs.url(this) == null) discover() else {
            WatchService.start(this)
            load()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra("pc_on", false)) onPcState(true)
    }

    override fun onResume() {
        super.onResume()
        immersive()
        if (pageLoaded) handler.postDelayed({ checkSetup() }, 800)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) immersive()
    }

    // ------------------------------------------------------------------ ventana
    @Suppress("DEPRECATION")
    private fun showOverLockScreen() {
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            )
        }
    }

    @Suppress("DEPRECATION")
    private fun immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE)
        }
    }

    private fun setBrightness(level: Float) {
        val lp = window.attributes
        lp.screenBrightness = level   // -1 = la del sistema
        window.attributes = lp
    }

    // ------------------------------------------------------------------ PC encendido / apagado
    fun onPcState(online: Boolean) {
        if (online) {
            sleeping = false
            setBrightness(-1f)
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            // si la tableta tiene bloqueo con PIN, pide desbloquear por encima de DeckPad
            if (Build.VERSION.SDK_INT >= 26) {
                val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
                if (km.isKeyguardLocked) km.requestDismissKeyguard(this, null)
            }
            load()
        } else {
            sleeping = true
            retry?.let { handler.removeCallbacks(it) }
            web.loadDataWithBaseURL(null, page("PC apagado",
                "DeckPad se abrirá solo cuando enciendas el PC.", false), "text/html", "utf-8", null)
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            if (!lockNow(this)) setBrightness(0.01f)  // sin admin: atenúa y deja que la pantalla se apague sola
        }
    }

    // ------------------------------------------------------------------ carga
    private fun load() {
        retry?.let { handler.removeCallbacks(it) }
        Prefs.url(this)?.let { web.loadUrl(it) }
    }

    private fun page(title: String, sub: String, button: Boolean): String {
        val btn = if (button) "<button onclick=\"DeckPadAndroid.openSettings()\" style=\"font-size:18px;" +
            "padding:12px 22px;border-radius:12px;border:0;background:#d97757;color:#fff;margin-top:12px\">" +
            "Ajustes</button>" else ""
        return "<html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>" +
            "<body style=\"background:#0e1116;color:#e6edf3;font-family:sans-serif;display:flex;" +
            "align-items:center;justify-content:center;height:100vh;margin:0;text-align:center\">" +
            "<div><h1 style=\"font-weight:300\">$title</h1><p style=\"color:#8b949e\">$sub</p>$btn</div></body></html>"
    }

    private fun showOffline(reason: String) {
        if (sleeping) return
        web.loadDataWithBaseURL(null, page("Esperando al PC…", "$reason · reintentando", true),
            "text/html", "utf-8", null)
        retry?.let { handler.removeCallbacks(it) }
        retry = Runnable { if (!sleeping) load() }.also { handler.postDelayed(it, 5000) }
    }

    // ------------------------------------------------------------------ primera configuración
    @Suppress("DEPRECATION")
    private fun discover() {
        val pd = ProgressDialog(this).apply {
            setMessage("Buscando tu PC en la red…")
            setCancelable(false)
            show()
        }
        Thread {
            val found = Discovery.search(this)
            runOnUiThread {
                pd.dismiss()
                when (found.size) {
                    0 -> askUrl("No he encontrado el PC. ¿Está encendido DeckPad en el PC y en la misma wifi? " +
                        "También puedes escribir la dirección que muestra el PC.")
                    1 -> useFound(found[0])
                    else -> AlertDialog.Builder(this)
                        .setTitle("Elige el equipo")
                        .setItems(found.map { "${it.name}  (${it.ip})" + if (it.hub) " · hub" else "" }
                            .toTypedArray()) { _, i -> useFound(found[i]) }
                        .setCancelable(false)
                        .show()
                }
            }
        }.start()
    }

    private fun useFound(f: Discovery.Found) {
        Prefs.setUrl(this, f.url)
        WatchService.start(this)
        load()   // la interfaz pedirá el PIN la primera vez
    }

    private fun askUrl(message: String = "Escribe la dirección que muestra el PC, p.ej. 192.168.1.50:8765") {
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            hint = "192.168.1.50:8765"
            setText(Prefs.url(this@MainActivity)?.removePrefix("http://")?.trimEnd('/') ?: "")
        }
        dialogOpen = true
        AlertDialog.Builder(this)
            .setTitle("Conectar con el PC")
            .setMessage(message)
            .setView(input)
            .setCancelable(false)
            .setPositiveButton("Conectar") { _, _ ->
                dialogOpen = false
                val v = input.text.toString().trim()
                if (v.isEmpty()) discover() else {
                    Prefs.setUrl(this, v)
                    WatchService.start(this)
                    load()
                }
            }
            .setNeutralButton("Buscar otra vez") { _, _ -> dialogOpen = false; discover() }
            .show()
    }

    private fun openSettings() {
        dialogOpen = true
        AlertDialog.Builder(this)
            .setTitle("DeckPad ${BuildConfig.VERSION_NAME}")
            .setItems(arrayOf("Buscar el PC en la red", "Escribir la dirección", "Revisar permisos",
                "Buscar actualizaciones", "Recargar")) { _, i ->
                dialogOpen = false
                when (i) {
                    0 -> discover()
                    1 -> askUrl()
                    2 -> { Prefs.resetSkips(this); checkSetup() }
                    3 -> { Updater.maybeCheck(this, force = true); toast("Buscando actualizaciones…") }
                    else -> { web.clearCache(true); load() }
                }
            }
            .setOnCancelListener { dialogOpen = false }
            .show()
    }

    // ------------------------------------------------------------------ permisos (asistente)
    private data class Step(val key: String, val missing: () -> Boolean, val text: String, val action: () -> Unit)

    private fun steps(): List<Step> {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val admin = ComponentName(this, DeckAdminReceiver::class.java)
        val pkg = Uri.parse("package:$packageName")
        return listOf(
            Step("notif", { Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED },
                "Permite las notificaciones para que DeckPad pueda seguir vigilando el PC en segundo plano.") {
                requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 1)
            },
            Step("overlay", { Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this) },
                "Para que DeckPad se abra solo al encender el PC, activa «Mostrar sobre otras aplicaciones».") {
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkg))
            },
            Step("admin", { !dpm.isAdminActive(admin) },
                "Para bloquear la tableta cuando apagues el PC, activa DeckPad como administrador del dispositivo " +
                    "(solo usa el permiso de bloquear la pantalla).") {
                startActivity(Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
                    .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, admin)
                    .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                        "DeckPad bloquea la pantalla cuando el PC se apaga."))
            },
            Step("install", { Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls() },
                "Para que DeckPad se actualice solo, permite «Instalar aplicaciones desconocidas» para DeckPad.") {
                startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, pkg))
            },
            Step("battery", { Build.VERSION.SDK_INT >= 23 && !pm.isIgnoringBatteryOptimizations(packageName) },
                "Para que Android no cierre DeckPad en segundo plano, permite que no se optimice la batería.") {
                @SuppressLint("BatteryLife")
                val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg)
                startActivity(i)
            },
        )
    }

    private fun checkSetup() {
        if (dialogOpen || sleeping || isFinishing) return
        val step = steps().firstOrNull { it.missing() && !Prefs.skipped(this, it.key) } ?: return
        dialogOpen = true
        AlertDialog.Builder(this)
            .setTitle("Configurar DeckPad")
            .setMessage(step.text)
            .setCancelable(false)
            .setPositiveButton("Configurar") { _, _ ->
                dialogOpen = false
                try { step.action() } catch (e: Exception) { Prefs.skip(this, step.key) }
            }
            .setNegativeButton("Ahora no") { _, _ ->
                dialogOpen = false
                Prefs.skip(this, step.key)
                handler.postDelayed({ checkSetup() }, 300)
            }
            .show()
    }

    private fun toast(msg: String) = android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_SHORT).show()

    // ------------------------------------------------------------------ teclas y puente JS
    override fun onKeyLongPress(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK) { openSettings(); return true }
        return super.onKeyLongPress(keyCode, event)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK) { event?.startTracking(); return true }
        return super.onKeyDown(keyCode, event)
    }

    inner class Bridge {
        @JavascriptInterface
        fun openSettings() = runOnUiThread { this@MainActivity.openSettings() }
    }
}
