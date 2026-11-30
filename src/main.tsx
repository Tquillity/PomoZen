import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { initWebVitals } from './utils/performance'
import { isMiniWindow, isTauriRuntime } from './utils/platform'
import { pruneCorruptBackups } from './utils/persistence'

// Desktop app only (the `MODE` check removes this from the web bundle).
const MiniTimer = import.meta.env.MODE === 'desktop' && isMiniWindow()
  ? lazy(() => import('./components/desktop/MiniTimer'))
  : null

/** Longest wait for the disk copy before the app starts from localStorage alone. */
const DESKTOP_DATA_TIMEOUT_MS = 3000

initWebVitals()
// Keep at most a few `<key>.corrupt-<ts>` copies per store.
pruneCorruptBackups()

const mount = () => {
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
}

if (import.meta.env.MODE === 'desktop' && isTauriRuntime() && !MiniTimer) {
  // Restore data from the durable disk copy (wiped WebView profile) and start
  // mirroring before the first render.
  let mounted = false
  const mountOnce = () => {
    if (mounted) return
    mounted = true
    mount()
  }
  const timeout = window.setTimeout(mountOnce, DESKTOP_DATA_TIMEOUT_MS)
  void import('./services/desktopDataStore')
    .then((m) => m.bootDesktopData())
    .catch(() => undefined)
    .finally(() => {
      window.clearTimeout(timeout)
      mountOnce()
    })
} else {
  mount()
}
