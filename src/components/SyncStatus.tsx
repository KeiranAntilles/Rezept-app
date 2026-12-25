import { useEffect } from 'preact/hooks';
import { useStore } from '../lib/store';
import { href } from '../lib/router';
import { driveState, syncNotices, dismissNotice, syncNow, watchProgress } from '../lib/driveSync';
import { unsyncedCount } from '../data/recipes';

/** Wolke in der Kopfzeile: zeigt den Zustand des Drive-Abgleichs */
export function SyncBadge() {
  const s = useStore(driveState);
  const pending = useStore(unsyncedCount);
  if (s.status === 'off') return null;
  const warn = s.status === 'error' || s.status === 'needs-login' || s.status === 'signed-out';
  const title =
    s.status === 'syncing' ? 'Gleiche mit Google Drive ab …'
      : s.status === 'error' ? 'Abgleich fehlgeschlagen'
      : s.status === 'needs-login' ? 'Anmeldung für den Abgleich nötig'
      : s.status === 'signed-out' ? 'Google Drive nicht verbunden'
      : pending ? `${pending} Änderung(en) noch nicht abgeglichen` : 'Mit Google Drive abgeglichen';
  return (
    <a class={`icon-btn sync-badge ${s.status === 'syncing' ? 'spin' : ''}`} href={href.drive()} aria-label={title} title={title}>
      ☁{warn ? <span class="badge-dot warn">!</span> : pending && s.status !== 'syncing' ? <span class="badge-dot">{pending}</span> : null}
    </a>
  );
}

/** Im offenen Rezept: Anmeldung abgelaufen, der Kochfortschritt kommt auf den anderen Geräten nicht an */
export function ProgressSyncHint() {
  const s = useStore(driveState);
  useEffect(watchProgress, []);
  if (s.status !== 'needs-login') return null;
  return (
    <p class="progress-sync-hint">
      ☁ Fortschritt wird gerade nicht abgeglichen.{' '}
      <button class="link-btn" onClick={() => void syncNow()}>Erneut anmelden</button>
    </p>
  );
}

/** Hinweise aus dem Abgleich (Konflikte, ungültige Dateien) */
export function SyncNoticeList() {
  const list = useStore(syncNotices);
  if (!list.length) return null;
  return (
    <ul class="sync-notices">
      {list.map((n, i) => (
        <li key={`${n.at}-${i}`} class={`sync-notice ${n.kind}`}>
          <span>
            {n.kind === 'conflict' ? '⚠️ ' : 'ℹ️ '}
            {n.text}{' '}
            {n.recipeId && <a href={href.recipe(n.recipeId)}>Ansehen</a>}
          </span>
          <button class="link-btn" onClick={() => dismissNotice(i)} aria-label="Hinweis schließen">OK</button>
        </li>
      ))}
    </ul>
  );
}

/** Auf der Startseite: Hinweise und ggf. Aufforderung, nach Ablauf der Anmeldung abzugleichen */
export function SyncHomeCard() {
  const s = useStore(driveState);
  const pending = useStore(unsyncedCount);
  const notices = useStore(syncNotices);
  const showLogin = s.status === 'needs-login' && pending > 0;
  const showError = s.status === 'error';
  if (!notices.length && !showLogin && !showError) return null;
  return (
    <section class="card sync-card">
      {showLogin && (
        <p>
          {pending} Änderung(en) sind noch nicht in Google Drive.{' '}
          <button class="btn" onClick={() => void syncNow()}>Jetzt abgleichen</button>
        </p>
      )}
      {showError && (
        <p>
          ⚠️ {s.message} <a href={href.drive()}>Details</a>
        </p>
      )}
      <SyncNoticeList />
    </section>
  );
}
