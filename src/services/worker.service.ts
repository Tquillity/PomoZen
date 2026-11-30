/**
 * @fileoverview Web Worker service for timer management.
 *
 * Provides singleton access to the timer worker with proper lifecycle management.
 * Uses Comlink for type-safe communication between main thread and worker.
 *
 * When the worker crashes, the singleton is cleared (so the next `getWorker()`
 * creates a fresh worker) and every listener registered with `onWorkerError`
 * is notified so the store can recover or show an error state.
 *
 * @module worker.service
 */

import * as Comlink from 'comlink';
import type { TimerWorkerAPI } from '../types/worker-types';

export type TimerWorkerRemote = Comlink.Remote<TimerWorkerAPI>;
type WorkerErrorListener = (error: unknown) => void;

let workerInstance: TimerWorkerRemote | null = null;
let underlyingWorker: Worker | null = null;
const errorListeners = new Set<WorkerErrorListener>();

/**
 * Subscribe to worker crashes. Returns an unsubscribe function.
 */
export const onWorkerError = (listener: WorkerErrorListener) => {
  errorListeners.add(listener);
  return () => {
    errorListeners.delete(listener);
  };
};

/**
 * Get or create the timer worker instance.
 *
 * Returns a singleton worker instance wrapped with Comlink for type-safe communication.
 * The worker is created lazily on first access.
 *
 * @returns {Comlink.Remote<TimerWorkerAPI>} Worker API proxy
 */
export const getWorker = (): TimerWorkerRemote => {
  if (!workerInstance) {
    const worker = new Worker(new URL('../workers/timer.worker.ts', import.meta.url), {
      type: 'module',
    });

    underlyingWorker = worker;

    const handleCrash = (error: unknown) => {
      // Ignore late errors from a worker that was already replaced.
      if (underlyingWorker !== worker) return;
      terminateWorker();
      errorListeners.forEach((listener) => listener(error));
    };

    worker.addEventListener('error', handleCrash);
    worker.addEventListener('messageerror', handleCrash);

    workerInstance = Comlink.wrap<TimerWorkerAPI>(worker);
  }
  return workerInstance;
};

/**
 * Terminate the worker and clean up resources.
 *
 * Should be called when the application is shutting down or when
 * the worker needs to be recreated.
 */
export const terminateWorker = () => {
  if (underlyingWorker) {
    underlyingWorker.terminate();
    underlyingWorker = null;
  }
  workerInstance = null;
};
