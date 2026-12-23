package io.github.keiranantilles.rezepte;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.List;

/** Alarmbild auf dem Sperrbildschirm: alle klingelnden Timer mit großem „Aus“-Knopf. */
public class AlarmActivity extends Activity implements AlarmStore.Listener {

    private LinearLayout list;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setGravity(Gravity.CENTER);
        int p = dp(28);
        list.setPadding(p, dp(64), p, dp(64));
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#14110f"));
        scroll.setFillViewport(true);
        scroll.addView(list);
        setContentView(scroll);
        AlarmStore.addListener(this);
    }

    @Override
    protected void onResume() {
        super.onResume();
        draw();
    }

    @Override
    protected void onDestroy() {
        AlarmStore.removeListener(this);
        super.onDestroy();
    }

    @Override
    public void onChanged() {
        runOnUiThread(this::draw);
    }

    private void draw() {
        List<AlarmStore.Entry> ringing = AlarmStore.withState(this, AlarmStore.RINGING);
        if (ringing.isEmpty()) {
            finish();
            return;
        }
        list.removeAllViews();
        for (AlarmStore.Entry e : ringing) {
            list.addView(text(e.title(), 32, "#f6efe7"));
            list.addView(text(e.body(), 20, "#c3b6a8"));
            Button off = button("Aus", "#ff8a4c", "#1a0d05");
            off.setOnClickListener((v) -> AlarmStore.dismiss(this, e.id()));
            list.addView(off, buttonSize(dp(88), dp(24), dp(40)));
        }
        Button open = button("App öffnen", "#2b241e", "#f6efe7");
        open.setOnClickListener((v) -> {
            KeyguardManager km = getSystemService(KeyguardManager.class);
            km.requestDismissKeyguard(this, null);
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        });
        list.addView(open, buttonSize(dp(60), 0, 0));
    }

    private TextView text(String s, int sp, String color) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.parseColor(color));
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private Button button(String s, String background, String color) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(24);
        b.setTextColor(Color.parseColor(color));
        android.graphics.drawable.GradientDrawable shape = new android.graphics.drawable.GradientDrawable();
        shape.setColor(Color.parseColor(background));
        shape.setCornerRadius(dp(14));
        b.setBackground(shape);
        return b;
    }

    private LinearLayout.LayoutParams buttonSize(int height, int top, int bottom) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, height);
        lp.setMargins(0, top, 0, bottom);
        return lp;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
