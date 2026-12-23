package io.github.keiranantilles.rezepte;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.view.WindowManager;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/** Was der Browser kann, die eingebettete Ansicht aber nicht: Dateien weitergeben, Bildschirm anlassen, Geteiltes annehmen. */
@CapacitorPlugin(name = "Device")
public class DevicePlugin extends Plugin {

    /** Aus einer anderen App geteilter Text, bis die App ihn abholt */
    private String shared;

    @Override
    public void load() {
        receive(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (receive(intent)) notifyListeners("shared", new JSObject());
    }

    private synchronized boolean receive(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return false;
        // Über „Letzte Apps“ geöffnet: Android liefert den alten Auftrag noch einmal
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        // Nur einmal annehmen, auch wenn die Ansicht neu aufgebaut wird
        intent.removeExtra(Intent.EXTRA_TEXT);
        if (text == null || text.length() == 0) return false;
        shared = text.toString();
        return true;
    }

    @PluginMethod
    public synchronized void takeShared(PluginCall call) {
        JSObject result = new JSObject();
        if (shared != null) result.put("text", shared);
        shared = null;
        call.resolve(result);
    }

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /** open=true: mit passender App öffnen (z. B. Kalender), sonst oder ersatzweise Teilen-Menü. */
    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        String mime = call.getString("mime", "application/octet-stream");
        if (name == null || text == null) {
            call.reject("name oder text fehlt");
            return;
        }
        try {
            File dir = new File(getContext().getCacheDir(), "teilen");
            dir.mkdirs();
            File file = new File(dir, new File(name).getName());
            Files.write(file.toPath(), text.getBytes(StandardCharsets.UTF_8));
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            if (Boolean.TRUE.equals(call.getBoolean("open", false))) {
                try {
                    getActivity().startActivity(
                        new Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    );
                    call.resolve();
                    return;
                } catch (ActivityNotFoundException ignored) {
                    // keine passende App: Teilen-Menü
                }
            }
            Intent send = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(android.content.ClipData.newRawUri(name, uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(Intent.createChooser(send, name));
            call.resolve();
        } catch (IOException e) {
            call.reject("Datei konnte nicht geschrieben werden", e);
        }
    }
}
