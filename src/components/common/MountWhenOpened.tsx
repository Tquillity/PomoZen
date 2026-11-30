import { useState } from 'react';
import type { ReactNode } from 'react';

interface MountWhenOpenedProps {
  /** Mount the children the first time this becomes true; keep them mounted afterwards. */
  when: boolean;
  children: ReactNode;
}

/**
 * Defers mounting a lazily imported modal until it is first opened, so its
 * chunk is not downloaded and parsed during the initial page load. Once
 * mounted it stays mounted, so the modal's own open/close handling (focus
 * restore, animations) keeps working as before.
 */
export const MountWhenOpened = ({ when, children }: MountWhenOpenedProps) => {
  const [hasOpened, setHasOpened] = useState(when);
  if (when && !hasOpened) setHasOpened(true);
  return hasOpened ? <>{children}</> : null;
};
