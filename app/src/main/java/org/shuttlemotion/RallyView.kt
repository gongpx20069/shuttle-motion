package org.shuttlemotion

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

internal class RallyView(context: Context, onError: (String) -> Unit) : WebView(context) {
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
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                !isGameUrl(request.url)

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (isGameUrl(request.url)) loader.shouldInterceptRequest(request.url)
                else WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", emptyMap(), null)

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) onError("无法加载球场：${error.description}")
            }
        }
        loadUrl("https://$HOST/assets/rally21/index.html")
    }

    fun swing(stroke: Stroke) {
        evaluateJavascript("globalThis.shuttleMotionSwing?.('${stroke.name}')", null)
    }

    private fun isGameUrl(uri: Uri) =
        uri.scheme == "https" && uri.host == HOST && uri.port == -1 &&
            uri.path?.startsWith("/assets/rally21/") == true

    private companion object {
        const val HOST = "appassets.androidplatform.net"
    }
}
