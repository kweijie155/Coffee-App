import '@fontsource/barlow-semi-condensed/latin-600.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { keepStorage } from './app/device';
import { settleAfterKeyboard } from './app/scroll';
import { actWhenPressed } from './ui/acts';
import { smoothFolds } from './ui/folds';
import { stillLife } from './ui/life';
import { openWhenThere } from './ui/opening';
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
import './acts.css';

keepStorage();
settleAfterKeyboard();
smoothFolds();
actWhenPressed();
stillLife();

const root = document.getElementById('root')!;
openWhenThere(root);
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
