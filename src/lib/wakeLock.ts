/**
 * Hält den Bildschirm an, solange ein Rezept oder der Kochmodus offen ist (Screen Wake Lock API).
 * Der Browser gibt die Sperre frei, wenn die App in den Hintergrund geht; beim Zurückkehren
 * wird sie neu angefordert.
 */
import { useEffect } from 'preact/hooks';
import { createStore } from './store';
import { Device, isAndroidApp } from './native';

export type WakeState = 'aus' | 'an' | 'nicht-unterstuetzt' | 'fehler';
export const wakeState = createStore<WakeState>('aus');

let sentinel: WakeLockSentinel | null = null;
let wanted = false;
let pending = false;
/** Offene Rezepte und Kochmodus-Ansichten (nebeneinander können es mehrere sein) */
let holders = 0;

export function wakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

async function acquire() {
  if (!wanted || sentinel || pending || document.visibilityState !== 'visible') return;
  if (!wakeLockSupported()) return wakeState.set('nicht-unterstuetzt');
  pending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    // inzwischen wurde das Rezept geschlossen
    if (!wanted) return void lock.release();
    sentinel = lock;
    wakeState.set('an');
    lock.addEventListener('release', () => {
      // beim Wechsel der Ansicht kann schon eine neue Sperre bestehen
      if (sentinel !== lock) return;
      sentinel = null;
      wakeState.set('aus');
    });
  } catch {
    if (wanted) wakeState.set('fehler');
  } finally {
    pending = false;
  }
}

const retry = () => void acquire();
/** Safari erlaubt die Sperre erst nach einer Berührung, deshalb auch beim Tippen neu versuchen. */
const RETRY_EVENTS = ['visibilitychange', 'touchend', 'click'];

export function keepScreenOn() {
  holders++;
  if (wanted) return;
  wanted = true;
  if (isAndroidApp) {
    void Device.keepAwake({ on: true }).then(() => wanted && wakeState.set('an'), () => wakeState.set('fehler'));
    return;
  }
  RETRY_EVENTS.forEach((e) => document.addEventListener(e, retry));
  void acquire();
}

export function releaseScreen() {
  holders = Math.max(0, holders - 1);
  if (holders > 0) return;
  wanted = false;
  if (isAndroidApp) void Device.keepAwake({ on: false });
  RETRY_EVENTS.forEach((e) => document.removeEventListener(e, retry));
  const lock = sentinel;
  sentinel = null;
  void lock?.release();
  wakeState.set('aus');
}

/** Bildschirm anlassen, solange die Ansicht offen ist. */
export function useScreenOn() {
  useEffect(() => {
    keepScreenOn();
    return releaseScreen;
  }, []);
}
