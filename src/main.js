import './styles/main.css';
import { Game } from './core/Game.js';

const game = new Game();
game.init().catch((err) => {
  console.error('Failed to initialize Maha Marathan Tharagaya:', err);
  const status = document.getElementById('loading-status');
  if (status) {
    status.textContent = 'Error loading game assets. Please refresh the page.';
  }
});

// Expose harmless debug handle for QA inspection
window.__MAHA_MARATHAN__ = game;
