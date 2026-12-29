import '@fontsource/barlow-semi-condensed/latin-600.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { keepStorage } from './app/device';
import { settleAfterKeyboard } from './app/scroll';
import { smoothFolds } from './ui/folds';
import './styles.css';
import './pictures.css';
import './beans.css';
import './photo.css';
import './recipes.css';
import './claude.css';
import './upkeep.css';
import './month.css';
import './places.css';
import './motion.css';

keepStorage();
settleAfterKeyboard();
smoothFolds();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
