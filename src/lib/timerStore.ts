import { createStore } from './store';
import * as T from './timers';
import {
  closeTimerNotification,
  requestNotificationPermission,
  showTimerNotification,
  startRinging,
  stopRinging,
} from './alarm';
import { formatDuration } from './duration';
import { cancelSystemTimer, rescheduleSystemTimer, scheduleSystemTimer, syncSystemTimers, systemRings } from './systemTimer';
import { askAlarmPermission, initAndroidAlarm } from './androidAlarm';
import { isAndroidApp } from './native';

export const timers = createStore<T.Timer[]>([]);
/** „Jetzt“ für die Anzeige; wird zweimal pro Sekunde aktualisiert. */
export const now = createStore<number>(Date.now());

function persist(list: T.Timer[]) {
  try {
    localStorage.setItem(T.STORAGE_KEY, T.serialize(list));
  } catch {
    /* Speicher voll oder privat: Timer laufen trotzdem bis zum Neuladen */
  }
}

function update(fn: (l: T.Timer[]) => T.Timer[]) {
  const next = fn(timers.get());
  timers.set(next);
  persist(next);
  check();
}

function check() {
  const t = Date.now();
  now.set(t);
  const due = T.dueTimers(timers.get(), t);
  if (due.length) {
    const next = T.markFired(timers.get(), due.map((d) => d.id), t);
    timers.set(next);
    persist(next);
    for (const d of due) {
      void showTimerNotification(
        d.id,
        `⏰ ${d.label}`,
        `${formatDuration(d.durationSec)} sind um${d.recipeTitle ? ` – ${d.recipeTitle}` : ''}`,
      );
    }
  }
  if (T.ringingTimers(timers.get(), t).length && !systemRings()) startRinging();
  else stopRinging();
}

let permissionAsked = false;

export function start(args: T.StartArgs) {
  if (!permissionAsked) {
    permissionAsked = true;
    void (isAndroidApp ? askAlarmPermission() : requestNotificationPermission());
  }
  update((l) => T.startTimer(l, args, Date.now()));
  const list = timers.get();
  scheduleSystemTimer(list[list.length - 1]);
}

export function restart(id: string) {
  void closeTimerNotification(id);
  update((l) => T.restartTimer(l, id, Date.now()));
  const t = timers.get().find((x) => x.id === id);
  if (t) {
    cancelSystemTimer(id);
    scheduleSystemTimer(t);
  }
}

export function addMinute(id: string) {
  update((l) => T.addTime(l, id, 60, Date.now()));
  // Kurzbefehle würden dafür erneut die App wechseln, darum zieht nur die Android-App nach.
  const t = timers.get().find((x) => x.id === id);
  if (t) rescheduleSystemTimer(t);
}

export function remove(id: string) {
  void closeTimerNotification(id);
  cancelSystemTimer(id);
  update((l) => T.removeTimer(l, id));
}

/** Auf dem Sperrbildschirm oder in der Benachrichtigung ausgeschaltet. Neu gestartete Timer (andere Endzeit) bleiben. */
export function removeDismissed(list: { id: string; at: number }[]) {
  const off = new Set(list.map((d) => `${d.id}@${d.at}`));
  if (off.size) update((l) => l.filter((t) => !off.has(`${t.id}@${t.endsAt}`)));
}

export function initTimers() {
  timers.set(T.deserialize(localStorage.getItem(T.STORAGE_KEY), Date.now()));
  void initAndroidAlarm(removeDismissed, check).then(() => syncSystemTimers(timers.get()));
  check();
  window.setInterval(check, 500);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
  // Änderungen aus einem zweiten Tab übernehmen
  window.addEventListener('storage', (e) => {
    if (e.key === T.STORAGE_KEY) {
      timers.set(T.deserialize(e.newValue, Date.now()));
      check();
    }
  });
}
