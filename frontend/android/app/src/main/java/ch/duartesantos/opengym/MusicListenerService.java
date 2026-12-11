package ch.duartesantos.opengym;

import android.service.notification.NotificationListenerService;

/**
 * Weighty: there only so Android lets the app see which music is playing (MusicPlugin). The user
 * turns it on themselves under Settings, Notification access; nothing here reads notifications.
 */
public class MusicListenerService extends NotificationListenerService {
}
