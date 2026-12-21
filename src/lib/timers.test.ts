import { describe, expect, it } from 'vitest';
import * as T from './timers';

const args = (over: Partial<T.StartArgs> = {}): T.StartArgs => ({
  recipeId: 'krapfen',
  recipeTitle: 'Krapfen',
  stepId: 's8',
  label: 'Erste Seite backen',
  durationSec: 270,
  ...over,
});

const t0 = 1_700_000_000_000;

describe('Timer starten und Restzeit', () => {
  it('speichert die Endzeit statt herunterzuzählen', () => {
    const [t] = T.startTimer([], args(), t0);
    expect(t.endsAt).toBe(t0 + 270_000);
    expect(T.remainingMs(t, t0 + 70_000)).toBe(200_000);
    expect(T.remainingMs(t, t0 + 999_000)).toBe(0);
  });
  it('erlaubt mehrere gleichzeitige Timer, auch für denselben Schritt', () => {
    let l = T.startTimer([], args(), t0);
    l = T.startTimer(l, args(), t0 + 1000);
    l = T.startTimer(l, args({ stepId: 's9', durationSec: 240 }), t0 + 2000);
    expect(l).toHaveLength(3);
    expect(new Set(l.map((t) => t.id)).size).toBe(3);
  });
  it('kann einen Timer beliebig oft neu starten', () => {
    let l = T.startTimer([], args(), t0);
    const id = l[0].id;
    l = T.markFired(l, [id], t0 + 270_000);
    l = T.restartTimer(l, id, t0 + 300_000);
    expect(l[0].endsAt).toBe(t0 + 570_000);
    expect(l[0].firedAt).toBeNull();
    l = T.restartTimer(l, id, t0 + 600_000);
    expect(l[0].endsAt).toBe(t0 + 870_000);
  });
  it('+1 Minute verlängert ab Endzeit oder ab jetzt, wenn schon abgelaufen', () => {
    let l = T.startTimer([], args(), t0);
    const id = l[0].id;
    l = T.addTime(l, id, 60, t0 + 10_000);
    expect(l[0].endsAt).toBe(t0 + 330_000);
    l = T.addTime(l, id, 60, t0 + 400_000);
    expect(l[0].endsAt).toBe(t0 + 460_000);
  });
});

describe('Alarm-Zustand', () => {
  it('meldet abgelaufene Timer genau einmal', () => {
    let l = T.startTimer([], args({ durationSec: 10 }), t0);
    expect(T.dueTimers(l, t0 + 9_999)).toHaveLength(0);
    const due = T.dueTimers(l, t0 + 10_000);
    expect(due).toHaveLength(1);
    l = T.markFired(l, due.map((d) => d.id), t0 + 10_000);
    expect(T.dueTimers(l, t0 + 20_000)).toHaveLength(0);
    expect(T.ringingTimers(l, t0 + 20_000)).toHaveLength(1);
  });
  it('Bestätigen entfernt den Timer und beendet das Klingeln', () => {
    let l = T.startTimer([], args({ durationSec: 10 }), t0);
    l = T.markFired(l, [l[0].id], t0 + 10_000);
    l = T.acknowledge(l, l[0].id);
    expect(T.ringingTimers(l, t0 + 20_000)).toHaveLength(0);
  });
});

describe('Wiederherstellung nach Neuladen', () => {
  it('stellt laufende Timer mit korrekter Restzeit wieder her', () => {
    const l = T.startTimer([], args({ durationSec: 3600 }), t0);
    const raw = T.serialize(l);
    const restored = T.deserialize(raw, t0 + 1_800_000);
    expect(restored).toHaveLength(1);
    expect(T.remainingMs(restored[0], t0 + 1_800_000)).toBe(1_800_000);
  });
  it('meldet Timer, die während der Abwesenheit abgelaufen sind, sofort', () => {
    const l = T.startTimer([], args({ durationSec: 60 }), t0);
    const restored = T.deserialize(T.serialize(l), t0 + 10 * 60_000);
    expect(T.dueTimers(restored, t0 + 10 * 60_000)).toHaveLength(1);
  });
  it('meldet bereits gemeldete Timer nicht erneut, klingelt aber weiter', () => {
    let l = T.startTimer([], args({ durationSec: 60 }), t0);
    l = T.markFired(l, [l[0].id], t0 + 60_000);
    const restored = T.deserialize(T.serialize(l), t0 + 120_000);
    expect(T.dueTimers(restored, t0 + 120_000)).toHaveLength(0);
    expect(T.ringingTimers(restored, t0 + 120_000)).toHaveLength(1);
  });
  it('verwirft sehr alte abgelaufene Timer', () => {
    const l = T.startTimer([], args({ durationSec: 60 }), t0);
    expect(T.deserialize(T.serialize(l), t0 + 60_000 + T.STALE_AFTER_MS + 1)).toHaveLength(0);
  });
  it('übersteht kaputte oder fremde Daten', () => {
    expect(T.deserialize(null, t0)).toEqual([]);
    expect(T.deserialize('kein json', t0)).toEqual([]);
    expect(T.deserialize('{"timers": 5}', t0)).toEqual([]);
    const mixed = JSON.stringify({ v: 1, timers: [{ id: 'x' }, ...T.startTimer([], args(), t0)] });
    expect(T.deserialize(mixed, t0)).toHaveLength(1);
  });
  it('lange Timer (Kühlschrankgare 12 Std.) überstehen Neuladen über Nacht', () => {
    const l = T.startTimer([], args({ durationSec: 12 * 3600, stepId: 's4' }), t0);
    const morning = t0 + 11 * 3600_000;
    const restored = T.deserialize(T.serialize(l), morning);
    expect(T.remainingMs(restored[0], morning)).toBe(3600_000);
  });
});

describe('Timer und Kochdurchgänge', () => {
  it('ordnet Timer ihrem Durchgang zu, alte Timer dem ersten', () => {
    expect(T.timerSession({ recipeId: 'k' })).toBe('k');
    expect(T.timerSession({ recipeId: 'k', sessionKey: 'k~2' })).toBe('k~2');
  });
  it('behält den Durchgang nach Neuladen', () => {
    const now = 1_800_000_000_000;
    const list = T.startTimer([], { recipeId: 'k', recipeTitle: 'K (2)', sessionKey: 'k~2', stepId: 's1', label: 'x', durationSec: 60 }, now);
    expect(T.deserialize(T.serialize(list), now)[0].sessionKey).toBe('k~2');
  });
});
