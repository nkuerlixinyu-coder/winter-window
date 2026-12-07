package com.winterwindow.app;

// 冬夜的窗 · Android
// 整个网页装在 APK 的 assets/www 里，用一个全屏 WebView 打开；不联网（也没有联网权限）。
// 网页从 https://appassets.androidplatform.net/ 这个“假地址”读取，下面 serve() 把它对到 assets 上，
// 这样存储、视频拖动（Range）、WebGL 都和在浏览器里一样。由 tools/app/build_apps.py 打包。

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.graphics.drawable.ColorDrawable;
import android.media.AudioManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {
    static final String TAG = "WinterWindow";
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html?app";
    static final int BG = 0xff05070d;
    static final String ALBUM = "冬夜的窗";

    WebView web;
    long lastBack;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        w.setBackgroundDrawable(new ColorDrawable(BG));
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        // the system closed the app in the background (she was in the photo album, memory ran short):
        // back to the chapter she was on, not to the opening
        String at = saved != null ? saved.getString("url") : null;
        if (!build(ours(at) ? at : START)) return;
        hideBars();
        checkWebView();
    }

    static boolean ours(String url) { return url != null && url.startsWith("https://" + HOST + "/"); }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null && ours(web.getUrl())) out.putString("url", web.getUrl());
    }

    /* ---------- a phone whose built-in browser (WebView) was never updated ---------- */
    // older than Chrome 87 (2020) the page lays out wrong: say so, and offer the update
    static final int MIN_CHROME = 87;

    void checkWebView() {
        int major = 0;
        try {
            Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(WebSettings.getDefaultUserAgent(this));
            if (m.find()) major = Integer.parseInt(m.group(1));
        } catch (Exception e) { return; }
        if (major == 0 || major >= MIN_CHROME) return;
        // the update goes to whichever app provides the WebView (on Android 7 that is often Chrome itself)
        String pkg = null;
        try {
            PackageInfo wv = Build.VERSION.SDK_INT >= 26 ? WebView.getCurrentWebViewPackage()
                : (PackageInfo) Class.forName("android.webkit.WebViewFactory").getMethod("getLoadedPackageInfo").invoke(null);
            if (wv != null) pkg = wv.packageName;
        } catch (Throwable t) { }
        final String target = pkg != null ? pkg : "com.google.android.webview";
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("手机的网页组件有点旧")
            .setMessage("这台手机自带的「WebView」还是 " + major + " 版，画面可能会错位、有的地方点不动。\n\n"
                + "到应用商店搜索「WebView」或「Android System WebView」更新一下，再打开就好了。")
            .setPositiveButton("去更新", (d, w) -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + target))); }
                catch (Exception e) { Toast.makeText(this, "在应用商店里搜索「WebView」", Toast.LENGTH_LONG).show(); }
            })
            .setNegativeButton("先这样看", null)
            .show();
    }

    // false: there is no WebView to show the page in right now (being updated, or switched off)
    boolean build(String url) {
        // only the test build (build_apps.py android-test) can be inspected from a computer
        try {
            if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
            web = new WebView(this);
        } catch (Throwable t) {
            Log.w(TAG, "no WebView", t);
            web = null;
            new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("现在打不开")
                .setMessage("手机的网页组件（WebView）正在更新，或者被停用了。\n\n过几分钟再打开试试；还不行的话，到应用商店更新一下「Android System WebView」。")
                .setPositiveButton("好", (d, w) -> finish())
                .setOnCancelListener(d -> finish())
                .show();
            return false;
        }
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        // her phone's "large text" setting would otherwise break the letter's layout
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " WinterWindowApp/1.0");
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.addJavascriptInterface(new Bridge(), "AppBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return serve(r);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }

            // the page ran out of memory: start it again (on the same chapter) instead of closing the app.
            // A second time within a minute and a half: from the opening; a third: ask first
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                Log.w(TAG, "renderer gone");
                if (v != web) return true;
                String at = v.getUrl();
                ViewGroup p = (ViewGroup) v.getParent();
                if (p != null) p.removeView(v);
                v.destroy();
                web = null;
                long now = SystemClock.uptimeMillis();
                int recent = 1;
                for (long t : gone) if (t != 0 && now - t < 90000) recent++;
                gone[goneN++ % gone.length] = now;
                if (recent >= 3) { stuck(); return true; }
                build(recent == 1 && ours(at) ? at : START);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(TAG, m.messageLevel() + " " + m.sourceId() + ":" + m.lineNumber() + " " + m.message());
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(url);
        return true;
    }

    final long[] gone = new long[4];
    int goneN;

    void stuck() {
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setTitle("手机有点吃力")
            .setMessage("画面停住了好几次。把后台的其他应用关掉一些，再打开会好很多。")
            .setPositiveButton("再试一次", (d, w) -> { java.util.Arrays.fill(gone, 0); build(START); })
            .setNegativeButton("先退出", (d, w) -> finish())
            .setCancelable(false)
            .show();
    }

    /* ---------- full screen ---------- */
    @SuppressWarnings("deprecation")
    void hideBars() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    /* ---------- back: close what is open in the page, else a chapter back, else (twice) leave ---------- */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(function(){try{return !!(window.U&&U.back&&U.back());}catch(e){return false;}})()", v -> {
            if ("true".equals(v)) return;
            long now = SystemClock.uptimeMillis();
            if (now - lastBack < 2200) finish();
            else { lastBack = now; Toast.makeText(this, "再按一次返回键离开", Toast.LENGTH_SHORT).show(); }
        });
    }

    // in the background the page first fades its music out and lets it rest (it needs its timers for that),
    // then everything sleeps
    boolean paused;
    final Runnable sleep = () -> { if (paused && web != null) web.pauseTimers(); };

    @Override
    protected void onPause() {
        super.onPause();
        paused = true;
        if (web != null) { web.onPause(); web.postDelayed(sleep, 1500); }
    }

    @Override
    protected void onResume() {
        super.onResume();
        paused = false;
        if (web != null) { web.removeCallbacks(sleep); web.resumeTimers(); web.onResume(); }
        hideBars();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            ViewGroup p = (ViewGroup) web.getParent();
            if (p != null) p.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /* ---------- the page's files, from assets/www ---------- */
    WebResourceResponse serve(WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!HOST.equals(u.getHost())) return null;
        String path = u.getPath();
        if (path == null || path.isEmpty() || path.endsWith("/")) path = (path == null ? "/" : path) + "index.html";
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache");
        if (path.contains("..")) return empty(404, "Not Found", h);
        String mime = mime(path);
        String enc = mime.startsWith("text/") || mime.contains("json") ? "utf-8" : null;
        AssetFileDescriptor fd;
        try {
            fd = getAssets().openFd("www" + path);
        } catch (IOException e) {
            return empty(404, "Not Found", h);
        }
        long len = fd.getLength(), start = 0, end = len - 1;
        int status = 200;
        String reason = "OK";
        h.put("Accept-Ranges", "bytes");
        String range = null;
        Map<String, String> rq = r.getRequestHeaders();
        if (rq != null) for (Map.Entry<String, String> e : rq.entrySet()) {
            if ("range".equalsIgnoreCase(e.getKey())) range = e.getValue();
        }
        boolean head = "HEAD".equalsIgnoreCase(r.getMethod());
        // a range it cannot read (or one for HEAD) is ignored: the whole file
        if (!head && range != null && range.startsWith("bytes=") && range.indexOf(',') < 0 && range.indexOf('-') > 0) {
            String spec = range.substring(6).trim();
            int dash = spec.indexOf('-');
            long s0 = 0, e0 = len - 1;
            boolean ok = true;
            try {
                String a = spec.substring(0, dash).trim(), b = spec.substring(dash + 1).trim();
                if (a.isEmpty()) { long n = Long.parseLong(b); s0 = Math.max(0, len - n); if (n <= 0) s0 = len; }
                else { s0 = Long.parseLong(a); if (!b.isEmpty()) { long z = Long.parseLong(b); if (z < s0) ok = false; else e0 = Math.min(z, len - 1); } }
            } catch (NumberFormatException e) { ok = false; }
            if (ok && s0 >= len) {
                try { fd.close(); } catch (IOException e) { }
                h.put("Content-Range", "bytes */" + len);
                return empty(416, "Range Not Satisfiable", h);
            }
            if (ok) {
                start = s0; end = e0;
                status = 206;
                reason = "Partial Content";
                h.put("Content-Range", "bytes " + start + "-" + end + "/" + len);
            }
        }
        // WebView skips to the first byte asked for by itself (sizing the file by available()), but then reads to
        // the end of whatever stream it is handed. So it gets the file from byte 0 up to the last byte asked for;
        // the status and Content-Range say which part this is. (Skipping here as well made every request that did
        // not start at byte 0 fail, or come back as the wrong bytes.) Checked against the packaged videos.
        long count = end - start + 1;
        if (head) {
            try { fd.close(); } catch (IOException e) { }
            return new WebResourceResponse(mime, enc, status, reason, h, new ByteArrayInputStream(new byte[0]));
        }
        h.put("Content-Length", String.valueOf(count));
        try {
            return new WebResourceResponse(mime, enc, status, reason, h, new Upto(fd.createInputStream(), end + 1));
        } catch (IOException e) {
            try { fd.close(); } catch (IOException x) { }
            return empty(500, "Error", h);
        }
    }

    static WebResourceResponse empty(int code, String reason, Map<String, String> h) {
        return new WebResourceResponse("text/plain", "utf-8", code, reason, h, new ByteArrayInputStream(new byte[0]));
    }

    static String mime(String p) {
        String x = p.substring(p.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (x) {
            case "html": case "htm": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "txt": case "md": return "text/plain";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": case "jpeg": return "image/jpeg";
            case "webp": return "image/webp";
            case "gif": return "image/gif";
            case "ico": return "image/x-icon";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ttf": return "font/ttf";
            case "mp4": case "m4v": return "video/mp4";
            case "mov": return "video/quicktime";
            case "webm": return "video/webm";
            case "mp3": return "audio/mpeg";
            case "m4a": return "audio/mp4";
            case "aac": return "audio/aac";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            default: return "application/octet-stream";
        }
    }

    // a file read only up to a point (the last byte of the range)
    static class Upto extends FilterInputStream {
        long left;
        Upto(InputStream in, long n) { super(in); left = n; }
        @Override public int read() throws IOException {
            if (left <= 0) return -1;
            int c = super.read();
            if (c >= 0) left--;
            return c;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (left <= 0) return -1;
            int n = super.read(b, off, (int) Math.min(len, left));
            if (n > 0) left -= n;
            return n;
        }
        @Override public long skip(long n) throws IOException {
            long k = super.skip(Math.min(n, left));
            if (k > 0) left -= k;
            return k;
        }
        @Override public int available() throws IOException { return (int) Math.min(super.available(), left); }
        @Override public boolean markSupported() { return false; }
    }

    /* ---------- what the page can ask of the app ---------- */
    void toast(final String t) {
        runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_SHORT).show());
    }

    class Bridge {
        // the snowflake she cut, the words she wrote with light: into her photo album
        @JavascriptInterface
        public void saveImage(String dataUrl, String name) {
            try {
                int comma = dataUrl.indexOf(',');
                if (!dataUrl.startsWith("data:image/") || comma < 0) { toast("没存上……"); return; }
                String mime = dataUrl.substring(5, dataUrl.indexOf(';') > 0 ? dataUrl.indexOf(';') : comma);
                byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
                if (name == null || name.isEmpty()) name = "冬夜的窗-" + System.currentTimeMillis() + (mime.endsWith("png") ? ".png" : ".jpg");
                // Android 9 and older ask for the storage permission once; the picture waits for the answer
                if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    boolean asking;
                    synchronized (MainActivity.this) { asking = waiting != null; waiting = new Object[] { bytes, name, mime }; }
                    // pressed again while the question is up: the newer picture waits instead, and it is asked only once
                    if (!asking) runOnUiThread(() -> requestPermissions(new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE }, ASK_SAVE));
                    return;
                }
                saveAndSay(bytes, name, mime);
            } catch (Exception e) {
                Log.w(TAG, "save failed", e);
                toast("没存上……");
            }
        }
    }

    static final int ASK_SAVE = 1;
    Object[] waiting;   // the picture waiting for the storage permission

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code != ASK_SAVE) return;
        final Object[] w;
        synchronized (this) { w = waiting; waiting = null; }
        // no answer at all (the question was cut off): nothing to say, pressing save again asks again
        if (w == null || res.length == 0) return;
        if (res[0] == PackageManager.PERMISSION_GRANTED) {
            new Thread(() -> saveAndSay((byte[]) w[0], (String) w[1], (String) w[2])).start();
        } else if (!shouldShowRequestPermissionRationale(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
            // "don't ask again" was ticked: only the settings can change it now
            toast("存到相册需要「存储」权限：在系统设置 → 应用 → " + ALBUM + " → 权限 里打开");
        } else {
            toast("没有允许，这张就先不存了");
        }
    }

    void saveAndSay(byte[] bytes, String name, String mime) {
        try {
            save(bytes, name, mime);
            toast("存好了，在相册「" + ALBUM + "」里");
        } catch (Exception e) {
            Log.w(TAG, "save failed", e);
            toast("没存上……");
        }
    }

    void save(byte[] bytes, String name, String mime) throws IOException {
        if (Build.VERSION.SDK_INT >= 29) {
            ContentResolver cr = getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            v.put(MediaStore.Images.Media.MIME_TYPE, mime);
            v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + ALBUM);
            v.put(MediaStore.Images.Media.IS_PENDING, 1);
            Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new IOException("insert");
            try (OutputStream o = cr.openOutputStream(uri)) {
                if (o == null) throw new IOException("open");
                o.write(bytes);
            } catch (IOException e) {
                cr.delete(uri, null, null);
                throw e;
            }
            v.clear();
            v.put(MediaStore.Images.Media.IS_PENDING, 0);
            // only once the album really shows it does it count
            if (cr.update(uri, v, null, null) < 1) { cr.delete(uri, null, null); throw new IOException("publish"); }
            return;
        }
        // Android 9 and older (the permission was asked for in Bridge.saveImage)
        @SuppressWarnings("deprecation")
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), ALBUM);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("mkdirs");
        File f = new File(dir, name);
        if (f.exists()) {
            int dot = name.lastIndexOf('.');
            String base = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
            for (int i = 2; f.exists(); i++) f = new File(dir, base + " (" + i + ")" + ext);
        }
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(bytes); }
        MediaScannerConnection.scanFile(this, new String[] { f.getPath() }, new String[] { mime }, null);
    }
}
