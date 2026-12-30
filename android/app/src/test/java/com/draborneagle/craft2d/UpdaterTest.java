package com.draborneagle.craft2d;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class UpdaterTest {
    private final Map<String, byte[]> net = new ConcurrentHashMap<>();
    private final List<String> hits = new ArrayList<>();
    private ServerSocket srv;
    private Context ctx;
    private String live;

    @Before public void start() throws Exception {
        ctx = RuntimeEnvironment.getApplication();
        srv = new ServerSocket(0, 20, InetAddress.getByName("127.0.0.1"));
        new Thread(() -> {
            while (!srv.isClosed()) try (Socket c = srv.accept()) { serve(c); } catch (IOException e) { /* kapandı */ }
        }).start();
        live = "http://127.0.0.1:" + srv.getLocalPort() + "/";
    }

    @After public void stop() throws IOException { srv.close(); }

    private void serve(Socket c) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.US_ASCII));
        String p = URLDecoder.decode(in.readLine().split(" ")[1].substring(1).split("[?]")[0], "UTF-8");
        for (String l = in.readLine(); l != null && !l.isEmpty(); ) l = in.readLine();
        synchronized (hits) { hits.add(p); }
        byte[] b = net.get(p);
        OutputStream o = c.getOutputStream();
        o.write(("HTTP/1.1 " + (b == null ? "404 Yok" : "200 OK") + "\r\nContent-Length: " + (b == null ? 0 : b.length) + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        if (b != null) o.write(b);
        o.flush();
    }

    private static String sha(byte[] b) throws Exception {
        StringBuilder s = new StringBuilder();
        for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) s.append(String.format("%02x", x));
        return s.toString();
    }

    private static String text(InputStream in) throws Exception { return new String(in.readAllBytes(), StandardCharsets.UTF_8); }

    /** Gömülü listeden, bir dosyası değişmiş ve bir dosyası eklenmiş yeni bir sürüm üretir. */
    private JSONObject release(String build, String js) throws Exception {
        JSONObject m = new JSONObject(text(ctx.getAssets().open("www/manifest.json")));
        JSONArray fs = m.getJSONArray("files");
        byte[] index = ("<!doctype html><!-- " + build + " -->").getBytes(StandardCharsets.UTF_8);
        byte[] add = js.getBytes(StandardCharsets.UTF_8);
        for (int i = 0; i < fs.length(); i++) if (fs.getJSONObject(i).getString("p").equals("index.html")) fs.getJSONObject(i).put("h", sha(index)).put("s", index.length);
        fs.put(new JSONObject().put("p", "assets/yeni ğ.js").put("h", sha(add)).put("s", add.length));
        m.put("build", build).put("at", m.getLong("at") + build.charAt(0)).put("version", "0.2");
        net.put("index.html", index);
        net.put("assets/yeni ğ.js", add);
        net.put("manifest.json", m.toString().getBytes(StandardCharsets.UTF_8));
        return m;
    }

    private String run(Updater u) throws Exception {
        CountDownLatch l = new CountDownLatch(1);
        StringBuilder log = new StringBuilder();
        u.check(e -> {
            String s = e.optString("s");
            if (log.indexOf(s) < 0) log.append(s).append(' ');
            if (s.equals("ok") || s.equals("offline")) l.countDown();
        }, () -> { log.append("yenile"); l.countDown(); });
        assertTrue("denetim bitmedi", l.await(20, TimeUnit.SECONDS));
        for (int i = 0; i < 50 && !log.toString().endsWith("yenile"); i++) Thread.sleep(2);
        return log.toString().trim();
    }

    @Test public void yalnizDegisenDosyalarIner() throws Exception {
        release("aaaaaaaaaaaa", "console.log(1)");
        Updater u = new Updater(ctx, live);
        assertTrue(text(u.open("index.html")).contains("DraBornCraft2D"));
        assertEquals("check dl apply yenile", run(u));
        assertEquals(List.of("manifest.json", "assets/yeni ğ.js", "index.html"), hits.stream().sorted((a, b) -> a.equals("manifest.json") ? -1 : b.equals("manifest.json") ? 1 : a.compareTo(b)).toList());
        assertTrue(text(u.open("index.html")).contains("aaaaaaaaaaaa"));
        assertEquals("console.log(1)", text(u.open("assets/yeni ğ.js")));
        assertNotNull(u.open("music/menu.m4a"));
        u.booting();
        u.bootOk();
        Updater again = new Updater(ctx, live);
        assertTrue(text(again.open("index.html")).contains("aaaaaaaaaaaa"));
        Thread.sleep(30);
        assertEquals("check ok", run(again));
    }

    @Test public void bozukDosyaEskiSurumuKorur() throws Exception {
        release("bbbbbbbbbbbb", "iyi");
        net.put("assets/yeni ğ.js", "kötü".getBytes(StandardCharsets.UTF_8));
        Updater u = new Updater(ctx, live);
        assertEquals("check dl offline", run(u));
        assertTrue(text(u.open("index.html")).contains("DraBornCraft2D"));
    }

    @Test public void internetYoksaOyunAcilir() throws Exception {
        Updater u = new Updater(ctx, live);
        assertEquals("check offline", run(u));
        assertNotNull(u.open("index.html"));
    }

    @Test public void acilamayanYamaGeriAlinir() throws Exception {
        release("cccccccccccc", "çöker");
        Updater u = new Updater(ctx, live);
        assertEquals("check dl apply yenile", run(u));
        u.booting();
        new Updater(ctx, live).booting();
        Updater back = new Updater(ctx, live);
        assertTrue(text(back.open("index.html")).contains("DraBornCraft2D"));
        assertEquals("check ok", run(back));
        release("dddddddddddd", "düzeldi");
        Thread.sleep(30);
        assertEquals("check dl apply yenile", run(back));
        assertTrue(text(back.open("index.html")).contains("dddddddddddd"));
    }
}
