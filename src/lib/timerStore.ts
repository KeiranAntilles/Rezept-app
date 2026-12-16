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
import { cancelSystemTimer, scheduleSystemTimer } from './systemTimer';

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
  if (T.ringingTimers(timers.get(), t).length) startRinging();
  else stopRinging();
}

let permissionAsked = false;

export function start(args: T.StartArgs) {
  if (!permissionAsked) {
    permissionAsked = true;
    void requestNotificationPermission();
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
  // Kurzbefehle würden dafür erneut die App wechseln; native Umsetzungen (Android) können das später nachziehen.
}

export function remove(id: string) {
  void closeTimerNotification(id);
  cancelSystemTimer(id);
  update((l) => T.removeTimer(l, id));
}

export function initTimers() {
  timers.set(T.deserialize(localStorage.getItem(T.STORAGE_KEY), Date.now()));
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
