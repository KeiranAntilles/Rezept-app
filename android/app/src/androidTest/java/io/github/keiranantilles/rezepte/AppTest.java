package io.github.keiranantilles.rezepte;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.UiAutomation;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.service.notification.StatusBarNotification;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.FileInputStream;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Läuft auf einem echten oder simulierten Android-Gerät (GitHub-Ablauf „Android-App“). */
@RunWith(AndroidJUnit4.class)
public class AppTest {

    private final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final UiAutomation ui = InstrumentationRegistry.getInstrumentation().getUiAutomation();

    @Before
    public void setUp() throws Exception {
        shell("pm grant " + c.getPackageName() + " android.permission.POST_NOTIFICATIONS");
        AlarmStore.retain(c, new HashSet<>());
    }

    @After
    public void tearDown() throws Exception {
        AlarmStore.retain(c, new HashSet<>());
        wake();
    }

    @Test
    public void klingeltBeiGesperrtemHandyUndMerktSichAus() throws Exception {
        shell("input keyevent KEYCODE_SLEEP");
        Thread.sleep(1500);
        AlarmStore.schedule(c, "a", "⏰ Hefeteig gehen lassen", "1 Std. sind um – Krapfen", System.currentTimeMillis() + 4000);
        assertEquals(AlarmStore.PENDING, AlarmStore.get(c, "a").state());
        waitFor("Alarm klingelt", () -> notification("a") != null);
        assertEquals(AlarmStore.RINGING, AlarmStore.get(c, "a").state());
        Thread.sleep(3000);
        screenshot("sperrbildschirm");
        assertTrue("Alarmbild ist zu sehen", shell("dumpsys activity activities").contains("AlarmActivity"));

        send(AlarmStore.ACTION_DISMISS, "a");
        waitFor("Benachrichtigung weg", () -> notification("a") == null);
        List<AlarmStore.Entry> off = AlarmStore.takeDismissed(c);
        assertEquals(1, off.size());
        assertEquals("a", off.get(0).id());
        assertNull(AlarmStore.get(c, "a"));
    }

    @Test
    public void abgebrocheneTimerKlingelnNicht() throws Exception {
        AlarmStore.schedule(c, "b", "b", "", System.currentTimeMillis() + 2000);
        AlarmStore.cancel(c, "b");
        Thread.sleep(4000);
        assertNull(notification("b"));
    }

    @Test
    public void schonGeklingeltKlingeltNichtNochmalAberNeueEndzeitSchon() {
        long past = System.currentTimeMillis() - 1000;
        AlarmStore.schedule(c, "d", "d", "", past);
        assertEquals(AlarmStore.RINGING, AlarmStore.get(c, "d").state());
        AlarmStore.dismiss(c, "d");
        AlarmStore.schedule(c, "d", "d", "", past);
        assertEquals(AlarmStore.DISMISSED, AlarmStore.get(c, "d").state());
        AlarmStore.schedule(c, "d", "d", "", System.currentTimeMillis() + 60_000);
        assertEquals(AlarmStore.PENDING, AlarmStore.get(c, "d").state());
    }

    @Test
    public void nachNeustartWirdVerpasstesNachgeholt() throws Exception {
        long at = System.currentTimeMillis() + 60_000;
        AlarmStore.schedule(c, "e", "e", "", at);
        AlarmStore.restore(c);
        assertEquals(AlarmStore.PENDING, AlarmStore.get(c, "e").state());
        // Endzeit in die Vergangenheit legen, als wäre das Handy aus gewesen
        c.getSharedPreferences("timer_alarms", Context.MODE_PRIVATE).edit()
            .putString("e", "{\"title\":\"e\",\"body\":\"\",\"at\":" + (at - 120_000) + ",\"state\":\"pending\"}").commit();
        AlarmStore.restore(c);
        waitFor("nachgeholt", () -> notification("e") != null);
    }

