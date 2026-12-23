import { describe, expect, it } from 'vitest';
import { androidBackend, toAlarmEntry } from './androidAlarm';
import { nativeAuthError, AuthCancelled } from './googleAuth';
import type { AlarmStatus, TimerAlarmPlugin } from './native';
import { startTimer } from './timers';

const [timer] = startTimer([], { recipeId: 'k', recipeTitle: 'Krapfen', stepId: 's8', label: 'Erste Seite', durationSec: 270 }, 1000);

function fakePlugin(failFirst = false) {
  const calls: string[] = [];
  const log = (name: string, delay = 0) => async (o?: unknown) => {
    await new Promise((r) => setTimeout(r, delay));
    calls.push(`${name}:${(o as { id?: string })?.id ?? ''}`);
    if (failFirst && calls.length === 1) throw new Error('kaputt');
  };
  return { calls, plugin: { schedule: log('schedule', 10), cancel: log('cancel'), sync: log('sync') } as unknown as TimerAlarmPlugin };
}
const wait = () => new Promise((r) => setTimeout(r, 50));

describe('Android-Alarm', () => {
  it('übergibt Endzeit, Titel und Rezept', () => {
    expect(toAlarmEntry(timer)).toMatchObject({ id: timer.id, title: '⏰ Erste Seite', at: 271_000 });
    expect(toAlarmEntry(timer).body).toContain('Krapfen');
  });
  it('hält die Reihenfolge ein: ein gelöschter Timer wird nicht nachträglich gestellt', async () => {
    const { calls, plugin } = fakePlugin();
    const b = androidBackend(plugin, () => undefined);
    b.schedule(timer);
    b.cancel(timer.id);
    await wait();
    expect(calls).toEqual([`schedule:${timer.id}`, `cancel:${timer.id}`]);
  });
  it('arbeitet nach einem Fehler weiter', async () => {
    const { calls, plugin } = fakePlugin(true);
    const b = androidBackend(plugin, () => undefined);
    b.schedule(timer);
    b.cancel(timer.id);
    await wait();
    expect(calls).toHaveLength(2);
  });
  it('überlässt der Web-App den Ton nur, wenn Benachrichtigungen gesperrt sind', () => {
    let s: AlarmStatus | undefined;
    const b = androidBackend(fakePlugin().plugin, () => s);
    expect(b.rings?.()).toBe(true);
    s = { notifications: false, exact: true, fullScreen: true };
    expect(b.rings?.()).toBe(false);
  });
});

describe('Fehler der Google-Anmeldung', () => {
  it('behandelt Abbruch still und erklärt fehlende Einrichtung', () => {
    expect(nativeAuthError({ code: 'CANCELLED' })).toBeInstanceOf(AuthCancelled);
    expect(nativeAuthError({ code: 'NOT_CONFIGURED' }).message).toContain('Android-Client');
    expect(nativeAuthError({ code: 'ERROR', message: '8: intern' }).message).toContain('8: intern');
  });
});
