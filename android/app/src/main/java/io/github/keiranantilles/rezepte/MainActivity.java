package io.github.keiranantilles.rezepte;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlarmPlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        registerPlugin(DevicePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        FullscreenVideo video = new FullscreenVideo(getBridge());
        getBridge().getWebView().setWebChromeClient(video);

        // Zurück-Taste: erst das Vollbildvideo schließen, dann in der App zurückblättern, auf der ersten Seite in den Hintergrund.
        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (video.exit()) return;
                    WebView web = getBridge() == null ? null : getBridge().getWebView();
                    if (web != null && web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                }
            }
        );
    }
}
