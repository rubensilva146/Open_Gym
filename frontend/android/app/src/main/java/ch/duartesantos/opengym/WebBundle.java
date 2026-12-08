package ch.duartesantos.opengym;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.io.BufferedReader;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/**
 * Weighty: app updates without a new APK. The page (HTML, JS, CSS, translations) can come from a
 * newer web bundle the app downloaded (WebBundlePlugin) instead of the one inside the APK, through
 * Capacitor's own server path (the one its live-update API uses). The exercise media always come
 * from the APK (MediaClient): they are big and never change with the code.
 *
 *   filesDir/weighty-web/<build>/   an unpacked bundle, served instead of assets/public
 *   prefs "weighty_web"             active, pending (ready for the next start), trial, previous
 *
 * A bundle that was switched to but never said it started (the page calls ready() once it has
 * drawn) is dropped at the next start, so a broken download can never lock the app out. A newer
 * APK installed over it wins too: a bundle only runs while it is newer than the APK's own.
 */
public final class WebBundle {
    static final String PREFS = "weighty_web";
    private static volatile File activeDir = null;

    private WebBundle() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static File root(Context c) {
        return new File(c.getFilesDir(), "weighty-web");
    }

    static File dirOf(Context c, int build) {
        return new File(root(c), String.valueOf(build));
    }

    /** The APK's own web build: assets/public/web-build.json, { build, native }. */
    static JSONObject apkInfo(Context c) {
        try (InputStream in = c.getAssets().open("public/web-build.json")) {
            BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
            StringBuilder b = new StringBuilder();
            String line;
            while ((line = r.readLine()) != null) b.append(line);
            return new JSONObject(b.toString());
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static int apkBuild(Context c) {
        return apkInfo(c).optInt("build", 0);
    }

    static boolean usable(Context c, int build) {
        return build > 0 && new File(dirOf(c, build), "index.html").isFile();
    }

    /** Run before the bridge starts: roll back an unconfirmed switch, take up a pending one. */
    static void boot(Context c) {
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit();
        int active = p.getInt("active", 0);
        if (p.getBoolean("trial", false)) {
            active = p.getInt("previous", 0);
            e.putBoolean("trial", false);
        }
        int pending = p.getInt("pending", 0);
        if (pending > active && usable(c, pending)) {
            e.putInt("previous", active).putBoolean("trial", true);
            active = pending;
        }
        e.putInt("pending", 0);
        if (active <= apkBuild(c) || !usable(c, active)) active = 0;
        e.putInt("active", active).apply();
        activeDir = active > 0 ? dirOf(c, active) : null;
        // Capacitor serves the page from this folder when the bridge loads (Bridge.loadWebView).
        c.getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, activeDir != null ? activeDir.getAbsolutePath() : "")
            .apply();
    }

    /** The page started on the active bundle: keep it, and drop the others. */
    static void confirm(Context c) {
        SharedPreferences p = prefs(c);
        p.edit().putBoolean("trial", false).apply();
        int active = p.getInt("active", 0), pending = p.getInt("pending", 0);
        File[] dirs = root(c).listFiles();
        if (dirs == null) return;
        for (File d : dirs) {
            String n = d.getName();
            if (!n.equals(String.valueOf(active)) && !n.equals(String.valueOf(pending))) deleteTree(d);
        }
    }

    static void reset(Context c) {
        prefs(c).edit().clear().apply();
        activeDir = null;
        c.getSharedPreferences(com.getcapacitor.plugin.WebView.WEBVIEW_PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putString(com.getcapacitor.plugin.WebView.CAP_SERVER_PATH, "").apply();
        deleteTree(root(c));
    }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    static File active() {
        return activeDir;
    }

    /**
     * The exercise media from the APK while the page runs from a bundle: Capacitor serves one
     * folder, and the bundle leaves the media out. Stateless, so parallel requests never mix; the
     * rest goes to whichever client was there before (the animation packs' one, or Capacitor's).
     */
    static final class MediaClient extends BridgeWebViewClient {
        private final Bridge bridge;
        private final BridgeWebViewClient inner;
        private final AssetManager assets;

        MediaClient(Bridge bridge, BridgeWebViewClient inner, AssetManager assets) {
            super(bridge);
            this.bridge = bridge;
            this.inner = inner;
            this.assets = assets;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (activeDir != null && path != null && path.startsWith("/exercise-media/") && !path.contains("..")
                && bridge.getHost().equals(url.getHost())) {
                try {
                    String mime = path.endsWith(".mp4") ? "video/mp4" : path.endsWith(".webp") ? "image/webp" : path.endsWith(".png") ? "image/png" : "application/octet-stream";
                    Map<String, String> headers = new HashMap<>();
                    headers.put("Cache-Control", "max-age=31536000, immutable");
                    return new WebResourceResponse(mime, null, 200, "OK", headers, assets.open("public" + path));
                } catch (Exception e) {
                    // not in the APK: the usual answer below
                }
            }
            return inner != null ? inner.shouldInterceptRequest(view, request) : super.shouldInterceptRequest(view, request);
        }
    }

    /** After the bridge is up: the media route, in front of the client already there. */
    static void attach(Bridge bridge, AssetManager assets) {
        if (bridge == null) return;
        bridge.setWebViewClient(new MediaClient(bridge, bridge.getWebViewClient(), assets));
    }
}
