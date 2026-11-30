import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as Comlink from 'comlink';

// Mock Comlink
vi.mock('comlink', () => ({
  wrap: vi.fn(() => ({
    start: vi.fn(),
    pause: vi.fn(),
    reset: vi.fn()
  }))
}));

// Mock Worker
const createMockWorker = () => ({
  onerror: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  terminate: vi.fn(),
  postMessage: vi.fn()
});

const setWorkerMock = () => {
  const calls: unknown[][] = [];
  let nextInstance: unknown | null = null;

  class WorkerCtor {
    // Accept any args to match browser Worker constructor signature
    constructor(...args: unknown[]) {
      calls.push(args);
      return (nextInstance ?? createMockWorker()) as object;
    }
  }

  Object.defineProperty(globalThis, 'Worker', {
    value: WorkerCtor,
    writable: true,
    configurable: true,
  });

  return {
    calls,
    setNextInstance: (inst: unknown | null) => {
      nextInstance = inst;
    },
  };
};

describe('worker.service', () => {
  let workerCalls: unknown[][];
  let setNextWorkerInstance: (inst: unknown | null) => void;
  let getWorker: () => unknown;
  let terminateWorker: () => void;
  let onWorkerError: (listener: (error: unknown) => void) => () => void;

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();

    // Ensure Worker is constructible before importing module under test
    const mock = setWorkerMock();
    workerCalls = mock.calls;
    setNextWorkerInstance = mock.setNextInstance;

    // Import module fresh each test (ensures singleton state reset)
    const mod = await import('../services/worker.service');
    getWorker = mod.getWorker;
    terminateWorker = mod.terminateWorker;
    onWorkerError = mod.onWorkerError;
  });

  describe('getWorker', () => {
    it('should create a worker instance', () => {
      const worker = getWorker();
      
      expect(worker).toBeDefined();
      expect(workerCalls.length).toBe(1);
      expect(Comlink.wrap).toHaveBeenCalled();
    });

    it('should return the same instance on subsequent calls', () => {
      const worker1 = getWorker();
      const worker2 = getWorker();
      
      expect(worker1).toBe(worker2);
      expect(workerCalls.length).toBe(1);
    });

    it('should set up error handlers', () => {
      const mockWorker = createMockWorker();
      setNextWorkerInstance(mockWorker as unknown as Worker);
      
      getWorker();
      
      expect(mockWorker.addEventListener).toHaveBeenCalledWith('error', expect.any(Function));
    });
  });

  describe('terminateWorker', () => {
    it('should terminate the underlying worker', () => {
      const mockWorker = createMockWorker();
      setNextWorkerInstance(mockWorker as unknown as Worker);
      
      getWorker();
      terminateWorker();
      
      expect(mockWorker.terminate).toHaveBeenCalled();
    });

    it('should reset worker instance', () => {
      const mockWorker = createMockWorker();
      setNextWorkerInstance(mockWorker as unknown as Worker);
      
      getWorker();
      terminateWorker();
      
      // Next call should create a new worker
      getWorker();
      
      expect(workerCalls.length).toBe(2);
    });
  });

  describe('crash handling', () => {
    const crash = (mockWorker: ReturnType<typeof createMockWorker>) => {
      const handler = mockWorker.addEventListener.mock.calls.find(([type]) => type === 'error')?.[1] as
        | ((event: unknown) => void)
        | undefined;
      handler?.({ message: 'boom' });
    };

    it('terminates the dead worker, notifies listeners and recreates on next access', () => {
      const mockWorker = createMockWorker();
      setNextWorkerInstance(mockWorker);
      const listener = vi.fn();
      onWorkerError(listener);

      getWorker();
      crash(mockWorker);

      expect(mockWorker.terminate).toHaveBeenCalled();
      expect(listener).toHaveBeenCalledWith({ message: 'boom' });

      setNextWorkerInstance(null);
      getWorker();
      expect(workerCalls.length).toBe(2);
    });

    it('ignores late errors from a worker that was already replaced', () => {
      const oldWorker = createMockWorker();
      setNextWorkerInstance(oldWorker);
      const listener = vi.fn();
      onWorkerError(listener);

      getWorker();
      terminateWorker();
      setNextWorkerInstance(null);
      getWorker();
      crash(oldWorker);

      expect(listener).not.toHaveBeenCalled();
    });

    it('stops notifying after unsubscribe', () => {
      const mockWorker = createMockWorker();
      setNextWorkerInstance(mockWorker);
      const listener = vi.fn();
      const unsubscribe = onWorkerError(listener);
      unsubscribe();

      getWorker();
      crash(mockWorker);

      expect(listener).not.toHaveBeenCalled();
    });
  });
});
