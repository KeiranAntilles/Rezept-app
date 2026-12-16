import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './components/App';
import { initTimers } from './lib/timerStore';
import { initRecipes } from './data/recipes';
import { installAudioUnlock } from './lib/alarm';
import { initTheme } from './lib/theme';
import './styles.css';

initTheme();
initRecipes();
initTimers();
installAudioUnlock();
registerSW({ immediate: true });

render(<App />, document.getElementById('app')!);
