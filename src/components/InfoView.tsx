import { useState } from 'preact/hooks';
import { useStore } from '../lib/store';
import { shortcutSettings, isAppleTouchDevice, buildShortcutUrl, DEFAULT_SHORTCUT_NAME } from '../lib/shortcut';
import { alarmStatus, askAlarmPermission, testAlarm } from '../lib/androidAlarm';
import { isAndroidApp, TimerAlarm } from '../lib/native';
import { notificationPermission, requestNotificationPermission, startRinging, stopRinging, showTimerNotification } from '../lib/alarm';

export function InfoView() {
  return isAndroidApp ? <AndroidInfo /> : <WebInfo />;
}

const TEST_SEC = 10;

function AndroidInfo() {
  const s = useStore(alarmStatus);
  const [testing, setTesting] = useState(false);
  const test = async () => {
    await askAlarmPermission();
    await testAlarm(TEST_SEC);
    setTesting(true);
    setTimeout(() => setTesting(false), TEST_SEC * 1000);
  };
  return (
    <section class="card">
      <h1>Timer und Alarme</h1>
      <p>Die Timer stellt das Android-System. Sie klingeln auch bei gesperrtem Handy, wenn die App geschlossen ist und nach einem Neustart.</p>
      {s && (
        <ul class="plain">
          <li>
            Benachrichtigungen: <strong>{s.notifications ? 'erlaubt' : 'nicht erlaubt, Timer klingeln nur in der geöffneten App'}</strong>{' '}
            {!s.notifications && <button class="btn" onClick={() => void TimerAlarm.openSettings({ what: 'notifications' })}>Erlauben</button>}
          </li>
          <li>
            Alarmbild auf dem Sperrbildschirm: <strong>{s.fullScreen ? 'erlaubt' : 'nicht erlaubt'}</strong>{' '}
            {!s.fullScreen && <button class="btn" onClick={() => void TimerAlarm.openSettings({ what: 'fullScreen' })}>Erlauben</button>}
          </li>
          {!s.exact && <li><strong>Pünktliche Alarme sind gesperrt.</strong> Timer können ein paar Minuten zu spät klingeln.</li>}
        </ul>
      )}
      <div class="step-actions">
        <button class="btn primary" disabled={testing} onClick={() => void test()}>
          {testing ? 'Läuft: jetzt das Handy sperren …' : `Testalarm in ${TEST_SEC} Sekunden`}
        </button>
      </div>
      <h2>Gut zu wissen</h2>
      <ul class="plain">
        <li>Der Alarm nutzt den Weckton und die Weckerlautstärke des Handys.</li>
        <li>Er klingelt höchstens 5 Minuten. Danach bleibt eine stille Benachrichtigung stehen.</li>
        <li>Wer die App in den Android-Einstellungen mit „Beenden erzwingen“ stoppt, schaltet auch die Alarme ab, bis die App wieder geöffnet wird.</li>
      </ul>
    </section>
  );
}

function WebInfo() {
  const [perm, setPerm] = useState(notificationPermission());
  const ask = async () => setPerm(await requestNotificationPermission());
  const test = () => {
    startRinging();
    void showTimerNotification('test', '⏰ Testalarm', 'So klingt und meldet sich ein abgelaufener Timer.');
    setTimeout(stopRinging, 4000);
  };
  const sc = useStore(shortcutSettings);
  const apple = typeof navigator !== 'undefined' && isAppleTouchDevice();
  const standalone = typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches;

  return (
    <section class="card">
      <h1>Timer und Benachrichtigungen</h1>
      <p>
        Benachrichtigungen:{' '}
        <strong>
          {perm === 'granted' ? 'erlaubt' : perm === 'denied' ? 'blockiert (in den Systemeinstellungen ändern)' : perm === 'default' ? 'noch nicht gefragt' : 'in diesem Browser nicht verfügbar'}
        </strong>
      </p>
      {!standalone && (
        <p class="muted">
          Tipp: Die App zuerst zum Homescreen hinzufügen. Auf dem iPad gibt es Benachrichtigungen nur für Apps, die vom Homescreen gestartet werden.
        </p>
      )}
      <div class="step-actions">
        {perm === 'default' && <button class="btn primary" onClick={ask}>Benachrichtigungen erlauben</button>}
        <button class="btn" onClick={test}>Testalarm (4 Sek.)</button>
      </div>

      <h2>iPad: System-Timer über Kurzbefehle</h2>
      <p class="muted">
        {apple ? '' : 'Nur für iPad und iPhone. '}
        Wenn eingeschaltet, stellt jeder Timerstart zusätzlich den Timer der Uhr-App. Der klingelt auch, wenn die App im Hintergrund oder das iPad gesperrt ist.
        Dafür einmalig in der Kurzbefehle-App einen Kurzbefehl anlegen (Anleitung im README). iPadOS wechselt dabei kurz in die Kurzbefehle-App und fragt eventuell nach, ob er laufen darf. Danach zurück in diese App wechseln.
      </p>
      <label class="toggle-row">
        <input type="checkbox" checked={sc.enabled} onChange={(e) => shortcutSettings.set({ ...sc, enabled: (e.target as HTMLInputElement).checked })} />
        <span>System-Timer über Kurzbefehle stellen</span>
      </label>
      {sc.enabled && (
        <>
          <label class="field">
            <span>Name des Kurzbefehls</span>
            <input type="text" value={sc.name} placeholder={DEFAULT_SHORTCUT_NAME} onChange={(e) => shortcutSettings.set({ ...sc, name: (e.target as HTMLInputElement).value.trim() || DEFAULT_SHORTCUT_NAME })} />
          </label>
          <div class="step-actions">
            <a class="btn" href={buildShortcutUrl(sc.name, 10)}>Kurzbefehl testen (10 Sek.)</a>
          </div>
        </>
      )}

      <h2>Was im Hintergrund geht</h2>
      <ul class="plain">
        <li><strong>App offen:</strong> Ton, Vibration (nur Android) und Benachrichtigung kommen pünktlich.</li>
        <li><strong>Android, App im Hintergrund:</strong> Chrome bremst die App. Der Alarm kommt meist trotzdem, eventuell bis zu einer Minute später. Bei langer Bildschirmsperre ist er nicht garantiert.</li>
        <li><strong>iPad, App im Hintergrund:</strong> iPadOS hält die App an. Ton und Benachrichtigung kommen erst, wenn du die App wieder öffnest. Abhilfe: der System-Timer über Kurzbefehle (oben).</li>
        <li><strong>Immer:</strong> Die Timer speichern ihre Endzeit. Nach Neuladen oder Rückkehr stimmt die Restzeit, und abgelaufene Timer klingeln sofort.</li>
        <li><strong>Für lange Wartezeiten</strong> (z. B. Kühlschrankgare) ist ein Kalendereintrag der zuverlässigere Wecker: im Zeitplan auf 📅 tippen.</li>
      </ul>
    </section>
  );
}
