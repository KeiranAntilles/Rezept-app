import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class Lock extends EventTarget {
  released = false;
  async release() {
    if (this.released) return;
    this.released = true;
    await Promise.resolve();
    this.dispatchEvent(new Event('release'));
  }
}

const flush = () => new Promise((r) => setTimeout(r));
let locks: Lock[];
let request: ReturnType<typeof vi.fn>;
let doc: EventTarget & { visibilityState: string };
let wl: typeof import('./wakeLock');

beforeEach(async () => {
  vi.resetModules();
  locks = [];
  request = vi.fn(async () => {
    const l = new Lock();
    locks.push(l);
    return l;
  });
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('navigator', { wakeLock: { request } });
  wl = await import('./wakeLock');
});
afterEach(() => vi.unstubAllGlobals());

const active = () => locks.filter((l) => !l.released).length;

describe('Bildschirm anlassen', () => {
  it('bleibt beim Wechsel zwischen Rezept und Kochmodus an', async () => {
    wl.keepScreenOn();
    await flush();
    wl.releaseScreen();
    wl.keepScreenOn();
    await flush();
    expect(active()).toBe(1);
    expect(wl.wakeState.get()).toBe('an');
    wl.releaseScreen();
    await flush();
    expect(active()).toBe(0);
  });

  it('bleibt an, bis die letzte Spalte geschlossen ist', async () => {
    wl.keepScreenOn();
    wl.keepScreenOn();
    await flush();
    wl.releaseScreen();
    expect(active()).toBe(1);
    wl.releaseScreen();
    expect(active()).toBe(0);
  });

  it('gibt frei, wenn das Rezept schon vor der Zusage geschlossen wurde', async () => {
    wl.keepScreenOn();
    wl.releaseScreen();
    await flush();
    expect(active()).toBe(0);
    expect(wl.wakeState.get()).toBe('aus');
  });

  it('fordert nach der Rückkehr aus einer anderen App neu an', async () => {
    wl.keepScreenOn();
    await flush();
    doc.visibilityState = 'hidden';
    await locks[0].release();
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(active()).toBe(1);
  });

  it('versucht es nach einer Ablehnung beim nächsten Tippen erneut', async () => {
    request.mockRejectedValueOnce(new Error('NotAllowedError'));
    wl.keepScreenOn();
    await flush();
    expect(wl.wakeState.get()).toBe('fehler');
    doc.dispatchEvent(new Event('touchend'));
    await flush();
    expect(wl.wakeState.get()).toBe('an');
  });
});
