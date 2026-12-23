package io.github.keiranantilles.rezepte;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONException;
import org.json.JSONObject;

/** Brücke zwischen der Web-App (src/lib/androidAlarm.ts) und den System-Alarmen. */
@CapacitorPlugin(
    name = "TimerAlarm",
    permissions = @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class AlarmPlugin extends Plugin implements AlarmStore.Listener {

    @Override
    public void load() {
        AlarmStore.createChannels(getContext());
        AlarmStore.addListener(this);
    }

    @Override
    protected void handleOnDestroy() {
        AlarmStore.removeListener(this);
    }

    @Override
    protected void handleOnResume() {
        notifyListeners("resume", new JSObject());
    }

    @Override
    public void onChanged() {
        if (!AlarmStore.withState(getContext(), AlarmStore.DISMISSED).isEmpty()) notifyListeners("dismissed", new JSObject());
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        try {
            scheduleFrom(call.getData());
            call.resolve();
        } catch (JSONException e) {
            call.reject("Ungültiger Timer", e);
        }
    }

    /** Vollständiger Abgleich beim App-Start: alle Timer der App stellen, unbekannte Alarme entfernen. */
    @PluginMethod
    public void sync(PluginCall call) {
        try {
            JSArray timers = call.getArray("timers", new JSArray());
            Set<String> ids = new HashSet<>();
            for (int i = 0; i < timers.length(); i++) {
                JSONObject t = timers.getJSONObject(i);
                ids.add(t.getString("id"));
                scheduleFrom(t);
            }
            AlarmStore.retain(getContext(), ids);
            call.resolve();
        } catch (JSONException e) {
            call.reject("Ungültige Timerliste", e);
        }
    }

    private void scheduleFrom(JSONObject t) throws JSONException {
        AlarmStore.schedule(getContext(), t.getString("id"), t.getString("title"), t.getString("body"), t.getLong("at"));
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        String id = call.getString("id");
        if (id == null) {
            call.reject("id fehlt");
            return;
        }
        AlarmStore.cancel(getContext(), id);
        call.resolve();
    }

    @PluginMethod
    public void takeDismissed(PluginCall call) {
        JSArray list = new JSArray();
        for (AlarmStore.Entry e : AlarmStore.takeDismissed(getContext())) {
            list.put(new JSObject().put("id", e.id()).put("at", e.at()));
        }
        call.resolve(new JSObject().put("timers", list));
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void askNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "afterPermission");
        } else {
            call.resolve(statusObject());
        }
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        call.resolve(statusObject());
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String pkg = getContext().getPackageName();
        Intent i;
        if ("fullScreen".equals(call.getString("what")) && Build.VERSION.SDK_INT >= 34) {
            i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.fromParts("package", pkg, null));
        } else {
            i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
        }
        getActivity().startActivity(i);
        call.resolve();
    }

    private JSObject statusObject() {
        Context c = getContext();
        NotificationManager nm = AlarmStore.manager(c);
        NotificationChannel ch = nm.getNotificationChannel(AlarmStore.CHANNEL_ALARM);
        boolean notifications =
            NotificationManagerCompat.from(c).areNotificationsEnabled() &&
            (ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE);
        return new JSObject()
            .put("notifications", notifications)
            .put("exact", AlarmStore.canScheduleExact(c))
            .put("fullScreen", Build.VERSION.SDK_INT < 34 || nm.canUseFullScreenIntent());
    }
}
