/**
 * Brücke zur Android-App (Capacitor). Im Browser ist isAndroidApp false und nichts hiervon wird benutzt.
 * Gegenstücke: android/app/src/main/java/io/github/keiranantilles/rezepte/*Plugin.java
 */
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle, type PluginListenerHandle } from '@capacitor/core';

export const isAndroidApp = Capacitor.getPlatform() === 'android';

export interface AlarmEntry {
  id: string;
  title: string;
  body: string;
  /** Endzeit, ms seit 1970 */
  at: number;
}

export interface AlarmStatus {
  notifications: boolean;
  /** Pünktliche Alarme erlaubt */
  exact: boolean;
  /** Alarmbild auf dem Sperrbildschirm erlaubt */
  fullScreen: boolean;
}

export interface TimerAlarmPlugin {
  schedule(e: AlarmEntry): Promise<void>;
  sync(o: { timers: AlarmEntry[] }): Promise<void>;
  cancel(o: { id: string }): Promise<void>;
  takeDismissed(): Promise<{ timers: { id: string; at: number }[] }>;
  status(): Promise<AlarmStatus>;
  askNotifications(): Promise<AlarmStatus>;
  openSettings(o: { what: 'notifications' | 'fullScreen' }): Promise<void>;
  addListener(event: 'dismissed' | 'resume', fn: () => void): Promise<PluginListenerHandle>;
}

export const TimerAlarm = registerPlugin<TimerAlarmPlugin>('TimerAlarm');

export const GoogleAuth = registerPlugin<{
  authorize(o: { scope: string; interactive: boolean; email?: string }): Promise<{ token: string }>;
  clear(o: { token: string }): Promise<void>;
  revoke(o: { email?: string; scope: string }): Promise<void>;
}>('GoogleAuth');

export const Device = registerPlugin<{
  keepAwake(o: { on: boolean }): Promise<void>;
  shareFile(o: { name: string; text: string; mime: string; open?: boolean }): Promise<void>;
  /** Aus einer anderen App geteilter Text (nur einmal) */
  takeShared(): Promise<{ text?: string }>;
  addListener(event: 'shared', fn: () => void): Promise<PluginListenerHandle>;
}>('Device');

/** Symbole in Status- und Navigationsleiste passend zum Farbschema der App */
export function setSystemBars(t: 'auto' | 'dunkel' | 'hell') {
  if (!isAndroidApp) return;
  const style = t === 'auto' ? SystemBarsStyle.Default : t === 'dunkel' ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  void SystemBars.setStyle({ style }).catch(() => undefined);
}
