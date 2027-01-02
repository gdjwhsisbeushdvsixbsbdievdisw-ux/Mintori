import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/pages.css';
import './styles/overlays.css';
import './styles/utilities.css';

import { MintoriApp } from './app/MintoriApp';
import { mountMusicPlayer } from './components/MusicPlayer';
import { initPwa } from './services/pwaService';

initPwa();
mountMusicPlayer();

const mountNode = document.getElementById('app') ?? document.getElementById('root');
if (mountNode) {
  const app = new MintoriApp(mountNode);
  app.mount();
}


