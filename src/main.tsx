import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { auth, googleProvider } from './lib/firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LanguageProvider } from './utils/LanguageContext.tsx';
import { CurrencyProvider } from './utils/CurrencyContext.tsx';
import { ThemeProvider } from './utils/ThemeContext.tsx';
import { init120FpsEngine } from './utils/fpsOptimizer.ts';
import './index.css';

// Enforce clean daylight Light Mode default across all portals unless explicitly toggled by user
if (typeof window !== 'undefined') {
  try {
    const isExplicitDark = localStorage.getItem('nviel_user_explicit_dark') === 'true';
    if (!isExplicitDark) {
      localStorage.setItem('nviel_theme_mode', 'light');
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
    }
  } catch (e) {}
}

// Suppress benign cross-origin iframe security errors, benign Vite HMR notices, and Firestore offline retry notices in sandboxed environments (e.g. AI Studio)
if (typeof window !== 'undefined') {
  const isBenignMessage = (msg: string) => {
    return (
      msg &&
      (msg.includes('$$typeof') ||
        msg.includes('Blocked a frame with origin') ||
        msg.includes('cross-origin frame') ||
        msg.includes('SecurityError') ||
        msg.includes('failed to connect to websocket') ||
        msg.includes('[vite]') ||
        msg.includes('Could not reach Cloud Firestore backend') ||
        msg.includes('The operation could not be completed') ||
        msg.includes('operate in offline mode') ||
        msg.includes('code=unavailable') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('resource-exhausted') ||
        msg.includes('Quota limit exceeded') ||
        msg.includes('Free daily write units'))
    );
  };

  const originalConsoleError = console.error;
  console.error = (...args: any[]) => {
    const combined = args
      .map((a) => (typeof a === 'object' && a !== null ? (a.message || a.stack || JSON.stringify(a)) : String(a)))
      .join(' ');
    if (isBenignMessage(combined)) {
      console.warn('Filtered benign development notice:', ...args);
      return;
    }
    originalConsoleError.apply(console, args);
  };

  const handleBenignError = (msg: string, event?: Event) => {
    if (isBenignMessage(msg)) {
      console.warn('Filtered benign development iframe environment notice:', msg);
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      return true;
    }
    return false;
  };

  window.addEventListener('error', (event) => {
    const errorMsg = event.message || (event.error && event.error.message) || '';
    if (handleBenignError(errorMsg, event)) {
      return true;
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reasonMsg = (event.reason && (event.reason.message || String(event.reason))) || '';
    handleBenignError(reasonMsg, event);
  });

  // --- LIGHTWEIGHT OVERFLOW CHECK (Dev-Only QA Mechanism on Resize) ---
  if (process.env.NODE_ENV !== 'production') {
    let resizeTimer: any;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const docWidth = document.documentElement.scrollWidth;
        const winWidth = window.innerWidth;
        if (docWidth > winWidth + 5) {
          console.debug(`[Responsive QA] Horizontal Document width: ${docWidth}px, Window width: ${winWidth}px.`);
        }
      }, 500);
    });
  }
}


// Handle Google Auth Popup in a top-level window
const isAuthPopup = typeof window !== 'undefined' && window.location.search.includes('auth_popup=google');
if (isAuthPopup) {
  document.body.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100vh;font-family:sans-serif;background:#042f2e;color:#fff;">Authenticating securely...</div>';
  signInWithPopup(auth, googleProvider).then((result) => {
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.idToken && window.opener) {
      window.opener.postMessage({ type: 'NVIEL_GOOGLE_AUTH_SUCCESS', idToken: credential.idToken }, window.location.origin);
      window.close();
    } else {
      if (window.opener) window.opener.postMessage({ type: 'NVIEL_GOOGLE_AUTH_ERROR', error: 'No ID token found' }, window.location.origin);
      window.close();
    }
  }).catch((err) => {
    if (window.opener) window.opener.postMessage({ type: 'NVIEL_GOOGLE_AUTH_ERROR', error: err.message }, window.location.origin);
    window.close();
  });
}

// Initialize 120fps display refresh rate engine on boot
init120FpsEngine();

// Register Service Worker for PWA offline caching & instant OTA updates
if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.debug('ServiceWorker registration skipped/failed:', err);
    });
  });
}

if (!isAuthPopup) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <ThemeProvider>
          <LanguageProvider>
            <CurrencyProvider>
              <App />
            </CurrencyProvider>
          </LanguageProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}


