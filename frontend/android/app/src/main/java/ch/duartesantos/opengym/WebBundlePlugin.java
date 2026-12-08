package ch.duartesantos.opengym;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONObject;

/**
 * The page's side of WebBundle: what runs, download a newer bundle for the next start, switch to
 * it now, say the page started, or go back to the APK's own page. lib/web-update.js drives it.
 */
@CapacitorPlugin(name = "WebBundle")
public class WebBundlePlugin extends Plugin {
    private static final long MAX_BYTES = 120L * 1024 * 1024;
    private static final int MAX_ENTRIES = 5000;

    @PluginMethod
    public void info(PluginCall call) {
        Context c = getContext();
        JSONObject apk = WebBundle.apkInfo(c);
        JSObject ret = new JSObject();
        ret.put("apkBuild", apk.optInt("build", 0));
        ret.put("native", apk.optString("native", ""));
        ret.put("active", WebBundle.prefs(c).getInt("active", 0));
        ret.put("pending", WebBundle.prefs(c).getInt("pending", 0));
        call.resolve(ret);
    }

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "");
        int build = call.getInt("build", 0);
        if (!url.startsWith("https://") || build <= 0) {
            call.reject("bad request");
            return;
        }
        Context c = getContext();
        new Thread(() -> {
            File part = new File(WebBundle.root(c), build + ".part");
            try {
                WebBundle.deleteTree(part);
                if (!part.mkdirs()) throw new Exception("no space");
                unzip(open(url), part);
                if (!new File(part, "index.html").isFile()) throw new Exception("no index.html");
                File dir = WebBundle.dirOf(c, build);
                WebBundle.deleteTree(dir);
                if (!part.renameTo(dir)) throw new Exception("rename failed");
                WebBundle.prefs(c).edit().putInt("pending", build).apply();
                JSObject ret = new JSObject();
                ret.put("build", build);
                call.resolve(ret);
            } catch (Exception e) {
                WebBundle.deleteTree(part);
                call.reject(String.valueOf(e.getMessage()));
            }
        }).start();
    }

    /** Switch to the pending bundle now: the next start does the switch, so restart the page. */
    @PluginMethod
    public void apply(PluginCall call) {
        WebBundle.boot(getContext());
        call.resolve();
        File dir = WebBundle.active();
        getBridge().executeOnMainThread(() -> {
            if (dir != null) getBridge().setServerBasePath(dir.getAbsolutePath());
            else getBridge().reload();
        });
    }

    @PluginMethod
    public void ready(PluginCall call) {
        WebBundle.confirm(getContext());
        call.resolve();
    }

    @PluginMethod
    public void reset(PluginCall call) {
        WebBundle.reset(getContext());
        call.resolve();
        getBridge().executeOnMainThread(() -> getBridge().setServerAssetPath("public"));
    }

    private static InputStream open(String url) throws Exception {
        for (int hop = 0; hop < 5; hop++) {
            HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(20000);
            h.setReadTimeout(60000);
            h.setRequestProperty("Accept", "application/octet-stream");
            int code = h.getResponseCode();
            if (code >= 300 && code < 400) {
                url = h.getHeaderField("Location");
                h.disconnect();
                if (url == null || !url.startsWith("https://")) throw new Exception("bad redirect");
                continue;
            }
            if (code != 200) throw new Exception("HTTP " + code);
            return new BufferedInputStream(h.getInputStream());
        }
        throw new Exception("too many redirects");
    }

    private static void unzip(InputStream in, File into) throws Exception {
        String base = into.getCanonicalPath() + File.separator;
        long total = 0;
        int count = 0;
        byte[] buf = new byte[64 * 1024];
        try (ZipInputStream z = new ZipInputStream(in)) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                if (++count > MAX_ENTRIES) throw new Exception("too many files");
                File out = new File(into, e.getName());
                if (!out.getCanonicalPath().startsWith(base)) throw new Exception("bad path");
                if (e.isDirectory()) {
                    //noinspection ResultOfMethodCallIgnored
                    out.mkdirs();
                    continue;
                }
                File parent = out.getParentFile();
                if (parent != null) //noinspection ResultOfMethodCallIgnored
                    parent.mkdirs();
                try (OutputStream o = new FileOutputStream(out)) {
                    int n;
                    while ((n = z.read(buf)) > 0) {
                        total += n;
                        if (total > MAX_BYTES) throw new Exception("too big");
                        o.write(buf, 0, n);
                    }
                }
            }
        }
    }
}
