import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeModeProvider } from './context/ThemeModeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { CashCheckProvider } from './context/CashCheckContext';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeModeProvider>
      <ToastProvider>
        <AuthProvider>
          <CashCheckProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </CashCheckProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeModeProvider>
  </React.StrictMode>
);
