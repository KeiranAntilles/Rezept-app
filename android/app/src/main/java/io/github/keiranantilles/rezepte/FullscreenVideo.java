package io.github.keiranantilles.rezepte;

import android.graphics.Color;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/** Vollbild für Videos: Capacitor bricht es von sich aus sofort wieder ab. */
class FullscreenVideo extends BridgeWebChromeClient {

    private final Window window;
    private View view;
    private CustomViewCallback callback;

    FullscreenVideo(Bridge bridge) {
        super(bridge);
        window = bridge.getActivity().getWindow();
    }

    @Override
    public void onShowCustomView(View view, CustomViewCallback callback) {
        if (this.view != null) {
            callback.onCustomViewHidden();
            return;
        }
        this.view = view;
        this.callback = callback;
        view.setBackgroundColor(Color.BLACK);
        ((ViewGroup) window.getDecorView()).addView(
            view,
            new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        );
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onHideCustomView() {
        if (view == null) return;
        ((ViewGroup) window.getDecorView()).removeView(view);
        WindowCompat.getInsetsController(window, window.getDecorView()).show(WindowInsetsCompat.Type.systemBars());
        view = null;
        CustomViewCallback done = callback;
        callback = null;
        done.onCustomViewHidden();
    }

    /** Vollbild beenden; false, wenn keines offen ist */
    boolean exit() {
        if (view == null) return false;
        onHideCustomView();
        return true;
    }
}
