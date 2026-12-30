package com.draborneagle.craft2d;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * MMORPG istemcisi gibi çalışan yama motoru. GitHub'daki live dalının manifest.json dosyasını okur,
 * yalnız özeti değişen dosyaları indirir ve hepsi doğrulanınca yeni sürüme geçer.
 * Yeni sürüm açılamazsa bir sonraki açılışta önceki sürüme döner.
 */
final class Updater {
    static final String LIVE = "https://raw.githubusercontent.com/DrabornEagle/DraBornCraft2D/live/";
    static final String RELEASES = "https://github.com/DrabornEagle/DraBornCraft2D/releases/download/";
    private static final String TAG = "DBC-Yama";

    interface Listener { void on(JSONObject e); }

    private final Context ctx;
    private final String live;
    private final SharedPreferences pref;
    private final File dir;
    private final File blobs;
    private final Map<String, String> assets = new HashMap<>(); // yol -> özet
    private volatile Map<String, String> active = new HashMap<>();
    private JSONObject base = new JSONObject();
    private JSONObject cur = new JSONObject();
    private volatile JSONObject apk;
    private volatile boolean busy;

    Updater(Context c) { this(c, LIVE); }

    Updater(Context c, String source) {
        ctx = c;
        live = source;
        pref = c.getSharedPreferences("yama", Context.MODE_PRIVATE);
        dir = new File(c.getFilesDir(), "yama");
        blobs = new File(dir, "blob");
        if (!blobs.isDirectory() && !blobs.mkdirs()) Log.w(TAG, "yama klasörü açılamadı");
        try (InputStream in = c.getAssets().open("www/manifest.json")) {
            base = new JSONObject(new String(readAll(in), StandardCharsets.UTF_8));
            assets.putAll(index(base));
        } catch (IOException | JSONException e) {
            Log.e(TAG, "gömülü liste okunamadı", e);
        }
        cur = base;
        active = new HashMap<>(assets);
        String b = pref.getString("etkin", "");
        if (!b.isEmpty()) {
            if (pref.getInt("deneme", 0) >= 2) { // yeni yama iki kez açılamadı
                Log.w(TAG, "yama açılamadı, geri dönülüyor: " + b);
                String prev = pref.getString("onceki", "");
                pref.edit().putString("bozuk", b).putString("etkin", prev).putString("onceki", "").putInt("deneme", 0).commit();
                b = prev;
            }
            if (!b.isEmpty()) use(b);
        }
    }

    private void use(String build) {
        try {
            JSONObject m = new JSONObject(new String(read(new File(dir, build + ".json")), StandardCharsets.UTF_8));
            if (m.optLong("at") <= base.optLong("at")) { // uygulama güncellendi, gömülü sürüm daha yeni
                pref.edit().remove("etkin").remove("onceki").apply();
                return;
            }
            Map<String, String> ix = index(m);
            for (Map.Entry<String, String> e : ix.entrySet()) {
                if (!e.getValue().equals(assets.get(e.getKey())) && !new File(blobs, e.getValue()).isFile()) throw new IOException("eksik dosya: " + e.getKey());
            }
            active = ix;
            cur = m;
        } catch (IOException | JSONException e) {
            Log.w(TAG, "yama kullanılamadı", e);
            pref.edit().remove("etkin").apply();
        }
    }

    /** Sayfa her yüklendiğinde çağrılır; açılış tamamlanmazsa geri dönüş için iz bırakır. */
    void booting() {
        if (!pref.getString("etkin", "").isEmpty() && pref.getBoolean("yeni", false)) pref.edit().putInt("deneme", pref.getInt("deneme", 0) + 1).commit();
    }

    void bootOk() {
        pref.edit().putInt("deneme", 0).putBoolean("yeni", false).apply();
        clean();
    }

    InputStream open(String path) throws IOException {
        String h = active.get(path);
        if (h == null && "manifest.json".equals(path)) return new java.io.ByteArrayInputStream(cur.toString().getBytes(StandardCharsets.UTF_8));
        if (h == null) return null;
        if (h.equals(assets.get(path))) return ctx.getAssets().open("www/" + path);
        return new FileInputStream(new File(blobs, h));
    }

    JSONObject apk() { return apk; }

    void check(Listener l, Runnable reload) {
        if (busy) return;
        busy = true;
        new Thread(() -> {
            try {
                l.on(ev("check"));
                JSONObject m = new JSONObject(new String(get(live + "manifest.json?t=" + System.currentTimeMillis() / 60000), StandardCharsets.UTF_8));
                JSONObject a = m.optJSONObject("apk");
                if (a != null && a.optString("url").startsWith(RELEASES)) apk = a;
                String build = m.getString("build");
                boolean fresh = !build.equals(cur.optString("build")) && m.optLong("at") > cur.optLong("at") && !build.equals(pref.getString("bozuk", ""));
                if (!fresh || !build.matches("[0-9a-f]{12}")) {
                    l.on(done("ok"));
                    return;
                }
                Map<String, String> ix = index(m);
                List<String> need = new ArrayList<>();
                Set<String> seen = new HashSet<>();
                Map<String, Long> size = new HashMap<>();
                JSONArray fs = m.getJSONArray("files");
                for (int i = 0; i < fs.length(); i++) size.put(fs.getJSONObject(i).getString("p"), fs.getJSONObject(i).getLong("s"));
                long total = 0;
                for (Map.Entry<String, String> e : ix.entrySet()) {
                    if (e.getValue().equals(assets.get(e.getKey())) || new File(blobs, e.getValue()).isFile() || !seen.add(e.getValue())) continue;
                    need.add(e.getKey());
                    total += size.get(e.getKey());
                }
                long got = 0;
                l.on(ev("dl").put("d", 0).put("t", total));
                for (String p : need) {
                    String h = ix.get(p);
                    fetch(live + enc(p), new File(blobs, h), h, 3);
                    got += size.get(p);
                    l.on(ev("dl").put("d", got).put("t", total));
                }
                l.on(ev("apply"));
                write(new File(dir, build + ".json"), m.toString().getBytes(StandardCharsets.UTF_8));
                pref.edit().putString("onceki", pref.getString("etkin", "")).putString("etkin", build).putBoolean("yeni", true).putInt("deneme", 0).commit();
                use(build);
                reload.run();
            } catch (IOException | JSONException | RuntimeException e) {
                Log.w(TAG, "denetim tamamlanamadı", e);
                l.on(done("offline"));
            } finally {
                busy = false;
            }
        }, "yama").start();
    }

