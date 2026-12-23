/** Android-App: Links, die über das Teilen-Menü einer anderen App kommen */
import { createStore } from './store';
import { Device, isAndroidApp } from './native';
import { href } from './router';

/** Geteilter Text, bis die Import-Seite ihn übernimmt */
export const sharedText = createStore('');

export function initSharedLink() {
  if (!isAndroidApp) return;
  const take = async () => {
    const { text } = await Device.takeShared();
    if (!text) return;
    sharedText.set(text);
    location.hash = href.import();
  };
  const run = () => void take().catch(() => undefined);
  void Device.addListener('shared', run).catch(() => undefined);
  run();
}
