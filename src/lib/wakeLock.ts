/**
 * Hält den Bildschirm an, solange der Kochmodus offen ist (Screen Wake Lock API).
 * Der Browser gibt die Sperre frei, wenn die App in den Hintergrund geht; beim Zurückkehren
 * wird sie neu angefordert.
 */
import { createStore } from './store';
import { Device, isAndroidApp } from './native';

export type WakeState = 'aus' | 'an' | 'nicht-unterstuetzt' | 'fehler';
export const wakeState = createStore<WakeState>('aus');

let sentinel: WakeLockSentinel | null = null;
let wanted = false;

export function wakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

async function acquire() {
  if (!wanted || document.visibilityState !== 'visible') return;
  if (!wakeLockSupported()) return wakeState.set('nicht-unterstuetzt');
  try {
    sentinel = await navigator.wakeLock.request('screen');
    wakeState.set('an');
    sentinel.addEventListener('release', () => {
      sentinel = null;
      if (wanted) wakeState.set('aus');
    });
  } catch {
    wakeState.set('fehler');
  }
}

const onVisibility = () => {
  if (document.visibilityState === 'visible' && wanted && !sentinel) void acquire();
};

export function keepScreenOn() {
  if (wanted) return;
  wanted = true;
  if (isAndroidApp) {
    void Device.keepAwake({ on: true }).then(() => wanted && wakeState.set('an'), () => wakeState.set('fehler'));
    return;
  }
  document.addEventListener('visibilitychange', onVisibility);
  void acquire();
}

export function releaseScreen() {
  wanted = false;
  if (isAndroidApp) void Device.keepAwake({ on: false });
  document.removeEventListener('visibilitychange', onVisibility);
  void sentinel?.release();
  sentinel = null;
  wakeState.set('aus');
}
