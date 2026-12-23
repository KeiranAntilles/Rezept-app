/**
 * System-Alarme der Android-App. Android klingelt selbst (AlarmManager), auch bei gesperrtem
 * Handy oder geschlossener App. Der Ton der Web-App bleibt dann aus.
 */
import { createStore } from './store';
import { formatDuration } from './duration';
import { isAndroidApp, TimerAlarm, type AlarmEntry, type AlarmStatus, type TimerAlarmPlugin } from './native';
import { registerSystemTimer, type SystemTimerBackend } from './systemTimer';
import type { Timer } from './timers';

/** undefined = noch nicht abgefragt oder nicht in der Android-App */
export const alarmStatus = createStore<AlarmStatus | undefined>(undefined);

export function toAlarmEntry(t: Timer): AlarmEntry {
  return {
    id: t.id,
    title: `⏰ ${t.label}`,
    body: `${formatDuration(t.durationSec)} sind um${t.recipeTitle ? ` – ${t.recipeTitle}` : ''}`,
    at: Math.round(t.endsAt),
  };
}

export function androidBackend(plugin: TimerAlarmPlugin, status: () => AlarmStatus | undefined): SystemTimerBackend {
  // Der Reihe nach, damit sich Stellen und Löschen desselben Timers nicht überholen
  let queue: Promise<unknown> = Promise.resolve();
  const run = (fn: () => Promise<unknown>) => {
    queue = queue.then(fn).catch((e) => console.error('System-Alarm', e));
  };
  return {
    name: 'android',
    isEnabled: () => true,
    schedule: (t) => run(() => plugin.schedule(toAlarmEntry(t))),
    reschedule: (t) => run(() => plugin.schedule(toAlarmEntry(t))),
    cancel: (id) => run(() => plugin.cancel({ id })),
    sync: (list) => run(() => plugin.sync({ timers: list.map(toAlarmEntry) })),
    // Ohne Erlaubnis für Benachrichtigungen bleibt Android stumm, dann klingelt die Web-App
    rings: () => status()?.notifications !== false,
  };
}

export async function initAndroidAlarm(onDismissed: (list: { id: string; at: number }[]) => void, onStatus: () => void) {
  if (!isAndroidApp) return;
  registerSystemTimer(androidBackend(TimerAlarm, alarmStatus.get));
  const take = async () => onDismissed((await TimerAlarm.takeDismissed()).timers);
  const refresh = async () => {
    alarmStatus.set(await TimerAlarm.status());
    onStatus();
  };
  void TimerAlarm.addListener('dismissed', () => void take());
  void TimerAlarm.addListener('resume', () => {
    void take();
    void refresh();
  });
  await refresh();
  // vor dem Abgleich, sonst würden ausgeschaltete Timer erneut gestellt
  await take();
}

export async function askAlarmPermission() {
  if (isAndroidApp) alarmStatus.set(await TimerAlarm.askNotifications());
}

/** Probealarm über das System, damit man das Handy vorher sperren kann */
export function testAlarm(seconds: number) {
  return TimerAlarm.schedule({ id: 'test', title: '⏰ Testalarm', body: 'So meldet sich ein abgelaufener Timer.', at: Date.now() + seconds * 1000 });
}
