import { useState } from 'preact/hooks';
import { notificationPermission, requestNotificationPermission, startRinging, stopRinging, showTimerNotification } from '../lib/alarm';

export function InfoView() {
  const [perm, setPerm] = useState(notificationPermission());
  const ask = async () => setPerm(await requestNotificationPermission());
  const test = () => {
    startRinging();
    void showTimerNotification('test', '⏰ Testalarm', 'So klingt und meldet sich ein abgelaufener Timer.');
    setTimeout(stopRinging, 4000);
  };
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

      <h2>Was im Hintergrund geht</h2>
      <ul class="plain">
        <li><strong>App offen:</strong> Ton, Vibration (nur Android) und Benachrichtigung kommen pünktlich.</li>
        <li><strong>Android, App im Hintergrund:</strong> Chrome bremst die App. Der Alarm kommt meist trotzdem, eventuell bis zu einer Minute später. Bei langer Bildschirmsperre ist er nicht garantiert.</li>
        <li><strong>iPad, App im Hintergrund:</strong> iPadOS hält die App an. Ton und Benachrichtigung kommen erst, wenn du die App wieder öffnest.</li>
        <li><strong>Immer:</strong> Die Timer speichern ihre Endzeit. Nach Neuladen oder Rückkehr stimmt die Restzeit, und abgelaufene Timer klingeln sofort.</li>
        <li><strong>Für lange Wartezeiten</strong> (z. B. Kühlschrankgare) ist ein Kalendereintrag der zuverlässigere Wecker. Der kommt mit dem Zeitplan in Etappe 2.</li>
      </ul>
    </section>
  );
}
