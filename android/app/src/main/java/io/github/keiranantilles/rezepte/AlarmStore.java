package io.github.keiranantilles.rezepte;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Merkt sich die gestellten Timer und stellt sie als Wecker beim Android-System.
 * Die Daten liegen in SharedPreferences, damit Alarme ohne laufende App klingeln und
 * nach einem Neustart des Handys wieder gestellt werden können.
 */
final class AlarmStore {

    static final String PENDING = "pending";
    static final String RINGING = "ringing";
    static final String DISMISSED = "dismissed";

    static final String ACTION_FIRE = "io.github.keiranantilles.rezepte.FIRE";
    static final String ACTION_DISMISS = "io.github.keiranantilles.rezepte.DISMISS";
    static final String ACTION_QUIET = "io.github.keiranantilles.rezepte.QUIET";

    /** So lange klingelt ein Alarm, danach bleibt nur eine stille Benachrichtigung stehen. */
    static final long RING_MS = 5 * 60 * 1000L;
    /** Verpasste Alarme (Handy war aus) werden so lange nachgeholt. */
    private static final long STALE_MS = 24 * 3600 * 1000L;

    private static final String PREFS = "timer_alarms";
    static final String CHANNEL_ALARM = "timer_alarm_v1";
    private static final String CHANNEL_QUIET = "timer_done_v1";
    static final long[] VIBRATION = { 0, 400, 150, 400, 150, 700, 800 };

    record Entry(String id, String title, String body, long at, String state) {
        Entry with(String newState) {
            return new Entry(id, title, body, at, newState);
        }
    }

    interface Listener {
        void onChanged();
    }

    private static final List<Listener> listeners = new ArrayList<>();

    private AlarmStore() {}

    static synchronized void addListener(Listener l) {
        listeners.add(l);
    }

    static synchronized void removeListener(Listener l) {
        listeners.remove(l);
    }

    private static void changed() {
        for (Listener l : new ArrayList<>(listeners)) l.onChanged();
    }

    // ---------- Speicher ----------

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static void save(Context c, Entry e) {
        try {
            JSONObject o = new JSONObject()
                .put("title", e.title())
                .put("body", e.body())
                .put("at", e.at())
                .put("state", e.state());
            prefs(c).edit().putString(e.id(), o.toString()).commit();
        } catch (JSONException ex) {
            throw new IllegalStateException(ex);
        }
    }

    static synchronized Entry get(Context c, String id) {
        String raw = prefs(c).getString(id, null);
        if (raw == null) return null;
        try {
            JSONObject o = new JSONObject(raw);
            return new Entry(id, o.getString("title"), o.getString("body"), o.getLong("at"), o.getString("state"));
        } catch (JSONException ex) {
            return null;
        }
    }

    static synchronized List<Entry> withState(Context c, String state) {
        List<Entry> out = new ArrayList<>();
        for (String id : prefs(c).getAll().keySet()) {
            Entry e = get(c, id);
            if (e != null && e.state().equals(state)) out.add(e);
        }
        out.sort((a, b) -> Long.compare(a.at(), b.at()));
        return out;
    }

    // ---------- Stellen, Klingeln, Ausschalten ----------

    /** Stellt einen Timer. Hat genau dieser Timer (gleiche Endzeit) schon geklingelt, passiert nichts. */
    static synchronized void schedule(Context c, String id, String title, String body, long at) {
        Entry old = get(c, id);
        if (old != null && old.at() == at && !old.state().equals(PENDING)) return;
        if (old != null) stopNotification(c, id);
        Entry e = new Entry(id, title, body, at, PENDING);
        save(c, e);
        arm(c, e);
    }

