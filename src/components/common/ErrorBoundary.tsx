import { Component } from "react";
import type { ReactNode } from "react";
import { exportRawLocalStorage } from "../../services/storage.service";

interface Props { children: ReactNode }
interface State { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch() {
  }

  handleFactoryReset = () => {
    if (confirm("This will wipe all data and reset the app. Are you sure?")) {
      // Every store (settings, time, tasks, sessions, tags, layout, ...), so
      // a crash caused by any of them can't survive the reset. Corrupt-value
      // copies and the pre-import backup are kept for recovery.
      const keysToRemove: string[] = ['pomo-settings-storage', 'pomo-time-storage', 'pomo-tasks-storage'];
      try {
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = localStorage.key(i);
          if (key && /^pomo-[a-z0-9-]+-storage$/.test(key) && !keysToRemove.includes(key)) keysToRemove.push(key);
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
      } catch {
        // Best effort: ignore unsupported APIs / storage errors.
      }
      // desktop:start — also drop the disk copies, or they would be restored
      // on reload. The daily backups are kept. (Dead code on web.)
      if (import.meta.env.MODE === 'desktop' && '__TAURI_INTERNALS__' in window) {
        void import('../../services/desktopDataStore')
          .then((m) => m.removeFromDisk(keysToRemove))
          .catch(() => undefined)
          .finally(() => window.location.reload());
        return;
      }
      // desktop:end
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-(--danger-bg-strong) text-white p-6 text-center font-sans">
          <h1 className="text-3xl font-bold mb-4">Something went wrong.</h1>
          <p className="mb-8 opacity-80 max-w-md">
            The application encountered a critical error. This is often due to corrupted local data. Export your data first to keep a copy before resetting.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={exportRawLocalStorage}
            className="border border-white text-white px-6 py-3 rounded-lg font-bold hover:bg-white/10 transition-colors cursor-pointer"
          >
            Export my data
          </button>
          <button
            type="button"
            onClick={this.handleFactoryReset}
            className="bg-white text-red-900 px-6 py-3 rounded-lg font-bold hover:bg-gray-100 transition-colors cursor-pointer"
          >
            Factory Reset App
          </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
