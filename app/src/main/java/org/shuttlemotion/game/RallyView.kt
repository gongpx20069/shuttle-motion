package org.shuttlemotion.game

import android.content.Context
import android.net.Uri
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.shuttlemotion.motion.Stroke

internal class RallyView(context: Context, onExitDuel: () -> Unit, onError: (String) -> Unit) : WebView(context) {
    private var swingGeneration = 0
    private var motionEnabled = false
    private val overhead = mutableSetOf<Int>()
    private var playersReady = false
    private val loader = WebViewAssetLoader.Builder()
        .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
        .build()

    init {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.blockNetworkLoads = true
        webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) = request.deny()
        }
        webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                if (motionEnabled) {
                    setMotionEnabled(true)
                    overhead.forEach { setOverheadReady(true, it) }
                    if (playersReady) setPlayersReady(true)
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.isForMainFrame && isGameUrl(request.url) && request.url.path == "/assets/rally21/exit-duel") {
                    post(onExitDuel)
                    return true
                }
                return !isGameUrl(request.url)
            }

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (isGameUrl(request.url)) loader.shouldInterceptRequest(request.url)
                else WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", emptyMap(), null)

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) onError("无法加载球场：${error.description}")
            }
        }
        loadGame(false)
    }

    fun loadGame(duel: Boolean) {
        loadUrl("https://$HOST/assets/rally21/index.html" + if (duel) "?duel" else "")
    }

    fun setPlayersReady(ready: Boolean) {
        playersReady = ready
        evaluateJavascript("globalThis.shuttleMotionPlayers?.($ready)", null)
    }

    fun swing(stroke: Stroke, direction: Int = 0, side: Int = 1, onResult: (String) -> Unit = {}) {
        val generation = if (side == 1) ++swingGeneration else swingGeneration
        evaluateJavascript("globalThis.shuttleMotionSwing?.('${stroke.name}', $direction, $side)") { reply ->
            if (generation != swingGeneration) return@evaluateJavascript
            val result = reply.trim('"')
            onResult(result)
            if (result == "waiting") {
                postDelayed({
                    if (generation == swingGeneration) {
                        evaluateJavascript("globalThis.shuttleMotionResult?.()") { outcome ->
                            if (generation == swingGeneration) {
                                onResult(outcome.trim('"').takeUnless { it == "null" } ?: "timing")
                            }
                        }
                    }
                }, 400)
            }
        }
    }

    fun setOverheadReady(ready: Boolean, side: Int = 1) {
        if (ready) overhead.add(side) else overhead.remove(side)
        evaluateJavascript("globalThis.shuttleMotionOverhead?.($ready, $side)", null)
    }

    fun setMotionEnabled(enabled: Boolean) {
        motionEnabled = enabled
        if (!enabled) {
            overhead.clear()
            playersReady = false
        }
        swingGeneration++
        evaluateJavascript("globalThis.shuttleMotionEnable?.($enabled)", null)
    }

    private fun isGameUrl(uri: Uri) =
        uri.scheme == "https" && uri.host == HOST && uri.port == -1 &&
            uri.path?.startsWith("/assets/rally21/") == true

    private companion object {
        const val HOST = "appassets.androidplatform.net"
    }
}
