import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { installSfxUnlock } from './audio/sfxEngine';
import { systemLog } from './utils/systemLog';
import './index.css';

installSfxUnlock();
systemLog.installGlobalErrorCapture();
systemLog.info('app', 'Desk Arcade initialized');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

