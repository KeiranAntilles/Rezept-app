/**
 * Alarm bei Timer-Ende: Ton (Web Audio), Vibration und Systembenachrichtigung.
 * Grenzen: siehe README, Abschnitt „Was Timer im Hintergrund können“.
 */

let ctx: AudioContext | null = null;

/** Browser erlauben Ton erst nach einer Nutzeraktion. Beim ersten Tippen wird der Audio-Kontext freigeschaltet. */
export function installAudioUnlock(): void {
  const unlock = () => {
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx ??= new AC();
      if (ctx.state === 'suspended') void ctx.resume();
      // stiller Ton, damit iOS den Kontext wirklich freigibt
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.01);
    } catch {
      /* ignorieren */
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
}

function beepOnce(): void {
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const t0 = ctx.currentTime;
  // drei kurze, gut hörbare Töne
  [0, 0.25, 0.5].forEach((offset, i) => {
    const o = ctx!.createOscillator();
    const g = ctx!.createGain();
    o.type = 'square';
    o.frequency.value = i === 2 ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t0 + offset);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + offset + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.2);
    o.connect(g).connect(ctx!.destination);
    o.start(t0 + offset);
    o.stop(t0 + offset + 0.22);
  });
}

let ringInterval: number | null = null;
let ringStarted = 0;
const RING_MAX_MS = 3 * 60 * 1000;

/** Klingelt wiederholt, bis stopRinging() aufgerufen wird (höchstens 3 Minuten). */
export function startRinging(): void {
  if (ringInterval !== null) return;
  ringStarted = Date.now();
  const tick = () => {
    if (Date.now() - ringStarted > RING_MAX_MS) return stopRinging();
    beepOnce();
    if ('vibrate' in navigator) navigator.vibrate([400, 150, 400, 150, 700]);
  };
  tick();
  ringInterval = window.setInterval(tick, 2000);
}

export function stopRinging(): void {
  if (ringInterval === null) return;
  window.clearInterval(ringInterval);
  ringInterval = null;
  if ('vibrate' in navigator) navigator.vibrate(0);
}

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  return notificationsSupported() ? Notification.permission : 'unsupported';
}

/** Muss aus einer Nutzeraktion heraus aufgerufen werden (z. B. beim ersten „Timer starten“). */
export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showTimerNotification(id: string, title: string, body: string): Promise<void> {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    tag: `timer-${id}`,
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 150, 400, 150, 700],
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: { timerId: id },
  };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options);
  } catch {
    /* manche Browser werfen ohne aktiven Service Worker */
  }
}

export async function closeTimerNotification(id: string): Promise<void> {
  if (!notificationsSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const list = (await reg?.getNotifications({ tag: `timer-${id}` })) ?? [];
    list.forEach((n) => n.close());
  } catch {
    /* ignorieren */
  }
}
