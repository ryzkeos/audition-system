import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import '@fontsource/dancing-script/latin-400.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/satisfy/latin-400.css';
import '@fontsource/courgette/latin-400.css';
import '@fontsource/kaushan-script/latin-400.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/admin.css';
import './styles/user.css';
import './styles/landing.css';
import './styles/wall.css';

const root = document.getElementById('root');
if (!root) throw new Error('root element not found');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
