import { useEffect, useState } from 'react';

/**
 * Wall-clock time that updates at each minute boundary, for display-only
 * estimates. (The timer itself never depends on this.)
 */
export const useMinuteClock = (): number => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timeoutId: number;
    const schedule = () => {
      const msToNextMinute = 60_000 - (Date.now() % 60_000) + 50;
      timeoutId = window.setTimeout(() => {
        setNow(Date.now());
        schedule();
      }, msToNextMinute);
    };
    schedule();
    return () => window.clearTimeout(timeoutId);
  }, []);

  return now;
};