    private static void arm(Context c, Entry e) {
        if (e.at() <= System.currentTimeMillis()) {
            fire(c, e.id());
            return;
        }
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent fire = broadcast(c, ACTION_FIRE, e.id());
        if (canScheduleExact(c)) {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(e.at(), openApp(c)), fire);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, e.at(), fire);
        }
    }

    static synchronized void fire(Context c, String id) {
        Entry e = get(c, id);
        if (e == null || !e.state().equals(PENDING)) return;
        save(c, e.with(RINGING));
        manager(c).notify(id.hashCode(), alarmNotification(c, e));
        c
            .getSystemService(AlarmManager.class)
            .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + RING_MS, broadcast(c, ACTION_QUIET, id));
        changed();
    }

    /** Nach RING_MS: Ton aus, aber sichtbar lassen, dass der Timer abgelaufen ist. */
    static synchronized void quiet(Context c, String id) {
        Entry e = get(c, id);
        if (e == null || !e.state().equals(RINGING)) return;
        manager(c).cancel(id.hashCode());
        manager(c).notify(id.hashCode(), base(c, e, CHANNEL_QUIET).build());
    }

    /** „Aus“ in der Benachrichtigung oder auf dem Sperrbildschirm. Die App holt sich das mit takeDismissed. */
    static synchronized void dismiss(Context c, String id) {
        Entry e = get(c, id);
        if (e == null) return;
        stopNotification(c, id);
        save(c, e.with(DISMISSED));
        changed();
    }

    static synchronized void cancel(Context c, String id) {
        c.getSystemService(AlarmManager.class).cancel(broadcast(c, ACTION_FIRE, id));
        stopNotification(c, id);
        prefs(c).edit().remove(id).commit();
        changed();
    }

    /** Alarme entfernen, die es in der App nicht mehr gibt. */
    static synchronized void retain(Context c, Set<String> ids) {
        for (String id : new ArrayList<>(prefs(c).getAll().keySet())) if (!ids.contains(id)) cancel(c, id);
    }

    static synchronized List<Entry> takeDismissed(Context c) {
        List<Entry> list = withState(c, DISMISSED);
        SharedPreferences.Editor ed = prefs(c).edit();
        for (Entry e : list) ed.remove(e.id());
        ed.commit();
        return list;
    }

    /** Nach Neustart oder App-Update: Android hat alle Wecker vergessen, also neu stellen. */
    static synchronized void restore(Context c) {
        for (Entry e : withState(c, PENDING)) {
            if (System.currentTimeMillis() - e.at() < STALE_MS) arm(c, e);
        }
    }

    private static void stopNotification(Context c, String id) {
        c.getSystemService(AlarmManager.class).cancel(broadcast(c, ACTION_QUIET, id));
        manager(c).cancel(id.hashCode());
    }

    // ---------- Android-Bausteine ----------

    static NotificationManager manager(Context c) {
        return c.getSystemService(NotificationManager.class);
    }

    static boolean canScheduleExact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    private static PendingIntent broadcast(Context c, String action, String id) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(action).setData(Uri.fromParts("timer", id, null));
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openApp(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void createChannels(Context c) {
        NotificationChannel alarm = new NotificationChannel(CHANNEL_ALARM, "Timer-Alarm", NotificationManager.IMPORTANCE_HIGH);
        alarm.setDescription("Klingelt, wenn ein Timer abgelaufen ist");
        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        alarm.setSound(
            sound,
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        );
        alarm.enableVibration(true);
        alarm.setVibrationPattern(VIBRATION);
        alarm.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        NotificationChannel quiet = new NotificationChannel(CHANNEL_QUIET, "Abgelaufene Timer (still)", NotificationManager.IMPORTANCE_LOW);
        manager(c).createNotificationChannel(alarm);
        manager(c).createNotificationChannel(quiet);
    }

    private static NotificationCompat.Builder base(Context c, Entry e, String channel) {
        createChannels(c);
        PendingIntent off = broadcast(c, ACTION_DISMISS, e.id());
        return new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_timer)
            .setContentTitle(e.title())
            .setContentText(e.body())
            .setWhen(e.at())
            .setShowWhen(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openApp(c))
            .setDeleteIntent(off)
            .addAction(0, "Aus", off);
    }

    private static Notification alarmNotification(Context c, Entry e) {
        Intent full = new Intent(c, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent fullPi = PendingIntent.getActivity(c, 1, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = base(c, e, CHANNEL_ALARM)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setFullScreenIntent(fullPi, true)
            .build();
        // Ton wiederholen, bis reagiert wird
        n.flags |= Notification.FLAG_INSISTENT;
        return n;
    }
}