    /** APK'yı indirir ve özetini doğrular. İmza denetimini Android yapar. */
    File fetchApk(Listener l) throws IOException, JSONException {
        JSONObject a = apk;
        if (a == null) throw new IOException("apk bilgisi yok");
        File out = new File(ctx.getCacheDir(), "guncelleme.apk");
        l.on(ev("dl").put("d", 0).put("t", a.optLong("size", 1)));
        fetch(a.getString("url"), out, a.getString("sha256"), 2);
        return out;
    }

    private JSONObject ev(String s) { return put(new JSONObject(), "s", s); }

    private JSONObject done(String s) {
        JSONObject o = ev(s);
        put(o, "v", cur.optString("version"));
        if (apk != null) put(o, "apk", apk);
        return o;
    }

    private static JSONObject put(JSONObject o, String k, Object v) {
        try { return o.put(k, v); } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    private void clean() {
        Set<String> keep = new HashSet<>(active.values());
        String e = pref.getString("etkin", "");
        String p = pref.getString("onceki", "");
        try {
            if (!p.isEmpty()) keep.addAll(index(new JSONObject(new String(read(new File(dir, p + ".json")), StandardCharsets.UTF_8))).values());
        } catch (IOException | JSONException x) {
            Log.i(TAG, "önceki yama listesi yok");
        }
        File[] fs = blobs.listFiles();
        if (fs != null) for (File f : fs) if (!keep.contains(f.getName()) && !f.delete()) Log.i(TAG, "silinemedi " + f);
        File[] js = dir.listFiles((d, n) -> n.endsWith(".json") && !n.equals(e + ".json") && !n.equals(p + ".json"));
        if (js != null) for (File f : js) if (!f.delete()) Log.i(TAG, "silinemedi " + f);
    }

    private static Map<String, String> index(JSONObject m) throws JSONException {
        Map<String, String> r = new HashMap<>();
        JSONArray a = m.getJSONArray("files");
        for (int i = 0; i < a.length(); i++) {
            JSONObject f = a.getJSONObject(i);
            String p = f.getString("p");
            String h = f.getString("h");
            if (p.contains("..") || p.startsWith("/") || !h.matches("[0-9a-f]{64}")) throw new JSONException("geçersiz kayıt: " + p);
            r.put(p, h);
        }
        return r;
    }

    private static String enc(String p) throws IOException { return URLEncoder.encode(p, "UTF-8").replace("%2F", "/").replace("+", "%20"); }

    private static HttpURLConnection conn(String u) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setConnectTimeout(9000);
        c.setReadTimeout(20000);
        if (c.getResponseCode() != 200) {
            int code = c.getResponseCode();
            c.disconnect();
            throw new IOException("HTTP " + code);
        }
        return c;
    }

    private static byte[] get(String u) throws IOException {
        HttpURLConnection c = conn(u);
        try (InputStream in = c.getInputStream()) { return readAll(in); } finally { c.disconnect(); }
    }

    private static void fetch(String u, File out, String want, int tries) throws IOException {
        IOException last = null;
        for (int t = 0; t < tries; t++) {
            File tmp = new File(out.getPath() + ".part");
            HttpURLConnection c = null;
            try {
                c = conn(u);
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                try (InputStream in = c.getInputStream(); FileOutputStream o = new FileOutputStream(tmp)) {
                    byte[] b = new byte[65536];
                    for (int n; (n = in.read(b)) > 0; ) { md.update(b, 0, n); o.write(b, 0, n); }
                    o.getFD().sync();
                }
                StringBuilder sb = new StringBuilder();
                for (byte x : md.digest()) sb.append(String.format("%02x", x));
                if (!sb.toString().equals(want)) throw new IOException("özet tutmadı: " + u);
                if (!tmp.renameTo(out)) throw new IOException("dosya yazılamadı");
                return;
            } catch (java.security.NoSuchAlgorithmException e) {
                throw new IOException(e);
            } catch (IOException e) {
                last = e;
                if (!tmp.delete()) Log.i(TAG, "geçici dosya yok");
            } finally {
                if (c != null) c.disconnect();
            }
        }
        throw last;
    }

    private static byte[] read(File f) throws IOException { try (InputStream in = new FileInputStream(f)) { return readAll(in); } }

    private static void write(File f, byte[] b) throws IOException { try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); o.getFD().sync(); } }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
        return o.toByteArray();
    }
}
