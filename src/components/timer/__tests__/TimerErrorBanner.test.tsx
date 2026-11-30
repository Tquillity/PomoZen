import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimerErrorBanner } from '../TimerErrorBanner';
import { useTimeStore, WORKER_ERROR_MESSAGE } from '../../../store/useTimeStore';

describe('TimerErrorBanner', () => {
  beforeEach(() => {
    useTimeStore.setState({ workerError: null });
  });

  it('renders nothing without an error', () => {
    const { container } = render(<TimerErrorBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows an alert with a Retry action', () => {
    const retryWorker = vi.fn().mockResolvedValue(undefined);
    useTimeStore.setState({ workerError: WORKER_ERROR_MESSAGE, retryWorker });

    render(<TimerErrorBanner />);

    expect(screen.getByRole('alert')).toHaveTextContent(WORKER_ERROR_MESSAGE);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retryWorker).toHaveBeenCalled();
  });
});
