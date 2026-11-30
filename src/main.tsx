import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { initWebVitals } from './utils/performance'
import { isMiniWindow, isTauriRuntime } from './utils/platform'

// Desktop app only (the `MODE` check removes this from the web bundle).
const MiniTimer = import.meta.env.MODE === 'desktop' && isMiniWindow()
  ? lazy(() => import('./components/desktop/MiniTimer'))
  : null

initWebVitals()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {MiniTimer ? <Suspense fallback={null}><MiniTimer /></Suspense> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)

if (import.meta.env.MODE === 'desktop' && isTauriRuntime() && !MiniTimer) {
  void import('./services/desktop.service').then((m) => m.initDesktop())
}
