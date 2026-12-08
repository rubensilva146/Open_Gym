package ch.duartesantos.opengym;

import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * The Start workout tile in quick settings (Settings → Data → Lock screen shortcut,
 * components/AppLock.jsx). Swiped down from the lock screen it is the shortcut there: a tap asks
 * the phone to unlock (unlockAndRun), then opens today's plan through the same link the long-press
 * shortcut and the widgets use (opengym://start?today=1, lib/widget-links.js), so it does no more
 * than a tap in the app would. Android 7 and up, the first with quick settings tiles.
 */
public class StartTileService extends TileService {

    @Override
    public void onStartListening() {
        Tile tile = getQsTile();
        if (tile == null) return;
        tile.setState(Tile.STATE_INACTIVE);
        tile.updateTile();
    }

    @Override
    public void onClick() {
        if (isLocked()) unlockAndRun(this::open);
        else open();
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    @SuppressWarnings("deprecation")   // startActivityAndCollapse(Intent): what Android 7 to 13 have
    private void open() {
        Intent i = new Intent(this, MainActivity.class)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse("opengym://start?today=1"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (Build.VERSION.SDK_INT >= 34) {
            PendingIntent p = PendingIntent.getActivity(this, 7301, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            startActivityAndCollapse(p);
        } else {
            startActivityAndCollapse(i);
        }
    }
}
