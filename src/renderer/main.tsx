import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { createMobileApi } from '../mobile/mobileApi';
import './index.css';

if (typeof window !== 'undefined' && !window.api) {
  window.api = createMobileApi();
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

