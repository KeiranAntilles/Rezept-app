package io.github.keiranantilles.rezepte;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Wird vom Android-System geweckt: Timer abgelaufen, „Aus“ getippt, Handy neu gestartet. */
public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        if (action.equals(Intent.ACTION_BOOT_COMPLETED) || action.equals(Intent.ACTION_MY_PACKAGE_REPLACED)) {
            AlarmStore.restore(context);
            return;
        }
        if (intent.getData() == null) return;
        String id = intent.getData().getSchemeSpecificPart();
        switch (action) {
            case AlarmStore.ACTION_FIRE -> AlarmStore.fire(context, id);
            case AlarmStore.ACTION_DISMISS -> AlarmStore.dismiss(context, id);
            case AlarmStore.ACTION_QUIET -> AlarmStore.quiet(context, id);
            default -> {}
        }
    }
}
