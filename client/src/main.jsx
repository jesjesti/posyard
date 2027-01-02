import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeModeProvider } from './context/ThemeModeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { CashCheckProvider } from './context/CashCheckContext';
import { PrinterProvider } from './context/PrinterContext';
import { AppSettingsProvider } from './context/AppSettingsContext';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeModeProvider>
      <ToastProvider>
        <AppSettingsProvider>
          <AuthProvider>
            <CashCheckProvider>
              <PrinterProvider>
                <BrowserRouter>
                  <App />
                </BrowserRouter>
              </PrinterProvider>
            </CashCheckProvider>
          </AuthProvider>
        </AppSettingsProvider>
      </ToastProvider>
    </ThemeModeProvider>
  </React.StrictMode>
);
