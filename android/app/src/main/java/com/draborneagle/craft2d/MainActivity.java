package com.draborneagle.craft2d;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** Oyunu tam ekran WebView içinde, tamamen cihazdaki dosyalardan çalıştırır. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net"; // Google'ın bu iş için ayırdığı adres, ağa çıkmaz
    private FrameLayout root;
    private WebView web;
    private Updater up;
    private long lastBack;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        root = new FrameLayout(this);
        setContentView(root);
        up = new Updater(getApplicationContext());
        create(link(getIntent()));
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    }

    private void create(String query) {
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        web.addJavascriptInterface(new Bridge(), "DBCNative");
        web.setWebViewClient(new Client());
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        load(query);
        full();
    }

    private void load(String query) {
        up.booting();
        web.loadUrl("https://" + HOST + "/index.html" + query);
    }

    private static String link(Intent i) { // davet bağlantısı: https://www.draborneagle.com/DraBornCraft2D/?d=<dünya>
        Uri u = i == null ? null : i.getData();
        String d = u == null || !u.isHierarchical() ? null : u.getQueryParameter("d");
        return d != null && d.matches("[a-z0-9]{8,24}") ? "?d=" + d : "";
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String q = link(i);
        if (!q.isEmpty()) load(q);
    }

    private void js(String code) { runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); }); }

    private void event(JSONObject e) { js("window.__dbcUpdate&&__dbcUpdate(" + e + ")"); }

    private final class Bridge {
        @JavascriptInterface public int versionCode() { return BuildInfo.code(MainActivity.this); }
        @JavascriptInterface public void checkUpdate() { up.check(MainActivity.this::event, () -> runOnUiThread(() -> { if (web != null) load(""); })); }
        @JavascriptInterface public void bootOk() { up.bootOk(); }

        @JavascriptInterface public void installApk(String ignored) {
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                runOnUiThread(() -> {
                    Toast.makeText(MainActivity.this, "Güncellemeyi kurmak için DraBornCraft2D'ye izin ver, sonra tekrar dokun.", Toast.LENGTH_LONG).show();
                    startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
                });
                return;
            }
            new Thread(() -> {
                try {
                    File f = up.fetchApk(MainActivity.this::event);
                    InstallReceiver.install(MainActivity.this, f);
                } catch (IOException | JSONException | RuntimeException e) {
                    Log.w("DBC", "apk", e);
                    runOnUiThread(() -> Toast.makeText(MainActivity.this, "Güncelleme indirilemedi. İnternetini denetle.", Toast.LENGTH_LONG).show());
                }
            }, "apk").start();
        }
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null || u.getPath().length() < 2 ? "index.html" : u.getPath().substring(1);
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-store");
            try {
                InputStream in = up.open(p);
                if (in != null) return new WebResourceResponse(mime(p), p.endsWith(".html") || p.endsWith(".js") || p.endsWith(".css") || p.endsWith(".json") || p.endsWith(".svg") ? "utf-8" : null, 200, "OK", h, in);
            } catch (IOException e) {
                Log.w("DBC", "okunamadı " + p, e);
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Yok", h, new java.io.ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            if ("https".equals(r.getUrl().getScheme())) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException e) { Log.i("DBC", "tarayıcı yok"); }
            }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // bellek biterse oyunu yeniden açar
            root.removeAllViews();
            v.destroy();
            web = null;
            create("");
            return true;
        }
    }

    private static String mime(String p) {
        switch (p.substring(p.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": case "webmanifest": return "application/json";
            case "svg": return "image/svg+xml";
            case "webp": return "image/webp";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "woff2": return "font/woff2";
            case "m4a": return "audio/mp4";
            default: return "application/octet-stream";
        }
    }

    private void back() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("!!(window.__back&&window.__back())", r -> {
            if ("true".equals(r)) return;
            long t = System.currentTimeMillis();
            if (t - lastBack < 2200) { finish(); return; }
            lastBack = t;
            Toast.makeText(this, "Çıkmak için bir kez daha geri dokun.", Toast.LENGTH_SHORT).show();
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { back(); }

    @SuppressWarnings("deprecation")
    private void full() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on) full(); }
    @Override protected void onPause() { if (web != null) web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); full(); }
    @Override protected void onDestroy() { if (web != null) { root.removeAllViews(); web.destroy(); web = null; } super.onDestroy(); }
}
