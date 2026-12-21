import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './components/App';
import { initTimers } from './lib/timerStore';
import { initRecipes } from './data/recipes';
import { installAudioUnlock } from './lib/alarm';
import { initTheme } from './lib/theme';
import { initShortcutSettings } from './lib/shortcut';
import { initProgress } from './lib/progress';
import { initRoomTemp } from './lib/roomTemp';
import './styles.css';

initTheme();
initShortcutSettings();
initRecipes();
initProgress();
initRoomTemp();
initTimers();
installAudioUnlock();
registerSW({ immediate: true });

render(<App />, document.getElementById('app')!);
