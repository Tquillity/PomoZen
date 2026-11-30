import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { Modal } from '../Modal';

const flushFocusTimer = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const Harness = ({ tick, onClose }: { tick: number; onClose: () => void }) => (
  <Modal isOpen onClose={() => onClose()} title={`Settings ${tick}`}>
    <input aria-label="first" />
    <input aria-label="second" />
  </Modal>
);

describe('Modal', () => {
  it('does not steal focus back when the parent re-renders with a new onClose', async () => {
    const onClose = vi.fn();
    const { rerender } = render(<Harness tick={0} onClose={onClose} />);
    await flushFocusTimer();

    // Initial focus goes to the first focusable element (the close button).
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));

    const second = screen.getByLabelText('second');
    second.focus();
    expect(document.activeElement).toBe(second);

    // Simulate the parent re-rendering (e.g. on a timer tick) with a fresh
    // inline onClose arrow.
    rerender(<Harness tick={1} onClose={onClose} />);
    rerender(<Harness tick={2} onClose={onClose} />);
    await flushFocusTimer();

    expect(document.activeElement).toBe(second);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('calls the latest onClose on Escape', async () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(<Harness tick={0} onClose={first} />);
    rerender(<Harness tick={1} onClose={latest} />);
    await flushFocusTimer();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