    @Test
    public void timerknopfInDerAppStelltSystemalarm() throws Exception {
        wake();
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            waitFor("App geladen", () -> js(app, "!!document.querySelector('.brand')").equals("true"));
            assertEquals("true", js(app, "window.isSecureContext && 'indexedDB' in window"));
            screenshot("startseite");
            js(app, "location.hash = document.querySelector('a[href*=\"#/rezept/\"]').getAttribute('href')");
            waitFor("Timerknopf", () -> js(app, "!!document.querySelector('.timer-btn')").equals("true"));
            screenshot("rezept");
            js(app, "document.querySelector('.timer-btn').click()");
            waitFor("Alarm gestellt", () -> AlarmStore.withState(c, AlarmStore.PENDING).size() == 1);
            AlarmStore.Entry e = AlarmStore.withState(c, AlarmStore.PENDING).get(0);
            assertTrue(e.at() > System.currentTimeMillis());

            js(app, "document.querySelector('.timerbar [aria-label=\"Eine Minute mehr\"]').click()");
            waitFor("+1 Minute", () -> AlarmStore.get(c, e.id()).at() == e.at() + 60_000);

            // „Aus“ außerhalb der App entfernt den Timer auch in der App
            send(AlarmStore.ACTION_FIRE, e.id());
            waitFor("klingelt", () -> notification(e.id()) != null);
            screenshot("alarm-in-der-app");
            send(AlarmStore.ACTION_DISMISS, e.id());
            waitFor("Timerleiste leer", () -> js(app, "!document.querySelector('.timerbar')").equals("true"));

            js(app, "location.hash = '#/info'");
            waitFor("Hinweisseite", () -> js(app, "document.body.innerText.includes('Testalarm in 10')").equals("true"));
            screenshot("hinweise");
        }
    }

    /** Eine fremde Seite ohne Rezept: zeigt, dass die App Seiten außerhalb des Browsers laden kann. */
    @Test
    public void liestFremdeSeitePerLink() throws Exception {
        wake();
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            waitFor("App geladen", () -> js(app, "!!document.querySelector('.brand')").equals("true"));
            js(app, "location.hash = '#/import'");
            waitFor("Linkfeld", () -> js(app, "!!document.querySelector('input[inputmode=url]')").equals("true"));
            js(app, "(() => { const i = document.querySelector('input[inputmode=url]'); i.value = 'github.com/about'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
            waitFor("Knopf aktiv", () -> js(app, "!document.querySelector('form button[type=submit]').disabled").equals("true"));
            js(app, "document.querySelector('form button[type=submit]').click()");
            waitFor("Seite gelesen", () -> js(app, "document.body.innerText.includes('kein lesbares Rezept')").equals("true"));
            screenshot("link-import");
        }
    }

    /** YouTube spielt nur mit gültiger Absenderadresse ab (sonst Fehler 153), das zeigt sich erst im echten WebView. */
    @Test
    public void spieltVideoBeimSchritt() throws Exception {
        wake();
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(MainActivity.class)) {
            waitFor("App geladen", () -> js(app, "!!document.querySelector('.brand')").equals("true"));
            js(app, "location.hash = document.querySelector('a[href*=\"#/rezept/\"]').getAttribute('href')");
            waitFor("Schritt", () -> js(app, "!!document.querySelector('.step .video-add')").equals("true"));
            js(app, "document.querySelector('.step .video-add').click()");
            waitFor("Linkfeld", () -> js(app, "!!document.querySelector('.video-form')").equals("true"));
            js(app, "(() => { const i = document.querySelector('.video-form input'); i.value = 'https://youtu.be/M7lc1UVf-VE?t=5'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
            Thread.sleep(500);
            js(app, "document.querySelector('.video-form button[type=submit]').click()");
            waitFor("Videoknopf", () -> js(app, "!!document.querySelector('.step .video-btn')").equals("true"));
            js(app, "document.querySelector('.step .video-btn').click(); document.querySelector('.step .video-btn').scrollIntoView()");
            waitFor("Player antwortet", () -> !js(app, "(document.querySelector('.video-player') || { dataset: { state: 'laden' } }).dataset.state").equals("\"laden\""));
            Thread.sleep(5000);
            screenshot("video");
            assertEquals("\"bereit\"", js(app, "document.querySelector('.video-player').dataset.state"));
        }
    }

    /** Geteilter Text aus einer anderen App: einmal beim Start, einmal bei schon offener App. */
    @Test
    public void nimmtGeteiltenLinkAn() throws Exception {
        wake();
        Intent start = share("Hunger?\nKäsedip\n\nhttps://github.com/about?utm_medium=sharing").setClass(c, MainActivity.class);
        try (ActivityScenario<MainActivity> app = ActivityScenario.launch(start)) {
            waitFor("Seite gelesen", () -> js(app, "document.body.innerText.includes('kein lesbares Rezept')").equals("true"));
            assertEquals("\"https://github.com/about\"", js(app, "document.querySelector('input[inputmode=url]').value"));
            js(app, "location.hash = '#/'");
            waitFor("Startseite", () -> js(app, "!document.querySelector('input[inputmode=url]')").equals("true"));

            // Über das System, wie es die andere App auch tut
            c.startActivity(share("https://github.com/pricing").setPackage(c.getPackageName()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            waitFor("zweiter Link", () -> js(app, "(document.querySelector('input[inputmode=url]') || {}).value || ''").equals("\"https://github.com/pricing\""));
            waitFor("zweite Seite gelesen", () -> js(app, "document.body.innerText.includes('kein lesbares Rezept')").equals("true"));
            screenshot("teilen");
        }
    }

    // ---------- Hilfen ----------

    private static Intent share(String text) {
        return new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
    }

    private void send(String action, String id) {
        c.sendBroadcast(new Intent(c, AlarmReceiver.class).setAction(action).setData(Uri.fromParts("timer", id, null)));
    }

    private StatusBarNotification notification(String id) {
        for (StatusBarNotification n : AlarmStore.manager(c).getActiveNotifications()) if (n.getId() == id.hashCode()) return n;
        return null;
    }

    private void wake() throws Exception {
        shell("input keyevent KEYCODE_WAKEUP");
        shell("wm dismiss-keyguard");
        Thread.sleep(1000);
    }

    private static String js(ActivityScenario<MainActivity> app, String code) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        app.onActivity((a) -> a.getBridge().getWebView().evaluateJavascript(code, result::complete));
        return result.get(20, TimeUnit.SECONDS);
    }

    private static void waitFor(String what, Callable<Boolean> ok) throws Exception {
        long end = System.currentTimeMillis() + 45_000;
        while (!ok.call()) {
            if (System.currentTimeMillis() > end) throw new AssertionError("Zeit abgelaufen: " + what);
            Thread.sleep(250);
        }
    }

    private void screenshot(String name) throws Exception {
        Thread.sleep(1200);
        shell("screencap -p /data/local/tmp/" + name + ".png");
    }

    private String shell(String cmd) throws Exception {
        ParcelFileDescriptor fd = ui.executeShellCommand(cmd);
        try (FileInputStream in = new ParcelFileDescriptor.AutoCloseInputStream(fd)) {
            return new String(in.readAllBytes());
        }
    }
}
