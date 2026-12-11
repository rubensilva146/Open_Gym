package ch.duartesantos.opengym;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.KeyEvent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

/**
 * Weighty: the music playing on the phone (Spotify, YouTube Music, ...) in the workout screen
 * (components/MusicBar.jsx, lib/music.js).
 *
 * The buttons work without any permission: they send the phone's own media keys, which the app
 * playing music answers. The song's name needs notification access (MusicListenerService), which
 * only the user can turn on, in Android's settings; with it, the buttons talk to that app's
 * session directly.
 *
 *   await Music.state()          // { access, title, artist, app, playing } (title null: nothing known)
 *   await Music.control({ action: 'toggle' | 'next' | 'prev' })
 *   await Music.openAccess()     // Android's Notification access screen
 */
@CapacitorPlugin(name = "Music")
public class MusicPlugin extends Plugin {

    private boolean hasAccess() {
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        if (flat == null) return false;
        ComponentName me = new ComponentName(getContext(), MusicListenerService.class);
        for (String s : flat.split(":")) {
            ComponentName c = ComponentName.unflattenFromString(s);
            if (me.equals(c)) return true;
        }
        return false;
    }

    // The session that is playing, else the first one there is; null without access or music.
    private MediaController controller() {
        if (!hasAccess()) return null;
        try {
            MediaSessionManager m = (MediaSessionManager) getContext().getSystemService(Context.MEDIA_SESSION_SERVICE);
            List<MediaController> list = m.getActiveSessions(new ComponentName(getContext(), MusicListenerService.class));
            if (list == null || list.isEmpty()) return null;
            for (MediaController c : list) if (playing(c)) return c;
            return list.get(0);
        } catch (SecurityException e) {
            return null;
        }
    }

    private static boolean playing(MediaController c) {
        PlaybackState s = c == null ? null : c.getPlaybackState();
        return s != null && s.getState() == PlaybackState.STATE_PLAYING;
    }

    private String appName(String pkg) {
        try {
            PackageManager pm = getContext().getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return String.valueOf(pm.getApplicationLabel(ai));
        } catch (Exception e) {
            return pkg;
        }
    }

    @PluginMethod
    public void state(PluginCall call) {
        JSObject r = new JSObject();
        boolean access = hasAccess();
        r.put("access", access);
        MediaController c = controller();
        if (c != null) {
            MediaMetadata md = c.getMetadata();
            String title = md == null ? null : md.getString(MediaMetadata.METADATA_KEY_TITLE);
            String artist = md == null ? null : md.getString(MediaMetadata.METADATA_KEY_ARTIST);
            if (artist == null && md != null) artist = md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST);
            r.put("title", title);
            r.put("artist", artist);
            r.put("app", appName(c.getPackageName()));
            r.put("playing", playing(c));
        } else {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            r.put("playing", am != null && am.isMusicActive());
        }
        call.resolve(r);
    }

    @PluginMethod
    public void control(PluginCall call) {
        String action = call.getString("action", "toggle");
        MediaController c = controller();
        if (c != null) {
            MediaController.TransportControls t = c.getTransportControls();
            switch (action) {
                case "next": t.skipToNext(); break;
                case "prev": t.skipToPrevious(); break;
                default: if (playing(c)) t.pause(); else t.play();
            }
            call.resolve();
            return;
        }
        int key = "next".equals(action) ? KeyEvent.KEYCODE_MEDIA_NEXT
                : "prev".equals(action) ? KeyEvent.KEYCODE_MEDIA_PREVIOUS : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (am == null) { call.reject("no audio", "failed"); return; }
        long now = SystemClock.uptimeMillis();
        am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, key, 0));
        am.dispatchMediaKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, key, 0));
        call.resolve();
    }

    @PluginMethod
    public void openAccess(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()), "failed");
        }
    }
}
