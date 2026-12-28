import '@fontsource/cinzel/latin-600.css';
import '@fontsource/literata/latin-400.css';
import '@fontsource/literata/latin-400-italic.css';
import '@fontsource/literata/latin-600.css';
import '@fontsource/literata/latin-700.css';
import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './style.css';

registerSW({ immediate: true });
render(<App />, document.getElementById('app')!);
